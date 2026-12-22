import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Suspense, lazy, useState } from "react";
import { Backpack, CheckCircle2, Crown, Layers, Shield, Sparkles, Store } from "lucide-react";

import { isVipActive, parseExtraData } from "@/lib/app-types";
import { LIMITED_DIVISIONS, SPECIAL_SHOP_DIVISIONS, divisionInfo } from "@/lib/divisions";
import { meQuery, rpcCall, shopQuery } from "@/lib/queries";
import {
  MAX_SLOTS,
  isHighOrSpecialRank,
  isLimitedRank,
  rankInfo,
  readSlotCosmetics,
  readSlotsFromExtra,
  visibleRankLabel,
} from "@/lib/ranks";
import {
  ALL_BANNERS_LIST,
  ALL_TAGS_LIST,
  COIN_SHOP_FRAME_ITEMS,
  CREATOR_PRISMATIC_FRAME_ID,
  CREATOR_PRISMATIC_NICK,
  CREATOR_PRISMATIC_NICK_ID,
  CREATOR_PRISMATIC_TAG_ID,
  LIMITED_SHOP_ITEMS,
  NICK_EFFECTS,
  SECRET_BANNER_ID,
  SUPREME_CREATOR_BANNER_ID,
  bannerInfo,
  dedupeShopEntries,
  frameInfo,
  hasCreatorPrismaticAccess,
  hasZioSecretBannerAccess,
  isCreatorExclusiveCosmetic,
  nickEffectInfo,
  tagInfo,
} from "@/lib/shop";
import { ensureEventRewardsRegistered } from "@/lib/map-events";
import { getAllStudioItems } from "@/lib/studio";
import { useAction } from "@/hooks/use-action";
import { useProfileDiscordWebhook } from "@/hooks/use-profile-discord-webhook";
import { PageHeader } from "@/components/brand";
import { DivisionBadge, StudioRankChip } from "@/components/division-badge";
import { MemberAvatar, NickDisplay, TagBadge } from "@/components/member-avatar";
import { ProfileBanner } from "@/components/profile-banner";
import { RouteError, RouteNotFound, TabSkeleton } from "@/components/states";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const LazyNickPaletteEditor = lazy(() =>
  import("@/components/nick-palette-editor").then((m) => ({
    default: m.NickPaletteEditor,
  })),
);

type InventoryCategory = "all" | "banner" | "frame" | "tag" | "nick" | "rank" | "division";

const VALID_CATS = new Set<InventoryCategory>([
  "all",
  "banner",
  "frame",
  "tag",
  "nick",
  "rank",
  "division",
]);

function isCategory(v: unknown): v is InventoryCategory {
  return typeof v === "string" && VALID_CATS.has(v as InventoryCategory);
}

