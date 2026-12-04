"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Copy, Hash, Loader2, Search, Share2, Swords, Users, X } from "lucide-react";
import { useSession, useSettings, useToast } from "@/components/providers";
import { Chip, Coin, CopyButton, EmptyState, ErrorNotice, Panel, SectionTitle, Tabs } from "@/components/ui";
import { COIN_ROOMS, TIME_CONTROLS, findTimeControl } from "@/lib/game-config";
import { api, post } from "@/lib/client-api";
import type { GameDto } from "@/lib/types";
import { playSound } from "@/lib/sound";

type Mode = "ranked" | "casual" | "coin";

type FriendRow = { id: string; status: string; direction: string; player: { id: string; username: string; avatar: string; avatarColor: string; rating: number; online: boolean } | null };
type FriendsData = { friends: FriendRow[]; incoming: FriendRow[]; outgoing: FriendRow[]; blocked: FriendRow[] };

export function OnlineLobby({ initialFee = 0 }: { initialFee?: number }) {
  const { user, balance, refresh } = useSession();
  const { settings } = useSettings();
  const { push } = useToast();
  const router = useRouter();
  const [mode, setMode] = useState<Mode>(initialFee ? "coin" : "ranked");
  const [timeControlId, setTimeControlId] = useState(user?.preferredCategory === "bullet" ? "1+0" : "5+0");
  const [fee, setFee] = useState(initialFee);
  const [searching, setSearching] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [position, setPosition] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [liveGames, setLiveGames] = useState<GameDto[]>([]);
  const startedRef = useRef(0);

  const loadLobby = useCallback(async () => {
    try {
      const data = await api<{ games: GameDto[] }>("/api/game?view=live&limit=6");
      setLiveGames(data.games);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    void loadLobby();
    const interval = setInterval(() => void loadLobby(), 12_000);
    return () => clearInterval(interval);
  }, [loadLobby]);

  const poll = useCallback(async () => {
    try {
      const data = await api<{ status: string; gameId?: string; position?: number; elapsedMs?: number }>("/api/matchmaking");
      if (data.status === "matched" && data.gameId) {
        playSound("reward", settings.soundEnabled);
        router.push(`/game/${data.gameId}`);
        return;
      }
      if (data.status === "idle" || data.status === "expired") {
        setSearching(false);
        if (data.status === "expired") push("The search expired. Join the queue again.", "info");
      }
      if (data.position) setPosition(data.position);
      if (data.elapsedMs !== undefined) setElapsed(data.elapsedMs);
    } catch {
      /* keep polling */
    }
  }, [push, router, settings.soundEnabled]);

  useEffect(() => {
    if (!searching) return;
    const interval = setInterval(() => {
      void poll();
      setElapsed(Date.now() - startedRef.current);
    }, 1800);
    return () => clearInterval(interval);
  }, [searching, poll]);

  const start = async () => {
    if (!user) {
      router.push("/login");
      return;
    }
    setError(null);
    try {
      const data = await post<{ status: string; gameId?: string; position?: number }>("/api/matchmaking", {
        mode,
        timeControlId,
        entryFee: mode === "coin" ? fee : 0,
      });
      if (data.status === "matched" && data.gameId) {
        playSound("reward", settings.soundEnabled);
        router.push(`/game/${data.gameId}`);
        return;
      }
      startedRef.current = Date.now();
      setSearching(true);
      setElapsed(0);
      setPosition(data.position ?? 1);
      playSound("click", settings.soundEnabled);
      void refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Matchmaking failed.");
      playSound("error", settings.soundEnabled);
    }
  };

  const cancel = async () => {
    await api("/api/matchmaking", { method: "DELETE" }).catch(() => null);
    setSearching(false);
  };

  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <Panel className="relative overflow-hidden">
        <div className="hero-glow" />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="eyebrow">Global matchmaking</div>
            <h2 className="font-display text-xl text-cream-100">Find your equal</h2>
          </div>
          <Chip tone="live"><span className="dot-live" /> {liveGames.length} boards live</Chip>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <Tabs
            tabs={[
              { id: "ranked", label: "Ranked" },
              { id: "casual", label: "Casual" },
              { id: "coin", label: "Coin room" },
            ]}
            active={mode}
            onChange={(id) => setMode(id)}
          />
          <span className="text-[0.68rem] text-cream-300/55">
            {mode === "ranked" ? "ELO on the line · paired by rating" : mode === "casual" ? "No rating change · still server-validated" : "Both players pay the same entry fee"}
          </span>
        </div>

        <div className="mt-3">
          <SectionTitle>Time control</SectionTitle>
          <div className="flex flex-wrap gap-1.5">
            {TIME_CONTROLS.map((control) => (
              <button
                key={control.id}
                type="button"
                onClick={() => setTimeControlId(control.id)}
                className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                  timeControlId === control.id ? "border-gold-300 bg-gold-500/20 text-gold-100" : "border-gold-500/18 bg-black/30 text-cream-300/70 hover:border-gold-500/45"
                }`}
              >
                {control.label}
                <span className="ml-1 text-[0.56rem] uppercase tracking-wider opacity-60">{control.category}</span>
              </button>
            ))}
          </div>
        </div>

        {mode === "coin" ? (
          <div className="mt-3">
            <SectionTitle right={<span className="text-[0.66rem] text-cream-300/50">Balance: <Coin amount={balance} /></span>}>Entry chamber</SectionTitle>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {COIN_ROOMS.map((room) => (
                <button
                  key={room.index}
                  type="button"
                  onClick={() => setFee(room.entryFee)}
                  className={`rounded-lg border px-2 py-1.5 text-left transition ${
                    fee === room.entryFee ? "border-gold-300 bg-gold-500/15" : "border-gold-500/18 bg-black/25 hover:border-gold-500/45"
                  }`}
                >
                  <div className="truncate text-[0.74rem] text-cream-100">{room.name}</div>
                  <div className="flex items-center justify-between text-[0.64rem]">
                    <Coin amount={room.entryFee} className="text-gold-200" />
                    <span className="text-emerald-300/85">win {room.reward.toLocaleString()}</span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {error ? <div className="mt-3"><ErrorNotice message={error} /></div> : null}

        <div className="mt-4">
          {searching ? (
            <div className="panel-inset flex flex-col items-center gap-2 p-4 text-center">
              <div className="relative">
                <span className="absolute inset-0 animate-ping rounded-full bg-gold-500/25" />
                <span className="relative grid h-12 w-12 place-items-center rounded-full border border-gold-500/50 bg-black/60"><Search size={20} className="text-gold-300" /></span>
              </div>
              <div className="font-display text-sm text-cream-100">Seeking an opponent…</div>
              <p className="text-xs text-cream-300/60">
                {findTimeControl(timeControlId).label} · {mode} · {Math.floor(elapsed / 1000)}s elapsed · queue position {position}
              </p>
              <p className="max-w-sm text-[0.7rem] leading-snug text-cream-300/45">
                Pairing scans real waiting players in the database. Open a second browser or invite a friend to see a live match appear here.
              </p>
              <button type="button" className="btn btn-ghost btn-sm" onClick={cancel}><X size={13} /> Cancel search</button>
            </div>
          ) : (
            <button type="button" className="btn btn-lg w-full" onClick={start}>
              <Swords size={16} /> {user ? "Find me an opponent" : "Sign in to enter matchmaking"}
            </button>
          )}
        </div>
        <p className="mt-2 text-center text-[0.68rem] text-cream-300/45">
          Server authority: clocks, moves and results are all validated in PostgreSQL. Rating is per format.
        </p>
      </Panel>

      <div className="space-y-3">
        <Panel>
          <SectionTitle>Spectate</SectionTitle>
          {liveGames.length === 0 ? (
            <EmptyState title="No live boards" hint="Public ranked matches appear here while they are in play." icon="👁" />
          ) : (
            <div className="space-y-1.5">
              {liveGames.map((game) => (
                <Link key={game.id} href={`/game/${game.id}`} className="block rounded-lg border border-gold-500/15 bg-black/25 px-2.5 py-2 transition hover:border-gold-400/50">
                  <div className="flex items-center justify-between text-[0.76rem]">
                    <span className="truncate text-cream-100">{game.white.name} <span className="text-cream-300/40">vs</span> {game.black.name}</span>
                    <span className="chip chip-live !px-1.5 !py-0 !text-[0.5rem]">live</span>
                  </div>
                  <div className="text-[0.62rem] text-cream-300/45">{game.timeControlId} · {game.rated ? "ranked" : "casual"} · {game.moves.length} plies</div>
                </Link>
              ))}
            </div>
          )}
        </Panel>
        <Panel>
          <SectionTitle>How pairing works</SectionTitle>
          <ol className="space-y-1.5 text-[0.74rem] leading-snug text-cream-300/70">
            <li><strong className="text-gold-300">1.</strong> Your entry joins the server queue for that exact time control and mode.</li>
            <li><strong className="text-gold-300">2.</strong> The nearest waiting rating is claimed atomically — nobody is paired twice.</li>
            <li><strong className="text-gold-300">3.</strong> A game row is created, colours are drawn and both clocks start on the server.</li>
            <li><strong className="text-gold-300">4.</strong> Refresh-safe polling keeps both boards and clocks in sync.</li>
          </ol>
        </Panel>
      </div>
    </div>
  );
}

export function FriendsLobby({ initialCode = "" }: { initialCode?: string }) {
  const { user, refresh } = useSession();
  const { push } = useToast();
  const { settings } = useSettings();
  const router = useRouter();
  const [timeControlId, setTimeControlId] = useState("10+0");
  const [hostColor, setHostColor] = useState<"white" | "black">("white");
  const [code, setCode] = useState(initialCode.toUpperCase());
  const [room, setRoom] = useState<GameDto | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [social, setSocial] = useState<FriendsData | null>(null);
  const [friendName, setFriendName] = useState("");

  const loadSocial = useCallback(() => {
    api<FriendsData>("/api/social")
      .then((data) => setSocial(data))
      .catch(() => setSocial(null));
  }, []);

  useEffect(() => {
    if (user) loadSocial();
  }, [user, loadSocial]);

  const socialAction = async (action: string, payload: Record<string, unknown>) => {
    try {
      await post("/api/social", { action, ...payload });
      loadSocial();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed");
    }
  };

  const shareUrl = typeof window !== "undefined" && room?.joinCode ? `${window.location.origin}/play/friends?code=${room.joinCode}` : "";

  const createRoom = async () => {
    if (!user) return router.push("/login");
    setBusy(true);
    setError(null);
    try {
      const data = await post<{ game: GameDto }>("/api/rooms", { action: "create", timeControlId, hostColor });
      setRoom(data.game);
      playSound("reward", settings.soundEnabled);
      void refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create the chamber.");
    } finally {
      setBusy(false);
    }
  };

  const joinRoom = async (joinCode: string) => {
    if (!user) return router.push("/login");
    setBusy(true);
    setError(null);
    try {
      const data = await post<{ game: GameDto }>("/api/rooms", { action: "join", code: joinCode });
      router.push(`/game/${data.game.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not join that chamber.");
      playSound("error", settings.soundEnabled);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!initialCode) return;
    // show a preview of the invited chamber
    api<{ game: GameDto }>(`/api/rooms?code=${initialCode}`)
      .then((data) => setRoom(data.game))
      .catch(() => setError("That invitation code is not valid."));
  }, [initialCode]);

  useEffect(() => {
    if (!room || room.status !== "waiting") return;
    const interval = setInterval(async () => {
      try {
        const data = await api<{ game: GameDto }>(`/api/game/${room.id}?chat=0`);
        if (data.game.status === "active") {
          playSound("win", settings.soundEnabled);
          router.push(`/game/${data.game.id}`);
        }
      } catch {
        /* ignore */
      }
    }, 2500);
    return () => clearInterval(interval);
  }, [room, router, settings.soundEnabled]);

  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <Panel className="relative overflow-hidden">
        <div className="hero-glow" />
        <div className="eyebrow">Create a private chamber</div>
        <h2 className="font-display text-xl text-cream-100">Invite a friend</h2>
        <p className="mt-1 text-[0.8rem] text-cream-300/70">Choose the terms, then share the code or invitation link. The board starts the moment they arrive.</p>

        <div className="mt-3 space-y-3">
          <div>
            <span className="label">Time control</span>
            <div className="flex flex-wrap gap-1.5">
              {TIME_CONTROLS.map((tc) => (
                <button
                  key={tc.id}
                  type="button"
                  onClick={() => setTimeControlId(tc.id)}
                  className={`rounded-lg border px-2 py-1 text-xs font-semibold transition ${
                    timeControlId === tc.id ? "border-gold-300 bg-gold-500/20 text-gold-100" : "border-gold-500/18 bg-black/30 text-cream-300/70"
                  }`}
                >
                  {tc.label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <span className="label">Host colour</span>
            <div className="flex gap-1.5">
              {(["white", "black"] as const).map((side) => (
                <button
                  key={side}
                  type="button"
                  onClick={() => setHostColor(side)}
                  className={`flex-1 rounded-lg border px-2 py-1.5 text-xs font-semibold capitalize transition ${hostColor === side ? "border-gold-300 bg-gold-500/15 text-gold-100" : "border-gold-500/18 bg-black/25 text-cream-300/70"}`}
                >
                  {side === "white" ? "♔ White" : "♚ Black"}
                </button>
              ))}
            </div>
          </div>

          {room ? (
            <div className="panel-inset p-3 text-center">
              <div className="stat-label">Chamber code</div>
              <div className="my-1 font-mono text-2xl tracking-[0.35em] text-gold-200">{room.joinCode}</div>
              <div className="mb-2 text-[0.68rem] text-cream-300/55">{room.timeControlId} · {room.rated ? "rated" : "casual"} · waiting for a challenger</div>
              <div className="flex flex-wrap justify-center gap-1.5">
                <CopyButton value={shareUrl} label="Copy invite" />
                <a href={`/game/${room.id}`} className="btn btn-ghost btn-sm">Open waiting room</a>
                {typeof navigator !== "undefined" && "share" in navigator ? (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      void navigator.share({ title: "Royal Chess invitation", text: `Join my chamber ${room.joinCode}`, url: shareUrl }).catch(() => null);
                    }}
                  >
                    <Share2 size={12} /> Share
                  </button>
                ) : null}
              </div>
              <div className="mt-2 flex items-center justify-center gap-1 text-[0.66rem] text-cream-300/45"><Loader2 size={11} className="animate-spin" /> listening for your friend</div>
            </div>
          ) : (
            <button type="button" className="btn w-full" onClick={createRoom} disabled={busy}>
              <Users size={15} /> {busy ? "Opening chamber…" : user ? "Create chamber" : "Sign in to create"}
            </button>
          )}
        </div>
      </Panel>

      <div className="space-y-3">
        <Panel>
          <div className="eyebrow">Join a chamber</div>
          <h2 className="font-display text-xl text-cream-100">Enter a friend&apos;s code</h2>
          <form
            className="mt-3 flex gap-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              void joinRoom(code);
            }}
          >
            <div className="relative flex-1">
              <Hash size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gold-400/70" />
              <input className="field pl-9 font-mono uppercase tracking-[0.28em]" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} placeholder="ABC123" />
            </div>
            <button type="submit" className="btn" disabled={busy || code.length < 4}>Join</button>
          </form>
          <p className="mt-2 text-[0.7rem] leading-snug text-cream-300/50">
            Private chambers are unrated, supporting custom time controls. Entry fees and coins never change hands in friend games.
          </p>
          {room && room.status === "waiting" && room.joinCode ? (
            <div className="mt-3 rounded-lg border border-gold-500/25 bg-gold-500/8 p-2.5 text-center">
              <p className="text-[0.72rem] text-cream-300/70">Sharing an invitation for <span className="font-mono text-gold-200">{room.joinCode}</span></p>
              <div className="mt-1 flex justify-center gap-1.5">
                <button type="button" className="btn btn-sm" onClick={() => void joinRoom(room.joinCode as string)}>Join this chamber</button>
                <CopyButton value={shareUrl} label="Copy link" />
              </div>
            </div>
          ) : null}
          {error ? <div className="mt-2"><ErrorNotice message={error} /></div> : null}
        </Panel>

        <Panel>
          <SectionTitle right={social ? <span className="text-[0.64rem] text-cream-300/45">{social.friends.length} friends</span> : null}>Royal friends</SectionTitle>
          {!user ? (
            <EmptyState icon="🤝" title="Sign in to build your court" hint="Friends can see your online status and receive private invitations." />
          ) : !social ? (
            <p className="text-xs text-cream-300/55">Loading your court…</p>
          ) : (
            <>
              <form
                className="mb-2 flex gap-1.5"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!friendName.trim()) return;
                  void socialAction("request", { username: friendName.trim() });
                  setFriendName("");
                }}
              >
                <input className="field !min-h-9 !py-1 text-xs" value={friendName} onChange={(e) => setFriendName(e.target.value)} placeholder="Player username" maxLength={20} />
                <button type="submit" className="btn btn-sm">Invite</button>
              </form>
              {social.incoming.length > 0 ? (
                <div className="mb-2 space-y-1">
                  <div className="font-display text-[0.58rem] uppercase tracking-[0.14em] text-gold-300">Requests</div>
                  {social.incoming.map((req) => (
                    <div key={req.id} className="flex items-center gap-1.5 rounded-lg border border-gold-500/20 bg-black/30 px-2 py-1">
                      <span className="min-w-0 flex-1 truncate text-[0.74rem]">{req.player?.username ?? "Player"}</span>
                      <button type="button" className="btn btn-sm !min-h-7 !px-2 !text-[0.6rem]" onClick={() => void socialAction("accept", { id: req.id })}>Accept</button>
                      <button type="button" className="btn btn-ghost btn-sm !min-h-7 !px-2 !text-[0.6rem]" onClick={() => void socialAction("decline", { id: req.id })}>Decline</button>
                    </div>
                  ))}
                </div>
              ) : null}
              <div className="max-h-44 space-y-1 overflow-y-auto slim-scroll">
                {social.friends.length === 0 ? (
                  <p className="py-2 text-center text-[0.72rem] text-cream-300/50">No friends yet. Invite a rival by username.</p>
                ) : (
                  social.friends.map((friend) => (
                    <div key={friend.id} className="flex items-center gap-2 rounded-lg border border-gold-500/12 bg-black/25 px-2 py-1.5">
                      <span className="grid h-6 w-6 place-items-center rounded-full border border-gold-500/25 text-xs">{friend.player?.avatar}</span>
                      <span className="min-w-0 flex-1 truncate text-[0.75rem]">{friend.player?.username}</span>
                      <span className={`chip !px-1.5 !py-0 !text-[0.5rem] ${friend.player?.online ? "chip-live" : "chip-draw"}`}>{friend.player?.online ? "online" : "away"}</span>
                      <span className="text-[0.64rem] text-gold-300">{friend.player?.rating}</span>
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </Panel>

        <Panel>
          <div className="flex items-center gap-2 text-[0.74rem] text-cream-300/70">
            <Copy size={14} className="shrink-0 text-gold-300" />
            Invitations can be opened on any device — the code is unique, capped at six characters and single-use.
          </div>
        </Panel>
      </div>
    </div>
  );
}
