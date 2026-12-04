"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Crown, Medal, Trophy } from "lucide-react";
import { useSession } from "@/components/providers";
import { Avatar, Chip, EmptyState, ErrorNotice, PageHeader, Panel, SectionTitle, Spinner, Tabs } from "@/components/ui";
import { api } from "@/lib/client-api";
import { rankForRating } from "@/lib/game-config";
import type { LeaderboardRow } from "@/lib/types";

type Scope = "global" | "weekly" | "monthly" | "friends";
type Format = "overall" | "bullet" | "blitz" | "rapid" | "classical";

export default function LeaderboardsPage() {
  const { user } = useSession();
  const [scope, setScope] = useState<Scope>("global");
  const [format, setFormat] = useState<Format>("overall");
  const [rows, setRows] = useState<LeaderboardRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    api<{ rows: LeaderboardRow[] }>(`/api/leaderboards?scope=${scope}&format=${format}`)
      .then((data) => setRows(data.rows))
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, [scope, format]);

  const podium = rows.slice(0, 3);

  return (
    <div>
      <PageHeader
        eyebrow="Hall of crowns"
        title="Leaderboards"
        subtitle="Global, weekly, monthly and friends-only ladders across every time-control format. Ratings move only in rated games."
        actions={<Chip><Trophy size={11} /> {rows.length} ranked players</Chip>}
      />

      <div className="mb-3 flex flex-wrap gap-1.5">
        <Tabs
          tabs={[
            { id: "global", label: "Global" },
            { id: "weekly", label: "Weekly" },
            { id: "monthly", label: "Monthly" },
            ...(user ? [{ id: "friends" as const, label: "Friends" }] : []),
          ]}
          active={scope}
          onChange={setScope}
        />
        <Tabs
          tabs={[
            { id: "overall", label: "Overall" },
            { id: "bullet", label: "Bullet" },
            { id: "blitz", label: "Blitz" },
            { id: "rapid", label: "Rapid" },
            { id: "classical", label: "Classical" },
          ]}
          active={format}
          onChange={setFormat}
        />
      </div>

      {error ? <ErrorNotice message={error} /> : null}
      {loading ? <Spinner label="Counting the crowns…" /> : null}

      {!loading && rows.length === 0 ? (
        <EmptyState
          icon="👑"
          title={scope === "friends" ? "No friends ranked yet" : "The ladder awaits"}
          hint={scope === "friends" ? "Add friends to compare ratings on a private ladder." : "Play a rated match to place your name on the global ladder."}
          action={<Link href={scope === "friends" ? "/play/friends" : "/play/online"} className="btn btn-sm mt-2">{scope === "friends" ? "Find friends" : "Play ranked"}</Link>}
        />
      ) : null}

      {podium.length > 0 ? (
        <div className="mb-3 grid gap-2 sm:grid-cols-3">
          {podium.map((row, index) => {
            const rank = rankForRating(row.rating);
            return (
              <Link
                key={row.userId}
                href={`/profile/${row.username}`}
                className={`panel relative overflow-hidden p-3 text-center transition hover:-translate-y-0.5 ${index === 0 ? "border-gold-400/60 glow-pulse" : ""}`}
              >
                <div className="pointer-events-none absolute inset-x-0 -top-8 h-16 bg-[radial-gradient(ellipse,rgba(201,162,39,.25),transparent_70%)]" />
                <div className="mx-auto mb-1 flex items-center justify-center gap-1 text-gold-300">
                  {index === 0 ? <Crown size={14} /> : <Medal size={13} />} <span className="text-[0.62rem] uppercase tracking-[0.2em]">#{row.rank}</span>
                </div>
                <Avatar avatar={row.avatar} color={row.avatarColor} size={46} />
                <div className="mt-1 truncate font-display text-sm text-cream-100">{row.username}</div>
                <div className="text-[0.64rem]" style={{ color: rank.color }}>{rank.glyph} {rank.name}</div>
                <div className="mt-1 font-display text-xl text-gold-200 tabular-nums">{row.rating}</div>
                <div className="mt-0.5 text-[0.62rem] text-cream-300/45">{row.wins}W · {row.losses}L · {row.draws}D</div>
              </Link>
            );
          })}
        </div>
      ) : null}

      {rows.length > 0 ? (
        <Panel padded={false} className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-gold-500/15 px-3 py-2">
            <span className="font-display text-[0.66rem] uppercase tracking-[0.18em] text-gold-300">
              {scope === "weekly" ? "Weekly rating gains" : scope === "monthly" ? "Monthly rating gains" : scope === "friends" ? "Friends ladder" : "Global ladder"}
            </span>
            <span className="text-[0.64rem] uppercase tracking-wider text-cream-300/45">{format}</span>
          </div>
          <div className="overflow-x-auto">
            <table className="royal-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Player</th>
                  <th>{scope === "weekly" || scope === "monthly" ? "Net gain" : "Rating"}</th>
                  <th className="hidden sm:table-cell">W / L / D</th>
                  <th className="hidden md:table-cell">Win rate</th>
                  <th className="hidden sm:table-cell">Games</th>
                  <th>Rank</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const rank = rankForRating(row.rating);
                  const winRate = row.gamesPlayed ? Math.round((row.wins / row.gamesPlayed) * 100) : 0;
                  return (
                    <tr key={row.userId} className={row.userId === user?.id ? "bg-gold-500/8" : ""}>
                      <td className="w-8 text-cream-300/45">{row.rank}</td>
                      <td>
                        <Link href={`/profile/${row.username}`} className="flex items-center gap-2 hover:text-gold-200">
                          <Avatar avatar={row.avatar} color={row.avatarColor} size={26} />
                          <span className="truncate text-[0.8rem]">{row.username}</span>
                          {row.userId === user?.id ? <span className="chip !px-1 !py-0 !text-[0.5rem]">you</span> : null}
                        </Link>
                      </td>
                      <td className="font-mono font-bold text-gold-200">
                        {scope === "weekly" || scope === "monthly" ? `${row.winStreak > 0 ? "+" : ""}${row.winStreak}` : row.rating}
                      </td>
                      <td className="hidden sm:table-cell text-cream-300/70">{row.wins} / {row.losses} / {row.draws}</td>
                      <td className="hidden md:table-cell text-cream-300/70">{winRate}%</td>
                      <td className="hidden sm:table-cell text-cream-300/70">{row.gamesPlayed}</td>
                      <td><span className="text-[0.66rem]" style={{ color: rank.color }}>{rank.glyph} {rank.name}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>
      ) : null}

      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        {[
          { title: "Pawn → King", text: "Nine royal ranks from 0 to 2450+ rating." },
          { title: "Weekly ladder", text: "Net ELO gained in the last seven days, from real rated games." },
          { title: "Friends ladder", text: "Add friends and settle the private crown." },
        ].map((item) => (
          <Panel key={item.title}>
            <SectionTitle>{item.title}</SectionTitle>
            <p className="text-[0.76rem] leading-snug text-cream-300/65">{item.text}</p>
          </Panel>
        ))}
      </div>
    </div>
  );
}
