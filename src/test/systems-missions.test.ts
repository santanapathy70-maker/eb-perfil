import { beforeEach, describe, expect, it } from "vitest";
import {
  createMockSupabaseClient,
  resetMockStoreMemoryForTest,
} from "@/integrations/supabase/mock-client";
import { parseExtraData } from "@/lib/app-types";
import { clearSavedAccounts, clearVerifiedSession } from "@/lib/auth-storage";
import { parseCustomSystemPrompt, resolveSystemLevel } from "@/lib/custom-systems";
import {
  MISSION_CATALOG,
  evaluateMissions,
  getNextDailyResetInfo,
  getUtcDateKey,
} from "@/lib/missions";
import { CREATOR_NICK, CREATOR_ROBLOX_ID } from "@/lib/ranks";
import { getAllStudioItems, registerStudioItems } from "@/lib/studio";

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

describe("Motor Interno de Sistemas e Missões (Zero API Externa)", () => {
  it("interpreta prompts militares e gera estrutura completa em 0ms", () => {
    const pqdt = parseCustomSystemPrompt("quero um sistema de paraquedistas");
    expect(pqdt.themeKey).toBe("paraquedista");
    expect(pqdt.slug).toBe("paraquedistas");
    expect(pqdt.badgeName).toContain("Paraquedista");
    expect(pqdt.levels.length).toBeGreaterThanOrEqual(4);
    expect(pqdt.missions.length).toBeGreaterThanOrEqual(3);
    expect(pqdt.rules.length).toBeGreaterThanOrEqual(3);

    const selva = parseCustomSystemPrompt("criar sistema Guerra na Selva CIGS");
    expect(selva.themeKey).toBe("selva");
    expect(selva.iconName).toBe("compass");

    const cmd = parseCustomSystemPrompt("aba de operações especiais comandos");
    expect(cmd.themeKey).toBe("comandos");

    const bld = parseCustomSystemPrompt("sistema de blindados e cavalaria");
    expect(bld.themeKey).toBe("blindados");

    const av = parseCustomSystemPrompt("piloto e aviação do exército");
    expect(av.themeKey).toBe("aviacao");

    const pe = parseCustomSystemPrompt("policia do exercito e escolta");
    expect(pe.themeKey).toBe("policia");

    const cursos = parseCustomSystemPrompt("academia de cursos e instrução");
    expect(cursos.themeKey).toBe("cursos");

    const esportes = parseCustomSystemPrompt("olimpíada e esportes internos");
    expect(esportes.themeKey).toBe("esportes");

    const fallback = parseCustomSystemPrompt("quero um sistema de logística de munições");
    expect(fallback.themeKey).toBe("personalizado");
    expect(fallback.title.length).toBeGreaterThan(3);
    expect(fallback.levels).toHaveLength(4);
    expect(fallback.missions).toHaveLength(3);
    expect(fallback.badgeAwardAtCount).toBe(3);

    const lvl0 = resolveSystemLevel(pqdt, 0);
    expect(lvl0.current.level).toBe(1);
    const lvl3 = resolveSystemLevel(pqdt, 3);
    expect(lvl3.current.level).toBe(2);
    const lvl15 = resolveSystemLevel(pqdt, 15);
    expect(lvl15.current.level).toBe(4);
    expect(lvl15.next).toBeNull();
  });

  it("respeita limite de moedas nas missões diárias e calcula contagem regressiva UTC", () => {
    const dailyMissions = MISSION_CATALOG.filter((m) => m.category === "daily");
    const nowMissions = MISSION_CATALOG.filter((m) => m.category === "now");
    expect(nowMissions).toHaveLength(5);
    expect(dailyMissions).toHaveLength(5);
    for (const m of dailyMissions) {
      expect(m.rewardCoins).toBeGreaterThanOrEqual(80);
      expect(m.rewardCoins).toBeLessThanOrEqual(400);
    }

    const countdown = getNextDailyResetInfo(new Date("2026-12-08T22:30:15.000Z"));
    expect(countdown.hours).toBe(1);
    expect(countdown.minutes).toBe(29);
    expect(countdown.seconds).toBe(45);
    expect(countdown.formatted).toBe("01h 29m 45s");
  });
});

