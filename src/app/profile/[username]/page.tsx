"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Flag, ShieldAlert, UserPlus } from "lucide-react";
import { useSession, useToast } from "@/components/providers";
import { Avatar, Chip, Coin, EmptyState, ErrorNotice, PageHeader, Panel, Progress, RankBadge, SectionTitle, Spinner } from "@/components/ui";
import { ACHIEVEMENTS, RANKS, nextRank, rankForRating } from "@/lib/game-config";
import { api, post } from "@/lib/client-api";
import type { GameDto } from "@/lib/types";

type ProfileData = {
  profile: {
    id: string;
    username: string;
    avatar: string;
    avatarColor: string;
    bio: string;
    country: string;
    rating: number;
    highestRating: number;
    bulletRating: number;
    blitzRating: number;
    rapidRating: number;
    classicalRating: number;
    gamesPlayed: number;
    wins: number;
    losses: number;
    draws: number;
    winStreak: number;
    bestWinStreak: number;
    loginStreak: number;
    longestLoginStreak: number;
    createdAt: string;
    balance?: number;
  };
  achievements: { id: string; unlockedAt: string }[];
  stats: { checkmates: number; lessons: number; rankedWins: number };
  recentGames: GameDto[];
  ratingHistory: { date: string; rating: number; delta: number; format: string }[];
  winRate: number;
  isSelf: boolean;
};

