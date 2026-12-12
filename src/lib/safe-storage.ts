/**
 * Armazenamento local blindado contra QuotaExceededError (<5MB em celulares)
 * e falhas de JSON/SSR. Nunca dispara exceção não tratada.
 */

const EVICTABLE_KEY_PREFIXES = [
  "eb_cached_",
  "eb_perfil_directory_cache",
  "eb_roblox_avatar_pool",
  "eb_comunidade_chat_msgs",
  "eb_sim_bot_dynamic_replies",
  "eb_chat_history_",
] as const;

export function safeGetItem(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function safeRemoveItem(key: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage removal failure
  }
}

function evictLargestCacheKeys(preserveKey: string): void {
  if (typeof window === "undefined") return;
  try {
    const candidates: Array<{ key: string; size: number }> = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (!k || k === preserveKey) continue;
      if (EVICTABLE_KEY_PREFIXES.some((prefix) => k.startsWith(prefix))) {
        const val = window.localStorage.getItem(k) ?? "";
        candidates.push({ key: k, size: val.length });
      }
    }
    candidates.sort((a, b) => b.size - a.size);
    for (const c of candidates.slice(0, 4)) {
      window.localStorage.removeItem(c.key);
    }
  } catch {
    // Ignore eviction error
  }
}

export function safeSetItem(key: string, value: string, maxChars = 650_000): boolean {
  if (typeof window === "undefined") return false;
  if (value.length > maxChars) {
    return false;
  }
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    // Limpa caches antigos em caso de QuotaExceededError e tenta uma última vez
    evictLargestCacheKeys(key);
    try {
      window.localStorage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  }
}

export function safeReadJson<T>(key: string, fallback: T): T {
  const raw = safeGetItem(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function safeWriteJson(key: string, value: unknown, maxChars = 650_000): boolean {
  try {
    const serialized = JSON.stringify(value);
    return safeSetItem(key, serialized, maxChars);
  } catch {
    return false;
  }
}
