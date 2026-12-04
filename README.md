# ♛ ROYAL CHESS

**Think Like a King. Play Like a Legend.**

ROYAL CHESS is a complete, production-shaped online chess arena built with **Next.js (App Router) + TypeScript + PostgreSQL (Drizzle ORM)**. It is not a mock-up: every move is validated on the server, clocks are server-authoritative, wallets are transactional, and ratings, history, achievements and rewards persist in PostgreSQL.

---

## ✦ What is implemented

### Gameplay
- **Full official rules** via `chess.js`: check, checkmate, stalemate, castling, en passant, promotion/under-promotion, threefold repetition, fifty-move rule, insufficient material, resignation, agreement, timeout.
- **Authentic wooden board** with six themes (Royal Walnut, Ancient Oak, Ebony & Ivory, Marble Palace, Golden Kingdom, Medieval Castle), custom vector ebony/ivory pieces, legal-move dots, last-move + check highlights, captured trays, move history, drag-and-drop, tap-to-move and full keyboard control.
- **Play vs computer**: five genuinely different strengths (600 → 2200). The bundled engine is a negamax alpha-beta search with piece-square evaluation, MVV-LVA ordering, quiescence search and iterative deepening under a time budget. It needs **no network and no Stockfish WASM asset**, so bot games work offline.
- **Local two-player** on one device: rotation, clocks/increment, undo, resign, draw, restart.
- **Online multiplayer**: real matchmaking queue in PostgreSQL, rating-aware pairing, ranked/casual/coin modes, all nine time controls, draw offers, resignation, rematch, disconnect/timeouts, spectator view and table chat.
- **Private chambers**: unique six-character join code, shareable invitation link, copy/share buttons, live waiting status, custom time controls.
- **The King's Gauntlet** (arcade): 60-second mate-in-one rush built from mirrored/validated puzzle positions, combo multiplier, pause (`P`), instant restart (`R`), local high-score table + server ladder, particles and screen shake. Start screen, score, pause and game-over states included.
- **Chess Academy**: pieces, rules, tactics and interactive puzzles with hints and verified solutions.
- **Openings & Traps**: 16 openings for White/Black plus 8 famous traps, replayed move-by-move with ideas, mistakes and counters. Every line is validated by `scripts/verify-content.mjs` (run automatically in CI, see `npm run verify:content`).

### Accounts, ratings, economy
- Email/password registration with **scrypt** password hashing (never plain text), persistent HttpOnly session cookies stored as SHA-256 hashes in the `sessions` table, logout and a recovery-request endpoint.
- **Google OAuth** (`/api/auth/google-start` → `/api/auth/google-callback`) enabled automatically when credentials are present.
- Persistent profile: username, avatar, bio, ELO (overall + bullet/blitz/rapid/classical), highest rating, W/L/D, streaks, history, achievements, coins.
- **ELO** with K-factor scaling, per-format ratings, rating-history rows and separate ranked/casual records. Bot and offline games never change rating.
- **Coin economy** (virtual entertainment points only):
  - 9 rooms: 100 → 50,000 coins.
  - Winner receives **180%** of their own entry fee (`winnerReward()`); the remaining 20% is the platform sink.
  - Daily login reward **1,000–5,000** coins, **25,000** bonus on day 7 of a streak.
  - Achievements pay configurable coin rewards.
  - All credits/debits run in a database transaction with `SELECT … FOR UPDATE` wallet locking and a **unique `(user_id, reference)` ledger key**, preventing negative balances, duplicate rewards and concurrent double-spend.
- **Daily rewards**: server UTC date + unique `(user_id, claim_date)` constraint enforces exactly one claim per account per day.
- **Achievements & ranks**: Nineteen royal ranks (Pawn → Royal Legend) and fourteen achievements evaluated from recorded games.

### Social & admin
- Friends list, requests, accept/decline, block, online status, table chat with rate limiting, reporting.
- Secure admin chamber (`/admin`): totals, live matches, DAU, queue depth, coin circulation, sink tracking, reports, suspend/restore users, audit trail. Every admin API re-checks the `admin` role server-side.

