import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Coins, Copy, Crown, ExternalLink, Layers, Sparkles } from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { meQuery, rpcCall, shopQuery, type Me, type Shop, type VipProduct } from "@/lib/queries";
import { parseExtraData } from "@/lib/app-types";
import { DIVISION_GROUPS, divisionInfo, divisionLabel } from "@/lib/divisions";
import { MAX_SLOTS, SLOT_COIN_PRICE, readSlotsFromExtra } from "@/lib/ranks";
import { formatCompactCoins, formatDate } from "@/lib/format";
import { uploadReceipt } from "@/lib/proof-upload";
import {
  PIX_KEY,
  ROBLOX_GAME_PASSES,
  SECRET_BANNER_ID,
  SUPREME_CREATOR_BANNER_ID,
  actionError,
  discounted,
  formatBRL,
  hasSupremeCreatorBannerAccess,
  hasZioSecretBannerAccess,
} from "@/lib/shop";
import { useAction } from "@/hooks/use-action";
import { PageHeader } from "@/components/brand";
import { MemberAvatar, TagBadge } from "@/components/member-avatar";
import { ProfileBanner } from "@/components/profile-banner";
import { AnimatedRoulette } from "@/components/roulette-wheel";
import { EmptyState, RouteError, RouteNotFound } from "@/components/states";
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

