import Link from "next/link";
import { Bot, Gamepad2, Globe2, Swords, Trophy, Users } from "lucide-react";
import { Chip, Coin, Panel, PageHeader, SectionTitle } from "@/components/ui";
import { COIN_ROOMS, TIME_CONTROLS } from "@/lib/game-config";

export const metadata = { title: "Play Chess · Royal Chess" };

const MODES = [
  {
    href: "/play/online",
    title: "Global Multiplayer",
    eyebrow: "Ranked & casual",
    text: "Pair with real players by rating and time control. Every move is server-validated and every result settles once.",
    icon: Globe2,
    points: ["ELO-paired matchmaking", "Server clock authority", "Rematch, draw offers, resignation"],
    cta: "Enter matchmaking",
  },
  {
    href: "/play/friends",
    title: "Play With Friends",
    eyebrow: "Private chambers",
    text: "Create a chamber, share the six-character code or invite link, and start when your friend arrives.",
    icon: Users,
    points: ["Unique join codes", "Shareable invitation links", "Custom time controls"],
    cta: "Open a chamber",
  },
  {
    href: "/play/local",
    title: "Two Players, One Board",
    eyebrow: "Offline duel",
    text: "Hand the device back and forth. Every official rule, clock and draw condition enforced on one screen.",
    icon: Swords,
    points: ["Board rotation", "Clocks & increment", "Undo, resign and draw"],
    cta: "Start local duel",
  },
  {
    href: "/play/computer",
    title: "Royal Engine",
    eyebrow: "Five strengths",
    text: "From a learning beginner to a full-strength search. Runs entirely in your browser — play offline.",
    icon: Bot,
    points: ["600 → 2200 strength", "No random blunders", "Instant rematch"],
    cta: "Choose difficulty",
  },
];

export default function PlayPage() {
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="The arena gates"
        title="Play Chess"
        subtitle="Choose a battlefield. Ranked multiplayer, private chambers, a shared board or the royal engine — all with complete official chess rules."
        actions={<Link href="/gauntlet" className="btn btn-sm"><Gamepad2 size={14} /> Arcade Gauntlet</Link>}
      />

      <div className="grid gap-2.5 sm:grid-cols-2">
        {MODES.map((mode) => (
          <Panel key={mode.href} className="group relative overflow-hidden transition hover:border-gold-400/45">
            <div className="pointer-events-none absolute -right-4 -top-4 text-6xl opacity-[0.07]">
              <mode.icon size={72} />
            </div>
            <div className="eyebrow">{mode.eyebrow}</div>
            <h2 className="mt-1 font-display text-lg text-cream-100">{mode.title}</h2>
            <p className="mt-1 text-[0.8rem] leading-relaxed text-cream-300/70">{mode.text}</p>
            <ul className="mt-2 space-y-0.5">
              {mode.points.map((point) => (
                <li key={point} className="flex gap-1.5 text-[0.74rem] text-cream-300/65"><span className="text-gold-400">◆</span>{point}</li>
              ))}
            </ul>
            <Link href={mode.href} className="btn btn-sm mt-3 w-full">{mode.cta}</Link>
          </Panel>
        ))}
      </div>

      <div className="grid gap-3 lg:grid-cols-[1.1fr_0.9fr]">
        <Panel>
          <SectionTitle right={<Chip><Trophy size={11} /> 180% winner payout</Chip>}>Nine Coin Chambers</SectionTitle>
          <div className="grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
            {COIN_ROOMS.map((room) => (
              <Link key={room.index} href={`/play/online?fee=${room.entryFee}`} className="flex items-center gap-2 rounded-lg border border-gold-500/15 bg-black/25 px-2 py-1.5 transition hover:border-gold-400/50">
                <span className="grid h-5 w-5 place-items-center rounded-full border border-gold-500/35 text-[0.58rem] text-gold-300">{room.index}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[0.75rem] text-cream-100">{room.name}</span>
                  <span className="block text-[0.58rem] uppercase tracking-[0.1em] text-cream-300/40">{room.tier}</span>
                </span>
                <span className="text-right">
                  <Coin amount={room.entryFee} className="text-[0.68rem] text-gold-200" />
                  <span className="block text-[0.58rem] text-emerald-300/80">win {room.reward.toLocaleString()}</span>
                </span>
              </Link>
            ))}
          </div>
          <p className="mt-2 text-[0.68rem] leading-snug text-cream-300/45">
            Both players pay the same entry fee. The winner receives 180% of their fee; the platform retains the remaining 20% as a virtual coin sink. No deposits, withdrawals or cash value.
          </p>
        </Panel>

        <Panel>
          <SectionTitle>Time controls</SectionTitle>
          <div className="flex flex-wrap gap-1.5">
            {TIME_CONTROLS.map((control) => (
              <span key={control.id} className="rounded-lg border border-gold-500/20 bg-black/30 px-2 py-1 text-[0.72rem]">
                <span className="font-semibold text-cream-100">{control.label}</span>
                <span className="ml-1 uppercase tracking-wider text-[0.58rem] text-gold-300/80">{control.category}</span>
              </span>
            ))}
          </div>
          <div className="mt-3 space-y-1.5 text-[0.74rem] text-cream-300/65">
            <p>◆ Clocks are server-authoritative in online games and synchronised from the database.</p>
            <p>◆ Timeouts, disconnects, draw offers and resignations are recorded as official results.</p>
            <p>◆ Bot and offline games never affect your rating.</p>
          </div>
          <div className="mt-3 rounded-lg border border-gold-500/20 bg-black/30 p-2.5">
            <div className="font-display text-[0.64rem] uppercase tracking-[0.14em] text-gold-300">Keyboard shortcuts</div>
            <div className="mt-1 grid grid-cols-2 gap-1 text-[0.7rem] text-cream-300/70">
              <span><kbd className="rounded border border-white/15 px-1">←↑↓→</kbd> move cursor</span>
              <span><kbd className="rounded border border-white/15 px-1">Enter</kbd> select / move</span>
              <span><kbd className="rounded border border-white/15 px-1">Esc</kbd> cancel</span>
              <span><kbd className="rounded border border-white/15 px-1">P</kbd> pause clocks</span>
            </div>
          </div>
        </Panel>
      </div>
    </div>
  );
}
