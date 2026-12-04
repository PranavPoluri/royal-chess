export type Category = "bullet" | "blitz" | "rapid" | "classical";

export type TimeControl = {
  id: string;
  label: string;
  initialMs: number;
  incrementMs: number;
  category: Category;
};

export const TIME_CONTROLS: TimeControl[] = [
  { id: "1+0", label: "1+0", initialMs: 60_000, incrementMs: 0, category: "bullet" },
  { id: "2+1", label: "2+1", initialMs: 120_000, incrementMs: 1_000, category: "bullet" },
  { id: "3+0", label: "3+0", initialMs: 180_000, incrementMs: 0, category: "blitz" },
  { id: "3+2", label: "3+2", initialMs: 180_000, incrementMs: 2_000, category: "blitz" },
  { id: "5+0", label: "5+0", initialMs: 300_000, incrementMs: 0, category: "blitz" },
  { id: "5+3", label: "5+3", initialMs: 300_000, incrementMs: 3_000, category: "blitz" },
  { id: "10+0", label: "10+0", initialMs: 600_000, incrementMs: 0, category: "rapid" },
  { id: "15+10", label: "15+10", initialMs: 900_000, incrementMs: 10_000, category: "rapid" },
  { id: "30+0", label: "30+0", initialMs: 1_800_000, incrementMs: 0, category: "classical" },
];

export function findTimeControl(id: string): TimeControl {
  return TIME_CONTROLS.find((tc) => tc.id === id) ?? TIME_CONTROLS[4];
}

export const CATEGORY_LABELS: Record<Category, string> = {
  bullet: "Bullet",
  blitz: "Blitz",
  rapid: "Rapid",
  classical: "Classical",
};

export type CoinRoom = { index: number; entryFee: number; name: string; reward: number; tier: string };

export const COIN_ROOMS: CoinRoom[] = [
  { index: 1, entryFee: 100, name: "Squire's Table", tier: "Bronze" },
  { index: 2, entryFee: 250, name: "Knight's Hall", tier: "Bronze" },
  { index: 3, entryFee: 500, name: "Bishop's Chamber", tier: "Silver" },
  { index: 4, entryFee: 1_000, name: "Rook's Bastion", tier: "Silver" },
  { index: 5, entryFee: 2_500, name: "Queen's Parlour", tier: "Gold" },
  { index: 6, entryFee: 5_000, name: "King's Court", tier: "Gold" },
  { index: 7, entryFee: 10_000, name: "Crown Chamber", tier: "Royal" },
  { index: 8, entryFee: 25_000, name: "Throne Room", tier: "Royal" },
  { index: 9, entryFee: 50_000, name: "Dragon's Vault", tier: "Legend" },
].map((room) => ({ ...room, reward: Math.floor(room.entryFee * 1.8) }));

/** Winner receives 180% of their own entry fee. Platform keeps the remaining 20%. */
export function winnerReward(entryFee: number): number {
  return Math.floor(entryFee * 1.8);
}

export const DAILY_MIN = 1_000;
export const DAILY_MAX = 5_000;
export const STREAK_BONUS = 25_000;
export const STREAK_LENGTH = 7;

/* ---------------------------------- ELO ---------------------------------- */

export function expectedScore(ratingA: number, ratingB: number): number {
  return 1 / (1 + Math.pow(10, (ratingB - ratingA) / 400));
}

export function kFactor(rating: number, gamesPlayed: number): number {
  if (gamesPlayed < 15) return 40;
  if (rating < 2100) return 32;
  if (rating < 2400) return 24;
  return 16;
}

export type EloResult = { delta: number; ratingAfter: number };

export function calculateElo(args: {
  rating: number;
  opponentRating: number;
  score: 0 | 0.5 | 1;
  gamesPlayed: number;
}): EloResult {
  const expected = expectedScore(args.rating, args.opponentRating);
  const k = kFactor(args.rating, args.gamesPlayed);
  const raw = k * (args.score - expected);
  // round away from zero so a win never yields 0 points
  const delta = args.score === 1 ? Math.max(1, Math.round(raw)) : Math.round(raw);
  const ratingAfter = Math.max(100, Math.min(3200, args.rating + delta));
  return { delta: ratingAfter - args.rating, ratingAfter };
}

