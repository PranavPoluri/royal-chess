import { and, desc, eq, or } from "drizzle-orm";
import { Chess } from "chess.js";
import { db } from "@/db";
import { games } from "@/db/schema";
import {
  HttpError,
  clientKey,
  getCurrentUser,
  jsonError,
  rateLimit,
  readJson,
  requireUser,
} from "@/lib/auth";
import { findTimeControl, type Category } from "@/lib/game-config";
import { capturedPieces } from "@/lib/chess-utils";
import { gameDto } from "@/lib/server-game";

export const dynamic = "force-dynamic";

/**
 * GET /api/game?view=history|live
 * History requires auth. Live games power the spectator lobby.
 */
export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const view = url.searchParams.get("view") ?? "history";
    const limit = Math.min(50, Math.max(1, Number(url.searchParams.get("limit") ?? 20)));

    if (view === "live") {
      const rows = await db
        .select()
        .from(games)
        .where(and(eq(games.status, "active"), eq(games.isPublic, true)))
        .orderBy(desc(games.startedAt))
        .limit(limit);
      return Response.json({ games: rows.map((g) => gameDto(g, null)) });
    }

    const user = await requireUser();
    const rows = await db
      .select()
      .from(games)
      .where(and(eq(games.status, "finished"), or(eq(games.whiteId, user.id), eq(games.blackId, user.id))))
      .orderBy(desc(games.endedAt))
      .limit(limit);
    return Response.json({ games: rows.map((g) => gameDto(g, user.id)) });
  } catch (err) {
    return jsonError(err);
  }
}

/**
 * POST /api/game
 *  - mode "local" | "computer": archive a finished casual game (validated server-side)
 *  - mode "friend": create a private room with a join code
 */
export async function POST(req: Request) {
  try {
    rateLimit(clientKey(req, "game-create"), 30, 60_000);
    const body = await readJson(req);
    const mode = String(body.mode ?? "");
    const user = await getCurrentUser();
    const tc = findTimeControl(String(body.timeControlId ?? "5+0"));

    if (mode === "local" || mode === "computer") {
      if (!user) throw new HttpError(401, "Sign in to archive games to your history.");
      const moves = Array.isArray(body.moves) ? body.moves.filter((m): m is string => typeof m === "string") : [];
      if (moves.length === 0) throw new HttpError(400, "No moves to archive.");
      if (moves.length > 600) throw new HttpError(400, "Move list too long.");
      const chess = new Chess();
      for (const san of moves) {
        try {
          chess.move(san);
        } catch {
          throw new HttpError(422, "The archived move list contains an illegal move.");
        }
      }
      const mate = chess.isCheckmate();
      const drawn = chess.isDraw() || chess.isStalemate();
      const result = mate ? (chess.turn() === "w" ? "black" : "white") : drawn ? "draw" : null;
      if (!result) throw new HttpError(422, "Only completed games can be archived.");
      const captured = capturedPieces(chess);
      const playerWhite = mode === "computer" ? user.username : String(body.whiteName ?? user.username).slice(0, 40);
      const playerBlack = mode === "computer" ? `Royal Engine L${Number(body.botLevel ?? 2)}` : String(body.blackName ?? "Guest").slice(0, 40);
      const viewerSide = body.viewerSide === "black" ? "black" : "white";
      const inserted = await db
        .insert(games)
        .values({
          mode,
          rated: false,
          category: tc.category,
          timeControlId: tc.id,
          initialMs: tc.initialMs,
          incrementMs: tc.incrementMs,
          whiteId: viewerSide === "white" ? user.id : null,
          blackId: viewerSide === "black" ? user.id : null,
          whiteName: playerWhite,
          blackName: playerBlack,
          whiteRating: user.rating,
          blackRating: user.rating,
          whiteMs: Math.max(0, Number(body.whiteMs ?? 0)),
          blackMs: Math.max(0, Number(body.blackMs ?? 0)),
          status: "finished",
          result,
          resultReason: mate ? "checkmate" : chess.isStalemate() ? "stalemate" : "draw",
          fen: chess.fen(),
          pgn: chess.pgn(),
          moves,
          moveCount: moves.length,
          whiteCaptured: captured.white,
          blackCaptured: captured.black,
          botLevel: mode === "computer" ? Number(body.botLevel ?? 1) : null,
          startedAt: new Date(Date.now() - Number(body.durationMs ?? 0)),
          endedAt: new Date(),
          lastMoveAt: new Date(),
        })
        .returning();
      return Response.json({ game: gameDto(inserted[0], user.id) }, { status: 201 });
    }

    if (mode === "friend") {
      const host = await requireUser();
      const hostedColor = body.hostColor === "black" ? "black" : "white";
      const visibility = body.visibility === "public";
      const code = Array.from({ length: 6 }, () => "ACDEFGHJKLMNPQRSTUVWXYZ23456789"[Math.floor(Math.random() * 30)]).join("");
      const [game] = await db
        .insert(games)
        .values({
          mode: "friend",
          rated: false,
          category: tc.category,
          timeControlId: tc.id,
          initialMs: tc.initialMs,
          incrementMs: tc.incrementMs,
          entryFee: 0,
          hostColor: hostedColor,
          joinCode: code,
          isPublic: visibility,
          whiteId: hostedColor === "white" ? host.id : null,
          blackId: hostedColor === "black" ? host.id : null,
          whiteName: hostedColor === "white" ? host.username : "Awaiting challenger",
          blackName: hostedColor === "black" ? host.username : "Awaiting challenger",
          whiteRating: host.rating,
          blackRating: host.rating,
          whiteMs: tc.initialMs,
          blackMs: tc.initialMs,
          status: "waiting",
        })
        .returning();
      return Response.json({ game: gameDto(game, host.id) }, { status: 201 });
    }

    throw new HttpError(400, "Unsupported game mode.");
  } catch (err) {
    return jsonError(err);
  }
}
