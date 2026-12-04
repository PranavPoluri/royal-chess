import { and, count, desc, eq, gte, sql } from "drizzle-orm";
import { db } from "@/db";
import { games, users, wallets } from "@/db/schema";
import { jsonError } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const since24 = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const [players] = await db.select({ value: count() }).from(users);
    const [matches] = await db.select({ value: count() }).from(games).where(eq(games.status, "finished"));
    const [live] = await db.select({ value: count() }).from(games).where(eq(games.status, "active"));
    const [online] = await db.select({ value: count() }).from(users).where(gte(users.lastSeenAt, new Date(Date.now() - 5 * 60 * 1000)));
    const [coins] = await db.select({ value: sql<number>`coalesce(sum(${wallets.balance}),0)` }).from(wallets);
    const [today] = await db.select({ value: count() }).from(games).where(gte(games.createdAt, since24));
    const top = await db
      .select({ username: users.username, rating: users.rating, avatar: users.avatar, avatarColor: users.avatarColor, wins: users.wins })
      .from(users)
      .where(eq(users.isBanned, false))
      .orderBy(desc(users.rating))
      .limit(5);
    const champions = await db
      .select({
        whiteName: games.whiteName,
        blackName: games.blackName,
        result: games.result,
        endedAt: games.endedAt,
        category: games.category,
        entryFee: games.entryFee,
      })
      .from(games)
      .where(and(eq(games.status, "finished"), eq(games.rated, true)))
      .orderBy(desc(games.endedAt))
      .limit(6);
    return Response.json({
      players: Number(players?.value ?? 0),
      matches: Number(matches?.value ?? 0),
      live: Number(live?.value ?? 0),
      online: Number(online?.value ?? 0),
      coinsInCirculation: Number(coins?.value ?? 0),
      matchesToday: Number(today?.value ?? 0),
      top,
      champions: champions.map((c) => ({ ...c, endedAt: c.endedAt ? c.endedAt.toISOString() : null, entryFee: Number(c.entryFee) })),
    });
  } catch (err) {
    console.error("[royal-chess] stats failed", err);
    return jsonError(err);
  }
}
