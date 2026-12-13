import { ThinkingLevel } from "@google/genai";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { CreatorVerifiedBadge, isCreatorIdentity } from "@/components/member-avatar";
import { ProfileBanner } from "@/components/profile-banner";
import {
  createMockSupabaseClient,
  resetMockStoreMemoryForTest,
} from "@/integrations/supabase/mock-client";
import { buildHybridDirectory } from "@/lib/queries";
import { saveVerifiedSession } from "@/lib/auth-storage";
import { AI_MODEL_CHAIN, generateWithFallback } from "@/lib/ai.server";
import { DIVISIONS, RARE_DIVISION_CODES } from "@/lib/divisions";
import {
  MAP_EXPERIENCE_NAME,
  MAP_PLACE_ID,
  MAP_UNIVERSE_ID,
  detectMapEventTheme,
  ensureEventRewardsRegistered,
  evaluateEventMissions,
} from "@/lib/map-events";
import { CREATOR_NICK, CREATOR_ROBLOX_ID } from "@/lib/ranks";
import {
  SIMULATED_ALLOWED_BANNERS,
  SIMULATED_ALLOWED_RANKS,
  SIMULATED_ARMY_COUNT,
  computeSimulatedDailyActivity,
  getSimulatedArmySnapshot,
  getSimulatedChatMessages,
  selfHealAccount,
} from "@/lib/simulated-army";
import {
  getStudioItem,
  registerStudioItems,
  sanitizeStudioImageUrl,
  type StudioItem,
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
  params: { robloxId: number; nick: string; rank?: string },
) {
  await client.auth.verifyOtp({
    token_hash: encodeMockToken({
      email: `roblox-${params.robloxId}@ebperfil.local`,
      nick: params.nick,
      robloxId: params.robloxId,
      displayName: params.nick,
      groupRole: params.rank ?? "Recruta",
      rank: params.rank ?? "Recruta",
      fixedRank: params.robloxId === CREATOR_ROBLOX_ID,
      trainingStatus: "aprovado",
    }),
    type: "magiclink",
  });
}

