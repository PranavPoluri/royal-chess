"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Coins, Gift, Sparkles, TrendingUp, Wallet2 } from "lucide-react";
import { useSession, useToast } from "@/components/providers";
import { Chip, Coin, EmptyState, ErrorNotice, PageHeader, Panel, Progress, SectionTitle, Spinner, Tabs } from "@/components/ui";
import { playSound } from "@/lib/sound";
import { api, post } from "@/lib/client-api";

type WalletData = {
  balance: number;
  history: { id: string; amount: number; balanceAfter: number; type: string; description: string; createdAt: string }[];
  rooms: { index: number; entryFee: number; name: string; reward: number; tier: string }[];
  daily: {
    canClaim: boolean;
    claimedAmount: number | null;
    min: number;
    max: number;
    streak: number;
    longestStreak: number;
    streakBonus: number;
    streakLength: number;
    recent: { date: string; amount: number; streakDay: number }[];
  };
  totals: { type: string; total: number }[];
};

export default function WalletPage() {
  const { user, sessionReady, setBalance, refresh } = useSession();
  const { push } = useToast();
  const [data, setData] = useState<WalletData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [claiming, setClaiming] = useState(false);
  const [reward, setReward] = useState<number | null>(null);
  const [filter, setFilter] = useState<"all" | "in" | "out">("all");

  const load = useCallback(() => {
    api<WalletData>("/api/wallet")
      .then((res) => {
        setData(res);
        setBalance(res.balance);
      })
      .catch((err: Error) => setError(err.message));
  }, [setBalance]);

  useEffect(() => {
    if (user) load();
  }, [user, load]);

  if (!sessionReady) return <Spinner label="Opening the royal treasury…" />;
  if (!user) {
    return (
      <div>
        <PageHeader eyebrow="Treasury" title="Coin Wallet" subtitle="Sign in to claim daily stipends and track every transaction." />
        <EmptyState icon="👛" title="Your treasury is sealed" hint="Create a free account to receive a 25,000 coin royal stipend." action={<Link href="/register" className="btn btn-sm mt-2">Claim your stipend</Link>} />
      </div>
    );
  }
  if (error) return <ErrorNotice message={error} onRetry={load} />;
  if (!data) return <Spinner label="Counting the royal coin…" />;

  const claim = async () => {
    setClaiming(true);
    try {
      const result = await post<{ amount: number; balance: number; streakDay: number; bonus: number }>("/api/wallet", {});
      setReward(result.amount);
      setBalance(result.balance);
      playSound("reward");
      push(`+${result.amount.toLocaleString()} coins claimed!`, "success");
      setTimeout(() => setReward(null), 2400);
      load();
      void refresh();
    } catch (err) {
      push(err instanceof Error ? err.message : "Claim failed", "error");
      playSound("error");
    } finally {
      setClaiming(false);
    }
  };

  const filtered = data.history.filter((t) => (filter === "all" ? true : filter === "in" ? t.amount > 0 : t.amount < 0));
  const claimedDays = data.daily.recent.length;
  const streakProgress = (Math.min(claimedDays, data.daily.streakLength) / data.daily.streakLength) * 100;

  return (
    <div>
      <PageHeader
        eyebrow="The royal treasury"
        title="Coin Wallet"
        subtitle="Virtual entertainment points only — no deposits, withdrawals, cash prizes or transfers."
        actions={<Chip><Coins size={11} /> <Coin amount={data.balance} /></Chip>}
      />

      <div className="grid gap-3 lg:grid-cols-[1.05fr_0.95fr]">
        <Panel className="relative overflow-hidden">
          <div className="hero-glow" />
          <div className="flex items-start justify-between">
            <div>
              <div className="eyebrow">Available balance</div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="font-display text-4xl text-cream-100 tabular-nums">{data.balance.toLocaleString()}</span>
                <span className="text-sm text-gold-300">coins</span>
              </div>
            </div>
            <div className="grid h-11 w-11 place-items-center rounded-xl border border-gold-500/40 bg-gradient-to-b from-gold-500/25 to-transparent">
              <Wallet2 size={19} className="text-gold-300" />
            </div>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-1.5">
            {[
              { label: "Earned", value: data.totals.filter((t) => t.total > 0).reduce((a, b) => a + b.total, 0) },
              { label: "Spent on fees", value: Math.abs(data.totals.find((t) => t.type === "entry_fee")?.total ?? 0) },
              { label: "Rewards won", value: data.totals.find((t) => t.type === "match_reward")?.total ?? 0 },
            ].map((item) => (
              <div key={item.label} className="panel-inset p-2 text-center">
                <div className="stat-label">{item.label}</div>
                <div className="font-display text-sm text-gold-200 tabular-nums">{item.value.toLocaleString()}</div>
              </div>
            ))}
          </div>

          <div className="mt-3 rounded-xl border border-gold-500/30 bg-[linear-gradient(160deg,rgba(201,162,39,.16),rgba(0,0,0,.3))] p-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 font-display text-[0.7rem] uppercase tracking-[0.16em] text-gold-200">
                <Gift size={13} /> Daily royal stipend
              </div>
              <Chip>{data.daily.min.toLocaleString()}–{data.daily.max.toLocaleString()}</Chip>
            </div>
            <p className="mt-1 text-[0.75rem] text-cream-300/70">
              One claim per day (UTC). Seven consecutive days unlock an extra {data.daily.streakBonus.toLocaleString()} coins.
            </p>
            <div className="mt-2 flex gap-1">
              {Array.from({ length: data.daily.streakLength }).map((_, index) => {
                const filled = index < Math.min(claimedDays, data.daily.streakLength);
                const isBonus = index === data.daily.streakLength - 1;
                return (
                  <div key={index} className={`flex-1 rounded-md border p-1 text-center ${filled ? "border-gold-400/60 bg-gold-500/20" : "border-white/10 bg-black/30"}`}>
                    <div className="text-[0.6rem] text-cream-300/50">D{index + 1}</div>
                    <div className={`text-[0.68rem] font-semibold ${filled ? "text-gold-100" : "text-cream-300/55"}`}>{isBonus ? "25k" : "1–5k"}</div>
                  </div>
                );
              })}
            </div>
            <div className="mt-2 flex items-center gap-2">
              <button type="button" className="btn btn-sm flex-1" onClick={claim} disabled={!data.daily.canClaim || claiming}>
                {data.daily.canClaim ? (claiming ? "Claiming…" : <><Sparkles size={13} /> Claim daily reward</>) : "Claimed today"}
              </button>
              <div className="text-center">
                <div className="stat-label">Streak</div>
                <div className="font-display text-sm text-gold-200">{data.daily.streak}d</div>
              </div>
            </div>
            <Progress className="mt-2" value={streakProgress} />
            <div className="mt-1 flex justify-between text-[0.62rem] text-cream-300/45">
              <span>Next daily reward resets at 00:00 UTC</span>
              <span>Longest streak {data.daily.longestStreak}d</span>
            </div>
            {reward ? (
              <div className="pointer-events-none absolute inset-0 grid place-items-center">
                <div className="rise-in rounded-xl border border-gold-300/60 bg-black/80 px-5 py-3 font-display text-2xl text-gold-200 shadow-2xl">
                  +{reward.toLocaleString()} coins
                </div>
              </div>
            ) : null}
          </div>
        </Panel>

        <Panel>
          <SectionTitle right={<span className="text-[0.64rem] text-cream-300/45">180% winner payout</span>}>Nine coin chambers</SectionTitle>
          <div className="max-h-[21rem] space-y-1 overflow-y-auto pr-1 slim-scroll">
            {data.rooms.map((room) => (
              <Link key={room.index} href={`/play/online?fee=${room.entryFee}`} className="flex items-center gap-2 rounded-lg border border-gold-500/15 bg-black/25 px-2 py-1.5 transition hover:border-gold-400/50">
                <span className="grid h-5 w-5 place-items-center rounded-full border border-gold-500/35 text-[0.58rem] text-gold-300">{room.index}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[0.76rem] text-cream-100">{room.name}</span>
                  <span className="block text-[0.58rem] uppercase tracking-wider text-cream-300/40">{room.tier}</span>
                </span>
                <span className="text-right text-[0.7rem]">
                  <span className="block text-cream-300/70">fee <Coin amount={room.entryFee} className="text-gold-200" /></span>
                  <span className="block text-[0.62rem] text-emerald-300/85">win {room.reward.toLocaleString()}</span>
                </span>
              </Link>
            ))}
          </div>
          <p className="mt-2 text-[0.66rem] leading-snug text-cream-300/45">
            The winner receives 180% of their own entry fee. The remaining 20% leaves circulation as a virtual coin sink. Server-side row locks and unique ledger references prevent duplicate payouts.
          </p>
        </Panel>
      </div>

      <Panel className="mt-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <SectionTitle>Transaction ledger</SectionTitle>
          <Tabs tabs={[{ id: "all", label: "All" }, { id: "in", label: "Credits" }, { id: "out", label: "Debits" }]} active={filter} onChange={setFilter} />
        </div>
        {filtered.length === 0 ? (
          <EmptyState icon="📜" title="No transactions yet" hint="Daily rewards, entry fees, match payouts and achievement prizes appear here." />
        ) : (
          <div className="overflow-x-auto">
            <table className="royal-table">
              <thead>
                <tr><th>Date</th><th>Type</th><th>Description</th><th className="text-right">Amount</th><th className="text-right">Balance</th></tr>
              </thead>
              <tbody>
                {filtered.map((entry) => (
                  <tr key={entry.id}>
                    <td className="whitespace-nowrap text-[0.7rem] text-cream-300/55">{new Date(entry.createdAt).toLocaleDateString()}</td>
                    <td><span className="chip !px-1.5 !py-0 !text-[0.52rem]">{entry.type.replace(/_/g, " ")}</span></td>
                    <td className="text-[0.74rem]">{entry.description}</td>
                    <td className={`text-right font-mono font-semibold ${entry.amount > 0 ? "text-emerald-300" : "text-red-300"}`}>
                      {entry.amount > 0 ? "+" : ""}{entry.amount.toLocaleString()}
                    </td>
                    <td className="text-right font-mono text-cream-300/70">{entry.balanceAfter.toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-2 flex items-center gap-1.5 text-[0.66rem] text-cream-300/45">
          <TrendingUp size={11} /> Every movement is written to an append-only ledger and mirrored in the audit log.
        </p>
      </Panel>
    </div>
  );
}
