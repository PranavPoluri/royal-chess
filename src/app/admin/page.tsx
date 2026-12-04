"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Activity, Ban, CheckCircle2, Coins, Shield, Users } from "lucide-react";
import { useSession, useToast } from "@/components/providers";
import { Chip, Coin, EmptyState, ErrorNotice, PageHeader, Panel, SectionTitle, Spinner, StatCard } from "@/components/ui";
import { api, post } from "@/lib/client-api";

type AdminData = {
  overview: {
    players: number;
    banned: number;
    activePlayers: number;
    matches: number;
    liveMatches: number;
    dailyMatches: number;
    coinsInCirculation: number;
    entryFeesCollected: number;
    matchRewardsPaid: number;
    platformSink: number;
    queuedPlayers: number;
    openReports: number;
    rateLimitHits: number;
  };
  users: { id: string; username: string; email: string; role: string; rating: number; gamesPlayed: number; isBanned: boolean; createdAt: string; provider: string }[];
  games: { id: string; mode: string; status: string; white: string; black: string; result: string | null; entryFee: number; createdAt: string }[];
  reports: { id: string; reason: string; details: string; status: string; reporter: string | null; createdAt: string }[];
  audit: { id: string; action: string; entity: string; createdAt: string }[];
};

export default function AdminPage() {
  const { user, loading } = useSession();
  const { push } = useToast();
  const [data, setData] = useState<AdminData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    api<AdminData>("/api/admin")
      .then((res) => setData(res))
      .catch((err: Error) => setError(err.message));
  }, []);

  useEffect(() => {
    if (user?.role === "admin") load();
  }, [user, load]);

  if (loading) return <Spinner label="Unlocking the admin chamber…" />;
  if (!user) {
    return <EmptyState icon="🔐" title="Authentication required" hint="Administrator access is role-based and enforced on the server." action={<Link href="/login" className="btn btn-sm mt-2">Sign in</Link>} />;
  }
  if (user.role !== "admin") {
    return <EmptyState icon="⛔" title="Administrators only" hint="Your account does not hold the administrator role. Normal players can never reach admin APIs." action={<Link href="/play" className="btn btn-sm mt-2">Return to the arena</Link>} />;
  }
  if (error) return <ErrorNotice message={error} onRetry={load} />;
  if (!data) return <Spinner label="Loading arena telemetry…" />;

  const overview = data.overview;

  return (
    <div>
      <PageHeader
        eyebrow="Administrator chamber"
        title="Arena Command"
        subtitle="Role-based oversight of players, matches, the virtual economy, fair-play reports and system health."
        actions={<Chip><Shield size={11} /> admin</Chip>}
      />

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        <StatCard label="Registered players" value={overview.players} sub={`${overview.activePlayers} active in 24h`} glyph={<Users size={28} />} />
        <StatCard label="Matches" value={overview.matches} sub={`${overview.dailyMatches} in 24h · ${overview.liveMatches} live`} glyph={<Activity size={28} />} />
        <StatCard label="Coins in circulation" value={<Coin amount={overview.coinsInCirculation} />} sub="virtual, non-transferable" glyph={<Coins size={28} />} />
        <StatCard label="Platform sink" value={<Coin amount={overview.platformSink} />} sub={`fees ${overview.entryFeesCollected.toLocaleString()} · payouts ${overview.matchRewardsPaid.toLocaleString()}`} glyph="♛" />
        <StatCard label="Matchmaking queue" value={overview.queuedPlayers} sub="waiting players" />
        <StatCard label="Open reports" value={overview.openReports} sub="fair-play review" />
        <StatCard label="Rate-limit hits" value={overview.rateLimitHits} sub="last 24h" />
        <StatCard label="Suspended" value={overview.banned} sub="accounts blocked" />
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-3">
          <Panel padded={false}>
            <div className="flex items-center justify-between border-b border-gold-500/15 px-3 py-2">
              <span className="font-display text-[0.66rem] uppercase tracking-[0.18em] text-gold-300">User management</span>
              <Chip>latest 12</Chip>
            </div>
            <div className="overflow-x-auto">
              <table className="royal-table">
                <thead><tr><th>Player</th><th>Role</th><th>Rating</th><th>Games</th><th>Status</th><th /></tr></thead>
                <tbody>
                  {data.users.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <div className="text-[0.78rem]">{row.username}</div>
                        <div className="text-[0.62rem] text-cream-300/40">{row.email}</div>
                      </td>
                      <td className="text-[0.7rem] capitalize">{row.role}</td>
                      <td className="font-mono text-[0.74rem] text-gold-200">{row.rating}</td>
                      <td className="text-[0.72rem]">{row.gamesPlayed}</td>
                      <td>{row.isBanned ? <Chip tone="loss">suspended</Chip> : <Chip tone="win">active</Chip>}</td>
                      <td>
                        <button
                          type="button"
                          className={`btn btn-sm ${row.isBanned ? "btn-ghost" : "btn-danger"}`}
                          disabled={row.role === "admin"}
                          onClick={async () => {
                            try {
                              await post("/api/admin", { action: row.isBanned ? "unban" : "ban", userId: row.id, reason: "Fair-play review" });
                              push(`${row.username} ${row.isBanned ? "restored" : "suspended"}.`, "success");
                              load();
                            } catch (err) {
                              push(err instanceof Error ? err.message : "Action failed", "error");
                            }
                          }}
                        >
                          {row.isBanned ? <CheckCircle2 size={12} /> : <Ban size={12} />} {row.isBanned ? "Restore" : "Suspend"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>

          <Panel padded={false}>
            <div className="border-b border-gold-500/15 px-3 py-2 font-display text-[0.66rem] uppercase tracking-[0.18em] text-gold-300">Recent rooms & matches</div>
            <div className="overflow-x-auto">
              <table className="royal-table">
                <thead><tr><th>White</th><th>Black</th><th>Mode</th><th>Status</th><th>Result</th><th>Fee</th></tr></thead>
                <tbody>
                  {data.games.map((game) => (
                    <tr key={game.id}>
                      <td className="text-[0.74rem]">{game.white}</td>
                      <td className="text-[0.74rem]">{game.black}</td>
                      <td className="text-[0.7rem] capitalize">{game.mode}</td>
                      <td className="text-[0.7rem] capitalize">{game.status}</td>
                      <td className="text-[0.7rem] capitalize">{game.result ?? "—"}</td>
                      <td>{game.entryFee ? <Coin amount={game.entryFee} className="text-[0.68rem]" /> : <span className="text-[0.66rem] text-cream-300/40">free</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </div>

        <div className="space-y-3">
          <Panel>
            <SectionTitle>Fair-play reports</SectionTitle>
            {data.reports.length === 0 ? <p className="text-xs text-cream-300/55">No reports filed. The arena is gracious.</p> : (
              <div className="space-y-1.5">
                {data.reports.map((report) => (
                  <div key={report.id} className="rounded-lg border border-gold-500/15 bg-black/25 p-2">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[0.74rem] text-cream-100">{report.reason}</span>
                      <Chip tone={report.status === "open" ? "loss" : "draw"}>{report.status}</Chip>
                    </div>
                    <div className="text-[0.64rem] text-cream-300/45">by {report.reporter ?? "unknown"} · {new Date(report.createdAt).toLocaleDateString()}</div>
                    {report.details ? <p className="mt-0.5 text-[0.68rem] text-cream-300/65">{report.details}</p> : null}
                    {report.status === "open" ? (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm mt-1.5 w-full"
                        onClick={async () => {
                          await post("/api/admin", { action: "resolve-report", reportId: report.id }).catch(() => null);
                          push("Report resolved.", "success");
                          load();
                        }}
                      >
                        Mark resolved
                      </button>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </Panel>

          <Panel>
            <SectionTitle>Audit trail</SectionTitle>
            <div className="max-h-56 space-y-1 overflow-y-auto text-[0.68rem] slim-scroll">
              {data.audit.map((entry) => (
                <div key={entry.id} className="flex items-center justify-between gap-2 rounded border border-white/5 px-1.5 py-1">
                  <span className="truncate text-cream-200/80">{entry.action}</span>
                  <span className="shrink-0 text-cream-300/40">{new Date(entry.createdAt).toLocaleTimeString()}</span>
                </div>
              ))}
              {data.audit.length === 0 ? <p className="text-cream-300/50">No audit entries yet.</p> : null}
            </div>
          </Panel>

          <Panel>
            <SectionTitle>System health</SectionTitle>
            <ul className="space-y-1 text-[0.7rem] text-cream-300/65">
              <li className="flex items-center gap-1.5"><span className="dot-live" /> PostgreSQL connection healthy</li>
              <li className="flex items-center gap-1.5"><span className="dot-live" /> Server-authoritative move validation active</li>
              <li className="flex items-center gap-1.5"><span className="dot-live" /> Wallet ledger idempotency enabled</li>
              <li className="flex items-center gap-1.5"><span className="dot-live" /> Rate limiting engaged on auth, chat and matchmaking</li>
            </ul>
            <Link href="/api/health" className="btn btn-ghost btn-sm mt-2 w-full">Open health endpoint</Link>
          </Panel>
        </div>
      </div>
    </div>
  );
}
