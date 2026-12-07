import { beforeEach, describe, expect, it } from "vitest";
import {
  createMockSupabaseClient,
  resetMockStoreMemoryForTest,
} from "@/integrations/supabase/mock-client";
import { parseExtraData } from "@/lib/app-types";
import { clearSavedAccounts, clearVerifiedSession } from "@/lib/auth-storage";
import { CREATOR_ROBLOX_ID, readSlotCosmetics, readSlotsFromExtra } from "@/lib/ranks";
import {
  CREATOR_PRISMATIC_FRAME_ID,
  CREATOR_PRISMATIC_IDS,
  CREATOR_PRISMATIC_NICK_ID,
  CREATOR_PRISMATIC_TAG_ID,
  SUPREME_CREATOR_BANNER_ID,
  frameInfo,
  hasCreatorPrismaticAccess,
  isCreatorExclusiveCosmetic,
  nickEffectInfo,
  tagInfo,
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

describe("Conjunto Exclusivo Prismático do Creator & Inventário Global", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    clearVerifiedSession();
    clearSavedAccounts();
    resetMockStoreMemoryForTest();
  });

  it("exposes valid metadata and hard Creator access checks", () => {
    expect(CREATOR_PRISMATIC_IDS).toEqual([
      CREATOR_PRISMATIC_TAG_ID,
      CREATOR_PRISMATIC_FRAME_ID,
      CREATOR_PRISMATIC_NICK_ID,
    ]);
    expect(tagInfo(CREATOR_PRISMATIC_TAG_ID)?.name).toBe("CREATOR");
    expect(frameInfo(CREATOR_PRISMATIC_FRAME_ID)?.creatorOnly).toBe(true);
    expect(nickEffectInfo(CREATOR_PRISMATIC_NICK_ID)?.creatorOnly).toBe(true);

    expect(isCreatorExclusiveCosmetic(CREATOR_PRISMATIC_TAG_ID)).toBe(true);
    expect(isCreatorExclusiveCosmetic(CREATOR_PRISMATIC_FRAME_ID)).toBe(true);
    expect(isCreatorExclusiveCosmetic(CREATOR_PRISMATIC_NICK_ID)).toBe(true);
    expect(isCreatorExclusiveCosmetic(SUPREME_CREATOR_BANNER_ID)).toBe(true);
    expect(isCreatorExclusiveCosmetic("frame_ouro")).toBe(false);

    expect(hasCreatorPrismaticAccess(CREATOR_ROBLOX_ID, "Creator", "rip_zio850")).toBe(true);
    expect(hasCreatorPrismaticAccess(999001, "Sub-Creator", "OutroSub")).toBe(false);
    expect(hasCreatorPrismaticAccess(999002, "Zio Company", "OutroZio")).toBe(false);
    expect(hasCreatorPrismaticAccess(999003, "HeadAdmin", "OutroHead")).toBe(false);
    expect(hasCreatorPrismaticAccess(999004, "Soldado", "OutroSoldado")).toBe(false);
  });

  it("strictly blocks Sub-Creator, Zio Company, HeadAdmin, and Soldiers from Creator Prismatic items", async () => {
    const client = createMockSupabaseClient();

    for (const account of [
      { robloxId: 910001, nick: "SubCreatorTeste", rank: "Sub-Creator" },
      { robloxId: 910002, nick: "ZioCompTeste", rank: "Zio Company" },
      { robloxId: 910003, nick: "HeadAdminTeste", rank: "HeadAdmin" },
      { robloxId: 910004, nick: "SoldadoTeste", rank: "Soldado" },
    ]) {
      await signInAs(client, account);

      for (const [kind, item] of [
        ["tag", CREATOR_PRISMATIC_TAG_ID],
        ["frame", CREATOR_PRISMATIC_FRAME_ID],
        ["nick_effect", CREATOR_PRISMATIC_NICK_ID],
        ["banner", SUPREME_CREATOR_BANNER_ID],
      ] as const) {
        const res = await client.rpc("equip_item", { _kind: kind, _item: item });
        expect(res.error).not.toBeNull();
      }

      const buyRes = await client.rpc("buy_item", { _item: CREATOR_PRISMATIC_TAG_ID });
      expect(buyRes.error).not.toBeNull();

      const slotRes = await client.rpc("customize_slot", {
        _slot: 1,
        _banner: SUPREME_CREATOR_BANNER_ID,
        _tag: CREATOR_PRISMATIC_TAG_ID,
        _nick_effect: CREATOR_PRISMATIC_NICK_ID,
        _title: "Tentativa",
      });
      expect(slotRes.error).not.toBeNull();
    }
  });

  it("grants Creator all Prismatic items automatically and persists equip/unequip toggles globally and across slots", async () => {
    const client = createMockSupabaseClient();
    await signInAs(client, {
      robloxId: CREATOR_ROBLOX_ID,
      nick: "rip_zio850",
      rank: "Creator",
      fixedRank: true,
    });
    const creatorId = (await client.auth.getUser()).data.user!.id;

    // Creator nunca recebe tag visual Admin, mas recebe todos os itens prismáticos
    const { data: initialRoles } = await client
      .from("user_roles")
      .select("role")
      .eq("user_id", creatorId);
    const roleList = Array.isArray(initialRoles)
      ? (initialRoles as Array<{ role: string }>).map((r) => r.role)
      : [];
    expect(roleList).not.toContain("admin");
    expect(roleList).toContain("owner");

    // Desequipa Tag, Moldura e Nick Prismáticos
    expect((await client.rpc("equip_item", { _kind: "tag" })).error).toBeNull();
    expect((await client.rpc("equip_item", { _kind: "frame" })).error).toBeNull();
    expect((await client.rpc("equip_item", { _kind: "nick_effect" })).error).toBeNull();

    let profRes = await client.from("profiles").select("*").eq("id", creatorId).single();
    let prof = profRes.data as Record<string, unknown>;
    expect(prof["equipped_tag"]).toBeNull();
    expect(prof["equipped_frame"]).toBeNull();
    expect(parseExtraData(prof["extra_data"]).equipped_nick_effect).toBeNull();

    // Equipa novamente Tag, Moldura e Nick Prismáticos
    expect(
      (await client.rpc("equip_item", { _kind: "tag", _item: CREATOR_PRISMATIC_TAG_ID })).error,
    ).toBeNull();
    expect(
      (await client.rpc("equip_item", { _kind: "frame", _item: CREATOR_PRISMATIC_FRAME_ID })).error,
    ).toBeNull();
    expect(
      (await client.rpc("equip_item", { _kind: "nick_effect", _item: CREATOR_PRISMATIC_NICK_ID }))
        .error,
    ).toBeNull();

    // Sai e entra novamente para comprovar salvamento permanente
    await client.auth.signOut();
    await signInAs(client, {
      robloxId: CREATOR_ROBLOX_ID,
      nick: "rip_zio850",
      rank: "Creator",
      fixedRank: true,
    });
    profRes = await client.from("profiles").select("*").eq("id", creatorId).single();
    prof = profRes.data as Record<string, unknown>;
    expect(prof["equipped_tag"]).toBe(CREATOR_PRISMATIC_TAG_ID);
    expect(prof["equipped_frame"]).toBe(CREATOR_PRISMATIC_FRAME_ID);
    expect(parseExtraData(prof["extra_data"]).equipped_nick_effect).toBe(CREATOR_PRISMATIC_NICK_ID);
  });

  it("supports equipping and unequipping owned Inventário items (banners, frames, tags, nick effects, divisions, limited ranks) per slot", async () => {
    const client = createMockSupabaseClient();
    await signInAs(client, { robloxId: 920001, nick: "InventarioTester", rank: "Soldado" });
    const memberId = (await client.auth.getUser()).data.user!.id;

    // Creator libera 15T coins para o militar comprar itens normais e limitados
    await signInAs(client, {
      robloxId: CREATOR_ROBLOX_ID,
      nick: "rip_zio850",
      rank: "Creator",
      fixedRank: true,
    });
    await client.rpc("zio_adjust_coins", { _user: memberId, _amount: 15_000_000_000_000 });

    await signInAs(client, { robloxId: 920001, nick: "InventarioTester", rank: "Soldado" });
    expect((await client.rpc("unlock_slot_coins")).error).toBeNull();
    expect((await client.rpc("buy_item", { _item: "banner_ondas_neon" })).error).toBeNull();
    expect((await client.rpc("buy_item", { _item: "frame_neon_rgb" })).error).toBeNull();
    expect((await client.rpc("buy_item", { _item: "tag_guerreiro_neon" })).error).toBeNull();
    expect((await client.rpc("buy_item", { _item: "nick_fogo_pulsante" })).error).toBeNull();
    expect((await client.rpc("buy_item", { _item: "div_fantasma" })).error).toBeNull();
    expect(
      (await client.rpc("buy_limited_item", { _id: "lim_rank_general_imperial_item" })).error,
    ).toBeNull();

    // Equipa itens especificamente no Slot 2 sem sujar Slot 1
    expect(
      (
        await client.rpc("equip_item", {
          _kind: "banner",
          _item: "banner_ondas_neon",
          _slot: 2,
        })
      ).error,
    ).toBeNull();
    expect(
      (
        await client.rpc("equip_item", {
          _kind: "nick_effect",
          _item: "nick_fogo_pulsante",
          _slot: 2,
        })
      ).error,
    ).toBeNull();
    expect(
      (
        await client.rpc("equip_item", {
          _kind: "division_special",
          _item: "div_fantasma",
          _slot: 2,
        })
      ).error,
    ).toBeNull();

    // Verifica que Slot 2 recebeu os cosméticos e ativa Slot 2
    expect((await client.rpc("select_active_slot", { _slot: 2 })).error).toBeNull();
    let profRes = await client.from("profiles").select("*").eq("id", memberId).single();
    let prof = profRes.data as Record<string, unknown>;
    expect(parseExtraData(prof["extra_data"]).equipped_banner).toBe("banner_ondas_neon");
    expect(parseExtraData(prof["extra_data"]).equipped_nick_effect).toBe("nick_fogo_pulsante");
    expect(prof["division"]).toBe("DIV-FANTASMA");

    // Desequipa Patente Limitada no Slot 1 e restaura patente base ("Soldado")
    expect((await client.rpc("select_active_slot", { _slot: 1 })).error).toBeNull();
    profRes = await client.from("profiles").select("*").eq("id", memberId).single();
    prof = profRes.data as Record<string, unknown>;
    expect(prof["rank"]).toBe("General Imperial");

    expect((await client.rpc("equip_item", { _kind: "rank", _slot: 1 })).error).toBeNull();
    profRes = await client.from("profiles").select("*").eq("id", memberId).single();
    prof = profRes.data as Record<string, unknown>;
    expect(prof["rank"]).toBe("Soldado");

    // Pode reequipar General Imperial diretamente pelo inventário depois
    expect(
      (await client.rpc("equip_item", { _kind: "rank", _item: "General Imperial", _slot: 1 }))
        .error,
    ).toBeNull();
    await client.auth.signOut();
    await signInAs(client, { robloxId: 920001, nick: "InventarioTester", rank: "Soldado" });
    profRes = await client.from("profiles").select("*").eq("id", memberId).single();
    prof = profRes.data as Record<string, unknown>;
    expect(prof["rank"]).toBe("General Imperial");

    const slotsCheck = readSlotsFromExtra(prof["extra_data"], String(prof["rank"]), null);
    expect(slotsCheck.maxSlots).toBe(2);
    expect(readSlotCosmetics(prof["extra_data"], 2)).toEqual({
      nickEffect: "nick_fogo_pulsante",
      specialDivision: "DIV-FANTASMA",
    });
  });
});
