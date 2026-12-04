import Link from "next/link";
import { and, count, desc, eq, gte, sql } from "drizzle-orm";
import { ArrowRight, BookOpen, Bot, Coins, Crown, Gamepad2, Globe2, ShieldCheck, Sparkles, Swords, Trophy, Users } from "lucide-react";
import { db } from "@/db";
import { games, users, wallets } from "@/db/schema";
import ChessBoard from "@/components/board/ChessBoard";
import { Chip, Coin, Panel, SectionTitle } from "@/components/ui";
import { COIN_ROOMS, TIME_CONTROLS } from "@/lib/game-config";
import { OPENINGS } from "@/lib/chess-content";

export const dynamic = "force-dynamic";

async function getStats() {
  try {
    const since24 = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const [players] = await db.select({ value: count() }).from(users);
    const [matches] = await db.select({ value: count() }).from(games).where(eq(games.status, "finished"));
    const [live] = await db.select({ value: count() }).from(games).where(eq(games.status, "active"));
    const [coins] = await db.select({ value: sql<number>`coalesce(sum(${wallets.balance}),0)` }).from(wallets);
    const [today] = await db.select({ value: count() }).from(games).where(gte(games.createdAt, since24));
    const top = await db
      .select({ username: users.username, rating: users.rating, avatar: users.avatar, wins: users.wins })
      .from(users)
      .where(eq(users.isBanned, false))
      .orderBy(desc(users.rating))
      .limit(5);
    const recent = await db
      .select({ white: games.whiteName, black: games.blackName, result: games.result, category: games.category, fee: games.entryFee })
      .from(games)
      .where(and(eq(games.status, "finished"), eq(games.rated, true)))
      .orderBy(desc(games.endedAt))
      .limit(4);
    return {
      players: Number(players?.value ?? 0),
      matches: Number(matches?.value ?? 0),
      live: Number(live?.value ?? 0),
      coins: Number(coins?.value ?? 0),
      today: Number(today?.value ?? 0),
      top,
      recent,
    };
  } catch {
    return { players: 0, matches: 0, live: 0, coins: 0, today: 0, top: [], recent: [] };
  }
}