export function ratingColumnFor(category: Category): "bulletRating" | "blitzRating" | "rapidRating" | "classicalRating" {
  switch (category) {
    case "bullet":
      return "bulletRating";
    case "rapid":
      return "rapidRating";
    case "classical":
      return "classicalRating";
    default:
      return "blitzRating";
  }
}

/* --------------------------------- Ranks --------------------------------- */

export type Rank = { name: string; min: number; glyph: string; color: string; blurb: string };

export const RANKS: Rank[] = [
  { name: "Pawn", min: 0, glyph: "♟", color: "#b8a888", blurb: "Every legend begins on the first square." },
  { name: "Knight", min: 1000, glyph: "♞", color: "#d8c79d", blurb: "Learning the leaps and forks." },
  { name: "Bishop", min: 1200, glyph: "♝", color: "#e3c46a", blurb: "Sight along the long diagonals." },
  { name: "Rook", min: 1400, glyph: "♜", color: "#e8d6a4", blurb: "Command of files and open lines." },
  { name: "Queen", min: 1600, glyph: "♛", color: "#f2dfa2", blurb: "Forceful, versatile, relentless." },
  { name: "King", min: 1800, glyph: "♚", color: "#f7ecc7", blurb: "Sovereign of the sixty-four." },
  { name: "Chess Master", min: 2000, glyph: "♔", color: "#f5c451", blurb: "Tournament-honed calculation." },
  { name: "Grandmaster", min: 2200, glyph: "☩", color: "#ffd76e", blurb: "Feared across the global arena." },
  { name: "Royal Legend", min: 2450, glyph: "♕", color: "#ffe9a8", blurb: "Your name is written in gold." },
];

export function rankForRating(rating: number): Rank {
  let current = RANKS[0];
  for (const rank of RANKS) if (rating >= rank.min) current = rank;
  return current;
}

export function nextRank(rating: number): Rank | null {
  return RANKS.find((rank) => rank.min > rating) ?? null;
}

/* ------------------------------- Bot levels ------------------------------- */

export type BotLevel = {
  level: number;
  name: string;
  description: string;
  rating: number;
  depth: number;
  timeMs: number;
  randomness: number;
  glyph: string;
};

export const BOT_LEVELS: BotLevel[] = [
  { level: 1, name: "Beginner", rating: 600, depth: 1, timeMs: 120, randomness: 0.9, description: "Learns the moves. Punish loose pieces and grab free material.", glyph: "♙" },
  { level: 2, name: "Easy", rating: 950, depth: 2, timeMs: 260, randomness: 0.5, description: "Sees one capture ahead. Simple tactics win the day.", glyph: "♘" },
  { level: 3, name: "Intermediate", rating: 1350, depth: 3, timeMs: 450, randomness: 0.2, description: "Tactical awareness and basic plans. Watch your back rank.", glyph: "♗" },
  { level: 4, name: "Hard", rating: 1750, depth: 4, timeMs: 700, randomness: 0.05, description: "Strong strategic play, punishing blunders instantly.", glyph: "♖" },
  { level: 5, name: "Impossible", rating: 2200, depth: 6, timeMs: 1400, randomness: 0, description: "Full-strength search. A draw is a triumph.", glyph: "♕" },
];

export const PIECE_GLYPHS: Record<string, { white: string; black: string; name: string }> = {
  k: { white: "♔", black: "♚", name: "King" },
  q: { white: "♕", black: "♛", name: "Queen" },
  r: { white: "♖", black: "♜", name: "Rook" },
  b: { white: "♗", black: "♝", name: "Bishop" },
  n: { white: "♘", black: "♞", name: "Knight" },
  p: { white: "♙", black: "♟", name: "Pawn" },
};

