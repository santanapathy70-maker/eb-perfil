import { useEffect, useState } from "react";
import { toast } from "sonner";

export type NotificationKind =
  "mention" | "promotion" | "shop" | "mechanic" | "anticopy" | "duel" | "event";

export type LiveNotification = {
  id: string;
  kind: NotificationKind;
  title: string;
  message: string;
  createdAt: string;
  read: boolean;
};

const STORAGE_KEY = "eb_live_notifications_v1";
const MAX_ITEMS = 60;
const listeners = new Set<() => void>();

function notifyListeners() {
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      // Ignore subscriber errors
    }
  }
}

export function readLiveNotifications(): LiveNotification[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (n): n is LiveNotification =>
        Boolean(n) &&
        typeof n === "object" &&
        typeof (n as LiveNotification).id === "string" &&
        typeof (n as LiveNotification).title === "string",
    );
  } catch {
    return [];
  }
}

function saveLiveNotifications(items: LiveNotification[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items.slice(0, MAX_ITEMS)));
  } catch {
    // Ignore quota errors
  }
  notifyListeners();
}

export function pushLiveNotification(input: {
  kind: NotificationKind;
  title: string;
  message: string;
  showToast?: boolean;
}): void {
  if (typeof window === "undefined") return;
  const current = readLiveNotifications();
  const duplicate = current.find(
    (item) =>
      item.kind === input.kind &&
      item.title === input.title &&
      item.message === input.message &&
      Date.now() - new Date(item.createdAt).getTime() < 15_000,
  );
  if (duplicate) return;

  const nextItem: LiveNotification = {
    id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    kind: input.kind,
    title: input.title,
    message: input.message,
    createdAt: new Date().toISOString(),
    read: false,
  };

  saveLiveNotifications([nextItem, ...current].slice(0, MAX_ITEMS));

  if (input.showToast) {
    toast.info(input.title, {
      description: input.message,
      duration: 4000,
    });
  }
}

export function markAllNotificationsRead(): void {
  const current = readLiveNotifications();
  if (current.length === 0) return;
  saveLiveNotifications(current.map((n) => ({ ...n, read: true })));
}

export function clearAllNotifications(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(STORAGE_KEY);
  notifyListeners();
}

export function useLiveNotifications() {
  const [items, setItems] = useState<LiveNotification[]>(() => readLiveNotifications());

  useEffect(() => {
    const sync = () => setItems(readLiveNotifications());
    sync();
    listeners.add(sync);
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) sync();
    };
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(sync);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const unreadCount = items.filter((i) => !i.read).length;

  return {
    items,
    unreadCount,
    markAllRead: markAllNotificationsRead,
    clearAll: clearAllNotifications,
  };
}
