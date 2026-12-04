import { and, count, desc, eq, gte, sql } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, games, matchQueue, reports, transactions, users, wallets } from "@/db/schema";
import { HttpError, jsonError, pickString, readJson, requireAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireAdmin();
    const since24 = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const [playerCount] = await db.select({ value: count() }).from(users);
    const [bannedCount] = await db.select({ value: count() }).from(users).where(eq(users.isBanned, true));
    const [activeCount] = await db.select({ value: count() }).from(users).where(gte(users.lastSeenAt, since24));
    const [matchCount] = await db.select({ value: count() }).from(games);
    const [liveCount] = await db.select({ value: count() }).from(games).where(eq(games.status, "active"));
    const [dailyMatches] = await db.select({ value: count() }).from(games).where(gte(games.createdAt, since24));
    const [coins] = await db.select({ value: sql<number>`coalesce(sum(${wallets.balance}),0)` }).from(wallets);
    const [fees] = await db
      .select({ value: sql<number>`coalesce(sum(abs(${transactions.amount})),0)` })
      .from(transactions)
      .where(eq(transactions.type, "entry_fee"));
    const [payouts] = await db
      .select({ value: sql<number>`coalesce(sum(${transactions.amount}),0)` })
      .from(transactions)
      .where(eq(transactions.type, "match_reward"));
    const [queued] = await db.select({ value: count() }).from(matchQueue).where(eq(matchQueue.status, "waiting"));
    const [openReports] = await db.select({ value: count() }).from(reports).where(eq(reports.status, "open"));
    const [errors] = await db.select({ value: count() }).from(auditLogs).where(and(eq(auditLogs.action, "security.rate_limited"), gte(auditLogs.createdAt, since24)));

    const recentUsers = await db.select().from(users).orderBy(desc(users.createdAt)).limit(12);
    const recentGames = await db.select().from(games).orderBy(desc(games.createdAt)).limit(12);
    const reportRows = await db
      .select({ report: reports, reporter: users.username })
      .from(reports)
      .leftJoin(users, eq(users.id, reports.reporterId))
      .orderBy(desc(reports.createdAt))
      .limit(12);
    const recentAudit = await db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(15);

    return Response.json({
      overview: {
        players: Number(playerCount?.value ?? 0),
        banned: Number(bannedCount?.value ?? 0),
        activePlayers: Number(activeCount?.value ?? 0),
        matches: Number(matchCount?.value ?? 0),
        liveMatches: Number(liveCount?.value ?? 0),
        dailyMatches: Number(dailyMatches?.value ?? 0),
        coinsInCirculation: Number(coins?.value ?? 0),
        entryFeesCollected: Number(fees?.value ?? 0),
        matchRewardsPaid: Number(payouts?.value ?? 0),
        platformSink: Number(fees?.value ?? 0) - Number(payouts?.value ?? 0),
        queuedPlayers: Number(queued?.value ?? 0),
        openReports: Number(openReports?.value ?? 0),
        rateLimitHits: Number(errors?.value ?? 0),
      },
      users: recentUsers.map((u) => ({
        id: u.id,
        username: u.username,
        email: u.email,
        role: u.role,
        rating: u.rating,
        gamesPlayed: u.gamesPlayed,
        isBanned: u.isBanned,
        createdAt: u.createdAt.toISOString(),
        provider: u.provider,
      })),
      games: recentGames.map((g) => ({
        id: g.id,
        mode: g.mode,
        status: g.status,
        white: g.whiteName,
        black: g.blackName,
        result: g.result,
        entryFee: Number(g.entryFee),
        createdAt: g.createdAt.toISOString(),
      })),
      reports: reportRows.map((r) => ({
        id: r.report.id,
        reason: r.report.reason,
        details: r.report.details,
        status: r.report.status,
        reporter: r.reporter,
        createdAt: r.report.createdAt.toISOString(),
      })),
      audit: recentAudit.map((a) => ({
        id: a.id,
        action: a.action,
        entity: a.entity,
        createdAt: a.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(req: Request) {
  try {
    const admin = await requireAdmin();
    const body = await readJson(req);
    const action = String(body.action ?? "");
    const userId = pickString(body.userId, "", 64);

    if (action === "ban" || action === "unban") {
      if (!/^[0-9a-f-]{36}$/i.test(userId)) throw new HttpError(400, "Invalid user id.");
      const [target] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
      if (!target) throw new HttpError(404, "Player not found.");
      if (target.role === "admin") throw new HttpError(403, "Administrators cannot be suspended from here.");
      const banned = action === "ban";
      await db
        .update(users)
        .set({ isBanned: banned, banReason: banned ? pickString(body.reason, "Fair play review", 200) : null })
        .where(eq(users.id, userId));
      await db.insert(auditLogs).values({ actorId: admin.id, action: `admin.${action}`, entity: `user:${userId}` });
      return Response.json({ ok: true });
    }

    if (action === "resolve-report") {
      const reportId = pickString(body.reportId, "", 64);
      await db.update(reports).set({ status: "resolved" }).where(eq(reports.id, reportId));
      await db.insert(auditLogs).values({ actorId: admin.id, action: "admin.resolve-report", entity: `report:${reportId}` });
      return Response.json({ ok: true });
    }

    throw new HttpError(400, "Unknown admin action.");
  } catch (err) {
    return jsonError(err);
  }
}
