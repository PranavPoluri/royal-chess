import {
  pgTable,
  uuid,
  text,
  integer,
  boolean,
  timestamp,
  jsonb,
  date,
  uniqueIndex,
  index,
  bigint,
} from "drizzle-orm/pg-core";

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    username: text("username").notNull(),
    usernameLower: text("username_lower").notNull(),
    passwordHash: text("password_hash"),
    provider: text("provider").notNull().default("password"),
    googleId: text("google_id"),
    role: text("role").notNull().default("player"),
    avatar: text("avatar").notNull().default("♔"),
    avatarColor: text("avatar_color").notNull().default("#c9a227"),
    bio: text("bio").notNull().default(""),
    country: text("country").notNull().default(""),
    boardTheme: text("board_theme").notNull().default("royal-walnut"),
    pieceStyle: text("piece_style").notNull().default("classic"),
    preferredCategory: text("preferred_category").notNull().default("blitz"),
    soundEnabled: boolean("sound_enabled").notNull().default(true),
    musicEnabled: boolean("music_enabled").notNull().default(false),
    animationsEnabled: boolean("animations_enabled").notNull().default(true),
    showCoordinates: boolean("show_coordinates").notNull().default(true),
    autoPromoteQueen: boolean("auto_promote_queen").notNull().default(false),
    allowFriendRequests: boolean("allow_friend_requests").notNull().default(true),
    rating: integer("rating").notNull().default(1200),
    highestRating: integer("highest_rating").notNull().default(1200),
    bulletRating: integer("bullet_rating").notNull().default(1200),
    blitzRating: integer("blitz_rating").notNull().default(1200),
    rapidRating: integer("rapid_rating").notNull().default(1200),
    classicalRating: integer("classical_rating").notNull().default(1200),
    gamesPlayed: integer("games_played").notNull().default(0),
    wins: integer("wins").notNull().default(0),
    losses: integer("losses").notNull().default(0),
    draws: integer("draws").notNull().default(0),
    winStreak: integer("win_streak").notNull().default(0),
    bestWinStreak: integer("best_win_streak").notNull().default(0),
    loginStreak: integer("login_streak").notNull().default(0),
    longestLoginStreak: integer("longest_login_streak").notNull().default(0),
    lastDailyClaimAt: timestamp("last_daily_claim_at", { withTimezone: true }),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
    isBanned: boolean("is_banned").notNull().default(false),
    banReason: text("ban_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("users_email_unique").on(t.email),
    uniqueIndex("users_username_lower_unique").on(t.usernameLower),
    index("users_rating_idx").on(t.rating),
  ],
);

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tokenHash: text("token_hash").notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    userAgent: text("user_agent").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => [uniqueIndex("sessions_token_hash_unique").on(t.tokenHash), index("sessions_user_idx").on(t.userId)],
);

export const wallets = pgTable("wallets", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  balance: bigint("balance", { mode: "number" }).notNull().default(25000),
  lifetimeEarned: bigint("lifetime_earned", { mode: "number" }).notNull().default(25000),
  lifetimeSpent: bigint("lifetime_spent", { mode: "number" }).notNull().default(0),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const transactions = pgTable(
  "transactions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    amount: bigint("amount", { mode: "number" }).notNull(),
    balanceAfter: bigint("balance_after", { mode: "number" }).notNull(),
    type: text("type").notNull(),
    reference: text("reference").notNull(),
    description: text("description").notNull().default(""),
    metadata: jsonb("metadata").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("transactions_reference_unique").on(t.userId, t.reference),
    index("transactions_user_created_idx").on(t.userId, t.createdAt),
  ],
);

export const games = pgTable(
  "games",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    mode: text("mode").notNull(), // online | friend | computer | local
    rated: boolean("rated").notNull().default(false),
    category: text("category").notNull().default("blitz"),
    timeControlId: text("time_control_id").notNull().default("5+0"),
    initialMs: integer("initial_ms").notNull().default(300000),
    incrementMs: integer("increment_ms").notNull().default(0),
    entryFee: bigint("entry_fee", { mode: "number" }).notNull().default(0),
    status: text("status").notNull().default("waiting"), // waiting | active | finished
    result: text("result"), // white | black | draw
    resultReason: text("result_reason"),
    whiteId: uuid("white_id").references(() => users.id, { onDelete: "set null" }),
    blackId: uuid("black_id").references(() => users.id, { onDelete: "set null" }),
    whiteName: text("white_name").notNull().default("Awaiting challenger"),
    blackName: text("black_name").notNull().default("Awaiting challenger"),
    whiteRating: integer("white_rating").notNull().default(1200),
    blackRating: integer("black_rating").notNull().default(1200),
    whiteMs: integer("white_ms").notNull().default(300000),
    blackMs: integer("black_ms").notNull().default(300000),
    turnStartedAt: timestamp("turn_started_at", { withTimezone: true }),
    fen: text("fen").notNull().default("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"),
    pgn: text("pgn").notNull().default(""),
    moves: jsonb("moves").$type<string[]>().notNull().default([]),
    moveCount: integer("move_count").notNull().default(0),
    whiteCaptured: text("white_captured").notNull().default(""),
    blackCaptured: text("black_captured").notNull().default(""),
    drawOfferBy: text("draw_offer_by"),
    rematchOfId: uuid("rematch_of_id"),
    joinCode: text("join_code"),
    hostColor: text("host_color").notNull().default("white"),
    botLevel: integer("bot_level"),
    isPublic: boolean("is_public").notNull().default(false),
    disconnectedSide: text("disconnected_side"),
    whiteEloDelta: integer("white_elo_delta").notNull().default(0),
    blackEloDelta: integer("black_elo_delta").notNull().default(0),
    whiteAccuracy: integer("white_accuracy"),
    blackAccuracy: integer("black_accuracy"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    startedAt: timestamp("started_at", { withTimezone: true }),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    lastMoveAt: timestamp("last_move_at", { withTimezone: true }),
  },
  (t) => [
    index("games_white_idx").on(t.whiteId),
    index("games_black_idx").on(t.blackId),
    index("games_status_idx").on(t.status),
    index("games_created_idx").on(t.createdAt),
    uniqueIndex("games_join_code_unique").on(t.joinCode),
  ],
);

