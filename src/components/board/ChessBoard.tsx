"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Chess } from "chess.js";
import { playSound } from "@/lib/sound";

export type BoardMove = { from: string; to: string; promotion?: string };
type PieceColor = "w" | "b";
type PieceType = "p" | "n" | "b" | "r" | "q" | "k";

const FILES = ["a", "b", "c", "d", "e", "f", "g", "h"];

const SHAPES: Record<PieceType, { body: React.ReactNode; detail?: React.ReactNode }> = {
  p: {
    body: (
      <>
        <circle cx="50" cy="29" r="12.5" />
        <path d="M40 42c0 11-3 17-8 24-3 5-5 9-5 13h46c0-4-2-8-5-13-5-7-8-13-8-24z" />
        <rect x="24" y="79" width="52" height="10" rx="5" />
      </>
    ),
    detail: <path d="M42 58h16" />,
  },
  r: {
    body: (
      <>
        <path d="M26 18h11v9h9v-9h8v9h9v-9h11v24l-7 8v21H33V50l-7-8z" />
        <rect x="25" y="79" width="50" height="10" rx="5" />
      </>
    ),
    detail: <path d="M35 63h30M35 71h30" />,
  },
  n: {
    body: (
      <>
        <path d="M32 84c-2-16 2-29 11-38-5-2-9 0-12 4-4-7-3-14 2-20l13-14c1 6 4 9 10 10 13 3 20 14 22 29 1 9 1 19 0 29z" />
        <rect x="27" y="78" width="47" height="11" rx="5" />
      </>
    ),
    detail: (
      <>
        <circle cx="60" cy="38" r="3.2" />
        <path d="M49 25c-6 4-10 9-12 16M38 84c2-12 6-20 12-25" />
      </>
    ),
  },
  b: {
    body: (
      <>
        <circle cx="50" cy="16" r="6.5" />
        <path d="M50 25c13 8 21 22 21 33 0 8-4 14-9 18H38c-5-4-9-10-9-18 0-11 8-25 21-33z" />
        <rect x="30" y="76" width="40" height="6" rx="3" />
        <rect x="24" y="82" width="52" height="8" rx="4" />
      </>
    ),
    detail: <path d="M50 44v16M42 52h16" />,
  },
  q: {
    body: (
      <>
        <circle cx="50" cy="17" r="7" />
        <path d="M22 40l11 9 10-19 7 19 7-19 10 19 11-9-7 30H29z" />
        <path d="M33 70h34l5 9H28z" />
        <rect x="24" y="81" width="52" height="8" rx="4" />
      </>
    ),
    detail: <path d="M40 58h20" />,
  },
  k: {
    body: (
      <>
        <path d="M46 9h8v8h8v7h-8v8h-8v-8h-8v-7h8z" />
        <path d="M31 44c-1-7 4-12 11-11 4 1 6 3 8 6 2-3 4-5 8-6 7-1 12 4 11 11-1 5-3 8-6 11H37c-3-3-5-6-6-11z" />
        <path d="M37 66h26c2 6 4 10 7 14H30c3-4 5-8 7-14z" />
        <rect x="24" y="81" width="52" height="8" rx="4" />
      </>
    ),
    detail: <path d="M43 58h14" />,
  },
};

