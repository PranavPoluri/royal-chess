"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Chess } from "chess.js";
import { ChevronLeft, ChevronRight, Download, Search } from "lucide-react";
import ChessBoard from "@/components/board/ChessBoard";
import { useSession, useSettings, useToast } from "@/components/providers";
import { Chip, Coin, EmptyState, ErrorNotice, PageHeader, Panel, SectionTitle, Spinner } from "@/components/ui";
import { api } from "@/lib/client-api";
import { analyzeMoves, type AnalyzedMove } from "@/lib/engine";
import { downloadText, pgnHeaders } from "@/lib/chess-utils";
import type { GameDto } from "@/lib/types";

export default function HistoryPage() {
  const { user, loading: sessionLoading } = useSession();
  const { settings } = useSettings();
  const { push } = useToast();
  const [games, setGames] = useState<GameDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<GameDto | null>(null);
  const [ply, setPly] = useState(0);
  const [analysis, setAnalysis] = useState<AnalyzedMove[] | null>(null);
  const [accuracy, setAccuracy] = useState<{ white: number; black: number } | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [filter, setFilter] = useState<"all" | "win" | "loss" | "draw">("all");
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    api<{ games: GameDto[] }>("/api/game?view=history&limit=50")
      .then((data) => {
        setGames(data.games);
        setSelected(data.games[0] ?? null);
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, [user]);

  const positions = useMemo(() => {
    if (!selected) return [{ fen: new Chess().fen(), from: null as string | null, to: null as string | null, san: "" }];
    const chess = new Chess();
    const list = [{ fen: chess.fen(), from: null as string | null, to: null as string | null, san: "start" }];
    for (const san of selected.moves) {
      try {
        const move = chess.move(san);
        list.push({ fen: chess.fen(), from: move.from, to: move.to, san: move.san });
      } catch {
        break;
      }
    }
    return list;
  }, [selected]);

  const runAnalysis = async () => {
    if (!selected || analyzing) return;
    setAnalyzing(true);
    try {
      const result = await analyzeMoves(selected.moves);
      setAnalysis(result.moves);
      setAccuracy(result.accuracy);
      push("Engine review complete. Tags are estimates, not official results.", "info");
    } catch {
      push("Analysis failed. Try a shorter game.", "error");
    } finally {
      setAnalyzing(false);
    }
  };

  const side = user && selected ? (selected.white.id === user.id ? "white" : selected.black.id === user.id ? "black" : null) : null;
  const filtered = games.filter((game) => {
    const mine = user ? (game.white.id === user.id ? "white" : game.black.id === user.id ? "black" : null) : null;
    const result = game.result === "draw" ? "draw" : mine && game.result === mine ? "win" : "loss";
    const matchesFilter = filter === "all" || filter === result;
    const matchesQuery = !query || game.white.name.toLowerCase().includes(query.toLowerCase()) || game.black.name.toLowerCase().includes(query.toLowerCase());
    return matchesFilter && matchesQuery;
  });

  if (sessionLoading || loading) return <Spinner label="Fetching the royal archives…" />;
  if (!user) {
    return (
      <div>
        <PageHeader eyebrow="Archives" title="Game History" subtitle="Sign in to review every archived game, with move-by-move replay and engine analysis." />
        <EmptyState icon="🔐" title="Your archive is locked" hint="Your games, ratings and coins follow your account on every device." action={<Link href="/login" className="btn btn-sm mt-2">Sign in</Link>} />
      </div>
    );
  }
  if (error) return <ErrorNotice message={error} />;

  return (
    <div>
      <PageHeader
        eyebrow="The royal archives"
        title="Game History"
        subtitle="Official results are authoritative. Engine review is clearly marked and never affects rating or coins."
        actions={<Chip>{games.length} archived games</Chip>}
      />

      {games.length === 0 ? (
        <EmptyState
          icon="♜"
          title="No games archived yet"
          hint="Finish a game against the engine, a friend or an online opponent and it will appear here with full replay."
          action={<Link href="/play" className="btn btn-sm mt-2">Enter the arena</Link>}
        />
      ) : (
        <div className="grid gap-3 lg:grid-cols-[21rem_minmax(0,1fr)]">
          <div className="space-y-2">
            <div className="flex gap-1.5">
              <div className="relative flex-1">
                <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-cream-300/40" />
                <input className="field !min-h-9 !py-1 pl-8 text-xs" placeholder="Search opponent" value={query} onChange={(e) => setQuery(e.target.value)} />
              </div>
              <select className="field !min-h-9 !w-auto !py-1 text-xs" value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)} aria-label="Filter results">
                <option value="all">All</option>
                <option value="win">Wins</option>
                <option value="loss">Losses</option>
                <option value="draw">Draws</option>
              </select>
            </div>
            <div className="max-h-[34rem] space-y-1.5 overflow-y-auto pr-1 slim-scroll">
              {filtered.map((game) => {
                const mine = game.white.id === user.id ? "white" : game.black.id === user.id ? "black" : null;
                const outcome = game.result === "draw" ? "draw" : mine && game.result === mine ? "win" : "loss";
                const opponent = mine === "white" ? game.black : game.white;
                return (
                  <button
                    key={game.id}
                    type="button"
                    onClick={() => { setSelected(game); setPly(0); setAnalysis(null); setAccuracy(null); }}
                    className={`w-full rounded-lg border px-2.5 py-2 text-left transition ${selected?.id === game.id ? "border-gold-400/70 bg-gold-500/12" : "border-gold-500/15 bg-black/25 hover:border-gold-500/40"}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[0.8rem] font-semibold text-cream-100">vs {opponent.name}</span>
                      <Chip tone={outcome === "win" ? "win" : outcome === "loss" ? "loss" : "draw"}>{outcome}</Chip>
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[0.62rem] text-cream-300/50">
                      <span>{game.mode}</span>
                      <span>·</span>
                      <span>{game.timeControlId}</span>
                      <span>·</span>
                      <span>{game.rated ? "rated" : "casual"}</span>
                      {game.entryFee > 0 ? <><span>·</span><Coin amount={game.entryFee} /></> : null}
                    </div>
                    <div className="text-[0.6rem] text-cream-300/35">{game.endedAt ? new Date(game.endedAt).toLocaleString() : ""}</div>
                  </button>
                );
              })}
              {filtered.length === 0 ? <p className="px-2 py-4 text-center text-xs text-cream-300/50">No games match that filter.</p> : null}
            </div>
          </div>

          {selected ? (
            <div className="space-y-3">
              <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_15rem]">
                <div className="mx-auto w-full max-w-[33rem]">
                  <ChessBoard
                    fen={positions[Math.min(ply, positions.length - 1)].fen}
                    lastMove={positions[Math.min(ply, positions.length - 1)].from ? { from: positions[Math.min(ply, positions.length - 1)].from as string, to: positions[Math.min(ply, positions.length - 1)].to as string } : null}
                    movable="none"
                    theme={settings.boardTheme}
                    showCoordinates={settings.showCoordinates}
                    ariaLabel="Game replay board"
                  />
                  <div className="mt-2 flex items-center justify-center gap-1.5">
                    <button type="button" className="icon-btn" onClick={() => setPly((p) => Math.max(0, p - 1))} aria-label="Previous"><ChevronLeft size={16} /></button>
                    <button type="button" className="icon-btn" onClick={() => setPly((p) => Math.max(0, p - 1))} aria-label="Back">◀</button>
                    <button type="button" className="icon-btn" onClick={() => setPly((p) => Math.min(positions.length - 1, p + 1))} aria-label="Next"><ChevronRight size={16} /></button>
                    <span className="rounded-md border border-gold-500/25 bg-black/40 px-2 py-1 text-[0.66rem] tabular-nums text-cream-300/70">{ply}/{positions.length - 1}</span>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() =>
                        downloadText(
                          `royal-chess-${selected.id.slice(0, 8)}.pgn`,
                          `${pgnHeaders({ whiteName: selected.white.name, blackName: selected.black.name, result: selected.result, date: new Date(selected.createdAt), category: selected.category, whiteRating: selected.white.rating, blackRating: selected.black.rating })}\n\n${selected.moves.map((m, i) => (i % 2 === 0 ? `${i / 2 + 1}. ${m}` : m)).join(" ")} ${selected.result === "white" ? "1-0" : selected.result === "black" ? "0-1" : "1/2-1/2"}`,
                        )
                      }
                    >
                      <Download size={12} /> PGN
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  <Panel padded={false} className="overflow-hidden">
                    <div className="border-b border-gold-500/15 px-3 py-2 font-display text-[0.62rem] uppercase tracking-[0.16em] text-gold-300">Official result</div>
                    <div className="p-2.5">
                      <div className="font-display text-base text-cream-100">
                        {selected.result === "draw" ? "Draw" : `${selected.result === "white" ? selected.white.name : selected.black.name} won`}
                      </div>
                      <div className="text-[0.7rem] capitalize text-cream-300/60">{selected.resultReason?.replace("-", " ")}</div>
                      <div className="mt-2 grid grid-cols-2 gap-1.5">
                        <div className="panel-inset p-1.5 text-center">
                          <div className="stat-label">Your ELO</div>
                          <div className="font-display text-sm text-cream-100">
                            {side === "white" ? selected.white.eloDelta : selected.black.eloDelta}
                          </div>
                        </div>
                        <div className="panel-inset p-1.5 text-center">
                          <div className="stat-label">Coins</div>
                          <div className="font-display text-sm text-gold-200">
                            {selected.entryFee > 0 ? (selected.result === side ? `+${Math.floor(selected.entryFee * 1.8).toLocaleString()}` : `−${selected.entryFee.toLocaleString()}`) : "free"}
                          </div>
                        </div>
                      </div>
                    </div>
                  </Panel>
                  <Panel padded={false} className="overflow-hidden">
                    <div className="border-b border-gold-500/15 px-3 py-2 font-display text-[0.62rem] uppercase tracking-[0.16em] text-gold-300">Moves</div>
                    <div className="max-h-40 overflow-y-auto p-1.5 slim-scroll">
                      {Array.from({ length: Math.ceil(selected.moves.length / 2) }).map((_, i) => (
                        <div key={i} className="move-row">
                          <span className="text-[0.64rem] text-cream-300/40">{i + 1}.</span>
                          <button type="button" className={`move-san text-left ${ply === i * 2 + 1 ? "active" : ""}`} onClick={() => setPly(i * 2 + 1)}>{selected.moves[i * 2]}</button>
                          <button type="button" className={`move-san text-left ${ply === i * 2 + 2 ? "active" : ""}`} onClick={() => setPly(i * 2 + 2)}>{selected.moves[i * 2 + 1] ?? ""}</button>
                        </div>
                      ))}
                    </div>
                  </Panel>
                  <button type="button" className="btn btn-sm w-full" onClick={runAnalysis} disabled={analyzing}>
                    {analyzing ? "Reviewing…" : "Run engine review"}
                  </button>
                </div>
              </div>

              {analysis ? (
                <Panel>
                  <SectionTitle right={<Chip>Engine estimate</Chip>}>Move review</SectionTitle>
                  <div className="mb-2 grid grid-cols-2 gap-2">
                    <div className="panel-inset p-2 text-center"><div className="stat-label">White accuracy</div><div className="font-display text-lg text-cream-100">{accuracy?.white}%</div></div>
                    <div className="panel-inset p-2 text-center"><div className="stat-label">Black accuracy</div><div className="font-display text-lg text-cream-100">{accuracy?.black}%</div></div>
                  </div>
                  <div className="grid max-h-40 grid-cols-2 gap-1 overflow-y-auto sm:grid-cols-4 slim-scroll">
                    {analysis.map((move) => (
                      <div key={move.ply} className="flex items-center justify-between rounded border border-gold-500/12 px-1.5 py-1 text-[0.68rem]">
                        <span className="text-cream-200/85">{move.ply + 1}. {move.san}</span>
                        <span className={move.tag === "blunder" ? "text-red-300" : move.tag === "mistake" ? "text-orange-300" : move.tag === "inaccuracy" ? "text-yellow-200" : "text-emerald-300"}>{move.tag}</span>
                      </div>
                    ))}
                  </div>
                  <p className="mt-2 text-[0.65rem] text-cream-300/45">
                    Engine review is an independent estimate produced in your browser. It is not an official result and never changes ratings or coins.
                  </p>
                </Panel>
              ) : null}
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