describe("Construtor de Sistemas, Destino Todas as Lojas e Sistema de Missões", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    clearVerifiedSession();
    clearSavedAccounts();
    resetMockStoreMemoryForTest();
    registerStudioItems([]);
  });

  it("permite Creator publicar/editar/excluir sistema e desbloquear Brevê ao interagir", async () => {
    const client = createMockSupabaseClient();
    await signInAs(client, { robloxId: 9101, nick: "recruta_comum", rank: "Recruta" });

    // Usuário comum NÃO pode criar sistema no Construtor
    const draft = parseCustomSystemPrompt("quero um sistema de paraquedistas");
    const blockedCreate = await client.rpc("studio_create_system", {
      _prompt: draft.sourcePrompt,
      _title: draft.title,
      _short_title: draft.shortTitle,
    });
    expect(blockedCreate.error).not.toBeNull();

    // Creator publica o sistema
    await client.auth.signOut();
    await signInAs(client, { robloxId: CREATOR_ROBLOX_ID, nick: CREATOR_NICK, rank: "Creator" });
    const createRes = await client.rpc("studio_create_system", {
      _prompt: draft.sourcePrompt,
      _title: draft.title,
      _short_title: draft.shortTitle,
      _description: draft.description,
      _badge_name: draft.badgeName,
      _accent_hex: draft.accentHex,
      _icon_name: draft.iconName,
    });
    expect(createRes.error).toBeNull();
    const createdData = createRes.data as { id: string; slug: string };
    expect(createdData.slug).toBe("paraquedistas");

    // Admin autorizado pelo Creator NÃO sobrescreve sistema criado pelo Creator, mas pode criar/editar o seu próprio
    await client.auth.signOut();
    await signInAs(client, { robloxId: 9102, nick: "admin_builder", rank: "HeadAdmin" });
    const adminProf = (
      await client.from("profiles").select("id").eq("nick", "admin_builder").single()
    ).data as { id: string };

    // Sem autorização expressa, admin é bloqueado
    const unauthUpdate = await client.rpc("studio_update_system", {
      _id: createdData.id,
      _title: "Brigada Pqdt Editada",
    });
    expect(unauthUpdate.error).not.toBeNull();

    // Creator concede acesso
    await client.auth.signOut();
    await signInAs(client, { robloxId: CREATOR_ROBLOX_ID, nick: CREATOR_NICK, rank: "Creator" });
    await client.from("user_roles").insert({ user_id: adminProf.id, role: "admin" });
    await client.rpc("studio_grant_access", { _user: adminProf.id, _granted: true });

    await client.auth.signOut();
    await signInAs(client, { robloxId: 9102, nick: "admin_builder", rank: "HeadAdmin" });
    const crossAuthorUpdate = await client.rpc("studio_update_system", {
      _id: createdData.id,
      _title: "Brigada Pqdt Editada",
    });
    expect(crossAuthorUpdate.error).not.toBeNull();

    const adminOwnRes = await client.rpc("studio_create_system", {
      _prompt: "quero um sistema de patrulha e fronteira",
    });
    expect(adminOwnRes.error).toBeNull();
    const adminSysId = (adminOwnRes.data as { id: string }).id;
    const adminOwnUpdate = await client.rpc("studio_update_system", {
      _id: adminSysId,
      _title: "Patrulha de Fronteira Alfa",
      _short_title: "Fronteira",
    });
    expect(adminOwnUpdate.error).toBeNull();
    await client.rpc("studio_delete_system", { _id: adminSysId });

    // Creator edita seu próprio sistema
    await client.auth.signOut();
    await signInAs(client, { robloxId: CREATOR_ROBLOX_ID, nick: CREATOR_NICK, rank: "Creator" });
    const creatorUpdate = await client.rpc("studio_update_system", {
      _id: createdData.id,
      _title: "Brigada Pqdt Elite",
      _short_title: "Pqdt Elite",
      _accent_hex: "#fb923c",
    });
    expect(creatorUpdate.error).toBeNull();

    // Jogador comum interage 3 vezes e desbloqueia o Brevê no perfil
    await client.auth.signOut();
    await signInAs(client, { robloxId: 9101, nick: "recruta_comum", rank: "Recruta" });
    const step1 = await client.rpc("interact_custom_system", {
      _slug: createdData.slug,
      _action: "primary",
    });
    expect(step1.error).toBeNull();
    expect((step1.data as { count: number; unlockedBadge: boolean }).count).toBe(1);
    expect((step1.data as { unlockedBadge: boolean }).unlockedBadge).toBe(false);

    await client.rpc("interact_custom_system", {
      _slug: createdData.slug,
      _action: "secondary",
    });
    await client.rpc("interact_custom_system", {
      _slug: createdData.slug,
      _action: "primary",
    });
    const step3 = await client.rpc("interact_custom_system", {
      _slug: createdData.slug,
      _action: "primary",
    });
    expect(step3.error).toBeNull();
    const s3 = step3.data as {
      count: number;
      secondaryCount: number;
      unlockedBadge: boolean;
      completedMissionIds: string[];
    };
    expect(s3.count).toBe(3);
    expect(s3.secondaryCount).toBe(1);
    expect(s3.unlockedBadge).toBe(true);
    expect(s3.completedMissionIds).toContain("sys_pqdt_2");
    expect(resolveSystemLevel(draft, s3.count).current.level).toBe(2);

    // 4º clique não duplica a medalha
    const step4 = await client.rpc("interact_custom_system", {
      _slug: createdData.slug,
      _action: "primary",
    });
    expect((step4.data as { count: number }).count).toBe(4);

    const profRes = (await client
      .from("profiles")
      .select("extra_data")
      .eq("nick", "recruta_comum")
      .single()) as { data: { extra_data: unknown } | null };
    const extra = parseExtraData(profRes.data?.extra_data);
    expect(extra.medals?.filter((m) => m === draft.badgeName)).toHaveLength(1);

    // Creator exclui o sistema
    await client.auth.signOut();
    await signInAs(client, { robloxId: CREATOR_ROBLOX_ID, nick: CREATOR_NICK, rank: "Creator" });
    const delRes = await client.rpc("studio_delete_system", { _id: createdData.id });
    expect(delRes.error).toBeNull();
  });

  it("publica item com destino 'all_shops' em todas as lojas e permite compra", async () => {
    const client = createMockSupabaseClient();
    await signInAs(client, { robloxId: CREATOR_ROBLOX_ID, nick: CREATOR_NICK, rank: "Creator" });

    const res = await client.rpc("studio_create_item", {
      _kind: "banner",
      _name: "Banner Global Universal",
      _short_text: "UNIVERSAL",
      _subtitle: "Presente em Todas as Lojas",
      _inner_color: "ciano",
      _border_color: "dourado",
      _destination: "all_shops",
      _price_coins: 80,
      _price_cents: 1490,
      _max_stock: 25,
      _theme_name: "Coleção Suprema",
    });
    expect(res.error).toBeNull();
    const itemId = (res.data as { itemId: string }).itemId;
    expect(getAllStudioItems().some((i) => i.id === itemId)).toBe(true);

    const shopRows = (await client.from("shop_items").select("*")).data as Array<{
      id: string;
      price: number;
    }>;
    const vipRows = (await client.from("vip_products").select("*")).data as Array<{
      name: string;
      price_cents: number;
    }>;
    expect(shopRows.some((r) => r.id === itemId && r.price === 80)).toBe(true);
    expect(
      vipRows.some((r) => r.name === "Banner Global Universal" && r.price_cents === 1490),
    ).toBe(true);

    // Jogador compra com moedas (estoque limitado também funciona)
    await client.auth.signOut();
    await signInAs(client, { robloxId: 9150, nick: "comprador_all", rank: "Soldado" });
    const buyRes = await client.rpc("buy_limited_item", { _id: itemId });
    expect(buyRes.error).toBeNull();
  });

  it("rastreia Missões de Agora e Diárias automaticamente e bloqueia resgate indevido/duplicado", async () => {
    const client = createMockSupabaseClient();
    await signInAs(client, { robloxId: 9500, nick: "soldado_missoes", rank: "Soldado" });

    const profBefore = (
      await client.from("profiles").select("coins").eq("nick", "soldado_missoes").single()
    ).data as { coins: number };
    const initialCoins = profBefore.coins;

    // Anti-cheat: tentar resgatar missão não concluída falha
    const cheatClaim = await client.rpc("claim_mission_reward", {
      _mission_id: "daily_checkin",
    });
    expect(cheatClaim.error).not.toBeNull();

    const cheatTaf = await client.rpc("claim_mission_reward", {
      _mission_id: "visit_treinos_taf",
    });
    expect(cheatTaf.error).not.toBeNull();

    // 1. Verificar conta Roblox já está concluída após verifyOtp
    const claimVerify = await client.rpc("claim_mission_reward", {
      _mission_id: "verify_roblox",
    });
    expect(claimVerify.error).toBeNull();
    expect((claimVerify.data as { rewardCoins: number }).rewardCoins).toBe(100);

    // Anti-cheat: resgate duplicado de missão única falha
    const dupVerify = await client.rpc("claim_mission_reward", {
      _mission_id: "verify_roblox",
    });
    expect(dupVerify.error).not.toBeNull();

    // 2. Comprar e equipar banner/moldura -> conclui equip_banner_or_frame
    const shopList = (
      (await client.from("shop_items").select("*")).data as Array<{
        id: string;
        kind: string;
        price: number;
      }>
    )
      .filter(
        (i) =>
          (i.kind === "banner" || i.kind === "frame") &&
          !i.id.includes("creator") &&
          !i.id.includes("secreto") &&
          !i.id.includes("supremo"),
      )
      .sort((a, b) => a.price - b.price);
    const chosenCosmetic = shopList[0]!;
    const buyCosmetic = await client.rpc("buy_item", { _item: chosenCosmetic.id });
    expect(buyCosmetic.error).toBeNull();
    const equipBanner = await client.rpc("equip_item", {
      _kind: chosenCosmetic.kind,
      _item: chosenCosmetic.id,
    });
    expect(equipBanner.error).toBeNull();
    const claimBanner = await client.rpc("claim_mission_reward", {
      _mission_id: "equip_banner_or_frame",
    });
    expect(claimBanner.error).toBeNull();

    // 3. Personalizar paleta do nick -> conclui customize_nick_color
    const saveNick = await client.rpc("save_nick_palette", {
      _palette: {
        mode: "solid",
        color1: "#38bdf8",
        color2: "#22d3ee",
        glow: true,
        pulse: false,
        letterColors: [],
      },
    });
    expect(saveNick.error).toBeNull();
    const claimNick = await client.rpc("claim_mission_reward", {
      _mission_id: "customize_nick_color",
    });
    expect(claimNick.error).toBeNull();

    // 4. Visitar Treinos & TAF -> conclui visit_treinos_taf
    await client.rpc("track_mission_event", { _event: "visit_taf" });
    const claimVisitTaf = await client.rpc("claim_mission_reward", {
      _mission_id: "visit_treinos_taf",
    });
    expect(claimVisitTaf.error).toBeNull();

    // 5. Configurar um Slot -> conclui configure_rank_slot
    await client.rpc("customize_slot", {
      _slot: 1,
      _title: "Operacional Delta",
    });
    const claimSlot = await client.rpc("claim_mission_reward", {
      _mission_id: "configure_rank_slot",
    });
    expect(claimSlot.error).toBeNull();

    // Missões Diárias: Check-in + IA EB + Treino concluído
    await client.rpc("track_mission_event", { _event: "daily_checkin" });
    await client.rpc("track_mission_event", { _event: "consult_ai" });

    // Simular presença em treino hoje
    const profMid = (
      await client.from("profiles").select("id").eq("nick", "soldado_missoes").single()
    ).data as { id: string };
    await client.from("trainings").insert({
      title: "Treino Teste Missões",
      location: "Pátio Central",
      starts_at: new Date().toISOString(),
      created_by: profMid.id,
    });
    const sched = (await client.from("trainings").select("id").limit(1).single()).data as {
      id: string;
    };
    await client.from("training_attendance").insert({
      training_id: sched.id,
      user_id: profMid.id,
    });

    const todayKey = getUtcDateKey();
    const profReady = (
      await client.from("profiles").select("*").eq("nick", "soldado_missoes").single()
    ).data as {
      roblox_id: number | null;
      rank: string;
      division: string | null;
      equipped_frame: string | null;
      equipped_tag: string | null;
      extra_data: unknown;
    };
    const evals = evaluateMissions({
      roblox_id: profReady.roblox_id,
      rank: profReady.rank,
      division: profReady.division,
      equipped_frame: profReady.equipped_frame,
      equipped_tag: profReady.equipped_tag,
      extra_data: profReady.extra_data,
      todayKey,
    });
    expect(evals.find((e) => e.id === "daily_complete_all")?.canClaim).toBe(true);
    expect(evals.find((e) => e.id === "daily_elite_challenge")?.canClaim).toBe(true);

    // Resgata todas as 5 diárias
    for (const id of [
      "daily_checkin",
      "daily_consult_ai",
      "daily_complete_training",
      "daily_complete_all",
      "daily_elite_challenge",
    ]) {
      const r = await client.rpc("claim_mission_reward", { _mission_id: id });
      expect(r.error).toBeNull();
    }

    // Anti-cheat: tentar resgatar diária novamente no mesmo dia falha
    const dupDaily = await client.rpc("claim_mission_reward", {
      _mission_id: "daily_elite_challenge",
    });
    expect(dupDaily.error).not.toBeNull();

    // Saldo final somou todas as recompensas esperadas
    // Agora: 100 + 80 + 70 + 60 + 120 = 430
    // Diárias: 80 + 150 + 200 + 350 + 400 = 1180
    // Total = 1610 moedas
    const profEnd = (
      await client.from("profiles").select("coins").eq("nick", "soldado_missoes").single()
    ).data as { coins: number };
    expect(profEnd.coins).toBe(initialCoins + 1610 - chosenCosmetic.price);
  });
});
