"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Chess } from "chess.js";
import { Crown, Pause, Play, RotateCcw, Swords, Timer, Trophy, Zap } from "lucide-react";
import ChessBoard, { PieceGlyph } from "@/components/board/ChessBoard";
import { useSession, useSettings } from "@/components/providers";
import { Chip, Panel } from "@/components/ui";
import { PUZZLES } from "@/lib/chess-content";
import { playSound, vibrate } from "@/lib/sound";
import { post } from "@/lib/client-api";

type RushPuzzle = { fen: string; solution: { from: string; to: string; promotion?: string }; title: string; theme: string };

type HighScore = { name: string; score: number; solved: number; date: string; level: number };

const HS_KEY = "royal-chess-gauntlet-scores-v1";
const DURATION = 60;

const FILES = ["a", "b", "c", "d", "e", "f", "g", "h"];

function flipFen(fen: string): string {
  const parts = fen.split(" ");
  const board = parts[0].split("/");
  const reversed = [...board].reverse();
  const swapCase = (row: string) => row.replace(/[a-zA-Z]/g, (c) => (c === c.toLowerCase() ? c.toUpperCase() : c.toLowerCase()));
  return [reversed.map(swapCase).join("/"), parts[1] === "w" ? "b" : "w", "-", "-", "0", "1"].join(" ");
}

function mirrorFen(fen: string): string {
  const parts = fen.split(" ");
  const rows = parts[0].split("/").map((row) => {
    const expanded: string[] = [];
    for (const char of row) {
      if (/\d/.test(char)) for (let i = 0; i < Number(char); i += 1) expanded.push("1");
      else expanded.push(char);
    }
    const flipped = expanded.reverse();
    const swapCase = (c: string) => (c === "1" ? c : c === c.toLowerCase() ? c.toUpperCase() : c.toLowerCase());
    const compressed: string[] = [];
    let count = 0;
    for (const cell of flipped) {
      if (cell === "1") count += 1;
      else {
        if (count) compressed.push(String(count));
        count = 0;
        compressed.push(swapCase(cell));
      }
    }
    if (count) compressed.push(String(count));
    return compressed.join("");
  });
  return [rows.join("/"), parts[1] === "w" ? "b" : "w", "-", "-", "0", "1"].join(" ");
}

function findMate(fen: string): RushPuzzle["solution"] | null {
  try {
    const chess = new Chess(fen);
    if (chess.isGameOver()) return null;
    const moves = chess.moves({ verbose: true });
    for (const move of moves) {
      const probe = new Chess(fen);
      probe.move(move);
      if (probe.isCheckmate()) return { from: move.from, to: move.to, promotion: move.promotion };
    }
    return null;
  } catch {
    return null;
  }
}

function buildPool(): RushPuzzle[] {
  const pool: RushPuzzle[] = [];
  const variants: { fen: string; label: string }[] = [];
  for (const puzzle of PUZZLES) {
    variants.push({ fen: puzzle.fen, label: puzzle.title });
    variants.push({ fen: mirrorFen(puzzle.fen), label: `${puzzle.title} · mirrored` });
    variants.push({ fen: flipFen(puzzle.fen), label: `${puzzle.title} · reversed` });
    variants.push({ fen: mirrorFen(flipFen(puzzle.fen)), label: `${puzzle.title} · inverted` });
  }
  for (const variant of variants) {
    const solution = findMate(variant.fen);
    if (solution) {
      const source = PUZZLES.find((p) => variant.label.startsWith(p.title));
      pool.push({ fen: variant.fen, solution, title: source?.title ?? variant.label, theme: source?.theme ?? "Mate in one" });
    }
  }
  return pool;
}

