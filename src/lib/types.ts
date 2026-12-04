export type GameSide = "white" | "black";

export type GamePlayerDto = {
  id: string | null;
  name: string;
  rating: number;
  ms: number;
  captured: string;
  eloDelta: number;
  accuracy: number | null;
};

export type GameDto = {
  id: string;
  mode: "online" | "friend" | "computer" | "local";
  rated: boolean;
  category: string;
  timeControlId: string;
  initialMs: number;
  incrementMs: number;
  entryFee: number;
  status: "waiting" | "active" | "finished";
  result: GameSide | "draw" | null;
  resultReason: string | null;
  fen: string;
  pgn: string;
  moves: string[];
  white: GamePlayerDto;
  black: GamePlayerDto;
  drawOfferBy: string | null;
  joinCode: string | null;
  botLevel: number | null;
  hostColor: GameSide;
  isPublic: boolean;
  createdAt: string;
  startedAt: string | null;
  endedAt: string | null;
  turnStartedAt: string | null;
  viewerSide: GameSide | null;
  serverTime: number;
};

export type LeaderboardRow = {
  rank: number;
  userId: string;
  username: string;
  avatar: string;
  avatarColor: string;
  rating: number;
  wins: number;
  losses: number;
  draws: number;
  gamesPlayed: number;
  winStreak: number;
  country: string;
};

export type TransactionDto = {
  id: string;
  amount: number;
  balanceAfter: number;
  type: string;
  description: string;
  createdAt: string;
};

export type RoomSummary = {
  id: string;
  code: string;
  host: string;
  hostColor: GameSide;
  timeControlId: string;
  entryFee: number;
  status: "waiting" | "active" | "finished";
  createdAt: string;
  rated: boolean;
};