export function PieceDefs() {
  return (
    <svg width="0" height="0" className="absolute" aria-hidden focusable="false">
      <defs>
        <linearGradient id="ivoryGrad" x1="0" y1="0" x2="0.6" y2="1">
          <stop offset="0%" stopColor="#fffdf4" />
          <stop offset="45%" stopColor="#f3e6c8" />
          <stop offset="100%" stopColor="#cfbb95" />
        </linearGradient>
        <linearGradient id="ebonyGrad" x1="0" y1="0" x2="0.6" y2="1">
          <stop offset="0%" stopColor="#4c4038" />
          <stop offset="42%" stopColor="#241c17" />
          <stop offset="100%" stopColor="#0b0806" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export function PieceGlyph({
  type,
  color,
  size = 48,
  className = "",
}: {
  type: PieceType;
  color: PieceColor;
  size?: number | string;
  className?: string;
}) {
  const shape = SHAPES[type];
  return (
    <svg
      viewBox="0 0 100 100"
      className={`piece-svg ${color === "w" ? "piece-white" : "piece-black"} ${className}`}
      style={{ width: size, height: size }}
      aria-hidden
      focusable="false"
    >
      <g className="piece-body">{shape.body}</g>
      {shape.detail ? <g className="piece-detail">{shape.detail}</g> : null}
    </svg>
  );
}

type PieceOnBoard = { id: string; square: string; type: PieceType; color: PieceColor };

let pieceSeq = 0;

function trackPieces(previous: PieceOnBoard[], fen: string): PieceOnBoard[] {
  let game: Chess;
  try {
    game = new Chess(fen);
  } catch {
    game = new Chess();
  }
  const next: Omit<PieceOnBoard, "id">[] = [];
  for (const row of game.board()) {
    for (const cell of row) {
      if (cell) next.push({ square: cell.square, type: cell.type, color: cell.color });
    }
  }
  const used = new Set<string>();
  const tracked: PieceOnBoard[] = next.map((piece) => {
    let match = previous.find((p) => !used.has(p.id) && p.square === piece.square && p.type === piece.type && p.color === piece.color);
    if (!match) {
      const sameKind = previous.filter((p) => !used.has(p.id) && p.type === piece.type && p.color === piece.color);
      if (sameKind.length === 1) match = sameKind[0];
      if (!match && sameKind.length > 1) {
        const targetFile = FILES.indexOf(piece.square[0]);
        const targetRank = Number(piece.square[1]);
        match = sameKind.sort((a, b) => {
          const da = Math.abs(FILES.indexOf(a.square[0]) - targetFile) + Math.abs(Number(a.square[1]) - targetRank);
          const db = Math.abs(FILES.indexOf(b.square[0]) - targetFile) + Math.abs(Number(b.square[1]) - targetRank);
          return da - db;
        })[0];
      }
    }
    if (match) {
      used.add(match.id);
      return { ...piece, id: match.id };
    }
    pieceSeq += 1;
    return { ...piece, id: `pc-${pieceSeq}` };
  });
  return tracked;
}

export type ChessBoardProps = {
  fen: string;
  orientation?: "white" | "black";
  onMove?: (move: BoardMove) => void;
  movable?: "w" | "b" | "both" | "none";
  lastMove?: { from: string; to: string } | null;
  theme?: string;
  showCoordinates?: boolean;
  soundEnabled?: boolean;
  animationsEnabled?: boolean;
  autoPromote?: boolean;
  accent?: { square: string; tone: "good" | "bad" }[];
  hintSquares?: string[];
  className?: string;
  disabled?: boolean;
  ariaLabel?: string;
};

export default function ChessBoard({
  fen,
  orientation = "white",
  onMove,
  movable = "both",
  lastMove,
  theme = "royal-walnut",
  showCoordinates = true,
  soundEnabled = true,
  animationsEnabled = true,
  autoPromote = false,
  accent = [],
  hintSquares = [],
  className = "",
  disabled = false,
  ariaLabel = "Chess board",
}: ChessBoardProps) {
  const boardRef = useRef<HTMLDivElement>(null);
  const pieceCache = useRef<PieceOnBoard[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [promotion, setPromotion] = useState<{ from: string; to: string; color: PieceColor } | null>(null);
  const [drag, setDrag] = useState<{ from: string; x: number; y: number; active: boolean; pointerId: number } | null>(null);
  const [cursor, setCursor] = useState("e2");
  const [fx, setFx] = useState<{ id: number; square: string }[]>([]);
  const [shake, setShake] = useState(0);
  const [flash, setFlash] = useState<string | null>(null);

  const chess = useMemo(() => {
    try {
      return new Chess(fen);
    } catch {
      return new Chess();
    }
  }, [fen]);

  const pieces = useMemo(() => {
    const tracked = trackPieces(pieceCache.current, chess.fen());
    pieceCache.current = tracked;
    return tracked;
  }, [chess]);

  const turn = chess.turn();
  const kingSquare = useMemo(() => {
    if (!chess.isCheck()) return null;
    for (const row of chess.board()) for (const cell of row) if (cell && cell.type === "k" && cell.color === turn) return cell.square;
    return null;
  }, [chess, turn]);

  const movableSide = movable === "both" ? turn : movable;
  const canDrag = !disabled && Boolean(onMove) && movable !== "none";

  const targets = useMemo(() => {
    if (!selected) return new Map<string, boolean>();
    const map = new Map<string, boolean>();
    try {
      for (const move of chess.moves({ square: selected as never, verbose: true })) map.set(move.to, Boolean(move.captured));
    } catch {
      /* ignore */
    }
    return map;
  }, [chess, selected]);

  useEffect(() => {
    setSelected(null);
    setPromotion(null);
  }, [orientation]);

  const emit = useCallback(
    (move: BoardMove) => {
      if (!onMove) return;
      const probe = new Chess(fen);
      let captured = false;
      let mate = false;
      let check = false;
      try {
        const played = probe.move({ from: move.from, to: move.to, promotion: move.promotion ?? "q" });
        captured = Boolean(played.captured);
        mate = probe.isCheckmate();
        check = probe.isCheck();
      } catch {
        return;
      }
      onMove(move);
      if (!animationsEnabled) return;
      if (captured || mate) {
        const id = Date.now();
        setFx((prev) => [...prev.slice(-2), { id, square: move.to }]);
        setTimeout(() => setFx((prev) => prev.filter((f) => f.id !== id)), 720);
      }
      if (mate || captured) setShake((s) => s + 1);
      if (check && !mate) {
        const id = Date.now() + 1;
        setFlash(move.to);
        setFx((prev) => [...prev.slice(-2), { id, square: move.to }]);
        setTimeout(() => setFx((prev) => prev.filter((f) => f.id !== id)), 720);
        setTimeout(() => setFlash(null), 420);
      }
      playSound(mate ? "checkmate" : captured ? "capture" : check ? "check" : "move", soundEnabled);
    },
    [animationsEnabled, fen, onMove, soundEnabled],
  );

  const attempt = useCallback(
    (from: string, to: string) => {
      if (from === to) {
        setSelected(null);
        return;
      }
      const piece = chess.get(from as never);
      if (!piece) return;
      const legal = chess.moves({ square: from as never, verbose: true }).some((m) => m.to === to);
      if (!legal) {
        setSelected(null);
        playSound("error", soundEnabled);
        return;
      }
      const isPromotion = piece.type === "p" && (to[1] === "8" || to[1] === "1");
      if (isPromotion && !autoPromote) {
        setPromotion({ from, to, color: piece.color });
        setSelected(null);
        return;
      }
      emit({ from, to, promotion: isPromotion ? "q" : undefined });
      setSelected(null);
    },
    [autoPromote, chess, emit, soundEnabled],
  );

  const squareFromPoint = useCallback(
    (clientX: number, clientY: number): string | null => {
      const el = boardRef.current;
      if (!el) return null;
      const rect = el.getBoundingClientRect();
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      if (x < 0 || y < 0 || x > rect.width || y > rect.height) return null;
      const col = Math.min(7, Math.floor((x / rect.width) * 8));
      const row = Math.min(7, Math.floor((y / rect.height) * 8));
      const file = orientation === "white" ? col : 7 - col;
      const rank = orientation === "white" ? 7 - row : row;
      return `${FILES[file]}${rank + 1}`;
    },
    [orientation],
  );

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!canDrag) return;
    const square = squareFromPoint(event.clientX, event.clientY);
    if (!square) return;
    const piece = chess.get(square as never);
    if (selected && targets.has(square)) {
      attempt(selected, square);
      return;
    }
    if (piece && (movable === "both" || piece.color === movableSide)) {
      setSelected(square);
      setCursor(square);
      boardRef.current?.setPointerCapture(event.pointerId);
      setDrag({ from: square, x: event.clientX, y: event.clientY, active: false, pointerId: event.pointerId });
      playSound("click", soundEnabled);
      return;
    }
    setSelected(null);
  };

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!drag) return;
    const moved = Math.abs(event.clientX - drag.x) > 5 || Math.abs(event.clientY - drag.y) > 5;
    if (moved || drag.active) setDrag({ ...drag, active: true, x: event.clientX, y: event.clientY });
  };

  const onPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!drag) return;
    if (drag.active) {
      const square = squareFromPoint(event.clientX, event.clientY);
      if (square) attempt(drag.from, square);
      else setSelected(null);
    }
    setDrag(null);
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      setSelected(null);
      setPromotion(null);
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (selected) {
        attempt(selected, cursor);
      } else {
        const piece = chess.get(cursor as never);
        if (piece) setSelected(cursor);
      }
      return;
    }
    const deltas: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, 1],
      ArrowDown: [0, -1],
    };
    const delta = deltas[event.key];
    if (!delta) return;
    event.preventDefault();
    const file = FILES.indexOf(cursor[0]);
    const rank = Number(cursor[1]) - 1;
    const nextFile = Math.max(0, Math.min(7, file + delta[0]));
    const nextRank = Math.max(0, Math.min(7, rank + delta[1]));
    const next = `${FILES[nextFile]}${nextRank + 1}`;
    setCursor(next);
    if (selected && !targets.has(next)) {
      const piece = chess.get(next as never);
      if (piece) setSelected(next);
    }
  };

  const rows: number[] = orientation === "white" ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
  const cols: number[] = orientation === "white" ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];
  const isLight = (file: number, rank: number) => (file + rank) % 2 === 1;

  let dragPos: { x: number; y: number } | null = null;
  if (drag?.active && boardRef.current) {
    const rect = boardRef.current.getBoundingClientRect();
    dragPos = { x: eventSafe(drag.x, rect.left, rect.width), y: eventSafe(drag.y, rect.top, rect.height) };
  }

  return (
    <div className={`chess-board-shell board-theme-${theme} ${shake % 2 === 0 ? "" : "shake"} ${className}`} key={`shake-${shake}`}>
      <PieceDefs />
      <div
        ref={boardRef}
        className="chess-board outline-none"
        style={{ cursor: canDrag ? "pointer" : "default" }}
        tabIndex={0}
        role="grid"
        aria-label={ariaLabel}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => setDrag(null)}
        onKeyDown={onKeyDown}
      >
        {rows.map((rank) =>
          cols.map((file) => {
            const square = `${FILES[file]}${rank + 1}`;
            const piece = chess.get(square as never);
            const classes = [
              "square",
              isLight(file, rank) ? "square-light" : "square-dark",
              lastMove && (lastMove.from === square || lastMove.to === square) ? "square-last" : "",
              selected === square ? "square-selected" : "",
              kingSquare === square ? "square-check" : "",
              targets.has(square) ? "square-hint" : "",
              targets.get(square) ? "square-capture" : "",
              hintSquares.includes(square) ? "square-arrow-ok" : "",
              accent.find((a) => a.square === square)?.tone === "good" ? "square-arrow-ok" : "",
              accent.find((a) => a.square === square)?.tone === "bad" ? "square-arrow-bad" : "",
              cursor === square ? "square-cursor" : "",
              flash === square ? "square-last" : "",
            ]
              .filter(Boolean)
              .join(" ");
            const showRank = showCoordinates && file === (orientation === "white" ? 0 : 7);
            const showFile = showCoordinates && rank === (orientation === "white" ? 0 : 7);
            return (
              <div key={square} className={classes} data-square={square} role="gridcell" aria-label={`${square}${piece ? ` ${piece.color === "w" ? "white" : "black"} ${piece.type}` : ""}`}>
                {showRank ? <span className="coord coord-rank">{rank + 1}</span> : null}
                {showFile ? <span className="coord coord-file">{FILES[file]}</span> : null}
              </div>
            );
          }),
        )}
        <div className="piece-layer">
          {pieces.map((piece) => {
            const file = FILES.indexOf(piece.square[0]);
            const rank = Number(piece.square[1]) - 1;
            const col = orientation === "white" ? file : 7 - file;
            const row = orientation === "white" ? 7 - rank : rank;
            const hidden = drag?.active && drag.from === piece.square;
            return (
              <div
                key={piece.id}
                className={`piece-wrap ${animationsEnabled ? "" : "no-anim"} ${hidden ? "opacity-30" : ""}`}
                style={{ transform: `translate(${col * 100}%, ${row * 100}%)` }}
              >
                <PieceGlyph type={piece.type} color={piece.color} />
              </div>
            );
          })}
        </div>
        {drag?.active && dragPos ? (
          <div
            className="piece-wrap is-dragging"
            style={{ transform: `translate(-50%, -50%)`, left: dragPos.x, top: dragPos.y, marginLeft: "-6.25%", marginTop: "-6.25%" }}
          >
            {(() => {
              const piece = chess.get(drag.from as never);
              return piece ? <PieceGlyph type={piece.type} color={piece.color} /> : null;
            })()}
          </div>
        ) : null}
        {fx.map((effect) => {
          const file = FILES.indexOf(effect.square[0]);
          const rank = Number(effect.square[1]) - 1;
          const col = orientation === "white" ? file : 7 - file;
          const row = orientation === "white" ? 7 - rank : rank;
          return (
            <div key={effect.id} className="pointer-events-none absolute" style={{ left: `${col * 12.5}%`, top: `${row * 12.5}%`, width: "12.5%", height: "12.5%" }}>
              {Array.from({ length: 12 }).map((_, i) => {
                const angle = (Math.PI * 2 * i) / 12;
                const distance = 22 + Math.random() * 26;
                return (
                  <span
                    key={i}
                    className="fx-particle"
                    style={
                      {
                        left: "40%",
                        top: "40%",
                        background: i % 3 === 0 ? "#f6d97a" : i % 3 === 1 ? "#f4ecd8" : "#c98f3c",
                        "--dx": `${Math.cos(angle) * distance}px`,
                        "--dy": `${Math.sin(angle) * distance}px`,
                        "--rot": `${Math.random() * 360}deg`,
                        animationDelay: `${i * 6}ms`,
                      } as React.CSSProperties
                    }
                  />
                );
              })}
            </div>
          );
        })}
        {promotion ? (
          <div className="absolute inset-0 z-40 grid place-items-center bg-black/70 p-3 backdrop-blur-sm" role="dialog" aria-label="Choose promotion piece">
            <div className="panel p-3 text-center">
              <div className="mb-2 font-display text-[0.66rem] uppercase tracking-[0.18em] text-gold-300">
                Promote your pawn
              </div>
              <div className="flex gap-2">
                {(["q", "r", "b", "n"] as PieceType[]).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => {
                      emit({ from: promotion.from, to: promotion.to, promotion: type });
                      setPromotion(null);
                    }}
                    className="grid h-14 w-14 place-items-center rounded-lg border border-gold-500/30 bg-black/40 transition hover:border-gold-300 hover:bg-gold-500/15"
                    aria-label={type}
                  >
                    <PieceGlyph type={type} color={promotion.color} size={42} />
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : null}
      </div>
      <div className="board-file-labels" aria-hidden>
        {(orientation === "white" ? FILES : [...FILES].reverse()).map((f) => (
          <span key={f}>{f}</span>
        ))}
      </div>
    </div>
  );
}

function eventSafe(value: number, origin: number, size: number): number {
  const raw = ((value - origin) / size) * 100;
  return Math.max(0, Math.min(100, raw));
}
