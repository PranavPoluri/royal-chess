import { Chess } from "chess.js";

export const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

export type MoveSoundKind = "move" | "capture" | "check" | "castle" | "promote" | "checkmate" | "start" | "end";

export function replayChess(moves: string[]): Chess {
  const chess = new Chess();
  for (const san of moves) {
    try {
      chess.move(san);
    } catch {
      break;
    }
  }
  return chess;
}

export function boardFromMoves(moves: string[]): Chess {
  return replayChess(moves);
}

const PIECE_NAMES = ["p", "n", "b", "r", "q"] as const;

/** Which pieces each side has captured, e.g. white: "pn" means White took a pawn and knight. */
export function capturedPieces(chess: Chess): { white: string; black: string } {
  const counts = {
    w: { p: 0, n: 0, b: 0, r: 0, q: 0 },
    b: { p: 0, n: 0, b: 0, r: 0, q: 0 },
  };
  for (const row of chess.board()) {
    for (const square of row) {
      if (!square) continue;
      if (square.type === "k") continue;
      counts[square.color][square.type as (typeof PIECE_NAMES)[number]] += 1;
    }
  }
  const starting = { p: 8, n: 2, b: 2, r: 2, q: 1 };
  let white = "";
  let black = "";
  for (const piece of ["q", "r", "b", "n", "p"] as const) {
    white += piece.repeat(Math.max(0, starting[piece] - counts.b[piece]));
    black += piece.repeat(Math.max(0, starting[piece] - counts.w[piece]));
  }
  return { white, black };
}

export function describeMove(chess: Chess, moveSan: string, previousFen: string): MoveSoundKind {
  if (chess.isCheckmate()) return "checkmate";
  if (chess.isCheck()) return "check";
  const prev = new Chess(previousFen);
  const probe = new Chess(previousFen);
  let captured = false;
  let castle = false;
  let promote = false;
  try {
    const result = probe.move(moveSan);
    captured = Boolean(result.captured);
    promote = Boolean(result.promotion);
    castle = result.flags.includes("k") || result.flags.includes("q");
  } catch {
    void prev;
  }
  if (promote) return "promote";
  if (castle) return "castle";
  if (captured) return "capture";
  return "move";
}

export function formatClock(ms: number): string {
  const clamped = Math.max(0, ms);
  const totalSeconds = Math.floor(clamped / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (clamped < 20_000) {
    const tenths = Math.floor((clamped % 1000) / 100);
    return `${minutes}:${String(seconds).padStart(2, "0")}.${tenths}`;
  }
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export function moveResultReason(chess: Chess): string | null {
  if (chess.isCheckmate()) return "checkmate";
  if (chess.isStalemate()) return "stalemate";
  if (chess.isInsufficientMaterial()) return "insufficient material";
  if (chess.isThreefoldRepetition()) return "threefold repetition";
  if (chess.isDraw()) {
    if (chess.history().length >= 100) return "fifty-move rule";
    return "draw";
  }
  return null;
}

export function resultSideForMate(chess: Chess): "white" | "black" | "draw" {
  if (chess.isCheckmate()) return chess.turn() === "w" ? "black" : "white";
  return "draw";
}

export function uciOf(move: { from: string; to: string; promotion?: string }): string {
  return `${move.from}${move.to}${move.promotion ?? ""}`;
}

export function sideToColor(side: string): "w" | "b" {
  return side === "white" ? "w" : "b";
}

export function otherSide(side: "white" | "black"): "white" | "black" {
  return side === "white" ? "black" : "white";
}

export function squareName(file: number, rank: number): string {
  return `${"abcdefgh"[file]}${rank + 1}`;
}

export function pgnHeaders(game: {
  whiteName: string;
  blackName: string;
  result: string | null;
  date: Date;
  category: string;
  whiteRating: number;
  blackRating: number;
}): string {
  const resultValue = game.result === "white" ? "1-0" : game.result === "black" ? "0-1" : "1/2-1/2";
  return [
    `[Event "Royal Chess ${game.category}"]`,
    `[Site "Royal Chess Arena"]`,
    `[Date "${game.date.toISOString().slice(0, 10).replace(/-/g, ".")}"]`,
    `[White "${game.whiteName}"]`,
    `[Black "${game.blackName}"]`,
    `[Result "${resultValue}"]`,
    `[WhiteElo "${game.whiteRating}"]`,
    `[BlackElo "${game.blackRating}"]`,
    `[Link "https://royalchess.local/game"]`,
  ].join("\n");
}

export function downloadText(filename: string, text: string, mime = "text/plain") {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
