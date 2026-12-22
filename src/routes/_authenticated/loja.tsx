import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Suspense, lazy, useEffect, useState, type FormEvent } from "react";
import {
  Coins,
  Copy,
  Crown,
  ExternalLink,
  Flame,
  Layers,
  ShieldAlert,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { meQuery, rpcCall, shopQuery, type Me, type Shop, type VipProduct } from "@/lib/queries";
import { parseExtraData } from "@/lib/app-types";
import {
  DIVISION_GROUPS,
  divisionInfo,
  divisionLabel,
  specialDivisionByItemId,
} from "@/lib/divisions";
import { MAX_SLOTS, SLOT_COIN_PRICE, readSlotsFromExtra } from "@/lib/ranks";
import {
  formatCompactCoins,
  formatDate,
  formatStockDisplay,
  subtractStockBigInt,
} from "@/lib/format";
import { uploadReceipt } from "@/lib/proof-upload";
import {
  LIMITED_SHOP_ITEMS,
  PIX_KEY,
  ROBLOX_GAME_PASSES,
  SECRET_BANNER_ID,
  SUPREME_CREATOR_BANNER_ID,
  actionError,
  dedupeShopEntries,
  discounted,
  formatBRL,
  hasSupremeCreatorBannerAccess,
  hasZioSecretBannerAccess,
  isCreatorExclusiveCosmetic,
  nickEffectInfo,
} from "@/lib/shop";
import { getStudioItem, type StudioItem } from "@/lib/studio";
import {
  readStoreDeliveries,
  triggerInstantStoreDelivery,
  useAutonomousSnapshot,
} from "@/lib/eb-autonomous-engine";
import { pushLiveNotification } from "@/lib/notifications";
import { useAction } from "@/hooks/use-action";
import { useProfileDiscordWebhook } from "@/hooks/use-profile-discord-webhook";
import { PageHeader } from "@/components/brand";
import { ErrorBoundary } from "@/components/error-boundary";
import { DivisionBadge, StudioRankChip } from "@/components/division-badge";
import { MemberAvatar, NickDisplay, TagBadge } from "@/components/member-avatar";
import { ProfileBanner } from "@/components/profile-banner";
import { EmptyState, RouteError, RouteNotFound, TabSkeleton } from "@/components/states";

const LazyAnimatedRoulette = lazy(() =>
  import("@/components/roulette-wheel").then((m) => ({ default: m.AnimatedRoulette })),
);
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

type LojaTab = "moedas" | "limitada" | "eventos" | "tematicas" | "vip" | "roleta";
type CoinFilter = "all" | "banner" | "frame" | "tag" | "division_special" | "nick_effect" | "rank";

function isLojaTab(v: unknown): v is LojaTab {
  return (
    v === "moedas" ||
    v === "limitada" ||
    v === "eventos" ||
    v === "tematicas" ||
    v === "vip" ||
    v === "roleta"
  );
}

export const Route = createFileRoute("/_authenticated/loja")({
  validateSearch: (search: Record<string, unknown>): { tab?: LojaTab } =>
    isLojaTab(search["tab"]) ? { tab: search["tab"] } : {},
  head: () => ({
    meta: [
      { title: "Loja — EB Perfil" },
      {
        name: "description",
        content:
          "Loja de Moedas, Loja Limitada, Loja de Eventos, VIP Mensal, Game Passes e Roleta Militar.",
      },
      { property: "og:title", content: "Loja — EB Perfil" },
      {
        property: "og:description",
        content:
          "Loja de Moedas, Loja Limitada, Loja de Eventos, VIP Mensal, Game Passes e Roleta Militar.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context }) => {
    void context.queryClient.prefetchQuery(meQuery);
    void context.queryClient.prefetchQuery(shopQuery);
  },
  component: LojaRouteShell,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function LojaRouteShell() {
  return (
    <ErrorBoundary moduleName="Loja">
      <LojaPage />
    </ErrorBoundary>
  );
}

const SECTION_TITLE = "font-display text-lg font-bold uppercase tracking-wide";
const SELECT_CLASS =
  "h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring";

function LojaPage() {
  const { data: me } = useSuspenseQuery(meQuery);
  const { data: shop } = useSuspenseQuery(shopQuery);
  const { tab = "moedas" } = Route.useSearch();
  const [activeTab, setActiveTab] = useState<LojaTab>(tab);
  const navigate = Route.useNavigate();
  const autoSnap = useAutonomousSnapshot();
  const recentDeliveries = readStoreDeliveries().slice(0, 2);

  useEffect(() => {
    setActiveTab(tab);
  }, [tab]);

  return (
    <>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <PageHeader title="Loja" />
        <p
          aria-label={`${me.profile.coins.toLocaleString("pt-BR")} Emperor Coins`}
          title={`${me.profile.coins.toLocaleString("pt-BR")} Emperor Coins`}
          className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 px-3 py-1.5 text-sm font-bold tabular-nums text-primary"
        >
          <Coins className="size-4" /> {formatCompactCoins(me.profile.coins)}
        </p>
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2 text-xs">
        <span className="font-semibold text-amber-200">
          ⚡ Setor B · {autoSnap.onlineStoreStaff} Especialistas Suporte Loja Online · Entrega
          Instantânea (0s)
        </span>
        {recentDeliveries[0] ? (
          <span className="text-[0.7rem] text-muted-foreground">
            Última entrega:{" "}
            <strong className="text-foreground">{recentDeliveries[0].itemName}</strong> por{" "}
            {recentDeliveries[0].attendantNick}
          </span>
        ) : null}
      </div>

      <Tabs
        value={activeTab}
        onValueChange={(next) => {
          if (isLojaTab(next)) {
            setActiveTab(next);
            void navigate({ to: ".", search: { tab: next }, replace: true });
          }
        }}
      >
        <TabsList className="flex h-auto w-full items-center justify-start gap-1 overflow-x-auto p-1 [scrollbar-width:none]">
          <TabsTrigger value="moedas" className="shrink-0 px-2.5 py-2 text-[0.72rem]">
            🪙 Moedas
          </TabsTrigger>
          <TabsTrigger value="limitada" className="shrink-0 px-2.5 py-2 text-[0.72rem]">
            🔥 Limitada
          </TabsTrigger>
          <TabsTrigger value="eventos" className="shrink-0 px-2.5 py-2 text-[0.72rem]">
            🎪 Eventos
          </TabsTrigger>
          <TabsTrigger value="tematicas" className="shrink-0 px-2.5 py-2 text-[0.72rem]">
            🎨 Temáticas
          </TabsTrigger>
          <TabsTrigger value="vip" className="shrink-0 px-2.5 py-2 text-[0.72rem]">
            👑 VIP
          </TabsTrigger>
          <TabsTrigger value="roleta" className="shrink-0 px-2.5 py-2 text-[0.72rem]">
            🎰 Roleta
          </TabsTrigger>
        </TabsList>

        <TabsContent value="moedas" className="mt-4">
          {activeTab === "moedas" ? <CoinShop me={me} shop={shop} /> : null}
        </TabsContent>

        <TabsContent value="limitada" className="mt-4">
          {activeTab === "limitada" ? <LimitedShop me={me} shop={shop} /> : null}
        </TabsContent>

        <TabsContent value="eventos" className="mt-4">
          {activeTab === "eventos" ? <EventShop me={me} shop={shop} /> : null}
        </TabsContent>

        <TabsContent value="tematicas" className="mt-4">
          {activeTab === "tematicas" ? <ThemedStoresShop me={me} shop={shop} /> : null}
        </TabsContent>

        <TabsContent value="vip" className="mt-4">
          {activeTab === "vip" ? <VipShop me={me} shop={shop} /> : null}
        </TabsContent>

        <TabsContent value="roleta" className="mt-4">
          {activeTab === "roleta" ? (
            <Suspense fallback={<TabSkeleton />}>
              <LazyAnimatedRoulette me={me} shop={shop} />
            </Suspense>
          ) : null}
        </TabsContent>
      </Tabs>
    </>
  );
}

function Price({
  full,
  final,
  format,
}: {
  full: number;
  final: number;
  format: (n: number) => string;
}) {
  return (
    <span className="inline-flex items-baseline gap-1.5 tabular-nums">
      <span className="font-bold text-primary">{format(final)}</span>
      {final !== full ? (
        <span className="text-xs text-muted-foreground line-through">{format(full)}</span>
      ) : null}
    </span>
  );
}

function DiscountBanner({ pct }: { pct: number }) {
  if (pct <= 0) return null;
  return (
    <p className="mb-4 rounded-lg border border-primary/40 bg-primary/10 px-3 py-2 text-sm font-semibold text-primary">
      Promoção ativa: {pct}% de desconto aplicado nesta loja!
    </p>
  );
}

const COIN_FILTERS: ReadonlyArray<{ id: CoinFilter; label: string }> = [
  { id: "all", label: "Todos" },
  { id: "banner", label: "🖼️ Banners" },
  { id: "frame", label: "✨ Molduras" },
  { id: "tag", label: "🏷️ Tags" },
  { id: "division_special", label: "🛡️ Divisões" },
  { id: "nick_effect", label: "🎨 Nicks" },
  { id: "rank", label: "🎖️ Patentes" },
];

function CoinShop({ me, shop }: { me: Me; shop: Shop }) {
  const [filter, setFilter] = useState<CoinFilter>("all");
  const pct = shop.settings.coin_discount;
  const extra = parseExtraData(me.profile.extra_data);
  const equippedBanner = extra.equipped_banner ?? null;
  const equippedNickEffect = extra.equipped_nick_effect ?? null;
  const equippedSpecialDivision = extra.equipped_special_division ?? null;
  const { maxSlots, slots } = readSlotsFromExtra(
    me.profile.extra_data,
    me.profile.rank,
    me.profile.division,
  );
  const canSeeSecretBanner = hasZioSecretBannerAccess(
    me.profile.roblox_id,
    me.profile.rank,
    slots,
    shop.owned,
  );
  const canUseSupremeCreatorBanner = hasSupremeCreatorBannerAccess(
    me.profile.roblox_id,
    me.profile.rank,
    me.profile.nick,
  );

  const buy = useAction(
    async (item: string) => {
      const { error } = await supabase.rpc("buy_item", { _item: item });
      if (error) throw actionError(error, "Não foi possível comprar o item.");
      return item;
    },
    {
      refresh: ["me", "shop"],
      success: (itemId) => {
        try {
          triggerInstantStoreDelivery({
            buyerNick: me.profile.nick,
            itemName: itemId,
            category: "coins",
          });
        } catch {
          // Silencioso
        }
        return "Item comprado e entregue instantaneamente no perfil!";
      },
    },
  );
  const equip = useAction(
    async ({ kind, item }: { kind: string; item: string | null }) => {
      const { error } = await supabase.rpc(
        "equip_item",
        item ? { _kind: kind, _item: item } : { _kind: kind },
      );
      if (error) throw actionError(error, "Não foi possível equipar o item.");
      return item !== null;
    },
    {
      refresh: ["me", "members"],
      success: (on) => (on ? "Item equipado no perfil!" : "Item desequipado"),
    },
  );
  const unlockSlot = useAction(
    () => rpcCall("unlock_slot_coins", {}, "Não foi possível desbloquear o slot."),
    {
      refresh: ["me", "admin"],
      success: () => {
        pushLiveNotification({
          kind: "promotion",
          title: "🎖️ Novo Slot Desbloqueado!",
          message: "Você desbloqueou um slot extra de patente na Loja.",
        });
        return "🎉 Novo slot desbloqueado com sucesso!";
      },
    },
  );
  const deleteShopItem = useAction(
    (id: string) =>
      rpcCall("creator_delete_shop_item", { _id: id }, "Não foi possível excluir o item."),
    {
      refresh: ["shop", "studio", "creator-command", "me"],
      success: () => "🗑️ Item excluído da loja!",
    },
  );

  const busy = buy.isPending || equip.isPending || unlockSlot.isPending || deleteShopItem.isPending;

  const deletedSet = new Set(shop.deletedShopIds ?? []);
  const visibleItems = dedupeShopEntries(shop.items.filter((item) => !deletedSet.has(item.id)));

  const bannerItems = visibleItems.filter((item) => {
    if (item.kind !== "banner") return false;
    if (item.id === SECRET_BANNER_ID) return canSeeSecretBanner;
    if (item.id === SUPREME_CREATOR_BANNER_ID) return canUseSupremeCreatorBanner;
    return true;
  });
  const frameItems = visibleItems.filter(
    (item) => item.kind === "frame" && !isCreatorExclusiveCosmetic(item.id),
  );
  const tagItems = visibleItems.filter(
    (item) => item.kind === "tag" && !isCreatorExclusiveCosmetic(item.id),
  );
  const specialDivItems = visibleItems.filter(
    (item) => item.kind === "division_special" || item.kind === "division",
  );
  const nickEffectItems = visibleItems.filter(
    (item) => item.kind === "nick_effect" && !isCreatorExclusiveCosmetic(item.id),
  );
  const studioRankItems = visibleItems.filter(
    (item) => item.kind === "rank" && !isCreatorExclusiveCosmetic(item.id),
  );

  const showSection = (k: Exclude<CoinFilter, "all">) => filter === "all" || filter === k;

  return (
    <>
      <DiscountBanner pct={pct} />
      <p className="mb-4 text-sm text-muted-foreground">
        Super Coleção ilimitada com <strong>Emperor Coins</strong>: 20 Banners animados, 16+
        Molduras brilhantes, 22+ Tags coloridas, 10 Divisões especiais e 5 Efeitos de Nick.
      </p>

      {/* Filtro rápido de categorias */}
      <div className="mb-4 flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none]">
        {COIN_FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id)}
            className={cn(
              "shrink-0 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors",
              filter === f.id
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-muted-foreground hover:text-foreground",
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Desbloqueio de Slot Extra por Coins */}
      {filter === "all" ? (
        <section className="mb-6 rounded-xl border border-primary/40 bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="flex items-center gap-1.5 font-display text-lg font-bold uppercase tracking-wide">
                <Layers className="size-4 text-primary" /> Slot Extra de Patente ({maxSlots}/
                {MAX_SLOTS})
              </p>
              <p className="text-xs text-muted-foreground">
                Acumule outra patente e divisão simultânea por{" "}
                <strong className="text-primary">
                  {SLOT_COIN_PRICE.toLocaleString("pt-BR")} coins
                </strong>
                .
              </p>
            </div>
            {maxSlots < MAX_SLOTS ? (
              <Button
                size="sm"
                className="btn-glow font-semibold"
                disabled={busy || me.profile.coins < SLOT_COIN_PRICE}
                onClick={() => unlockSlot.mutate(undefined)}
              >
                Desbloquear Slot
              </Button>
            ) : (
              <span className="text-xs font-semibold text-primary">Máximo atingido</span>
            )}
          </div>
        </section>
      ) : null}

      {/* Banners Animados */}
      {showSection("banner") ? (
        <section className="mb-6">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className={SECTION_TITLE}>🖼️ Banners Animados ({bannerItems.length})</h2>
            <span className="text-xs text-muted-foreground">Pré-visualização ao vivo</span>
          </div>
          <ul className="grid gap-3 md:grid-cols-2">
            {bannerItems.map((item) => {
              const isSecret = item.id === SECRET_BANNER_ID;
              const isSupreme = item.id === SUPREME_CREATOR_BANNER_ID;
              const owned =
                shop.owned.includes(item.id) ||
                (isSecret && canSeeSecretBanner) ||
                (isSupreme && canUseSupremeCreatorBanner);
              const equipped = equippedBanner === item.id;
              const cost = discounted(item.price, pct);
              return (
                <li
                  key={item.id}
                  className="flex flex-col gap-3 rounded-xl border border-border bg-card p-3"
                >
                  <ProfileBanner
                    bannerId={item.id}
                    previewLabel={equipped ? "Equipado" : "Prévia ao vivo"}
                  />
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{item.name}</p>
                      <p className="text-sm">
                        {owned ? (
                          <span className="text-muted-foreground">
                            {isSupreme
                              ? equipped
                                ? "Equipado · Exclusivo Creator"
                                : "Exclusivo Creator Desbloqueado"
                              : equipped
                                ? "Equipado no perfil"
                                : "Desbloqueado"}
                          </span>
                        ) : (
                          <Price
                            full={item.price}
                            final={cost}
                            format={(n) => `${formatCompactCoins(n)} coins`}
                          />
                        )}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {owned ? (
                        <Button
                          size="sm"
                          variant={equipped ? "outline" : "secondary"}
                          className="btn-glow shrink-0"
                          disabled={busy}
                          onClick={() =>
                            equip.mutate({ kind: "banner", item: equipped ? null : item.id })
                          }
                        >
                          {equipped ? "Desequipar" : "Equipar"}
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          className="btn-glow shrink-0"
                          disabled={busy || me.profile.coins < cost}
                          onClick={() => buy.mutate(item.id)}
                        >
                          Comprar
                        </Button>
                      )}
                      {me.isCreator ? (
                        <Button
                          size="sm"
                          variant="destructive"
                          aria-label={`Excluir ${item.name}`}
                          disabled={busy}
                          onClick={() => deleteShopItem.mutate(item.id)}
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      ) : null}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {/* Molduras Animadas */}
      {showSection("frame") ? (
        <section className="mb-6">
          <h2 className={`${SECTION_TITLE} mb-3`}>✨ Molduras Animadas ({frameItems.length})</h2>
          <ul className="grid gap-3 md:grid-cols-2">
            {frameItems.map((item) => {
              const owned = shop.owned.includes(item.id);
              const equipped = me.profile.equipped_frame === item.id;
              const cost = discounted(item.price, pct);
              return (
                <li
                  key={item.id}
                  className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-border bg-card p-3"
                >
                  <MemberAvatar
                    robloxId={me.profile.roblox_id}
                    frame={item.id}
                    className="size-14"
                  />
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{item.name}</p>
                    <p className="text-sm">
                      {owned ? (
                        <span className="text-muted-foreground">
                          {equipped ? "Equipado" : "Comprado"}
                        </span>
                      ) : (
                        <Price
                          full={item.price}
                          final={cost}
                          format={(n) => `${formatCompactCoins(n)} coins`}
                        />
                      )}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {owned ? (
                      <Button
                        size="sm"
                        variant={equipped ? "outline" : "secondary"}
                        disabled={busy}
                        onClick={() =>
                          equip.mutate({ kind: "frame", item: equipped ? null : item.id })
                        }
                      >
                        {equipped ? "Desequipar" : "Equipar"}
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        disabled={busy || me.profile.coins < cost}
                        onClick={() => buy.mutate(item.id)}
                      >
                        Comprar
                      </Button>
                    )}
                    {me.isCreator ? (
                      <Button
                        size="sm"
                        variant="destructive"
                        aria-label={`Excluir ${item.name}`}
                        disabled={busy}
                        onClick={() => deleteShopItem.mutate(item.id)}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {/* Tags Coloridas */}
      {showSection("tag") ? (
        <section className="mb-6">
          <h2 className={`${SECTION_TITLE} mb-3`}>
            🏷️ Tags Coloridas &amp; Brilhantes ({tagItems.length})
          </h2>
          <ul className="grid gap-3 md:grid-cols-2">
            {tagItems.map((item) => {
              const owned = shop.owned.includes(item.id);
              const equipped = me.profile.equipped_tag === item.id;
              const cost = discounted(item.price, pct);
              return (
                <li
                  key={item.id}
                  className="flex flex-col justify-between gap-2.5 rounded-xl border border-border bg-card p-3"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <TagBadge
                      tag={item.id}
                      className="max-w-full whitespace-normal text-left leading-tight"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-sm font-semibold leading-snug">{item.name}</p>
                      <p className="text-xs sm:text-sm">
                        {owned ? (
                          <span className="text-muted-foreground">
                            {equipped ? "Equipado" : "Comprado"}
                          </span>
                        ) : (
                          <Price
                            full={item.price}
                            final={cost}
                            format={(n) => `${formatCompactCoins(n)} coins`}
                          />
                        )}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {owned ? (
                        <Button
                          size="sm"
                          variant={equipped ? "outline" : "secondary"}
                          disabled={busy}
                          onClick={() =>
                            equip.mutate({ kind: "tag", item: equipped ? null : item.id })
                          }
                        >
                          {equipped ? "Desequipar" : "Equipar"}
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          disabled={busy || me.profile.coins < cost}
                          onClick={() => buy.mutate(item.id)}
                        >
                          Comprar
                        </Button>
                      )}
                      {me.isCreator ? (
                        <Button
                          size="sm"
                          variant="destructive"
                          aria-label={`Excluir ${item.name}`}
                          disabled={busy}
                          onClick={() => deleteShopItem.mutate(item.id)}
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      ) : null}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {/* Divisões Especiais e do Estúdio */}
      {showSection("division_special") ? (
        <section className="mb-6">
          <h2 className={`${SECTION_TITLE} mb-3`}>
            🛡️ Divisões &amp; Insígnias Especiais ({specialDivItems.length})
          </h2>
          <ul className="grid gap-3 md:grid-cols-2">
            {specialDivItems.map((item) => {
              const divDef = specialDivisionByItemId(item.id);
              const studioDiv = !divDef ? getStudioItem(item.id) : null;
              const divCode = divDef?.code ?? studioDiv?.rewardValue ?? item.id;
              const owned = shop.owned.includes(item.id) || shop.owned.includes(divCode);
              const equipped =
                equippedSpecialDivision === divCode || me.profile.division === divCode;
              const cost = discounted(item.price, pct);
              return (
                <li
                  key={item.id}
                  className="flex flex-col justify-between gap-2.5 rounded-xl border border-border bg-card p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <DivisionBadge code={divCode} studioOverride={studioDiv} />
                    {owned ? (
                      <span className="text-xs font-semibold text-primary">
                        {equipped ? "Equipada no Slot" : "Desbloqueada"}
                      </span>
                    ) : (
                      <Price
                        full={item.price}
                        final={cost}
                        format={(n) => `${formatCompactCoins(n)} coins`}
                      />
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate font-semibold text-sm">
                      {divDef?.name ?? studioDiv?.name ?? item.name}
                    </p>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {owned ? (
                        <Button
                          size="sm"
                          variant={equipped ? "outline" : "secondary"}
                          disabled={busy}
                          onClick={() =>
                            equip.mutate({
                              kind: studioDiv ? "division" : "division_special",
                              item: equipped ? null : item.id,
                            })
                          }
                        >
                          {equipped ? "Desequipar" : "Equipar"}
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          disabled={busy || me.profile.coins < cost}
                          onClick={() => buy.mutate(item.id)}
                        >
                          Comprar
                        </Button>
                      )}
                      {me.isCreator ? (
                        <Button
                          size="sm"
                          variant="destructive"
                          aria-label={`Excluir ${item.name}`}
                          disabled={busy}
                          onClick={() => deleteShopItem.mutate(item.id)}
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      ) : null}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {/* Efeitos Animados de Nick */}
      {showSection("nick_effect") ? (
        <section className="mb-6">
          <h2 className={`${SECTION_TITLE} mb-3`}>
            🎨 Efeitos Animados de Nick ({nickEffectItems.length})
          </h2>
          <ul className="grid gap-3 md:grid-cols-2">
            {nickEffectItems.map((item) => {
              const meta = nickEffectInfo(item.id);
              const owned = shop.owned.includes(item.id);
              const equipped = equippedNickEffect === item.id;
              const cost = discounted(item.price, pct);
              return (
                <li
                  key={item.id}
                  className="flex flex-col justify-between gap-2.5 rounded-xl border border-border bg-card p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-display text-2xl font-bold tracking-wide">
                      <NickDisplay
                        name={me.profile.war_name ?? me.profile.nick}
                        effectId={item.id}
                      />
                    </p>
                    {owned ? (
                      <span className="text-xs font-semibold text-primary">
                        {equipped ? "Equipado" : "Comprado"}
                      </span>
                    ) : (
                      <Price
                        full={item.price}
                        final={cost}
                        format={(n) => `${formatCompactCoins(n)} coins`}
                      />
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">{meta?.description ?? item.name}</p>
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-semibold">{item.name}</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {owned ? (
                        <Button
                          size="sm"
                          variant={equipped ? "outline" : "secondary"}
                          disabled={busy}
                          onClick={() =>
                            equip.mutate({
                              kind: "nick_effect",
                              item: equipped ? null : item.id,
                            })
                          }
                        >
                          {equipped ? "Desequipar" : "Equipar"}
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          disabled={busy || me.profile.coins < cost}
                          onClick={() => buy.mutate(item.id)}
                        >
                          Comprar
                        </Button>
                      )}
                      {me.isCreator ? (
                        <Button
                          size="sm"
                          variant="destructive"
                          aria-label={`Excluir ${item.name}`}
                          disabled={busy}
                          onClick={() => deleteShopItem.mutate(item.id)}
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      ) : null}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {/* Patentes Personalizadas do Estúdio */}
      {showSection("rank") && studioRankItems.length > 0 ? (
        <section className="mb-6">
          <h2 className={`${SECTION_TITLE} mb-3`}>
            🎖️ Patentes do Estúdio ({studioRankItems.length})
          </h2>
          <ul className="grid gap-3 md:grid-cols-2">
            {studioRankItems.map((item) => {
              const st = getStudioItem(item.id);
              const rankName = st?.rewardValue || item.name;
              const owned = shop.owned.includes(item.id) || shop.owned.includes(rankName);
              const equipped = me.profile.rank === rankName;
              const cost = discounted(item.price, pct);
              return (
                <li
                  key={item.id}
                  className="flex flex-col justify-between gap-2.5 rounded-xl border border-border bg-card p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <StudioRankChip rank={rankName} studioOverride={st} />
                    {owned ? (
                      <span className="text-xs font-semibold text-primary">
                        {equipped ? "Equipada no Slot" : "Desbloqueada"}
                      </span>
                    ) : (
                      <Price
                        full={item.price}
                        final={cost}
                        format={(n) => `${formatCompactCoins(n)} coins`}
                      />
                    )}
                  </div>
                  {st?.subtitle ? (
                    <p className="text-xs text-muted-foreground">{st.subtitle}</p>
                  ) : null}
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-semibold">{item.name}</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {owned ? (
                        <Button
                          size="sm"
                          variant={equipped ? "outline" : "secondary"}
                          disabled={busy}
                          onClick={() =>
                            equip.mutate({
                              kind: "rank",
                              item: equipped ? null : rankName,
                            })
                          }
                        >
                          {equipped ? "Desequipar" : "Equipar"}
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          disabled={busy || me.profile.coins < cost}
                          onClick={() => buy.mutate(item.id)}
                        >
                          Comprar
                        </Button>
                      )}
                      {me.isCreator ? (
                        <Button
                          size="sm"
                          variant="destructive"
                          aria-label={`Excluir ${item.name}`}
                          disabled={busy}
                          onClick={() => deleteShopItem.mutate(item.id)}
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      ) : null}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </>
  );
}

function LimitedShop({ me, shop }: { me: Me; shop: Shop }) {
  const buyLimited = useAction(
    async (id: string) => {
      await rpcCall("buy_limited_item", { _id: id }, "Não foi possível adquirir o item limitado.");
      return id;
    },
    {
      refresh: ["me", "shop", "promotions", "members", "admin"],
      success: (id) => {
        try {
          triggerInstantStoreDelivery({
            buyerNick: me.profile.nick,
            itemName: id,
            category: "limited",
          });
        } catch {
          // Silencioso
        }
        return "🔥 Item Limitado adquirido e entregue instantaneamente!";
      },
    },
  );
  const deleteLimited = useAction(
    (id: string) =>
      rpcCall("creator_delete_shop_item", { _id: id }, "Não foi possível excluir o item limitado."),
    {
      refresh: ["shop", "studio", "creator-command", "me"],
      success: () => "🗑️ Item limitado excluído da loja!",
    },
  );

  type LimitedDisplayItem = {
    id: string;
    kind: "banner" | "frame" | "tag" | "nick_effect" | "rank" | "division";
    name: string;
    description: string;
    priceCoins: number;
    maxStock: number;
    maxStockExact?: string | null;
    rewardValue: string;
    tierLabel: string;
    studioItem?: StudioItem;
  };

  const deletedSet = new Set(shop.deletedShopIds ?? []);
  const studioLimited: LimitedDisplayItem[] = shop.studioItems
    .filter(
      (st) =>
        !deletedSet.has(st.id) &&
        (st.destination === "limited_shop" || st.destination === "all_shops"),
    )
    .map((st) => ({
      id: st.id,
      kind: st.kind,
      name: st.name,
      description: st.subtitle || `Criação Exclusiva por @${st.createdByNick}`,
      priceCoins: st.priceCoins,
      maxStock: st.maxStock,
      maxStockExact: st.maxStockExact ?? String(st.maxStock),
      rewardValue: st.rewardValue || st.id,
      tierLabel: "Estúdio Limitado",
      studioItem: st,
    }));

  const combinedLimited: LimitedDisplayItem[] = dedupeShopEntries([
    ...LIMITED_SHOP_ITEMS.filter((it) => !deletedSet.has(it.id)),
    ...studioLimited,
  ]);

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-amber-500/45 bg-amber-500/10 p-4">
        <p className="flex items-center gap-2 font-display text-lg font-bold uppercase tracking-wide text-amber-300">
          <Flame className="size-5 text-amber-400" /> Loja de Itens Limitados (Coins Only)
        </p>
        <p className="mt-1 text-xs text-foreground/90">
          Edições limitadas com estoque global contado (suporta de 1 até 100000000000000000+ un.).
          Quando o estoque acabar, o item fecha para novos compradores!
        </p>
      </div>

      <ul className="grid gap-3 md:grid-cols-2">
        {combinedLimited.map((item) => {
          const claimedCount = shop.limitedClaims[item.id] ?? 0;
          const totalStockSource = item.maxStockExact ?? item.maxStock;
          const remainingExact = subtractStockBigInt(totalStockSource, claimedCount);
          const alreadyOwned = shop.owned.includes(item.id);
          const soldOut = remainingExact <= 0n;
          const canAfford = me.profile.coins >= item.priceCoins;

          return (
            <li
              key={item.id}
              className="flex flex-col justify-between gap-3 rounded-xl border border-amber-500/45 bg-card p-4"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/50 bg-amber-500/15 px-2 py-0.5 text-[0.68rem] font-bold uppercase tracking-wider text-amber-300">
                    {item.tierLabel}
                  </span>
                  <span
                    className={cn(
                      "rounded-md px-2 py-0.5 text-[0.7rem] font-bold tabular-nums",
                      soldOut ? "bg-destructive/20 text-destructive" : "bg-primary/15 text-primary",
                    )}
                  >
                    {soldOut
                      ? "ESGOTADO"
                      : `Restam ${formatStockDisplay(remainingExact)}/${formatStockDisplay(totalStockSource)}`}
                  </span>
                </div>

                {item.kind === "banner" ? (
                  <ProfileBanner
                    bannerId={item.rewardValue}
                    studioOverride={item.studioItem ?? null}
                    previewLabel="Edição Limitada"
                  />
                ) : item.kind === "frame" ? (
                  <div className="flex items-center gap-3 rounded-lg border border-border/80 bg-background/60 p-2.5">
                    <MemberAvatar
                      robloxId={me.profile.roblox_id}
                      frame={item.rewardValue}
                      studioFrameOverride={item.studioItem ?? null}
                      className="size-14"
                    />
                    <span className="text-xs text-muted-foreground">
                      Prévia da moldura no seu avatar
                    </span>
                  </div>
                ) : item.kind === "tag" ? (
                  <div className="flex items-center gap-2 rounded-lg border border-border/80 bg-background/60 p-2.5">
                    <TagBadge tag={item.rewardValue} studioTagOverride={item.studioItem ?? null} />
                  </div>
                ) : item.kind === "nick_effect" ? (
                  <div className="rounded-lg border border-border/80 bg-background/60 p-2.5 font-display text-xl font-bold">
                    <NickDisplay
                      name={me.profile.war_name ?? me.profile.nick}
                      effectId={item.rewardValue}
                      studioEffectOverride={item.studioItem ?? null}
                    />
                  </div>
                ) : item.kind === "division" ? (
                  <div className="flex items-center gap-2 rounded-lg border border-border/80 bg-background/60 p-2.5">
                    <DivisionBadge
                      code={item.rewardValue}
                      studioOverride={item.studioItem ?? null}
                      showFullName
                    />
                  </div>
                ) : item.studioItem ? (
                  <div className="flex items-center gap-2 rounded-lg border border-amber-500/40 bg-background/70 p-3">
                    <StudioRankChip rank={item.rewardValue} studioOverride={item.studioItem} />
                  </div>
                ) : (
                  <div className="flex items-center gap-2 rounded-lg border border-amber-500/40 bg-background/70 p-3">
                    <ShieldAlert className="size-5 text-amber-400" />
                    <span className="font-display text-xl font-bold uppercase tracking-wider text-primary">
                      👑 {item.rewardValue}
                    </span>
                  </div>
                )}

                <div>
                  <h3 className="font-display text-xl font-bold uppercase tracking-wide">
                    {item.name}
                  </h3>
                  <p className="mt-0.5 text-xs text-muted-foreground">{item.description}</p>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-border/70 pt-3">
                <p
                  title={`${item.priceCoins.toLocaleString("pt-BR")} coins`}
                  className="font-display text-xl font-bold text-primary tabular-nums"
                >
                  🪙 {formatCompactCoins(item.priceCoins)}
                </p>
                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    size="sm"
                    variant={alreadyOwned ? "outline" : "default"}
                    className="btn-glow shrink-0 font-semibold"
                    disabled={buyLimited.isPending || alreadyOwned || soldOut || !canAfford}
                    onClick={() => buyLimited.mutate(item.id)}
                  >
                    {alreadyOwned
                      ? "Já Adquirido"
                      : soldOut
                        ? "Esgotado"
                        : !canAfford
                          ? "Coins insuficientes"
                          : "Comprar Limitado"}
                  </Button>
                  {me.isCreator ? (
                    <Button
                      size="sm"
                      variant="destructive"
                      disabled={deleteLimited.isPending}
                      onClick={() => deleteLimited.mutate(item.id)}
                    >
                      <Trash2 className="size-3.5 mr-1" /> Excluir
                    </Button>
                  ) : null}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const REWARD_TYPE_LABEL: Record<string, string> = {
  rank: "Patente Especial",
  division: "Divisão",
  frame: "Moldura Exclusiva",
  tag: "Tag Exclusiva",
  banner: "Banner Animado",
  skip_cdp: "Pular CDP",
  extra_slot: "Slot Extra",
  spins: "Giros na Roleta",
};

function EventShop({ me, shop }: { me: Me; shop: Shop }) {
  const queryClient = useQueryClient();
  const notifyDiscordProfile = useProfileDiscordWebhook();
  const buyEvent = useAction(
    async (id: string) => {
      const purchasedItem = shop.eventItems.find((it) => it.id === id);
      await rpcCall("buy_event_item", { _id: id }, "Não foi possível comprar este item.");
      return { id, item: purchasedItem };
    },
    {
      refresh: ["me", "shop", "promotions", "admin"],
      success: ({ id, item }) => {
        try {
          triggerInstantStoreDelivery({
            buyerNick: me.profile.nick,
            itemName: id,
            category: "event",
          });
        } catch {
          // Silencioso
        }
        if (item && (item.rewardType === "division" || item.rewardType === "rank")) {
          void queryClient
            .fetchQuery(meQuery)
            .then((freshMe) => {
              notifyDiscordProfile({
                discordId: freshMe.profile.discord_username,
                rank: item.rewardType === "rank" ? item.rewardValue : freshMe.profile.rank,
                division:
                  item.rewardType === "division" ? item.rewardValue : freshMe.profile.division,
              });
            })
            .catch(() => {});
        }
        return "🎪 Item de Evento adquirido e entregue instantaneamente!";
      },
    },
  );
  const deleteEventItem = useAction(
    (id: string) =>
      rpcCall(
        "creator_delete_shop_item",
        { _id: id },
        "Não foi possível excluir o item de evento.",
      ),
    {
      refresh: ["shop", "admin", "creator-command"],
      success: () => "🗑️ Item de evento excluído!",
    },
  );

  const deletedSet = new Set(shop.deletedShopIds ?? []);
  const visibleEventItems = shop.eventItems.filter((it) => !deletedSet.has(it.id));

  if (visibleEventItems.length === 0) {
    return (
      <section className="rounded-xl border border-border bg-card p-6 text-center">
        <Sparkles className="mx-auto size-10 text-muted-foreground" />
        <h2 className="mt-3 font-display text-2xl font-bold uppercase tracking-wide">
          Nenhum evento ativo no momento
        </h2>
        <p className="mt-1.5 text-sm text-muted-foreground">
          A Loja de Eventos abre apenas quando o Creator ou um Admin libera itens comemorativos por
          Emperor Coins.
        </p>
      </section>
    );
  }

  return (
    <div className="space-y-4">
      <p className="rounded-lg border border-primary/40 bg-primary/10 px-3 py-2 text-sm text-primary">
        🎪 Evento ativo! Todos os itens desta seção são comprados exclusivamente com{" "}
        <strong>Emperor Coins</strong>.
      </p>
      <ul className="grid gap-3 md:grid-cols-2">
        {visibleEventItems.map((item) => (
          <li
            key={item.id}
            className="flex flex-col justify-between gap-3 rounded-xl border border-primary/40 bg-card p-4"
          >
            <div>
              <span className="inline-block rounded-md border border-primary/40 bg-primary/10 px-2 py-0.5 text-[0.7rem] font-semibold uppercase tracking-wider text-primary">
                {REWARD_TYPE_LABEL[item.rewardType] ?? item.rewardType}
              </span>
              <h3 className="mt-2 font-display text-xl font-bold uppercase tracking-wide">
                {item.title}
              </h3>
              <p className="mt-1 text-sm text-muted-foreground">{item.description}</p>
              <p
                title={`${item.priceCoins.toLocaleString("pt-BR")} coins`}
                className="mt-2 text-sm font-bold tabular-nums text-primary"
              >
                🪙 {formatCompactCoins(item.priceCoins)} coins
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                className="btn-glow flex-1 font-semibold"
                disabled={buyEvent.isPending || me.profile.coins < item.priceCoins}
                onClick={() => buyEvent.mutate(item.id)}
              >
                Comprar com Coins
              </Button>
              {me.isCreator ? (
                <Button
                  size="sm"
                  variant="destructive"
                  disabled={deleteEventItem.isPending}
                  onClick={() => deleteEventItem.mutate(item.id)}
                >
                  <Trash2 className="size-3.5 mr-1" /> Excluir
                </Button>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ThemedStoresShop({ me, shop }: { me: Me; shop: Shop }) {
  const [buyingPix, setBuyingPix] = useState<VipProduct | null>(null);
  const pct = shop.settings.coin_discount;
  const vipPct = shop.settings.vip_discount;

  const buyCoin = useAction(
    async (id: string) => {
      await rpcCall("buy_item", { _item: id }, "Não foi possível comprar este item.");
      return id;
    },
    {
      refresh: ["me", "shop"],
      success: (id) => {
        try {
          triggerInstantStoreDelivery({
            buyerNick: me.profile.nick,
            itemName: id,
            category: "coins",
          });
        } catch {
          // Silencioso
        }
        return "Item temático adquirido e entregue instantaneamente!";
      },
    },
  );
  const buyLimited = useAction(
    async (id: string) => {
      await rpcCall("buy_limited_item", { _id: id }, "Não foi possível adquirir o item limitado.");
      return id;
    },
    {
      refresh: ["me", "shop", "promotions", "members", "admin"],
      success: (id) => {
        try {
          triggerInstantStoreDelivery({
            buyerNick: me.profile.nick,
            itemName: id,
            category: "limited",
          });
        } catch {
          // Silencioso
        }
        return "🔥 Item limitado entregue instantaneamente!";
      },
    },
  );
  const equip = useAction(
    async ({ kind, item }: { kind: string; item: string | null }) => {
      await rpcCall(
        "equip_item",
        { _kind: kind, _item: item },
        "Não foi possível atualizar o visual.",
      );
      return Boolean(item);
    },
    {
      refresh: ["me", "shop", "directory", "promotions"],
      success: (equipped) => (equipped ? "Item equipado!" : "Item desequipado."),
    },
  );
  const deleteThemePackage = useAction(
    (themeTitle: string) =>
      rpcCall(
        "studio_delete_batch",
        { _theme_name: themeTitle },
        "Não foi possível excluir o pacote inteiro.",
      ),
    {
      refresh: ["shop", "studio", "creator-command", "me"],
      success: () => "🗑️ Pacote inteiro excluído das lojas!",
    },
  );
  const deleteStudioShopItem = useAction(
    (id: string) =>
      rpcCall("creator_delete_shop_item", { _id: id }, "Não foi possível excluir o item."),
    {
      refresh: ["shop", "studio", "creator-command", "me"],
      success: () => "🗑️ Item excluído da loja temática!",
    },
  );

  const deletedSet = new Set(shop.deletedShopIds ?? []);
  const themedGroups = Array.from(
    shop.studioItems
      .filter(
        (st) =>
          !deletedSet.has(st.id) && Boolean(st.themeName) && st.destination !== "inventory_creator",
      )
      .reduce((acc, st) => {
        const key = st.themeName!;
        const list = acc.get(key) ?? [];
        list.push(st);
        acc.set(key, list);
        return acc;
      }, new Map<string, StudioItem[]>()),
  );

  if (themedGroups.length === 0) {
    return (
      <section className="rounded-xl border border-border bg-card p-6 text-center">
        <Sparkles className="mx-auto size-10 text-muted-foreground" />
        <h2 className="mt-3 font-display text-2xl font-bold uppercase tracking-wide">
          Nenhuma Loja Temática ativa no momento
        </h2>
        <p className="mt-1.5 text-sm text-muted-foreground">
          O Creator ou administradores autorizados podem gerar Lojas Temáticas instantâneas no{" "}
          <strong>Estúdio Gerador</strong> (ex.: &quot;criar loja temática Galáxia&quot;).
        </p>
      </section>
    );
  }

  const busy =
    buyCoin.isPending ||
    buyLimited.isPending ||
    equip.isPending ||
    deleteThemePackage.isPending ||
    deleteStudioShopItem.isPending;

  return (
    <div className="space-y-6">
      {themedGroups.map(([themeTitle, items]) => (
        <section
          key={themeTitle}
          className="space-y-3 rounded-xl border border-primary/40 bg-card/85 p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-xl font-bold uppercase tracking-wide text-primary">
                🎨 Loja Temática · {themeTitle}
              </h2>
              <p className="text-xs text-muted-foreground">
                Coleção coordenada com {items.length} item(ns) exclusivos
              </p>
            </div>
            {me.isCreator ? (
              <Button
                size="sm"
                variant="destructive"
                disabled={busy}
                onClick={() => deleteThemePackage.mutate(themeTitle)}
              >
                <Trash2 className="size-3.5 mr-1" /> Excluir Pacote Inteiro
              </Button>
            ) : null}
          </div>

          <ul className="grid gap-3 md:grid-cols-2">
            {items.map((st) => {
              const owned =
                shop.owned.includes(st.id) ||
                (st.rewardValue ? shop.owned.includes(st.rewardValue) : false);
              const cost = discounted(st.priceCoins, pct);
              const stockUsed = shop.limitedClaims[st.id] ?? 0;
              const stockTotal = st.maxStockExact ?? st.maxStock;
              const stockRemainingExact = subtractStockBigInt(stockTotal, stockUsed);
              const soldOut =
                (st.destination === "limited_shop" || st.destination === "all_shops") &&
                stockRemainingExact <= 0n;
              const vipProd =
                (st.destination === "real_money" || st.destination === "all_shops") &&
                st.vipProductId
                  ? (shop.products.find((p) => p.id === st.vipProductId) ?? null)
                  : null;

              return (
                <li
                  key={st.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-border/80 bg-background/60 p-3.5"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate font-semibold text-foreground">{st.name}</p>
                      <span className="shrink-0 rounded border border-primary/40 bg-primary/10 px-2 py-0.5 text-[0.65rem] font-bold uppercase text-primary">
                        {st.destination === "limited_shop"
                          ? `🔥 ${formatStockDisplay(stockRemainingExact)}/${formatStockDisplay(stockTotal)} un.`
                          : st.destination === "real_money"
                            ? formatBRL(discounted(st.priceCents, vipPct))
                            : st.destination === "all_shops"
                              ? `${formatCompactCoins(cost)} coins · ${formatBRL(discounted(st.priceCents, vipPct))}`
                              : `${formatCompactCoins(cost)} coins`}
                      </span>
                    </div>

                    <div className="rounded-lg border border-border/70 bg-card/60 p-2.5">
                      {st.kind === "banner" ? (
                        <ProfileBanner bannerId={st.id} studioOverride={st} compact />
                      ) : st.kind === "frame" ? (
                        <MemberAvatar
                          robloxId={me.profile.roblox_id}
                          frame={st.id}
                          studioFrameOverride={st}
                          className="size-14"
                        />
                      ) : st.kind === "tag" ? (
                        <TagBadge tag={st.id} studioTagOverride={st} />
                      ) : st.kind === "nick_effect" ? (
                        <NickDisplay
                          name={me.profile.war_name ?? me.profile.nick}
                          effectId={st.id}
                          studioEffectOverride={st}
                          className="font-display text-xl font-bold"
                        />
                      ) : st.kind === "division" ? (
                        <DivisionBadge code={st.rewardValue} studioOverride={st} showFullName />
                      ) : (
                        <StudioRankChip rank={st.rewardValue} studioOverride={st} />
                      )}
                    </div>

                    {st.subtitle ? (
                      <p className="text-xs text-muted-foreground">{st.subtitle}</p>
                    ) : null}
                  </div>

                  <div className="flex items-center gap-2">
                    {owned ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        className="flex-1"
                        disabled={busy}
                        onClick={() =>
                          equip.mutate({
                            kind: st.kind,
                            item: st.kind === "rank" ? st.rewardValue : st.id,
                          })
                        }
                      >
                        Equipar no Perfil
                      </Button>
                    ) : st.destination === "limited_shop" ? (
                      <Button
                        size="sm"
                        className="flex-1"
                        disabled={busy || soldOut || me.profile.coins < st.priceCoins}
                        onClick={() => buyLimited.mutate(st.id)}
                      >
                        {soldOut ? "Esgotado" : "Comprar Limitado"}
                      </Button>
                    ) : st.destination === "real_money" && vipProd ? (
                      <Button size="sm" className="flex-1" onClick={() => setBuyingPix(vipProd)}>
                        Comprar via Pix ({formatBRL(discounted(st.priceCents, vipPct))})
                      </Button>
                    ) : st.destination === "all_shops" ? (
                      <div className="flex flex-1 flex-wrap gap-2">
                        <Button
                          size="sm"
                          className="flex-1"
                          disabled={busy || me.profile.coins < cost}
                          onClick={() => buyCoin.mutate(st.id)}
                        >
                          Comprar ({formatCompactCoins(cost)} coins)
                        </Button>
                        {vipProd ? (
                          <Button size="sm" variant="outline" onClick={() => setBuyingPix(vipProd)}>
                            Pix ({formatBRL(discounted(st.priceCents, vipPct))})
                          </Button>
                        ) : null}
                      </div>
                    ) : (
                      <Button
                        size="sm"
                        className="flex-1"
                        disabled={busy || me.profile.coins < cost}
                        onClick={() => buyCoin.mutate(st.id)}
                      >
                        Comprar ({formatCompactCoins(cost)} coins)
                      </Button>
                    )}

                    {me.isCreator ? (
                      <Button
                        size="sm"
                        variant="destructive"
                        disabled={busy}
                        onClick={() => deleteStudioShopItem.mutate(st.id)}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      <PixDialog me={me} product={buyingPix} pct={vipPct} onClose={() => setBuyingPix(null)} />
    </div>
  );
}

const ORDER_STATUS: Record<string, string> = {
  pending: "Aguardando aprovação",
  approved: "Aprovado",
  rejected: "Recusado",
};

function VipShop({ me, shop }: { me: Me; shop: Shop }) {
  const pct = shop.settings.vip_discount;
  const [buying, setBuying] = useState<VipProduct | null>(null);
  const deleteVipStudioItem = useAction(
    (id: string) =>
      rpcCall("creator_delete_shop_item", { _id: id }, "Não foi possível excluir o item VIP."),
    {
      refresh: ["shop", "studio", "creator-command", "me"],
      success: () => "🗑️ Item excluído da Loja VIP!",
    },
  );
  const deletedSet = new Set(shop.deletedShopIds ?? []);
  const visibleProducts = shop.products.filter((product) => {
    if (deletedSet.has(product.id)) return false;
    if (product.kind === "studio_real_money") {
      const studioMatch = shop.studioItems.find(
        (st) => st.vipProductId === product.id || `vip_${st.id}` === product.id,
      );
      if (studioMatch && deletedSet.has(studioMatch.id)) return false;
    }
    return true;
  });

  return (
    <>
      <DiscountBanner pct={pct} />
      <p className="mb-4 text-sm text-muted-foreground">
        Pagamentos em Reais via Pix (Chave: <strong>{PIX_KEY}</strong>). Envie o comprovante para
        liberação imediata pelo comando.
      </p>

      {/* VIP Mensal em Destaque */}
      <section className="mb-6 rounded-xl border border-primary/50 bg-card p-4">
        <div className="flex items-center gap-2">
          <Crown className="size-5 text-primary" />
          <h2 className={SECTION_TITLE}>Benefícios do VIP Mensal (R$ 14,00 ou R$ 19,90)</h2>
        </div>
        <ul className="mt-2 grid gap-1.5 text-xs text-muted-foreground sm:grid-cols-2">
          <li>• ⚡ 1x Reset de CDP gratuito por assinatura</li>
          <li>• 🛡️ Chance de ganhar divisão rara na aprovação</li>
          <li>• ✨ Moldura Dourada VIP exclusiva no perfil</li>
          <li>• 🪙 +100 Emperor Coins extras a cada 16h</li>
        </ul>
      </section>

      <ul className="grid gap-3 md:grid-cols-2">
        {visibleProducts.map((product) => {
          const studioMatch =
            product.kind === "studio_real_money"
              ? shop.studioItems.find(
                  (st) => st.vipProductId === product.id || `vip_${st.id}` === product.id,
                )
              : undefined;
          const alreadyOwned = studioMatch ? shop.owned.includes(studioMatch.id) : false;

          return (
            <li
              key={product.id}
              className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-card p-4"
            >
              <div className="min-w-0 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate font-display text-xl font-bold uppercase tracking-wide">
                    {product.name}
                  </p>
                  {studioMatch ? (
                    <span className="shrink-0 rounded bg-amber-500/15 px-2 py-0.5 text-[0.65rem] font-bold uppercase text-amber-300">
                      Estúdio
                    </span>
                  ) : null}
                </div>

                {studioMatch ? (
                  <div className="rounded-lg border border-border/70 bg-background/60 p-2.5">
                    {studioMatch.kind === "banner" ? (
                      <ProfileBanner
                        bannerId={studioMatch.id}
                        studioOverride={studioMatch}
                        compact
                      />
                    ) : studioMatch.kind === "frame" ? (
                      <MemberAvatar
                        robloxId={me.profile.roblox_id}
                        frame={studioMatch.id}
                        studioFrameOverride={studioMatch}
                        className="size-14"
                      />
                    ) : studioMatch.kind === "tag" ? (
                      <TagBadge tag={studioMatch.id} studioTagOverride={studioMatch} />
                    ) : studioMatch.kind === "nick_effect" ? (
                      <NickDisplay
                        name={me.profile.war_name ?? me.profile.nick}
                        effectId={studioMatch.id}
                        studioEffectOverride={studioMatch}
                        className="font-display text-xl font-bold"
                      />
                    ) : studioMatch.kind === "division" ? (
                      <DivisionBadge
                        code={studioMatch.rewardValue}
                        studioOverride={studioMatch}
                        showFullName
                      />
                    ) : (
                      <StudioRankChip rank={studioMatch.rewardValue} studioOverride={studioMatch} />
                    )}
                  </div>
                ) : null}

                <p className="text-sm text-muted-foreground">{product.description}</p>
                <p className="text-base">
                  <Price
                    full={product.price_cents}
                    final={discounted(product.price_cents, pct)}
                    format={formatBRL}
                  />
                </p>
              </div>
              <div className="flex flex-col gap-2">
                {studioMatch?.paymentUrl ? (
                  <Button asChild variant="secondary" className="w-full font-semibold">
                    <a href={studioMatch.paymentUrl} target="_blank" rel="noopener noreferrer">
                      Pagar via Link Externo <ExternalLink className="size-3.5" />
                    </a>
                  </Button>
                ) : null}
                <div className="flex items-center gap-2">
                  <Button
                    className="btn-glow flex-1 font-semibold"
                    variant={alreadyOwned ? "outline" : "default"}
                    disabled={alreadyOwned}
                    onClick={() => setBuying(product)}
                  >
                    {alreadyOwned
                      ? "Já Adquirido no Inventário"
                      : studioMatch?.paymentUrl
                        ? "Enviar Comprovante (Pix/Link)"
                        : "Comprar via Pix"}
                  </Button>
                  {me.isCreator && studioMatch ? (
                    <Button
                      size="sm"
                      variant="destructive"
                      disabled={deleteVipStudioItem.isPending}
                      onClick={() => deleteVipStudioItem.mutate(studioMatch.id)}
                    >
                      <Trash2 className="size-3.5 mr-1" /> Excluir
                    </Button>
                  ) : null}
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      {/* Game Passes Oficiais do Roblox */}
      <section className="mt-6">
        <h2 className={`${SECTION_TITLE} mb-3`}>🎮 Game Passes Oficiais no Roblox</h2>
        <ul className="grid gap-3 sm:grid-cols-3">
          {ROBLOX_GAME_PASSES.map((gp) => (
            <li
              key={gp.id}
              className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-card p-4"
            >
              <div>
                <p className="font-display text-xl font-bold uppercase tracking-wide text-primary">
                  {gp.name}
                </p>
                <p className="mt-0.5 text-sm font-bold">{gp.robux} Robux</p>
                <p className="mt-1 text-xs text-muted-foreground">{gp.description}</p>
              </div>
              <Button asChild variant="secondary" size="sm" className="w-full font-semibold">
                <a href={gp.url} target="_blank" rel="noreferrer">
                  Abrir Game Pass <ExternalLink className="size-3.5" />
                </a>
              </Button>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-6">
        <h2 className={`${SECTION_TITLE} mb-3`}>Meus pedidos Pix</h2>
        {shop.orders.length === 0 ? (
          <EmptyState>Você ainda não fez nenhum pedido na Loja VIP.</EmptyState>
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border bg-card px-4">
            {shop.orders.map((order) => (
              <li
                key={order.id}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-3 text-sm"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold">
                    {order.product_name}
                    {order.division ? ` · ${divisionInfo(order.division).short}` : ""}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {formatDate(order.created_at)} · {formatBRL(order.amount_cents)}
                  </p>
                </div>
                <span
                  className={
                    order.status === "approved"
                      ? "font-semibold text-primary"
                      : order.status === "rejected"
                        ? "font-semibold text-destructive"
                        : "text-muted-foreground"
                  }
                >
                  {ORDER_STATUS[order.status] ?? order.status}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <PixDialog me={me} product={buying} pct={pct} onClose={() => setBuying(null)} />
    </>
  );
}

function PixDialog({
  me,
  product,
  pct,
  onClose,
}: {
  me: Me;
  product: VipProduct | null;
  pct: number;
  onClose: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [division, setDivision] = useState("");
  const send = useAction(
    async (item: VipProduct) => {
      if (item.kind === "division" && !division) throw new Error("Escolha a divisão.");
      const path = await uploadReceipt(me.id, file);
      const { error } = await supabase.rpc(
        "create_pix_order",
        item.kind === "division"
          ? { _product: item.id, _proof_path: path, _division: division }
          : { _product: item.id, _proof_path: path },
      );
      if (error) throw actionError(error, "Não foi possível enviar o pedido.");
      return item.name;
    },
    {
      refresh: ["shop"],
      success: (itemName) => {
        try {
          triggerInstantStoreDelivery({
            buyerNick: me.profile.nick,
            itemName,
            category: "vip",
          });
        } catch {
          // Silencioso
        }
        return "Comprovante registrado e protocolo VIP encaminhado pelo Suporte Loja!";
      },
    },
  );

  function close() {
    setFile(null);
    setDivision("");
    onClose();
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    if (product) send.mutate(product, { onSuccess: close });
  }
  async function copyPix() {
    try {
      await navigator.clipboard.writeText(PIX_KEY);
      toast.success("Chave Pix copiada");
    } catch {
      toast.error("Não foi possível copiar. Copie a chave manualmente.");
    }
  }

  return (
    <Dialog open={product !== null} onOpenChange={(open) => !open && close()}>
      <DialogContent className="max-h-[90dvh] max-w-[calc(100vw-2rem)] overflow-y-auto rounded-xl sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl uppercase tracking-wide">
            {product?.name}
          </DialogTitle>
          <DialogDescription>
            Faça o Pix para a chave abaixo e anexe o print do comprovante.
          </DialogDescription>
        </DialogHeader>
        {product ? (
          <form onSubmit={submit} className="space-y-4">
            <div className="rounded-lg border border-border bg-background p-3">
              <p className="text-xs uppercase tracking-wider text-muted-foreground">Valor</p>
              <p className="text-2xl">
                <Price
                  full={product.price_cents}
                  final={discounted(product.price_cents, pct)}
                  format={formatBRL}
                />
              </p>
              <p className="mt-3 text-xs uppercase tracking-wider text-muted-foreground">
                Chave Pix (e-mail)
              </p>
              <div className="mt-1 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                <p className="truncate font-semibold">{PIX_KEY}</p>
                <Button type="button" size="sm" variant="secondary" onClick={() => void copyPix()}>
                  <Copy /> Copiar Pix
                </Button>
              </div>
            </div>

            {product.kind === "division" ? (
              <div className="space-y-1.5">
                <Label htmlFor="pix-division">Divisão desejada</Label>
                <select
                  id="pix-division"
                  className={SELECT_CLASS}
                  value={division}
                  onChange={(e) => setDivision(e.target.value)}
                >
                  <option value="">Escolha a divisão</option>
                  {DIVISION_GROUPS.map((g) => (
                    <optgroup key={g.group} label={g.group} className="bg-card">
                      {g.divisions
                        .filter((d) => d.code !== me.profile.division)
                        .map((d) => (
                          <option key={d.code} value={d.code} className="bg-card">
                            {divisionLabel(d.code)}
                          </option>
                        ))}
                    </optgroup>
                  ))}
                </select>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="pix-proof">Comprovante (print)</Label>
              <Input
                id="pix-proof"
                type="file"
                accept="image/*"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
            </div>

            <Button type="submit" className="w-full font-semibold" disabled={send.isPending}>
              {send.isPending ? "Enviando…" : "Enviar comprovante"}
            </Button>
          </form>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
