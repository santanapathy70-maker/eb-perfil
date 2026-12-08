import { beforeEach, describe, expect, it } from "vitest";
import {
  createMockSupabaseClient,
  resetMockStoreMemoryForTest,
} from "@/integrations/supabase/mock-client";
import { parseExtraData } from "@/lib/app-types";
import { clearSavedAccounts, clearVerifiedSession } from "@/lib/auth-storage";
import { CREATOR_NICK, CREATOR_ROBLOX_ID } from "@/lib/ranks";
import {
  getAllStudioItems,
  getStudioItem,
  parseStudioCommandAndGenerate,
  registerStudioItems,
  sanitizeNickPalette,
} from "@/lib/studio";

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

describe("Estúdio Gerador Procedural (Sem API Externa · 0s)", () => {
  it("gera pacote de Esportes determinístico com ícones e efeitos", () => {
    const res = parseStudioCommandAndGenerate("criar pacote de Esportes");
    expect(res.isPackage).toBe(true);
    expect(res.isThemedStore).toBe(false);
    expect(res.themeName).toBe("Pacote Esportes");
    expect(res.destination).toBe("coin_shop");
    expect(res.drafts.length).toBe(5);
    expect(res.drafts.every((d) => d.internalIcon === "trophy")).toBe(true);
    expect(res.drafts.every((d) => d.internalEffect === "rays")).toBe(true);
  });

  it("gera exatamente 5 banners limitados de Fogo", () => {
    const res = parseStudioCommandAndGenerate("criar 5 banners limitados de Fogo");
    expect(res.destination).toBe("limited_shop");
    expect(res.drafts).toHaveLength(5);
    expect(res.drafts.every((d) => d.kind === "banner")).toBe(true);
    expect(res.drafts.every((d) => d.internalIcon === "flame")).toBe(true);
    expect(res.drafts.every((d) => d.internalEffect === "embers")).toBe(true);
    expect(res.drafts.every((d) => d.destination === "limited_shop")).toBe(true);
  });

  it("gera Loja Temática Galáxia completa com todas as 6 categorias", () => {
    const res = parseStudioCommandAndGenerate("criar loja temática Galáxia");
    expect(res.isThemedStore).toBe(true);
    expect(res.themeName).toBe("Loja Galáxia Cósmica");
    expect(res.drafts).toHaveLength(6);
    const kinds = new Set(res.drafts.map((d) => d.kind));
    expect(kinds).toEqual(new Set(["banner", "frame", "tag", "nick_effect", "rank", "division"]));
    expect(res.drafts.every((d) => d.internalIcon === "sparkles")).toBe(true);
    expect(res.drafts.every((d) => d.internalEffect === "nebula")).toBe(true);
  });

  it("detecta nomes protegidos no comando automático", () => {
    const res = parseStudioCommandAndGenerate("criar pacote Creator Ouro");
    expect(res.protectedMatch.isProtected).toBe(true);
    expect(res.protectedMatch.matchedTerms).toContain("Creator");
  });
});

