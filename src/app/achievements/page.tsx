"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Award, Lock, Trophy } from "lucide-react";
import { useSession } from "@/components/providers";
import { Chip, Coin, EmptyState, ErrorNotice, PageHeader, Panel, Progress, SectionTitle, Spinner } from "@/components/ui";
import { api } from "@/lib/client-api";
import { rankForRating, type AchievementDef, type Rank } from "@/lib/game-config";

type AchievementRow = AchievementDef & { unlocked: boolean; unlockedAt: string | null; progress: number; current: number };

export default function AchievementsPage() {
  const { user, sessionReady } = useSession();
  const [rows, setRows] = useState<AchievementRow[]>([]);
  const [ranks, setRanks] = useState<Rank[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    api<{ achievements: AchievementRow[]; ranks: Rank[] }>("/api/achievements")
      .then((data) => {
        setRows(data.achievements);
        setRanks(data.ranks);
      })
      .catch((err: Error) => setError(err.message));
  }, [user]);

  if (!sessionReady) return <Spinner label="Opening the trophy hall…" />;
  if (!user) {
    return (
      <div>
        <PageHeader eyebrow="Trophy hall" title="Achievements" subtitle="Sign in to unlock royal achievements and coin rewards." />
        <EmptyState icon="🏆" title="The vault is sealed" hint="Achievements, ranks and rewards are bound to your royal account." action={<Link href="/register" className="btn btn-sm mt-2">Claim your crown</Link>} />
      </div>
    );
  }
  if (error) return <ErrorNotice message={error} />;

  const unlocked = rows.filter((r) => r.unlocked);
  const current = rankForRating(user.rating);
  const earned = unlocked.reduce((sum, r) => sum + r.reward, 0);

  return (
    <div>
      <PageHeader
        eyebrow="The trophy hall"
        title="Achievements & Ranks"
        subtitle="Rewards are credited atomically the moment an achievement unlocks — never twice. All progress is verified from server-side game records."
        actions={<Chip><Trophy size={11} /> {unlocked.length}/{rows.length} unlocked</Chip>}
      />

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-3">
          <Panel>
            <SectionTitle right={<Chip><Coin amount={earned} /> earned</Chip>}>Achievement wall</SectionTitle>
            {rows.length === 0 ? <Spinner label="Summoning the trophies…" /> : null}
            <div className="grid gap-2 sm:grid-cols-2">
              {rows.map((row) => (
                <div key={row.id} className={`relative overflow-hidden rounded-xl border p-2.5 transition ${row.unlocked ? "border-gold-400/45 bg-[linear-gradient(150deg,rgba(201,162,39,.14),rgba(0,0,0,.25))]" : "border-white/10 bg-black/25"}`}>
                  <div className="flex items-start gap-2.5">
                    <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-lg border text-xl ${row.unlocked ? "border-gold-400/60 bg-gold-500/15" : "border-white/10 bg-black/40 opacity-50"}`}>
                      {row.unlocked ? row.icon : <Lock size={15} className="text-cream-300/40" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate font-display text-[0.8rem] text-cream-100">{row.name}</span>
                        <Coin amount={row.reward} className="shrink-0 text-[0.64rem] text-gold-300" />
                      </div>
                      <p className="text-[0.7rem] leading-snug text-cream-300/60">{row.description}</p>
                      <div className="mt-1 flex items-center gap-1.5">
                        <Progress value={row.progress} className="flex-1" />
                        <span className="w-12 text-right text-[0.6rem] tabular-nums text-cream-300/50">{Math.min(row.current, row.threshold)}/{row.threshold}</span>
                      </div>
                    </div>
                  </div>
                  {row.unlocked ? <Award size={12} className="absolute right-2 top-2 text-gold-300/70" /> : null}
                </div>
              ))}
            </div>
          </Panel>
        </div>

        <div className="space-y-3">
          <Panel>
            <SectionTitle>Royal ladder of ranks</SectionTitle>
            <p className="mb-2 text-[0.72rem] text-cream-300/60">Current standing: <span style={{ color: current.color }}>{current.glyph} {current.name}</span></p>
            <div className="space-y-1">
              {(ranks.length ? ranks : []).map((rank) => {
                const active = rank.name === current.name;
                const reached = user.rating >= rank.min;
                return (
                  <div key={rank.name} className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 ${active ? "border-gold-400/60 bg-gold-500/12" : "border-transparent"}`}>
                    <span className="text-base" style={{ color: reached ? rank.color : "rgba(184,168,136,.35)" }}>{rank.glyph}</span>
                    <span className={`min-w-0 flex-1 truncate text-[0.76rem] ${active ? "text-gold-100" : reached ? "text-cream-200/85" : "text-cream-300/45"}`}>{rank.name}</span>
                    <span className="text-[0.62rem] tabular-nums text-cream-300/45">{rank.min}+</span>
                  </div>
                );
              })}
            </div>
          </Panel>
          <Panel>
            <SectionTitle>How rewards work</SectionTitle>
            <ul className="space-y-1.5 text-[0.72rem] leading-snug text-cream-300/65">
              <li>◆ Progress is derived from recorded games, logins and academy lessons.</li>
              <li>◆ Payouts use unique ledger references — a reward can never be duplicated.</li>
              <li>◆ Achievement coins are entertainment points with no cash value.</li>
              <li>◆ Suspicious accounts are queued for fair-play review.</li>
            </ul>
          </Panel>
        </div>
      </div>
    </div>
  );
}
