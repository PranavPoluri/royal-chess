import { and, count, desc, eq, gte, inArray, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { eloHistory, friendships, users } from "@/db/schema";
import { getCurrentUser, jsonError, requireUser } from "@/lib/auth";
import { ratingColumnFor, type Category } from "@/lib/game-config";
import type { LeaderboardRow } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const scope = url.searchParams.get("scope") ?? "global";
    const format = (url.searchParams.get("format") ?? "overall") as Category | "overall";

    if (scope === "weekly" || scope === "monthly") {
      const since = new Date(Date.now() - (scope === "weekly" ? 7 : 30) * 24 * 60 * 60 * 1000);
      const gains = await db
        .select({
          userId: eloHistory.userId,
          delta: sql<number>`sum(${eloHistory.delta})`,
          games: count(),
        })
        .from(eloHistory)
        .where(gte(eloHistory.createdAt, since))
        .groupBy(eloHistory.userId)
        .orderBy(desc(sql`sum(${eloHistory.delta})`))
        .limit(50);
      const ids = gains.map((g) => g.userId);
      if (!ids.length) return Response.json({ scope, format, rows: [] });
      const profiles = await db.select().from(users).where(inArray(users.id, ids));
      const rows: LeaderboardRow[] = gains
        .map((gain, index) => {
          const p = profiles.find((profile) => profile.id === gain.userId);
          if (!p) return null;
          return {
            rank: index + 1,
            userId: p.id,
            username: p.username,
            avatar: p.avatar,
            avatarColor: p.avatarColor,
            rating: p.rating,
            wins: p.wins,
            losses: p.losses,
            draws: p.draws,
            gamesPlayed: Number(gain.games),
            winStreak: Number(gain.delta),
            country: p.country,
          };
        })
        .filter((row): row is LeaderboardRow => row !== null);
      return Response.json({ scope, format, rows });
    }

    if (scope === "friends") {
      const user = await requireUser();
      const links = await db
        .select()
        .from(friendships)
        .where(and(eq(friendships.status, "accepted"), or(eq(friendships.requesterId, user.id), eq(friendships.addresseeId, user.id))));
      const ids = links.map((l) => (l.requesterId === user.id ? l.addresseeId : l.requesterId));
      ids.push(user.id);
      const rows = await db
        .select()
        .from(users)
        .where(inArray(users.id, ids))
        .orderBy(desc(format === "overall" ? users.rating : users[ratingColumnFor(format as Category)]))
        .limit(50);
      return Response.json({
        scope,
        format,
        rows: rows.map((p, index) => ({
          rank: index + 1,
          userId: p.id,
          username: p.username,
          avatar: p.avatar,
          avatarColor: p.avatarColor,
          rating: format === "overall" ? p.rating : p[ratingColumnFor(format as Category)],
          wins: p.wins,
          losses: p.losses,
          draws: p.draws,
          gamesPlayed: p.gamesPlayed,
          winStreak: p.winStreak,
          country: p.country,
        })),
      });
    }

    const column = format === "overall" ? users.rating : users[ratingColumnFor(format as Category)];
    const rows = await db
      .select()
      .from(users)
      .where(and(eq(users.isBanned, false), gte(users.gamesPlayed, 0)))
      .orderBy(desc(column))
      .limit(50);
    const viewer = await getCurrentUser();
    return Response.json({
      scope: "global",
      format,
      viewerId: viewer?.id ?? null,
      rows: rows.map((p, index) => ({
        rank: index + 1,
        userId: p.id,
        username: p.username,
        avatar: p.avatar,
        avatarColor: p.avatarColor,
        rating: column === users.rating ? p.rating : p[ratingColumnFor(format as Category)],
        wins: p.wins,
        losses: p.losses,
        draws: p.draws,
        gamesPlayed: p.gamesPlayed,
        winStreak: p.winStreak,
        country: p.country,
      })),
    });
  } catch (err) {
    return jsonError(err);
  }
}
