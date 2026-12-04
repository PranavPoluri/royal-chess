import { eq } from "drizzle-orm";
import { db } from "@/db";
import { wallets } from "@/db/schema";
import { collectStats } from "@/lib/server-game";

export async function ensureWalletIfMissing(userId: string) {
  const existing = await db.select().from(wallets).where(eq(wallets.userId, userId)).limit(1);
  if (existing[0]) return existing[0];
  const inserted = await db.insert(wallets).values({ userId }).onConflictDoNothing().returning();
  if (inserted[0]) return inserted[0];
  const again = await db.select().from(wallets).where(eq(wallets.userId, userId)).limit(1);
  return again[0];
}

export { collectStats };