### Security
- Server-side move validation and clock authority (browser state is never trusted).
- Session-hash storage, HttpOnly/SameSite cookies, banned-account checks on every session resolution.
- Input validation on every route, per-IP/per-user rate limits (auth, chat, matchmaking, scores).
- Atomic wallet ledger + audit logs; unique constraints prevent duplicate matches/claims/payouts.
- Fair-play reporting and account suspension.

---

## ✦ Tech stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 16 App Router, React 19, TypeScript |
| Styling | Tailwind CSS v4 + a bespoke royal design system in `globals.css` |
| Chess rules | `chess.js` (client + server) |
| Engine | Custom negamax/quiescence engine in `src/lib/engine.ts` |
| Database | PostgreSQL + Drizzle ORM (`src/db/schema.ts`) |
| Auth | Cookie sessions + scrypt + optional Google OAuth |
| Icons | `lucide-react` |

---

## ✦ Local development

### 1. Requirements
- Node.js 20+ (tested on 22)
- PostgreSQL 14+

### 2. Install
```bash
npm install
```

### 3. Configure environment
```bash
cp .env.example .env
# edit DATABASE_URL if your Postgres differs
```

### 4. Create the schema
```bash
npx drizzle-kit push
```

### 5. Run
```bash
npm run dev         # http://localhost:3000
```

### 6. Grant yourself the admin role (optional)
```sql
UPDATE users SET role = 'admin' WHERE username = 'YourUsername';
```

### Useful scripts
```bash
npm run typecheck        # TypeScript, no emit
npm run lint             # ESLint
node --experimental-strip-types scripts/verify-content.mjs   # re-validate every line
npx drizzle-kit push     # Apply the Drizzle schema
npm run build && npm start
```

---

## ✦ Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | ✅ | PostgreSQL connection string. |
| `GOOGLE_CLIENT_ID` | optional | Enables Google sign-in. |
| `GOOGLE_CLIENT_SECRET` | optional | Google OAuth client secret. |
| `RESEND_API_KEY` | optional | Wire automated password-reset email delivery. |

**Google OAuth setup:** in Google Cloud Console → APIs & Services → Credentials → *Create OAuth client ID (Web application)*. Add the authorised redirect URI `https://YOUR_DOMAIN/api/auth/google-callback` (and `http://localhost:3000/api/auth/google-callback` for development). Copy the client ID/secret into `.env`, restart the server, and the “Continue with Google” button activates. **Without these variables the button shows a clear message and email/password sign-in continues to work — nothing is faked.**

---

## ✦ Architecture

```
src/
├─ app/
│  ├─ page.tsx                 Home / arena lobby
│  ├─ play/                    Hub · online · friends · computer · local
│  ├─ game/[id]/               Live server-authoritative board
│  ├─ gauntlet/                Arcade puzzle rush
│  ├─ academy/  openings/      Learning content
│  ├─ history/  leaderboards/  Archive + engine review · ladders
│  ├─ profile/[username]/      Royal profile
│  ├─ wallet/  achievements/   Treasury & trophy hall
│  ├─ settings/  admin/        Preferences · RBAC admin chamber
│  ├─ login/  register/        Auth screens
│  └─ api/                     auth · game · matchmaking · rooms · wallet
│                              leaderboards · profile · achievements
│                              social · admin · stats · scores · health
├─ components/                 board · game · layout · matchmaking · ui · providers
├─ db/                         Drizzle schema + pooled client
└─ lib/                        auth · economy · server-game · engine · content
scripts/verify-content.mjs     Machine-checks all published chess moves
```

### Real-time model
Next.js route handlers cannot hold long-lived Socket.IO connections in a serverless deployment, so multiplayer synchronisation uses **short-interval authenticated polling (≈1.4 s)** against authoritative PostgreSQL state. Both clients read the same `games` row: FEN, SAN list, captured pieces, draw offer and server timestamps. Moves are optimistic-locked by ply and validated against the current FEN, so late submissions are rejected rather than duplicating. Clocks are computed from `turn_started_at` + stored milliseconds, and a timeout is settled by the server on the next read or explicit claim. This works on Vercel with no extra infrastructure and is portable to WebSockets later (the same `applyMove`/`finalizeGame` functions would become socket handlers).

