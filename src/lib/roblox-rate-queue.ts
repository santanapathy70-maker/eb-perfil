/**
 * Fila assíncrona com controle de concorrência, AbortController de 3 segundos e backoff seguro para HTTP 429
 * nas requisições para `roproxy.com` e APIs públicas do Roblox.
 */

type QueueTask<T> = () => Promise<T>;

const MAX_CONCURRENT_REQUESTS = 3;
const MAX_BATCH_ITEMS = 10;
const DEFAULT_PROXY_TIMEOUT_MS = 3_000;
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

export async function runBatchedSettled<T, R>(
  items: readonly T[],
  task: (item: T) => Promise<R>,
  batchSize = MAX_BATCH_ITEMS,
): Promise<PromiseSettledResult<R>[]> {
  const safeBatchSize = Math.max(1, Math.min(MAX_BATCH_ITEMS, batchSize));
  const results: PromiseSettledResult<R>[] = [];
  for (let i = 0; i < items.length; i += safeBatchSize) {
    const slice = items.slice(i, i + safeBatchSize);
    const settled = await Promise.allSettled(slice.map((item) => task(item)));
    results.push(...settled);
  }
  return results;
}

export async function queuedFetchJson<T>(
  url: string,
  init?: RequestInit,
  options?: { timeoutMs?: number; maxRetries?: number },
): Promise<T | null> {
  const timeoutMs = Math.min(
    DEFAULT_PROXY_TIMEOUT_MS,
    options?.timeoutMs ?? DEFAULT_PROXY_TIMEOUT_MS,
  );
  const maxRetries = options?.maxRetries ?? 0;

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
          signal: init?.signal ?? controller.signal,
        });
        clearTimeout(timer);

        if (res.status === 429 || !res.ok) return null;
        return (await res.json()) as T;
      } catch {
        if (timer) clearTimeout(timer);
        if (attempt < maxRetries) {
          continue;
        }
        return null;
      }
    }
    return null;
  });
}