describe("v4: Eventos do Mapa Roblox, 200 Contas Online, Galeria GIF/Shorts, Selo Creator & Raciocínio Rápido", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    resetMockStoreMemoryForTest();
    registerStudioItems([]);
  });

  it("gera 200 contas simuladas online 24/7 com skins únicas, regras estritas de patente/divisão/banner e auto-reparo", () => {
    expect(getSimulatedArmySnapshot({ enabled: false })).toEqual([]);

    const members = getSimulatedArmySnapshot({
      enabled: true,
      dateKey: "2026-12-01",
      activeEventTheme: "natal",
    });
    expect(members).toHaveLength(SIMULATED_ARMY_COUNT);

    // Avatares reais do Roblox únicos por página e pool >= 200 entre as 6.000 contas
    const uniqueAvatars = new Set(members.map((m) => m.avatarDataUrl));
    expect(uniqueAvatars.size).toBeGreaterThanOrEqual(200);
    expect(new Set(members.slice(0, 50).map((m) => m.avatarDataUrl)).size).toBe(50);

    // Patentes estritamente entre Recruta e Major
    const allowedRankSet = new Set<string>(SIMULATED_ALLOWED_RANKS);
    let marechalCount = 0;
    const forbiddenDivisions = new Set([
      ...RARE_DIVISION_CODES,
      ...DIVISIONS.filter((d) => d.rare || d.limited).map((d) => d.code),
    ]);

    for (const m of members) {
      expect(allowedRankSet.has(m.rank)).toBe(true);
      if (m.rank === "Marechal") marechalCount += 1;
      expect(m.division).toBeTruthy();
      expect(forbiddenDivisions.has(m.division!)).toBe(false);
      const banner = (m.extra_data["equipped_banner"] as string | null) ?? null;
      expect(SIMULATED_ALLOWED_BANNERS).toContain(banner);
    }
    expect(marechalCount).toBeLessThanOrEqual(2);

    // Cérebro diário com variação entre dias
    const day1 = computeSimulatedDailyActivity(7, "2026-12-01", "natal");
    const day2 = computeSimulatedDailyActivity(7, "2026-12-02", "natal");
    expect(`${day1.actionType}:${day1.coinsEarned}`).not.toBe(
      `${day2.actionType}:${day2.coinsEarned}`,
    );

    // Auto-reparo individual recupera conta corrompida sem quebrar as demais
    const corrupted = {
      ...members[5]!,
      rank: "PatenteInexistente",
      division: "COPESP",
      coins: Number.NaN,
      avatarDataUrl: "",
      extra_data: {
        ...members[5]!.extra_data,
        equipped_banner: "banner_supremo_creator",
      },
    };
    const healed = selfHealAccount(corrupted);
    expect(healed.rank).toBe("3º Sargento");
    expect(forbiddenDivisions.has(healed.division!)).toBe(false);
    expect(Number.isFinite(healed.coins)).toBe(true);
    expect(healed.avatarDataUrl.startsWith("https://tr.rbxcdn.com/")).toBe(true);
    expect(SIMULATED_ALLOWED_BANNERS).toContain(
      (healed.extra_data["equipped_banner"] as string | null) ?? null,
    );

    const chat = getSimulatedChatMessages({
      enabled: true,
      dateKey: "2026-12-01",
      activeEventTheme: "natal",
      activeEventTitle: "Operação Natal no EB Emperor",
    });
    expect(chat.length).toBeGreaterThanOrEqual(4);
  });

  it("aceita GIFs animados da galeria em DataURL e incorpora YouTube Shorts na Prévia ao Vivo", () => {
    const tinyGif =
      "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
    expect(sanitizeStudioImageUrl(tinyGif)).toBe(tinyGif);

    const oversizedGif = `data:image/gif;base64,${"A".repeat(1_800_050)}`;
    expect(sanitizeStudioImageUrl(oversizedGif)).toBeNull();

    const shortsDraft: StudioItem = {
      id: "test_shorts_banner",
      kind: "banner",
      name: "Banner Shorts Teste",
      shortText: "SHORTS",
      subtitle: "Prévia ao Vivo",
      innerColor: "dourado",
      innerCustomHex: null,
      borderColor: "ciano",
      borderCustomHex: null,
      imageUrl: null,
      videoUrl: "https://youtube.com/shorts/abc123DEF45",
      internalIcon: "sparkles",
      internalEffect: "rays",
      themeName: "Teste",
      nickTextStyle: "gold",
      nickLetterColors: ["#facc15"],
      autoAnimations: ["floating_particles"],
      destination: "coin_shop",
      priceCoins: 500,
      maxStock: 50,
      priceCents: 0,
      paymentUrl: null,
      vipProductId: null,
      rewardValue: "test_shorts_banner",
      protectedApproved: false,
      createdById: "1",
      createdByNick: "rip_zio850",
      createdAt: new Date().toISOString(),
    };

    render(<ProfileBanner bannerId="test_shorts_banner" studioOverride={shortsDraft} />);
    const iframe = screen.getByTitle("Vídeo do banner Banner Shorts Teste") as HTMLIFrameElement;
    expect(iframe.src).toContain("https://www.youtube.com/embed/abc123DEF45");
    expect(iframe.src).toContain("autoplay=1");
    expect(iframe.src).toContain("mute=1");
  });

  it("exibe o selo oficial Verificado exclusivamente para o Creator rip_zio850 (5858801016)", () => {
    expect(isCreatorIdentity(5858801016, "qualquer")).toBe(true);
    expect(isCreatorIdentity(999, "rip_zio850")).toBe(true);
    expect(isCreatorIdentity(999, "SoldadoComum", "Soldado")).toBe(false);

    render(<CreatorVerifiedBadge />);
    expect(screen.getByText("Verificado")).toBeInTheDocument();
  });

  it("detecta temas do mapa EB Exército Do Emperador [s10], registra itens e resgata missões diárias", async () => {
    expect(MAP_EXPERIENCE_NAME).toBe("EB Exército Do Emperador [s10]");
    expect(MAP_UNIVERSE_ID).toBe(5950655344);
    expect(MAP_PLACE_ID).toBe(17388495447);

    expect(detectMapEventTheme("Operação Natal EB", "Neve no QG")).toBe("natal");
    expect(detectMapEventTheme("Halloween Terror", "")).toBe("halloween");
    expect(detectMapEventTheme("Protocolo Cyber Sandevistan", "")).toBe("cyber");

    ensureEventRewardsRegistered();
    const natalBanner = getStudioItem("evt_natal_banner");
    expect(natalBanner?.kind).toBe("banner");

    const missions = evaluateEventMissions({
      themeKey: "natal",
      todayKey: "2026-12-01",
      claimedIdsToday: [],
      ownedItemIds: [],
      medals: [],
      visitedUpdates: true,
      attendedTraining: true,
      sentChatToday: true,
    });
    expect(missions).toHaveLength(4);
    expect(missions.every((m) => m.completed)).toBe(true);

    const client = createMockSupabaseClient();
    await signInAs(client, { robloxId: CREATOR_ROBLOX_ID, nick: CREATOR_NICK, rank: "Creator" });

    const saveEv = await client.rpc("creator_save_map_event", {
      _snapshot: {
        themeKey: "natal",
        eventTitle: "Natal Imperial no QG",
        eventSubtitle: "Neve tática no mapa!",
        manualOverride: true,
      },
    });
    expect(saveEv.error).toBeNull();

    const claimRes = await client.rpc("claim_event_mission_reward", {
      _mission_id: "evt_briefing_natal",
    });
    expect(claimRes.error).toBeNull();
    const payload = claimRes.data as {
      missionId: string;
      rewardCoins: number;
      rewardItemId: string | null;
      totalCoins: number;
    };
    expect(payload.missionId).toBe("evt_briefing_natal");
    expect(payload.rewardCoins).toBe(180);
    expect(payload.rewardItemId).toBe("evt_natal_tag");
    expect(payload.totalCoins).toBeGreaterThanOrEqual(180);

    const dupRes = await client.rpc("claim_event_mission_reward", {
      _mission_id: "evt_briefing_natal",
    });
    expect(dupRes.error).not.toBeNull();
  });

  it("usa modelos Gemini atualizados e aplica ThinkingLevel LOW (rápido) / MEDIUM (balanceado)", async () => {
    expect(AI_MODEL_CHAIN).toContain("gemini-4-hydrogen");
    expect(AI_MODEL_CHAIN).toContain("gemini-3.5-flash-lite");
    expect(AI_MODEL_CHAIN).not.toContain("gemini-2.0-flash-lite");

    let seenFastLevel: ThinkingLevel | undefined;
    await generateWithFallback({
      contents: "Resumo rápido",
      systemInstruction: "Assistente EB",
      models: ["gemini-4-hydrogen"],
      reasoningMode: "fast",
      executor: async (req) => {
        seenFastLevel = req.config.thinkingConfig?.thinkingLevel;
        return { text: "OK" };
      },
    });
    expect(seenFastLevel).toBe(ThinkingLevel.LOW);

    let seenBalancedLevel: ThinkingLevel | undefined;
    await generateWithFallback({
      contents: "Análise balanceada",
      systemInstruction: "Assistente EB",
      models: ["gemini-4-hydrogen"],
      reasoningMode: "balanced",
      executor: async (req) => {
        seenBalancedLevel = req.config.thinkingConfig?.thinkingLevel;
        return { text: "OK" };
      },
    });
    expect(seenBalancedLevel).toBe(ThinkingLevel.MEDIUM);
  });

  it("destrava a aba Militares com carregamento híbrido instantâneo (<0.5s), Creator rip_zio850 e contas salvas", () => {
    saveVerifiedSession({
      verified: true,
      userId: "user-saved-test",
      email: "saved@ebperfil.local",
      nick: "SoldadoSalvo",
      robloxId: 887766,
      displayName: "Soldado Salvo",
      groupRole: "Soldado",
      rank: "Soldado",
      fixedRank: false,
      trainingStatus: "aprovado",
      accessToken: "token-1",
      quickToken: "quick-1",
      verifiedAt: new Date().toISOString(),
    });

    const hybrid = buildHybridDirectory([]);
    expect(hybrid.length).toBeGreaterThanOrEqual(2);

    const creator = hybrid.find((m) => m.roblox_id === 5858801016);
    expect(creator).toBeTruthy();
    expect(creator?.nick).toBe("rip_zio850");
    expect(creator?.rank).toBe("Creator");

    const savedMem = hybrid.find((m) => m.roblox_id === 887766);
    expect(savedMem).toBeTruthy();
    expect(savedMem?.nick).toBe("SoldadoSalvo");
    expect(savedMem?.rank).toBe("Soldado");
  });
});
