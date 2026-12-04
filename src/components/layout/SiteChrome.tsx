"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Bell,
  BookOpen,
  Castle,
  ChevronDown,
  Coins,
  Crown,
  Gamepad2,
  History,
  Home,
  LogOut,
  Menu,
  Settings,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  User,
  Wallet,
  X,
} from "lucide-react";
import { useSession, useSettings } from "@/components/providers";
import { Avatar, Coin, Progress } from "@/components/ui";
import { rankForRating, nextRank } from "@/lib/game-config";
import { playSound } from "@/lib/sound";

const NAV = [
  { href: "/", label: "Home", icon: Home },
  { href: "/play", label: "Play", icon: Swords },
  { href: "/gauntlet", label: "Gauntlet", icon: Gamepad2 },
  { href: "/academy", label: "Academy", icon: BookOpen },
  { href: "/openings", label: "Openings", icon: Sparkles },
  { href: "/leaderboards", label: "Ranks", icon: Trophy },
  { href: "/history", label: "History", icon: History },
];

const MOBILE_NAV = [
  { href: "/", label: "Home", icon: Home },
  { href: "/play", label: "Play", icon: Swords },
  { href: "/gauntlet", label: "Arcade", icon: Gamepad2 },
  { href: "/leaderboards", label: "Ranks", icon: Trophy },
];

