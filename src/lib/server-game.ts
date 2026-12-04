import { Chess } from "chess.js";
import { and, asc, count, desc, eq, inArray, or, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  eloHistory,
  gameMoves,
  games,
  lessonProgress,
  notifications,
  userAchievements,
  users,
  wallets,
  type Game,
} from "@/db/schema";
import { HttpError } from "@/lib/auth";
import { capturedPieces } from "@/lib/chess-utils";
import { creditCoins, debitCoins } from "@/lib/economy";
import {
  ACHIEVEMENTS,
  calculateElo,
  ratingColumnFor,
  winnerReward,
  type Category,
} from "@/lib/game-config";
import type { GameDto, GameSide } from "@/lib/types";

export function gameDto(game: Game, viewerId?: string | null): GameDto {
  let viewerSide: GameSide | null = null;
  if (viewerId && game.whiteId === viewerId) viewerSide = "white";
  else if (viewerId && game.blackId === viewerId) viewerSide = "black";
  return {
    id: game.id,
    mode: game.mode as GameDto["mode"],
    rated: game.rated,
    category: game.category,
    timeControlId: game.timeControlId,
    initialMs: game.initialMs,
    incrementMs: game.incrementMs,
    entryFee: Number(game.entryFee),
    status: game.status as GameDto["status"],
    result: game.result as GameSide | "draw" | null,
    resultReason: game.resultReason,
    fen: game.fen,
    pgn: game.pgn,
    moves: game.moves ?? [],
    white: {
      id: game.whiteId,
      name: game.whiteName,
      rating: game.whiteRating,
      ms: game.whiteMs,
      captured: game.whiteCaptured,
      eloDelta: game.whiteEloDelta,
      accuracy: game.whiteAccuracy,
    },
    black: {
      id: game.blackId,
      name: game.blackName,
      rating: game.blackRating,
      ms: game.blackMs,
      captured: game.blackCaptured,
      eloDelta: game.blackEloDelta,
      accuracy: game.blackAccuracy,
    },
    drawOfferBy: game.drawOfferBy,
    joinCode: game.joinCode,
    botLevel: game.botLevel,
    hostColor: game.hostColor as GameSide,
    isPublic: game.isPublic,
    createdAt: game.createdAt.toISOString(),
    startedAt: game.startedAt ? game.startedAt.toISOString() : null,
    endedAt: game.endedAt ? game.endedAt.toISOString() : null,
    turnStartedAt: game.turnStartedAt ? game.turnStartedAt.toISOString() : null,
    viewerSide,
    serverTime: Date.now(),
  };
}

export async function loadGame(gameId: string): Promise<Game> {
  if (!/^[0-9a-f-]{36}$/i.test(gameId)) throw new HttpError(404, "Game not found.");
  const rows = await db.select().from(games).where(eq(games.id, gameId)).limit(1);
  if (!rows[0]) throw new HttpError(404, "Game not found.");
  return rows[0];
}

function msForSide(game: Game, side: GameSide): number {
  return side === "white" ? game.whiteMs : game.blackMs;
}

export function remainingForTurn(game: Game): { side: GameSide; remaining: number } | null {
  if (game.status !== "active" || !game.turnStartedAt) return null;
  const chess = new Chess(game.fen);
  const side: GameSide = chess.turn() === "w" ? "white" : "black";
  const elapsed = Date.now() - game.turnStartedAt.getTime();
  return { side, remaining: msForSide(game, side) - elapsed };
}

/* ------------------------------- creation ------------------------------- */

export async function createGameRecord(input: {
  mode: GameDto["mode"];
  rated?: boolean;
  category: Category;
  timeControlId: string;
  initialMs: number;
  incrementMs: number;
  entryFee?: number;
  whiteId?: string | null;
  blackId?: string | null;
  whiteName: string;
  blackName: string;
  whiteRating?: number;
  blackRating?: number;
  hostColor?: GameSide;
  joinCode?: string | null;
  botLevel?: number | null;
  isPublic?: boolean;
  status?: "waiting" | "active";
  rematchOfId?: string | null;
}): Promise<Game> {
  const now = new Date();
  const active = (input.status ?? "active") === "active";
  const rows = await db
    .insert(games)
    .values({
      mode: input.mode,
      rated: Boolean(input.rated),
      category: input.category,
      timeControlId: input.timeControlId,
      initialMs: input.initialMs,
      incrementMs: input.incrementMs,
      entryFee: input.entryFee ?? 0,
      whiteId: input.whiteId ?? null,
      blackId: input.blackId ?? null,
      whiteName: input.whiteName,
      blackName: input.blackName,
      whiteRating: input.whiteRating ?? 1200,
      blackRating: input.blackRating ?? 1200,
      whiteMs: input.initialMs,
      blackMs: input.initialMs,
      hostColor: input.hostColor ?? "white",
      joinCode: input.joinCode ?? null,
      botLevel: input.botLevel ?? null,
      isPublic: input.isPublic ?? false,
      rematchOfId: input.rematchOfId ?? null,
      status: active ? "active" : "waiting",
      startedAt: active ? now : null,
      turnStartedAt: active ? now : null,
    })
    .returning();
  return rows[0];
}

