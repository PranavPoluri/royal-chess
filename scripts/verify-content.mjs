// Validates every published opening line, trap and puzzle against chess.js.
// Run with: node --experimental-strip-types scripts/verify-content.mjs
import { Chess } from "chess.js";
import { OPENINGS, PUZZLES, ACADEMY_LESSONS } from "../src/lib/chess-content.ts";

let failures = 0;
const fail = (msg) => {
  failures += 1;
  console.error("FAIL:", msg);
};

for (const line of OPENINGS) {
  const chess = new Chess();
  for (const san of line.moves) {
    try {
      chess.move(san);
    } catch {
      fail(`${line.name}: illegal move "${san}" after ${chess.history().join(" ")}`);
      break;
    }
  }
  if (line.moves.length > 0 && chess.history().length === line.moves.length) {
    console.log(`ok   ${line.name} (${chess.history().length} plies)`);
  }
}

for (const puzzle of PUZZLES) {
  let chess;
  try {
    chess = new Chess(puzzle.fen);
  } catch {
    fail(`${puzzle.title}: invalid FEN ${puzzle.fen}`);
    continue;
  }
  if (chess.isGameOver()) fail(`${puzzle.title}: position is already over`);
  let mated = false;
  for (const san of puzzle.solution) {
    try {
      chess.move(san);
      mated = chess.isCheckmate();
    } catch {
      fail(`${puzzle.title}: illegal solution move "${san}"`);
      break;
    }
  }
  if (!mated) fail(`${puzzle.title}: solution does not deliver mate`);
  else console.log(`ok   puzzle ${puzzle.id}`);
}

for (const lesson of ACADEMY_LESSONS) {
  if (!lesson.fen) continue;
  let chess;
  try {
    chess = new Chess(lesson.fen);
  } catch {
    fail(`${lesson.title}: invalid FEN`);
    continue;
  }
  if (lesson.solution) {
    for (const san of lesson.solution) {
      try {
        chess.move(san);
      } catch {
        fail(`${lesson.title}: illegal demo move "${san}"`);
        break;
      }
    }
  }
  console.log(`ok   lesson ${lesson.id}`);
}

if (failures) {
  console.error(`\n${failures} content failure(s)`);
  process.exit(1);
}
console.log("\nAll chess content verified.");
