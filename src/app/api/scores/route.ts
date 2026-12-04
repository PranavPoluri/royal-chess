import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { gameScores } from "@/db/schema";
import { HttpError, clientKey, getCurrentUser, jsonError, pickString, rateLimit, readJson } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const mode = url.searchParams.get("mode") ?? "gauntlet";
    const rows = await db
      .select()
      .from(gameScores)
      .where(eq(gameScores.mode, mode))
      .orderBy(desc(gameScores.score))
      .limit(20);
    return Response.json({
      scores: rows.map((r, index) => ({
        rank: index + 1,
        name: r.displayName,
        score: r.score,
        level: r.level,
        solved: r.solved,
        createdAt: r.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(req: Request) {
  try {
    rateLimit(clientKey(req, "score-submit"), 10, 60_000);
    const body = await readJson(req);
    const user = await getCurrentUser();
    const score = Number(body.score);
    const level = Number(body.level ?? 1);
    const solved = Number(body.solved ?? 0);
    if (!Number.isFinite(score) || score < 0 || score > 500_000) throw new HttpError(400, "Invalid score.");
    const name = user ? user.username : pickString(body.name, "Royal Guest", 20);
    const [inserted] = await db
      .insert(gameScores)
      .values({
        userId: user?.id ?? null,
        displayName: name,
        mode: "gauntlet",
        score: Math.round(score),
        level: Math.min(99, Math.max(1, Math.round(level))),
        solved: Math.min(500, Math.max(0, Math.round(solved))),
      })
      .returning();
    return Response.json({ score: inserted }, { status: 201 });
  } catch (err) {
    return jsonError(err);
  }
}
