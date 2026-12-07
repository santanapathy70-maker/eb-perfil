import { beforeEach, describe, expect, it } from "vitest";
import {
  createMockSupabaseClient,
  resetMockStoreMemoryForTest,
} from "@/integrations/supabase/mock-client";
import { clearSavedAccounts, clearVerifiedSession } from "@/lib/auth-storage";
import { mergeSnapshots, type GlobalStoreSnapshot } from "@/lib/global-db.server";
import {
  CREATOR_ROBLOX_ID,
  canZioActOnTarget,
  hasZioPanelAccess,
  privilegeLevel,
  readSlotsFromExtra,
  zioGrantableRanks,
} from "@/lib/ranks";
import { SUPREME_CREATOR_BANNER_ID, hasSupremeCreatorBannerAccess } from "@/lib/shop";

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

describe("Hierarquia Zio Company & Trava Suprema Creator", () => {
  it("orders Creator > Sub-Creator > Zio Company > HeadAdmin > Admin > Officer > Member", () => {
    expect(privilegeLevel("Creator", CREATOR_ROBLOX_ID)).toBe(100);
    expect(privilegeLevel("Sub-Creator", 2001)).toBe(80);
    expect(privilegeLevel("Zio Company", 2002)).toBe(60);
    expect(privilegeLevel("HeadAdmin", 2003)).toBe(40);
    expect(privilegeLevel("Soldado", 2004, ["admin"])).toBe(30);
    expect(privilegeLevel("2º Tenente", 2005)).toBe(20);
    expect(privilegeLevel("Soldado", 2006)).toBe(10);
  });

  it("allows Zio Company to act on HeadAdmin and Admin, never on Creator or Sub-Creator", () => {
    expect(canZioActOnTarget("Zio Company", 2002, null, "HeadAdmin", 2003, null)).toBe(true);
    expect(canZioActOnTarget("Zio Company", 2002, null, "Soldado", 2006, null)).toBe(true);
    expect(canZioActOnTarget("Zio Company", 2002, null, "Sub-Creator", 2001, null)).toBe(false);
    expect(canZioActOnTarget("Zio Company", 2002, null, "Creator", CREATOR_ROBLOX_ID, null)).toBe(
      false,
    );
    expect(hasZioPanelAccess("Zio Company", 2002)).toBe(true);
    expect(hasZioPanelAccess("HeadAdmin", 2003)).toBe(false);
    expect(zioGrantableRanks("Zio Company", 2002)).not.toContain("Creator");
    expect(zioGrantableRanks("Zio Company", 2002)).not.toContain("Sub-Creator");
    expect(zioGrantableRanks("Zio Company", 2002)).not.toContain("Zio Company");
    expect(zioGrantableRanks("Zio Company", 2002)).toContain("HeadAdmin");
  });

  it("exclusively locks Banner Supremo Creator to rip_zio850 (5858801016)", () => {
    expect(hasSupremeCreatorBannerAccess(CREATOR_ROBLOX_ID, "Creator", "rip_zio850")).toBe(true);
    expect(hasSupremeCreatorBannerAccess(999999, "Sub-Creator", "OutroMilitar")).toBe(false);
    expect(hasSupremeCreatorBannerAccess(999999, "Zio Company", "ZioOp")).toBe(false);
  });
});

