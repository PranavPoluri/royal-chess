import { and, desc, eq, or } from "drizzle-orm";
import { db } from "@/db";
import { eloHistory, games, userAchievements, users } from "@/db/schema";
import {
  HttpError,
  getCurrentUser,
  jsonError,
  pickString,
  readJson,
  requireUser,
  toPublicUser,
} from "@/lib/auth";
import { collectStats, ensureWalletIfMissing } from "@/lib/profile-helpers";
import { gameDto } from "@/lib/server-game";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const username = url.searchParams.get("username");
    const viewer = await getCurrentUser();
    if (!username && !viewer) throw new HttpError(401, "Sign in to view your profile.");
    const target = username
      ? (await db.select().from(users).where(eq(users.usernameLower, username.toLowerCase())).limit(1))[0]
      : viewer;
    if (!target) throw new HttpError(404, "That player does not exist.");

    const wallet = await ensureWalletIfMissing(target.id);
    const achievements = await db.select().from(userAchievements).where(eq(userAchievements.userId, target.id));
    const recent = await db
      .select()
      .from(games)
      .where(and(eq(games.status, "finished"), or(eq(games.whiteId, target.id), eq(games.blackId, target.id))))
      .orderBy(desc(games.endedAt))
      .limit(12);
    const history = await db
      .select()
      .from(eloHistory)
      .where(eq(eloHistory.userId, target.id))
      .orderBy(desc(eloHistory.createdAt))
      .limit(40);
    const stats = await collectStats(target.id);
    const self = viewer?.id === target.id;

    return Response.json({
      profile: toPublicUser(target, { self, balance: self ? Number(wallet?.balance ?? 0) : undefined }),
      achievements: achievements.map((a) => ({ id: a.achievementId, unlockedAt: a.unlockedAt.toISOString() })),
      stats,
      recentGames: recent.map((g) => gameDto(g, viewer?.id ?? null)),
      ratingHistory: history.map((h) => ({
        date: h.createdAt.toISOString(),
        rating: h.ratingAfter,
        delta: h.delta,
        format: h.format,
      })),
      winRate: target.gamesPlayed ? Math.round((target.wins / target.gamesPlayed) * 100) : 0,
      isSelf: self,
    });
  } catch (err) {
    return jsonError(err);
  }
}

export async function PATCH(req: Request) {
  try {
    const user = await requireUser();
    const body = await readJson(req);
    const updates: Partial<typeof users.$inferInsert> = {};
    if (typeof body.avatar === "string") updates.avatar = pickString(body.avatar, "♔", 4);
    if (typeof body.avatarColor === "string" && /^#[0-9a-fA-F]{6}$/.test(body.avatarColor)) updates.avatarColor = body.avatarColor;
    if (typeof body.bio === "string") updates.bio = pickString(body.bio, "", 240);
    if (typeof body.country === "string") updates.country = pickString(body.country, "", 40);
    if (typeof body.boardTheme === "string") updates.boardTheme = pickString(body.boardTheme, "royal-walnut", 30);
    if (typeof body.pieceStyle === "string") updates.pieceStyle = pickString(body.pieceStyle, "classic", 20);
    if (typeof body.preferredCategory === "string" && ["bullet", "blitz", "rapid", "classical"].includes(body.preferredCategory)) {
      updates.preferredCategory = body.preferredCategory;
    }
    for (const flag of ["soundEnabled", "musicEnabled", "animationsEnabled", "showCoordinates", "autoPromoteQueen", "allowFriendRequests"] as const) {
      if (typeof body[flag] === "boolean") updates[flag] = body[flag] as boolean;
    }
    if (body.username !== undefined) {
      const username = pickString(body.username, "", 20);
      if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) throw new HttpError(400, "Username must be 3-20 letters, numbers or underscores.");
      const taken = await db.select({ id: users.id }).from(users).where(eq(users.usernameLower, username.toLowerCase())).limit(1);
      if (taken[0] && taken[0].id !== user.id) throw new HttpError(409, "That username is already taken.");
      updates.username = username;
      updates.usernameLower = username.toLowerCase();
    }
    if (!Object.keys(updates).length) throw new HttpError(400, "Nothing to update.");
    const [updated] = await db.update(users).set(updates).where(eq(users.id, user.id)).returning();
    const wallet = await ensureWalletIfMissing(user.id);
    return Response.json({ profile: toPublicUser(updated, { self: true, balance: Number(wallet?.balance ?? 0) }) });
  } catch (err) {
    return jsonError(err);
  }
}