export default function ProfilePage() {
  const params = useParams<{ username: string }>();
  const username = decodeURIComponent(params.username ?? "");
  const { user, refresh } = useSession();
  const { push } = useToast();
  const [data, setData] = useState<ProfileData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [friendName, setFriendName] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    setError(null);
    api<ProfileData>(`/api/profile?username=${encodeURIComponent(username)}`)
      .then((res) => setData(res))
      .catch((err: Error) => setError(err.message));
  }, [username]);

  useEffect(() => {
    load();
  }, [load]);

  if (error) return <ErrorNotice message={error} onRetry={load} />;
  if (!data) return <Spinner label="Unrolling the royal scroll…" />;

  const profile = data.profile;
  const rank = rankForRating(profile.rating);
  const upcoming = nextRank(profile.rating);
  const unlockedIds = new Set(data.achievements.map((a) => a.id));
  const history = [...data.ratingHistory].reverse();
  const points = history.length > 1 ? history.map((h) => h.rating) : [profile.rating - 10, profile.rating];
  const min = Math.min(...points) - 20;
  const max = Math.max(...points) + 20;
  const spark = points
    .map((value, index) => `${(index / Math.max(1, points.length - 1)) * 100},${100 - ((value - min) / Math.max(1, max - min)) * 100}`)
    .join(" ");

  return (
    <div className="space-y-3">
      <Panel className="relative overflow-hidden">
        <div className="hero-glow" />
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <Avatar avatar={profile.avatar} color={profile.avatarColor} size={72} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <h1 className="font-display text-xl text-cream-100">{profile.username}</h1>
              <RankBadge name={rank.name} glyph={rank.glyph} color={rank.color} />
              {profile.id === user?.id ? <Chip>you</Chip> : null}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[0.68rem] text-cream-300/55">
              <span>Player ID {profile.id.slice(0, 8)}</span>
              <span>·</span>
              <span>Joined {new Date(profile.createdAt).toLocaleDateString()}</span>
              {profile.country ? <><span>·</span><span>{profile.country}</span></> : null}
              {profile.id === user?.id && profile.balance !== undefined ? <><span>·</span><Coin amount={profile.balance} /></> : null}
            </div>
            <p className="mt-1 max-w-2xl text-[0.8rem] text-cream-300/75">{profile.bio || "This player has not written a royal inscription yet."}</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {profile.id === user?.id ? (
              <Link href="/settings" className="btn btn-ghost btn-sm">Edit profile</Link>
            ) : user ? (
              <>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await post("/api/social", { action: "request", username: profile.username });
                      push("Friend request sent.", "success");
                    } catch (err) {
                      push(err instanceof Error ? err.message : "Request failed", "error");
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  <UserPlus size={13} /> Add friend
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={async () => {
                    try {
                      await post("/api/social", { action: "report", username: profile.username, reason: "Fair play concern" });
                      push("Report submitted for review.", "success");
                    } catch (err) {
                      push(err instanceof Error ? err.message : "Report failed", "error");
                    }
                  }}
                >
                  <ShieldAlert size={13} /> Report
                </button>
              </>
            ) : (
              <Link href="/login" className="btn btn-sm">Sign in to connect</Link>
            )}
          </div>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-6">
          {[
            { label: "Rating", value: profile.rating },
            { label: "Highest", value: profile.highestRating },
            { label: "Games", value: profile.gamesPlayed },
            { label: "Win rate", value: `${data.winRate}%` },
            { label: "Streak", value: `${profile.winStreak}W` },
            { label: "Best streak", value: `${profile.bestWinStreak}W` },
          ].map((stat) => (
            <div key={stat.label} className="panel-inset p-2 text-center">
              <div className="stat-label">{stat.label}</div>
              <div className="font-display text-lg text-cream-100 tabular-nums">{stat.value}</div>
            </div>
          ))}
        </div>
        <div className="mt-2">
          <div className="mb-1 flex items-center justify-between text-[0.64rem] text-cream-300/55">
            <span>{rank.name} → {upcoming?.name ?? "Royal Legend"}</span>
            <span>{upcoming ? `${upcoming.min - profile.rating} ELO to go` : "peaks attained"}</span>
          </div>
          <Progress value={upcoming ? ((profile.rating - rank.min) / Math.max(1, upcoming.min - rank.min)) * 100 : 100} />
        </div>
      </Panel>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-3">
          <Panel>
            <SectionTitle right={<Chip>{profile.wins}W · {profile.losses}L · {profile.draws}D</Chip>}>Rating history</SectionTitle>
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-28 w-full">
              <defs>
                <linearGradient id="sparkFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#e3c46a" stopOpacity="0.35" />
                  <stop offset="100%" stopColor="#e3c46a" stopOpacity="0" />
                </linearGradient>
              </defs>
              <polyline points={spark} fill="none" stroke="#f0dc9d" strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
              <polygon points={`0,100 ${spark} 100,100`} fill="url(#sparkFill)" />
            </svg>
            <div className="mt-1 grid grid-cols-4 gap-1.5">
              {[
                { label: "Bullet", value: profile.bulletRating },
                { label: "Blitz", value: profile.blitzRating },
                { label: "Rapid", value: profile.rapidRating },
                { label: "Classical", value: profile.classicalRating },
              ].map((item) => (
                <div key={item.label} className="panel-inset px-1.5 py-1 text-center">
                  <div className="stat-label">{item.label}</div>
                  <div className="font-display text-sm text-cream-100">{item.value}</div>
                </div>
              ))}
            </div>
            {data.ratingHistory.length === 0 ? <p className="mt-2 text-[0.7rem] text-cream-300/45">No rated games yet — the line begins with your first ranked match.</p> : null}
          </Panel>

          <Panel>
            <SectionTitle right={<Link href="/history" className="text-[0.68rem] text-gold-300 underline">All games</Link>}>Recent games</SectionTitle>
            {data.recentGames.length === 0 ? (
              <EmptyState icon="♟" title="No games yet" hint="The archive fills as soon as the first game is settled." />
            ) : (
              <div className="space-y-1">
                {data.recentGames.map((game) => {
                  const side = game.white.id === profile.id ? "white" : "black";
                  const opponent = side === "white" ? game.black : game.white;
                  const outcome = game.result === "draw" ? "draw" : game.result === side ? "win" : "loss";
                  return (
                    <div key={game.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5 odd:bg-white/[0.025]">
                      <Chip tone={outcome === "win" ? "win" : outcome === "loss" ? "loss" : "draw"}>{outcome}</Chip>
                      <span className="min-w-0 flex-1 truncate text-[0.78rem] text-cream-100">vs {opponent.name}</span>
                      <span className="hidden text-[0.64rem] text-cream-300/45 sm:inline">{game.mode} · {game.timeControlId}</span>
                      <span className={`text-[0.68rem] ${(side === "white" ? game.white.eloDelta : game.black.eloDelta) >= 0 ? "text-emerald-300" : "text-red-300"}`}>
                        {(side === "white" ? game.white.eloDelta : game.black.eloDelta) >= 0 ? "+" : ""}
                        {side === "white" ? game.white.eloDelta : game.black.eloDelta}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </Panel>
        </div>

        <div className="space-y-3">
          <Panel>
            <SectionTitle>Career records</SectionTitle>
            <div className="grid grid-cols-2 gap-1.5">
              {[
                { label: "Checkmates", value: data.stats.checkmates },
                { label: "Ranked wins", value: data.stats.rankedWins },
                { label: "Lessons", value: data.stats.lessons },
                { label: "Login streak", value: `${profile.loginStreak}d` },
              ].map((item) => (
                <div key={item.label} className="panel-inset p-2 text-center">
                  <div className="stat-label">{item.label}</div>
                  <div className="font-display text-base text-gold-200">{item.value}</div>
                </div>
              ))}
            </div>
          </Panel>

          <Panel>
            <SectionTitle right={<span className="text-[0.64rem] text-cream-300/45">{unlockedIds.size}/{ACHIEVEMENTS.length}</span>}>Achievements</SectionTitle>
            <div className="grid grid-cols-4 gap-1.5">
              {ACHIEVEMENTS.map((achievement) => {
                const unlocked = unlockedIds.has(achievement.id);
                return (
                  <div key={achievement.id} title={`${achievement.name} — ${achievement.description}`} className={`grid aspect-square place-items-center rounded-lg border text-lg ${unlocked ? "border-gold-400/60 bg-gold-500/15" : "border-white/10 bg-black/30 opacity-35"}`}>
                    {achievement.icon}
                  </div>
                );
              })}
            </div>
            <Link href="/achievements" className="btn btn-ghost btn-sm mt-2 w-full">View achievement wall</Link>
          </Panel>

          <Panel>
            <SectionTitle>Royal ranks</SectionTitle>
            <div className="space-y-0.5">
              {RANKS.map((r) => (
                <div key={r.name} className={`flex items-center justify-between rounded px-1.5 py-0.5 text-[0.7rem] ${r.name === rank.name ? "bg-gold-500/15 text-gold-200" : "text-cream-300/60"}`}>
                  <span>{r.glyph} {r.name}</span>
                  <span className="tabular-nums">{r.min}+</span>
                </div>
              ))}
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
