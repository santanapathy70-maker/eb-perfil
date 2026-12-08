import { beforeEach, describe, expect, it } from "vitest";
import {
  createMockSupabaseClient,
  resetMockStoreMemoryForTest,
} from "@/integrations/supabase/mock-client";
import { clearSavedAccounts, clearVerifiedSession } from "@/lib/auth-storage";
import { CREATOR_NICK, CREATOR_ROBLOX_ID, rankInfo } from "@/lib/ranks";
import { divisionInfo } from "@/lib/divisions";
import { bannerInfo, frameInfo, nickEffectInfo, tagInfo } from "@/lib/shop";
import {
  canUserAccessStudio,
  deriveAutoAnimations,
  detectProtectedStudioNames,
  getStudioItem,
  registerStudioItems,
  sanitizePaymentUrl,
  sanitizeStudioImageUrl,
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

describe("Estúdio de Criação — Domínio & Trava de Segurança", () => {
  it("detects protected names and leetspeak/accent variations", () => {
    expect(detectProtectedStudioNames(["Patente Creator Suprema"]).isProtected).toBe(true);
    expect(detectProtectedStudioNames(["Sub Creator Elite"]).matchedTerms).toContain("Sub-Creator");
    expect(detectProtectedStudioNames(["Sub-Creator Tático"]).matchedTerms).toContain(
      "Sub-Creator",
    );
    expect(detectProtectedStudioNames(["Zio Company Oficial"]).matchedTerms).toContain(
      "Zio Company",
    );
    expect(detectProtectedStudioNames(["Cr34t0r Elite"]).isProtected).toBe(true);
    expect(detectProtectedStudioNames(["Z10 C0mp4ny"]).isProtected).toBe(true);
    expect(detectProtectedStudioNames(["Divisão Águia Dourada"]).isProtected).toBe(false);
  });

  it("derives automatic animations and sanitizes image/payment URLs safely", () => {
    const anims = deriveAutoAnimations({
      kind: "frame",
      innerColor: "dourado",
      borderColor: "prismatico",
      hasImage: true,
      nickTextStyle: "prismatic",
    });
    expect(anims).toContain("pulse_glow");
    expect(anims).toContain("orbit_spin");
    expect(anims).toContain("floating_particles");
    expect(anims).toContain("prismatic_letters");

    expect(sanitizeStudioImageUrl("javascript:alert(1)")).toBeNull();
    expect(sanitizeStudioImageUrl("data:image/svg+xml;base64,PHN2Zz4=")).toBeNull();
    expect(sanitizeStudioImageUrl("https://cdn.example.com/badge.png")).toBe(
      "https://cdn.example.com/badge.png",
    );
    expect(sanitizeStudioImageUrl("data:image/png;base64,iVBORw0KGgo=")).toBe(
      "data:image/png;base64,iVBORw0KGgo=",
    );
    expect(sanitizePaymentUrl("javascript:evil()")).toBeNull();
    expect(sanitizePaymentUrl("https://mpago.la/test123")).toBe("https://mpago.la/test123");
  });

  it("enforces access helper only for Creator or expressly authorized Admins", () => {
    expect(canUserAccessStudio(CREATOR_ROBLOX_ID, CREATOR_NICK, "Creator", {})).toBe(true);
    expect(canUserAccessStudio(1111, "admin_sem_perm", "HeadAdmin", {}, ["admin"])).toBe(false);
    expect(
      canUserAccessStudio(1111, "admin_autorizado", "HeadAdmin", { studio_access: true }, [
        "admin",
      ]),
    ).toBe(true);
    expect(canUserAccessStudio(2222, "soldado_comum", "Soldado", { studio_access: true }, [])).toBe(
      false,
    );
  });
});

describe("Estúdio de Criação — RPCs, Destinos, Aprovações e Persistência", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    clearVerifiedSession();
    clearSavedAccounts();
    resetMockStoreMemoryForTest();
    registerStudioItems([]);
  });

  it("lets Creator grant/revoke Estúdio access and blocks unauthorized users", async () => {
    const client = createMockSupabaseClient();

    await signInAs(client, { robloxId: CREATOR_ROBLOX_ID, nick: CREATOR_NICK, rank: "Creator" });
    await signInAs(client, { robloxId: 9001, nick: "admin_bravo", rank: "Soldado" });
    const adminRes = await client.from("profiles").select("id").eq("nick", "admin_bravo").single();
    const adminProfile = adminRes.data as { id: string } | null;
    expect(adminProfile).not.toBeNull();

    // Soldado comum não pode acessar Estúdio
    const blockedRes = await client.rpc("studio_create_item", {
      _kind: "tag",
      _name: "Tag Bloqueada",
      _short_text: "BLK",
      _inner_color: "azul",
      _border_color: "dourado",
      _destination: "coin_shop",
      _price_coins: 1000,
    });
    expect(blockedRes.error).not.toBeNull();

    // Non-creator não pode conceder acesso ao Estúdio
    const grantBlocked = await client.rpc("studio_grant_access", {
      _user: adminProfile!.id,
      _granted: true,
    });
    expect(grantBlocked.error).not.toBeNull();

    // Creator promove para admin e libera o Estúdio
    await client.auth.signOut();
    await signInAs(client, { robloxId: CREATOR_ROBLOX_ID, nick: CREATOR_NICK, rank: "Creator" });
    await client.from("user_roles").insert({ user_id: adminProfile!.id, role: "admin" });

    const grantOk = await client.rpc("studio_grant_access", {
      _user: adminProfile!.id,
      _granted: true,
    });
    expect(grantOk.error).toBeNull();

    // Admin autorizado consegue criar item normal na Loja de Moedas
    await client.auth.signOut();
    await signInAs(client, { robloxId: 9001, nick: "admin_bravo", rank: "Soldado" });
    const createdTag = await client.rpc("studio_create_item", {
      _kind: "tag",
      _name: "Tropa Relâmpago",
      _short_text: "⚡ RELÂMPAGO",
      _inner_color: "azul",
      _border_color: "ciano",
      _destination: "coin_shop",
      _price_coins: 2500,
    });
    expect(createdTag.error).toBeNull();
    const resData = createdTag.data as { status: string; itemId: string };
    expect(resData.status).toBe("published");
    expect(tagInfo(resData.itemId)?.name).toBe("⚡ RELÂMPAGO");

    // Creator revoga o acesso e Admin volta a ser bloqueado
    await client.auth.signOut();
    await signInAs(client, { robloxId: CREATOR_ROBLOX_ID, nick: CREATOR_NICK, rank: "Creator" });
    const revokeOk = await client.rpc("studio_grant_access", {
      _user: adminProfile!.id,
      _granted: false,
    });
    expect(revokeOk.error).toBeNull();

    await client.auth.signOut();
    await signInAs(client, { robloxId: 9001, nick: "admin_bravo", rank: "Soldado" });
    const blockedAfterRevoke = await client.rpc("studio_create_item", {
      _kind: "tag",
      _name: "Tag Pós-Revogação",
      _short_text: "REV",
      _inner_color: "vermelho",
      _border_color: "branco",
      _destination: "coin_shop",
      _price_coins: 1000,
    });
    expect(blockedAfterRevoke.error).not.toBeNull();
  });

  it("enforces protected-name approval workflow: Admins require Creator approval, Creator publishes directly", async () => {
    const client = createMockSupabaseClient();

    await signInAs(client, { robloxId: CREATOR_ROBLOX_ID, nick: CREATOR_NICK, rank: "Creator" });
    await signInAs(client, { robloxId: 9002, nick: "admin_tatico", rank: "HeadAdmin" });
    const adminRes = await client.from("profiles").select("id").eq("nick", "admin_tatico").single();
    const adminProfile = adminRes.data as { id: string } | null;

    await client.auth.signOut();
    await signInAs(client, { robloxId: CREATOR_ROBLOX_ID, nick: CREATOR_NICK, rank: "Creator" });
    await client.from("user_roles").insert({ user_id: adminProfile!.id, role: "admin" });
    await client.rpc("studio_grant_access", { _user: adminProfile!.id, _granted: true });

    // Admin autorizado tenta criar patente com "Zio Company" -> vai para aprovação do Creator
    await client.auth.signOut();
    await signInAs(client, { robloxId: 9002, nick: "admin_tatico", rank: "HeadAdmin" });
    const pendingRes = await client.rpc("studio_create_item", {
      _kind: "rank",
      _name: "Guardião Zio Company",
      _short_text: "GZIO",
      _inner_color: "roxo",
      _border_color: "dourado",
      _destination: "coin_shop",
      _price_coins: 50000,
    });
    expect(pendingRes.error).toBeNull();
    const pendingPayload = pendingRes.data as {
      status: string;
      matchedTerms: string[];
      requestId: string;
    };
    expect(pendingPayload.status).toBe("pending_approval");
    expect(pendingPayload.matchedTerms).toContain("Zio Company");
    expect(getStudioItem("Guardião Zio Company")).toBeNull();

    // Admin não pode aprovar a própria solicitação
    const selfApprove = await client.rpc("studio_decide_approval", {
      _id: pendingPayload.requestId,
      _approve: true,
    });
    expect(selfApprove.error).not.toBeNull();

    // Creator aprova e publica permanentemente
    await client.auth.signOut();
    await signInAs(client, { robloxId: CREATOR_ROBLOX_ID, nick: CREATOR_NICK, rank: "Creator" });
    const approveRes = await client.rpc("studio_decide_approval", {
      _id: pendingPayload.requestId,
      _approve: true,
    });
    expect(approveRes.error).toBeNull();
    const approvedRank = rankInfo("Guardião Zio Company");
    expect(approvedRank.studioItem?.name).toBe("Guardião Zio Company");

    // Creator cria diretamente um Banner protegido "Creator Supremo" sem travar em fila
    const directRes = await client.rpc("studio_create_item", {
      _kind: "banner",
      _name: "Banner Creator Cósmico",
      _short_text: "CREATOR",
      _inner_color: "prismatico",
      _border_color: "dourado",
      _destination: "inventory_creator",
    });
    expect(directRes.error).toBeNull();
    expect((directRes.data as { status: string }).status).toBe("published");
  });

  it("supports all 6 kinds and all 4 destinations with stock, Pix/link purchase, and persistence", async () => {
    const client = createMockSupabaseClient();
    await signInAs(client, { robloxId: CREATOR_ROBLOX_ID, nick: CREATOR_NICK, rank: "Creator" });

    // 1. inventory_creator (Frame)
    const frameRes = await client.rpc("studio_create_item", {
      _kind: "frame",
      _name: "Moldura Solar Creator",
      _inner_color: "dourado",
      _border_color: "vermelho",
      _image_url: "https://example.com/crown.png",
      _destination: "inventory_creator",
    });
    const frameItemId = (frameRes.data as { itemId: string }).itemId;
    expect(frameInfo(frameItemId)?.studioItem?.imageUrl).toBe("https://example.com/crown.png");

    // Creator consegue equipar item inventory_creator diretamente
    const creatorEquipFrame = await client.rpc("equip_item", {
      _kind: "frame",
      _item: frameItemId,
    });
    expect(creatorEquipFrame.error).toBeNull();

    // 2. coin_shop (Nick Effect split_letters)
    const nickRes = await client.rpc("studio_create_item", {
      _kind: "nick_effect",
      _name: "Nick Arco Fogo",
      _inner_color: "laranja",
      _border_color: "dourado",
      _nick_text_style: "split_letters",
      _nick_letter_colors: ["#ef4444", "#eab308", "#38bdf8"],
      _destination: "coin_shop",
      _price_coins: 1200,
    });
    const nickItemId = (nickRes.data as { itemId: string }).itemId;
    expect(nickEffectInfo(nickItemId)?.studioItem?.nickLetterColors).toEqual([
      "#ef4444",
      "#eab308",
      "#38bdf8",
    ]);

    // 3. limited_shop (Division com estoque = 1)
    const divRes = await client.rpc("studio_create_item", {
      _kind: "division",
      _name: "Comando Estelar Alfa",
      _short_text: "CEA",
      _inner_color: "roxo",
      _border_color: "ciano",
      _destination: "limited_shop",
      _price_coins: 10000,
      _max_stock: 1,
    });
    const divItemId = (divRes.data as { itemId: string }).itemId;
    const divItem = getStudioItem(divItemId)!;
    expect(divisionInfo(divItem.rewardValue).short).toBe("CEA");

    // 4. real_money (Banner R$ 29,90 + link de pagamento externo)
    const realRes = await client.rpc("studio_create_item", {
      _kind: "banner",
      _name: "Banner Império Real",
      _subtitle: "Edição VIP em R$",
      _inner_color: "preto",
      _border_color: "dourado",
      _destination: "real_money",
      _price_cents: 2990,
      _payment_url: "https://pay.example.com/eb-vip",
    });
    const realItemId = (realRes.data as { itemId: string }).itemId;
    const realItem = getStudioItem(realItemId)!;
    expect(realItem.paymentUrl).toBe("https://pay.example.com/eb-vip");
    expect(bannerInfo(realItem.id)?.studioItem?.name).toBe("Banner Império Real");

    // Cria 2 jogadores para testar compra + trava de estoque + Pix real_money
    await signInAs(client, { robloxId: 9101, nick: "jogador_um", rank: "Soldado" });
    const j1Res = await client.from("profiles").select("id").eq("nick", "jogador_um").single();
    const j1 = j1Res.data as { id: string } | null;

    await signInAs(client, { robloxId: 9102, nick: "jogador_dois", rank: "Soldado" });
    const j2Res = await client.from("profiles").select("id").eq("nick", "jogador_dois").single();
    const j2 = j2Res.data as { id: string } | null;

    // Creator dá coins para jogador_um e jogador_dois
    await client.auth.signOut();
    await signInAs(client, { robloxId: CREATOR_ROBLOX_ID, nick: CREATOR_NICK, rank: "Creator" });
    await client.rpc("admin_give_coins", { _user: j1!.id, _amount: 50000 });
    await client.rpc("admin_give_coins", { _user: j2!.id, _amount: 50000 });

    // Jogador 1 NÃO pode equipar item exclusivo do Creator (inventory_creator)
    await client.auth.signOut();
    await signInAs(client, { robloxId: 9101, nick: "jogador_um", rank: "Soldado" });
    const blockCreatorItem = await client.rpc("equip_item", {
      _kind: "frame",
      _item: frameItemId,
    });
    expect(blockCreatorItem.error).not.toBeNull();

    // Jogador 1 compra Nick Effect da coin_shop e equipa
    const buyCoinRes = await client.rpc("buy_item", { _item: nickItemId });
    expect(buyCoinRes.error).toBeNull();
    const equipNickRes = await client.rpc("equip_item", {
      _kind: "nick_effect",
      _item: nickItemId,
    });
    expect(equipNickRes.error).toBeNull();

    // Jogador 1 compra Divisão limitada (estoque 1/1)
    const buyLim1 = await client.rpc("buy_limited_item", { _id: divItem.id });
    expect(buyLim1.error).toBeNull();

    // Jogador 1 envia pedido Pix para Banner real_money
    const orderRes = await client.rpc("create_pix_order", {
      _product: realItem.vipProductId!,
      _proof_path: `${j1!.id}/pix-proof.png`,
    });
    expect(orderRes.error).toBeNull();

    // Jogador 2 tenta comprar mesma divisão limitada -> ESGOTADO
    await client.auth.signOut();
    await signInAs(client, { robloxId: 9102, nick: "jogador_dois", rank: "Soldado" });
    const buyLim2 = await client.rpc("buy_limited_item", { _id: divItem.id });
    expect(buyLim2.error).not.toBeNull();

    // Creator aprova o pedido Pix de Jogador 1 -> banner entregue automaticamente
    await client.auth.signOut();
    await signInAs(client, { robloxId: CREATOR_ROBLOX_ID, nick: CREATOR_NICK, rank: "Creator" });
    const approveOrder = await client.rpc("approve_pix_order", {
      _order: String(orderRes.data),
    });
    expect(approveOrder.error).toBeNull();

    // Jogador 1 entra novamente e confirma que tudo persistiu (nick effect, divisão, banner real_money)
    await client.auth.signOut();
    await signInAs(client, { robloxId: 9101, nick: "jogador_um", rank: "Soldado" });
    const j1AfterRes = await client
      .from("profiles")
      .select("division, extra_data")
      .eq("id", j1!.id)
      .single();
    const j1After = j1AfterRes.data as {
      division: string | null;
      extra_data: Record<string, unknown>;
    } | null;
    expect(j1After!.division).toBe(divItem.rewardValue);
    expect(j1After!.extra_data["equipped_nick_effect"]).toBe(nickItemId);
    expect(j1After!.extra_data["equipped_banner"]).toBe(realItem.id);
  });
});
