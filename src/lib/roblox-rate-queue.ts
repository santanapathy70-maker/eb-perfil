/**
 * Fila assíncrona com controle de concorrência, timeout e backoff silencioso para HTTP 429
 * nas requisições para `roproxy.com` e APIs públicas do Roblox.
 */

type QueueTask<T> = () => Promise<T>;

const MAX_CONCURRENT_REQUESTS = 8;
let activeCount = 0;
const waiters: Array<() => void> = [];

async function acquireSlot(): Promise<void> {
  if (activeCount < MAX_CONCURRENT_REQUESTS) {
    activeCount += 1;
    return;
  }
  await new Promise<void>((resolve) => {
    waiters.push(() => {
      activeCount += 1;
      resolve();
    });
  });
}

function releaseSlot(): void {
  activeCount = Math.max(0, activeCount - 1);
  const next = waiters.shift();
  if (next) next();
}

export async function runWithRateLimit<T>(task: QueueTask<T>): Promise<T> {
  await acquireSlot();
  try {
    return await task();
  } finally {
    releaseSlot();
  }
}

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function queuedFetchJson<T>(
  url: string,
  init?: RequestInit,
  options?: { timeoutMs?: number; maxRetries?: number },
): Promise<T | null> {
  const timeoutMs = options?.timeoutMs ?? 4500;
  const maxRetries = options?.maxRetries ?? 1;

  return runWithRateLimit(async () => {
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const controller = new AbortController();
        timer = setTimeout(() => controller.abort(), timeoutMs);
        const res = await fetch(url, {
          ...init,
          headers: {
            accept: "application/json",
            "user-agent": "Mozilla/5.0 (compatible; EBPerfil/1.0)",
            ...init?.headers,
          },
          signal: controller.signal,
        });
        clearTimeout(timer);

        if (res.status === 429) {
          if (attempt < maxRetries) {
            await waitMs(120 * (attempt + 1));
            continue;
          }
          return null;
        }
        if (!res.ok) return null;
        return (await res.json()) as T;
      } catch {
        if (timer) clearTimeout(timer);
        if (attempt < maxRetries) {
          await waitMs(80);
          continue;
        }
        return null;
      }
    }
    return null;
  });
}
