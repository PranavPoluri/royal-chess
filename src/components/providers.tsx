"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api, patch, post } from "@/lib/client-api";
import type { PublicUser } from "@/lib/auth";

type NotificationItem = {
  id: string;
  title: string;
  body: string;
  type: string;
  href: string | null;
  isRead: boolean;
  createdAt: string;
};

type SessionValue = {
  user: PublicUser | null;
  balance: number;
  unread: number;
  notifications: NotificationItem[];
  loading: boolean;
  sessionReady: boolean;
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
  setBalance: (n: number) => void;
  applyUser: (u: Partial<PublicUser>) => void;
};

const SessionContext = createContext<SessionValue | null>(null);

const LOCAL_SETTINGS_KEY = "royal-chess-settings-v1";

export type LocalSettings = {
  boardTheme: string;
  soundEnabled: boolean;
  animationsEnabled: boolean;
  showCoordinates: boolean;
  autoPromoteQueen: boolean;
  musicEnabled: boolean;
};

const defaults: LocalSettings = {
  boardTheme: "royal-walnut",
  soundEnabled: true,
  animationsEnabled: true,
  showCoordinates: true,
  autoPromoteQueen: false,
  musicEnabled: false,
};

type SettingsValue = {
  settings: LocalSettings;
  updateSettings: (partial: Partial<LocalSettings>) => Promise<void>;
};

const SettingsContext = createContext<SettingsValue | null>(null);

type Toast = { id: number; message: string; kind: "success" | "error" | "info" };
type ToastValue = { push: (message: string, kind?: Toast["kind"]) => void };
const ToastContext = createContext<ToastValue | null>(null);

export function AppProviders({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [balance, setBalance] = useState(0);
  const [unread, setUnread] = useState(0);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState<LocalSettings>(defaults);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastId = useRef(0);

  const refresh = useCallback(async () => {
    try {
      const data = await api<{ user: PublicUser | null; unread: number; notifications: NotificationItem[] }>("/api/auth/me");
      setUser(data.user);
      setUnread(data.unread);
      setNotifications(data.notifications ?? []);
      if (data.user?.balance !== undefined) setBalance(data.user.balance);
      if (data.user) {
        setSettings((prev) => ({
          ...prev,
          boardTheme: data.user?.boardTheme ?? prev.boardTheme,
          soundEnabled: data.user?.soundEnabled ?? prev.soundEnabled,
          animationsEnabled: data.user?.animationsEnabled ?? prev.animationsEnabled,
          showCoordinates: data.user?.showCoordinates ?? prev.showCoordinates,
          autoPromoteQueen: data.user?.autoPromoteQueen ?? prev.autoPromoteQueen,
          musicEnabled: data.user?.musicEnabled ?? prev.musicEnabled,
        }));
      }
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(LOCAL_SETTINGS_KEY);
      if (raw) setSettings({ ...defaults, ...(JSON.parse(raw) as Partial<LocalSettings>) });
    } catch {
      /* ignore */
    }
    void refresh();
  }, [refresh]);

  const logout = useCallback(async () => {
    await post("/api/auth/logout").catch(() => null);
    setUser(null);
    setBalance(0);
    setNotifications([]);
    setUnread(0);
  }, []);

  const push = useCallback((message: string, kind: Toast["kind"] = "info") => {
    toastId.current += 1;
    const id = toastId.current;
    setToasts((prev) => [...prev.slice(-3), { id, message, kind }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 4200);
  }, []);

  const updateSettings = useCallback(
    async (partial: Partial<LocalSettings>) => {
      setSettings((prev) => {
        const next = { ...prev, ...partial };
        try {
          localStorage.setItem(LOCAL_SETTINGS_KEY, JSON.stringify(next));
        } catch {
          /* ignore */
        }
        return next;
      });
      if (user) {
        await patch("/api/profile", partial).catch(() => null);
      }
    },
    [user],
  );

  const applyUser = useCallback((partial: Partial<PublicUser>) => {
    setUser((prev) => (prev ? { ...prev, ...partial } : prev));
  }, []);

  const sessionValue = useMemo<SessionValue>(
    () => ({ user, balance, unread, notifications, loading, sessionReady: !loading, refresh, logout, setBalance, applyUser }),
    [user, balance, unread, notifications, loading, refresh, logout, applyUser],
  );
  const settingsValue = useMemo<SettingsValue>(() => ({ settings, updateSettings }), [settings, updateSettings]);
  const toastValue = useMemo<ToastValue>(() => ({ push }), [push]);

  return (
    <SessionContext.Provider value={sessionValue}>
      <SettingsContext.Provider value={settingsValue}>
        <ToastContext.Provider value={toastValue}>
          {children}
          <div className="fixed bottom-4 right-4 z-[100] flex w-[min(92vw,22rem)] flex-col gap-2" aria-live="polite">
            {toasts.map((toast) => (
              <div
                key={toast.id}
                className="panel rise-in px-3.5 py-2.5 text-sm shadow-xl"
                style={{
                  borderColor:
                    toast.kind === "error" ? "rgba(220,110,100,.55)" : toast.kind === "success" ? "rgba(90,200,140,.5)" : undefined,
                }}
              >
                <span className="mr-2">{toast.kind === "error" ? "⚠" : toast.kind === "success" ? "✓" : "♔"}</span>
                {toast.message}
              </div>
            ))}
          </div>
        </ToastContext.Provider>
      </SettingsContext.Provider>
    </SessionContext.Provider>
  );
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error("useSession must be used inside AppProviders");
  return value;
}

export function useSettings(): SettingsValue {
  const value = useContext(SettingsContext);
  if (!value) throw new Error("useSettings must be used inside AppProviders");
  return value;
}

export function useToast(): ToastValue {
  const value = useContext(ToastContext);
  if (!value) throw new Error("useToast must be used inside AppProviders");
  return value;
}
