import { eq } from "drizzle-orm";
import { db } from "@/db";
import { lessonProgress, userAchievements } from "@/db/schema";
import { HttpError, jsonError, pickString, readJson, requireUser } from "@/lib/auth";
import { ACHIEVEMENTS, rankForRating, RANKS } from "@/lib/game-config";
import { awardAchievements, collectStats } from "@/lib/server-game";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requireUser();
    // evaluate on read so new progress appears without waiting for a game to end
    await awardAchievements(user.id).catch(() => []);
    const rows = await db.select().from(userAchievements).where(eq(userAchievements.userId, user.id));
    const stats = await collectStats(user.id);
    return Response.json({
      achievements: ACHIEVEMENTS.map((def) => {
        const unlocked = rows.find((r) => r.achievementId === def.id);
        const progress = Math.min(100, Math.round((Number(stats[def.stat] ?? 0) / def.threshold) * 100));
        return {
          ...def,
          unlocked: Boolean(unlocked),
          unlockedAt: unlocked?.unlockedAt.toISOString() ?? null,
          progress,
          current: Number(stats[def.stat] ?? 0),
        };
      }),
      stats,
      rank: rankForRating(user.rating),
      ranks: RANKS,
    });
  } catch (err) {
    return jsonError(err);
  }
}

/** POST /api/achievements — record an academy lesson as complete. */
export async function POST(req: Request) {
  try {
    const user = await requireUser();
    const body = await readJson(req);
    const lessonId = pickString(body.lessonId, "", 80);
    if (!lessonId) throw new HttpError(400, "A lesson id is required.");
    await db.insert(lessonProgress).values({ userId: user.id, lessonId }).onConflictDoNothing();
    const unlocked = await awardAchievements(user.id);
    return Response.json({ ok: true, unlocked });
  } catch (err) {
    return jsonError(err);
  }
}
