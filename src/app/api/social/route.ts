import { and, desc, eq, or } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, friendships, reports, users } from "@/db/schema";
import { HttpError, clientKey, jsonError, pickString, rateLimit, readJson, requireUser } from "@/lib/auth";
import { notify } from "@/lib/server-game";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requireUser();
    const links = await db
      .select()
      .from(friendships)
      .where(or(eq(friendships.requesterId, user.id), eq(friendships.addresseeId, user.id)))
      .orderBy(desc(friendships.updatedAt));
    const ids = new Set<string>();
    for (const link of links) {
      ids.add(link.requesterId === user.id ? link.addresseeId : link.requesterId);
    }
    const profiles = ids.size ? await db.select().from(users).where(or(...[...ids].map((id) => eq(users.id, id)))) : [];
    const shaped = links.map((link) => {
      const otherId = link.requesterId === user.id ? link.addresseeId : link.requesterId;
      const other = profiles.find((p) => p.id === otherId);
      return {
        id: link.id,
        status: link.status,
        direction: link.requesterId === user.id ? "outgoing" : "incoming",
        player: other
          ? {
              id: other.id,
              username: other.username,
              avatar: other.avatar,
              avatarColor: other.avatarColor,
              rating: other.rating,
              wins: other.wins,
              gamesPlayed: other.gamesPlayed,
              online: Date.now() - other.lastSeenAt.getTime() < 5 * 60 * 1000,
            }
          : null,
      };
    });
    return Response.json({
      friends: shaped.filter((s) => s.status === "accepted" && s.player),
      incoming: shaped.filter((s) => s.status === "pending" && s.direction === "incoming"),
      outgoing: shaped.filter((s) => s.status === "pending" && s.direction === "outgoing"),
      blocked: shaped.filter((s) => s.status === "blocked" && s.direction === "outgoing"),
    });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    const body = await readJson(req);
    const action = String(body.action ?? "");
    rateLimit(clientKey(req, `social:${action}`), 30, 60_000);

    if (action === "request") {
      const username = pickString(body.username, "", 20);
      if (!username) throw new HttpError(400, "Enter a username.");
      const [target] = await db.select().from(users).where(eq(users.usernameLower, username.toLowerCase())).limit(1);
      if (!target) throw new HttpError(404, "No player found with that name.");
      if (target.id === user.id) throw new HttpError(400, "You cannot befriend yourself.");
      if (!target.allowFriendRequests) throw new HttpError(403, "This player is not accepting friend requests.");
      const existing = await db
        .select()
        .from(friendships)
        .where(
          or(
            and(eq(friendships.requesterId, user.id), eq(friendships.addresseeId, target.id)),
            and(eq(friendships.requesterId, target.id), eq(friendships.addresseeId, user.id)),
          ),
        )
        .limit(1);
      if (existing[0]) throw new HttpError(409, "A connection with this player already exists.");
      const [created] = await db
        .insert(friendships)
        .values({ requesterId: user.id, addresseeId: target.id, status: "pending" })
        .returning();
      await notify(target.id, {
        type: "friend",
        title: "New friend request",
        body: `${user.username} requests a place on your royal friends list.`,
        href: "/play/friends",
      });
      return Response.json({ friendship: created }, { status: 201 });
    }

    if (action === "accept" || action === "decline" || action === "remove") {
      const id = pickString(body.id, "", 64);
      const [link] = await db.select().from(friendships).where(eq(friendships.id, id)).limit(1);
      if (!link) throw new HttpError(404, "Request not found.");
      if (link.addresseeId !== user.id && link.requesterId !== user.id) throw new HttpError(403, "Not your request.");
      if (action === "accept") {
        if (link.addresseeId !== user.id) throw new HttpError(403, "Only the recipient can accept.");
        const [updated] = await db.update(friendships).set({ status: "accepted", updatedAt: new Date() }).where(eq(friendships.id, id)).returning();
        await notify(link.requesterId, {
          type: "friend",
          title: "Friend request accepted",
          body: `${user.username} accepted your request. Challenge them to a private room!`,
          href: "/play/friends",
        });
        return Response.json({ friendship: updated });
      }
      await db.delete(friendships).where(eq(friendships.id, id));
      return Response.json({ ok: true });
    }

    if (action === "block") {
      const username = pickString(body.username, "", 20);
      const [target] = await db.select().from(users).where(eq(users.usernameLower, username.toLowerCase())).limit(1);
      if (!target) throw new HttpError(404, "No player found with that name.");
      if (target.id === user.id) throw new HttpError(400, "You cannot block yourself.");
      await db
        .delete(friendships)
        .where(
          or(
            and(eq(friendships.requesterId, user.id), eq(friendships.addresseeId, target.id)),
            and(eq(friendships.requesterId, target.id), eq(friendships.addresseeId, user.id)),
          ),
        );
      await db.insert(friendships).values({ requesterId: user.id, addresseeId: target.id, status: "blocked" });
      await db.insert(auditLogs).values({ actorId: user.id, action: "social.block", entity: `user:${target.id}` });
      return Response.json({ ok: true });
    }

    if (action === "report") {
      const username = pickString(body.username, "", 20);
      const reason = pickString(body.reason, "unsporting behaviour", 120);
      const details = pickString(body.details, "", 600);
      const [target] = await db.select().from(users).where(eq(users.usernameLower, username.toLowerCase())).limit(1);
      if (!target) throw new HttpError(404, "No player found with that name.");
      await db.insert(reports).values({
        reporterId: user.id,
        reportedUserId: target.id,
        gameId: typeof body.gameId === "string" && /^[0-9a-f-]{36}$/i.test(body.gameId) ? body.gameId : null,
        reason,
        details,
      });
      await db.insert(auditLogs).values({ actorId: user.id, action: "fairplay.report", entity: `user:${target.id}`, metadata: { reason } });
      return Response.json({ ok: true, message: "Report received. The fair-play council will review this match." }, { status: 201 });
    }

    throw new HttpError(400, "Unknown social action.");
  } catch (err) {
    return jsonError(err);
  }
}
