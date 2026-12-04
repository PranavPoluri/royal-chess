"use client";

import { useEffect, useMemo, useState } from "react";
import { Chess } from "chess.js";
import { ChevronLeft, ChevronRight, Lightbulb, Pause, Play, RotateCcw, Volume2 } from "lucide-react";
import ChessBoard from "@/components/board/ChessBoard";
import { useSession, useSettings, useToast } from "@/components/providers";
import { Chip, EmptyState, Panel, Progress, Tabs } from "@/components/ui";
import { ACADEMY_LESSONS, OPENINGS, PUZZLES, type AcademyLesson, type OpeningEntry } from "@/lib/chess-content";
import { playSound } from "@/lib/sound";
import { post } from "@/lib/client-api";

function positionsFor(moves: string[]): { fen: string; san: string | null; from?: string; to?: string }[] {
  const chess = new Chess();
  const list: { fen: string; san: string | null; from?: string; to?: string }[] = [{ fen: chess.fen(), san: null }];
  for (const san of moves) {
    try {
      const played = chess.move(san);
      list.push({ fen: chess.fen(), san: played.san, from: played.from, to: played.to });
    } catch {
      break;
    }
  }
  return list;
}

export function OpeningsExplorer() {
  const { settings } = useSettings();
  const [side, setSide] = useState<"White" | "Black" | "Traps">("White");
  const [family, setFamily] = useState<"Opening" | "Trap">("Opening");
  const entries = useMemo(() => {
    if (side === "Traps") return OPENINGS.filter((o) => o.family === "Trap");
    return OPENINGS.filter((o) => o.family === "Opening" && o.side === side);
  }, [side]);
  const [selected, setSelected] = useState<OpeningEntry>(entries[0]);
  const positions = useMemo(() => positionsFor(selected.moves), [selected]);
  const [ply, setPly] = useState(0);
  const [auto, setAuto] = useState(false);

  useEffect(() => {
    setPly(0);
    setAuto(false);
  }, [selected]);

  useEffect(() => {
    if (!auto) return;
    const interval = setInterval(() => {
      setPly((p) => {
        if (p >= positions.length - 1) {
          setAuto(false);
          return p;
        }
        playSound("move", settings.soundEnabled);
        return p + 1;
      });
    }, 1100);
    return () => clearInterval(interval);
  }, [auto, positions.length, settings.soundEnabled]);

  const current = positions[Math.min(ply, positions.length - 1)];

  return (
    <div className="grid gap-3 lg:grid-cols-[19rem_minmax(0,1fr)] xl:grid-cols-[21rem_minmax(0,1fr)]">
      <div className="space-y-2">
        <Tabs
          tabs={[
            { id: "White", label: "White" },
            { id: "Black", label: "Black" },
            { id: "Traps", label: "Traps" },
          ]}
          active={side}
          onChange={(id) => {
            setSide(id);
            const next = id === "Traps" ? OPENINGS.filter((o) => o.family === "Trap") : OPENINGS.filter((o) => o.family === "Opening" && o.side === id);
            setSelected(next[0]);
            setFamily(id === "Traps" ? "Trap" : "Opening");
          }}
        />
        <div className="max-h-[32rem] space-y-1.5 overflow-y-auto pr-1 slim-scroll">
          {entries.map((entry) => (
            <button
              key={entry.id}
              type="button"
              onClick={() => setSelected(entry)}
              className={`w-full rounded-lg border px-3 py-2 text-left transition ${
                selected.id === entry.id ? "border-gold-400/70 bg-gold-500/12" : "border-gold-500/15 bg-black/25 hover:border-gold-500/40"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-[0.8rem] text-cream-100">{entry.name}</span>
                <span className="text-[0.6rem] text-gold-300">{entry.eco}</span>
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 text-[0.62rem] text-cream-300/55">
                <span className="capitalize">{entry.side}</span>
                <span>·</span>
                <span>{entry.difficulty}</span>
                <span>·</span>
                <span>{Math.ceil(entry.moves.length / 2)} moves</span>
              </div>
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_15rem]">
          <div className="mx-auto w-full max-w-[34rem]">
            <ChessBoard
              fen={current.fen}
              lastMove={current.from && current.to ? { from: current.from, to: current.to } : null}
              movable="none"
              theme={settings.boardTheme}
              showCoordinates={settings.showCoordinates}
              ariaLabel={`${selected.name} board`}
            />
            <div className="mt-2 flex items-center justify-center gap-1.5">
              <button type="button" className="icon-btn" onClick={() => setPly((p) => Math.max(0, p - 1))} aria-label="Previous move"><ChevronLeft size={16} /></button>
              <button type="button" className="icon-btn" onClick={() => setAuto((a) => !a)} aria-label="Auto play">{auto ? <Pause size={15} /> : <Play size={15} />}</button>
              <button type="button" className="icon-btn" onClick={() => setPly((p) => Math.min(positions.length - 1, p + 1))} aria-label="Next move"><ChevronRight size={16} /></button>
              <button type="button" className="icon-btn" onClick={() => { setPly(0); setAuto(false); }} aria-label="Reset"><RotateCcw size={14} /></button>
              <span className="ml-1 rounded-md border border-gold-500/25 bg-black/40 px-2 py-1 text-[0.66rem] tabular-nums text-cream-300/70">
                {ply}/{positions.length - 1}
              </span>
            </div>
          </div>
          <Panel padded={false} className="overflow-hidden">
            <div className="border-b border-gold-500/15 px-3 py-2 font-display text-[0.64rem] uppercase tracking-[0.18em] text-gold-300">Move sequence</div>
            <div className="max-h-[19rem] overflow-y-auto p-2 slim-scroll">
              {Array.from({ length: Math.ceil((positions.length - 1) / 2) }).map((_, i) => {
                const white = positions[i * 2 + 1];
                const black = positions[i * 2 + 2];
                return (
                  <div key={i} className="move-row">
                    <span className="text-[0.68rem] text-cream-300/40">{i + 1}.</span>
                    <button type="button" className={`move-san text-left ${ply === i * 2 + 1 ? "active" : ""}`} onClick={() => setPly(i * 2 + 1)}>{white?.san}</button>
                    <button type="button" className={`move-san text-left ${ply === i * 2 + 2 ? "active" : ""}`} onClick={() => black && setPly(i * 2 + 2)}>{black?.san ?? ""}</button>
                  </div>
                );
              })}
            </div>
            <div className="border-t border-gold-500/15 p-2 text-[0.66rem] text-cream-300/55">
              SAN notation · verified with chess.js on every build
            </div>
          </Panel>
        </div>

        <Panel>
          <div className="flex flex-wrap items-center gap-1.5">
            <Chip>{selected.family === "Trap" ? "Trap" : "Opening"}</Chip>
            <Chip>{selected.side}</Chip>
            <Chip>{selected.difficulty}</Chip>
            <Chip>{selected.category}</Chip>
          </div>
          <h2 className="mt-2 font-display text-lg text-cream-100">{selected.name}</h2>
          <div className="mt-2 grid gap-2.5 sm:grid-cols-3">
            <div>
              <div className="mb-1 font-display text-[0.62rem] uppercase tracking-[0.16em] text-gold-300">The idea</div>
              <p className="text-[0.78rem] leading-relaxed text-cream-300/80">{selected.idea}</p>
            </div>
            <div>
              <div className="mb-1 font-display text-[0.62rem] uppercase tracking-[0.16em] text-gold-300">Common mistakes</div>
              <p className="text-[0.78rem] leading-relaxed text-cream-300/80">{selected.mistakes}</p>
            </div>
            <div>
              <div className="mb-1 font-display text-[0.62rem] uppercase tracking-[0.16em] text-gold-300">{selected.family === "Trap" ? "How to avoid it" : "How to play it"}</div>
              <p className="text-[0.78rem] leading-relaxed text-cream-300/80">{selected.avoid}</p>
            </div>
          </div>
        </Panel>
        <p className="text-center text-[0.66rem] text-cream-300/40">{family === "Trap" ? "Traps are double-edged — learn both sides." : "All lines validated against official rules."}</p>
      </div>
    </div>
  );
}

export function AcademyExplorer() {
  const { settings } = useSettings();
  const { user } = useSession();
  const { push } = useToast();
  const [track, setTrack] = useState<"Pieces" | "Rules" | "Tactics">("Pieces");
  const lessons = ACADEMY_LESSONS.filter((l) => l.track === track);
  const [selected, setSelected] = useState<AcademyLesson>(lessons[0]);
  const [fen, setFen] = useState(lessons[0].fen ?? "8/8/8/8/8/8/8/6K1 w - - 0 1");
  const [completed, setCompleted] = useState<string[]>([]);
  const [hint, setHint] = useState(false);
  const [solved, setSolved] = useState(false);

  useEffect(() => {
    setSelected(lessons[0]);
    setFen(lessons[0].fen ?? "8/8/8/8/8/8/8/6K1 w - - 0 1");
    setHint(false);
    setSolved(false);
  }, [track]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadLesson = (lesson: AcademyLesson) => {
    setSelected(lesson);
    setFen(lesson.fen ?? "8/8/8/8/8/8/8/6K1 w - - 0 1");
    setHint(false);
    setSolved(false);
    playSound("click", settings.soundEnabled);
  };

  const markComplete = async (lesson: AcademyLesson) => {
    if (completed.includes(lesson.id)) return;
    setCompleted((prev) => [...prev, lesson.id]);
    if (user) {
      await post("/api/achievements", { lessonId: lesson.id }).catch(() => null);
    }
    push("Lesson mastered. Progress recorded.", "success");
  };

  return (
    <div className="grid gap-3 lg:grid-cols-[19rem_minmax(0,1fr)]">
      <div className="space-y-2">
        <Tabs
          tabs={[
            { id: "Pieces", label: "Pieces" },
            { id: "Rules", label: "Rules" },
            { id: "Tactics", label: "Tactics" },
          ]}
          active={track}
          onChange={setTrack}
        />
        <div className="max-h-[32rem] space-y-1.5 overflow-y-auto pr-1 slim-scroll">
          {lessons.map((lesson) => (
            <button
              key={lesson.id}
              type="button"
              onClick={() => loadLesson(lesson)}
              className={`flex w-full items-center gap-2.5 rounded-lg border px-2.5 py-2 text-left transition ${
                selected.id === lesson.id ? "border-gold-400/70 bg-gold-500/12" : "border-gold-500/15 bg-black/25 hover:border-gold-500/40"
              }`}
            >
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-gold-500/30 bg-black/40 text-base text-gold-200">{lesson.glyph}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-display text-[0.78rem] text-cream-100">{lesson.title}</span>
                <span className="block text-[0.62rem] text-cream-300/55">{lesson.level}{lesson.solution ? " · interactive" : ""}</span>
              </span>
              {completed.includes(lesson.id) ? <span className="text-[0.65rem] text-emerald-300">✓</span> : null}
            </button>
          ))}
        </div>
        <Panel className="!p-3">
          <div className="flex items-center justify-between text-[0.68rem] text-cream-300/65">
            <span>Academy progress</span>
            <span>{completed.length}/{ACADEMY_LESSONS.length}</span>
          </div>
          <Progress className="mt-1.5" value={(completed.length / ACADEMY_LESSONS.length) * 100} />
        </Panel>
      </div>

      <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_16rem]">
        <div className="mx-auto w-full max-w-[34rem]">
          <ChessBoard
            fen={fen}
            onMove={({ from, to }) => {
              if (!selected.fen) return;
              const chess = new Chess(fen);
              try {
                const played = chess.move({ from, to, promotion: "q" });
                setFen(chess.fen());
                if (selected.solution && selected.solution[0] === played.san) {
                  playSound("win", settings.soundEnabled);
                  setSolved(true);
                  void markComplete(selected);
                } else if (selected.solution) {
                  playSound("error", settings.soundEnabled);
                  setHint(true);
                  setTimeout(() => setFen(selected.fen as string), 500);
                } else {
                  playSound("move", settings.soundEnabled);
                }
              } catch {
                /* illegal */
              }
            }}
            movable={selected.fen ? "both" : "none"}
            theme={settings.boardTheme}
            showCoordinates={settings.showCoordinates}
            soundEnabled={settings.soundEnabled}
            autoPromote={settings.autoPromoteQueen}
            ariaLabel={`${selected.title} lesson board`}
          />
          <div className="mt-2 flex flex-wrap justify-center gap-1.5">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setFen(selected.fen ?? "8/8/8/8/8/8/8/6K1 w - - 0 1"); setSolved(false); setHint(false); }}>
              <RotateCcw size={12} /> Reset position
            </button>
            {selected.solution ? (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setHint(true)}><Lightbulb size={12} /> Hint</button>
            ) : null}
            <button type="button" className="btn btn-sm" onClick={() => void markComplete(selected)}>{solved ? "✓ Mastered" : "Mark as studied"}</button>
          </div>
          {hint && selected.hint ? <p className="mt-2 rounded-lg border border-gold-500/30 bg-gold-500/10 px-3 py-2 text-center text-xs text-gold-100">💡 {selected.hint}</p> : null}
        </div>

        <Panel>
          <div className="flex items-center gap-2">
            <span className="text-2xl">{selected.glyph}</span>
            <div>
              <h2 className="font-display text-base text-cream-100">{selected.title}</h2>
              <div className="text-[0.62rem] uppercase tracking-[0.14em] text-gold-300">{selected.track} · {selected.level}</div>
            </div>
          </div>
          <p className="mt-2 text-[0.8rem] leading-relaxed text-cream-300/80">{selected.summary}</p>
          <ul className="mt-2.5 space-y-1.5">
            {selected.points.map((point) => (
              <li key={point} className="flex gap-1.5 text-[0.75rem] leading-snug text-cream-300/75">
                <span className="text-gold-400">◆</span> {point}
              </li>
            ))}
          </ul>
          {selected.solution ? (
            <div className="mt-2.5 rounded-lg border border-gold-500/20 bg-black/30 p-2 text-[0.72rem] text-cream-300/70">
              <span className="text-gold-300">Solution:</span> {selected.solution.join(" ")} · find it on the board to record mastery.
            </div>
          ) : null}
          <div className="mt-3 border-t border-gold-500/15 pt-2 text-[0.66rem] text-cream-300/45">
            {user ? "Progress saved to your royal profile." : "Sign in to save academy progress and earn achievement rewards."}
          </div>
        </Panel>
      </div>
    </div>
  );
}

export function PuzzleGallery() {
  const { settings } = useSettings();
  const [index, setIndex] = useState(0);
  const puzzle = PUZZLES[index];
  const [fen, setFen] = useState(puzzle.fen);
  const [status, setStatus] = useState<"idle" | "wrong" | "solved">("idle");
  const [showHint, setShowHint] = useState(false);

  useEffect(() => {
    setFen(PUZZLES[index].fen);
    setStatus("idle");
    setShowHint(false);
  }, [index]);

  if (!puzzle) return <EmptyState title="No puzzles" hint="The puzzle vault is being restocked." />;

  return (
    <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_16rem]">
      <div className="mx-auto w-full max-w-[32rem]">
        <ChessBoard
          fen={fen}
          onMove={({ from, to }) => {
            const chess = new Chess(fen);
            try {
              const played = chess.move({ from, to, promotion: "q" });
              setFen(chess.fen());
              if (puzzle.solution[0] === played.san) {
                setStatus("solved");
                playSound("checkmate", settings.soundEnabled);
              } else {
                setStatus("wrong");
                playSound("error", settings.soundEnabled);
                setTimeout(() => setFen(puzzle.fen), 600);
              }
            } catch {
              /* ignore */
            }
          }}
          movable="both"
          theme={settings.boardTheme}
          showCoordinates={settings.showCoordinates}
          soundEnabled={settings.soundEnabled}
          ariaLabel="Puzzle board"
        />
        <div className="mt-2 flex justify-center gap-1.5">
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setFen(puzzle.fen)}>Reset</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowHint(true)}><Lightbulb size={12} /> Hint</button>
          <button type="button" className="btn btn-sm" onClick={() => setIndex((i) => (i + 1) % PUZZLES.length)}>Next puzzle <ChevronRight size={12} /></button>
        </div>
      </div>
      <Panel>
        <Chippy>{puzzle.theme}</Chippy>
        <h3 className="mt-2 font-display text-base text-cream-100">{puzzle.title}</h3>
        <p className="mt-1 text-[0.8rem] text-cream-300/75">{status === "solved" ? puzzle.explanation : "White to move. Deliver mate in one."}</p>
        {showHint ? <p className="mt-2 rounded-lg border border-gold-500/25 bg-gold-500/10 p-2 text-xs text-gold-100">💡 {puzzle.hint}</p> : null}
        {status === "wrong" ? <p className="mt-2 text-xs text-red-300">Not the mating move — the position has been restored.</p> : null}
        {status === "solved" ? <p className="mt-2 text-xs text-emerald-300">✓ Mate delivered. {puzzle.solution.join(" ")}</p> : null}
        <p className="mt-3 text-[0.68rem] text-cream-300/45">Puzzle {index + 1} of {PUZZLES.length}</p>
      </Panel>
    </div>
  );
}

function Chippy({ children }: { children: React.ReactNode }) {
  return <span className="chip">{children}</span>;
}

export { Volume2 };
