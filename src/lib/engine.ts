import { Chess, type Move } from "chess.js";

/**
 * ROYAL CHESS engine.
 *
 * A self-contained negamax alpha-beta engine with piece-square evaluation,
 * MVV-LVA move ordering, quiescence search and iterative deepening under a
 * wall-clock budget. It runs fully client-side, so bot games keep working
 * offline and need no external Stockfish binary or WASM asset.
 *
 * Levels differ by search depth, thinking time and how wide a window of good
 * moves they sample - they never intentionally play an illegal or losing move.
 */

const PIECE_VALUE: Record<string, number> = { p: 100, n: 320, b: 335, r: 500, q: 950, k: 20000 };

const PST: Record<string, number[]> = {
  p: [
    0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5, 0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5,
    5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0,
  ],
  n: [
    -50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5,
    10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50,
  ],
  b: [
    -20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10,
    10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20,
  ],
  r: [
    0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0,
    0, -5, 0, 0, 0, 5, 5, 0, 0, 0,
  ],
  q: [
    -20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5, 0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5,
    0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20,
  ],
  k: [
    -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40,
    -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20,
  ],
};

const KING_ENDGAME: number[] = [
  -50, -40, -30, -20, -20, -30, -40, -50, -30, -20, -10, 0, 0, -10, -20, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 30, 40, 40, 30, -10,
  -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -30, 0, 0, 0, 0, -30, -30, -50, -30, -30, -30, -30, -30, -30, -50, -30,
];

function evaluate(chess: Chess): number {
  if (chess.isCheckmate()) return chess.turn() === "w" ? -100000 : 100000;
  if (chess.isDraw()) return 0;

  const board = chess.board();
  let score = 0;
  let material = 0;
  for (const row of board) for (const sq of row) if (sq && sq.type !== "k") material += PIECE_VALUE[sq.type];

  for (let r = 0; r < 8; r += 1) {
    const row = board[r];
    for (let f = 0; f < 8; f += 1) {
      const sq = row[f];
      if (!sq) continue;
      const value = PIECE_VALUE[sq.type];
      const tableIndex = sq.color === "w" ? r * 8 + f : (7 - r) * 8 + f;
      let positional: number;
      if (sq.type === "k") {
        positional = material < 2200 ? KING_ENDGAME[tableIndex] : PST.k[tableIndex];
      } else {
        positional = PST[sq.type][tableIndex];
      }
      score += sq.color === "w" ? value + positional : -(value + positional);
    }
  }
  // small mobility term keeps the engine from shuffling
  const moves = chess.moves().length;
  score += chess.turn() === "w" ? moves : -moves;
  return score;
}

type ScoredMove = { move: Move; score: number };

function orderMoves(moves: Move[]): Move[] {
  return [...moves].sort((a, b) => scoreMove(b) - scoreMove(a));
}

function scoreMove(move: Move): number {
  let score = 0;
  if (move.captured) score += 10 * PIECE_VALUE[move.captured] - PIECE_VALUE[move.piece];
  if (move.promotion) score += PIECE_VALUE[move.promotion] ?? 0;
  if (move.san.includes("+")) score += 60;
  if (move.san.includes("#")) score += 10000;
  return score;
}

class Timeout extends Error {}

class Search {
  chess: Chess;
  deadline: number;
  nodes = 0;
  constructor(fen: string, timeMs: number) {
    this.chess = new Chess(fen);
    this.deadline = Date.now() + timeMs;
  }
  private checkTime() {
    this.nodes += 1;
    if ((this.nodes & 255) === 0 && Date.now() > this.deadline) throw new Timeout();
  }
  quiescence(alpha: number, beta: number, depth: number): number {
    this.checkTime();
    const standPat = evaluate(this.chess) * (this.chess.turn() === "w" ? 1 : -1);
    if (depth === 0) return standPat;
    if (standPat >= beta) return beta;
    let best = Math.max(alpha, standPat);
    const captures = this.chess.moves({ verbose: true }).filter((m) => m.captured || m.promotion);
    for (const move of orderMoves(captures)) {
      this.chess.move(move);
      const score = -this.quiescence(-beta, -best, depth - 1);
      this.chess.undo();
      if (score >= beta) return beta;
      if (score > best) best = score;
    }
    return best;
  }
  negamax(depth: number, alpha: number, beta: number): number {
    this.checkTime();
    if (this.chess.isGameOver()) return evaluate(this.chess) * (this.chess.turn() === "w" ? 1 : -1);
    if (depth === 0) return this.quiescence(alpha, beta, 3);
    let best = -Infinity;
    for (const move of orderMoves(this.chess.moves({ verbose: true }))) {
      this.chess.move(move);
      const score = -this.negamax(depth - 1, -beta, -alpha);
      this.chess.undo();
      if (score > best) best = score;
      if (best > alpha) alpha = best;
      if (alpha >= beta) break;
    }
    return best;
  }
}

