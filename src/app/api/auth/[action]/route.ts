import { and, desc, eq, or } from "drizzle-orm";
import { randomBytes } from "node:crypto";
import { db } from "@/db";
import { notifications, users, wallets } from "@/db/schema";
import {
  HttpError,
  clientKey,
  createSession,
  destroySession,
  ensureWallet,
  getCurrentUser,
  hashPassword,
  jsonError,
  pickString,
  rateLimit,
  readJson,
  toPublicUser,
  validateEmail,
  validatePassword,
  validateUsername,
  verifyPassword,
} from "@/lib/auth";
import { unreadNotificationCount } from "@/lib/server-game";
import { AVATARS } from "@/lib/game-config";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ action: string }> };

async function sessionPayload(userId: string) {
  const rows = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  const user = rows[0];
  if (!user) throw new HttpError(404, "Player not found.");
  const wallet = await ensureWallet(user.id);
  const unread = await unreadNotificationCount(user.id);
  const recent = await db
    .select()
    .from(notifications)
    .where(eq(notifications.userId, user.id))
    .orderBy(desc(notifications.createdAt))
    .limit(8);
  return {
    user: toPublicUser(user, { self: true, balance: Number(wallet?.balance ?? 0) }),
    unread,
    notifications: recent.map((n) => ({
      id: n.id,
      title: n.title,
      body: n.body,
      type: n.type,
      href: n.href,
      isRead: n.isRead,
      createdAt: n.createdAt.toISOString(),
    })),
  };
}

export async function POST(req: Request, ctx: Ctx) {
  const { action } = await ctx.params;
  try {
    if (action === "register") {
      rateLimit(clientKey(req, "register"), 8, 60_000);
      const body = await readJson(req);
      const username = validateUsername(body.username);
      const email = validateEmail(body.email);
      const password = validatePassword(body.password);
      const existing = await db
        .select({ id: users.id, email: users.email, usernameLower: users.usernameLower })
        .from(users)
        .where(or(eq(users.email, email), eq(users.usernameLower, username.toLowerCase())))
        .limit(1);
      if (existing[0]) {
        throw new HttpError(409, existing[0].email === email ? "That email is already registered." : "That username is taken.");
      }
      const passwordHash = await hashPassword(password);
      const avatar = AVATARS[Math.floor(Math.random() * AVATARS.length)];
      const inserted = await db
        .insert(users)
        .values({
          username,
          usernameLower: username.toLowerCase(),
          email,
          passwordHash,
          avatar,
          provider: "password",
        })
        .returning();
      const user = inserted[0];
      await ensureWallet(user.id);
      await db.insert(notifications).values({
        userId: user.id,
        type: "welcome",
        title: "Welcome to Royal Chess",
        body: "Your 25,000 coin royal stipend has been granted. Claim your daily reward and enter the arena.",
        href: "/wallet",
      });
      await createSession(user.id, req.headers.get("user-agent") ?? "");
      return Response.json(await sessionPayload(user.id), { status: 201 });
    }

    if (action === "login") {
      rateLimit(clientKey(req, "login"), 12, 60_000);
      const body = await readJson(req);
      const identifier = pickString(body.email ?? body.username, "", 200).toLowerCase();
      if (!identifier) throw new HttpError(400, "Enter your email or username.");
      const password = typeof body.password === "string" ? body.password : "";
      const rows = await db
        .select()
        .from(users)
        .where(or(eq(users.email, identifier), eq(users.usernameLower, identifier)))
        .limit(1);
      const user = rows[0];
      if (!user || !(await verifyPassword(password, user.passwordHash))) {
        throw new HttpError(401, "Incorrect credentials. Please try again.");
      }
      if (user.isBanned) throw new HttpError(403, `Account suspended: ${user.banReason ?? "fair play review"}`);
      await db.update(users).set({ lastSeenAt: new Date() }).where(eq(users.id, user.id));
      await createSession(user.id, req.headers.get("user-agent") ?? "");
      return Response.json(await sessionPayload(user.id));
    }

    if (action === "logout") {
      await destroySession();
      return Response.json({ ok: true });
    }

    if (action === "recover") {
      rateLimit(clientKey(req, "recover"), 5, 300_000);
      const body = await readJson(req);
      const email = validateEmail(body.email);
      const rows = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
      // Always generic: never reveal whether an account exists.
      if (rows[0]) {
        await db.insert(notifications).values({
          userId: rows[0].id,
          type: "security",
          title: "Password reset requested",
          body: "If you requested a reset, contact arena support from the email on file. Configure RESEND_API_KEY to enable automated reset emails.",
        });
      }
      return Response.json({
        ok: true,
        message: "If that address is registered, recovery instructions will be sent by the arena concierge.",
      });
    }

    throw new HttpError(404, "Unknown auth action.");
  } catch (err) {
    return jsonError(err);
  }
}