export default async function HomePage() {
  const stats = await getStats();

  return (
    <div className="space-y-6 sm:space-y-8">
      <section className="relative overflow-hidden rounded-2xl border border-gold-500/25 bg-[radial-gradient(ellipse_at_top_left,rgba(201,162,39,.18),transparent_55%),radial-gradient(ellipse_at_80%_20%,rgba(122,42,46,.22),transparent_60%),linear-gradient(165deg,#241610,#100a06)] p-4 sm:p-6 lg:p-8">
        <div className="hero-glow" />
        <div className="grid items-center gap-5 lg:grid-cols-[1.08fr_0.92fr]">
          <div className="relative z-10">
            <div className="mb-2 flex flex-wrap items-center gap-1.5">
              <Chip tone="live"><span className="dot-live" /> Global arena live</Chip>
              <Chip>♛ {stats.players.toLocaleString()} royal players</Chip>
            </div>
            <h1 className="font-display text-[1.9rem] leading-[1.08] text-cream-100 sm:text-[2.5rem] lg:text-[3.1rem]">
              Think Like a King.
              <br />
              <span className="gold-text">Play Like a Legend.</span>
            </h1>
            <p className="mt-2.5 max-w-xl text-[0.88rem] leading-relaxed text-cream-300/85 sm:text-base">
              Enter the world&apos;s most regal chess arena. Server-validated ranked multiplayer, private chambers with invitation
              codes, five genuine engine strengths, nine coin rooms and an academy built on verified theory.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link href="/gauntlet" className="btn btn-lg">
                <Gamepad2 size={16} /> Play the Gauntlet <ArrowRight size={15} />
              </Link>
              <Link href="/play/online" className="btn btn-ghost btn-lg">
                <Globe2 size={15} /> Quick match
              </Link>
              <Link href="/play/computer" className="btn btn-ghost btn-lg">
                <Bot size={15} /> Play the engine
              </Link>
            </div>
            <p className="mt-2.5 text-[0.7rem] uppercase tracking-[0.16em] text-cream-300/45">
              10-second start · no download · keyboard &amp; touch ready
            </p>

            <div className="mt-4 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {[
                { label: "Registered players", value: stats.players.toLocaleString(), glyph: <Users size={13} /> },
                { label: "Games finished", value: stats.matches.toLocaleString(), glyph: <Swords size={13} /> },
                { label: "Boards live", value: stats.live.toLocaleString(), glyph: <Globe2 size={13} /> },
                { label: "Coins in play", value: stats.coins.toLocaleString(), glyph: <Coins size={13} /> },
              ].map((item) => (
                <div key={item.label} className="rounded-lg border border-gold-500/20 bg-black/30 px-2.5 py-1.5">
                  <div className="flex items-center gap-1 text-[0.58rem] uppercase tracking-[0.12em] text-cream-300/55">{item.glyph} {item.label}</div>
                  <div className="font-display text-base text-gold-200 tabular-nums">{item.value}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="relative z-10 mx-auto w-full max-w-[26rem]">
            <div className="absolute -inset-3 rounded-2xl bg-[radial-gradient(circle,rgba(201,162,39,.2),transparent_70%)] blur-xl" />
            <ChessBoard
              fen="r1bq1r1k/ppp2ppp/2n5/3np3/2B5/2NP1Q2/PPPB1PPP/R3R1K1 w - - 0 1"
              theme="royal-walnut"
              movable="none"
              showCoordinates
              ariaLabel="Royal walnut demonstration board"
            />
            <div className="mt-2 flex items-center justify-between rounded-lg border border-gold-500/20 bg-black/40 px-3 py-1.5 text-[0.7rem]">
              <span className="text-cream-300/65">White to move · Italian middlegame</span>
              <span className="text-gold-300">Royal Walnut</span>
            </div>
          </div>
        </div>
      </section>

      <section>
        <SectionTitle right={<Link href="/play" className="text-[0.72rem] text-gold-300 underline">All game modes →</Link>}>Choose your battlefield</SectionTitle>
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { href: "/play/online", title: "Global Multiplayer", text: "Ranked & casual matchmaking with ELO pairing.", icon: Globe2, badge: "Live" },
            { href: "/play/friends", title: "Private Chambers", text: "Share a code or link, play on your terms.", icon: Users, badge: "Friend" },
            { href: "/play/computer", title: "Royal Engine", text: "Five real strengths from 600 to 2200.", icon: Bot, badge: "Offline" },
            { href: "/gauntlet", title: "Puzzle Gauntlet", text: "60-second mate rush with juicy combos.", icon: Gamepad2, badge: "Arcade" },
          ].map((mode) => (
            <Link key={mode.href} href={mode.href} className="panel-soft group relative overflow-hidden p-3.5 transition hover:-translate-y-0.5 hover:border-gold-400/50">
              <div className="pointer-events-none absolute -right-3 -top-3 text-5xl opacity-[0.08] transition group-hover:opacity-[0.16]">
                <mode.icon size={48} />
              </div>
              <div className="mb-2 inline-grid h-8 w-8 place-items-center rounded-lg border border-gold-500/30 bg-black/40 text-gold-300"><mode.icon size={16} /></div>
              <div className="flex items-center gap-1.5">
                <h3 className="font-display text-[0.86rem] text-cream-100">{mode.title}</h3>
                <span className="chip !px-1.5 !py-0 !text-[0.52rem]">{mode.badge}</span>
              </div>
              <p className="mt-1 text-[0.76rem] leading-snug text-cream-300/65">{mode.text}</p>
            </Link>
          ))}
        </div>
      </section>

      <section className="grid gap-3 lg:grid-cols-[1.15fr_0.85fr]">
        <Panel>
          <SectionTitle right={<Link href="/leaderboards" className="text-[0.7rem] text-gold-300 underline">Full ladder →</Link>}>The Royal Ladder</SectionTitle>
          {stats.top.length === 0 ? (
            <div className="panel-inset px-3 py-6 text-center">
              <Crown size={22} className="mx-auto mb-1.5 text-gold-300/70" />
              <p className="text-sm text-cream-200/80">The throne is unclaimed.</p>
              <p className="mt-1 text-xs text-cream-300/55">Register and play a ranked match to be the first name carved into the ladder.</p>
              <Link href="/register" className="btn btn-sm mt-2.5">Claim the first crown</Link>
            </div>
          ) : (
            <ol className="space-y-1">
              {stats.top.map((player, index) => (
                <li key={player.username} className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 odd:bg-white/[0.025]">
                  <span className={`w-5 text-center font-display text-sm ${index === 0 ? "text-gold-300" : "text-cream-300/45"}`}>{index + 1}</span>
                  <span className="grid h-7 w-7 place-items-center rounded-full border border-gold-500/25 bg-black/40 text-sm">{player.avatar}</span>
                  <Link href={`/profile/${player.username}`} className="min-w-0 flex-1 truncate text-sm hover:text-gold-200">{player.username}</Link>
                  <span className="text-[0.66rem] text-cream-300/45">{player.wins}W</span>
                  <span className="font-mono text-sm font-bold text-gold-200 tabular-nums">{player.rating}</span>
                </li>
              ))}
            </ol>
          )}
          <div className="mt-3 grid grid-cols-3 gap-1.5">
            {[
              { label: "Daily reward", value: "1k–5k", icon: "🎁" },
              { label: "7-day bonus", value: "25,000", icon: "🔥" },
              { label: "Rooms", value: "9 tiers", icon: "♛" },
            ].map((item) => (
              <div key={item.label} className="panel-inset px-2 py-1.5 text-center">
                <div className="text-base">{item.icon}</div>
                <div className="font-display text-sm text-gold-200">{item.value}</div>
                <div className="text-[0.56rem] uppercase tracking-[0.1em] text-cream-300/50">{item.label}</div>
              </div>
            ))}
          </div>
        </Panel>

        <Panel>
          <SectionTitle right={<span className="text-[0.66rem] text-cream-300/45">virtual coins only</span>}>Coin Chambers</SectionTitle>
          <div className="max-h-[16rem] space-y-1 overflow-y-auto pr-1 slim-scroll">
            {COIN_ROOMS.map((room) => (
              <Link key={room.index} href={`/play/online?fee=${room.entryFee}`} className="flex items-center gap-2 rounded-lg border border-gold-500/12 bg-black/25 px-2.5 py-1.5 transition hover:border-gold-400/45">
                <span className="grid h-5 w-5 place-items-center rounded-full border border-gold-500/35 text-[0.6rem] text-gold-300">{room.index}</span>
                <span className="min-w-0 flex-1 truncate text-[0.78rem] text-cream-100">{room.name}</span>
                <Coin amount={room.entryFee} className="text-[0.72rem] text-gold-200" />
                <ArrowRight size={12} className="text-cream-300/40" />
              </Link>
            ))}
          </div>
          <p className="mt-2 text-[0.66rem] leading-snug text-cream-300/45">
            Winner receives 180% of their entry fee. Coins are entertainment points with no cash value and cannot be withdrawn.
          </p>
        </Panel>
      </section>

      <section className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {[
          { icon: ShieldCheck, title: "Server-authoritative rules", text: "Every move, clock tick and result is validated on the server with chess.js. Refresh all you like — the truth is in PostgreSQL." },
          { icon: BookOpen, title: "Academy & verified theory", text: "Pieces, rules, tactics and twenty-four openings and traps, all replayed move-by-move and validated before publishing." },
          { icon: Coins, title: "Atomic coin economy", text: "Entry fees, 180% rewards, daily stipends and achievement payouts are row-locked transactions with unique ledger references." },
          { icon: Trophy, title: "Persistent royalty", text: "ELO history per format, highest rating, streaks, achievements and full game archives that follow your account everywhere." },
          { icon: Sparkles, title: "Juicy, responsive play", text: "Drag, tap or keyboard. Particles, screen shake and synthesised sounds respect reduced-motion and sound settings." },
          { icon: Bot, title: "Real engine strength", text: "A negamax engine with quiescence search and iterative deepening. Offline bot games never need a network round-trip." },
        ].map((feature) => (
          <div key={feature.title} className="panel-soft p-3.5">
            <feature.icon size={17} className="text-gold-300" />
            <h3 className="mt-1.5 font-display text-[0.82rem] text-cream-100">{feature.title}</h3>
            <p className="mt-1 text-[0.76rem] leading-snug text-cream-300/65">{feature.text}</p>
          </div>
        ))}
      </section>

      <section className="panel relative overflow-hidden p-4 text-center sm:p-6">
        <div className="hero-glow" />
        <div className="eyebrow">The table is set</div>
        <h2 className="mt-1 font-display text-xl text-cream-100 sm:text-2xl">Your first move takes ten seconds</h2>
        <p className="mx-auto mt-1.5 max-w-xl text-sm text-cream-300/75">
          No sign-up wall to try the board. Create a free profile when you are ready to keep your rating, coins and history forever.
        </p>
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          <Link href="/gauntlet" className="btn btn-lg"><Gamepad2 size={15} /> Enter the Gauntlet</Link>
          <Link href="/register" className="btn btn-ghost btn-lg"><Crown size={15} /> Claim your crown</Link>
        </div>
        <p className="mt-2 text-[0.66rem] text-cream-300/40">
          {TIME_CONTROLS.length} time controls · {OPENINGS.length} verified openings & traps · {stats.today} games in the last 24h
        </p>
      </section>
    </div>
  );
}
