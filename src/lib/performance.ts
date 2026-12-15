import { useEffect, useState } from "react";

const LOCAL_CACHE_PREFIX = "eb_cache_5m:";
const SESSION_PREFIX = "eb_ttl_v1:";
const MAX_RAM_CACHE_ENTRIES = 120;

type CacheEntry<T> = {
  value: T;
  expiresAt: number;
  updatedAt?: number;
};

const ramCache = new Map<string, CacheEntry<unknown>>();
const inFlightRequests = new Map<string, Promise<unknown>>();

export const DEFAULT_LIST_PAGE_SIZE = 15;
export const DEFAULT_CACHE_TTL_MS = 5 * 60_000;
export const OFFLINE_SWR_REVALIDATE_MS = 2 * 60_000;
export const DEFAULT_NETWORK_TIMEOUT_MS = 3_000;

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
                  ? `${label} excedeu o tempo limite (${Math.max(1, Math.round(timeoutMs / 1000))}s).`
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

function readStorageEntry<T>(key: string): CacheEntry<T> | null {
  if (typeof window === "undefined") return null;
  for (const storage of [window.localStorage, window.sessionStorage]) {
    const prefix = storage === window.localStorage ? LOCAL_CACHE_PREFIX : SESSION_PREFIX;
    try {
      const raw = storage.getItem(prefix + key);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as CacheEntry<T> | null;
      if (parsed && typeof parsed.expiresAt === "number" && "value" in parsed) {
        return parsed;
      }
    } catch {
      // Ignore parse or storage errors
    }
  }
  return null;
}

export function ttlCacheGet<T>(key: string, nowMs = Date.now()): T | null {
  const ramHit = ramCache.get(key);
  if (ramHit) {
    if (ramHit.expiresAt > nowMs) {
      return ramHit.value as T;
    }
  }

  const stored = readStorageEntry<T>(key);
  if (stored && stored.expiresAt > nowMs) {
    ramCache.set(key, stored);
    return stored.value;
  }

  if (ramHit && ramHit.expiresAt <= nowMs) {
    // Keep stale entry in RAM? No, ttlCacheGet must return null once expired.
    return null;
  }
  return null;
}

export function ttlCacheGetStale<T>(key: string): T | null {
  const ramHit = ramCache.get(key);
  if (ramHit) return ramHit.value as T;
  const stored = readStorageEntry<T>(key);
  return stored ? stored.value : null;
}

export function readOfflineCacheSnapshot<T>(key: string): { value: T; updatedAt: number } | null {
  const ramHit = ramCache.get(key) as CacheEntry<T> | undefined;
  if (ramHit && ramHit.value !== undefined) {
    const updatedAt =
      typeof ramHit.updatedAt === "number"
        ? ramHit.updatedAt
        : Math.max(0, ramHit.expiresAt - DEFAULT_CACHE_TTL_MS);
    return { value: ramHit.value, updatedAt };
  }
  const stored = readStorageEntry<T>(key);
  if (stored && stored.value !== undefined) {
    ramCache.set(key, stored);
    const updatedAt =
      typeof stored.updatedAt === "number"
        ? stored.updatedAt
        : Math.max(0, stored.expiresAt - DEFAULT_CACHE_TTL_MS);
    return { value: stored.value, updatedAt };
  }
  return null;
}

export function offlineSwrOptions<T>(
  key: string,
  fallbackValue?: T,
): {
  staleTime: number;
  gcTime: number;
  refetchOnWindowFocus: false;
  refetchOnReconnect: false;
  initialData: () => T | undefined;
  initialDataUpdatedAt: () => number;
} {
  return {
    staleTime: OFFLINE_SWR_REVALIDATE_MS,
    gcTime: 10 * 60_000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    initialData: () => {
      const snap = readOfflineCacheSnapshot<T>(key);
      if (snap !== null) return snap.value;
      return fallbackValue;
    },
    initialDataUpdatedAt: () => {
      const snap = readOfflineCacheSnapshot<T>(key);
      if (snap !== null) return snap.updatedAt;
      return 0;
    },
  };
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
    updatedAt: nowMs,
  };
  if (ramCache.size >= MAX_RAM_CACHE_ENTRIES) {
    const firstKey = ramCache.keys().next().value;
    if (typeof firstKey === "string") ramCache.delete(firstKey);
  }
  ramCache.set(key, entry);

  if (typeof window === "undefined") return;
  try {
    const serialized = JSON.stringify(entry);
    if (serialized.length <= 512_000) {
      try {
        window.localStorage.setItem(LOCAL_CACHE_PREFIX + key, serialized);
      } catch {
        // Evict oldest cache entries on localStorage quota overflow
        const oldKeys: string[] = [];
        for (let i = 0; i < window.localStorage.length; i++) {
          const k = window.localStorage.key(i);
          if (k?.startsWith(LOCAL_CACHE_PREFIX)) oldKeys.push(k);
        }
        for (const k of oldKeys.slice(0, Math.ceil(oldKeys.length / 2))) {
          window.localStorage.removeItem(k);
        }
        try {
          window.localStorage.setItem(LOCAL_CACHE_PREFIX + key, serialized);
        } catch {
          // Ignore quota restrictions
        }
      }
      try {
        window.sessionStorage.setItem(SESSION_PREFIX + key, serialized);
      } catch {
        // Ignore sessionStorage restrictions
      }
    }
  } catch {
    // Ignore serialization errors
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
  for (const [storage, prefix] of [
    [window.localStorage, LOCAL_CACHE_PREFIX],
    [window.sessionStorage, SESSION_PREFIX],
  ] as const) {
    try {
      const toRemove: string[] = [];
      for (let i = 0; i < storage.length; i++) {
        const storageKey = storage.key(i);
        if (!storageKey || !storageKey.startsWith(prefix)) continue;
        const cacheKey = storageKey.slice(prefix.length);
        if (!list || list.some((p) => cacheKey === p || cacheKey.startsWith(p))) {
          toRemove.push(storageKey);
        }
      }
      for (const k of toRemove) {
        storage.removeItem(k);
      }
    } catch {
      // Ignore storage access errors
    }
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

/**
 * Busca com cache de 5 minutos (RAM + localStorage) + timeout máximo de 3 segundos via AbortController.
 * Se a API demorar mais de 3s ou falhar, retorna imediatamente os dados salvos no cache sem travar a tela.
 */
export async function fetchWithCacheAndTimeout<T>(
  key: string,
  task: (signal: AbortSignal) => Promise<T>,
  options?: {
    ttlMs?: number;
    timeoutMs?: number;
    label?: string;
    fallback?: T;
  },
): Promise<T> {
  const ttlMs = options?.ttlMs ?? DEFAULT_CACHE_TTL_MS;
  const timeoutMs = options?.timeoutMs ?? DEFAULT_NETWORK_TIMEOUT_MS;
  const label = options?.label ?? "Consulta";

  const snap = readOfflineCacheSnapshot<T>(key);
  if (snap !== null && Date.now() - snap.updatedAt < Math.min(ttlMs, OFFLINE_SWR_REVALIDATE_MS)) {
    return snap.value;
  }

  try {
    return await withTtlCache(key, Math.min(ttlMs, OFFLINE_SWR_REVALIDATE_MS), () =>
      withAbortTimeout((signal) => task(signal), timeoutMs, label),
    );
  } catch (err) {
    const stale = ttlCacheGetStale<T>(key);
    if (stale !== null) return stale;
    if (options && "fallback" in options && options.fallback !== undefined) {
      return options.fallback;
    }
    throw err;
  }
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