export async function chargeEntryFee(userId: string, gameId: string, fee: number, label: string): Promise<void> {
  if (fee <= 0) return;
  await debitCoins(userId, {
    amount: fee,
    type: "entry_fee",
    reference: `game:${gameId}:entry`,
    description: `Entry fee · ${label}`,
    metadata: { gameId },
  });
}

export async function refundEntryFee(userId: string, gameId: string, fee: number): Promise<void> {
  if (fee <= 0) return;
  await creditCoins(userId, {
    amount: fee,
    type: "refund",
    reference: `game:${gameId}:refund`,
    description: "Entry fee refund",
    metadata: { gameId },
  });
}

/* ------------------------------ finalization ------------------------------ */

export async function finalizeGame(
  gameId: string,
  result: GameSide | "draw",
  reason: string,
): Promise<Game> {
  let settled: { game: Game; ratedPlayers: { id: string; side: GameSide }[]; payout: { userId: string; amount: number } | null } | null = null;

  settled = await db.transaction(async (tx) => {
    const rows = await tx.select().from(games).where(eq(games.id, gameId)).for("update").limit(1);
    const game = rows[0];
    if (!game) throw new HttpError(404, "Game not found.");
    if (game.status === "finished") {
      return { game, ratedPlayers: [], payout: null };
    }

    const elapsedStartedAt = game.turnStartedAt ?? game.startedAt ?? game.createdAt;
    const seconds = Math.max(1, Math.round((Date.now() - elapsedStartedAt.getTime()) / 1000));
    void seconds;

    let whiteEloDelta = 0;
    let blackEloDelta = 0;
    const ratedPlayers: { id: string; side: GameSide }[] = [];

    const bothPresent = game.whiteId && game.blackId;
    if (game.rated && bothPresent) {
      const ids = [game.whiteId as string, game.blackId as string];
      const players = await tx.select().from(users).where(inArray(users.id, ids));
      const white = players.find((p) => p.id === game.whiteId);
      const black = players.find((p) => p.id === game.blackId);
      if (white && black) {
        const category = game.category as Category;
        const column = ratingColumnFor(category);
        const whiteRating = white[column];
        const blackRating = black[column];
        const whiteScore = result === "white" ? 1 : result === "draw" ? 0.5 : 0;
        const blackScore = result === "black" ? 1 : result === "draw" ? 0.5 : 0;
        const whiteElo = calculateElo({
          rating: whiteRating,
          opponentRating: blackRating,
          score: whiteScore as 0 | 0.5 | 1,
          gamesPlayed: white.gamesPlayed,
        });
        const blackElo = calculateElo({
          rating: blackRating,
          opponentRating: whiteRating,
          score: blackScore as 0 | 0.5 | 1,
          gamesPlayed: black.gamesPlayed,
        });
        whiteEloDelta = whiteElo.delta;
        blackEloDelta = blackElo.delta;

        for (const [player, side, elo, score] of [
          [white, "white", whiteElo, whiteScore] as const,
          [black, "black", blackElo, blackScore] as const,
        ]) {
          const newStreak = score === 1 ? player.winStreak + 1 : 0;
          const nextRating = player[column] + elo.delta;
          const overallDelta = elo.delta;
          const averageRating = Math.max(100, Math.min(3200, player.rating + overallDelta));
          await tx
            .update(users)
            .set({
              [column]: nextRating,
              rating: averageRating,
              highestRating: Math.max(player.highestRating, Math.max(nextRating, averageRating)),
              gamesPlayed: player.gamesPlayed + 1,
              wins: player.wins + (score === 1 ? 1 : 0),
              losses: player.losses + (score === 0 ? 1 : 0),
              draws: player.draws + (score === 0.5 ? 1 : 0),
              winStreak: newStreak,
              bestWinStreak: Math.max(player.bestWinStreak, newStreak),
              lastSeenAt: new Date(),
            })
            .where(eq(users.id, player.id));
          await tx.insert(eloHistory).values({
            userId: player.id,
            gameId: game.id,
            format: category,
            ratingBefore: player[column],
            ratingAfter: nextRating,
            delta: elo.delta,
          });
          ratedPlayers.push({ id: player.id, side });
        }
      }
    }

    const updated = await tx
      .update(games)
      .set({
        status: "finished",
        result,
        resultReason: reason,
        endedAt: new Date(),
        whiteEloDelta,
        blackEloDelta,
        drawOfferBy: null,
      })
      .where(eq(games.id, game.id))
      .returning();

    let payout: { userId: string; amount: number } | null = null;
    const fee = Number(game.entryFee);
    if (fee > 0 && result !== "draw") {
      const winnerId = result === "white" ? game.whiteId : game.blackId;
      if (winnerId) payout = { userId: winnerId, amount: winnerReward(fee) };
    }
    return { game: updated[0], ratedPlayers, payout };
  });

  // Post-commit side effects (each idempotent through ledger references).
  if (settled.payout) {
    try {
      await creditCoins(settled.payout.userId, {
        amount: settled.payout.amount,
        type: "match_reward",
        reference: `game:${gameId}:payout`,
        description: `Match reward · ${settled.payout.amount.toLocaleString()} coins`,
        metadata: { gameId },
      });
    } catch (err) {
      console.error("[royal-chess] payout failed", err);
    }
  }

  for (const player of settled.ratedPlayers) {
    try {
      await awardAchievements(player.id);
    } catch (err) {
      console.error("[royal-chess] achievement evaluation failed", err);
    }
  }
  return settled.game;
}

