import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_CACHE_TTL_MS,
  DEFAULT_LIST_PAGE_SIZE,
  DEFAULT_NETWORK_TIMEOUT_MS,
  fetchWithCacheAndTimeout,
  paginateSlice,
  ttlCacheGet,
  ttlCacheInvalidate,
  ttlCacheSet,
  withTtlCache,
} from "@/lib/performance";
import {
  runAutonomousCycleTick,
  stopEbAutonomousEngine,
  subscribeAutonomousEngine,
} from "@/lib/eb-autonomous-engine";

describe("Performance optimization utilities & lazy pagination", () => {
  afterEach(() => {
    ttlCacheInvalidate();
    stopEbAutonomousEngine();
    vi.restoreAllMocks();
  });

  it("caches values in RAM + localStorage with 5-minute default TTL and prefix invalidation", () => {
    window.localStorage.clear();
    window.sessionStorage.clear();

    expect(DEFAULT_CACHE_TTL_MS).toBe(5 * 60_000);
    expect(DEFAULT_NETWORK_TIMEOUT_MS).toBe(3_000);

    ttlCacheSet("me:1", { nick: "rip_zio850" }, DEFAULT_CACHE_TTL_MS, 1_000);
    ttlCacheSet("directory:all", [{ id: "a" }], 5_000, 1_000);

    expect(ttlCacheGet<{ nick: string }>("me:1", 2_000)).toEqual({ nick: "rip_zio850" });
    expect(ttlCacheGet<{ nick: string }>("me:1", 299_000)).toEqual({ nick: "rip_zio850" });
    expect(ttlCacheGet<{ nick: string }>("me:1", 302_000)).toBeNull();
    expect(window.localStorage.getItem("eb_cache_5m:me:1")).toBeTruthy();

    ttlCacheInvalidate(["directory"]);
    expect(ttlCacheGet("directory:all", 2_000)).toBeNull();
  });

  it("deduplicates concurrent async requests and returns cached fallback on 3s AbortController timeout", async () => {
    const fetcher = vi.fn(async () => {
      await Promise.resolve();
      return { ok: true, count: 42 };
    });

    const [a, b, c] = await Promise.all([
      withTtlCache("dedup-key", 10_000, fetcher),
      withTtlCache("dedup-key", 10_000, fetcher),
      withTtlCache("dedup-key", 10_000, fetcher),
    ]);

    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(a).toEqual({ ok: true, count: 42 });
    expect(b).toEqual(a);
    expect(c).toEqual(a);

    const d = await withTtlCache("dedup-key", 10_000, fetcher);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(d).toEqual(a);

    // Pre-populate stale cache and verify fetchWithCacheAndTimeout falls back immediately when aborted
    ttlCacheSet("slow-profile", { nick: "cached_nick" }, 10, 1);
    const slowRes = await fetchWithCacheAndTimeout(
      "slow-profile",
      (signal) =>
        new Promise<{ nick: string }>((_, reject) => {
          signal.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
        }),
      { timeoutMs: 30, ttlMs: DEFAULT_CACHE_TTL_MS, label: "Teste 3s" },
    );
    expect(slowRes).toEqual({ nick: "cached_nick" });
  });

  it("paginates lists in slices of 15 items with remaining counters", () => {
    const list = Array.from({ length: 42 }, (_, i) => i + 1);
    const page1 = paginateSlice(list, DEFAULT_LIST_PAGE_SIZE);
    expect(DEFAULT_LIST_PAGE_SIZE).toBe(15);
    expect(page1.items).toHaveLength(15);
    expect(page1.hasMore).toBe(true);
    expect(page1.remaining).toBe(27);

    const page3 = paginateSlice(list, 60);
    expect(page3.items).toHaveLength(42);
    expect(page3.hasMore).toBe(false);
    expect(page3.remaining).toBe(0);
  });

  it("skips autonomous cycle ticks when tab is hidden and avoids duplicate notifications", () => {
    window.localStorage.clear();
    const originalDesc = Object.getOwnPropertyDescriptor(document, "visibilityState");

    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => "hidden",
    });

    const listener = vi.fn();
    const unsub = subscribeAutonomousEngine(listener);

    runAutonomousCycleTick(false);
    expect(listener).not.toHaveBeenCalled();

    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => "visible",
    });

    runAutonomousCycleTick(true);
    const firstCalls = listener.mock.calls.length;
    expect(firstCalls).toBeGreaterThanOrEqual(1);

    // Second immediate tick with identical state should not spam UI listeners
    runAutonomousCycleTick(false);
    expect(listener.mock.calls.length).toBe(firstCalls);

    unsub();
    if (originalDesc) {
      Object.defineProperty(document, "visibilityState", originalDesc);
    }
  });

  it("batches Roblox headshots in one request, caches 5 minutes in localStorage, and enforces limit=15 on group snapshot", async () => {
    window.localStorage.clear();
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/v1/groups/739314350/users")) {
        expect(url).toContain("limit=15");
        const users = Array.from({ length: 20 }, (_, i) => ({
          user: { userId: 7000 + i, username: `Soldier_${i}`, displayName: `Soldier ${i}` },
          role: { name: "Soldado" },
        }));
        return new Response(JSON.stringify({ data: users, nextPageCursor: "should_not_follow" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      if (url.includes("avatar-headshot")) {
        expect(url).toContain("size=100x100");
        const match = url.match(/userIds=([^&]+)/);
        const ids = (match?.[1] ?? "").split(",").filter(Boolean).map(Number);
        const data = ids.map((id) => ({
          targetId: id,
          state: "Completed",
          imageUrl: `https://tr.rbxcdn.com/30DAY-AvatarHeadshot-${id}-100x100.png`,
        }));
        return new Response(JSON.stringify({ data }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      return new Response("{}", { status: 404 });
    });

    const { getRobloxAvatarsBatch, getRobloxGroupMembersSnapshot } =
      await import("@/lib/roblox.server");

    const groupMembers = await getRobloxGroupMembersSnapshot(739314350);
    expect(groupMembers).toHaveLength(15);
    // Apenas 1 chamada de grupo (sem loop de páginas) + 1 chamada em lote de avatares
    expect(fetchSpy).toHaveBeenCalledTimes(2);

    // Segunda chamada dentro dos 5 minutos usa cache em memória sem nova rede
    const batchAgain = await getRobloxAvatarsBatch([7000, 7001, 7002]);
    expect(batchAgain["7000"]).toContain("7000");
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });
});
