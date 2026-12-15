import type { QueryClient } from "@tanstack/react-query";

import {
  DEFAULT_CACHE_TTL_MS,
  ttlCacheGet,
  ttlCacheSet,
  withAbortTimeout,
} from "@/lib/performance";
import { getAvatarUrlsBatch } from "@/lib/roblox.functions";
import { isBannedAvatarUrl } from "@/lib/roblox-avatar-filter";

const BATCH_AVATAR_CACHE_KEY = "roblox_batch_avatars_v1";
const MAX_CACHED_AVATARS = 250;
const DEFAULT_BATCH_AVATAR_TIMEOUT_MS = 4_000;

type CachedAvatarRecord = {
  url: string;
  expiresAt: number;
};

type BatchAvatarStore = Record<string, CachedAvatarRecord>;

const ramAvatarMap = new Map<number, CachedAvatarRecord>();
const inFlightBatches = new Map<string, Promise<Record<number, string>>>();

function hydrateFromStorage(now = Date.now()): void {
  if (typeof window === "undefined") return;
  const stored = ttlCacheGet<BatchAvatarStore>(BATCH_AVATAR_CACHE_KEY, now);
  if (!stored || typeof stored !== "object") return;
  for (const [key, entry] of Object.entries(stored)) {
    const id = Number(key);
    if (
      Number.isSafeInteger(id) &&
      id > 0 &&
      entry &&
      typeof entry.url === "string" &&
      typeof entry.expiresAt === "number" &&
      entry.expiresAt > now &&
      !isBannedAvatarUrl(entry.url)
    ) {
      ramAvatarMap.set(id, entry);
    }
  }
}

function persistToStorage(now = Date.now()): void {
  if (typeof window === "undefined") return;
  const store: BatchAvatarStore = {};
  let count = 0;
  for (const [id, entry] of ramAvatarMap.entries()) {
    if (entry.expiresAt > now && !isBannedAvatarUrl(entry.url)) {
      store[String(id)] = entry;
      count++;
      if (count >= MAX_CACHED_AVATARS) break;
    }
  }
  ttlCacheSet(BATCH_AVATAR_CACHE_KEY, store, DEFAULT_CACHE_TTL_MS, now);
}

/** Lê URLs de avatar já salvas no cache de 5 minutos em 0ms (sem requisição de rede). */
export function readCachedBatchAvatars(
  robloxIds: readonly (number | null | undefined)[],
  now = Date.now(),
): Record<number, string> {
  if (ramAvatarMap.size === 0) {
    hydrateFromStorage(now);
  }
  const hits: Record<number, string> = {};
  for (const id of robloxIds) {
    if (typeof id !== "number" || !Number.isSafeInteger(id) || id <= 0) continue;
    const hit = ramAvatarMap.get(id);
    if (hit && hit.expiresAt > now && !isBannedAvatarUrl(hit.url)) {
      hits[id] = hit.url;
    }
  }
  return hits;
}

/** Lê todos os avatares válidos salvos no localStorage/RAM em 0ms para renderização imediata. */
export function readAllCachedBatchAvatars(now = Date.now()): Record<number, string> {
  if (ramAvatarMap.size === 0) {
    hydrateFromStorage(now);
  }
  const hits: Record<number, string> = {};
  for (const [id, entry] of ramAvatarMap.entries()) {
    if (entry.expiresAt > now && !isBannedAvatarUrl(entry.url)) {
      hits[id] = entry.url;
    }
  }
  return hits;
}

/**
 * Busca avatares do Roblox em LOTE ÚNICO apenas para IDs visíveis que não estão no cache de 5 minutos.
 * Nunca dispara chamadas individuais por card e aplica timeout estrito de 4s via AbortController.
 */
export async function fetchBatchRobloxAvatars(
  robloxIds: readonly (number | null | undefined)[],
  options?: {
    queryClient?: QueryClient | undefined;
    signal?: AbortSignal | undefined;
    timeoutMs?: number | undefined;
  },
): Promise<Record<number, string>> {
  const now = Date.now();
  const cached = readCachedBatchAvatars(robloxIds, now);
  const missingSet = new Set<number>();

  for (const id of robloxIds) {
    if (typeof id === "number" && Number.isSafeInteger(id) && id > 0 && !cached[id]) {
      missingSet.add(id);
      if (missingSet.size >= 20) break;
    }
  }

  const missingIds = Array.from(missingSet);
  if (missingIds.length === 0) {
    return cached;
  }

  const batchKey = missingIds
    .slice()
    .sort((a, b) => a - b)
    .join(",");
  const existing = inFlightBatches.get(batchKey);
  if (existing) {
    const resolved = await existing;
    return { ...cached, ...resolved };
  }

  const timeoutMs = options?.timeoutMs ?? DEFAULT_BATCH_AVATAR_TIMEOUT_MS;

  const task = withAbortTimeout(
    async (timeoutSignal) => {
      if (options?.signal?.aborted || timeoutSignal.aborted) {
        return {};
      }
      const response = await getAvatarUrlsBatch({ data: { robloxIds: missingIds } });
      const fetchedAt = Date.now();
      const expiresAt = fetchedAt + DEFAULT_CACHE_TTL_MS;
      const merged: Record<number, string> = {};

      for (const [idStr, url] of Object.entries(response ?? {})) {
        const uid = Number(idStr);
        if (
          Number.isSafeInteger(uid) &&
          uid > 0 &&
          typeof url === "string" &&
          url.startsWith("https://") &&
          !isBannedAvatarUrl(url)
        ) {
          ramAvatarMap.set(uid, { url, expiresAt });
          merged[uid] = url;
          options?.queryClient?.setQueryData(["avatar", uid], url);
        }
      }

      if (Object.keys(merged).length > 0) {
        persistToStorage(fetchedAt);
      }
      return merged;
    },
    timeoutMs,
    "Avatares Roblox em lote",
  )
    .catch(() => ({}) as Record<number, string>)
    .finally(() => {
      inFlightBatches.delete(batchKey);
    });

  inFlightBatches.set(batchKey, task);
  const resolved = await task;
  return { ...cached, ...resolved };
}
