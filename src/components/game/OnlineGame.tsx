"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Chess } from "chess.js";
import { Clock, Copy, Flag, FlipVertical2, Handshake, MessageSquare, RotateCcw, Send, ShieldAlert, Users } from "lucide-react";
import ChessBoard, { PieceGlyph, type BoardMove } from "@/components/board/ChessBoard";
import { useSession, useSettings, useToast } from "@/components/providers";
import { Avatar, Chip, Coin, CopyButton, ErrorNotice, Modal, Panel, SectionTitle, Spinner } from "@/components/ui";
import { formatClock } from "@/lib/chess-utils";
import { playSound } from "@/lib/sound";
import { api, post } from "@/lib/client-api";
import type { GameDto } from "@/lib/types";

type ChatMessage = { id: string; username: string; body: string; createdAt: string };

export default function OnlineGame({ gameId }: { gameId: string }) {
  const { user, settings, updateSettings } = useSettingsAndSettings();
  const { refresh } = useSession();
  const { push } = useToast();
  const [game, setGame] = useState<GameDto | null>(null);
  const [chat, setChat] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [orientation, setOrientation] = useState<"white" | "black">("white");
  const [confirmResign, setConfirmResign] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState("Unsporting behaviour");
  const [now, setNow] = useState(Date.now());
  const offsetRef = useRef(0);
  const lastPlyRef = useRef(0);
  const [showResult, setShowResult] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await api<{ game: GameDto; chat: ChatMessage[] }>(`/api/game/${gameId}`);
      offsetRef.current = data.game.serverTime - Date.now();
      setGame(data.game);
      setChat(data.chat);
      setError(null);
      if (data.game.status === "finished") setShowResult(true);
      if (data.game.viewerSide) setOrientation(data.game.viewerSide);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reach the arena.");
    } finally {
      setLoading(false);
    }
  }, [gameId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, 1400);
    return () => clearInterval(interval);
  }, [load]);

  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(tick);
  }, []);

  // announce opponent moves with sound
  useEffect(() => {
    if (!game) return;
    if (game.moves.length > lastPlyRef.current && lastPlyRef.current > 0) {
      const chess = new Chess(game.fen);
      const kind = chess.isCheckmate() ? "checkmate" : chess.isCheck() ? "check" : "move";
      playSound(kind, settings.soundEnabled);
    }
    lastPlyRef.current = game.moves.length;
  }, [game, settings.soundEnabled]);

  const submit = async (move: BoardMove) => {
    if (!game || pending) return;
    setPending(true);
    try {
      const data = await post<{ game: GameDto }>(`/api/game/${gameId}`, { action: "move", ...move });
      offsetRef.current = data.game.serverTime - Date.now();
      setGame(data.game);
      if (data.game.status === "finished") {
        setShowResult(true);
        void refresh();
      }
    } catch (err) {
      push(err instanceof Error ? err.message : "Move rejected", "error");
      playSound("error", settings.soundEnabled);
      void load();
    } finally {
      setPending(false);
    }
  };

  const act = async (action: string, extra: Record<string, unknown> = {}) => {
    setPending(true);
    try {
      const data = await post<{ game?: GameDto; chat?: ChatMessage[] }>(`/api/game/${gameId}`, { action, ...extra });
      if (data.game) {
        offsetRef.current = data.game.serverTime - Date.now();
        setGame(data.game);
        if (data.game.status === "finished") setShowResult(true);
      }
      if (data.chat) setChat(data.chat);
      void refresh();
    } catch (err) {
      push(err instanceof Error ? err.message : "Action failed", "error");
    } finally {
      setPending(false);
    }
  };

  const remaining = (side: "white" | "black") => {
    if (!game) return 0;
    const base = side === "white" ? game.white.ms : game.black.ms;
    if (game.status !== "active" || !game.turnStartedAt) return base;
    const chess = new Chess(game.fen);
    const current = chess.turn() === "w" ? "white" : "black";
    if (current !== side) return base;
    const elapsed = now + offsetRef.current - new Date(game.turnStartedAt).getTime();
    return Math.max(0, base - elapsed);
  };

  const viewerSide = game?.viewerSide ?? null;
  const isParticipant = Boolean(viewerSide);
  const opponent = useMemo(() => {
    if (!game) return null;
    return orientation === "white" ? game.black : game.white;
  }, [game, orientation]);
  const me = game ? (orientation === "white" ? game.white : game.black) : null;
  const isMyTurn = game?.status === "active" && me?.id === user?.id && (new Chess(game.fen).turn() === "w" ? orientation === "white" : orientation === "black");
  const shareUrl = typeof window !== "undefined" && game?.joinCode ? `${window.location.origin}/play/friends?code=${game.joinCode}` : "";

  if (loading) return <Spinner label="Opening the royal chamber…" />;
  if (error) return <ErrorNotice message={error} onRetry={() => void load()} />;
  if (!game) return <ErrorNotice message="Game not found." />;

  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_23rem]">
      <div className="min-w-0">
        <div className="mb-2 flex flex-wrap items-center gap-1.5">
          <Chip tone={game.status === "active" ? "live" : "draw"}>{game.status === "waiting" ? "Waiting room" : game.status === "active" ? "Live" : "Finished"}</Chip>
          <Chip>{game.timeControlId}</Chip>
          {game.rated ? <Chip>Ranked</Chip> : <Chip>Casual</Chip>}
          {game.entryFee > 0 ? <Chip><Coin amount={game.entryFee} /> room</Chip> : null}
          {game.mode === "friend" ? <Chip>Private chamber</Chip> : null}
          {!isParticipant ? <Chip tone="live"><Users size={11} /> Spectating</Chip> : null}
          <span className="ml-auto text-[0.68rem] text-cream-300/50">Game #{game.id.slice(0, 8)}</span>
        </div>

        <PlayerRow
          player={opponent}
          active={game.status === "active" && new Chess(game.fen).turn() === (orientation === "white" ? "b" : "w")}
          clock={formatClock(remaining(orientation === "white" ? "black" : "white"))}
          low={remaining(orientation === "white" ? "black" : "white") < 20_000}
        />

        <div className="relative mx-auto w-full max-w-[min(94vw,42rem)] xl:max-w-[46rem]">
          <ChessBoard
            fen={game.fen}
            orientation={orientation}
            onMove={submit}
            movable={isParticipant && game.status === "active" && isMyTurn ? (orientation === "white" ? "w" : "b") : "none"}
            lastMove={lastMoveFromSan(game.moves)}
            theme={settings.boardTheme}
            showCoordinates={settings.showCoordinates}
            soundEnabled={settings.soundEnabled}
            animationsEnabled={settings.animationsEnabled}
            autoPromote={settings.autoPromoteQueen}
            disabled={!isParticipant || game.status !== "active" || pending}
          />
          {game.status === "waiting" ? (
            <div className="absolute inset-0 z-30 grid place-items-center rounded-xl bg-black/75 p-4 backdrop-blur-sm">
              <div className="text-center">
                <div className="mx-auto mb-2 grid h-12 w-12 place-items-center rounded-full border border-gold-500/40 bg-gold-500/10">
                  <Users size={20} className="text-gold-300" />
                </div>
                <div className="font-display text-lg text-cream-100">Awaiting a challenger</div>
                {game.joinCode ? (
                  <>
                    <div className="my-2 rounded-lg border border-gold-500/40 bg-black/60 px-4 py-2 font-mono text-lg tracking-[0.35em] text-gold-200">{game.joinCode}</div>
                    <div className="flex flex-wrap justify-center gap-1.5">
                      <CopyButton value={shareUrl} label="Copy invite link" />
                      {typeof navigator !== "undefined" && "share" in navigator ? (
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigator.share?.({ title: "Royal Chess invitation", text: "Join my private royal chamber", url: shareUrl }).catch(() => null)}>
                          Share
                        </button>
                      ) : null}
                      {isParticipant ? <button type="button" className="btn btn-ghost btn-sm" onClick={() => act("abort")}>Close room</button> : null}
                    </div>
                  </>
                ) : (
                  <p className="text-sm text-cream-300/70">The table is being prepared.</p>
                )}
              </div>
            </div>
          ) : null}
          {pending ? <div className="absolute right-2 top-2 z-20 rounded-full bg-black/70 px-2 py-1 text-[0.62rem] uppercase tracking-widest text-gold-200">syncing…</div> : null}
        </div>

        <PlayerRow
          player={me}
          active={game.status === "active" && new Chess(game.fen).turn() === (orientation === "white" ? "w" : "b")}
          clock={formatClock(remaining(orientation))}
          low={remaining(orientation) < 20_000}
          you
        />

        <div className="mt-2 flex flex-wrap gap-1.5">
          <button className="btn btn-ghost btn-sm" onClick={() => setOrientation((o) => (o === "white" ? "black" : "white"))} type="button"><FlipVertical2 size={13} /> Flip</button>
          {isParticipant && game.status === "active" ? (
            <>
              <button className="btn btn-ghost btn-sm" onClick={() => act("draw-offer")} disabled={pending} type="button"><Handshake size={13} /> Offer draw</button>
              <button className="btn btn-ghost btn-sm" onClick={() => setConfirmResign(true)} type="button"><Flag size={13} /> Resign</button>
            </>
          ) : null}
          {isParticipant ? <button className="btn btn-ghost btn-sm" onClick={() => setReportOpen(true)} type="button"><ShieldAlert size={13} /> Report</button> : null}
          {game.status === "finished" ? <button className="btn btn-sm" onClick={() => act("rematch")} type="button"><RotateCcw size={13} /> Rematch</button> : null}
        </div>
      </div>

      <div className="space-y-3">
        {game.status === "active" && game.drawOfferBy && game.drawOfferBy !== viewerSide ? (
          <Panel className="border-gold-400/50">
            <SectionTitle>Draw offered</SectionTitle>
            <p className="text-sm text-cream-300/80">Your opponent offers a draw. Accept to split the point.</p>
            <div className="mt-2 flex gap-1.5">
              <button type="button" className="btn btn-sm flex-1" onClick={() => act("draw-accept")}>Accept</button>
              <button type="button" className="btn btn-ghost btn-sm flex-1" onClick={() => act("draw-decline")}>Decline</button>
            </div>
          </Panel>
        ) : null}

        <Panel padded={false} className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-gold-500/15 px-3 py-2">
            <span className="font-display text-[0.66rem] uppercase tracking-[0.18em] text-gold-300">Moves</span>
            <span className="text-[0.66rem] text-cream-300/50">{game.moves.length} plies</span>
          </div>
          <div className="max-h-56 overflow-y-auto p-2 slim-scroll">
            {game.moves.length === 0 ? <p className="px-2 py-3 text-center text-xs text-cream-300/50">No moves yet.</p> : null}
            {Array.from({ length: Math.ceil(game.moves.length / 2) }).map((_, index) => (
              <div key={index} className="move-row">
                <span className="text-[0.68rem] text-cream-300/40">{index + 1}.</span>
                <span className="move-san">{game.moves[index * 2]}</span>
                <span className="move-san">{game.moves[index * 2 + 1] ?? ""}</span>
              </div>
            ))}
          </div>
        </Panel>

        <Panel padded={false} className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-gold-500/15 px-3 py-2">
            <span className="font-display text-[0.66rem] uppercase tracking-[0.18em] text-gold-300"><MessageSquare size={11} className="mr-1 inline" /> Table chat</span>
            <span className="text-[0.62rem] text-cream-300/45">moderated</span>
          </div>
          <div className="max-h-48 space-y-1.5 overflow-y-auto p-2.5 slim-scroll">
            {chat.length === 0 ? <p className="py-2 text-center text-xs text-cream-300/45">Be the first to speak. Keep it gracious.</p> : null}
            {chat.map((c) => (
              <div key={c.id} className="text-[0.78rem] leading-snug">
                <span className={c.username === "Arena" ? "text-gold-400" : "text-gold-300"}>{c.username}</span>
                <span className="text-cream-300/45"> › </span>
                <span className="text-cream-200/90">{c.body}</span>
              </div>
            ))}
          </div>
          {isParticipant ? (
            <form
              className="flex gap-1.5 border-t border-gold-500/15 p-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (!message.trim()) return;
                void act("chat", { message });
                setMessage("");
              }}
            >
              <input className="field !min-h-9 !py-1.5 text-xs" value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Say something gracious…" maxLength={300} />
              <button type="submit" className="btn btn-sm !px-2.5" aria-label="Send"><Send size={13} /></button>
            </form>
          ) : null}
        </Panel>

        <Panel>
          <SectionTitle>Match integrity</SectionTitle>
          <ul className="space-y-1 text-[0.72rem] leading-snug text-cream-300/65">
            <li>· Every move is validated and timestamped by the server.</li>
            <li>· Clocks are server-authoritative; refreshes cannot add time.</li>
            <li>· Results and coin payouts are settled once, atomically.</li>
            <li className="flex items-center gap-1 text-cream-300/50"><Clock size={11} /> {game.incrementMs ? `${game.incrementMs / 1000}s increment per move` : "No increment"}</li>
          </ul>
        </Panel>
      </div>

      <Modal open={confirmResign} onClose={() => setConfirmResign(false)} title="Resign this game?" footer={
        <>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirmResign(false)}>Keep fighting</button>
          <button type="button" className="btn btn-danger btn-sm" onClick={() => { setConfirmResign(false); void act("resign"); }}>Resign</button>
        </>
      }>
        <p className="text-sm text-cream-300/80">Your opponent will be awarded the victory. Rated games will adjust your ELO.</p>
      </Modal>

      <Modal open={reportOpen} onClose={() => setReportOpen(false)} title="Report a fair-play concern" footer={
        <>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setReportOpen(false)}>Cancel</button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={async () => {
              const name = opponent?.name;
              if (!name) return;
              try {
                await post("/api/social", { action: "report", username: name, reason: reportReason, gameId: game.id });
                push("Report submitted to the fair-play council.", "success");
                setReportOpen(false);
              } catch (err) {
                push(err instanceof Error ? err.message : "Report failed", "error");
              }
            }}
          >
            Submit report
          </button>
        </>
      }>
        <label className="label" htmlFor="report-reason">Reason</label>
        <select id="report-reason" className="field" value={reportReason} onChange={(e) => setReportReason(e.target.value)}>
          <option>Unsporting behaviour</option>
          <option>Engine assistance suspected</option>
          <option>Abandoning games</option>
          <option>Offensive chat</option>
          <option>Other</option>
        </select>
        <p className="mt-2 text-xs text-cream-300/60">Reports are audited privately. Abuse of reporting is itself a fair-play violation.</p>
      </Modal>

      <Modal open={showResult} onClose={() => setShowResult(false)} title="Match result" footer={
        <>
          <Link href="/history" className="btn btn-ghost btn-sm">Game history</Link>
          {isParticipant && game.status === "finished" ? (
            <button type="button" className="btn btn-sm" onClick={() => act("rematch")}><RotateCcw size={13} /> Rematch</button>
          ) : null}
        </>
      }>
        <div className="text-center">
          <div className="mb-1.5 text-3xl">
            {game.result === "draw" ? "🤝" : viewerSide && game.result === viewerSide ? "👑" : "🛡"}
          </div>
          <div className="font-display text-xl text-cream-100">
            {game.result === "draw" ? "The game is drawn" : `${game.result === "white" ? "White" : "Black"} wins`}
          </div>
          <p className="mt-1 text-sm capitalize text-cream-300/70">{game.resultReason ?? "completed"}</p>
          {viewerSide ? (
            <div className="mt-3 grid grid-cols-2 gap-2">
              <div className="panel-inset p-2">
                <div className="stat-label">Your rating</div>
                <div className="font-display text-lg text-cream-100">
                  {viewerSide === "white" ? game.white.rating + game.white.eloDelta : game.black.rating + game.black.eloDelta}
                  <span className={`ml-1 text-xs ${(viewerSide === "white" ? game.white.eloDelta : game.black.eloDelta) >= 0 ? "text-emerald-300" : "text-red-300"}`}>
                    {(viewerSide === "white" ? game.white.eloDelta : game.black.eloDelta) >= 0 ? "+" : ""}
                    {viewerSide === "white" ? game.white.eloDelta : game.black.eloDelta}
                  </span>
                </div>
              </div>
              <div className="panel-inset p-2">
                <div className="stat-label">Coin room</div>
                <div className="font-display text-lg text-gold-200">
                  {game.entryFee > 0 ? (game.result === viewerSide ? `+${Math.floor(game.entryFee * 1.8).toLocaleString()}` : `−${game.entryFee.toLocaleString()}`) : "Free"}
                </div>
              </div>
            </div>
          ) : (
            <p className="mt-2 text-xs text-cream-300/55">Spectator view — only participants receive rating and coin rewards.</p>
          )}
          <div className="mt-2">
            <CopyButton value={game.pgn || game.moves.join(" ")} label="Copy PGN" className="btn btn-ghost btn-sm" />
          </div>
        </div>
      </Modal>
    </div>
  );
}

