import { beforeEach, describe, expect, it } from "vitest";
import {
  createMockSupabaseClient,
  resetMockStoreMemoryForTest,
} from "@/integrations/supabase/mock-client";
import { clearSavedAccounts, clearVerifiedSession } from "@/lib/auth-storage";
import { SPECIAL_SHOP_DIVISIONS, LIMITED_DIVISIONS } from "@/lib/divisions";
import { CREATOR_ROBLOX_ID, LIMITED_RANKS, cdpProgress, readSlotCosmetics } from "@/lib/ranks";
import { formatCompactCoins } from "@/lib/format";
import {
  COIN_SHOP_BANNER_ITEMS,
  COIN_SHOP_FRAME_ITEMS,
  COIN_SHOP_NICK_EFFECT_ITEMS,
  COIN_SHOP_SPECIAL_DIVISION_ITEMS,
  COIN_SHOP_TAG_ITEMS,
  DAILY_COINS,
  DAILY_INTERVAL_HOURS,
  LIMITED_SHOP_ITEMS,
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

function encodeMockToken(payload: Record<string, unknown>): string {
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  const encoded = btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `ebmock.${encoded}`;
}

async function signInAs(
  client: ReturnType<typeof createMockSupabaseClient>,
  params: { robloxId: number; nick: string; rank?: string; fixedRank?: boolean },
) {
  await client.auth.verifyOtp({
    token_hash: encodeMockToken({
      email: `roblox-${params.robloxId}@ebperfil.local`,
      nick: params.nick,
      robloxId: params.robloxId,
      displayName: params.nick,
      groupRole: params.rank ?? "Recruta",
      rank: params.rank ?? "Recruta",
      fixedRank: Boolean(params.fixedRank),
      trainingStatus: "aprovado",
    }),
    type: "magiclink",
  });
}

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

describe("Super Coleção da Loja de Moedas & Loja Limitada", () => {
  it("provides 20 coin-shop banners, 16+ frames, 22+ tags, 10 special divisions, and 5 nick effects", () => {
    expect(COIN_SHOP_BANNER_ITEMS.length).toBeGreaterThanOrEqual(20);
    expect(COIN_SHOP_FRAME_ITEMS.length).toBeGreaterThanOrEqual(16);
    expect(COIN_SHOP_TAG_ITEMS.length).toBeGreaterThanOrEqual(22);
    expect(COIN_SHOP_SPECIAL_DIVISION_ITEMS).toHaveLength(10);
    expect(SPECIAL_SHOP_DIVISIONS).toHaveLength(10);
    expect(COIN_SHOP_NICK_EFFECT_ITEMS).toHaveLength(5);
  });

  it("configures Limited Shop exclusively with high-value Coins (500B to 10T) and rare items", () => {
    expect(LIMITED_SHOP_ITEMS.length).toBeGreaterThanOrEqual(8);
    for (const item of LIMITED_SHOP_ITEMS) {
      expect(item.priceCoins).toBeGreaterThanOrEqual(500_000_000_000);
      expect(item.priceCoins).toBeLessThanOrEqual(10_000_000_000_000);
      expect(item.maxStock).toBeGreaterThan(0);
    }
    expect(LIMITED_RANKS.map((r) => r.name)).toContain("Marechal Supremo");
    expect(LIMITED_RANKS.map((r) => r.name)).toContain("General Imperial");
    expect(LIMITED_DIVISIONS.map((d) => d.code)).toEqual(["FEF", "GRI"]);
  });

  it("resolves banner metadata and restricts secret banner to Creator and Zio Company", () => {
    expect(bannerInfo("banner_alto_comando")?.className).toBe("banner-alto-comando");
    expect(bannerInfo("banner_aurora_boreal")?.className).toBe("banner-aurora-boreal");
    expect(bannerInfo("banner_portal_dimensional")?.className).toBe("banner-portal-dimensional");
    expect(bannerInfo(SECRET_BANNER_ID)?.secret).toBe(true);
    expect(hasZioSecretBannerAccess(5858801016, "Creator", [])).toBe(true);
    expect(hasZioSecretBannerAccess(12345678, "1º Tenente", [{ rank: "Zio Company" }])).toBe(true);
    expect(hasZioSecretBannerAccess(87654321, "Soldado", [])).toBe(false);
  });
});

describe("Loja Limitada, Efeitos de Nick e Divisões Especiais persistidos nos Slots", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    clearVerifiedSession();
    clearSavedAccounts();
    resetMockStoreMemoryForTest();
  });

  it("enforces Limited Shop coins balance, global stock, and grants Marechal Supremo", async () => {
    const client = createMockSupabaseClient();
    await signInAs(client, { robloxId: 660001, nick: "SoldadoRico", rank: "Soldado" });
    const memberId = (await client.auth.getUser()).data.user!.id;

    // Sem saldo suficiente falha
    const tooPoor = await client.rpc("buy_limited_item", { _id: "lim_rank_marechal_supremo_item" });
    expect(tooPoor.error).not.toBeNull();

    // Creator concede 15T Coins
    await signInAs(client, {
      robloxId: CREATOR_ROBLOX_ID,
      nick: "rip_zio850",
      rank: "Creator",
      fixedRank: true,
    });
    await client.rpc("zio_adjust_coins", { _user: memberId, _amount: 15_000_000_000_000 });

    // Compra Marechal Supremo (10T) + FEF (800B)
    await signInAs(client, { robloxId: 660001, nick: "SoldadoRico", rank: "Soldado" });
    const buyRank = await client.rpc("buy_limited_item", { _id: "lim_rank_marechal_supremo_item" });
    expect(buyRank.error).toBeNull();
    const buyDiv = await client.rpc("buy_limited_item", { _id: "lim_div_fef_item" });
    expect(buyDiv.error).toBeNull();

    // Compra repetida falha
    const dupBuy = await client.rpc("buy_limited_item", { _id: "lim_rank_marechal_supremo_item" });
    expect(dupBuy.error).not.toBeNull();

    // Verifica estoque global atualizado (restam 2 de 3)
    const { data: claims } = await client
      .from("avisos_eb")
      .select("dados")
      .eq("tipo", "limited_claim");
    const claimRows = Array.isArray(claims)
      ? (claims as Array<{ dados?: Record<string, unknown> }>)
      : [];
    const marechalClaims = claimRows.filter(
      (c) => (c.dados ?? {})["itemId"] === "lim_rank_marechal_supremo_item",
    );
    expect(marechalClaims).toHaveLength(1);

    const { data: prof } = await client.from("profiles").select("*").eq("id", memberId).single();
    expect((prof as Record<string, unknown>)["rank"]).toBe("Marechal Supremo");
    expect((prof as Record<string, unknown>)["division"]).toBe("FEF");
  });

  it("saves animated nick effects and special divisions in customize_slot across re-login", async () => {
    const client = createMockSupabaseClient();
    await signInAs(client, { robloxId: 770001, nick: "EliteCosmetic", rank: "Soldado" });
    const uid = (await client.auth.getUser()).data.user!.id;

    // Creator concede 500k coins
    await signInAs(client, {
      robloxId: CREATOR_ROBLOX_ID,
      nick: "rip_zio850",
      rank: "Creator",
      fixedRank: true,
    });
    await client.rpc("zio_adjust_coins", { _user: uid, _amount: 500_000 });

    await signInAs(client, { robloxId: 770001, nick: "EliteCosmetic", rank: "Soldado" });
    expect((await client.rpc("buy_item", { _item: "nick_arco_iris_rgb" })).error).toBeNull();
    expect((await client.rpc("buy_item", { _item: "div_fantasma" })).error).toBeNull();

    const cust = await client.rpc("customize_slot", {
      _slot: 1,
      _banner: null,
      _tag: null,
      _title: "Operação RGB",
      _nick_effect: "nick_arco_iris_rgb",
      _special_division: "div_fantasma",
    });
    expect(cust.error).toBeNull();

    await client.auth.signOut();
    await signInAs(client, { robloxId: 770001, nick: "EliteCosmetic", rank: "Soldado" });
    const { data: prof } = await client.from("profiles").select("*").eq("id", uid).single();
    const record = prof as Record<string, unknown>;
    expect(record["division"]).toBe("DIV-FANTASMA");
    expect(readSlotCosmetics(record["extra_data"], 1)).toEqual({
      nickEffect: "nick_arco_iris_rgb",
      specialDivision: "DIV-FANTASMA",
    });
  });

  it("records custom TAF schedules and evaluations cleanly", async () => {
    const client = createMockSupabaseClient();
    await signInAs(client, {
      robloxId: CREATOR_ROBLOX_ID,
      nick: "rip_zio850",
      rank: "Creator",
      fixedRank: true,
    });

    await signInAs(client, { robloxId: 880001, nick: "RecrutaTaf", rank: "Recruta" });
    const targetId = (await client.auth.getUser()).data.user!.id;

    await signInAs(client, {
      robloxId: CREATOR_ROBLOX_ID,
      nick: "rip_zio850",
      rank: "Creator",
      fixedRank: true,
    });
    const sched = await client.rpc("save_taf_schedule", {
      _day: "Domingo · 18:00",
      _title: "TAF Especial Noturno",
      _requirements: "30 flexões + pista completa",
    });
    expect(sched.error).toBeNull();

    const evalRes = await client.rpc("save_taf_evaluation", {
      _member_id: targetId,
      _result: "aprovado",
      _score: "10/10",
      _note: "Desempenho exemplar",
    });
    expect(evalRes.error).toBeNull();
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