export type EngineChoice = { from: string; to: string; promotion?: string; san: string; score: number; depth: number; nodes: number };

export async function findBestMove(
  fen: string,
  options: { depth: number; timeMs: number; randomness?: number },
): Promise<EngineChoice | null> {
  // let the UI paint the "thinking" state before the synchronous search begins
  await new Promise((resolve) => setTimeout(resolve, 16));
  const chess = new Chess(fen);
  const legal = chess.moves({ verbose: true });
  if (!legal.length) return null;

  const search = new Search(fen, Math.max(80, options.timeMs));
  let scored: ScoredMove[] = legal.map((move) => ({ move, score: 0 }));
  let reachedDepth = 0;

  const maxDepth = Math.max(1, Math.min(6, options.depth));
  for (let depth = 1; depth <= maxDepth; depth += 1) {
    const current: ScoredMove[] = [];
    try {
      for (const move of orderMoves(legal)) {
        chess.move(move);
        const score = -search.negamax(depth - 1, -Infinity, Infinity);
        chess.undo();
        current.push({ move, score });
      }
      current.sort((a, b) => b.score - a.score);
      scored = current;
      reachedDepth = depth;
      if (Math.abs(current[0].score) > 90000) break;
      if (Date.now() > search.deadline) break;
    } catch (err) {
      if (!(err instanceof Timeout)) throw err;
      break;
    }
  }

  const spread = options.randomness ?? 0;
  let choice = scored[0];
  if (spread > 0 && scored.length > 1) {
    const bestScore = scored[0].score;
    const window = 160 * spread;
    const candidates = scored.filter((entry) => entry.score >= bestScore - window).slice(0, 5);
    choice = candidates[Math.floor(Math.random() * candidates.length)] ?? scored[0];
  }

  const bestMove = choice.move;
  return {
    from: bestMove.from,
    to: bestMove.to,
    promotion: bestMove.promotion,
    san: bestMove.san,
    score: choice.score,
    depth: reachedDepth || 1,
    nodes: search.nodes,
  };
}

export type AnalysisTag = "best" | "good" | "inaccuracy" | "mistake" | "blunder" | "brilliant";

export type AnalyzedMove = {
  ply: number;
  san: string;
  color: "w" | "b";
  tag: AnalysisTag;
  before: number;
  after: number;
};

/** Shallow, fast, best-effort positional analysis used by the review panel. */
export function quickEvaluate(fen: string): number {
  return evaluate(new Chess(fen));
}

export async function analyzeMoves(moves: string[], depth = 2): Promise<{ moves: AnalyzedMove[]; accuracy: { white: number; black: number } }> {
  const chess = new Chess();
  const result: AnalyzedMove[] = [];
  const losses = { w: [] as number[], b: [] as number[] };

  for (let i = 0; i < moves.length; i += 1) {
    const color = chess.turn();
    const before = quickEvaluate(chess.fen()) * (color === "w" ? 1 : -1);
    let played: Move | null = null;
    try {
      played = chess.move(moves[i]);
    } catch {
      break;
    }
    const fenAfter = chess.fen();
    await new Promise((r) => setTimeout(r, 0));
    let bestScore = before;
    const probe = new Chess(fenAfter);
    const replies = probe.moves({ verbose: true });
    if (replies.length) {
      bestScore = Infinity;
      for (const reply of replies.slice(0, 12)) {
        try {
          probe.move(reply);
          const val = quickEvaluate(probe.fen()) * (color === "w" ? 1 : -1);
          if (val < bestScore) bestScore = val;
          probe.undo();
        } catch {
          /* ignore */
        }
      }
      if (!Number.isFinite(bestScore)) bestScore = before;
    }
    let score = -bestScore;
    if (!played) {
      score = before;
    }
    const loss = Math.max(0, before - score);
    losses[color].push(loss);
    let tag: AnalysisTag = "good";
    if (loss <= 25) tag = "best";
    else if (loss <= 70) tag = "good";
    else if (loss <= 150) tag = "inaccuracy";
    else if (loss <= 300) tag = "mistake";
    else tag = "blunder";
    result.push({ ply: i, san: played?.san ?? moves[i], color, tag, before: Math.round(before), after: Math.round(score) });
    void depth;
  }

  const accuracyFor = (arr: number[]) => {
    if (!arr.length) return 100;
    const avg = arr.reduce((a, b) => a + b, 0) / arr.length;
    return Math.max(0, Math.min(100, Math.round(100 - avg / 8)));
  };
  return { moves: result, accuracy: { white: accuracyFor(losses.w), black: accuracyFor(losses.b) } };
}