export const BOARD_THEMES = [
  { id: "royal-walnut", name: "Royal Walnut", light: "#e9cfa1", dark: "#6b4126" },
  { id: "ancient-oak", name: "Ancient Oak", light: "#e0c79a", dark: "#8b5a2b" },
  { id: "ebony-ivory", name: "Ebony & Ivory", light: "#f2ead6", dark: "#25211d" },
  { id: "marble-palace", name: "Marble Palace", light: "#eeeae2", dark: "#9aa3a8" },
  { id: "golden-kingdom", name: "Golden Kingdom", light: "#f6e2a8", dark: "#a8801f" },
  { id: "medieval-castle", name: "Medieval Castle", light: "#cfc3ac", dark: "#5d6470" },
] as const;

export const AVATARS = ["♔", "♕", "♖", "♗", "♘", "♙", "♜", "♞", "♝", "♛", "♚", "⚔", "🛡", "👑", "🐉", "🦅"];

export type AchievementDef = {
  id: string;
  name: string;
  description: string;
  icon: string;
  reward: number;
  /** stat key and threshold used by the server evaluator */
  stat: "wins" | "gamesPlayed" | "bestWinStreak" | "longestLoginStreak" | "highestRating" | "checkmates" | "lessons" | "rankedWins";
  threshold: number;
  secret?: boolean;
};

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: "first-victory", name: "First Victory", description: "Win your first game in the arena.", icon: "♔", reward: 500, stat: "wins", threshold: 1 },
  { id: "ten-wins", name: "Ten Crowns", description: "Win 10 games.", icon: "♛", reward: 1_000, stat: "wins", threshold: 10 },
  { id: "fifty-wins", name: "Golden Commander", description: "Win 50 games.", icon: "♜", reward: 3_000, stat: "wins", threshold: 50 },
  { id: "hundred-wins", name: "Centurion", description: "Win 100 games.", icon: "🛡", reward: 8_000, stat: "wins", threshold: 100 },
  { id: "checkmate-master", name: "Checkmate Master", description: "Deliver 25 checkmates.", icon: "⚔", reward: 2_500, stat: "checkmates", threshold: 25 },
  { id: "seven-day-streak", name: "Seven-Day Streak", description: "Claim your daily reward 7 days in a row.", icon: "🔥", reward: 2_000, stat: "longestLoginStreak", threshold: 7 },
  { id: "winning-streak", name: "Unbroken", description: "Win 5 games in a row.", icon: "👑", reward: 2_500, stat: "bestWinStreak", threshold: 5 },
  { id: "opening-expert", name: "Opening Expert", description: "Finish 6 academy lessons.", icon: "📖", reward: 1_500, stat: "lessons", threshold: 6 },
  { id: "arena-initiate", name: "Arena Initiate", description: "Play 10 games in the arena.", icon: "♟", reward: 750, stat: "gamesPlayed", threshold: 10 },
  { id: "veteran", name: "Veteran of the Board", description: "Play 50 games.", icon: "♞", reward: 2_000, stat: "gamesPlayed", threshold: 50 },
  { id: "rising-star", name: "Rising Star", description: "Reach a rating of 1400.", icon: "⭐", reward: 2_000, stat: "highestRating", threshold: 1400 },
  { id: "master-rank", name: "Master of the Realm", description: "Reach a rating of 2000.", icon: "🏆", reward: 10_000, stat: "highestRating", threshold: 2000 },
  { id: "ranked-win", name: "First Ranked Win", description: "Win a rated online match.", icon: "♝", reward: 1_000, stat: "rankedWins", threshold: 1 },
  { id: "ranked-ten", name: "Ranked Contender", description: "Win 10 rated online matches.", icon: "🎖", reward: 5_000, stat: "rankedWins", threshold: 10 },
];

export function achievementById(id: string): AchievementDef | undefined {
  return ACHIEVEMENTS.find((a) => a.id === id);
}
