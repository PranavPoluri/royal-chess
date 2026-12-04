import { randomInt } from "node:crypto";
import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { dailyClaims, transactions, users, wallets } from "@/db/schema";
import { HttpError, clientKey, jsonError, rateLimit, requireUser } from "@/lib/auth";
import { creditCoins } from "@/lib/economy";
import { COIN_ROOMS, DAILY_MAX, DAILY_MIN, STREAK_BONUS, STREAK_LENGTH } from "@/lib/game-config";
import { awardAchievements, notify, walletBalance } from "@/lib/server-game";

export const dynamic = "force-dynamic";

function utcDate(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export async function GET() {
  try {
    const user = await requireUser();
    const balance = await walletBalance(user.id);
    const history = await db
      .select()
      .from(transactions)
      .where(eq(transactions.userId, user.id))
      .orderBy(desc(transactions.createdAt))
      .limit(80);
    const today = utcDate();
    const [claimedToday] = await db
      .select({ id: dailyClaims.id, amount: dailyClaims.amount })
      .from(dailyClaims)
      .where(and(eq(dailyClaims.userId, user.id), eq(dailyClaims.claimDate, today)))
      .limit(1);
    const claims = await db
      .select()
      .from(dailyClaims)
      .where(eq(dailyClaims.userId, user.id))
      .orderBy(desc(dailyClaims.claimDate))
      .limit(14);
    const totals = await db
      .select({ type: transactions.type, total: sql<number>`sum(${transactions.amount})` })
      .from(transactions)
      .where(eq(transactions.userId, user.id))
      .groupBy(transactions.type);
    return Response.json({
      balance,
      history: history.map((t) => ({
        id: t.id,
        amount: Number(t.amount),
        balanceAfter: Number(t.balanceAfter),
        type: t.type,
        description: t.description,
        createdAt: t.createdAt.toISOString(),
      })),
      rooms: COIN_ROOMS,
      daily: {
        canClaim: !claimedToday,
        claimedAmount: claimedToday?.amount ?? null,
        min: DAILY_MIN,
        max: DAILY_MAX,
        streak: user.loginStreak,
        longestStreak: user.longestLoginStreak,
        streakBonus: STREAK_BONUS,
        streakLength: STREAK_LENGTH,
        recent: claims.map((c) => ({ date: c.claimDate, amount: c.amount, streakDay: c.streakDay })),
      },
      totals: totals.map((t) => ({ type: t.type, total: Number(t.total) })),
    });
  } catch (err) {
    return jsonError(err);
  }
}

/** POST /api/wallet — claim the once-per-UTC-day login reward. */
export async function POST(req: Request) {
  try {
    const user = await requireUser();
    rateLimit(clientKey(req, "daily-claim"), 10, 60_000);
    const today = utcDate();
    const [existing] = await db
      .select()
      .from(dailyClaims)
      .where(and(eq(dailyClaims.userId, user.id), eq(dailyClaims.claimDate, today)))
      .limit(1);
    if (existing) throw new HttpError(409, "Today's reward is already claimed. Return after midnight UTC.");

    const [lastClaim] = await db
      .select()
      .from(dailyClaims)
      .where(eq(dailyClaims.userId, user.id))
      .orderBy(desc(dailyClaims.claimDate))
      .limit(1);

    const yesterday = utcDate(new Date(Date.now() - 24 * 60 * 60 * 1000));
    const continuesStreak = lastClaim?.claimDate === yesterday;
    const streak = continuesStreak ? (lastClaim?.streakDay ?? 0) + 1 : 1;
    const streakDay = ((streak - 1) % STREAK_LENGTH) + 1;
    const base = randomInt(DAILY_MIN, DAILY_MAX + 1);
    const bonus = streakDay === STREAK_LENGTH ? STREAK_BONUS : 0;
    const amount = base + bonus;

    const inserted = await db
      .insert(dailyClaims)
      .values({ userId: user.id, claimDate: today, amount, streakDay })
      .onConflictDoNothing()
      .returning();
    if (!inserted[0]) throw new HttpError(409, "Today's reward is already claimed.");

    await db
      .update(users)
      .set({
        loginStreak: streak,
        longestLoginStreak: Math.max(user.longestLoginStreak, streak),
        lastDailyClaimAt: new Date(),
      })
      .where(eq(users.id, user.id));

    const balance = await creditCoins(user.id, {
      amount,
      type: bonus ? "streak_reward" : "daily_reward",
      reference: `daily:${today}`,
      description: bonus ? `Day 7 streak reward (+${STREAK_BONUS.toLocaleString()} bonus)` : `Daily login reward (streak day ${streakDay})`,
      metadata: { streakDay, base, bonus },
    });

    await awardAchievements(user.id);
    await notify(user.id, {
      type: "reward",
      title: `+${amount.toLocaleString()} coins claimed`,
      body: bonus ? `Seven-day streak complete! A ${STREAK_BONUS.toLocaleString()} coin royal bonus is yours.` : `Streak day ${streakDay}. Keep the crown shining.`,
      href: "/wallet",
    });

    const wallet = await db.select({ balance: wallets.balance }).from(wallets).where(eq(wallets.userId, user.id)).limit(1);
    return Response.json({
      amount,
      base,
      bonus,
      streakDay,
      streak,
      balance: balance || Number(wallet[0]?.balance ?? 0),
    });
  } catch (err) {
    return jsonError(err);
  }
}
