import { and, asc, count, eq, gt, lt, ne, or } from "drizzle-orm";
import { db } from "@/db";
import { COIN_ROOMS, findTimeControl } from "@/lib/game-config";
import { matchQueue, games, users } from "@/db/schema";
import { HttpError, clientKey, jsonError, rateLimit, readJson, requireUser } from "@/lib/auth";
import { chargeEntryFee, createGameRecord, gameDto, notify, walletBalance } from "@/lib/server-game";

export const dynamic = "force-dynamic";

const MODES = new Set(["ranked", "casual", "coin"]);
const QUEUE_TTL_MS = 3 * 60 * 1000;

export async function GET() {
  try {
    const user = await requireUser();
    const [active] = await db
      .select()
      .from(games)
      .where(
        and(
          or(eq(games.whiteId, user.id), eq(games.blackId, user.id)),
          or(eq(games.status, "active"), eq(games.status, "waiting")),
        ),
      )
      .orderBy(asc(games.createdAt))
      .limit(1);
    if (active) return Response.json({ status: active.status === "waiting" ? "waiting" : "matched", gameId: active.id, game: gameDto(active, user.id) });

    const rows = await db
      .select()
      .from(matchQueue)
      .where(and(eq(matchQueue.userId, user.id), ne(matchQueue.status, "cancelled")))
      .orderBy(asc(matchQueue.createdAt))
      .limit(1);
    const entry = rows[0];
    if (!entry) return Response.json({ status: "idle" });
    if (entry.status === "matched" && entry.gameId) {
      const [game] = await db.select().from(games).where(eq(games.id, entry.gameId)).limit(1);
      return Response.json({ status: "matched", gameId: entry.gameId, game: game ? gameDto(game, user.id) : null });
    }
    const waiting = await db
      .select({ value: count() })
      .from(matchQueue)
      .where(and(eq(matchQueue.status, "waiting"), eq(matchQueue.timeControlId, entry.timeControlId), lt(matchQueue.createdAt, entry.createdAt)));
    return Response.json({
      status: Date.now() - entry.createdAt.getTime() > QUEUE_TTL_MS ? "expired" : "waiting",
      queueId: entry.id,
      position: Number(waiting[0]?.value ?? 0) + 1,
      elapsedMs: Date.now() - entry.createdAt.getTime(),
      timeControlId: entry.timeControlId,
      mode: entry.mode,
      entryFee: Number(entry.entryFee),
    });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(req: Request) {
  try {
    rateLimit(clientKey(req, "matchmaking"), 40, 60_000);
    const user = await requireUser();
    const body = await readJson(req);
    const mode = String(body.mode ?? "ranked");
    if (!MODES.has(mode)) throw new HttpError(400, "Unknown matchmaking mode.");
    const tc = findTimeControl(String(body.timeControlId ?? "5+0"));
    const requestedFee = Number(body.entryFee ?? 0);
    const room = COIN_ROOMS.find((r) => r.entryFee === requestedFee);
    if (mode === "coin" && !room) throw new HttpError(400, "Choose one of the nine royal coin rooms.");
    const entryFee = mode === "coin" ? (room?.entryFee ?? 0) : 0;

    const existingGame = await db
      .select()
      .from(games)
      .where(and(or(eq(games.whiteId, user.id), eq(games.blackId, user.id)), eq(games.status, "active")))
      .limit(1);
    if (existingGame[0]) {
      return Response.json({ status: "matched", gameId: existingGame[0].id, game: gameDto(existingGame[0], user.id) });
    }

    if (entryFee > 0) {
      const balance = await walletBalance(user.id);
      if (balance < entryFee) throw new HttpError(402, `You need ${entryFee.toLocaleString()} coins to enter ${room?.name}. Visit your wallet for rewards.`);
    }

    // clear stale queue entries for this player
    await db.delete(matchQueue).where(and(eq(matchQueue.userId, user.id), eq(matchQueue.status, "waiting")));

    const ratingColumn = mode === "ranked" ? user.rating : user.rating;
    const candidates = await db
      .select()
      .from(matchQueue)
      .where(
        and(
          eq(matchQueue.status, "waiting"),
          eq(matchQueue.timeControlId, tc.id),
          eq(matchQueue.mode, mode),
          eq(matchQueue.entryFee, entryFee),
          ne(matchQueue.userId, user.id),
          gt(matchQueue.createdAt, new Date(Date.now() - QUEUE_TTL_MS)),
        ),
      )
      .orderBy(asc(matchQueue.createdAt))
      .limit(10);

    const opponent = candidates.sort((a, b) => Math.abs(a.rating - ratingColumn) - Math.abs(b.rating - ratingColumn))[0];

    if (opponent) {
      const claimed = await db
        .update(matchQueue)
        .set({ status: "matched", matchedAt: new Date() })
        .where(and(eq(matchQueue.id, opponent.id), eq(matchQueue.status, "waiting")))
        .returning();
      if (claimed[0]) {
        const [opponentUser] = await db.select().from(users).where(eq(users.id, opponent.userId)).limit(1);
        const opponentName = opponentUser?.username ?? "Challenger";
        const iAmWhite = Math.random() < 0.5;
        const game = await createGameRecord({
          mode: "online",
          rated: mode === "ranked",
          category: tc.category,
          timeControlId: tc.id,
          initialMs: tc.initialMs,
          incrementMs: tc.incrementMs,
          entryFee,
          whiteId: iAmWhite ? user.id : opponent.userId,
          blackId: iAmWhite ? opponent.userId : user.id,
          whiteName: iAmWhite ? user.username : opponentName,
          blackName: iAmWhite ? opponentName : user.username,
          whiteRating: iAmWhite ? user.rating : (opponentUser?.rating ?? opponent.rating),
          blackRating: iAmWhite ? (opponentUser?.rating ?? opponent.rating) : user.rating,
          hostColor: iAmWhite ? "white" : "black",
          isPublic: true,
          status: "active",
        });
        if (entryFee > 0) {
          try {
            await chargeEntryFee(user.id, game.id, entryFee, `${room?.name ?? "Coin room"} · ${tc.id}`);
            await chargeEntryFee(opponent.userId, game.id, entryFee, `${room?.name ?? "Coin room"} · ${tc.id}`);
          } catch {
            await db.delete(matchQueue).where(eq(matchQueue.userId, user.id));
            throw new HttpError(402, "A player could not cover the entry fee. The table has been closed.");
          }
        }
        await db.update(matchQueue).set({ gameId: game.id }).where(eq(matchQueue.id, opponent.id));
        await db.insert(matchQueue).values({
          userId: user.id,
          mode,
          category: tc.category,
          timeControlId: tc.id,
          entryFee,
          rating: user.rating,
          status: "matched",
          gameId: game.id,
          matchedAt: new Date(),
        });
        await notify(opponent.userId, {
          type: "match",
          title: "Your royal match is ready",
          body: `You have been paired with ${user.username} (${tc.id}).`,
          href: `/game/${game.id}`,
        });
        return Response.json({ status: "matched", gameId: game.id, game: gameDto(game, user.id) }, { status: 201 });
      }
    }

    const [queued] = await db
      .insert(matchQueue)
      .values({
        userId: user.id,
        mode,
        category: tc.category,
        timeControlId: tc.id,
        entryFee,
        rating: user.rating,
        status: "waiting",
      })
      .returning();
    return Response.json({ status: "waiting", queueId: queued.id, position: 1, entryFee }, { status: 201 });
  } catch (err) {
    return jsonError(err);
  }
}

export async function DELETE() {
  try {
    const user = await requireUser();
    await db.update(matchQueue).set({ status: "cancelled" }).where(and(eq(matchQueue.userId, user.id), eq(matchQueue.status, "waiting")));
    return Response.json({ ok: true });
  } catch (err) {
    return jsonError(err);
  }
}
