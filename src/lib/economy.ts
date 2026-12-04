import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, transactions, wallets } from "@/db/schema";
import { HttpError } from "@/lib/auth";

export type LedgerEntry = {
  amount: number;
  type: string;
  reference: string;
  description: string;
  metadata?: Record<string, unknown>;
};

/**
 * Credit a wallet atomically. The wallet row is locked FOR UPDATE and the
 * ledger reference is unique per user, so replays and concurrent requests can
 * never pay twice.
 */
export async function creditCoins(userId: string, entry: LedgerEntry): Promise<number> {
  if (!Number.isInteger(entry.amount) || entry.amount <= 0) {
    throw new HttpError(400, "Invalid credit amount.");
  }
  return db.transaction(async (tx) => {
    const existing = await tx
      .select({ id: transactions.id })
      .from(transactions)
      .where(and(eq(transactions.userId, userId), eq(transactions.reference, entry.reference)))
      .limit(1);
    if (existing[0]) {
      const row = await tx.select({ balance: wallets.balance }).from(wallets).where(eq(wallets.userId, userId)).limit(1);
      return Number(row[0]?.balance ?? 0);
    }
    const walletRows = await tx
      .select()
      .from(wallets)
      .where(eq(wallets.userId, userId))
      .for("update")
      .limit(1);
    let wallet = walletRows[0];
    if (!wallet) {
      const created = await tx.insert(wallets).values({ userId, balance: 25_000, lifetimeEarned: 25_000 }).returning();
      wallet = created[0];
    }
    const balanceAfter = Number(wallet.balance) + entry.amount;
    await tx
      .update(wallets)
      .set({ balance: balanceAfter, lifetimeEarned: Number(wallet.lifetimeEarned) + entry.amount, updatedAt: new Date() })
      .where(eq(wallets.userId, userId));
    await tx.insert(transactions).values({
      userId,
      amount: entry.amount,
      balanceAfter,
      type: entry.type,
      reference: entry.reference,
      description: entry.description,
      metadata: entry.metadata,
    });
    await tx.insert(auditLogs).values({
      actorId: userId,
      action: "wallet.credit",
      entity: `wallet:${userId}`,
      metadata: { amount: entry.amount, reference: entry.reference, type: entry.type },
    });
    return balanceAfter;
  });
}

/**
 * Debit a wallet atomically. Fails with HTTP 402 when the balance is
 * insufficient - the balance can never go negative.
 */
export async function debitCoins(userId: string, entry: LedgerEntry): Promise<number> {
  if (!Number.isInteger(entry.amount) || entry.amount <= 0) {
    throw new HttpError(400, "Invalid debit amount.");
  }
  return db.transaction(async (tx) => {
    const existing = await tx
      .select({ id: transactions.id })
      .from(transactions)
      .where(and(eq(transactions.userId, userId), eq(transactions.reference, entry.reference)))
      .limit(1);
    if (existing[0]) {
      const row = await tx.select({ balance: wallets.balance }).from(wallets).where(eq(wallets.userId, userId)).limit(1);
      return Number(row[0]?.balance ?? 0);
    }
    const walletRows = await tx
      .select()
      .from(wallets)
      .where(eq(wallets.userId, userId))
      .for("update")
      .limit(1);
    let wallet = walletRows[0];
    if (!wallet) {
      const created = await tx.insert(wallets).values({ userId, balance: 25_000, lifetimeEarned: 25_000 }).returning();
      wallet = created[0];
    }
    const current = Number(wallet.balance);
    if (current < entry.amount) {
      throw new HttpError(402, `Not enough coins. You need ${entry.amount.toLocaleString()} coins for this room.`);
    }
    const balanceAfter = current - entry.amount;
    await tx
      .update(wallets)
      .set({ balance: balanceAfter, lifetimeSpent: Number(wallet.lifetimeSpent) + entry.amount, updatedAt: new Date() })
      .where(eq(wallets.userId, userId));
    await tx.insert(transactions).values({
      userId,
      amount: -entry.amount,
      balanceAfter,
      type: entry.type,
      reference: entry.reference,
      description: entry.description,
      metadata: entry.metadata,
    });
    await tx.insert(auditLogs).values({
      actorId: userId,
      action: "wallet.debit",
      entity: `wallet:${userId}`,
      metadata: { amount: entry.amount, reference: entry.reference, type: entry.type },
    });
    return balanceAfter;
  });
}

export async function getBalance(userId: string): Promise<number> {
  const rows = await db.select({ balance: wallets.balance }).from(wallets).where(eq(wallets.userId, userId)).limit(1);
  return Number(rows[0]?.balance ?? 0);
}
