import { cookies } from "next/headers";
import { cache } from "react";
import { randomBytes, scrypt as scryptCb, timingSafeEqual, createHash } from "node:crypto";
import { promisify } from "node:util";
import { and, eq, gt } from "drizzle-orm";
import { db } from "@/db";
import { sessions, users, wallets, type User } from "@/db/schema";

const scrypt = promisify(scryptCb) as (
  password: string,
  salt: Buffer,
  keylen: number,
) => Promise<Buffer>;

export const SESSION_COOKIE = "rc_session";
const SESSION_TTL_DAYS = 30;

/* ------------------------------ passwords ------------------------------ */

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const derived = await scrypt(password, salt, 64);
  return `scrypt:${salt.toString("hex")}:${derived.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string | null): Promise<boolean> {
  if (!stored) return false;
  const [scheme, saltHex, hashHex] = stored.split(":");
  if (scheme !== "scrypt" || !saltHex || !hashHex) return false;
  const derived = await scrypt(password, Buffer.from(saltHex, "hex"), 64);
  const expected = Buffer.from(hashHex, "hex");
  if (expected.length !== derived.length) return false;
  return timingSafeEqual(derived, expected);
}

/* ------------------------------ sessions ------------------------------ */

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function createSession(userId: string, userAgent = ""): Promise<string> {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);
  await db.insert(sessions).values({
    tokenHash: hashToken(token),
    userId,
    userAgent: userAgent.slice(0, 300),
    expiresAt,
  });
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
  return token;
}

export async function destroySession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) {
    await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
  }
  jar.delete(SESSION_COOKIE);
}

export const getCurrentUser = cache(async (): Promise<User | null> => {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const rows = await db
    .select({ user: users })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, hashToken(token)), gt(sessions.expiresAt, new Date())))
    .limit(1);
  const user = rows[0]?.user ?? null;
  if (!user || user.isBanned) return null;
  return user;
});

export async function requireUser(): Promise<User> {
  const user = await getCurrentUser();
  if (!user) throw new HttpError(401, "You must sign in to do that.");
  return user;
}

export async function requireAdmin(): Promise<User> {
  const user = await requireUser();
  if (user.role !== "admin") throw new HttpError(403, "Administrator access required.");
  return user;
}

/* ------------------------------ wallet bootstrap ------------------------------ */

export async function ensureWallet(userId: string) {
  const existing = await db.select().from(wallets).where(eq(wallets.userId, userId)).limit(1);
  if (existing[0]) return existing[0];
  const inserted = await db
    .insert(wallets)
    .values({ userId, balance: 25000, lifetimeEarned: 25000 })
    .onConflictDoNothing()
    .returning();
  if (inserted[0]) return inserted[0];
  const again = await db.select().from(wallets).where(eq(wallets.userId, userId)).limit(1);
  return again[0];
}

/* ------------------------------ public shape ------------------------------ */

export type PublicUser = {
  id: string;
  username: string;
  email?: string;
  role: string;
  avatar: string;
  avatarColor: string;
  bio: string;
  country: string;
  rating: number;
  highestRating: number;
  bulletRating: number;
  blitzRating: number;
  rapidRating: number;
  classicalRating: number;
  gamesPlayed: number;
  wins: number;
  losses: number;
  draws: number;
  winStreak: number;
  bestWinStreak: number;
  loginStreak: number;
  longestLoginStreak: number;
  lastDailyClaimAt: string | null;
  boardTheme: string;
  pieceStyle: string;
  preferredCategory: string;
  soundEnabled: boolean;
  musicEnabled: boolean;
  animationsEnabled: boolean;
  showCoordinates: boolean;
  autoPromoteQueen: boolean;
  allowFriendRequests: boolean;
  createdAt: string;
  balance?: number;
};

export function toPublicUser(user: User, opts: { self?: boolean; balance?: number } = {}): PublicUser {
  const base: PublicUser = {
    id: user.id,
    username: user.username,
    role: user.role,
    avatar: user.avatar,
    avatarColor: user.avatarColor,
    bio: user.bio,
    country: user.country,
    rating: user.rating,
    highestRating: user.highestRating,
    bulletRating: user.bulletRating,
    blitzRating: user.blitzRating,
    rapidRating: user.rapidRating,
    classicalRating: user.classicalRating,
    gamesPlayed: user.gamesPlayed,
    wins: user.wins,
    losses: user.losses,
    draws: user.draws,
    winStreak: user.winStreak,
    bestWinStreak: user.bestWinStreak,
    loginStreak: user.loginStreak,
    longestLoginStreak: user.longestLoginStreak,
    lastDailyClaimAt: user.lastDailyClaimAt ? user.lastDailyClaimAt.toISOString() : null,
    boardTheme: user.boardTheme,
    pieceStyle: user.pieceStyle,
    preferredCategory: user.preferredCategory,
    soundEnabled: user.soundEnabled,
    musicEnabled: user.musicEnabled,
    animationsEnabled: user.animationsEnabled,
    showCoordinates: user.showCoordinates,
    autoPromoteQueen: user.autoPromoteQueen,
    allowFriendRequests: user.allowFriendRequests,
    createdAt: user.createdAt.toISOString(),
    balance: opts.balance,
  };
  if (opts.self) base.email = user.email;
  return base;
}

/* ------------------------------ errors & helpers ------------------------------ */

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function jsonError(err: unknown) {
  if (err instanceof HttpError) {
    return Response.json({ error: err.message }, { status: err.status });
  }
  console.error("[royal-chess] unhandled error:", err);
  return Response.json({ error: "Something went wrong on our side. Please retry." }, { status: 500 });
}

export async function readJson<T = Record<string, unknown>>(req: Request): Promise<T> {
  try {
    const body = await req.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("bad body");
    return body as T;
  } catch {
    throw new HttpError(400, "Invalid request body.");
  }
}

/* ------------------------------ rate limiting ------------------------------ */
// Lightweight per-instance limiter. For multi-region production deployments,
// back this with Redis/Upstash (see README "Hardening" section).

type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();
const MAX_BUCKETS = 5000;

export function rateLimit(key: string, limit: number, windowMs: number): void {
  const now = Date.now();
  if (buckets.size > MAX_BUCKETS) {
    for (const [k, b] of buckets) if (b.resetAt < now) buckets.delete(k);
  }
  const existing = buckets.get(key);
  if (!existing || existing.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }
  existing.count += 1;
  if (existing.count > limit) {
    throw new HttpError(429, "Too many requests. Please slow down and try again shortly.");
  }
}

export function clientKey(req: Request, scope: string): string {
  const forwarded = req.headers.get("x-forwarded-for") ?? "";
  const ip = forwarded.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";
  return `${scope}:${ip}`;
}

/* ------------------------------ validation ------------------------------ */

export function validateUsername(raw: unknown): string {
  if (typeof raw !== "string") throw new HttpError(400, "Username is required.");
  const username = raw.trim();
  if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) {
    throw new HttpError(400, "Username must be 3-20 characters: letters, numbers, underscore.");
  }
  return username;
}

export function validateEmail(raw: unknown): string {
  if (typeof raw !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(raw.trim())) {
    throw new HttpError(400, "Enter a valid email address.");
  }
  return raw.trim().toLowerCase();
}

export function validatePassword(raw: unknown): string {
  if (typeof raw !== "string" || raw.length < 8) throw new HttpError(400, "Password must be at least 8 characters.");
  if (!/[A-Za-z]/.test(raw) || !/[0-9]/.test(raw)) {
    throw new HttpError(400, "Password must include a letter and a number.");
  }
  if (raw.length > 200) throw new HttpError(400, "Password is too long.");
  return raw;
}

export function pickString(raw: unknown, fallback: string, max = 200): string {
  return typeof raw === "string" ? raw.trim().slice(0, max) : fallback;
}
