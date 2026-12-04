"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Crown, Eye, EyeOff, Mail, ShieldCheck } from "lucide-react";
import { useSession } from "@/components/providers";
import { Panel } from "@/components/ui";
import { playSound } from "@/lib/sound";
import { post } from "@/lib/client-api";

export default function AuthForms({ mode }: { mode: "login" | "register" }) {
  const router = useRouter();
  const params = useSearchParams();
  const { refresh } = useSession();
  const [identifier, setIdentifier] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [recover, setRecover] = useState(false);

  useEffect(() => {
    const err = params.get("error");
    if (err === "google_unconfigured") setError("Google sign-in needs GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET configured on the server. Email registration works now.");
    if (err === "google_denied") setError("Google sign-in was cancelled.");
    if (err === "suspended") setError("This account is suspended pending a fair-play review.");
  }, [params]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      if (recover) {
        const data = await post<{ message: string }>("/api/auth/recover", { email });
        setNotice(data.message);
        return;
      }
      if (mode === "register") {
        await post("/api/auth/register", { username, email, password });
      } else {
        await post("/api/auth/login", { email: identifier, password });
      }
      await refresh();
      playSound("win");
      router.push("/play");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      playSound("error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto grid max-w-5xl gap-4 py-4 lg:grid-cols-[1.05fr_0.95fr] lg:items-center">
      <div className="relative hidden overflow-hidden rounded-2xl border border-gold-500/25 p-6 lg:block" style={{ background: "radial-gradient(circle at 20% 0%, rgba(201,162,39,.18), transparent 60%), linear-gradient(160deg,#2a1a10,#120b07)" }}>
        <div className="hero-glow" />
        <span className="eyebrow">The Global Chess Arena</span>
        <h1 className="mt-2 font-display text-3xl leading-tight text-cream-100">
          Think like a king.<br /><span className="gold-text">Play like a legend.</span>
        </h1>
        <p className="mt-3 max-w-sm text-sm leading-relaxed text-cream-300/80">
          A royal profile, a persistent rating, nine coin chambers and an engine that never flinches. Your seat at the table is waiting.
        </p>
        <div className="mt-6 grid grid-cols-2 gap-2">
          {[
            { icon: <Crown size={15} />, title: "Ranked arena", text: "Server-validated play with ELO history." },
            { icon: <ShieldCheck size={15} />, title: "Fair play", text: "Every move audited, every reward settled once." },
            { icon: "♛", title: "Coin chambers", text: "Nine entry rooms from 100 to 50,000." },
            { icon: "♞", title: "Royal Academy", text: "Lessons, openings and verified traps." },
          ].map((item) => (
            <div key={item.title} className="panel-inset p-2.5">
              <div className="mb-1 text-gold-300">{item.icon}</div>
              <div className="font-display text-[0.72rem] uppercase tracking-[0.12em] text-cream-100">{item.title}</div>
              <div className="text-[0.68rem] leading-snug text-cream-300/60">{item.text}</div>
            </div>
          ))}
        </div>
        <div className="mt-5 flex items-center gap-3">
          <div className="flex -space-x-2">
            {["♔", "♕", "♖", "♘"].map((glyph) => (
              <span key={glyph} className="grid h-8 w-8 place-items-center rounded-full border border-gold-500/40 bg-black/60 text-sm text-gold-200">{glyph}</span>
            ))}
          </div>
          <span className="text-[0.68rem] text-cream-300/60">Registered players persist their rating, coins and history across every device.</span>
        </div>
      </div>

      <Panel className="w-full">
        <div className="mb-4 text-center">
          <div className="mx-auto mb-2 grid h-11 w-11 place-items-center rounded-xl border border-gold-500/40 bg-gradient-to-b from-gold-500/20 to-transparent">
            <Crown size={20} className="text-gold-300" />
          </div>
          <h1 className="font-display text-xl text-cream-100">{recover ? "Recover your seat" : mode === "login" ? "Return to the arena" : "Claim your crown"}</h1>
          <p className="mt-1 text-xs text-cream-300/65">
            {recover ? "Enter your registered email address." : mode === "login" ? "Sign in to continue your royal campaign." : "Create a persistent royal player profile."}
          </p>
        </div>

        <a href="/api/auth/google-start" className="btn btn-ghost w-full normal-case tracking-normal">
          <GoogleMark /> Continue with Google
        </a>
        <div className="my-3 flex items-center gap-2 text-[0.62rem] uppercase tracking-[0.2em] text-cream-300/40">
          <span className="h-px flex-1 bg-gold-500/20" /> or use email <span className="h-px flex-1 bg-gold-500/20" />
        </div>

        <form className="space-y-2.5" onSubmit={submit}>
          {mode === "register" && !recover ? (
            <div>
              <label className="label" htmlFor="username">Username</label>
              <input id="username" className="field" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="RoyalPlayer" autoComplete="username" required minLength={3} maxLength={20} />
            </div>
          ) : null}
          <div>
            <label className="label" htmlFor="email">{mode === "login" && !recover ? "Email or username" : "Email address"}</label>
            <div className="relative">
              <input
                id="email"
                className="field pl-9"
                value={mode === "login" && !recover ? identifier : email}
                onChange={(e) => (mode === "login" && !recover ? setIdentifier(e.target.value) : setEmail(e.target.value))}
                placeholder="you@example.com"
                autoComplete="email"
                required
              />
              <Mail size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gold-400/70" />
            </div>
          </div>
          {!recover ? (
            <div>
              <label className="label" htmlFor="password">Password</label>
              <div className="relative">
                <input
                  id="password"
                  className="field pr-10"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  required
                  minLength={8}
                />
                <button type="button" className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-cream-300/60" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? "Hide password" : "Show password"}>
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
              {mode === "register" ? <p className="mt-1 text-[0.66rem] text-cream-300/45">Minimum 8 characters with a letter and a number. Stored as a salted scrypt hash — never plain text.</p> : null}
            </div>
          ) : null}

          {error ? <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">{error}</div> : null}
          {notice ? <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">{notice}</div> : null}

          <button type="submit" className="btn w-full" disabled={busy}>
            {busy ? "Please wait…" : recover ? "Send recovery request" : mode === "login" ? "Sign in" : "Create my profile"}
          </button>
        </form>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[0.72rem] text-cream-300/65">
          {mode === "login" ? (
            <>
              <button type="button" className="underline decoration-gold-500/40 hover:text-gold-300" onClick={() => { setRecover((r) => !r); setError(null); setNotice(null); }}>
                {recover ? "Back to sign in" : "Forgot password?"}
              </button>
              <span>New here? <Link href="/register" className="text-gold-300 underline">Claim a crown</Link></span>
            </>
          ) : (
            <span>Already sworn in? <Link href="/login" className="text-gold-300 underline">Sign in</Link></span>
          )}
        </div>
        <p className="mt-3 text-center text-[0.62rem] leading-snug text-cream-300/40">
          By entering you agree to fair play. Coins are virtual entertainment points with no monetary value.
        </p>
      </Panel>
    </div>
  );
}

function GoogleMark() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden>
      <path fill="#4285F4" d="M23.5 12.3c0-.9-.1-1.5-.2-2.2H12v4.2h6.5c-.1 1.1-.8 2.7-2.4 3.8l-.1.1 3.5 2.7c2-1.9 3.9-4.7 3.9-8.6z" />
      <path fill="#34A853" d="M12 24c3.2 0 5.9-1.1 7.9-2.9l-3.7-2.9c-1 .7-2.3 1.2-4.2 1.2-3 0-5.6-2-6.5-4.8l-.1.1-3.7 2.8C3.7 21.3 7.6 24 12 24z" />
      <path fill="#FBBC05" d="M5.5 14.6c-.2-.7-.4-1.5-.4-2.6 0-1.1.1-1.9.4-2.6V9.3L1.7 6.5C.6 8.1 0 10 0 12s.6 3.9 1.7 5.5l3.8-2.9z" />
      <path fill="#EA4335" d="M12 4.7c2.2 0 3.7.9 4.5 1.7l3.3-3.2C17.9 1.2 15.2 0 12 0 7.6 0 3.7 2.7 1.7 6.5l3.8 2.9C6.4 6.7 9 4.7 12 4.7z" />
    </svg>
  );
}