/* -------------------------------- moves -------------------------------- */

export type MoveOutcome = { game: Game; san: string; captured: boolean; checkmate: boolean };

export async function applyMove(
  gameId: string,
  moverId: string | null,
  move: { from: string; to: string; promotion?: string },
): Promise<MoveOutcome> {
  const outcome = await db.transaction(async (tx) => {
    const rows = await tx.select().from(games).where(eq(games.id, gameId)).for("update").limit(1);
    const game = rows[0];
    if (!game) throw new HttpError(404, "Game not found.");
    if (game.status !== "active") throw new HttpError(409, "This game is not active.");
    if (game.mode !== "computer" && game.mode !== "local") {
      if (!moverId || (moverId !== game.whiteId && moverId !== game.blackId)) {
        throw new HttpError(403, "You are not a player in this game.");
      }
    }

    const chess = new Chess(game.fen);
    const turnColor = chess.turn();
    const moverSide: GameSide = turnColor === "w" ? "white" : "black";
    if (moverId && game.mode !== "computer" && game.mode !== "local") {
      const expectedId = moverSide === "white" ? game.whiteId : game.blackId;
      if (expectedId !== moverId) throw new HttpError(409, "It is not your turn.");
    }

    // server-authoritative clock
    const now = Date.now();
    const turnStart = game.turnStartedAt?.getTime() ?? game.startedAt?.getTime() ?? now;
    const remaining = msForSide(game, moverSide) - (now - turnStart);
    if (remaining <= 0) {
      throw new HttpError(409, "FLAG: your clock already expired.");
    }

    let played;
    try {
      played = chess.move({ from: move.from, to: move.to, promotion: move.promotion ?? "q" });
    } catch {
      throw new HttpError(422, "Illegal move.");
    }

    const captured = capturedPieces(chess);
    const ply = game.moveCount + 1;
    const newMoves = [...(game.moves ?? []), played.san];

    const newWhiteMs = moverSide === "white" ? Math.max(0, Math.round(remaining)) + game.incrementMs : game.whiteMs;
    const newBlackMs = moverSide === "black" ? Math.max(0, Math.round(remaining)) + game.incrementMs : game.blackMs;

    const updated = await tx
      .update(games)
      .set({
        fen: chess.fen(),
        pgn: chess.pgn(),
        moves: newMoves,
        moveCount: ply,
        whiteMs: newWhiteMs,
        blackMs: newBlackMs,
        whiteCaptured: captured.white,
        blackCaptured: captured.black,
        turnStartedAt: new Date(),
        lastMoveAt: new Date(),
        drawOfferBy: null,
      })
      .where(eq(games.id, game.id))
      .returning();

    await tx.insert(gameMoves).values({
      gameId: game.id,
      ply,
      color: moverSide,
      san: played.san,
      uci: `${move.from}${move.to}${played.promotion ?? ""}`,
      fenAfter: chess.fen(),
      clockMs: moverSide === "white" ? newWhiteMs : newBlackMs,
    });

    return { game: updated[0], san: played.san, captured: Boolean(played.captured), checkmate: chess.isCheckmate() };
  });

  const chess = new Chess(outcome.game.fen);
  if (chess.isGameOver()) {
    const result: GameSide | "draw" = chess.isCheckmate() ? (chess.turn() === "w" ? "black" : "white") : "draw";
    const reason = chess.isCheckmate()
      ? "checkmate"
      : chess.isStalemate()
        ? "stalemate"
        : chess.isInsufficientMaterial()
          ? "insufficient material"
          : chess.isThreefoldRepetition()
            ? "threefold repetition"
            : "fifty-move rule";
    const finished = await finalizeGame(gameId, result, reason);
    return { ...outcome, game: finished };
  }
  return outcome;
}

