"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Chess } from "chess.js";
import { Flag, FlipVertical2, Pause, Play, RotateCcw, Undo2, Volume2, VolumeX } from "lucide-react";
import ChessBoard, { PieceGlyph, type BoardMove } from "@/components/board/ChessBoard";
import { useSession, useSettings, useToast } from "@/components/providers";
import { Chip, Coin, Modal, Panel, SectionTitle } from "@/components/ui";
import { BOT_LEVELS, TIME_CONTROLS, findTimeControl } from "@/lib/game-config";
import { capturedPieces, describeMove, formatClock, resultSideForMate, START_FEN } from "@/lib/chess-utils";
import { findBestMove } from "@/lib/engine";
import { playSound } from "@/lib/sound";
import { post } from "@/lib/client-api";

type Mode = "computer" | "local";

type Finished = {
  result: "white" | "black" | "draw";
  reason: string;
  savedId?: string;
};

export default function LocalGame({ mode }: { mode: Mode }) {
  const { settings, updateSettings } = useSettings();
  const { user, refresh } = useSession();
  const { push } = useToast();
  const [timeControlId, setTimeControlId] = useState(mode === "computer" ? "10+0" : "5+0");
  const [botLevel, setBotLevel] = useState(2);
  const [playerSide, setPlayerSide] = useState<"white" | "black">("white");
  const [started, setStarted] = useState(false);
  const [fen, setFen] = useState(START_FEN);
  const [moves, setMoves] = useState<string[]>([]);
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [orientation, setOrientation] = useState<"white" | "black">("white");
  const [clocks, setClocks] = useState<{ white: number; black: number }>({ white: 600_000, black: 600_000 });
  const [running, setRunning] = useState(false);
  const [paused, setPaused] = useState(false);
  const [finished, setFinished] = useState<Finished | null>(null);
  const [thinking, setThinking] = useState(false);
  const [tick, setTick] = useState(0);
  const [confirmResign, setConfirmResign] = useState(false);
  const turnStart = useRef(Date.now());
  const savedRef = useRef(false);
  const tc = findTimeControl(timeControlId);

  const chess = useMemo(() => {
    try {
      return new Chess(fen);
    } catch {
      return new Chess();
    }
  }, [fen]);

  const botColor: "w" | "b" = playerSide === "white" ? "b" : "w";
  const botActive = mode === "computer" && !finished && chess.turn() === botColor;
  const sideToMove: "white" | "black" = chess.turn() === "w" ? "white" : "black";

  const elapsed = useCallback(() => (running && !paused && !finished ? Date.now() - turnStart.current : 0), [running, paused, finished]);
  const remaining = useCallback(
    (side: "white" | "black") => Math.max(0, clocks[side] - (side === sideToMove ? elapsed() : 0)),
    [clocks, elapsed, sideToMove],
  );

  useEffect(() => {
    const interval = setInterval(() => setTick((t) => t + 1), 200);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!started || !running || paused || finished) return;
    if (remaining(sideToMove) <= 0) {
      const result = sideToMove === "white" ? "black" : "white";
      finalize(result, "timeout");
    }
  }, [tick, started, running, paused, finished, sideToMove, remaining, clocks]);

  const finalize = useCallback(
    (result: "white" | "black" | "draw", reason: string) => {
      setFinished({ result, reason });
      setRunning(false);
      playSound(result === "draw" ? "check" : result === playerSide || mode === "local" ? "win" : "loss", settings.soundEnabled);
      if (mode === "local" || result !== "draw") {
        if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate?.([40, 30, 60]);
      }
    },
    [mode, playerSide, settings.soundEnabled],
  );

  const startGame = () => {
    const control = findTimeControl(timeControlId);
    setFen(START_FEN);
    setMoves([]);
    setLastMove(null);
    setClocks({ white: control.initialMs, black: control.initialMs });
    setFinished(null);
    setPaused(false);
    setRunning(true);
    setStarted(true);
    setOrientation(mode === "computer" ? playerSide : "white");
    turnStart.current = Date.now();
    savedRef.current = false;
    playSound("start" as never, settings.soundEnabled);
    playSound("click", settings.soundEnabled);
  };

  const applyMove = useCallback(
    (move: BoardMove) => {
      let game: Chess;
      try {
        game = new Chess(fen);
      } catch {
        return;
      }
      const before = game.fen();
      let played;
      try {
        played = game.move({ from: move.from, to: move.to, promotion: move.promotion ?? "q" });
      } catch {
        return;
      }
      const elapsedMs = running ? Date.now() - turnStart.current : 0;
      const mover = played.color === "w" ? "white" : "black";
      const nextClocks = {
        white: mover === "white" ? Math.max(0, clocks.white - elapsedMs) + tc.incrementMs : clocks.white,
        black: mover === "black" ? Math.max(0, clocks.black - elapsedMs) + tc.incrementMs : clocks.black,
      };
      setClocks(nextClocks);
      turnStart.current = Date.now();
      setFen(game.fen());
      setMoves((prev) => [...prev, played.san]);
      setLastMove({ from: played.from, to: played.to });
      const kind = describeMove(game, played.san, before);
      playSound(kind === "checkmate" ? "checkmate" : kind === "capture" ? "capture" : kind === "check" ? "check" : kind === "castle" ? "castle" : kind === "promote" ? "promote" : "move", settings.soundEnabled);
      if (game.isGameOver()) {
        const result = resultSideForMate(game);
        const reason = game.isCheckmate()
          ? "checkmate"
          : game.isStalemate()
            ? "stalemate"
            : game.isInsufficientMaterial()
              ? "insufficient material"
              : game.isThreefoldRepetition()
                ? "threefold repetition"
                : "fifty-move rule";
        setTimeout(() => finalize(result, reason), 260);
      }
    },
    [fen, running, clocks, tc.incrementMs, settings.soundEnabled, finalize],
  );

  // Bot turn
  useEffect(() => {
    if (!started || !botActive || paused || finished) return;
    let cancelled = false;
    const level = BOT_LEVELS.find((b) => b.level === botLevel) ?? BOT_LEVELS[1];
    setThinking(true);
    const timer = setTimeout(async () => {
      try {
        const choice = await findBestMove(fen, { depth: level.depth, timeMs: level.timeMs, randomness: level.randomness });
        if (!cancelled && choice) applyMove({ from: choice.from, to: choice.to, promotion: choice.promotion });
      } catch {
        push("The engine faltered. Try again.", "error");
      } finally {
        if (!cancelled) setThinking(false);
      }
    }, 220);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      setThinking(false);
    };
  }, [started, botActive, paused, finished, fen, botLevel, applyMove, push]);

  // Archive finished games for signed-in players
  useEffect(() => {
    if (!finished || !user || savedRef.current) return;
    savedRef.current = true;
    post<{ game: { id: string } }>("/api/game", {
      mode,
      moves,
      timeControlId,
      whiteMs: Math.round(remaining("white")),
      blackMs: Math.round(remaining("black")),
      whiteName: mode === "computer" ? user.username : "White (local)",
      blackName: mode === "computer" ? `Royal Engine L${botLevel}` : "Black (local)",
      viewerSide: mode === "computer" ? playerSide : "white",
      botLevel: mode === "computer" ? botLevel : undefined,
      durationMs: tc.initialMs * 2 - (remaining("white") + remaining("black")),
    })
      .then((res) => {
        setFinished((prev) => (prev ? { ...prev, savedId: res.game.id } : prev));
        void refresh();
      })
      .catch(() => null);
  }, [finished, user, mode, moves, timeControlId, remaining, botLevel, playerSide, tc.initialMs, refresh]);

  const undo = () => {
    if (mode === "computer" && !user) {
      // still allowed - casual practice
    }
    if (!moves.length) return;
    const backup = [...moves];
    backup.pop();
    if (mode === "computer" && backup.length && new Chess(fen).turn() === botColor) backup.pop();
    const probe = new Chess();
    for (const san of backup) probe.move(san);
    setFen(probe.fen());
    setMoves(backup);
    setLastMove(null);
    setFinished(null);
    setRunning(true);
    turnStart.current = Date.now();
    playSound("click", settings.soundEnabled);
  };

  const captured = useMemo(() => capturedPieces(chess), [chess]);

  if (!started) {
    return (
      <div className="grid gap-4 lg:grid-cols-[1.05fr_0.95fr]">
        <Panel className="relative overflow-hidden">
          <div className="hero-glow" />
          <div className="eyebrow mb-2">{mode === "computer" ? "Single combat vs the engine" : "Two crowns, one device"}</div>
          <h2 className="font-display text-2xl text-cream-100">{mode === "computer" ? "Challenge the Royal Engine" : "Local Duel"}</h2>
          <p className="mt-1.5 text-sm text-cream-300/80">
            {mode === "computer"
              ? "Five genuinely distinct search strengths — from a learning beginner to a full-strength 2,000+ engine. Everything runs locally, no internet required."
              : "Pass the device between two players. Legal moves, clocks, castling, en passant, promotion and every draw rule are enforced."}
          </p>

          <div className="mt-5 space-y-4">
            <div>
              <span className="label">Time control</span>
              <div className="flex flex-wrap gap-1.5">
                {TIME_CONTROLS.map((control) => (
                  <button
                    key={control.id}
                    type="button"
                    onClick={() => setTimeControlId(control.id)}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                      timeControlId === control.id ? "border-gold-300 bg-gold-500/20 text-gold-200" : "border-gold-500/20 bg-black/25 text-cream-300/75 hover:border-gold-500/50"
                    }`}
                  >
                    {control.label}
                    <span className="ml-1.5 text-[0.6rem] uppercase tracking-wider opacity-60">{control.category}</span>
                  </button>
                ))}
              </div>
            </div>

            {mode === "computer" ? (
              <>
                <div>
                  <span className="label">Play as</span>
                  <div className="flex gap-2">
                    {(["white", "black"] as const).map((side) => (
                      <button
                        key={side}
                        type="button"
                        onClick={() => setPlayerSide(side)}
                        className={`flex flex-1 items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold capitalize transition ${
                          playerSide === side ? "border-gold-300 bg-gold-500/15 text-gold-200" : "border-gold-500/20 bg-black/25 text-cream-300/75"
                        }`}
                      >
                        <PieceGlyph type="k" color={side === "white" ? "w" : "b"} size={20} /> {side}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <span className="label">Engine strength</span>
                  <div className="grid gap-1.5 sm:grid-cols-2">
                    {BOT_LEVELS.map((level) => (
                      <button
                        key={level.level}
                        type="button"
                        onClick={() => setBotLevel(level.level)}
                        className={`rounded-lg border px-2.5 py-2 text-left transition ${
                          botLevel === level.level ? "border-gold-300 bg-gold-500/15" : "border-gold-500/20 bg-black/25 hover:border-gold-500/45"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-display text-[0.72rem] uppercase tracking-[0.12em] text-cream-100">
                            {level.glyph} {level.name}
                          </span>
                          <span className="text-[0.62rem] text-gold-300">~{level.rating}</span>
                        </div>
                        <div className="mt-0.5 text-[0.68rem] leading-snug text-cream-300/60">{level.description}</div>
                      </button>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <div className="panel-inset p-3 text-[0.78rem] text-cream-300/75">
                <strong className="text-gold-300">Local rules:</strong> both players share this device. The board auto-flips when you enable rotation below. Undo is available in casual local games.
              </div>
            )}

            <button type="button" className="btn btn-lg w-full" onClick={startGame}>
              <Play size={16} /> Begin the duel
            </button>
            <p className="text-center text-[0.68rem] uppercase tracking-[0.16em] text-cream-300/45">
              Keyboard: arrows to move · Enter to select · Esc to cancel
            </p>
          </div>
        </Panel>

        <Panel className="flex flex-col items-center justify-center gap-3">
          <div className="w-full max-w-[22rem]">
            <ChessBoard fen={START_FEN} theme={settings.boardTheme} showCoordinates={settings.showCoordinates} movable="none" orientation={mode === "computer" && playerSide === "black" ? "black" : "white"} />
          </div>
          <p className="max-w-sm text-center text-xs text-cream-300/60">
            Royal Walnut board · Ebony and ivory pieces. Drag, tap or use the keyboard.
          </p>
        </Panel>
      </div>
    );
  }

  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="min-w-0">
        <PlayerStrip
          name={mode === "computer" ? (playerSide === "white" ? user?.username ?? "You" : `${BOT_LEVELS[botLevel - 1].name} Engine`) : "Black (local)"}
          rating={mode === "computer" ? (playerSide === "white" ? user?.rating ?? 1200 : BOT_LEVELS[botLevel - 1].rating) : undefined}
          color={orientation === "white" ? "black" : "white"}
          clock={formatClock(remaining(orientation === "white" ? "black" : "white"))}
          active={sideToMove === (orientation === "white" ? "black" : "white") && !finished}
          captured={orientation === "white" ? captured.black : captured.white}
          capturedColor={orientation === "white" ? "b" : "w"}
          low={remaining(orientation === "white" ? "black" : "white") < 20_000}
        />
        <div className="relative mx-auto w-full max-w-[min(94vw,42rem)] xl:max-w-[46rem]">
          <ChessBoard
            fen={fen}
            orientation={orientation}
            onMove={applyMove}
            movable={mode === "computer" ? (playerSide === "white" ? "w" : "b") : "both"}
            lastMove={lastMove}
            theme={settings.boardTheme}
            showCoordinates={settings.showCoordinates}
            soundEnabled={settings.soundEnabled}
            animationsEnabled={settings.animationsEnabled}
            autoPromote={settings.autoPromoteQueen}
            disabled={Boolean(finished) || paused || (mode === "computer" && sideToMove !== playerSide)}
          />
          {paused ? (
            <div className="absolute inset-0 z-30 grid place-items-center rounded-xl bg-black/70 backdrop-blur-sm">
              <div className="text-center">
                <Pause size={30} className="mx-auto mb-2 text-gold-300" />
                <div className="font-display text-lg text-cream-100">The court is adjourned</div>
                <p className="mb-3 text-xs text-cream-300/70">Clocks are frozen. Resume when ready.</p>
                <button type="button" className="btn btn-sm" onClick={() => { setPaused(false); turnStart.current = Date.now(); }}>
                  <Play size={13} /> Resume
                </button>
              </div>
            </div>
          ) : null}
          {thinking ? (
            <div className="pointer-events-none absolute bottom-2 left-1/2 z-20 -translate-x-1/2 rounded-full border border-gold-500/30 bg-black/70 px-3 py-1 text-[0.68rem] uppercase tracking-[0.16em] text-gold-200">
              Engine calculating…
            </div>
          ) : null}
        </div>
        <PlayerStrip
          name={mode === "computer" ? (playerSide === "black" ? user?.username ?? "You" : `${BOT_LEVELS[botLevel - 1].name} Engine`) : "White (local)"}
          rating={mode === "computer" ? (playerSide === "black" ? user?.rating ?? 1200 : BOT_LEVELS[botLevel - 1].rating) : undefined}
          color={orientation}
          clock={formatClock(remaining(orientation))}
          active={sideToMove === orientation && !finished}
          captured={orientation === "white" ? captured.white : captured.black}
          capturedColor={orientation === "white" ? "w" : "b"}
          low={remaining(orientation) < 20_000}
          you={mode === "computer" && sideToMove === orientation}
        />
      </div>

      <div className="space-y-3">
        <Panel padded={false} className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-gold-500/15 px-3 py-2">
            <span className="font-display text-[0.66rem] uppercase tracking-[0.18em] text-gold-300">Royal controls</span>
            <Chip>{tc.label}</Chip>
          </div>
          <div className="grid grid-cols-3 gap-1.5 p-2">
            <ControlButton onClick={() => { setPaused((p) => !p); turnStart.current = Date.now(); }} label={paused ? "Resume" : "Pause"} icon={paused ? <Play size={14} /> : <Pause size={14} />} disabled={Boolean(finished)} />
            <ControlButton onClick={undo} label="Undo" icon={<Undo2 size={14} />} disabled={!moves.length || Boolean(finished)} />
            <ControlButton onClick={() => setOrientation((o) => (o === "white" ? "black" : "white"))} label="Flip" icon={<FlipVertical2 size={14} />} />
            <ControlButton onClick={() => setConfirmResign(true)} label="Resign" icon={<Flag size={14} />} disabled={Boolean(finished)} danger />
            <ControlButton onClick={() => updateSettings({ soundEnabled: !settings.soundEnabled })} label={settings.soundEnabled ? "Mute" : "Sound"} icon={settings.soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />} />
            <ControlButton onClick={startGame} label="Restart" icon={<RotateCcw size={14} />} />
          </div>
          {mode === "local" ? (
            <div className="border-t border-gold-500/15 p-2">
              <button type="button" className="btn btn-ghost btn-sm w-full" disabled={Boolean(finished)} onClick={() => finalize("draw", "agreement")}>
                <Undo2 size={13} /> Agree to a draw
              </button>
            </div>
          ) : null}
        </Panel>

        <Panel padded={false} className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-gold-500/15 px-3 py-2">
            <span className="font-display text-[0.66rem] uppercase tracking-[0.18em] text-gold-300">Move history</span>
            <span className="text-[0.66rem] text-cream-300/50">{moves.length} plies</span>
          </div>
          <div className="max-h-[16rem] overflow-y-auto p-2 slim-scroll">
            {moves.length === 0 ? (
              <p className="px-2 py-4 text-center text-xs text-cream-300/50">The board awaits its first move. White to play.</p>
            ) : (
              Array.from({ length: Math.ceil(moves.length / 2) }).map((_, index) => (
                <div key={index} className="move-row">
                  <span className="text-[0.68rem] text-cream-300/40">{index + 1}.</span>
                  <span className="move-san">{moves[index * 2]}</span>
                  <span className="move-san">{moves[index * 2 + 1] ?? ""}</span>
                </div>
              ))
            )}
          </div>
        </Panel>

        <Panel>
          <SectionTitle>Royal score</SectionTitle>
          <div className="grid grid-cols-2 gap-2 text-center">
            <div className="panel-inset p-2">
              <div className="stat-label">White captured</div>
              <div className="mt-1 flex flex-wrap justify-center gap-0.5">
                {captured.white ? [...captured.white].map((p, i) => <PieceGlyph key={`${p}-${i}`} type={p as "q"} color="b" size={19} />) : <span className="text-xs text-cream-300/40">—</span>}
              </div>
            </div>
            <div className="panel-inset p-2">
              <div className="stat-label">Black captured</div>
              <div className="mt-1 flex flex-wrap justify-center gap-0.5">
                {captured.black ? [...captured.black].map((p, i) => <PieceGlyph key={`${p}-${i}`} type={p as "q"} color="w" size={19} />) : <span className="text-xs text-cream-300/40">—</span>}
              </div>
            </div>
          </div>
          {!user ? (
            <p className="mt-2.5 text-[0.7rem] leading-snug text-cream-300/55">
              Playing as a guest. <Link href="/register" className="text-gold-300 underline">Create a free account</Link> to archive games and earn coins.
            </p>
          ) : null}
        </Panel>
      </div>

      <Modal open={confirmResign} onClose={() => setConfirmResign(false)} title="Resign the crown?" footer={
        <>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirmResign(false)}>Keep playing</button>
          <button type="button" className="btn btn-danger btn-sm" onClick={() => { setConfirmResign(false); finalize(mode === "local" ? "white" : playerSide === "white" ? "black" : "white", "resignation"); }}>Resign</button>
        </>
      }>
        <p className="text-sm text-cream-300/80">This game will be recorded as a loss. In local mode the win is awarded to the opposing colour.</p>
      </Modal>

      <Modal open={Boolean(finished)} onClose={() => setFinished(null)} title="Game complete" footer={
        <>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setFinished(null)}>Review board</button>
          {finished?.savedId ? <Link href={`/history?game=${finished.savedId}`} className="btn btn-ghost btn-sm">Analysis</Link> : null}
          <button type="button" className="btn btn-sm" onClick={startGame}><RotateCcw size={13} /> Play again</button>
        </>
      }>
        {finished ? (
          <div className="text-center">
            <div className="mx-auto mb-2 grid h-16 w-16 place-items-center rounded-full border border-gold-500/40 bg-gradient-to-b from-gold-500/20 to-transparent text-3xl">
              {finished.result === "draw" ? "🤝" : mode === "local" ? (finished.result === "white" ? "♔" : "♚") : finished.result === playerSide ? "👑" : "🛡"}
            </div>
            <div className="font-display text-xl text-cream-100">
              {finished.result === "draw"
                ? "A draw is declared"
                : mode === "local"
                  ? `${finished.result === "white" ? "White" : "Black"} claims the crown`
                  : finished.result === playerSide
                    ? "Victory is yours!"
                    : "Defeat on the board"}
            </div>
            <p className="mt-1 text-sm capitalize text-cream-300/70">By {finished.reason}</p>
            <div className="mt-3 flex items-center justify-center gap-2 text-xs text-cream-300/60">
              <Chip>{tc.label}</Chip>
              {mode === "computer" ? <Chip>{BOT_LEVELS[botLevel - 1].name}</Chip> : <Chip>Local duel</Chip>}
              <span>{moves.length} plies</span>
            </div>
            {finished.savedId ? <p className="mt-2 text-[0.7rem] text-cream-300/50">Archived to your history with full replay and engine review.</p> : null}
            {!user ? <p className="mt-2 text-[0.7rem] text-gold-300/80">Sign in to store this result and earn achievement rewards.</p> : null}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

function PlayerStrip({
  name,
  rating,
  color,
  clock,
  active,
  captured,
  capturedColor,
  low,
  you,
}: {
  name: string;
  rating?: number;
  color: "white" | "black";
  clock: string;
  active: boolean;
  captured: string;
  capturedColor: "w" | "b";
  low?: boolean;
  you?: boolean;
}) {
  return (
    <div className={`mb-1.5 flex items-center gap-2 rounded-xl border px-2.5 py-1.5 transition sm:px-3 ${active ? "border-gold-400/60 bg-gold-500/10" : "border-gold-500/15 bg-black/30"}`}>
      <PieceGlyph type="k" color={color === "white" ? "w" : "b"} size={22} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 truncate text-[0.82rem] font-semibold text-cream-100">
          {name} {you ? <span className="chip !px-1 !py-0 !text-[0.5rem]">you</span> : null}
        </div>
        <div className="flex h-3 items-center gap-0.5 overflow-hidden">
          {[...captured].map((p, i) => (
            <PieceGlyph key={`${p}-${i}`} type={p as "q"} color={capturedColor} size={12} />
          ))}
        </div>
      </div>
      {rating ? <span className="hidden text-[0.68rem] text-cream-300/50 sm:inline">{rating} ELO</span> : null}
      <div className={`rounded-lg border px-2 py-1 font-mono text-sm font-bold tabular-nums ${active ? (low ? "border-red-400/60 bg-red-500/15 text-red-200" : "border-gold-400/50 bg-black/50 text-gold-200") : "border-transparent bg-black/40 text-cream-200/80"}`}>
        {clock}
      </div>
    </div>
  );
}

function ControlButton({ onClick, label, icon, disabled, danger }: { onClick: () => void; label: string; icon: React.ReactNode; disabled?: boolean; danger?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`flex flex-col items-center gap-1 rounded-lg border px-1 py-2 text-[0.62rem] font-semibold uppercase tracking-[0.08em] transition disabled:opacity-35 ${
        danger ? "border-red-500/25 text-red-200 hover:border-red-400/60 hover:bg-red-500/10" : "border-gold-500/20 text-cream-200/80 hover:border-gold-400/60 hover:bg-gold-500/10 hover:text-gold-200"
      }`}
    >
      {icon}
      {label}
    </button>
  );
}

export { Coin };