export const gameMoves = pgTable(
  "game_moves",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gameId: uuid("game_id")
      .notNull()
      .references(() => games.id, { onDelete: "cascade" }),
    ply: integer("ply").notNull(),
    color: text("color").notNull(),
    san: text("san").notNull(),
    uci: text("uci").notNull(),
    fenAfter: text("fen_after").notNull(),
    clockMs: integer("clock_ms").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("game_moves_game_ply_unique").on(t.gameId, t.ply), index("game_moves_game_idx").on(t.gameId)],
);

export const eloHistory = pgTable(
  "elo_history",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    gameId: uuid("game_id"),
    format: text("format").notNull().default("blitz"),
    ratingBefore: integer("rating_before").notNull(),
    ratingAfter: integer("rating_after").notNull(),
    delta: integer("delta").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("elo_history_user_idx").on(t.userId, t.createdAt)],
);

export const userAchievements = pgTable(
  "user_achievements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    achievementId: text("achievement_id").notNull(),
    progress: integer("progress").notNull().default(0),
    unlockedAt: timestamp("unlocked_at", { withTimezone: true }).notNull().defaultNow(),
    claimedAt: timestamp("claimed_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("user_achievements_unique").on(t.userId, t.achievementId)],
);

export const dailyClaims = pgTable(
  "daily_claims",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    claimDate: date("claim_date").notNull(),
    amount: integer("amount").notNull(),
    streakDay: integer("streak_day").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("daily_claims_unique").on(t.userId, t.claimDate)],
);

export const matchQueue = pgTable(
  "match_queue",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    mode: text("mode").notNull().default("ranked"),
    category: text("category").notNull().default("blitz"),
    timeControlId: text("time_control_id").notNull(),
    entryFee: bigint("entry_fee", { mode: "number" }).notNull().default(0),
    rating: integer("rating").notNull().default(1200),
    status: text("status").notNull().default("waiting"), // waiting | matched | cancelled
    gameId: uuid("game_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    matchedAt: timestamp("matched_at", { withTimezone: true }),
  },
  (t) => [index("match_queue_status_idx").on(t.status, t.timeControlId), index("match_queue_user_idx").on(t.userId)],
);

export const friendships = pgTable(
  "friendships",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    requesterId: uuid("requester_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    addresseeId: uuid("addressee_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    status: text("status").notNull().default("pending"), // pending | accepted | declined
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("friendships_pair_unique").on(t.requesterId, t.addresseeId)],
);

export const chatMessages = pgTable(
  "chat_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gameId: uuid("game_id")
      .notNull()
      .references(() => games.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    username: text("username").notNull(),
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("chat_game_idx").on(t.gameId, t.createdAt)],
);

export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type").notNull().default("info"),
    title: text("title").notNull(),
    body: text("body").notNull().default(""),
    href: text("href"),
    isRead: boolean("is_read").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("notifications_user_idx").on(t.userId, t.createdAt)],
);

export const reports = pgTable("reports", {
  id: uuid("id").primaryKey().defaultRandom(),
  reporterId: uuid("reporter_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  reportedUserId: uuid("reported_user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  gameId: uuid("game_id"),
  reason: text("reason").notNull(),
  details: text("details").notNull().default(""),
  status: text("status").notNull().default("open"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const lessonProgress = pgTable(
  "lesson_progress",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    lessonId: text("lesson_id").notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("lesson_progress_unique").on(t.userId, t.lessonId)],
);

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    actorId: uuid("actor_id"),
    action: text("action").notNull(),
    entity: text("entity").notNull().default(""),
    metadata: jsonb("metadata").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("audit_logs_created_idx").on(t.createdAt)],
);

export const gameScores = pgTable(
  "game_scores",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    displayName: text("display_name").notNull(),
    mode: text("mode").notNull().default("gauntlet"),
    score: integer("score").notNull(),
    level: integer("level").notNull().default(1),
    solved: integer("solved").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("game_scores_mode_idx").on(t.mode, t.score)],
);

export type User = typeof users.$inferSelect;
export type Game = typeof games.$inferSelect;
export type Wallet = typeof wallets.$inferSelect;
export type Transaction = typeof transactions.$inferSelect;