/** Called on read: if the side to move has run out of time, settle the game. */
export async function expireIfNeeded(game: Game): Promise<Game> {
  if (game.status !== "active") return game;
  const turn = remainingForTurn(game);
  if (!turn || turn.remaining > 0) return game;
  const winner: GameSide = turn.side === "white" ? "black" : "white";
  return finalizeGame(game.id, winner, "timeout");
}

export async function getGameState(gameId: string, viewerId?: string | null): Promise<GameDto> {
  const game = await loadGame(gameId);
  const settled = await expireIfNeeded(game);
  const fresh = settled === game ? game : await loadGame(gameId);
  return gameDto(fresh, viewerId);
}

/* ----------------------------- achievements ----------------------------- */

async function scalarCount(promise: Promise<{ value: number }[]>): Promise<number> {
  const rows = await promise;
  return Number(rows[0]?.value ?? 0);
}

export async function collectStats(userId: string) {
  const [userRow] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!userRow) throw new HttpError(404, "Player not found.");
  const checkmateWins = await scalarCount(
    db
      .select({ value: count() })
      .from(games)
      .where(
        and(
          eq(games.resultReason, "checkmate"),
          or(
            and(eq(games.result, "white"), eq(games.whiteId, userId)),
            and(eq(games.result, "black"), eq(games.blackId, userId)),
          ),
        ),
      ),
  );
  const rankedWins = await scalarCount(
    db
      .select({ value: count() })
      .from(games)
      .where(
        and(
          eq(games.rated, true),
          eq(games.status, "finished"),
          or(
            and(eq(games.result, "white"), eq(games.whiteId, userId)),
            and(eq(games.result, "black"), eq(games.blackId, userId)),
          ),
        ),
      ),
  );
  const lessons = await scalarCount(
    db.select({ value: count() }).from(lessonProgress).where(eq(lessonProgress.userId, userId)),
  );
  return {
    wins: userRow.wins,
    gamesPlayed: userRow.gamesPlayed,
    bestWinStreak: userRow.bestWinStreak,
    longestLoginStreak: userRow.longestLoginStreak,
    highestRating: userRow.highestRating,
    checkmates: checkmateWins,
    rankedWins,
    lessons,
    loginStreak: userRow.loginStreak,
  };
}

export async function awardAchievements(userId: string): Promise<string[]> {
  const stats = await collectStats(userId);
  const unlocked: string[] = [];
  for (const def of ACHIEVEMENTS) {
    const progress = Number(stats[def.stat] ?? 0);
    if (progress < def.threshold) continue;
    const inserted = await db
      .insert(userAchievements)
      .values({ userId, achievementId: def.id, progress })
      .onConflictDoNothing()
      .returning();
    if (!inserted[0]) continue;
    unlocked.push(def.id);
    try {
      await creditCoins(userId, {
        amount: def.reward,
        type: "achievement_reward",
        reference: `achievement:${def.id}`,
        description: `Achievement · ${def.name}`,
        metadata: { achievementId: def.id },
      });
    } catch (err) {
      console.error("[royal-chess] achievement credit failed", err);
    }
    await notify(userId, {
      type: "achievement",
      title: `Achievement unlocked · ${def.name}`,
      body: `${def.description} +${def.reward.toLocaleString()} coins`,
      href: "/achievements",
    });
  }
  return unlocked;
}

export async function notify(
  userId: string,
  payload: { type?: string; title: string; body?: string; href?: string | null },
): Promise<void> {
  await db.insert(notifications).values({
    userId,
    type: payload.type ?? "info",
    title: payload.title,
    body: payload.body ?? "",
    href: payload.href ?? null,
  });
}

export async function unreadNotificationCount(userId: string): Promise<number> {
  return scalarCount(
    db
      .select({ value: count() })
      .from(notifications)
      .where(and(eq(notifications.userId, userId), eq(notifications.isRead, false))),
  );
}

export async function walletBalance(userId: string): Promise<number> {
  const rows = await db.select({ balance: wallets.balance }).from(wallets).where(eq(wallets.userId, userId)).limit(1);
  return Number(rows[0]?.balance ?? 0);
}

export async function recentGamesFor(userId: string, limit = 10): Promise<Game[]> {
  return db
    .select()
    .from(games)
    .where(and(eq(games.status, "finished"), or(eq(games.whiteId, userId), eq(games.blackId, userId))))
    .orderBy(desc(games.endedAt))
    .limit(limit);
}

export async function moveRowsFor(gameId: string) {
  return db.select().from(gameMoves).where(eq(gameMoves.gameId, gameId)).orderBy(asc(gameMoves.ply));
}