export const Route = createFileRoute("/_authenticated/inventario")({
  validateSearch: (search: Record<string, unknown>): { cat?: InventoryCategory } =>
    isCategory(search["cat"]) ? { cat: search["cat"] } : {},
  head: () => ({
    meta: [
      { title: "Inventário — EB Perfil" },
      {
        name: "description",
        content:
          "Todos os seus banners, molduras, tags, estilos de nick, patentes e divisões em um só lugar.",
      },
      { property: "og:title", content: "Inventário — EB Perfil" },
      { property: "og:type", content: "website" },
    ],
  }),
  loader: ({ context }) => {
    void context.queryClient.prefetchQuery(meQuery);
    void context.queryClient.prefetchQuery(shopQuery);
  },
  component: InventarioPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function InventarioPage() {
  const { data: me } = useSuspenseQuery(meQuery);
  const { data: shop } = useSuspenseQuery(shopQuery);
  const { cat = "all" } = Route.useSearch();
  const navigate = Route.useNavigate();

  const extra = parseExtraData(me.profile.extra_data);
  const vipActive = isVipActive(me.profile.extra_data);
  const isCreator = hasCreatorPrismaticAccess(
    me.profile.roblox_id,
    me.profile.rank,
    me.profile.nick,
  );
  const { maxSlots, activeSlot, slots } = readSlotsFromExtra(
    me.profile.extra_data,
    me.profile.rank,
    me.profile.division,
    extra.equipped_banner,
    me.profile.equipped_tag,
  );

  const [selectedSlot, setSelectedSlot] = useState<number>(activeSlot);
  const targetSlotNum = slots.some((s) => s.slot === selectedSlot) ? selectedSlot : activeSlot;
  const targetSlotObj = slots.find((s) => s.slot === targetSlotNum) ?? slots[0];
  const isTargetActive = targetSlotNum === activeSlot;

  const targetCosmetics = readSlotCosmetics(me.profile.extra_data, targetSlotNum);

  const currentBanner = isTargetActive
    ? (extra.equipped_banner ?? targetSlotObj?.banner ?? null)
    : (targetSlotObj?.banner ?? null);
  const currentTag = isTargetActive
    ? (me.profile.equipped_tag ?? targetSlotObj?.tag ?? null)
    : (targetSlotObj?.tag ?? null);
  const currentNickEffect = isTargetActive
    ? (extra.equipped_nick_effect ?? targetCosmetics.nickEffect ?? null)
    : (targetCosmetics.nickEffect ?? null);
  const currentDivision = isTargetActive
    ? (me.profile.division ?? targetCosmetics.specialDivision ?? targetSlotObj?.division ?? null)
    : (targetCosmetics.specialDivision ?? targetSlotObj?.division ?? null);
  const currentRank = isTargetActive ? me.profile.rank : (targetSlotObj?.rank ?? me.profile.rank);
  const currentFrame = me.profile.equipped_frame ?? null;

  const safeBanner =
    currentBanner && isCreatorExclusiveCosmetic(currentBanner) && !isCreator ? null : currentBanner;
  const safeFrame =
    currentFrame && isCreatorExclusiveCosmetic(currentFrame) && !isCreator ? null : currentFrame;
  const safeTag =
    currentTag && isCreatorExclusiveCosmetic(currentTag) && !isCreator ? null : currentTag;
  const safeNickEffect =
    currentNickEffect && isCreatorExclusiveCosmetic(currentNickEffect) && !isCreator
      ? null
      : currentNickEffect;

  const equipItem = useAction(
    async ({
      kind,
      item,
      slot,
    }: {
      kind: "banner" | "frame" | "tag" | "nick_effect" | "division_special" | "division" | "rank";
      item: string | null;
      slot?: number;
    }) => {
      const payload: Record<string, unknown> = {
        _kind: kind,
        _slot: slot ?? targetSlotNum,
      };
      if (item !== null) payload["_item"] = item;
      await rpcCall("equip_item", payload, "Não foi possível atualizar o equipamento.");
      return item !== null;
    },
    {
      refresh: ["me", "members", "shop"],
      success: (equipped) =>
        equipped
          ? `✅ Equipado no Slot ${targetSlotNum}!`
          : `Item desequipado do Slot ${targetSlotNum}.`,
    },
  );

  const notifyDiscordProfile = useProfileDiscordWebhook();

  const selectActiveSlot = useAction(
    async (slotNum: number) => {
      await rpcCall(
        "select_active_slot",
        { _slot: slotNum },
        "Não foi possível trocar o slot ativo.",
      );
      return slotNum;
    },
    {
      refresh: ["me", "members"],
      success: (slotNum) => {
        const chosen = slots.find((s) => s.slot === slotNum);
        if (chosen) {
          notifyDiscordProfile({
            discordId: me.profile.discord_username,
            rank: chosen.rank,
            division: chosen.division,
          });
        }
        return `🎖️ Slot ${String(slotNum)} ativado no seu perfil!`;
      },
    },
  );

  const toggleCreatorPrismaticBundle = useAction(
    async (enable: boolean) => {
      const steps: Array<[string, string | null]> = [
        ["tag", enable ? CREATOR_PRISMATIC_TAG_ID : null],
        ["frame", enable ? CREATOR_PRISMATIC_FRAME_ID : null],
        ["nick_effect", enable ? CREATOR_PRISMATIC_NICK_ID : null],
        ["banner", enable ? SUPREME_CREATOR_BANNER_ID : null],
      ];
      for (const [kind, item] of steps) {
        const payload: Record<string, unknown> = {
          _kind: kind,
          _slot: targetSlotNum,
        };
        if (item !== null) payload["_item"] = item;
        await rpcCall("equip_item", payload, "Não foi possível atualizar o pacote Creator.");
      }
      return enable;
    },
    {
      refresh: ["me", "members", "shop"],
      success: (enable) =>
        enable
          ? "🌈 Conjunto Supremo Prismático do Creator equipado!"
          : "Conjunto Prismático do Creator desequipado.",
    },
  );

  const canSeeZioSecret = hasZioSecretBannerAccess(
    me.profile.roblox_id,
    me.profile.rank,
    slots,
    shop.owned,
  );

  ensureEventRewardsRegistered();
  const allInventoryStudioItems = [
    ...shop.studioItems,
    ...getAllStudioItems().filter(
      (st) => st.id.startsWith("evt_") && !shop.studioItems.some((s) => s.id === st.id),
    ),
  ];

  const ownsStudio = (st: { id: string; rewardValue: string; destination: string }) =>
    (st.destination === "inventory_creator" && isCreator) ||
    shop.owned.includes(st.id) ||
    (st.rewardValue ? shop.owned.includes(st.rewardValue) : false);

  // 1. Banners possuídos ou desbloqueados (+ Estúdio + Eventos)
  const studioBanners = allInventoryStudioItems
    .filter((s) => s.kind === "banner" && ownsStudio(s))
    .map((s) => bannerInfo(s.id))
    .filter((b): b is NonNullable<typeof b> => Boolean(b));

  const ownedBanners = dedupeShopEntries([
    ...ALL_BANNERS_LIST.filter((b) => {
      if (b.id === SUPREME_CREATOR_BANNER_ID) return isCreator;
      if (b.id === SECRET_BANNER_ID) return canSeeZioSecret;
      return shop.owned.includes(b.id);
    }),
    ...studioBanners,
  ]);

  // 2. Molduras possuídas ou desbloqueadas (+ Estúdio + Eventos)
  const studioFrameIds = allInventoryStudioItems
    .filter((s) => s.kind === "frame" && ownsStudio(s))
    .map((s) => s.id);

  const knownFrameIds = Array.from(
    new Set([
      ...(isCreator ? [CREATOR_PRISMATIC_FRAME_ID] : []),
      ...shop.owned.filter((id) => Boolean(frameInfo(id))),
      ...(vipActive ? ["frame_vip_dourada"] : []),
      ...(canSeeZioSecret ? ["frame_zio_secreta"] : []),
      ...COIN_SHOP_FRAME_ITEMS.filter((f) => shop.owned.includes(f.id)).map((f) => f.id),
      ...studioFrameIds,
    ]),
  ).filter((id) => !isCreatorExclusiveCosmetic(id) || isCreator);

  const ownedFrames = dedupeShopEntries(
    knownFrameIds.map((id) => frameInfo(id)).filter((f): f is NonNullable<typeof f> => Boolean(f)),
  );

  // 3. Tags possuídas ou desbloqueadas (+ Estúdio + Eventos)
  const studioTags = allInventoryStudioItems
    .filter((s) => s.kind === "tag" && ownsStudio(s))
    .map((s) => tagInfo(s.id))
    .filter((t): t is NonNullable<typeof t> => Boolean(t));

  const ownedTags = dedupeShopEntries([
    ...ALL_TAGS_LIST.filter((t) => {
      if (isCreatorExclusiveCosmetic(t.id)) return isCreator;
      if (shop.owned.includes(t.id)) return true;
      if (t.id === "tag_creator" && isCreator) return true;
      if (
        t.id === "tag_subcreator" &&
        (me.profile.rank === "Sub-Creator" || slots.some((s) => s.rank === "Sub-Creator"))
      ) {
        return true;
      }
      if (
        t.id === "tag_ziocompany" &&
        (me.profile.rank === "Zio Company" || slots.some((s) => s.rank === "Zio Company"))
      ) {
        return true;
      }
      if (t.id === "tag_headadmin" && me.profile.rank === "HeadAdmin") return true;
      if (t.id === "tag_vip" && vipActive) return true;
      if (t.id === "tag_instrutor" && me.isInstructor) return true;
      return false;
    }),
    ...studioTags,
  ]);

  // 4. Estilos de Nick possuídos + Exclusivo Creator + Estúdio
  const studioNickEffects = shop.studioItems
    .filter((s) => s.kind === "nick_effect" && ownsStudio(s))
    .map((s) => nickEffectInfo(s.id))
    .filter((n): n is NonNullable<typeof n> => Boolean(n));

  const ownedNickEffects = dedupeShopEntries([
    ...(isCreator ? [CREATOR_PRISMATIC_NICK] : []),
    ...NICK_EFFECTS.filter((n) => shop.owned.includes(n.id)),
    ...studioNickEffects,
  ]);

  // 5. Patentes Limitadas + Patentes do Estúdio + Patentes nos Slots
  const ownedLimitedRanks = LIMITED_SHOP_ITEMS.filter(
    (li) =>
      li.kind === "rank" && (shop.owned.includes(li.id) || shop.owned.includes(li.rewardValue)),
  );
  const ownedStudioRanks = dedupeShopEntries(
    shop.studioItems.filter((s) => s.kind === "rank" && ownsStudio(s)),
  );

  // 6. Divisões Especiais + Divisões Limitadas + Divisões do Estúdio
  const ownedSpecialDivisions = SPECIAL_SHOP_DIVISIONS.filter(
    (d) => d.specialItemId && shop.owned.includes(d.specialItemId),
  );
  const ownedLimitedDivisions = LIMITED_DIVISIONS.filter((d) => {
    const limItem = LIMITED_SHOP_ITEMS.find(
      (li) => li.kind === "division" && li.rewardValue === d.code,
    );
    return shop.owned.includes(d.code) || (limItem ? shop.owned.includes(limItem.id) : false);
  });
  const ownedStudioDivisions = dedupeShopEntries(
    shop.studioItems.filter((s) => s.kind === "division" && ownsStudio(s)),
  );

  const totalOwnedCount =
    ownedBanners.length +
    ownedFrames.length +
    ownedTags.length +
    ownedNickEffects.length +
    ownedLimitedRanks.length +
    ownedStudioRanks.length +
    slots.length +
    ownedSpecialDivisions.length +
    ownedLimitedDivisions.length +
    ownedStudioDivisions.length;

  const categories: ReadonlyArray<{
    id: InventoryCategory;
    label: string;
    count: number;
  }> = [
    { id: "all", label: "Todos", count: totalOwnedCount },
    { id: "banner", label: "🖼️ Banners", count: ownedBanners.length },
    { id: "frame", label: "✨ Molduras", count: ownedFrames.length },
    { id: "tag", label: "🏷️ Tags", count: ownedTags.length },
    { id: "nick", label: "🎨 Nicks", count: ownedNickEffects.length },
    {
      id: "rank",
      label: "🎖️ Patentes",
      count: ownedLimitedRanks.length + ownedStudioRanks.length + slots.length,
    },
    {
      id: "division",
      label: "🛡️ Divisões",
      count:
        ownedSpecialDivisions.length + ownedLimitedDivisions.length + ownedStudioDivisions.length,
    },
  ];

  const show = (c: Exclude<InventoryCategory, "all">) => cat === "all" || cat === c;
  const busy =
    equipItem.isPending || selectActiveSlot.isPending || toggleCreatorPrismaticBundle.isPending;

  const isAllCreatorPrismOn =
    safeTag === CREATOR_PRISMATIC_TAG_ID &&
    safeFrame === CREATOR_PRISMATIC_FRAME_ID &&
    safeNickEffect === CREATOR_PRISMATIC_NICK_ID;

  return (
    <>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <PageHeader
          title="Inventário"
          subtitle="Todos os itens comprados na Loja e desbloqueados por patente, salvos nos seus slots."
        />
        <Button asChild size="sm" variant="outline" className="shrink-0">
          <Link to="/loja" search={{ tab: "moedas" }}>
            <Store className="size-3.5" /> Ir à Loja
          </Link>
        </Button>
      </div>

      {/* Prévia Ao Vivo + Seletor de Slot Alvo */}
      <section
        aria-label="Prévia equipada do perfil"
        className="rounded-xl border border-primary/40 bg-card p-4"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 font-display text-sm font-bold uppercase tracking-wider text-primary">
            <Backpack className="size-4" /> Prévia ao Vivo · Slot {targetSlotNum}
            {isTargetActive ? " (Ativo)" : " (Reserva)"}
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            {slots.map((s) => (
              <button
                key={s.slot}
                type="button"
                onClick={() => setSelectedSlot(s.slot)}
                className={cn(
                  "min-h-8 rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors",
                  targetSlotNum === s.slot
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background/70 text-muted-foreground hover:text-foreground",
                )}
              >
                Slot {s.slot}
                {s.slot === activeSlot ? " ★" : ""}
              </button>
            ))}
            {!isTargetActive ? (
              <Button
                size="sm"
                variant="secondary"
                className="h-8 text-xs font-semibold"
                disabled={busy}
                onClick={() => selectActiveSlot.mutate(targetSlotNum)}
              >
                Ativar Slot {targetSlotNum}
              </Button>
            ) : null}
          </div>
        </div>

        {safeBanner ? (
          <div className="mb-3">
            <ProfileBanner bannerId={safeBanner} slotTitle={targetSlotObj?.title ?? null} compact />
          </div>
        ) : null}

        <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3.5">
          <MemberAvatar robloxId={me.profile.roblox_id} frame={safeFrame} className="size-16" />
          <div className="min-w-0">
            <p className="truncate font-display text-2xl font-bold leading-none tracking-wide">
              <NickDisplay
                name={me.profile.war_name ?? me.profile.nick}
                effectId={safeNickEffect}
                customPalette={extra.nick_palette ?? null}
                allowCreatorPrismatic={isCreator}
              />
            </p>
            <p className="mt-1 truncate text-xs text-muted-foreground">@{me.profile.nick}</p>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              {rankInfo(currentRank).studioItem ? (
                <StudioRankChip rank={currentRank} />
              ) : (
                <span
                  className={cn(
                    "text-xs font-semibold text-primary",
                    isHighOrSpecialRank(currentRank) && "font-bold",
                  )}
                >
                  🎖️ {visibleRankLabel(currentRank, me.profile.roblox_id, true)}
                </span>
              )}
              <DivisionBadge code={currentDivision} />
              <TagBadge tag={safeTag} />
            </div>
          </div>
        </div>
      </section>

      {/* Painel Exclusivo Supremo Prismático (SOMENTE rip_zio850 / 5858801016) */}
      {isCreator ? (
        <section
          aria-label="Conjunto Exclusivo Prismático do Creator"
          className="mt-4 rounded-xl border border-primary/60 bg-gradient-to-br from-card via-card to-primary/10 p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 font-display text-lg font-bold uppercase tracking-wide text-primary">
                <Crown className="size-5" /> Conjunto Exclusivo Prismático do Creator
              </h2>
              <p className="text-xs text-muted-foreground">
                Visível e equipável somente por @{me.profile.nick} (5858801016). Equipe ou desequipe
                cada efeito livremente no Slot {targetSlotNum}.
              </p>
            </div>
            <Button
              size="sm"
              variant={isAllCreatorPrismOn ? "outline" : "default"}
              className="btn-glow font-semibold"
              disabled={busy}
              onClick={() => toggleCreatorPrismaticBundle.mutate(!isAllCreatorPrismOn)}
            >
              <Sparkles className="size-3.5" />
              {isAllCreatorPrismOn ? "Desequipar Conjunto" : "Equipar Tudo"}
            </Button>
          </div>

          <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {/* Tag Prismática CREATOR */}
            <div className="flex flex-col justify-between gap-2.5 rounded-lg border border-border/80 bg-background/70 p-3">
              <div className="flex items-center justify-between gap-2">
                <TagBadge tag={CREATOR_PRISMATIC_TAG_ID} />
                <span className="text-[0.68rem] font-semibold text-primary">
                  {safeTag === CREATOR_PRISMATIC_TAG_ID ? "Equipada" : "Livre"}
                </span>
              </div>
              <p className="text-xs font-semibold">Tag &lsquo;CREATOR&rsquo; Prismática</p>
              <Button
                size="sm"
                variant={safeTag === CREATOR_PRISMATIC_TAG_ID ? "outline" : "secondary"}
                className="w-full"
                disabled={busy}
                onClick={() =>
                  equipItem.mutate({
                    kind: "tag",
                    item: safeTag === CREATOR_PRISMATIC_TAG_ID ? null : CREATOR_PRISMATIC_TAG_ID,
                  })
                }
              >
                {safeTag === CREATOR_PRISMATIC_TAG_ID ? "Desequipar" : "Equipar"}
              </Button>
            </div>

            {/* Moldura Prismática Giratória */}
            <div className="flex flex-col justify-between gap-2.5 rounded-lg border border-border/80 bg-background/70 p-3">
              <div className="flex items-center justify-between gap-2">
                <MemberAvatar
                  robloxId={me.profile.roblox_id}
                  frame={CREATOR_PRISMATIC_FRAME_ID}
                  className="size-12"
                />
                <span className="text-[0.68rem] font-semibold text-primary">
                  {safeFrame === CREATOR_PRISMATIC_FRAME_ID ? "Equipada" : "Livre"}
                </span>
              </div>
              <p className="text-xs font-semibold">Moldura Prismática Giratória</p>
              <Button
                size="sm"
                variant={safeFrame === CREATOR_PRISMATIC_FRAME_ID ? "outline" : "secondary"}
                className="w-full"
                disabled={busy}
                onClick={() =>
                  equipItem.mutate({
                    kind: "frame",
                    item:
                      safeFrame === CREATOR_PRISMATIC_FRAME_ID ? null : CREATOR_PRISMATIC_FRAME_ID,
                  })
                }
              >
                {safeFrame === CREATOR_PRISMATIC_FRAME_ID ? "Desequipar" : "Equipar"}
              </Button>
            </div>

            {/* Nick Prismático com Cores Separadas + Coroa */}
            <div className="flex flex-col justify-between gap-2.5 rounded-lg border border-border/80 bg-background/70 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-display text-lg font-bold">
                  <NickDisplay
                    name={me.profile.war_name ?? me.profile.nick}
                    effectId={CREATOR_PRISMATIC_NICK_ID}
                  />
                </span>
                <span className="shrink-0 text-[0.68rem] font-semibold text-primary">
                  {safeNickEffect === CREATOR_PRISMATIC_NICK_ID ? "Equipado" : "Livre"}
                </span>
              </div>
              <p className="text-xs font-semibold">Nick Prismático + Coroa</p>
              <Button
                size="sm"
                variant={safeNickEffect === CREATOR_PRISMATIC_NICK_ID ? "outline" : "secondary"}
                className="w-full"
                disabled={busy}
                onClick={() =>
                  equipItem.mutate({
                    kind: "nick_effect",
                    item:
                      safeNickEffect === CREATOR_PRISMATIC_NICK_ID
                        ? null
                        : CREATOR_PRISMATIC_NICK_ID,
                  })
                }
              >
                {safeNickEffect === CREATOR_PRISMATIC_NICK_ID ? "Desequipar" : "Equipar"}
              </Button>
            </div>

            {/* Banner Supremo Creator */}
            <div className="flex flex-col justify-between gap-2.5 rounded-lg border border-border/80 bg-background/70 p-3">
              <ProfileBanner bannerId={SUPREME_CREATOR_BANNER_ID} compact />
              <p className="text-xs font-semibold">Banner Supremo Creator</p>
              <Button
                size="sm"
                variant={safeBanner === SUPREME_CREATOR_BANNER_ID ? "outline" : "secondary"}
                className="w-full"
                disabled={busy}
                onClick={() =>
                  equipItem.mutate({
                    kind: "banner",
                    item:
                      safeBanner === SUPREME_CREATOR_BANNER_ID ? null : SUPREME_CREATOR_BANNER_ID,
                  })
                }
              >
                {safeBanner === SUPREME_CREATOR_BANNER_ID ? "Desequipar" : "Equipar"}
              </Button>
            </div>
          </div>
        </section>
      ) : null}

      {/* Abas de Categorias do Inventário */}
      <div
        role="tablist"
        aria-label="Categorias do inventário"
        className="mt-5 flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none]"
      >
        {categories.map((c) => (
          <button
            key={c.id}
            type="button"
            role="tab"
            aria-selected={cat === c.id}
            onClick={() =>
              void navigate({
                to: ".",
                search: c.id === "all" ? {} : { cat: c.id },
                replace: true,
              })
            }
            className={cn(
              "inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors",
              cat === c.id
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-muted-foreground hover:text-foreground",
            )}
          >
            <span>{c.label}</span>
            <span
              className={cn(
                "rounded px-1.5 py-0.5 text-[0.65rem] tabular-nums",
                cat === c.id ? "bg-background/20" : "bg-background/80 text-foreground",
              )}
            >
              {c.count}
            </span>
          </button>
        ))}
      </div>

      {/* Banners */}
      {show("banner") ? (
        <section className="mt-5">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold uppercase tracking-wide">
              🖼️ Banners ({ownedBanners.length})
            </h2>
            <Link
              to="/loja"
              search={{ tab: "moedas" }}
              className="text-xs font-semibold text-primary hover:underline"
            >
              Loja de Banners →
            </Link>
          </div>
          {ownedBanners.length === 0 ? (
            <EmptyCategoryCard
              message="Você ainda não comprou banners animados."
              to="/loja"
              actionLabel="Comprar Banners"
            />
          ) : (
            <ul className="grid gap-3 md:grid-cols-2">
              {ownedBanners.map((b) => {
                const equipped = safeBanner === b.id;
                return (
                  <li
                    key={b.id}
                    className={cn(
                      "flex flex-col gap-3 rounded-xl border bg-card p-3",
                      equipped ? "border-primary/70" : "border-border",
                    )}
                  >
                    <ProfileBanner
                      bannerId={b.id}
                      previewLabel={equipped ? "Equipado" : b.tierLabel}
                    />
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{b.name}</p>
                        <p className="text-xs text-muted-foreground">{b.tierLabel}</p>
                      </div>
                      <Button
                        size="sm"
                        variant={equipped ? "outline" : "default"}
                        className="btn-glow shrink-0"
                        disabled={busy}
                        onClick={() =>
                          equipItem.mutate({
                            kind: "banner",
                            item: equipped ? null : b.id,
                          })
                        }
                      >
                        {equipped ? "Desequipar" : "Equipar"}
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : null}

      {/* Molduras */}
      {show("frame") ? (
        <section className="mt-6">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold uppercase tracking-wide">
              ✨ Molduras ({ownedFrames.length})
            </h2>
            <Link
              to="/loja"
              search={{ tab: "moedas" }}
              className="text-xs font-semibold text-primary hover:underline"
            >
              Loja de Molduras →
            </Link>
          </div>
          {ownedFrames.length === 0 ? (
            <EmptyCategoryCard
              message="Nenhuma moldura desbloqueada no seu inventário ainda."
              to="/loja"
              actionLabel="Ver Molduras na Loja"
            />
          ) : (
            <ul className="grid gap-3 md:grid-cols-2">
              {ownedFrames.map((f) => {
                const equipped = safeFrame === f.id;
                return (
                  <li
                    key={f.id}
                    className={cn(
                      "grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border bg-card p-3",
                      equipped ? "border-primary/70" : "border-border",
                    )}
                  >
                    <MemberAvatar
                      robloxId={me.profile.roblox_id}
                      frame={f.id}
                      className="size-14"
                    />
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{f.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {f.tierLabel} {equipped ? "· Equipada no perfil" : ""}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant={equipped ? "outline" : "default"}
                      disabled={busy}
                      onClick={() =>
                        equipItem.mutate({
                          kind: "frame",
                          item: equipped ? null : f.id,
                        })
                      }
                    >
                      {equipped ? "Desequipar" : "Equipar"}
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : null}

      {/* Tags */}
      {show("tag") ? (
        <section className="mt-6">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold uppercase tracking-wide">
              🏷️ Tags ({ownedTags.length})
            </h2>
            <Link
              to="/loja"
              search={{ tab: "moedas" }}
              className="text-xs font-semibold text-primary hover:underline"
            >
              Loja de Tags →
            </Link>
          </div>
          {ownedTags.length === 0 ? (
            <EmptyCategoryCard
              message="Nenhuma tag adquirida ou desbloqueada ainda."
              to="/loja"
              actionLabel="Ver Tags na Loja"
            />
          ) : (
            <ul className="grid gap-3 md:grid-cols-2">
              {ownedTags.map((t) => {
                const equipped = safeTag === t.id;
                return (
                  <li
                    key={t.id}
                    className={cn(
                      "flex flex-col justify-between gap-2.5 rounded-xl border bg-card p-3",
                      equipped ? "border-primary/70" : "border-border",
                    )}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <TagBadge
                        tag={t.id}
                        className="max-w-full whitespace-normal text-left leading-tight"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="break-words text-sm font-semibold leading-snug">{t.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {t.creatorOnly
                            ? "Exclusiva Creator"
                            : typeof t.shopPrice === "number"
                              ? "Loja / Evento"
                              : "Desbloqueio por Patente"}
                          {equipped ? " · Equipada" : ""}
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant={equipped ? "outline" : "default"}
                        className="shrink-0"
                        disabled={busy}
                        onClick={() =>
                          equipItem.mutate({
                            kind: "tag",
                            item: equipped ? null : t.id,
                          })
                        }
                      >
                        {equipped ? "Desequipar" : "Equipar"}
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : null}

      {/* Estilos de Nick */}
      {show("nick") ? (
        <section className="mt-6">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold uppercase tracking-wide">
              🎨 Estilos de Nick ({ownedNickEffects.length})
            </h2>
            <Link
              to="/loja"
              search={{ tab: "moedas" }}
              className="text-xs font-semibold text-primary hover:underline"
            >
              Loja de Nicks →
            </Link>
          </div>
          <div className="mb-4">
            <Suspense fallback={<TabSkeleton rows={1} />}>
              <LazyNickPaletteEditor
                nick={me.profile.war_name ?? me.profile.nick}
                currentPalette={extra.nick_palette ?? null}
                isCreator={isCreator}
                hasActiveShopEffect={Boolean(safeNickEffect)}
              />
            </Suspense>
          </div>
          {ownedNickEffects.length === 0 ? (
            <EmptyCategoryCard
              message="Você ainda não adquiriu efeitos animados de nick."
              to="/loja"
              actionLabel="Comprar Estilos de Nick"
            />
          ) : (
            <ul className="grid gap-3 md:grid-cols-2">
              {ownedNickEffects.map((n) => {
                const equipped = safeNickEffect === n.id;
                return (
                  <li
                    key={n.id}
                    className={cn(
                      "flex flex-col justify-between gap-2.5 rounded-xl border bg-card p-3.5",
                      equipped ? "border-primary/70" : "border-border",
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate font-display text-2xl font-bold tracking-wide">
                        <NickDisplay
                          name={me.profile.war_name ?? me.profile.nick}
                          effectId={n.id}
                        />
                      </p>
                      <span className="shrink-0 text-xs font-semibold text-primary">
                        {equipped ? "Equipado" : n.creatorOnly ? "Exclusivo" : "Comprado"}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">{n.description}</p>
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold">{n.name}</span>
                      <Button
                        size="sm"
                        variant={equipped ? "outline" : "default"}
                        disabled={busy}
                        onClick={() =>
                          equipItem.mutate({
                            kind: "nick_effect",
                            item: equipped ? null : n.id,
                          })
                        }
                      >
                        {equipped ? "Desequipar" : "Equipar"}
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : null}

      {/* Patentes Limitadas, do Estúdio e Patentes nos Slots */}
      {show("rank") ? (
        <section className="mt-6">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold uppercase tracking-wide">
              🎖️ Patentes Limitadas, Estúdio &amp; Slots (
              {ownedLimitedRanks.length + ownedStudioRanks.length + slots.length})
            </h2>
            <Link
              to="/loja"
              search={{ tab: "limitada" }}
              className="text-xs font-semibold text-amber-300 hover:underline"
            >
              Loja Limitada →
            </Link>
          </div>

          <ul className="grid gap-3 md:grid-cols-2">
            {ownedStudioRanks.map((st) => {
              const equipped = currentRank === st.rewardValue;
              return (
                <li
                  key={st.id}
                  className={cn(
                    "flex flex-col justify-between gap-3 rounded-xl border bg-card p-3.5",
                    equipped ? "border-primary/70" : "border-amber-500/40",
                  )}
                >
                  <div className="space-y-2">
                    <span className="rounded bg-amber-500/15 px-2 py-0.5 text-[0.68rem] font-bold uppercase tracking-wider text-amber-300">
                      {st.destination === "inventory_creator"
                        ? "Exclusivo Creator"
                        : "Patente do Estúdio"}
                    </span>
                    <div>
                      <StudioRankChip rank={st.rewardValue} studioOverride={st} />
                    </div>
                    {st.subtitle ? (
                      <p className="text-xs text-muted-foreground">{st.subtitle}</p>
                    ) : null}
                  </div>
                  <Button
                    size="sm"
                    variant={equipped ? "outline" : "default"}
                    className="btn-glow w-full font-semibold"
                    disabled={busy}
                    onClick={() =>
                      equipItem.mutate({
                        kind: "rank",
                        item: equipped ? null : st.rewardValue,
                      })
                    }
                  >
                    {equipped ? "Desequipar Patente" : `Equipar no Slot ${targetSlotNum}`}
                  </Button>
                </li>
              );
            })}

            {ownedLimitedRanks.map((item) => {
              const equipped = currentRank === item.rewardValue;
              return (
                <li
                  key={item.id}
                  className={cn(
                    "flex flex-col justify-between gap-3 rounded-xl border bg-card p-3.5",
                    equipped ? "border-amber-400" : "border-amber-500/40",
                  )}
                >
                  <div>
                    <span className="rounded bg-amber-500/15 px-2 py-0.5 text-[0.68rem] font-bold uppercase tracking-wider text-amber-300">
                      {item.tierLabel}
                    </span>
                    <p className="mt-2 font-display text-xl font-bold uppercase text-primary">
                      👑 {item.rewardValue}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">{item.description}</p>
                  </div>
                  <Button
                    size="sm"
                    variant={equipped ? "outline" : "default"}
                    className="btn-glow w-full font-semibold"
                    disabled={busy}
                    onClick={() =>
                      equipItem.mutate({
                        kind: "rank",
                        item: equipped ? null : item.rewardValue,
                      })
                    }
                  >
                    {equipped ? "Desequipar Patente Limitada" : `Equipar no Slot ${targetSlotNum}`}
                  </Button>
                </li>
              );
            })}

            {slots.map((s) => {
              const isActive = s.slot === activeSlot;
              const isLimited = isLimitedRank(s.rank);
              return (
                <li
                  key={`slot-rank-${s.slot}`}
                  className={cn(
                    "flex flex-col justify-between gap-3 rounded-xl border bg-card p-3.5",
                    isActive ? "border-primary/70" : "border-border",
                  )}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                        <Layers className="size-3.5 text-primary" /> Slot {s.slot}/{maxSlots}
                      </span>
                      {isActive ? (
                        <span className="inline-flex items-center gap-1 rounded bg-primary/15 px-1.5 py-0.5 text-[0.68rem] font-bold text-primary">
                          <CheckCircle2 className="size-3" /> Ativo
                        </span>
                      ) : null}
                    </div>
                    <p
                      className={cn(
                        "mt-2 font-display text-xl font-bold uppercase",
                        isHighOrSpecialRank(s.rank) ? "text-primary" : "",
                      )}
                    >
                      🎖️ {visibleRankLabel(s.rank, me.profile.roblox_id, true)}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {isLimited
                        ? "Patente limitada equipada neste slot"
                        : "Patente militar desbloqueada no seu histórico"}
                    </p>
                  </div>
                  {isActive ? (
                    <Button asChild size="sm" variant="outline" className="w-full">
                      <Link to="/perfil" hash="slots">
                        Gerenciar Slots
                      </Link>
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="secondary"
                      className="btn-glow w-full font-semibold"
                      disabled={busy}
                      onClick={() => selectActiveSlot.mutate(s.slot)}
                    >
                      Ativar Slot {s.slot}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {/* Divisões Especiais, Limitadas & do Estúdio */}
      {show("division") ? (
        <section className="mt-6">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold uppercase tracking-wide">
              🛡️ Divisões Especiais, Limitadas &amp; Estúdio (
              {ownedSpecialDivisions.length +
                ownedLimitedDivisions.length +
                ownedStudioDivisions.length}
              )
            </h2>
            <Link
              to="/loja"
              search={{ tab: "moedas" }}
              className="text-xs font-semibold text-primary hover:underline"
            >
              Ver Divisões →
            </Link>
          </div>
          {ownedSpecialDivisions.length +
            ownedLimitedDivisions.length +
            ownedStudioDivisions.length ===
          0 ? (
            <EmptyCategoryCard
              message="Você ainda não comprou divisões especiais, limitadas ou do Estúdio."
              to="/loja"
              actionLabel="Explorar Divisões"
            />
          ) : (
            <ul className="grid gap-3 md:grid-cols-2">
              {ownedStudioDivisions.map((st) => {
                const equipped = currentDivision === st.rewardValue;
                return (
                  <li
                    key={st.id}
                    className={cn(
                      "flex flex-col justify-between gap-2.5 rounded-xl border bg-card p-3.5",
                      equipped ? "border-primary/70" : "border-amber-500/40",
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <DivisionBadge code={st.rewardValue} studioOverride={st} />
                      <span className="text-xs font-semibold text-amber-300">
                        {equipped ? "Equipada" : "Estúdio"}
                      </span>
                    </div>
                    <p className="text-sm font-semibold">{st.name}</p>
                    <Button
                      size="sm"
                      variant={equipped ? "outline" : "default"}
                      disabled={busy}
                      onClick={() =>
                        equipItem.mutate({
                          kind: "division",
                          item: equipped ? null : st.id,
                        })
                      }
                    >
                      {equipped ? "Desequipar" : "Equipar"}
                    </Button>
                  </li>
                );
              })}

              {ownedLimitedDivisions.map((d) => {
                const equipped = currentDivision === d.code;
                return (
                  <li
                    key={d.code}
                    className={cn(
                      "flex flex-col justify-between gap-2.5 rounded-xl border bg-card p-3.5",
                      equipped ? "border-amber-400" : "border-amber-500/40",
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <DivisionBadge code={d.code} />
                      <span className="text-xs font-semibold text-amber-300">
                        {equipped ? "Equipada" : "Limitada"}
                      </span>
                    </div>
                    <p className="text-sm font-semibold">{divisionInfo(d.code).name}</p>
                    <Button
                      size="sm"
                      variant={equipped ? "outline" : "default"}
                      disabled={busy}
                      onClick={() =>
                        equipItem.mutate({
                          kind: "division",
                          item: equipped ? null : d.code,
                        })
                      }
                    >
                      {equipped ? "Desequipar" : "Equipar"}
                    </Button>
                  </li>
                );
              })}

              {ownedSpecialDivisions.map((d) => {
                const equipped = currentDivision === d.code;
                return (
                  <li
                    key={d.code}
                    className={cn(
                      "flex flex-col justify-between gap-2.5 rounded-xl border bg-card p-3.5",
                      equipped ? "border-primary/70" : "border-border",
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <DivisionBadge code={d.code} />
                      <span className="text-xs font-semibold text-primary">
                        {equipped ? "Equipada" : "Especial"}
                      </span>
                    </div>
                    <p className="text-sm font-semibold">{d.name}</p>
                    <Button
                      size="sm"
                      variant={equipped ? "outline" : "default"}
                      disabled={busy || !d.specialItemId}
                      onClick={() =>
                        equipItem.mutate({
                          kind: "division_special",
                          item: equipped ? null : (d.specialItemId ?? null),
                        })
                      }
                    >
                      {equipped ? "Desequipar" : "Equipar"}
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : null}
    </>
  );
}

function EmptyCategoryCard({
  message,
  to,
  actionLabel,
}: {
  message: string;
  to: "/loja";
  actionLabel: string;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-border bg-card/60 px-4 py-4 text-xs text-muted-foreground">
      <span className="flex items-center gap-2">
        <Shield className="size-4 text-primary/70" />
        {message}
      </span>
      <Button asChild size="sm" variant="secondary">
        <Link to={to} search={{ tab: "moedas" }}>
          {actionLabel}
        </Link>
      </Button>
    </div>
  );
}