export async function GET(req: Request, ctx: Ctx) {
  const { action } = await ctx.params;
  const url = new URL(req.url);
  try {
    if (action === "me") {
      const user = await getCurrentUser();
      if (!user) return Response.json({ user: null, unread: 0, notifications: [] });
      return Response.json(await sessionPayload(user.id));
    }

    if (action === "google-start") {
      const clientId = process.env.GOOGLE_CLIENT_ID;
      if (!clientId) {
        return Response.redirect(new URL("/login?error=google_unconfigured", url.origin), 302);
      }
      const redirectUri = `${url.origin}/api/auth/google-callback`;
      const state = randomBytes(16).toString("hex");
      const googleUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
      googleUrl.searchParams.set("client_id", clientId);
      googleUrl.searchParams.set("redirect_uri", redirectUri);
      googleUrl.searchParams.set("response_type", "code");
      googleUrl.searchParams.set("scope", "openid email profile");
      googleUrl.searchParams.set("state", state);
      googleUrl.searchParams.set("prompt", "select_account");
      const response = Response.redirect(googleUrl.toString(), 302);
      response.headers.append(
        "Set-Cookie",
        `rc_oauth_state=${state}; Path=/; HttpOnly; SameSite=Lax; Max-Age=600${process.env.NODE_ENV === "production" ? "; Secure" : ""}`,
      );
      return response;
    }

    if (action === "google-callback") {
      const code = url.searchParams.get("code");
      const clientId = process.env.GOOGLE_CLIENT_ID;
      const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
      if (!clientId || !clientSecret) return Response.redirect(new URL("/login?error=google_unconfigured", url.origin), 302);
      if (!code) return Response.redirect(new URL("/login?error=google_denied", url.origin), 302);
      const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          code,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: `${url.origin}/api/auth/google-callback`,
          grant_type: "authorization_code",
        }),
      });
      if (!tokenRes.ok) return Response.redirect(new URL("/login?error=google_token", url.origin), 302);
      const tokens = (await tokenRes.json()) as { access_token?: string };
      if (!tokens.access_token) return Response.redirect(new URL("/login?error=google_token", url.origin), 302);
      const infoRes = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
        headers: { authorization: `Bearer ${tokens.access_token}` },
      });
      if (!infoRes.ok) return Response.redirect(new URL("/login?error=google_profile", url.origin), 302);
      const info = (await infoRes.json()) as { id: string; email: string; name?: string; picture?: string };
      const email = validateEmail(info.email);
      const rows = await db.select().from(users).where(or(eq(users.googleId, info.id), eq(users.email, email))).limit(1);
      let userId: string;
      if (rows[0]) {
        if (rows[0].isBanned) return Response.redirect(new URL("/login?error=suspended", url.origin), 302);
        userId = rows[0].id;
        await db.update(users).set({ googleId: info.id, provider: "google", lastSeenAt: new Date() }).where(eq(users.id, userId));
      } else {
        const base = (info.name ?? email.split("@")[0]).replace(/[^a-zA-Z0-9_]/g, "").slice(0, 16) || "royal_player";
        let username = base;
        for (let i = 0; i < 8; i += 1) {
          const taken = await db
            .select({ id: users.id })
            .from(users)
            .where(eq(users.usernameLower, username.toLowerCase()))
            .limit(1);
          if (!taken[0]) break;
          username = `${base.slice(0, 12)}${Math.floor(Math.random() * 9999)}`;
        }
        const created = await db
          .insert(users)
          .values({
            username,
            usernameLower: username.toLowerCase(),
            email,
            provider: "google",
            googleId: info.id,
            avatar: "♔",
          })
          .returning();
        userId = created[0].id;
        await ensureWallet(userId);
        await db.insert(notifications).values({
          userId,
          type: "welcome",
          title: "Welcome to Royal Chess",
          body: "Signed in with Google. Your 25,000 coin royal stipend is in your wallet.",
          href: "/wallet",
        });
      }
      await createSession(userId, req.headers.get("user-agent") ?? "");
      return Response.redirect(new URL("/play", url.origin), 302);
    }

    throw new HttpError(404, "Unknown auth action.");
  } catch (err) {
    return jsonError(err);
  }
}

export async function PATCH(req: Request, ctx: Ctx) {
  const { action } = await ctx.params;
  try {
    if (action !== "notifications-read") throw new HttpError(404, "Unknown auth action.");
    const user = await getCurrentUser();
    if (!user) throw new HttpError(401, "Sign in first.");
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(and(eq(notifications.userId, user.id), eq(notifications.isRead, false)));
    const wallet = await db.select({ balance: wallets.balance }).from(wallets).where(eq(wallets.userId, user.id)).limit(1);
    return Response.json({ ok: true, balance: Number(wallet[0]?.balance ?? 0) });
  } catch (err) {
    return jsonError(err);
  }
}
