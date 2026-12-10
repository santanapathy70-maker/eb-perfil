import { useEffect, useState } from "react";

export type FlashEventKind = "coin_rain" | "military_quiz";

export type ActiveFlashEvent = {
  id: string;
  kind: FlashEventKind;
  title: string;
  prompt: string;
  options?: string[];
  correctOption?: string;
  rewardCoins: number;
  createdByNick: string;
  createdAt: string;
  expiresAt: string;
};

const FLASH_EVENT_KEY = "eb_active_flash_event_v1";
const FLASH_CLAIMED_KEY = "eb_claimed_flash_events_v1";
const listeners = new Set<() => void>();

export function readActiveFlashEvent(): ActiveFlashEvent | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(FLASH_EVENT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ActiveFlashEvent;
    if (!parsed || typeof parsed.id !== "string") return null;
    if (new Date(parsed.expiresAt).getTime() <= Date.now()) {
      window.localStorage.removeItem(FLASH_EVENT_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function publishFlashEvent(ev: ActiveFlashEvent): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(FLASH_EVENT_KEY, JSON.stringify(ev));
  } catch {
    // Ignore
  }
  for (const l of listeners) l();
}

export function hasClaimedFlashEvent(eventId: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    const raw = window.localStorage.getItem(FLASH_CLAIMED_KEY);
    const arr = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(arr) && arr.includes(eventId);
  } catch {
    return false;
  }
}

export function markFlashEventClaimed(eventId: string): void {
  if (typeof window === "undefined") return;
  try {
    const raw = window.localStorage.getItem(FLASH_CLAIMED_KEY);
    const arr = raw ? (JSON.parse(raw) as string[]) : [];
    const next = Array.from(new Set([...(Array.isArray(arr) ? arr : []), eventId])).slice(-30);
    window.localStorage.setItem(FLASH_CLAIMED_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
  for (const l of listeners) l();
}

export function useActiveFlashEvent() {
  const [event, setEvent] = useState<ActiveFlashEvent | null>(() => readActiveFlashEvent());

  useEffect(() => {
    const sync = () => setEvent(readActiveFlashEvent());
    sync();
    listeners.add(sync);
    const onStorage = (e: StorageEvent) => {
      if (e.key === FLASH_EVENT_KEY || e.key === FLASH_CLAIMED_KEY) sync();
    };
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(sync);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  return event;
}
