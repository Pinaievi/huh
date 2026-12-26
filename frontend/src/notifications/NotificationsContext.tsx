import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { listNotifications, markAllNotificationsRead, markNotificationRead } from "../api/notifications";
import type { AppNotification } from "../api/notifications";
import { useAuth } from "../auth/AuthContext";
import { isOwnAction, unreadCount } from "../lib/notifications";

const REFRESH_MS = 60_000;

interface NotificationsValue {
  /** What the person sees: notifications about their own actions are left out. */
  items: AppNotification[];
  unread: number;
  /** True until the first answer (or failure) arrives. */
  loading: boolean;
  error: string | null;
  refresh(): Promise<void>;
  markRead(id: number): Promise<void>;
  markAllRead(): Promise<void>;
}

const NotificationsContext = createContext<NotificationsValue | null>(null);

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { status, user } = useAuth();
  const userId = status === "authenticated" ? (user?.id ?? null) : null;
  const [items, setItems] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(0);

  const refresh = useCallback(async () => {
    if (userId === null) return;
    const ticket = ++latest.current;
    try {
      const next = await listNotifications();
      if (ticket !== latest.current) return;
      setItems(next);
      setError(null);
    } catch {
      if (ticket === latest.current) setError("Could not load notifications.");
    } finally {
      if (ticket === latest.current) setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    latest.current += 1;
    setItems([]);
    setError(null);
    setLoading(userId !== null);
    if (userId === null) return;

    void refresh();
    const timer = window.setInterval(() => void refresh(), REFRESH_MS);
    const onFocus = () => void refresh();
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [userId, refresh]);

  const markRead = useCallback(
    async (id: number) => {
      const now = new Date().toISOString();
      setItems((current) => current.map((item) => (item.id === id && item.readAt === null ? { ...item, readAt: now } : item)));
      try {
        await markNotificationRead(id);
      } catch {
        setError("Could not mark the notification as read.");
        await refresh();
      }
    },
    [refresh],
  );

  const markAllRead = useCallback(async () => {
    const now = new Date().toISOString();
    setItems((current) => current.map((item) => (item.readAt === null ? { ...item, readAt: now } : item)));
    try {
      await markAllNotificationsRead();
    } catch {
      setError("Could not mark the notifications as read.");
      await refresh();
    }
  }, [refresh]);

  // Telling people what they did themselves (assigning a task to themselves) is noise.
  // The records stay on the server; they are only hidden here, and marking all as read still covers them.
  const visible = useMemo(() => items.filter((item) => !isOwnAction(item, userId)), [items, userId]);

  const value = useMemo<NotificationsValue>(
    () => ({ items: visible, unread: unreadCount(visible), loading, error, refresh, markRead, markAllRead }),
    [visible, loading, error, refresh, markRead, markAllRead],
  );

  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}

export function useNotifications(): NotificationsValue {
  const value = useContext(NotificationsContext);
  if (!value) throw new Error("useNotifications must be used inside <NotificationsProvider>");
  return value;
}
