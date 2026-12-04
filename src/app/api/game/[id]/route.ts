import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { chatMessages, games } from "@/db/schema";
import {
  HttpError,
  clientKey,
  getCurrentUser,
  jsonError,
  pickString,
  rateLimit,
  readJson,
  requireUser,
} from "@/lib/auth";
import {
  applyMove,
  createGameRecord,
  expireIfNeeded,
  finalizeGame,
  gameDto,
  getGameState,
  loadGame,
  notify,
} from "@/lib/server-game";
import type { Category } from "@/lib/game-config";
import type { GameSide } from "@/lib/types";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

async function chatFor(gameId: string) {
  const rows = await db
    .select()
    .from(chatMessages)
    .where(eq(chatMessages.gameId, gameId))
    .orderBy(asc(chatMessages.createdAt))
    .limit(60);
  return rows.map((r) => ({
    id: r.id,
    username: r.username,
    userId: r.userId,
    body: r.body,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function GET(req: Request, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    const user = await getCurrentUser();
    const url = new URL(req.url);
    const state = await getGameState(id, user?.id ?? null);
    const chat = url.searchParams.get("chat") === "0" ? [] : await chatFor(id);
    return Response.json({ game: state, chat, viewer: user ? { id: user.id, role: user.role } : null });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  try {
    rateLimit(clientKey(req, `game-action:${id}`), 120, 60_000);
    const body = await readJson(req);
    const action = String(body.action ?? "");

    // Spectators may read but not act.
    if (action === "move") {
      const user = await getCurrentUser();
      const game = await loadGame(id);
      if (game.mode !== "computer" && game.mode !== "local" && !user) {
        throw new HttpError(401, "Sign in to play.");
      }
      const outcome = await applyMove(id, user?.id ?? null, {
        from: pickString(body.from, "", 2),
        to: pickString(body.to, "", 2),
        promotion: typeof body.promotion === "string" ? body.promotion.slice(0, 1) : undefined,
      });
      return Response.json({ game: gameDto(outcome.game, user?.id ?? null), san: outcome.san });
    }

    const user = await requireUser();
    const game = await loadGame(id);
    const isWhite = game.whiteId === user.id;
    const isBlack = game.blackId === user.id;
    if (!isWhite && !isBlack && user.role !== "admin") throw new HttpError(403, "You are not a participant in this game.");
    const side: GameSide = isWhite ? "white" : "black";

    switch (action) {
      case "resign": {
        if (game.status !== "active") throw new HttpError(409, "Game is not active.");
        const updated = await finalizeGame(id, side === "white" ? "black" : "white", "resignation");
        await notifyOpponent(game, side, `${user.username} resigned.`, id);
        return Response.json({ game: gameDto(updated, user.id) });
      }
      case "draw-offer": {
        if (game.status !== "active") throw new HttpError(409, "Game is not active.");
        const [updated] = await db.update(games).set({ drawOfferBy: side }).where(eq(games.id, id)).returning();
        await notifyOpponent(game, side, `${user.username} offers a draw.`, id);
        return Response.json({ game: gameDto(updated, user.id) });
      }
      case "draw-decline": {
        const [updated] = await db.update(games).set({ drawOfferBy: null }).where(eq(games.id, id)).returning();
        return Response.json({ game: gameDto(updated, user.id) });
      }
      case "draw-accept": {
        if (game.status !== "active" || !game.drawOfferBy || game.drawOfferBy === side) {
          throw new HttpError(409, "There is no active draw offer from your opponent.");
        }
        const updated = await finalizeGame(id, "draw", "agreement");
        return Response.json({ game: gameDto(updated, user.id) });
      }
      case "timeout": {
        if (game.status !== "active" || !game.turnStartedAt) throw new HttpError(409, "Game is not active.");
        const settled = await expireIfNeeded(game);
        if (settled.status !== "finished") throw new HttpError(409, "Neither clock has expired yet.");
        return Response.json({ game: gameDto(settled, user.id) });
      }
      case "rematch": {
        if (game.status !== "finished") throw new HttpError(409, "Finish the game first.");
        const opponentId = isWhite ? game.blackId : game.whiteId;
        if (!opponentId) throw new HttpError(409, "Your opponent is not a registered player.");
        const newGame = await createGameRecord({
          mode: game.mode === "friend" ? "friend" : "online",
          rated: false,
          category: game.category as Category,
          timeControlId: game.timeControlId,
          initialMs: game.initialMs,
          incrementMs: game.incrementMs,
          entryFee: 0,
          whiteId: isWhite ? opponentId : user.id,
          blackId: isWhite ? user.id : opponentId,
          whiteName: isWhite ? game.blackName : user.username,
          blackName: isWhite ? user.username : game.blackName,
          whiteRating: isWhite ? game.blackRating : user.rating,
          blackRating: isWhite ? user.rating : game.blackRating,
          hostColor: "white",
          isPublic: game.isPublic,
          status: "active",
          rematchOfId: game.id,
        });
        await db.insert(chatMessages).values({
          gameId: newGame.id,
          userId: user.id,
          username: "Arena",
          body: `${user.username} started a rematch.`,
        });
        await notify(opponentId, {
          type: "challenge",
          title: `Rematch vs ${user.username}`,
          body: "Your opponent has started a rematch. Join the board.",
          href: `/game/${newGame.id}`,
        });
        return Response.json({ game: gameDto(newGame, user.id) });
      }
      case "join": {
        if (game.mode !== "friend") throw new HttpError(400, "Only private rooms can be joined by code.");
        if (game.status !== "waiting") {
          if (game.whiteId === user.id || game.blackId === user.id) return Response.json({ game: gameDto(game, user.id) });
          throw new HttpError(409, "This room is already full.");
        }
        if (game.whiteId === user.id || game.blackId === user.id) {
          return Response.json({ game: gameDto(game, user.id) });
        }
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
          .where(and(eq(games.id, id), eq(games.status, "waiting")))
          .returning();
        if (!updated) throw new HttpError(409, "This room just filled up.");
        await db.insert(chatMessages).values({
          gameId: id,
          username: "Arena",
          body: `${user.username} entered the royal chamber. The clocks are running.`,
        });
        const hostId = hostIsWhite ? game.whiteId : game.blackId;
        if (hostId) {
          await notify(hostId, {
            type: "challenge",
            title: "Your private room is live",
            body: `${user.username} joined room ${game.joinCode}.`,
            href: `/game/${id}`,
          });
        }
        return Response.json({ game: gameDto(updated, user.id) });
      }
      case "chat": {
        const text = pickString(body.message, "", 400).replace(/\s+/g, " ").trim();
        if (!text) throw new HttpError(400, "Message is empty.");
        rateLimit(`chat:${user.id}`, 12, 30_000);
        const recent = await db
          .select({ createdAt: chatMessages.createdAt })
          .from(chatMessages)
          .where(and(eq(chatMessages.gameId, id), eq(chatMessages.userId, user.id)))
          .orderBy(asc(chatMessages.createdAt))
          .limit(60);
        void recent;
        await db.insert(chatMessages).values({ gameId: id, userId: user.id, username: user.username, body: text });
        return Response.json({ chat: await chatFor(id) });
      }
      case "abort": {
        if (game.status === "waiting") {
          const updated = await finalizeGame(id, "draw", "aborted");
          return Response.json({ game: gameDto(updated, user.id) });
        }
        throw new HttpError(409, "Only waiting rooms can be aborted.");
      }
      default:
        throw new HttpError(400, "Unknown game action.");
    }
  } catch (err) {
    return jsonError(err);
  }
}

async function notifyOpponent(game: Awaited<ReturnType<typeof loadGame>>, side: GameSide, body: string, gameId: string) {
  const opponentId = side === "white" ? game.blackId : game.whiteId;
  if (!opponentId) return;
  await notify(opponentId, {
    type: "game",
    title: "Royal Chess match update",
    body,
    href: `/game/${gameId}`,
  });
}

