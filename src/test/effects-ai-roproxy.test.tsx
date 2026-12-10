import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { DivisionBadge, StudioRankChip } from "@/components/division-badge";
import { MemberAvatar, NickDisplay, TagBadge } from "@/components/member-avatar";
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
import { getLiveRobloxAvatarsPool } from "@/lib/roblox-avatars.server";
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
          />
          <MemberAvatar
            robloxId={1002}
            uniqueSeed={2}
            avatarDataUrl="https://cdn.example.com/broken-2.png"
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

  it("consulta RoProxy (groups + thumbnails) e remove URLs clonadas/touca vermelha garantindo zero repetição", async () => {
    const duplicateBaconUrl =
      "https://tr.rbxcdn.com/30DAY-AvatarHeadshot-CLONEDREDTOUCA000000000000000001-Png/150/150/AvatarHeadshot/Png/noFilter";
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
            ],
          }),
          { status: 200 },
        );
      }
      if (url.includes("groups.roproxy.com/v1/groups/")) {
        return new Response(JSON.stringify({ data: [] }), { status: 200 });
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
          u.includes("groups.roproxy.com/v1/groups/739314350/users?limit=50&sortOrder=Desc"),
        ),
      ).toBe(true);
      expect(
        calledUrls.some((u) =>
          u.includes("thumbnails.roproxy.com/v1/users/avatar-headshot?userIds="),
        ),
      ).toBe(true);
      // URL clonada (touca vermelha repetida entre Clone1 e Clone2) deve ser eliminada!
      expect(pool.urls).not.toContain(duplicateBaconUrl);
      expect(pool.urls).toContain(uniqueUrlA);
      expect(pool.urls).toContain(uniqueUrlB);
      expect(new Set(pool.urls).size).toBe(pool.urls.length);
      expect(pool.groupMembers.map((m) => m.avatarUrl)).not.toContain(duplicateBaconUrl);
      expect(pool.groupMembers.map((m) => m.username)).toEqual(["UnicoA", "UnicoB"]);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
