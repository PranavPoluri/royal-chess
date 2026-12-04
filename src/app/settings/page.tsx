"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, Save, Volume2 } from "lucide-react";
import { useSession, useSettings, useToast } from "@/components/providers";
import ChessBoard from "@/components/board/ChessBoard";
import { Avatar, Chip, EmptyState, ErrorNotice, PageHeader, Panel, SectionTitle, Spinner } from "@/components/ui";
import { AVATARS, BOARD_THEMES } from "@/lib/game-config";
import { patch } from "@/lib/client-api";
import { playSound } from "@/lib/sound";

export default function SettingsPage() {
  const { user, loading, refresh, applyUser } = useSession();
  const { settings, updateSettings } = useSettings();
  const { push } = useToast();
  const [username, setUsername] = useState("");
  const [bio, setBio] = useState("");
  const [country, setCountry] = useState("");
  const [avatar, setAvatar] = useState("♔");
  const [avatarColor, setAvatarColor] = useState("#c9a227");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    setUsername(user.username);
    setBio(user.bio);
    setCountry(user.country);
    setAvatar(user.avatar);
    setAvatarColor(user.avatarColor);
  }, [user]);

  if (loading) return <Spinner label="Reading your preferences…" />;
  if (!user) {
    return (
      <div>
        <PageHeader eyebrow="Chamber of preferences" title="Settings" subtitle="Sign in to customise your profile, board and audio." />
        <EmptyState icon="⚙" title="No profile loaded" hint="Preferences follow your royal account across devices." action={<Link href="/login" className="btn btn-sm mt-2">Sign in</Link>} />
      </div>
    );
  }

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await patch<{ profile: { username: string; bio: string; country: string; avatar: string; avatarColor: string } }>("/api/profile", {
        username,
        bio,
        country,
        avatar,
        avatarColor,
      });
      applyUser(result.profile);
      await refresh();
      push("Royal profile updated.", "success");
      playSound("reward", settings.soundEnabled);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
      playSound("error", settings.soundEnabled);
    } finally {
      setBusy(false);
    }
  };

  const toggles: { key: "soundEnabled" | "animationsEnabled" | "showCoordinates" | "autoPromoteQueen" | "musicEnabled"; label: string; description: string }[] = [
    { key: "soundEnabled", label: "Board sounds", description: "Synthesised move, capture, check and victory sounds." },
    { key: "animationsEnabled", label: "Animations & particles", description: "Piece movement, capture bursts and screen shake." },
    { key: "showCoordinates", label: "Board coordinates", description: "Files and ranks on the board edge." },
    { key: "autoPromoteQueen", label: "Auto-queen promotion", description: "Skip the promotion chooser and always take a queen." },
    { key: "musicEnabled", label: "Ambient music", description: "Reserved for the cinematic arena soundtrack." },
  ];

  return (
    <div>
      <PageHeader eyebrow="Chamber of preferences" title="Settings" subtitle="Theme, audio, profile and privacy. Reduced-motion system settings are always respected." actions={<Chip>{user.rating} ELO</Chip>} />

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="space-y-3">
          <Panel>
            <SectionTitle>Royal profile</SectionTitle>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="username">Username</label>
                <input id="username" className="field" value={username} onChange={(e) => setUsername(e.target.value)} maxLength={20} />
              </div>
              <div>
                <label className="label" htmlFor="country">Country / realm</label>
                <input id="country" className="field" value={country} onChange={(e) => setCountry(e.target.value)} maxLength={40} placeholder="e.g. Scotland" />
              </div>
              <div className="sm:col-span-2">
                <label className="label" htmlFor="bio">Inscription</label>
                <textarea id="bio" className="field min-h-20 resize-y" value={bio} onChange={(e) => setBio(e.target.value)} maxLength={240} placeholder="Tell the arena who you are." />
              </div>
            </div>
            <div className="mt-3">
              <span className="label">Sigil</span>
              <div className="flex flex-wrap gap-1.5">
                {AVATARS.map((glyph) => (
                  <button
                    key={glyph}
                    type="button"
                    onClick={() => setAvatar(glyph)}
                    className={`grid h-9 w-9 place-items-center rounded-lg border text-lg transition ${avatar === glyph ? "border-gold-300 bg-gold-500/20" : "border-gold-500/20 bg-black/30 hover:border-gold-400/50"}`}
                    aria-label={`Choose ${glyph}`}
                  >
                    {glyph}
                  </button>
                ))}
              </div>
              <div className="mt-2 flex items-center gap-2">
                <span className="label !mb-0">Accent</span>
                {["#c9a227", "#e3c46a", "#a45b5b", "#7fa88a", "#8ea6c9", "#d9c7a0"].map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setAvatarColor(color)}
                    className={`h-6 w-6 rounded-full border-2 ${avatarColor === color ? "border-cream-100" : "border-transparent"}`}
                    style={{ background: color }}
                    aria-label={`Accent ${color}`}
                  />
                ))}
                <Avatar avatar={avatar} color={avatarColor} size={30} />
              </div>
            </div>
            {error ? <div className="mt-2"><ErrorNotice message={error} /></div> : null}
            <button type="button" className="btn mt-3" onClick={save} disabled={busy}><Save size={14} /> {busy ? "Saving…" : "Save profile"}</button>
          </Panel>

          <Panel>
            <SectionTitle>Board & pieces</SectionTitle>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {BOARD_THEMES.map((theme) => (
                <button
                  key={theme.id}
                  type="button"
                  onClick={() => {
                    void updateSettings({ boardTheme: theme.id });
                    playSound("click", settings.soundEnabled);
                  }}
                  className={`rounded-lg border p-1.5 text-left transition ${settings.boardTheme === theme.id ? "border-gold-300" : "border-gold-500/20 hover:border-gold-400/50"}`}
                >
                  <div className="flex h-9 overflow-hidden rounded">
                    <span className="flex-1" style={{ background: theme.light }} />
                    <span className="flex-1" style={{ background: theme.dark }} />
                    <span className="flex-1" style={{ background: theme.dark }} />
                    <span className="flex-1" style={{ background: theme.light }} />
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[0.68rem]">
                    {theme.name}
                    {settings.boardTheme === theme.id ? <Check size={11} className="text-gold-300" /> : null}
                  </div>
                </button>
              ))}
            </div>
            <div className="mt-3 space-y-1.5">
              {toggles.map((toggle) => (
                <label key={toggle.key} className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-gold-500/15 bg-black/25 px-2.5 py-2">
                  <span>
                    <span className="block text-[0.78rem] text-cream-100">{toggle.label}</span>
                    <span className="block text-[0.66rem] text-cream-300/50">{toggle.description}</span>
                  </span>
                  <input
                    type="checkbox"
                    className="h-5 w-9 cursor-pointer appearance-none rounded-full border border-gold-500/40 bg-black/60 transition checked:bg-gradient-to-b checked:from-gold-300 checked:to-gold-500"
                    checked={Boolean(settings[toggle.key])}
                    onChange={(e) => void updateSettings({ [toggle.key]: e.target.checked })}
                  />
                </label>
              ))}
            </div>
          </Panel>

          <Panel>
            <SectionTitle>Privacy & fair play</SectionTitle>
            <label className="flex items-center justify-between gap-3 rounded-lg border border-gold-500/15 bg-black/25 px-2.5 py-2">
              <span>
                <span className="block text-[0.78rem] text-cream-100">Allow friend requests</span>
                <span className="block text-[0.66rem] text-cream-300/50">When off, other players cannot add you.</span>
              </span>
              <input
                type="checkbox"
                className="h-5 w-9 cursor-pointer appearance-none rounded-full border border-gold-500/40 bg-black/60 transition checked:bg-gradient-to-b checked:from-gold-300 checked:to-gold-500"
                checked={user.allowFriendRequests}
                onChange={async (e) => {
                  applyUser({ allowFriendRequests: e.target.checked });
                  await patch("/api/profile", { allowFriendRequests: e.target.checked }).catch(() => null);
                }}
              />
            </label>
            <div className="mt-2 flex items-center gap-1.5 text-[0.68rem] text-cream-300/50">
              <Volume2 size={12} /> Sound and animation preferences are stored per device and on your account.
            </div>
          </Panel>
        </div>

        <div className="space-y-3">
          <Panel>
            <SectionTitle>Live preview</SectionTitle>
            <div className="mx-auto max-w-[20rem]">
              <ChessBoard fen="r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 6 5" movable="none" theme={settings.boardTheme} showCoordinates={settings.showCoordinates} ariaLabel="Theme preview board" />
            </div>
            <p className="mt-2 text-center text-[0.68rem] text-cream-300/50">Italian Game · {BOARD_THEMES.find((t) => t.id === settings.boardTheme)?.name}</p>
          </Panel>
          <Panel>
            <SectionTitle>Account</SectionTitle>
            <div className="space-y-1 text-[0.72rem] text-cream-300/65">
              <p>Email: <span className="text-cream-200">{user.email ?? "managed by Google"}</span></p>
              <p>Player ID: <span className="font-mono text-[0.66rem] text-cream-300/50">{user.id.slice(0, 18)}…</span></p>
              <p>Member since: {new Date(user.createdAt).toLocaleDateString()}</p>
              <p>Role: {user.role}</p>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Link href={`/profile/${user.username}`} className="btn btn-ghost btn-sm">View profile</Link>
              {user.role === "admin" ? <Link href="/admin" className="btn btn-ghost btn-sm">Admin chamber</Link> : null}
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