describe("Estúdio Gerador v2 — Lotes, Edição, Exclusão, Assinantes VIP & Paleta de Nick", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    clearVerifiedSession();
    clearSavedAccounts();
    resetMockStoreMemoryForTest();
    registerStudioItems([]);
  });

  it("permite publicar lote, editar item manualmente e excluir por lote/loja temática", async () => {
    const client = createMockSupabaseClient();
    await signInAs(client, { robloxId: CREATOR_ROBLOX_ID, nick: CREATOR_NICK, rank: "Creator" });

    const generated = parseStudioCommandAndGenerate("criar loja temática Galáxia", {
      isCreator: true,
    });
    const batchRes = await client.rpc("studio_create_batch", {
      _drafts: generated.drafts,
    });
    expect(batchRes.error).toBeNull();
    const batchData = batchRes.data as {
      publishedCount: number;
      pendingCount: number;
      itemIds: string[];
    };
    expect(batchData.publishedCount).toBe(6);
    expect(batchData.pendingCount).toBe(0);
    expect(getAllStudioItems()).toHaveLength(6);

    // Editar o primeiro item (mudar nome, ícone, efeito e destino para limitada)
    const firstId = batchData.itemIds[0]!;
    const updateRes = await client.rpc("studio_update_item", {
      _id: firstId,
      _name: "Banner Nebulosa Editado",
      _short_text: "NEBULA X",
      _subtitle: "Atualizado no Estúdio",
      _inner_color: "ciano",
      _border_color: "dourado",
      _internal_icon: "crown",
      _internal_effect: "lightning",
      _theme_name: "Loja Galáxia Cósmica",
      _destination: "limited_shop",
      _price_coins: 99999,
      _max_stock: 7,
    });
    expect(updateRes.error).toBeNull();
    const updatedItem = getStudioItem(firstId)!;
    expect(updatedItem.name).toBe("Banner Nebulosa Editado");
    expect(updatedItem.internalIcon).toBe("crown");
    expect(updatedItem.internalEffect).toBe("lightning");
    expect(updatedItem.destination).toBe("limited_shop");
    expect(updatedItem.maxStock).toBe(7);

    // Excluir toda a Loja Temática de uma só vez
    const delBatchRes = await client.rpc("studio_delete_batch", {
      _theme_name: "Loja Galáxia Cósmica",
    });
    expect(delBatchRes.error).toBeNull();
    expect((delBatchRes.data as { deletedCount: number }).deletedCount).toBe(6);
    expect(getAllStudioItems()).toHaveLength(0);
  });

  it("bloqueia exclusão/publicação direta de nomes protegidos por Admins comuns", async () => {
    const client = createMockSupabaseClient();
    await signInAs(client, { robloxId: CREATOR_ROBLOX_ID, nick: CREATOR_NICK, rank: "Creator" });
    const creatorItemRes = await client.rpc("studio_create_item", {
      _kind: "banner",
      _name: "Banner Creator Real",
      _inner_color: "dourado",
      _border_color: "prismatico",
      _destination: "coin_shop",
      _price_coins: 5000,
    });
    const creatorItemId = (creatorItemRes.data as { itemId: string }).itemId;

    await signInAs(client, { robloxId: 9201, nick: "admin_omega", rank: "HeadAdmin" });
    const adminProf = (
      await client.from("profiles").select("id").eq("nick", "admin_omega").single()
    ).data as { id: string };

    await client.auth.signOut();
    await signInAs(client, { robloxId: CREATOR_ROBLOX_ID, nick: CREATOR_NICK, rank: "Creator" });
    await client.from("user_roles").insert({ user_id: adminProf.id, role: "admin" });
    await client.rpc("studio_grant_access", { _user: adminProf.id, _granted: true });

    // Admin tenta excluir item protegido do Creator -> bloqueado
    await client.auth.signOut();
    await signInAs(client, { robloxId: 9201, nick: "admin_omega", rank: "HeadAdmin" });
    const blockedDel = await client.rpc("studio_delete_item", { _id: creatorItemId });
    expect(blockedDel.error).not.toBeNull();

    // Admin publica lote contendo item com nome protegido "Zio Company" -> vai para aprovação
    const protCmd = parseStudioCommandAndGenerate("criar 1 banner Zio Company Fogo");
    expect(protCmd.protectedMatch.isProtected).toBe(true);
    const protectedDrafts = protCmd.drafts.map((d) => ({
      ...d,
      name: "Banner Zio Company Fogo",
    }));
    const batchAdmin = await client.rpc("studio_create_batch", { _drafts: protectedDrafts });
    expect(batchAdmin.error).toBeNull();
    expect((batchAdmin.data as { pendingCount: number }).pendingCount).toBe(1);
    expect((batchAdmin.data as { publishedCount: number }).publishedCount).toBe(0);
  });

  it("gerencia assinaturas VIP da Loja exclusivamente pelo Creator", async () => {
    const client = createMockSupabaseClient();
    await signInAs(client, { robloxId: CREATOR_ROBLOX_ID, nick: CREATOR_NICK, rank: "Creator" });
    await signInAs(client, { robloxId: 9301, nick: "militar_vip", rank: "Soldado" });
    const targetProf = (
      await client.from("profiles").select("id").eq("nick", "militar_vip").single()
    ).data as { id: string };

    // Jogador comum NÃO pode conceder VIP
    const blockedVip = await client.rpc("creator_manage_vip_subscription", {
      _user: targetProf.id,
      _action: "grant",
      _tier: "vip_19",
      _days: 30,
    });
    expect(blockedVip.error).not.toBeNull();

    // Creator concede VIP Supremo R$ 19,90 por 30 dias
    await client.auth.signOut();
    await signInAs(client, { robloxId: CREATOR_ROBLOX_ID, nick: CREATOR_NICK, rank: "Creator" });
    const grantRes = await client.rpc("creator_manage_vip_subscription", {
      _user: targetProf.id,
      _action: "grant",
      _tier: "vip_19",
      _days: 30,
    });
    expect(grantRes.error).toBeNull();

    let profAfter = (
      await client
        .from("profiles")
        .select("extra_data, equipped_tag")
        .eq("id", targetProf.id)
        .single()
    ).data as { extra_data: unknown; equipped_tag: string | null };
    let extra = parseExtraData(profAfter.extra_data);
    expect(extra.vip_tier).toBe("vip_19");
    expect(extra.vip_activated_at).toBeTruthy();
    expect(extra.vip_expires_at).toBeTruthy();
    expect(profAfter.equipped_tag).toBe("tag_vip");

    const firstExpiryMs = new Date(extra.vip_expires_at!).getTime();

    // Creator renova +30 dias
    const renewRes = await client.rpc("creator_manage_vip_subscription", {
      _user: targetProf.id,
      _action: "renew",
      _days: 30,
    });
    expect(renewRes.error).toBeNull();
    profAfter = (
      await client
        .from("profiles")
        .select("extra_data, equipped_tag")
        .eq("id", targetProf.id)
        .single()
    ).data as { extra_data: unknown; equipped_tag: string | null };
    extra = parseExtraData(profAfter.extra_data);
    expect(new Date(extra.vip_expires_at!).getTime()).toBeGreaterThan(firstExpiryMs);

    // Creator cancela assinatura
    const cancelRes = await client.rpc("creator_manage_vip_subscription", {
      _user: targetProf.id,
      _action: "cancel",
    });
    expect(cancelRes.error).toBeNull();
    profAfter = (
      await client
        .from("profiles")
        .select("extra_data, equipped_tag")
        .eq("id", targetProf.id)
        .single()
    ).data as { extra_data: unknown; equipped_tag: string | null };
    extra = parseExtraData(profAfter.extra_data);
    expect(extra.vip_tier).toBeNull();
    expect(extra.vip_expires_at).toBeNull();
    expect(profAfter.equipped_tag).toBeNull();
  });

  it("salva Paleta Individual do Nick para todos e restringe Modo Prismático Creator", async () => {
    expect(
      sanitizeNickPalette(
        {
          mode: "creator_prismatic_letters",
          color1: "#ff0000",
          color2: "#00ff00",
          glow: true,
          pulse: false,
          letterColors: ["#ff0000", "#00ff00"],
        },
        false,
      ),
    ).toBeNull();

    const client = createMockSupabaseClient();
    await signInAs(client, { robloxId: 9401, nick: "cabo_alpha", rank: "Cabo" });

    // Cabo comum salva degradê de 2 cores com sucesso
    const saveGrad = await client.rpc("save_nick_palette", {
      _palette: {
        mode: "gradient",
        color1: "#22d3ee",
        color2: "#3b82f6",
        glow: true,
        pulse: true,
        letterColors: [],
      },
    });
    expect(saveGrad.error).toBeNull();

    // Cabo comum NÃO pode ativar Modo Prismático Creator
    const blockedPrism = await client.rpc("save_nick_palette", {
      _palette: {
        mode: "creator_prismatic_letters",
        color1: "#fde047",
        color2: "#ec4899",
        glow: true,
        pulse: false,
        letterColors: ["#ef4444", "#22c55e", "#38bdf8"],
      },
    });
    expect(blockedPrism.error).not.toBeNull();

    // Creator ativa Modo Prismático Creator (letra por letra + chat snapshot)
    await client.auth.signOut();
    await signInAs(client, { robloxId: CREATOR_ROBLOX_ID, nick: CREATOR_NICK, rank: "Creator" });
    const creatorSave = await client.rpc("save_nick_palette", {
      _palette: {
        mode: "creator_prismatic_letters",
        color1: "#fde047",
        color2: "#38bdf8",
        glow: true,
        pulse: true,
        letterColors: ["#ff5c77", "#ffb703", "#4ade80", "#38bdf8"],
      },
    });
    expect(creatorSave.error).toBeNull();

    // Posta no chat e confirma snapshot da paleta
    const chatPost = await client.rpc("post_community_chat", {
      _message: "Teste paleta prismática!",
    });
    expect(chatPost.error).toBeNull();

    const chatRows = (await client.from("avisos_eb").select("*").eq("tipo", "community_chat"))
      .data as Array<{ dados: Record<string, unknown> }>;
    expect(chatRows[0]!.dados["isCreatorSender"]).toBe(true);
    expect((chatRows[0]!.dados["nickPalette"] as Record<string, unknown>)["mode"]).toBe(
      "creator_prismatic_letters",
    );

    // Remover paleta restaura para null
    const clearRes = await client.rpc("save_nick_palette", { _palette: null });
    expect(clearRes.error).toBeNull();
  });
});