export const Route = createFileRoute("/_authenticated/loja")({
  head: () => ({
    meta: [
      { title: "Loja — EB Perfil" },
      {
        name: "description",
        content: "Molduras, tags, Loja de Eventos, VIP Mensal, Game Passes e Roleta Militar.",
      },
      { property: "og:title", content: "Loja — EB Perfil" },
      {
        property: "og:description",
        content: "Molduras, tags, Loja de Eventos, VIP Mensal, Game Passes e Roleta Militar.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(meQuery),
      context.queryClient.ensureQueryData(shopQuery),
    ]),
  component: LojaPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

const SECTION_TITLE = "font-display text-lg font-bold uppercase tracking-wide";
const SELECT_CLASS =
  "h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring";

function LojaPage() {
  const { data: me } = useSuspenseQuery(meQuery);
  const { data: shop } = useSuspenseQuery(shopQuery);

  return (
    <>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <PageHeader title="Loja" />
        <p
          aria-label={`${me.profile.coins.toLocaleString("pt-BR")} Emperor Coins`}
          title={`${me.profile.coins.toLocaleString("pt-BR")} Emperor Coins`}
          className="badge-shimmer inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 px-3 py-1.5 text-sm font-bold tabular-nums text-primary"
        >
          <Coins className="size-4" /> {formatCompactCoins(me.profile.coins)}
        </p>
      </div>

      <Tabs defaultValue="moedas">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="moedas">🪙 Moedas</TabsTrigger>
          <TabsTrigger value="eventos">🎪 Eventos</TabsTrigger>
          <TabsTrigger value="vip">👑 VIP &amp; Pix</TabsTrigger>
          <TabsTrigger value="roleta">🎰 Roleta</TabsTrigger>
        </TabsList>

        <TabsContent value="moedas" className="mt-4">
          <CoinShop me={me} shop={shop} />
        </TabsContent>

        <TabsContent value="eventos" className="mt-4">
          <EventShop me={me} shop={shop} />
        </TabsContent>

        <TabsContent value="vip" className="mt-4">
          <VipShop me={me} shop={shop} />
        </TabsContent>

        <TabsContent value="roleta" className="mt-4">
          <AnimatedRoulette me={me} shop={shop} />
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

function CoinShop({ me, shop }: { me: Me; shop: Shop }) {
  const pct = shop.settings.coin_discount;
  const extra = parseExtraData(me.profile.extra_data);
  const equippedBanner = extra.equipped_banner ?? null;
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
    },
    { refresh: ["me", "shop"], success: () => "Item comprado!" },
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
    { refresh: ["me", "admin"], success: () => "🎉 Novo slot desbloqueado com sucesso!" },
  );

  const busy = buy.isPending || equip.isPending || unlockSlot.isPending;

  const bannerItems = shop.items.filter((item) => {
    if (item.kind !== "banner") return false;
    if (item.id === SECRET_BANNER_ID) return canSeeSecretBanner;
    if (item.id === SUPREME_CREATOR_BANNER_ID) return canUseSupremeCreatorBanner;
    return true;
  });

  const groups = [
    { kind: "frame", title: "Molduras Animadas de Avatar", equipped: me.profile.equipped_frame },
    { kind: "tag", title: "Tags Coloridas e Brilhantes", equipped: me.profile.equipped_tag },
  ];

  return (
    <>
      <DiscountBanner pct={pct} />
      <p className="mb-4 text-sm text-muted-foreground">
        Resgate <strong>500 coins a cada 16h</strong> no Painel e desbloqueie banners animados,
        molduras, tags brilhantes ou novos slots de patente.
      </p>

      {/* Desbloqueio de Slot Extra por Coins */}
      <section className="animate-cascade mb-6 rounded-xl border border-primary/40 bg-card p-4">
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

      {/* Seção de Banners Animados com Pré-visualização ao Vivo */}
      <section
        className="animate-cascade mb-6"
        style={{ "--stagger": 1 } as Record<string, number>}
      >
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className={SECTION_TITLE}>🖼️ Coleção de Banners Animados</h2>
          <span className="text-xs text-muted-foreground">Pré-visualização ao vivo</span>
        </div>
        <ul className="grid gap-3 md:grid-cols-2">
          {bannerItems.map((item, idx) => {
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
                style={{ "--stagger": idx } as Record<string, number>}
                className="animate-cascade flex flex-col gap-3 rounded-xl border border-border bg-card p-3"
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
                          format={(n) => `${n.toLocaleString("pt-BR")} coins`}
                        />
                      )}
                    </p>
                  </div>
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
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {groups.map((group, groupIdx) => (
        <section
          key={group.kind}
          style={{ "--stagger": groupIdx + 2 } as Record<string, number>}
          className="animate-cascade mb-6"
        >
          <h2 className={`${SECTION_TITLE} mb-3`}>{group.title}</h2>
          <ul className="grid gap-3 md:grid-cols-2">
            {shop.items
              .filter((item) => item.kind === group.kind)
              .map((item) => {
                const owned = shop.owned.includes(item.id);
                const equipped = group.equipped === item.id;
                const cost = discounted(item.price, pct);
                return (
                  <li
                    key={item.id}
                    className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-border bg-card p-3"
                  >
                    {group.kind === "frame" ? (
                      <MemberAvatar
                        robloxId={me.profile.roblox_id}
                        frame={item.id}
                        className="size-14"
                      />
                    ) : (
                      <TagBadge tag={item.id} />
                    )}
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
                            format={(n) => `${n.toLocaleString("pt-BR")} coins`}
                          />
                        )}
                      </p>
                    </div>
                    {owned ? (
                      <Button
                        size="sm"
                        variant={equipped ? "outline" : "secondary"}
                        disabled={busy}
                        onClick={() =>
                          equip.mutate({ kind: group.kind, item: equipped ? null : item.id })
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
                  </li>
                );
              })}
          </ul>
        </section>
      ))}
    </>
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
  const buyEvent = useAction(
    (id: string) => rpcCall("buy_event_item", { _id: id }, "Não foi possível comprar este item."),
    {
      refresh: ["me", "shop", "promotions", "admin"],
      success: () => "🎪 Item de Evento adquirido com sucesso!",
    },
  );

  if (shop.eventItems.length === 0) {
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
        {shop.eventItems.map((item) => (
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
            <Button
              className="btn-glow w-full font-semibold"
              disabled={buyEvent.isPending || me.profile.coins < item.priceCoins}
              onClick={() => buyEvent.mutate(item.id)}
            >
              Comprar com Coins
            </Button>
          </li>
        ))}
      </ul>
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
        {shop.products.map((product) => (
          <li
            key={product.id}
            className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-card p-4"
          >
            <div className="min-w-0">
              <p className="truncate font-display text-xl font-bold uppercase tracking-wide">
                {product.name}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">{product.description}</p>
              <p className="mt-2 text-base">
                <Price
                  full={product.price_cents}
                  final={discounted(product.price_cents, pct)}
                  format={formatBRL}
                />
              </p>
            </div>
            <Button className="btn-glow w-full font-semibold" onClick={() => setBuying(product)}>
              Comprar via Pix
            </Button>
          </li>
        ))}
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
    },
    { refresh: ["shop"], success: () => "Comprovante enviado! Aguarde a aprovação de um admin." },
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
