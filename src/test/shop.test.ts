import { describe, expect, it } from "vitest";
import { cdpProgress } from "@/lib/ranks";
import { formatCompactCoins } from "@/lib/format";
import {
  DAILY_COINS,
  DAILY_INTERVAL_HOURS,
  ROBLOX_GAME_PASSES,
  ROULETTE_COST_COINS,
  SECRET_BANNER_ID,
  VIP_DAILY_BONUS,
  bannerInfo,
  dailyClaim,
  discounted,
  formatBRL,
  hasZioSecretBannerAccess,
  parseBRL,
} from "@/lib/shop";

describe("descontos da loja", () => {
  it("applies the percentage to coin and Pix prices", () => {
    expect(discounted(240, 50)).toBe(120);
    expect(discounted(1400, 10)).toBe(1260);
    expect(discounted(80, 0)).toBe(80);
  });

  it("shows Pix values in reais", () => {
    expect(formatBRL(980).replace(/\s/g, " ")).toBe("R$ 9,80");
    expect(formatBRL(1990).replace(/\s/g, " ")).toBe("R$ 19,90");
  });
});

describe("formatação compacta de saldos gigantes", () => {
  it("formats millions, billions and trillions cleanly for mobile", () => {
    expect(formatCompactCoins(500)).toBe("500");
    expect(formatCompactCoins(15_000).replace(/\./g, "")).toBe("15000");
    expect(formatCompactCoins(1_000_000)).toBe("1M");
    expect(formatCompactCoins(1_500_000_000)).toBe("1,5B");
    expect(formatCompactCoins(1_000_000_000_000)).toBe("1T");
  });
});

describe("banners animados e banner secreto Zio Company", () => {
  it("resolves banner metadata and restricts secret banner to Creator and Zio Company", () => {
    expect(bannerInfo("banner_alto_comando")?.className).toBe("banner-alto-comando");
    expect(bannerInfo(SECRET_BANNER_ID)?.secret).toBe(true);
    expect(hasZioSecretBannerAccess(5858801016, "Creator", [])).toBe(true);
    expect(hasZioSecretBannerAccess(12345678, "1º Tenente", [{ rank: "Zio Company" }])).toBe(true);
    expect(hasZioSecretBannerAccess(87654321, "Soldado", [])).toBe(false);
  });
});

describe("resgate de moedas (500 coins a cada 16h)", () => {
  const now = new Date("2026-12-04T16:00:00Z");

  it("uses 500 daily coins + 100 VIP bonus every 16 hours", () => {
    expect(DAILY_COINS).toBe(500);
    expect(VIP_DAILY_BONUS).toBe(100);
    expect(DAILY_INTERVAL_HOURS).toBe(16);
    expect(ROULETTE_COST_COINS).toBe(500);
  });

  it("is available on first time and after 16h", () => {
    expect(dailyClaim(null, now).available).toBe(true);
    expect(dailyClaim("2026-12-04T00:00:00Z", now).available).toBe(true);
  });

  it("is blocked inside the 16h window with HH:MM:SS countdown", () => {
    const res = dailyClaim("2026-12-04T02:00:00Z", now);
    expect(res.available).toBe(false);
    expect(res.hoursLeft).toBe(2);
    expect(res.minutesLeft).toBe(0);
    expect(res.secondsLeft).toBe(0);
    expect(res.formattedLeft).toBe("02:00:00");
  });
});

describe("game passes oficiais", () => {
  it("lists VIP, HeadAdmin and Admin game passes with Roblox links", () => {
    expect(ROBLOX_GAME_PASSES.map((g) => g.id)).toEqual(["856991079", "856843180", "856942145"]);
    expect(ROBLOX_GAME_PASSES.map((g) => g.robux)).toEqual([59, 100, 200]);
  });
});

describe("saque do cofre", () => {
  it("reads values typed in reais", () => {
    expect(parseBRL("12,50")).toBe(1250);
    expect(parseBRL("R$ 1.200")).toBe(120000);
    expect(parseBRL("0")).toBeNull();
    expect(parseBRL("abc")).toBeNull();
  });
});

describe("CDP zerado", () => {
  it("frees the next promotion immediately", () => {
    const since = new Date("2026-12-04T00:00:00Z");
    expect(cdpProgress("Coronel", since, since, true)).toEqual({
      nextRank: "General de Brigada",
      percent: 100,
      daysLeft: 0,
      ready: true,
    });
  });
});
