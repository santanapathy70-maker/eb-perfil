import { useEffect, useState } from "react";

const SESSION_PREFIX = "eb_ttl_v1:";
const MAX_RAM_CACHE_ENTRIES = 64;

type CacheEntry<T> = {
  value: T;
  expiresAt: number;
};

const ramCache = new Map<string, CacheEntry<unknown>>();
const inFlightRequests = new Map<string, Promise<unknown>>();

export const DEFAULT_LIST_PAGE_SIZE = 20;
export const DEFAULT_CACHE_TTL_MS = 45_000;
export const DEFAULT_NETWORK_TIMEOUT_MS = 5_000;

export async function withAbortTimeout<T>(
  task: (signal: AbortSignal) => Promise<T>,
  timeoutMs = DEFAULT_NETWORK_TIMEOUT_MS,
  label = "Requisição",
): Promise<T> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    return await Promise.race([
      task(controller.signal),
      new Promise<never>((_, reject) => {
        controller.signal.addEventListener(
          "abort",
          () => {
            reject(
              new Error(
                timedOut
                  ? `${label} excedeu o tempo limite (${Math.round(timeoutMs / 1000)}s).`
                  : `${label} cancelada.`,
              ),
            );
          },
          { once: true },
        );
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

export function ttlCacheGet<T>(key: string, nowMs = Date.now()): T | null {
  const ramHit = ramCache.get(key);
  if (ramHit) {
    if (ramHit.expiresAt > nowMs) {
      return ramHit.value as T;
    }
    ramCache.delete(key);
  }

  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(SESSION_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEntry<T> | null;
    if (!parsed || typeof parsed.expiresAt !== "number" || parsed.expiresAt <= nowMs) {
      window.sessionStorage.removeItem(SESSION_PREFIX + key);
      return null;
    }
    ramCache.set(key, parsed);
    return parsed.value;
  } catch {
    return null;
  }
}

export function ttlCacheSet<T>(
  key: string,
  value: T,
  ttlMs = DEFAULT_CACHE_TTL_MS,
  nowMs = Date.now(),
): void {
  const entry: CacheEntry<T> = {
    value,
    expiresAt: nowMs + Math.max(500, ttlMs),
  };
  if (ramCache.size >= MAX_RAM_CACHE_ENTRIES) {
    const firstKey = ramCache.keys().next().value;
    if (typeof firstKey === "string") ramCache.delete(firstKey);
  }
  ramCache.set(key, entry);

  if (typeof window === "undefined") return;
  try {
    const serialized = JSON.stringify(entry);
    if (serialized.length <= 180_000) {
      window.sessionStorage.setItem(SESSION_PREFIX + key, serialized);
    }
  } catch {
    // Ignore sessionStorage quota or private-mode restriction
  }
}

export function ttlCacheInvalidate(prefixes?: string | readonly string[]): void {
  const list =
    typeof prefixes === "string" ? [prefixes] : Array.isArray(prefixes) ? prefixes : null;

  if (!list) {
    ramCache.clear();
    inFlightRequests.clear();
  } else {
    for (const key of Array.from(ramCache.keys())) {
      if (list.some((p) => key === p || key.startsWith(p))) {
        ramCache.delete(key);
      }
    }
    for (const key of Array.from(inFlightRequests.keys())) {
      if (list.some((p) => key === p || key.startsWith(p))) {
        inFlightRequests.delete(key);
      }
    }
  }

  if (typeof window === "undefined") return;
  try {
    const toRemove: string[] = [];
    for (let i = 0; i < window.sessionStorage.length; i++) {
      const storageKey = window.sessionStorage.key(i);
      if (!storageKey || !storageKey.startsWith(SESSION_PREFIX)) continue;
      const cacheKey = storageKey.slice(SESSION_PREFIX.length);
      if (!list || list.some((p) => cacheKey === p || cacheKey.startsWith(p))) {
        toRemove.push(storageKey);
      }
    }
    for (const k of toRemove) {
      window.sessionStorage.removeItem(k);
    }
  } catch {
    // Ignore storage access errors
  }
}

export async function withTtlCache<T>(
  key: string,
  ttlMs: number,
  fetcher: () => Promise<T>,
): Promise<T> {
  const cached = ttlCacheGet<T>(key);
  if (cached !== null) return cached;

  const existing = inFlightRequests.get(key) as Promise<T> | undefined;
  if (existing) return existing;

  const promise = fetcher()
    .then((result) => {
      ttlCacheSet(key, result, ttlMs);
      return result;
    })
    .finally(() => {
      inFlightRequests.delete(key);
    });

  inFlightRequests.set(key, promise);
  return promise;
}

export function useDebouncedValue<T>(value: T, delayMs = 400): T {
  const [debounced, setDebounced] = useState<T>(value);

  useEffect(() => {
    const id = window.setTimeout(() => {
      setDebounced(value);
    }, delayMs);
    return () => window.clearTimeout(id);
  }, [value, delayMs]);

  return debounced;
}

export function isDocumentVisible(): boolean {
  if (typeof document === "undefined") return true;
  return document.visibilityState !== "hidden";
}

export function useIsTabVisible(): boolean {
  const [visible, setVisible] = useState<boolean>(isDocumentVisible);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const onChange = () => setVisible(isDocumentVisible());
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, []);

  return visible;
}

export function paginateSlice<T>(
  items: readonly T[],
  visibleCount = DEFAULT_LIST_PAGE_SIZE,
): { items: T[]; total: number; shownCount: number; hasMore: boolean; remaining: number } {
  const limit = Math.max(1, visibleCount);
  const sliced = items.slice(0, limit);
  const remaining = Math.max(0, items.length - sliced.length);
  return {
    items: sliced,
    total: items.length,
    shownCount: sliced.length,
    hasMore: remaining > 0,
    remaining,
  };
}
