import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { chatMessages, games } from "@/db/schema";
import { HttpError, getCurrentUser, jsonError, pickString, readJson, requireUser } from "@/lib/auth";
import { findTimeControl } from "@/lib/game-config";
import { createGameRecord, gameDto } from "@/lib/server-game";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const code = (url.searchParams.get("code") ?? "").toUpperCase().trim();
    if (!code) throw new HttpError(400, "A room code is required.");
    const [game] = await db.select().from(games).where(eq(games.joinCode, code)).limit(1);
    if (!game) throw new HttpError(404, "No royal chamber matches that code.");
    const user = await getCurrentUser();
    return Response.json({ game: gameDto(game, user?.id ?? null) });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    const body = await readJson(req);
    const action = String(body.action ?? "create");
    const tc = findTimeControl(String(body.timeControlId ?? "10+0"));

    if (action === "create") {
      const hostColor = body.hostColor === "black" ? "black" : "white";
      const code = Array.from({ length: 6 }, () => "ACDEFGHJKLMNPQRSTUVWXYZ23456789"[Math.floor(Math.random() * 30)]).join("");
      const game = await createGameRecord({
        mode: "friend",
        rated: false,
        category: tc.category,
        timeControlId: tc.id,
        initialMs: tc.initialMs,
        incrementMs: tc.incrementMs,
        entryFee: 0,
        whiteId: hostColor === "white" ? user.id : null,
        blackId: hostColor === "black" ? user.id : null,
        whiteName: hostColor === "white" ? user.username : "Awaiting challenger",
        blackName: hostColor === "black" ? user.username : "Awaiting challenger",
        whiteRating: user.rating,
        blackRating: user.rating,
        hostColor,
        joinCode: code,
        isPublic: body.visibility === "public",
        status: "waiting",
      });
      return Response.json({ game: gameDto(game, user.id) }, { status: 201 });
    }

    if (action === "join") {
      const code = pickString(body.code, "", 8).toUpperCase().trim();
      const [game] = await db.select().from(games).where(eq(games.joinCode, code)).limit(1);
      if (!game) throw new HttpError(404, "No royal chamber matches that code.");
      if (game.status !== "waiting") {
        if (game.whiteId === user.id || game.blackId === user.id) return Response.json({ game: gameDto(game, user.id) });
        throw new HttpError(409, "That chamber is already in play.");
      }
      if (game.whiteId === user.id || game.blackId === user.id) throw new HttpError(409, "You are the host of this chamber.");
      const hostIsWhite = game.whiteId !== null;
      const [updated] = await db
        .update(games)
        .set({
          whiteId: hostIsWhite ? game.whiteId : user.id,
          blackId: hostIsWhite ? user.id : game.blackId,
          whiteName: hostIsWhite ? game.whiteName : user.username,
          blackName: hostIsWhite ? user.username : game.blackName,
          whiteRating: hostIsWhite ? game.whiteRating : user.rating,
          blackRating: hostIsWhite ? user.rating : game.blackRating,
          status: "active",
          startedAt: new Date(),
          turnStartedAt: new Date(),
        })
        .where(and(eq(games.id, game.id), eq(games.status, "waiting")))
        .returning();
      if (!updated) throw new HttpError(409, "That chamber just filled up.");
      await db.insert(chatMessages).values({
        gameId: game.id,
        username: "Arena",
        body: `${user.username} entered the royal chamber. The clocks are running.`,
      });
      return Response.json({ game: gameDto(updated, user.id) });
    }

    throw new HttpError(400, "Unknown room action.");
  } catch (err) {
    return jsonError(err);
  }
}