function useSettingsAndSettings() {
  const session = useSession();
  const { settings, updateSettings } = useSettings();
  return { ...session, settings, updateSettings };
}

function lastMoveFromSan(moves: string[]): { from: string; to: string } | null {
  if (!moves.length) return null;
  const probe = new Chess();
  let from = "";
  let to = "";
  for (const san of moves) {
    try {
      const move = probe.move(san);
      from = move.from;
      to = move.to;
    } catch {
      break;
    }
  }
  return from ? { from, to } : null;
}

function PlayerRow({
  player,
  active,
  clock,
  low,
  you,
}: {
  player: GameDto["white"] | null;
  active: boolean;
  clock: string;
  low?: boolean;
  you?: boolean;
}) {
  return (
    <div className={`mb-1.5 flex items-center gap-2 rounded-xl border px-2.5 py-1.5 transition ${active ? "border-gold-400/60 bg-gold-500/10" : "border-gold-500/15 bg-black/30"}`}>
      <Avatar avatar={you ? "♔" : "♚"} size={26} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 truncate text-[0.82rem] font-semibold text-cream-100">
          {player?.name ?? "Awaiting challenger"} {you ? <span className="chip !px-1 !py-0 !text-[0.5rem]">you</span> : null}
        </div>
        <div className="flex items-center gap-1.5 text-[0.66rem] text-cream-300/50">
          <span>{player?.rating ?? 1200} ELO</span>
          <span className="flex gap-0.5">
            {[...(player?.captured ?? "")].slice(0, 8).map((p, i) => (
              <PieceGlyph key={`${p}-${i}`} type={p as "q"} color={you ? "w" : "b"} size={11} />
            ))}
          </span>
        </div>
      </div>
      <div className={`rounded-lg border px-2 py-1 font-mono text-sm font-bold tabular-nums ${active ? (low ? "border-red-400/60 bg-red-500/15 text-red-200" : "border-gold-400/50 bg-black/50 text-gold-200") : "border-transparent bg-black/40 text-cream-200/80"}`}>
        {clock}
      </div>
    </div>
  );
}

export { Copy };
