import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { DivisionBadge, StudioRankChip } from "@/components/division-badge";
import {
  MemberAvatar,
  NickDisplay,
  TagBadge,
  resetAvatarWatchdogForTest,
} from "@/components/member-avatar";
import { ProfileBanner } from "@/components/profile-banner";
import { StudioAiEffectsChat } from "@/components/studio-ai-effects-chat";
import {
  createMockSupabaseClient,
  resetMockStoreMemoryForTest,
} from "@/integrations/supabase/mock-client";
import { runPackageEffectsAi } from "@/lib/ai.server";
import {
  deleteSavedEffectPreset,
  getSavedEffectsLibrary,
  resetDefaultEffects,
  saveEffectPreset,
} from "@/lib/effects-library";
import { CREATOR_ROBLOX_ID } from "@/lib/ranks";
import {
  clearRuntimeBannedAvatarsForTest,
  evaluateRobloxAvatarQuality,
  isBannedAvatarUrl,
} from "@/lib/roblox-avatar-filter";
import {
  clearLiveRobloxAvatarsCacheForTest,
  getLiveRobloxAvatarsPool,
} from "@/lib/roblox-avatars.server";
import { REAL_ROBLOX_AVATAR_SEED } from "@/lib/roblox-avatars-seed";
import { getSimulatedArmySnapshot } from "@/lib/simulated-army";
import {
  getStudioItem,
  parseEffectAiCommand,
  parseStudioCommandAndGenerate,
  registerStudioItems,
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

async function signInAsCreator(client: ReturnType<typeof createMockSupabaseClient>) {
  await client.auth.verifyOtp({
    token_hash: encodeMockToken({
      email: `roblox-${CREATOR_ROBLOX_ID}@ebperfil.local`,
      nick: "rip_zio850",
      robloxId: CREATOR_ROBLOX_ID,
      displayName: "rip_zio850",
      groupRole: "Creator",
      rank: "Creator",
      fixedRank: true,
      trainingStatus: "aprovado",
    }),
    type: "magiclink",
  });
}

describe("RoProxy Avatares 3D Únicos, IA de Efeitos & Camadas (Sandevistan + Balanço Pendular)", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    resetMockStoreMemoryForTest();
    registerStudioItems([]);
    resetDefaultEffects();
    resetAvatarWatchdogForTest();
    clearRuntimeBannedAvatarsForTest();
    clearLiveRobloxAvatarsCacheForTest();
  });

  it("garante zero URLs duplicadas no pool semente e fallbacks distintos no MemberAvatar", () => {
    expect(REAL_ROBLOX_AVATAR_SEED.length).toBeGreaterThanOrEqual(200);
    expect(new Set(REAL_ROBLOX_AVATAR_SEED).size).toBe(REAL_ROBLOX_AVATAR_SEED.length);

    const army = getSimulatedArmySnapshot({ enabled: true, dateKey: "2026-12-10" });
    const first50 = army.slice(0, 50).map((m) => m.avatarDataUrl);
    expect(new Set(first50).size).toBe(50);

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { container } = render(
      <QueryClientProvider client={qc}>
        <div>
          <MemberAvatar
            robloxId={1001}
            uniqueSeed={1}
            avatarDataUrl="https://cdn.example.com/broken-1.png"
            frame={null}
          />
          <MemberAvatar
            robloxId={1002}
            uniqueSeed={2}
            avatarDataUrl="https://cdn.example.com/broken-2.png"
            frame={null}
          />
        </div>
      </QueryClientProvider>,
    );

    const imgs = container.querySelectorAll("img");
    expect(imgs).toHaveLength(2);
    fireEvent.error(imgs[0]!);
    fireEvent.error(imgs[1]!);
    fireEvent.error(imgs[0]!);
    fireEvent.error(imgs[1]!);

    const src1 = imgs[0]!.getAttribute("src");
    const src2 = imgs[1]!.getAttribute("src");
    expect(src1).toContain("/api/img-proxy?");
    expect(src2).toContain("/api/img-proxy?");
    expect(src1).not.toBe(src2);
  });

  it("interpreta corretamente o comando combinado de oscilação pendular + Sandevistan sem giro 360°", async () => {
    const command =
      "quero uma animação oscilando para lá e para cá no banner junto com o efeito do Sandevistan ativando";
    const parsed = parseEffectAiCommand(command, "banner");

    expect(parsed.autoAnimations).toContain("swing_oscillate");
    expect(parsed.autoAnimations).toContain("sandevistan_trail");
    expect(parsed.autoAnimations).not.toContain("orbit_spin");

    expect(parsed.internalEffect).toBe("sandevistan");
    expect(parsed.effectConfig.swingEnabled).toBe(true);
    expect(parsed.effectConfig.swingAngleDeg).toBeGreaterThanOrEqual(3);
    expect(parsed.effectConfig.swingAngleDeg).toBeLessThanOrEqual(15);
    expect(parsed.effectConfig.sandevistanEnabled).toBe(true);
    expect(parsed.effectConfig.sandevistanColors?.length).toBeGreaterThanOrEqual(3);
    expect(parsed.effectConfig.layeredEffects).toContain("sandevistan");

    const aiOut = await runPackageEffectsAi({
      prompt: command,
      targetKind: "banner",
    });
    expect(aiOut.autoAnimations).toContain("swing_oscillate");
    expect(aiOut.autoAnimations).toContain("sandevistan_trail");
    expect(aiOut.effectConfig.swingEnabled).toBe(true);
    expect(aiOut.effectConfig.sandevistanEnabled).toBe(true);

    const pack = parseStudioCommandAndGenerate(
      "criar pacote de banners oscilando para la e para ca com Sandevistan",
      { isCreator: true },
    );
    expect(pack.drafts.length).toBeGreaterThan(0);
    expect(pack.drafts[0]!.autoAnimations).toContain("swing_oscillate");
    expect(pack.drafts[0]!.effectConfig?.sandevistanEnabled).toBe(true);
  });

  it("renderiza Balanço Pendular + Sandevistan simultaneamente em Banner, Moldura, Nick, Tag, Patente e Divisão", () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const fx = parseEffectAiCommand(
      "oscilando para lá e para cá junto com efeito sandevistan ciano verde roxo dourado",
      "banner",
    );

    const baseItem: StudioItem = {
      id: "fx_combo_item",
      kind: "banner",
      name: "Combo Sandevistan",
      shortText: "SANDEVISTAN",
      subtitle: "Oscilando + Sandevistan",
      innerColor: "preto",
      innerCustomHex: null,
      borderColor: "ciano",
      borderCustomHex: null,
      imageUrl: null,
      videoUrl: null,
      internalIcon: "zap",
      internalEffect: fx.internalEffect,
      themeName: "Cyber",
      nickTextStyle: "split_letters",
      nickLetterColors: ["#06b6d4", "#22c55e", "#a855f7", "#facc15"],
      autoAnimations: fx.autoAnimations,
      effectConfig: fx.effectConfig,
      destination: "limited_shop",
      priceCoins: 50000,
      maxStock: 10,
      priceCents: 0,
      paymentUrl: null,
      vipProductId: null,
      rewardValue: "Combo Sandevistan",
      protectedApproved: true,
      createdById: "creator_1",
      createdByNick: "rip_zio850",
      createdAt: "2026-12-10T00:00:00.000Z",
    };

    const { container } = render(
      <QueryClientProvider client={qc}>
        <div>
          <ProfileBanner bannerId={null} studioOverride={baseItem} />
          <MemberAvatar
            robloxId={CREATOR_ROBLOX_ID}
            frame={null}
            studioFrameOverride={{ ...baseItem, kind: "frame" }}
          />
          <NickDisplay
            name="rip_zio850"
            studioEffectOverride={{ ...baseItem, kind: "nick_effect" }}
          />
          <TagBadge tag={null} studioTagOverride={{ ...baseItem, kind: "tag" }} />
          <DivisionBadge
            code={null}
            studioOverride={{ ...baseItem, kind: "division" }}
            showFullName
          />
          <StudioRankChip rank="Marechal Cyber" studioOverride={{ ...baseItem, kind: "rank" }} />
        </div>
      </QueryClientProvider>,
    );

    expect(container.querySelectorAll('[data-swing="active"]').length).toBeGreaterThanOrEqual(6);
    expect(container.querySelectorAll('[data-sandevistan="active"]').length).toBeGreaterThanOrEqual(
      6,
    );
    expect(
      container.querySelectorAll('[data-fx-layer="sandevistan"]').length,
    ).toBeGreaterThanOrEqual(4);
  });

  it("salva, lista, aplica e exclui efeitos na biblioteca Meus Efeitos e Animações Salvos + integra ao chat", async () => {
    const initial = getSavedEffectsLibrary();
    expect(initial.some((p) => p.name.includes("Sandevistan"))).toBe(true);

    const parsed = parseEffectAiCommand(
      "oscilando rápido com sandevistan roxo e dourado",
      "banner",
    );
    const updated = saveEffectPreset({
      name: "Meu Combo Roxo Turbo",
      description: parsed.effectConfig.summary ?? "Teste",
      prompt: "oscilando rápido com sandevistan roxo e dourado",
      targetKind: "banner",
      autoAnimations: parsed.autoAnimations,
      internalEffect: parsed.internalEffect,
      effectConfig: parsed.effectConfig,
    });
    const customItem = updated.find((p) => p.name === "Meu Combo Roxo Turbo");
    expect(customItem).toBeTruthy();

    const afterDelete = deleteSavedEffectPreset(customItem!.id);
    expect(afterDelete.some((p) => p.id === customItem!.id)).toBe(false);

    const onApplyEffect = vi.fn();
    render(
      <StudioAiEffectsChat
        targetKind="banner"
        currentAutoAnimations={["pulse_glow"]}
        currentInternalEffect="none"
        currentEffectConfig={null}
        onApplyEffect={onApplyEffect}
      />,
    );

    expect(screen.getByText(/Meus Efeitos e Animações Salvos/i)).toBeInTheDocument();
    const applyBtns = screen.getAllByRole("button", { name: /Aplicar na Prévia/i });
    fireEvent.click(applyBtns[0]!);

    await waitFor(() => {
      expect(onApplyEffect).toHaveBeenCalledTimes(1);
    });
    const appliedArg = onApplyEffect.mock.calls[0]![0];
    expect(appliedArg.autoAnimations).toContain("swing_oscillate");
    expect(appliedArg.effectConfig.sandevistanEnabled).toBe(true);
  });

  it("persiste autoAnimations e effectConfig completos no mock-client ao criar item na loja", async () => {
    const client = createMockSupabaseClient();
    await signInAsCreator(client);

    const parsed = parseEffectAiCommand(
      "quero uma animação oscilando para lá e para cá junto com Sandevistan",
      "banner",
    );

    const { data, error } = await client.rpc("studio_create_item", {
      _kind: "banner",
      _name: "Banner Sandevistan Persistido",
      _short_text: "SANDEV",
      _subtitle: "Teste completo",
      _inner_color: "preto",
      _border_color: "ciano",
      _internal_icon: "zap",
      _internal_effect: parsed.internalEffect,
      _auto_animations: parsed.autoAnimations,
      _effect_config: parsed.effectConfig,
      _nick_text_style: "neon",
      _nick_letter_colors: [],
      _destination: "coin_shop",
      _price_coins: 15000,
      _max_stock: 10,
      _price_cents: 0,
    });

    expect(error).toBeNull();
    const res = data as { status?: string; itemId?: string };
    expect(res?.itemId).toBeTruthy();
    const item = getStudioItem(res!.itemId);
    expect(item).toBeTruthy();
    expect(item!.autoAnimations).toContain("swing_oscillate");
    expect(item!.autoAnimations).toContain("sandevistan_trail");
    expect(item!.effectConfig?.swingEnabled).toBe(true);
    expect(item!.effectConfig?.sandevistanEnabled).toBe(true);
  });

  it("consulta RoProxy (limit=100 + thumbnails + avatar API) e bane 100% de Bacon Hair, Touca Vermelha e contas com <4 itens", async () => {
    const duplicateBaconUrl =
      "https://tr.rbxcdn.com/30DAY-AvatarHeadshot-CLONEDREDTOUCA000000000000000001-Png/150/150/AvatarHeadshot/Png/noFilter";
    const singleStarterRedCapUrl =
      "https://tr.rbxcdn.com/30DAY-AvatarHeadshot-SINGLETOUCAVERMELHA0000000000009-Png/150/150/AvatarHeadshot/Png/noFilter";
    const singleFewItemsUrl =
      "https://tr.rbxcdn.com/30DAY-AvatarHeadshot-FEWITEMSACCOUNT0000000000000008-Png/150/150/AvatarHeadshot/Png/noFilter";
    const uniqueUrlA =
      "https://tr.rbxcdn.com/30DAY-AvatarHeadshot-UNIQUEUSERA00000000000000000001-Png/150/150/AvatarHeadshot/Png/noFilter";
    const uniqueUrlB =
      "https://tr.rbxcdn.com/30DAY-AvatarHeadshot-UNIQUEUSERB00000000000000000002-Png/150/150/AvatarHeadshot/Png/noFilter";

    const calledUrls: string[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      calledUrls.push(url);
      if (url.includes("users.roproxy.com/v1/usernames/users")) {
        return new Response(JSON.stringify({ data: [] }), { status: 200 });
      }
      if (url.includes("groups.roproxy.com/v1/groups/739314350/users")) {
        return new Response(
          JSON.stringify({
            data: [
              {
                user: { userId: 2001, username: "Clone1", displayName: "Clone1" },
                role: { name: "Recruta" },
              },
              {
                user: { userId: 2002, username: "Clone2", displayName: "Clone2" },
                role: { name: "Soldado" },
              },
              {
                user: { userId: 2003, username: "UnicoA", displayName: "UnicoA" },
                role: { name: "Cabo" },
              },
              {
                user: { userId: 2004, username: "UnicoB", displayName: "UnicoB" },
                role: { name: "Sargento" },
              },
              {
                user: { userId: 2005, username: "InicianteTouca", displayName: "InicianteTouca" },
                role: { name: "Recruta" },
              },
              {
                user: { userId: 2006, username: "PoucosItens", displayName: "PoucosItens" },
                role: { name: "Recruta" },
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (url.includes("groups.roproxy.com/v1/groups/")) {
        return new Response(JSON.stringify({ data: [] }), { status: 200 });
      }
      if (url.includes("avatar.roproxy.com/v1/users/")) {
        if (url.includes("/2005/avatar")) {
          // Conta única mas usando Red Roblox Cap (48474313) -> deve ser banida mesmo aparecendo 1 vez!
          return new Response(
            JSON.stringify({
              assets: [
                { id: 48474313, name: "Red Roblox Cap", assetType: { name: "Hat" } },
                { id: 901, name: "Tactical Shirt", assetType: { name: "Shirt" } },
                { id: 902, name: "Tactical Pants", assetType: { name: "Pants" } },
                { id: 903, name: "Hair", assetType: { name: "HairAccessory" } },
                { id: 904, name: "Glasses", assetType: { name: "FaceAccessory" } },
              ],
            }),
            { status: 200 },
          );
        }
        if (url.includes("/2006/avatar")) {
          // Apenas 2 itens (< 4) -> rejeitada imediatamente!
          return new Response(
            JSON.stringify({
              assets: [
                { id: 910, name: "Camo Shirt", assetType: { name: "Shirt" } },
                { id: 911, name: "Simple Hair", assetType: { name: "HairAccessory" } },
              ],
            }),
            { status: 200 },
          );
        }
        // Contas avançadas válidas (2003, 2004) com 5+ itens personalizados
        return new Response(
          JSON.stringify({
            assets: [
              { id: 10001, name: "Tactical Helmet NVG", assetType: { name: "Hat" } },
              { id: 10002, name: "Anime Cyber Hair", assetType: { name: "HairAccessory" } },
              { id: 10003, name: "Combat Vest", assetType: { name: "FrontAccessory" } },
              { id: 10004, name: "Special Forces Uniform", assetType: { name: "Shirt" } },
              { id: 10005, name: "Tactical Cargo Pants", assetType: { name: "Pants" } },
            ],
          }),
          { status: 200 },
        );
      }
      if (url.includes("thumbnails.roproxy.com/v1/users/avatar-headshot")) {
        if (url.includes("userIds=5858801016") && !url.includes("2003")) {
          return new Response(
            JSON.stringify({
              data: [
                {
                  targetId: 5858801016,
                  state: "Completed",
                  imageUrl:
                    "https://tr.rbxcdn.com/30DAY-AvatarHeadshot-CREATOREXCLUDED00000000000000000-Png/150/150/AvatarHeadshot/Png/noFilter",
                },
              ],
            }),
            { status: 200 },
          );
        }
        return new Response(
          JSON.stringify({
            data: [
              { targetId: 2001, state: "Completed", imageUrl: duplicateBaconUrl },
              { targetId: 2002, state: "Completed", imageUrl: duplicateBaconUrl },
              { targetId: 2003, state: "Completed", imageUrl: uniqueUrlA },
              { targetId: 2004, state: "Completed", imageUrl: uniqueUrlB },
              { targetId: 2005, state: "Completed", imageUrl: singleStarterRedCapUrl },
              { targetId: 2006, state: "Completed", imageUrl: singleFewItemsUrl },
            ],
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({ data: [] }), { status: 200 });
    });

    vi.stubGlobal("fetch", fetchMock);
    try {
      const pool = await getLiveRobloxAvatarsPool();
      expect(
        calledUrls.some((u) =>
          u.includes("groups.roproxy.com/v1/groups/739314350/users?limit=100&sortOrder=Desc"),
        ),
      ).toBe(true);
      expect(calledUrls.some((u) => u.includes("avatar.roproxy.com/v1/users/"))).toBe(true);
      expect(
        calledUrls.some((u) =>
          u.includes("thumbnails.roproxy.com/v1/users/avatar-headshot?userIds="),
        ),
      ).toBe(true);
      // URLs clonadas, touca vermelha (mesmo única) e poucos itens devem ser 100% eliminadas!
      expect(pool.urls).not.toContain(duplicateBaconUrl);
      expect(pool.urls).not.toContain(singleStarterRedCapUrl);
      expect(pool.urls).not.toContain(singleFewItemsUrl);
      expect(isBannedAvatarUrl(singleStarterRedCapUrl)).toBe(true);
      expect(pool.urls).toContain(uniqueUrlA);
      expect(pool.urls).toContain(uniqueUrlB);
      expect(new Set(pool.urls).size).toBe(pool.urls.length);
      expect(pool.groupMembers.map((m) => m.username)).toEqual(["UnicoA", "UnicoB"]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("avalia qualidade das skins (rejeita Bacon/Touca Vermelha/<4 itens/noob e aprova skins avançadas) + Watchdog anti-duplicata em tempo real", async () => {
    const baconCheck = evaluateRobloxAvatarQuality({
      assets: [
        { id: 63690008, name: "Pal Hair", assetType: { name: "HairAccessory" } },
        { id: 144076358, name: "Blue and Black Motorcycle Shirt", assetType: { name: "Shirt" } },
        { id: 144076760, name: "Dark Green Jeans", assetType: { name: "Pants" } },
        { id: 9991, name: "Cool Glasses", assetType: { name: "FaceAccessory" } },
      ],
    });
    expect(baconCheck.approved).toBe(false);
    expect(baconCheck.reason).toBe("starter_item_banned");

    const noobCheck = evaluateRobloxAvatarQuality({
      assets: [{ id: 123, name: "Free Cap", assetType: { name: "Hat" } }],
      bodyColors: { headColorId: 24, torsoColorId: 24 },
    });
    expect(noobCheck.approved).toBe(false);

    const advancedMilitaryCheck = evaluateRobloxAvatarQuality({
      assets: [
        { id: 5001, name: "Tactical Helmet", assetType: { name: "Hat" } },
        { id: 5002, name: "Combat Plate Carrier", assetType: { name: "FrontAccessory" } },
        { id: 5003, name: "EB Camo Shirt", assetType: { name: "Shirt" } },
        { id: 5004, name: "EB Camo Pants", assetType: { name: "Pants" } },
      ],
    });
    expect(advancedMilitaryCheck.approved).toBe(true);
    expect(advancedMilitaryCheck.styleTag).toBe("military");

    // Watchdog em tempo real intercepta URL duplicada em 2 militares distintos e substitui URL banida (SVG/starter)
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const sharedUrl = REAL_ROBLOX_AVATAR_SEED[0]!;
    const bannedSvg = "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=";

    const { container } = render(
      <QueryClientProvider client={qc}>
        <div>
          <MemberAvatar robloxId={3001} uniqueSeed={1} avatarDataUrl={sharedUrl} frame={null} />
          <MemberAvatar robloxId={3002} uniqueSeed={2} avatarDataUrl={sharedUrl} frame={null} />
          <MemberAvatar robloxId={3003} uniqueSeed={3} avatarDataUrl={bannedSvg} frame={null} />
        </div>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      const imgs = Array.from(container.querySelectorAll("img"));
      expect(imgs).toHaveLength(3);
      const srcs = imgs.map((i) => i.getAttribute("src") ?? "");
      // Watchdog garantiu 3 URLs 100% únicas e nenhuma contendo SVG/starter
      expect(new Set(srcs).size).toBe(3);
      for (const s of srcs) {
        expect(isBannedAvatarUrl(s)).toBe(false);
      }
    });
  });

  it("permite construir efeitos manuais, selecionar direção outward/inward e alternar bibliotecas temáticas", async () => {
    const onApply = vi.fn();
    render(
      <StudioAiEffectsChat
        targetKind="banner"
        currentAutoAnimations={["pulse_glow"]}
        currentInternalEffect="none"
        currentEffectConfig={{ effectDirection: "outward" }}
        onApplyEffect={onApply}
      />,
    );

    // 1. Alterna para a aba do Construtor Manual
    const manualTabBtn = screen.getByRole("button", { name: /Criar Meu Próprio Efeito/i });
    fireEvent.click(manualTabBtn);

    expect(screen.getByText(/1\. Tipo de Efeito/i)).toBeInTheDocument();
    expect(screen.getByText(/2\. Direção do Efeito/i)).toBeInTheDocument();

    // 2. Clica para aplicar o efeito manual montado
    const equipBtn = screen.getByRole("button", { name: /Equipar Agora \/ Aplicar na Prévia/i });
    fireEvent.click(equipBtn);

    expect(onApply).toHaveBeenCalledTimes(1);
    const manualArg = onApply.mock.calls[0]![0];
    expect(manualArg.effectConfig.effectDirection).toBe("outward");
    expect(manualArg.effectConfig.glowEnabled).toBe(true);

    // 3. Alterna para a aba de Biblioteca & Temáticas
    const libraryTabBtn = screen.getByRole("button", { name: /Biblioteca & Temáticas/i });
    fireEvent.click(libraryTabBtn);

    expect(screen.getByRole("button", { name: /Anime & Shonen/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Militar & Tático/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Cósmico & Mítico/i })).toBeInTheDocument();
  });
});