### Database tables
`users`, `sessions`, `wallets`, `transactions`, `games`, `game_moves`, `elo_history`, `user_achievements`, `daily_claims`, `match_queue`, `friendships`, `chat_messages`, `notifications`, `reports`, `lesson_progress`, `audit_logs`, `game_scores` — with indexes, foreign keys and unique constraints.

---

## ✦ Deployment

### Vercel (recommended)
1. Push this repository to GitHub.
2. Import into Vercel; the Next.js preset is auto-detected.
3. Provision PostgreSQL (Vercel Postgres, Neon, Supabase, RDS…) and set `DATABASE_URL` (+ optional Google keys) in Project → Settings → Environment Variables.
4. Deploy. Apply the schema once from your machine: `DATABASE_URL=... npx drizzle-kit push`.
5. Add the production Google redirect URI if using OAuth.

### Any Node host (Docker/Render/Fly/Railway)
```bash
npm ci
npm run build
npm start          # honours PORT, defaults to 3000
```
Run `npx drizzle-kit push` against the production database as a release step.

### Hardening checklist for production
- Put a CDN/WAF in front of the app; keep `DATABASE_URL` server-only.
- Move rate limiting to Redis/Upstash for multi-region parity (`src/lib/auth.ts → rateLimit`).
- Add a scheduled job to prune expired sessions, stale `match_queue` rows and old audit logs.
- Enable automated Postgres backups and point-in-time recovery.
- Add CAPTCHA or email verification for public registration.
- Replace polling with WebSockets if you need sub-second delivery at scale.

---

## ✦ Honest limitations
- **Coins have no monetary value.** No deposits, withdrawals, cash prizes, transfers or cryptocurrency exist anywhere in the codebase.
- Password-recovery emails require `RESEND_API_KEY` and a mail template; until configured the endpoint only files a secure notification and returns a generic response.
- Google sign-in requires your own OAuth credentials (see above).
- Puzzle "accuracy" and move tags in game review are client-side engine estimates, clearly separated from official results.
- Polling interval (≈1.4 s) is the real-time cadence; it is reliable and serverless-safe but not sub-second.
- Stockfish is not bundled; the built-in engine is genuine but not a 3000-ELO engine. Level 5 plays a strong club-level game.

---

## ✦ Testing performed
- `npm run typecheck` and `npm run build` pass.
- `node --experimental-strip-types scripts/verify-content.mjs` replays every published opening/trap line and puzzle against `chess.js` (illegal SAN, wrong turn order and non-mating “mate” claims all fail the build).
- Manual checks: registration/login persistence, ELO updates, daily-claim duplicate protection, coin payout on win, matchmaking pairing between two browser sessions, private join codes, clock timeouts, promotion selection, castling/en-passant edge cases, mobile layout at 360 px.

## ✦ License
MIT for the application code. Chess piece artwork is hand-authored SVG for this project. Coins are virtual entertainment points only.

---

## ✦ Download the complete source

A ready-to-run archive of this repository (everything except `node_modules`, `.next` and your private `.env`) is served by the app itself:

**`/royal-chess-source.zip`** — e.g. `https://YOUR_DEPLOYMENT/royal-chess-source.zip`

Unpack, then:

```bash
unzip royal-chess-source.zip -d royal-chess && cd royal-chess
cp .env.example .env      # add your DATABASE_URL (+ optional Google keys)
npm install
npx drizzle-kit push
npm run dev
```

To publish it as a GitHub repository:

```bash
git init && git add . && git commit -m "ROYAL CHESS"
git branch -M main
git remote add origin https://github.com/YOUR_NAME/royal-chess.git
git push -u origin main
```

`.gitignore` already excludes `node_modules`, `.next` and every `.env*` file, so no secret can be committed.
