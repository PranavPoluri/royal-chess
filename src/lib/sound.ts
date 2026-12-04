"use client";

type SoundKind = "move" | "capture" | "check" | "castle" | "promote" | "checkmate" | "win" | "loss" | "click" | "reward" | "error";

let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    if (!ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      ctx = new Ctor();
    }
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq: number, duration: number, type: OscillatorType, gainValue: number, delay = 0, sweepTo?: number) {
  const ac = audio();
  if (!ac) return;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ac.currentTime + delay);
  if (sweepTo) osc.frequency.exponentialRampToValueAtTime(sweepTo, ac.currentTime + delay + duration);
  gain.gain.setValueAtTime(0.0001, ac.currentTime + delay);
  gain.gain.exponentialRampToValueAtTime(gainValue, ac.currentTime + delay + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + delay + duration);
  osc.connect(gain).connect(ac.destination);
  osc.start(ac.currentTime + delay);
  osc.stop(ac.currentTime + delay + duration + 0.02);
}

export function playSound(kind: SoundKind, enabled = true) {
  if (!enabled || typeof window === "undefined") return;
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  switch (kind) {
    case "move":
      tone(210, 0.09, "triangle", 0.16, 0, 140);
      break;
    case "capture":
      tone(150, 0.13, "square", 0.13, 0, 80);
      tone(320, 0.06, "triangle", 0.1, 0.01);
      break;
    case "check":
      tone(760, 0.16, "sine", 0.16);
      tone(1010, 0.18, "sine", 0.11, 0.08);
      break;
    case "castle":
      tone(180, 0.1, "triangle", 0.15);
      tone(260, 0.12, "triangle", 0.13, 0.08);
      break;
    case "promote":
      [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.16, "sine", 0.13, i * 0.06));
      break;
    case "checkmate":
      [392, 523, 659, 880].forEach((f, i) => tone(f, 0.22, "sine", 0.16, i * 0.08));
      break;
    case "win":
      [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.2, "triangle", 0.15, i * 0.07));
      break;
    case "loss":
      [440, 370, 294, 220].forEach((f, i) => tone(f, 0.26, "triangle", 0.14, i * 0.1));
      break;
    case "reward":
      [784, 988, 1174, 1568].forEach((f, i) => tone(f, 0.2, "sine", 0.14, i * 0.05));
      break;
    case "error":
      tone(160, 0.2, "sawtooth", 0.09);
      break;
    case "click":
      if (!reduced) tone(520, 0.05, "triangle", 0.07);
      break;
    default:
      break;
  }
}

export function vibrate(pattern: number | number[]) {
  if (typeof navigator !== "undefined" && "vibrate" in navigator) {
    try {
      navigator.vibrate(pattern);
    } catch {
      /* ignore */
    }
  }
}
