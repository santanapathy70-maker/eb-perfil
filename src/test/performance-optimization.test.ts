import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_LIST_PAGE_SIZE,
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

  it("caches values in RAM + sessionStorage with TTL expiration and prefix invalidation", () => {
    window.sessionStorage.clear();

    ttlCacheSet("me:1", { nick: "rip_zio850" }, 5_000, 1_000);
    ttlCacheSet("directory:all", [{ id: "a" }], 5_000, 1_000);

    expect(ttlCacheGet<{ nick: string }>("me:1", 2_000)).toEqual({ nick: "rip_zio850" });
    expect(ttlCacheGet<{ nick: string }>("me:1", 6_500)).toBeNull();

    ttlCacheInvalidate(["directory"]);
    expect(ttlCacheGet("directory:all", 2_000)).toBeNull();
  });

  it("deduplicates concurrent async requests with withTtlCache", async () => {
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

    // Subsequent call uses cache without calling fetcher again
    const d = await withTtlCache("dedup-key", 10_000, fetcher);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(d).toEqual(a);
  });

  it("paginates lists in slices of 20 items with remaining counters", () => {
    const list = Array.from({ length: 53 }, (_, i) => i + 1);
    const page1 = paginateSlice(list, DEFAULT_LIST_PAGE_SIZE);
    expect(DEFAULT_LIST_PAGE_SIZE).toBe(20);
    expect(page1.items).toHaveLength(20);
    expect(page1.hasMore).toBe(true);
    expect(page1.remaining).toBe(33);

    const page3 = paginateSlice(list, 60);
    expect(page3.items).toHaveLength(53);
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
});