describe("Slots selecionáveis, personalização, comandos Zio e persistência global", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    clearVerifiedSession();
    clearSavedAccounts();
    resetMockStoreMemoryForTest();
  });

  it("blocks non-Creator from buying or equipping Supreme Creator Banner", async () => {
    const client = createMockSupabaseClient();
    await signInAs(client, { robloxId: 777777, nick: "SoldadoComum", rank: "Soldado" });

    const buyRes = await client.rpc("buy_item", { _item: SUPREME_CREATOR_BANNER_ID });
    expect(buyRes.error).not.toBeNull();

    const equipRes = await client.rpc("equip_item", {
      _kind: "banner",
      _item: SUPREME_CREATOR_BANNER_ID,
    });
    expect(equipRes.error).not.toBeNull();
  });

  it("preserves 1T coins, ranks, unlocked slots, and custom banner/tag/title across re-login", async () => {
    const client = createMockSupabaseClient();

    // Creator grants 1T coins, unlocks 2 slots, promotes Slot 2 and gives a banner/tag
    await signInAs(client, {
      robloxId: CREATOR_ROBLOX_ID,
      nick: "rip_zio850",
      rank: "Creator",
      fixedRank: true,
    });

    await signInAs(client, { robloxId: 444555, nick: "MilitarGlobal", rank: "Soldado" });
    const meRes = await client.auth.getUser();
    const memberId = meRes.data.user!.id;

    // Unlock slot 2 via Creator command & grant 1T coins
    await signInAs(client, {
      robloxId: CREATOR_ROBLOX_ID,
      nick: "rip_zio850",
      rank: "Creator",
      fixedRank: true,
    });
    const coinRes = await client.rpc("zio_adjust_coins", {
      _user: memberId,
      _amount: 1_000_000_000_000,
    });
    expect(coinRes.error).toBeNull();
    expect(coinRes.data).toBe(1_000_000_000_500);

    const slotRes = await client.rpc("zio_manage_slots_tags", {
      _user: memberId,
      _max_slots: 2,
      _tag: "tag_elite",
      _action: "equip",
    });
    expect(slotRes.error).toBeNull();

    const rankRes = await client.rpc("zio_set_rank_division", {
      _user: memberId,
      _slot: 2,
      _rank: "1º Tenente",
      _division: "FE",
      _reason: "Promoção Slot 2",
    });
    expect(rankRes.error).toBeNull();

    // Sign back in as MilitarGlobal, customize Slot 2 and switch between Slot 1 & Slot 2
    await signInAs(client, { robloxId: 444555, nick: "MilitarGlobal", rank: "Soldado" });
    const buyBanner = await client.rpc("buy_item", { _item: "banner_ondas_neon" });
    expect(buyBanner.error).toBeNull();

    const cust = await client.rpc("customize_slot", {
      _slot: 2,
      _banner: "banner_ondas_neon",
      _tag: "tag_elite",
      _title: "Operações Especiais",
    });
    expect(cust.error).toBeNull();

    const switchRes = await client.rpc("select_active_slot", { _slot: 2 });
    expect(switchRes.error).toBeNull();

    // Sign out and verify back in -> everything remains permanently saved!
    await client.auth.signOut();
    await signInAs(client, { robloxId: 444555, nick: "MilitarGlobal", rank: "Soldado" });

    const { data: profile } = await client.from("profiles").select("*").eq("id", memberId).single();
    expect(profile).not.toBeNull();
    const prof = profile as Record<string, unknown>;
    expect(prof["rank"]).toBe("1º Tenente");
    expect(prof["division"]).toBe("FE");
    expect(prof["equipped_tag"]).toBe("tag_elite");
    expect(Number(prof["coins"])).toBeGreaterThan(1_000_000_000_000 - 100_000);
    const slotRead = readSlotsFromExtra(
      prof["extra_data"],
      String(prof["rank"]),
      prof["division"] as string | null,
    );
    expect(slotRead.activeSlot).toBe(2);
    expect(slotRead.maxSlots).toBe(2);
    expect(slotRead.slots[1]?.banner).toBe("banner_ondas_neon");
    expect(slotRead.slots[1]?.title).toBe("Operações Especiais");
  });

  it("prevents Zio Company from punishing or demoting Sub-Creator", async () => {
    const client = createMockSupabaseClient();
    await signInAs(client, { robloxId: 900001, nick: "SubCriadorAlvo", rank: "Recruta" });
    const subId = (await client.auth.getUser()).data.user!.id;

    await signInAs(client, { robloxId: 900002, nick: "OperadorZio", rank: "Recruta" });
    const zioId = (await client.auth.getUser()).data.user!.id;

    // Creator grants Sub-Creator and Zio Company
    await signInAs(client, {
      robloxId: CREATOR_ROBLOX_ID,
      nick: "rip_zio850",
      rank: "Creator",
      fixedRank: true,
    });
    await client.rpc("zio_set_rank_division", {
      _user: subId,
      _slot: 1,
      _rank: "Sub-Creator",
      _reason: "Cargo",
    });
    await client.rpc("zio_set_rank_division", {
      _user: zioId,
      _slot: 1,
      _rank: "Zio Company",
      _reason: "Cargo",
    });

    // Sign in as Zio Company
    await signInAs(client, { robloxId: 900002, nick: "OperadorZio", rank: "Recruta" });
    const demoteSub = await client.rpc("zio_set_rank_division", {
      _user: subId,
      _slot: 1,
      _rank: "Recruta",
      _reason: "Tentativa indevida",
    });
    expect(demoteSub.error).not.toBeNull();

    const banSub = await client.rpc("zio_punish_member", {
      _user: subId,
      _action: "temp_ban",
      _minutes: 60,
      _reason: "Tentativa indevida",
    });
    expect(banSub.error).not.toBeNull();

    const removeCoinsSub = await client.rpc("zio_adjust_coins", {
      _user: subId,
      _amount: -500,
    });
    expect(removeCoinsSub.error).not.toBeNull();
  });

  it("merges global database snapshots preserving members from both devices", () => {
    const base: GlobalStoreSnapshot = {
      revision: 3,
      updatedAt: "2026-12-07T00:00:00.000Z",
      users: [{ id: "u1", email: "roblox-1@ebperfil.local", user_metadata: {} }],
      profiles: [{ id: "u1", nick: "MilitarUm", coins: 500 }],
      user_roles: [],
      trainings: [],
      training_attendance: [],
      promotions: [],
      avisos_eb: [],
      app_settings: [],
      shop_items: [],
      user_items: [],
      vip_products: [],
      roulette_prizes: [],
      pix_orders: [],
      bank_ledger: [],
      promo_codes: [],
      promo_redemptions: [],
    };
    const incoming: GlobalStoreSnapshot = {
      ...base,
      revision: 5,
      updatedAt: "2026-12-07T00:01:00.000Z",
      users: [{ id: "u2", email: "roblox-2@ebperfil.local", user_metadata: {} }],
      profiles: [{ id: "u2", nick: "MilitarDois", coins: 1_000_000_000_000 }],
      avisos_eb: [
        {
          id: "ann-1",
          tipo: "global_announcement",
          titulo: "Aviso Global",
          mensagem: "Todos online",
        },
      ],
    };

    const merged = mergeSnapshots(base, incoming);
    expect(merged.revision).toBe(6);
    expect(merged.profiles.map((p) => p["nick"])).toEqual(["MilitarUm", "MilitarDois"]);
    expect(merged.avisos_eb).toHaveLength(1);
  });
});
