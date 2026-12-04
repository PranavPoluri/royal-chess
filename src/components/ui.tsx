"use client";

import { useEffect, useState, type ReactNode } from "react";
import { X } from "lucide-react";

export function Panel({ children, className = "", padded = true }: { children: ReactNode; className?: string; padded?: boolean }) {
  return <div className={`panel ${padded ? "p-4 sm:p-5" : ""} ${className}`}>{children}</div>;
}

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  actions,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:mb-6 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow ? <div className="eyebrow mb-1.5">{eyebrow}</div> : null}
        <h1 className="font-display text-2xl leading-tight text-cream-100 sm:text-3xl md:text-[2rem]">
          <span className="gold-text">{title}</span>
        </h1>
        {subtitle ? <p className="mt-1.5 max-w-2xl text-sm text-cream-300/80">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="font-display text-[0.82rem] uppercase tracking-[0.2em] text-gold-300">{children}</h2>
      {right}
    </div>
  );
}

export function Chip({ children, tone = "gold" }: { children: ReactNode; tone?: "gold" | "win" | "loss" | "draw" | "live" }) {
  const map = { gold: "", win: "chip-win", loss: "chip-loss", draw: "chip-draw", live: "chip-live" } as const;
  return <span className={`chip ${map[tone]}`}>{tone === "live" ? <span className="dot-live" /> : null}{children}</span>;
}

export function StatCard({ label, value, sub, glyph }: { label: string; value: ReactNode; sub?: ReactNode; glyph?: ReactNode }) {
  return (
    <div className="panel-soft relative overflow-hidden p-3.5">
      {glyph ? <div className="pointer-events-none absolute -right-1 -top-2 text-4xl opacity-15">{glyph}</div> : null}
      <div className="stat-label">{label}</div>
      <div className="stat-value mt-1">{value}</div>
      {sub ? <div className="mt-0.5 text-[0.7rem] text-cream-300/65">{sub}</div> : null}
    </div>
  );
}

export function Progress({ value, className = "" }: { value: number; className?: string }) {
  return (
    <div className={`progress-track ${className}`} role="progressbar" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100}>
      <div className="progress-fill" style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

export function Avatar({ avatar, color, size = 40, ring = true }: { avatar: string; color?: string; size?: number; ring?: boolean }) {
  return (
    <span
      className="inline-grid shrink-0 place-items-center rounded-full font-display"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.52,
        color: color ?? "#f0dc9d",
        background: "radial-gradient(circle at 32% 26%, rgba(255,240,200,.2), rgba(20,12,7,.95))",
        border: ring ? `1px solid ${color ?? "#c9a227"}66` : undefined,
        boxShadow: "inset 0 1px 0 rgba(255,240,200,.18)",
      }}
      aria-hidden
    >
      {avatar}
    </span>
  );
}

export function EmptyState({ icon = "♔", title, hint, action }: { icon?: string; title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="panel-inset flex flex-col items-center gap-2 px-4 py-8 text-center">
      <div className="text-3xl opacity-60">{icon}</div>
      <div className="font-display text-sm uppercase tracking-[0.18em] text-gold-300">{title}</div>
      {hint ? <p className="max-w-sm text-sm text-cream-300/70">{hint}</p> : null}
      {action}
    </div>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 py-8 text-sm text-cream-300/80">
      <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-gold-500/40 border-t-gold-400" />
      {label ?? "Summoning the board…"}
    </div>
  );
}

export function ErrorNotice({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="panel-soft flex flex-wrap items-center justify-between gap-3 border-red-500/30 p-3 text-sm text-red-200">
      <span>⚠ {message}</span>
      {onRetry ? (
        <button className="btn btn-ghost btn-sm" onClick={onRetry} type="button">
          Retry
        </button>
      ) : null}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  width = "34rem",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  width?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label={title}>
      <div className="panel rise-in w-full overflow-hidden" style={{ maxWidth: width }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-gold-500/20 px-4 py-3">
          <h3 className="font-display text-sm uppercase tracking-[0.18em] text-gold-300">{title}</h3>
          <button className="icon-btn !h-8 !w-8" onClick={onClose} aria-label="Close" type="button">
            <X size={15} />
          </button>
        </div>
        <div className="max-h-[70vh] overflow-y-auto p-4 slim-scroll">{children}</div>
        {footer ? <div className="flex flex-wrap justify-end gap-2 border-t border-gold-500/20 px-4 py-3">{footer}</div> : null}
      </div>
    </div>
  );
}

export function Tabs<T extends string>({ tabs, active, onChange }: { tabs: { id: T; label: string }[]; active: T; onChange: (id: T) => void }) {
  return (
    <div className="inline-flex flex-wrap gap-1 rounded-xl border border-gold-500/20 bg-black/30 p-1">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          onClick={() => onChange(tab.id)}
          className={`rounded-lg px-3 py-1.5 font-display text-[0.66rem] uppercase tracking-[0.14em] transition ${
            active === tab.id ? "bg-gradient-to-b from-gold-300 to-gold-500 text-ink-900" : "text-cream-300/75 hover:text-gold-300"
          }`}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}

export function CopyButton({ value, label = "Copy link", className = "btn btn-ghost btn-sm" }: { value: string; label?: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={className}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1800);
        } catch {
          setCopied(false);
        }
      }}
    >
      {copied ? "✓ Copied" : label}
    </button>
  );
}

export function Coin({ amount, className = "" }: { amount: number; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 font-semibold tabular-nums ${className}`}>
      <span className="inline-grid h-[1.05em] w-[1.05em] place-items-center rounded-full border border-gold-300/70 bg-gradient-to-b from-gold-300 to-gold-600 text-[0.62em] text-ink-900">
        ♛
      </span>
      {amount.toLocaleString()}
    </span>
  );
}

export function RankBadge({ name, glyph, color }: { name: string; glyph: string; color: string }) {
  return (
    <span className="chip" style={{ borderColor: `${color}66`, color, background: `${color}14` }}>
      <span aria-hidden>{glyph}</span>
      {name}
    </span>
  );
}

export function ResultChip({ result, side }: { result: string | null; side?: "white" | "black" | null }) {
  if (!result) return <Chip tone="draw">n/a</Chip>;
  if (result === "draw") return <Chip tone="draw">Draw</Chip>;
  if (!side) return <Chip tone="win">{result === "white" ? "1-0" : "0-1"}</Chip>;
  return result === side ? <Chip tone="win">Win</Chip> : <Chip tone="loss">Loss</Chip>;
}