export default function SiteChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, balance, unread, notifications, logout, refresh, loading } = useSession();
  const { settings } = useSettings();
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const rank = rankForRating(user?.rating ?? 1200);
  const upcoming = nextRank(user?.rating ?? 1200);

  useEffect(() => {
    setMobileOpen(false);
    setMenuOpen(false);
    setBellOpen(false);
  }, [pathname]);

  const markRead = async () => {
    if (!unread) return;
    await fetch("/api/auth/notifications-read", { method: "PATCH" }).catch(() => null);
    await refresh();
  };

  const active = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-50 border-b border-gold-500/20 bg-[#120b07]/92 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-[1360px] items-center gap-2 px-3 sm:px-5">
          <Link href="/" className="group flex shrink-0 items-center gap-2.5" onClick={() => playSound("click", settings.soundEnabled)}>
            <span className="relative grid h-10 w-10 place-items-center rounded-xl border border-gold-500/50 bg-gradient-to-b from-[#3a2617] to-[#170e08] shadow-[0_2px_12px_rgba(201,162,39,.25)]">
              <Crown size={21} className="text-gold-300" />
            </span>
            <span className="hidden leading-none sm:block">
              <span className="block font-display text-[0.98rem] font-bold tracking-[0.16em] text-cream-100">ROYAL</span>
              <span className="block font-display text-[0.62rem] tracking-[0.42em] text-gold-400">CHESS</span>
            </span>
          </Link>

          <nav className="ml-2 hidden items-center gap-0.5 lg:flex">
            {NAV.map((item) => (
              <Link key={item.href} href={item.href} className={`nav-link ${active(item.href) ? "active" : ""}`}>
                <item.icon size={14} />
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
            <Link href="/wallet" className="hidden items-center gap-1.5 rounded-lg border border-gold-500/30 bg-black/35 px-2.5 py-1.5 text-xs sm:flex" aria-label="Coin wallet">
              <Coins size={14} className="text-gold-300" />
              <Coin amount={balance} className="text-gold-200" />
            </Link>

            <div className="relative">
              <button
                type="button"
                className="icon-btn relative"
                aria-label="Notifications"
                onClick={() => {
                  setBellOpen((v) => !v);
                  void markRead();
                }}
              >
                <Bell size={16} />
                {unread > 0 ? (
                  <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-gradient-to-b from-[#e9cf82] to-[#a07d1c] px-1 text-[0.6rem] font-bold text-ink-900">
                    {unread > 9 ? "9+" : unread}
                  </span>
                ) : null}
              </button>
              {bellOpen ? (
                <div className="panel fade-in absolute right-0 top-12 z-50 w-[min(88vw,20rem)] p-2">
                  <div className="px-2 pb-1.5 pt-1 font-display text-[0.62rem] uppercase tracking-[0.2em] text-gold-300">Arena notices</div>
                  {notifications.length === 0 ? (
                    <p className="px-2 pb-2 text-sm text-cream-300/60">No notices yet. Your victories will arrive here.</p>
                  ) : (
                    <div className="max-h-72 space-y-1 overflow-y-auto slim-scroll">
                      {notifications.map((n) => (
                        <Link
                          key={n.id}
                          href={n.href ?? "/"}
                          className="block rounded-lg px-2 py-1.5 hover:bg-gold-500/10"
                          onClick={() => setBellOpen(false)}
                        >
                          <div className="flex items-center gap-2 text-[0.78rem] font-semibold text-cream-100">
                            {n.type === "achievement" ? <Trophy size={12} className="text-gold-300" /> : n.type === "reward" ? <Coins size={12} className="text-gold-300" /> : <Castle size={12} className="text-gold-300" />}
                            {n.title}
                          </div>
                          <div className="text-[0.72rem] text-cream-300/65">{n.body}</div>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              ) : null}
            </div>

            {loading ? (
              <div className="h-9 w-24 animate-pulse rounded-lg bg-white/5" />
            ) : user ? (
              <div className="relative">
                <button type="button" className="btn btn-ghost !gap-2 !px-2 !py-1.5" onClick={() => setMenuOpen((v) => !v)} aria-label="Profile menu">
                  <Avatar avatar={user.avatar} color={user.avatarColor} size={28} />
                  <span className="hidden max-w-[7.5rem] truncate text-[0.72rem] normal-case tracking-normal sm:block">{user.username}</span>
                  <ChevronDown size={13} className="opacity-70" />
                </button>
                {menuOpen ? (
                  <div className="panel fade-in absolute right-0 top-12 z-50 w-[min(90vw,18rem)] overflow-hidden">
                    <div className="border-b border-gold-500/20 bg-gradient-to-b from-gold-500/10 to-transparent p-3">
                      <div className="flex items-center gap-2.5">
                        <Avatar avatar={user.avatar} color={user.avatarColor} size={40} />
                        <div className="min-w-0">
                          <div className="truncate font-display text-sm text-cream-100">{user.username}</div>
                          <div className="flex items-center gap-1.5 text-[0.68rem] text-gold-300">
                            <span>{rank.glyph} {rank.name}</span>
                            <span className="text-cream-300/40">·</span>
                            <span>{user.rating} ELO</span>
                          </div>
                        </div>
                      </div>
                      <div className="mt-2.5">
                        <Progress value={upcoming ? ((user.rating - rank.min) / Math.max(1, upcoming.min - rank.min)) * 100 : 100} />
                        <div className="mt-1 text-[0.62rem] uppercase tracking-[0.14em] text-cream-300/60">
                          {upcoming ? `${upcoming.min - user.rating} ELO to ${upcoming.name}` : "Highest order reached"}
                        </div>
                      </div>
                    </div>
                    <div className="p-1.5">
                      {[
                        { href: `/profile/${user.username}`, label: "My profile", icon: User },
                        { href: "/wallet", label: "Coin wallet", icon: Wallet },
                        { href: "/achievements", label: "Achievements", icon: Trophy },
                        { href: "/settings", label: "Settings", icon: Settings },
                        ...(user.role === "admin" ? [{ href: "/admin", label: "Admin chamber", icon: Shield }] : []),
                      ].map((item) => (
                        <Link key={item.href} href={item.href} className="side-link">
                          <item.icon size={14} /> {item.label}
                        </Link>
                      ))}
                      <button
                        type="button"
                        className="side-link w-full text-left text-[#f3bcb6]"
                        onClick={async () => {
                          await logout();
                          router.push("/");
                        }}
                      >
                        <LogOut size={14} /> Sign out
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                <Link href="/login" className="btn btn-ghost btn-sm">
                  Sign in
                </Link>
                <Link href="/register" className="btn btn-sm hidden sm:inline-flex">
                  Join
                </Link>
              </div>
            )}

            <button type="button" className="icon-btn lg:hidden" aria-label="Menu" onClick={() => setMobileOpen((v) => !v)}>
              {mobileOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>

        {mobileOpen ? (
          <div className="border-t border-gold-500/20 bg-[#150d08] px-3 py-2 lg:hidden">
            <div className="grid grid-cols-2 gap-1.5">
              {NAV.concat([
                { href: "/achievements", label: "Achievements", icon: Trophy },
                { href: "/wallet", label: "Wallet", icon: Wallet },
                { href: "/settings", label: "Settings", icon: Settings },
                ...(user ? [{ href: `/profile/${user.username}`, label: "Profile", icon: User }] : [{ href: "/login", label: "Sign in", icon: User }]),
              ]).map((item) => (
                <Link key={item.href} href={item.href} className={`side-link ${active(item.href) ? "active" : ""}`}>
                  <item.icon size={15} /> {item.label}
                </Link>
              ))}
            </div>
          </div>
        ) : null}
      </header>

      <main className="mx-auto w-full max-w-[1360px] flex-1 px-3 pb-24 pt-4 sm:px-5 sm:pt-6 lg:pb-10">{children}</main>

      <footer className="mt-6 hidden border-t border-gold-500/15 px-5 py-5 text-center text-[0.72rem] text-cream-300/45 lg:block">
        <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
          <span>ROYAL CHESS · Think Like a King. Play Like a Legend.</span>
          <span aria-hidden>·</span>
          <a href="/royal-chess-source.zip" className="text-gold-300/80 underline decoration-gold-500/40 hover:text-gold-200" download>
            Download complete source (.zip)
          </a>
          <span aria-hidden>·</span>
          <span>Coins are virtual entertainment points with no cash value.</span>
        </div>
      </footer>

      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-gold-500/25 bg-[#120b07]/96 backdrop-blur-lg lg:hidden" aria-label="Mobile navigation">
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {MOBILE_NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center gap-1 py-2.5 text-[0.6rem] font-semibold uppercase tracking-[0.1em] ${
                active(item.href) ? "text-gold-300" : "text-cream-300/60"
              }`}
            >
              <item.icon size={18} />
              {item.label}
            </Link>
          ))}
          <Link href="/wallet" className={`flex flex-col items-center gap-1 py-2.5 text-[0.6rem] font-semibold uppercase tracking-[0.1em] ${active("/wallet") ? "text-gold-300" : "text-cream-300/60"}`}>
            <Coins size={18} />
            <span className="tabular-nums">{balance > 9999 ? `${Math.round(balance / 1000)}k` : balance}</span>
          </Link>
        </div>
      </nav>
    </div>
  );
}