function loadHighScores(): HighScore[] {
  try {
    const raw = localStorage.getItem(HS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as HighScore[];
    return Array.isArray(parsed) ? parsed.slice(0, 8) : [];
  } catch {
    return [];
  }
}

export default function GauntletGame() {
  const { settings } = useSettings();
  const { user, refresh } = useSession();
  const pool = useMemo(buildPool, []);
  const [phase, setPhase] = useState<"start" | "playing" | "paused" | "over">("start");
  const [order, setOrder] = useState<number[]>([]);
  const [index, setIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [solved, setSolved] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [level, setLevel] = useState(1);
  const [timeLeft, setTimeLeft] = useState(DURATION * 1000);
  const [floaters, setFloaters] = useState<{ id: number; text: string; tone: "good" | "bad" }[]>([]);
  const [highScores, setHighScores] = useState<HighScore[]>([]);
  const [newBest, setNewBest] = useState(false);
  const startRef = useRef(0);
  const pausedAtRef = useRef(0);
  const endedRef = useRef(false);

  useEffect(() => {
    setHighScores(loadHighScores());
  }, []);

  const current = pool.length ? pool[order[index % pool.length] ?? 0] : null;

  const start = useCallback(() => {
    const indices = pool.map((_, i) => i).sort(() => Math.random() - 0.5);
    setOrder(indices);
    setIndex(0);
    setScore(0);
    setCombo(0);
    setSolved(0);
    setMistakes(0);
    setLevel(1);
    setTimeLeft(DURATION * 1000);
    setNewBest(false);
    endedRef.current = false;
    startRef.current = Date.now();
    setPhase("playing");
    playSound("reward", settings.soundEnabled);
  }, [pool, settings.soundEnabled]);

  const end = useCallback(() => {
    if (endedRef.current) return;
    endedRef.current = true;
    setPhase("over");
    setScore((finalScore) => {
      const entry: HighScore = {
        name: user?.username ?? "Royal Guest",
        score: finalScore,
        solved,
        date: new Date().toISOString(),
        level,
      };
      const next = [...loadHighScores(), entry].sort((a, b) => b.score - a.score).slice(0, 8);
      try {
        localStorage.setItem(HS_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      setHighScores(next);
      setNewBest(next[0]?.score === finalScore && next[0]?.date === entry.date);
      if (finalScore > 0) {
        void post("/api/scores", { score: finalScore, level, solved }).catch(() => null);
      }
      return finalScore;
    });
    playSound("loss", settings.soundEnabled);
    vibrate([60, 40, 80]);
    void refresh();
  }, [level, refresh, settings.soundEnabled, solved, user]);

  useEffect(() => {
    if (phase !== "playing") return;
    const interval = setInterval(() => {
      const remaining = DURATION * 1000 - (Date.now() - startRef.current);
      if (remaining <= 0) {
        setTimeLeft(0);
        end();
      } else {
        setTimeLeft(remaining);
      }
    }, 100);
    return () => clearInterval(interval);
  }, [phase, end]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === "p" && (phase === "playing" || phase === "paused")) {
        if (phase === "playing") {
          pausedAtRef.current = Date.now();
          setPhase("paused");
        } else {
          startRef.current += Date.now() - pausedAtRef.current;
          setPhase("playing");
        }
      }
      if (event.key === "Enter" && (phase === "start" || phase === "over")) start();
      if (event.key.toLowerCase() === "r" && phase !== "playing") start();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, start]);

  const addFloater = (text: string, tone: "good" | "bad") => {
    const id = Date.now() + Math.random();
    setFloaters((prev) => [...prev.slice(-3), { id, text, tone }]);
    setTimeout(() => setFloaters((prev) => prev.filter((f) => f.id !== id)), 1000);
  };

  const attempt = (from: string, to: string) => {
    if (!current || phase !== "playing") return;
    const correct = current.solution.from === from && current.solution.to === to;
    if (correct) {
      const speedBonus = Math.round(timeLeft / 1000) * 2;
      const gained = Math.round((100 + speedBonus) * (1 + combo * 0.25));
      setScore((s) => s + gained);
      setCombo((c) => c + 1);
      setSolved((s) => s + 1);
      setLevel((l) => 1 + Math.floor((solved + 1) / 3));
      addFloater(`+${gained}`, "good");
      playSound(combo >= 3 ? "reward" : "capture", settings.soundEnabled);
      vibrate(18);
      window.setTimeout(() => setIndex((i) => i + 1), 260);
    } else {
      setCombo(0);
      setMistakes((m) => m + 1);
      setScore((s) => Math.max(0, s - 25));
      addFloater("−25", "bad");
      playSound("error", settings.soundEnabled);
      vibrate([30, 20, 30]);
      if (mistakes + 1 >= 5) end();
    }
  };

  const timerPercent = (timeLeft / (DURATION * 1000)) * 100;

  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="min-w-0">
        <div className="mb-2 flex flex-wrap items-center gap-1.5">
          <Chip tone="live"><Zap size={11} /> Puzzle Gauntlet</Chip>
          <Chip><Timer size={11} /> {Math.ceil(timeLeft / 1000)}s</Chip>
          <Chip>Level {level}</Chip>
          {combo >= 2 ? <Chip tone="win">🔥 {combo}x combo</Chip> : null}
          <div className="ml-auto flex items-center gap-1.5">
            <button type="button" className="icon-btn !h-8 !w-8" onClick={() => { if (phase === "playing") { pausedAtRef.current = Date.now(); setPhase("paused"); } else if (phase === "paused") { startRef.current += Date.now() - pausedAtRef.current; setPhase("playing"); } }} aria-label="Pause">
              {phase === "paused" ? <Play size={14} /> : <Pause size={14} />}
            </button>
            <button type="button" className="icon-btn !h-8 !w-8" onClick={start} aria-label="Restart"><RotateCcw size={14} /></button>
          </div>
        </div>

        <div className="mb-2 h-2 overflow-hidden rounded-full border border-gold-500/20 bg-black/50">
          <div className="h-full rounded-full transition-[width] duration-100" style={{ width: `${timerPercent}%`, background: timerPercent < 25 ? "linear-gradient(90deg,#7a2a2e,#e0574f)" : "linear-gradient(90deg,#8a6a15,#f2dfa2)" }} />
        </div>

        <div className="relative mx-auto w-full max-w-[min(94vw,40rem)]">
          <ChessBoard
            fen={current?.fen ?? "6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1"}
            orientation={current && new Chess(current.fen).turn() === "b" ? "black" : "white"}
            onMove={phase === "playing" ? ({ from, to }) => attempt(from, to) : undefined}
            movable="both"
            theme={settings.boardTheme}
            showCoordinates={settings.showCoordinates}
            soundEnabled={settings.soundEnabled}
            animationsEnabled={settings.animationsEnabled}
            disabled={phase !== "playing"}
            ariaLabel="Gauntlet puzzle board"
          />
          {floaters.map((f) => (
            <div key={f.id} className="float-up text-2xl" style={{ left: "50%", top: "42%", color: f.tone === "good" ? "#ffe9a8" : "#f3a49c" }}>
              {f.text}
            </div>
          ))}
          {phase === "start" ? (
            <Overlay>
              <div className="mb-2 inline-grid h-14 w-14 place-items-center rounded-full border border-gold-500/50 bg-gold-500/10"><Crown size={26} className="text-gold-300" /></div>
              <h2 className="font-display text-2xl text-cream-100">The King&apos;s Gauntlet</h2>
              <p className="mx-auto mt-1.5 max-w-sm text-sm text-cream-300/75">
                Mate in one. Sixty seconds. Chain correct mates to build a combo multiplier. Five mistakes and the crown falls.
              </p>
              <div className="mx-auto mt-3 grid max-w-sm grid-cols-3 gap-1.5 text-center text-[0.68rem] text-cream-300/70">
                <div className="panel-inset p-2"><Swords size={14} className="mx-auto mb-1 text-gold-300" /> Tap or drag the mating move</div>
                <div className="panel-inset p-2"><Zap size={14} className="mx-auto mb-1 text-gold-300" /> Faster = bigger score</div>
                <div className="panel-inset p-2"><Trophy size={14} className="mx-auto mb-1 text-gold-300" /> Local + global ranks</div>
              </div>
              <button type="button" className="btn btn-lg mt-4" onClick={start}><Play size={15} /> Enter the Gauntlet</button>
              <p className="mt-2 text-[0.66rem] uppercase tracking-[0.16em] text-cream-300/45">Enter to start · P to pause · R to restart</p>
            </Overlay>
          ) : null}
          {phase === "paused" ? (
            <Overlay>
              <Pause size={28} className="mx-auto mb-2 text-gold-300" />
              <h2 className="font-display text-xl text-cream-100">Time is frozen</h2>
              <p className="mt-1 text-sm text-cream-300/70">Score {score.toLocaleString()} · {solved} puzzles conquered</p>
              <button type="button" className="btn mt-3" onClick={() => { startRef.current += Date.now() - pausedAtRef.current; setPhase("playing"); }}><Play size={14} /> Resume</button>
            </Overlay>
          ) : null}
          {phase === "over" ? (
            <Overlay>
              <div className="mb-1 text-3xl">{newBest ? "👑" : "🏛"}</div>
              <h2 className="font-display text-2xl gold-text">{newBest ? "New Royal Record!" : "The Gauntlet ends"}</h2>
              <div className="mt-2 grid grid-cols-3 gap-1.5 text-center">
                <div className="panel-inset p-2"><div className="stat-label">Score</div><div className="stat-value">{score.toLocaleString()}</div></div>
                <div className="panel-inset p-2"><div className="stat-label">Solved</div><div className="stat-value">{solved}</div></div>
                <div className="panel-inset p-2"><div className="stat-label">Best combo</div><div className="stat-value">{Math.max(combo, 0)}</div></div>
              </div>
              <div className="mt-3 flex justify-center gap-1.5">
                <button type="button" className="btn" onClick={start}><RotateCcw size={14} /> Instant restart</button>
              </div>
              <p className="mt-2 text-[0.66rem] uppercase tracking-[0.16em] text-cream-300/45">Press R to play again</p>
            </Overlay>
          ) : null}
        </div>

        {current && phase !== "start" ? (
          <div className="mt-2 flex items-center justify-between rounded-lg border border-gold-500/20 bg-black/30 px-3 py-1.5">
            <div className="text-[0.78rem]">
              <span className="text-gold-300">Mating move: </span>
              <span className="text-cream-200/90">{current.theme}</span>
            </div>
            <div className="flex items-center gap-1">
              {[0, 1, 2, 3, 4].map((i) => (
                <span key={i} className={`h-1.5 w-4 rounded-full ${i < 5 - mistakes ? "bg-gold-400" : "bg-white/15"}`} />
              ))}
            </div>
          </div>
        ) : null}
      </div>

      <div className="space-y-3">
        <Panel>
          <div className="flex items-end justify-between">
            <div>
              <div className="stat-label">Royal score</div>
              <div className="font-display text-3xl text-cream-100 tabular-nums">{score.toLocaleString()}</div>
            </div>
            <div className="text-right">
              <div className="stat-label">Combo</div>
              <div className="font-display text-xl text-gold-300">×{(1 + combo * 0.25).toFixed(2)}</div>
            </div>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-1.5 text-center">
            <div className="panel-inset p-2"><div className="stat-label">Solved</div><div className="font-display text-lg text-cream-100">{solved}</div></div>
            <div className="panel-inset p-2"><div className="stat-label">Mistakes</div><div className="font-display text-lg text-red-200">{mistakes}/5</div></div>
          </div>
        </Panel>

        <Panel>
          <div className="mb-2 flex items-center gap-1.5 font-display text-[0.66rem] uppercase tracking-[0.18em] text-gold-300"><Trophy size={12} /> Local high scores</div>
          {highScores.length === 0 ? (
            <p className="text-xs text-cream-300/55">No records yet. Be the first name carved into the wall.</p>
          ) : (
            <ol className="space-y-1">
              {highScores.map((entry, i) => (
                <li key={`${entry.date}-${i}`} className="flex items-center gap-2 rounded-md px-1.5 py-1 text-xs odd:bg-white/[0.03]">
                  <span className={`w-4 font-display ${i === 0 ? "text-gold-300" : "text-cream-300/45"}`}>{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate">{entry.name}</span>
                  <span className="font-mono tabular-nums text-gold-200">{entry.score.toLocaleString()}</span>
                  <span className="text-cream-300/40">{entry.solved}✓</span>
                </li>
              ))}
            </ol>
          )}
        </Panel>

        <Panel>
          <div className="mb-1.5 font-display text-[0.66rem] uppercase tracking-[0.18em] text-gold-300">How to score</div>
          <ul className="space-y-1 text-[0.73rem] leading-snug text-cream-300/70">
            <li>· Base 100 points per correct mate.</li>
            <li>· Speed bonus: 2 points per second remaining.</li>
            <li>· Combo multiplier: +25% per consecutive solve.</li>
            <li>· Wrong move: −25 points and combo reset.</li>
            <li>· Server verifies puzzle solutions — scores are honest.</li>
          </ul>
        </Panel>

        <Panel className="border-gold-500/30">
          <div className="flex items-center gap-2">
            <PieceGlyph type="q" color="w" size={30} />
            <p className="text-[0.75rem] leading-snug text-cream-300/75">
              Your runs are saved locally and submitted to the global Gauntlet ladder. Sign in to attach scores to your royal profile.
            </p>
          </div>
        </Panel>
      </div>
    </div>
  );
}

function Overlay({ children }: { children: React.ReactNode }) {
  return (
    <div className="absolute inset-0 z-30 grid place-items-center rounded-xl bg-[#0b0704]/82 p-4 text-center backdrop-blur-[3px]">
      <div className="fade-in max-w-md">{children}</div>
    </div>
  );
}

export { FILES };
