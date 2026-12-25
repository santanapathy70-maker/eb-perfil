import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Suspense, lazy, useState, type FormEvent, type ReactNode } from "react";
import {
  Award,
  CheckCircle2,
  Coins,
  ExternalLink,
  Layers,
  LogOut,
  Paintbrush,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { clearVerifiedSession } from "@/lib/auth-storage";
import {
  membersQuery,
  meQuery,
  myPromotionsQuery,
  rpcCall,
  shopQuery,
  type Me,
} from "@/lib/queries";
import { SPECIAL_SHOP_DIVISIONS, divisionInfo } from "@/lib/divisions";
import { formatCompactCoins, formatDate } from "@/lib/format";
import {
  MAX_SLOTS,
  SLOT_COIN_PRICE,
  SLOT_PIX_CENTS,
  TRAINING_STATUS_LABEL,
  isHighOrSpecialRank,
  rankInfo,
  readMedalsFromExtra,
  readSlotCosmetics,
  readSlotsFromExtra,
  syncTrainingStatusForRank,
  type RankSlot,
} from "@/lib/ranks";
import { isVipActive, parseExtraData } from "@/lib/app-types";
import {
  ALL_BANNERS_LIST,
  ALL_TAGS_LIST,
  CREATOR_PRISMATIC_NICK,
  NICK_EFFECTS,
  SECRET_BANNER_ID,
  SUPREME_CREATOR_BANNER_ID,
  actionError,
  bannerInfo,
  formatBRL,
  hasSupremeCreatorBannerAccess,
  hasZioSecretBannerAccess,
  isCreatorExclusiveCosmetic,
  nickEffectInfo,
  tagInfo,
} from "@/lib/shop";
import { ensureEventRewardsRegistered } from "@/lib/map-events";
import { getAllStudioItems } from "@/lib/studio";
import { useAction } from "@/hooks/use-action";
import { useProfileDiscordWebhook } from "@/hooks/use-profile-discord-webhook";
import { TempPassProfileBadge } from "@/components/discord-verification-gate";
import {
  CreatorVerifiedBadge,
  DiscordBadge,
  MemberAvatar,
  NickDisplay,
  TagBadge,
  isCreatorIdentity,
} from "@/components/member-avatar";
import { ProfileBanner } from "@/components/profile-banner";
import { newDiscordCode, normalizeDiscord, syncedDiscordRole } from "@/lib/discord";
import { GROUP_ID, GROUP_NAME, GROUP_URL, PageHeader } from "@/components/brand";
import { DivisionBadge, StudioRankChip } from "@/components/division-badge";
import { PromotionList } from "@/components/promotion-list";
import { EmptyState, RouteError, RouteNotFound, TabSkeleton } from "@/components/states";

const LazyNickPaletteEditor = lazy(() =>
  import("@/components/nick-palette-editor").then((m) => ({
    default: m.NickPaletteEditor,
  })),
);
const LazyAccountVerificationDialog = lazy(() =>
  import("@/components/account-verification-dialog").then((m) => ({
    default: m.AccountVerificationDialog,
  })),
);
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export const Route = createFileRoute("/_authenticated/perfil")({
  head: () => ({
    meta: [
      { title: "Perfil — EB Perfil" },
      {
        name: "description",
        content: "Sua ficha militar, slots de patente, Discord, medalhas e histórico.",
      },
      { property: "og:title", content: "Perfil — EB Perfil" },
      {
        property: "og:description",
        content: "Sua ficha militar, slots de patente, Discord, medalhas e histórico.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context }) => {
    void context.queryClient.prefetchQuery(meQuery).then(() => {
      const cachedMe = context.queryClient.getQueryData<Me>(meQuery.queryKey);
      if (cachedMe?.id) {
        void context.queryClient.prefetchQuery(myPromotionsQuery(cachedMe.id));
      }
    });
    void context.queryClient.prefetchQuery(shopQuery);
  },
  component: PerfilPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

const SELECT_CLASS =
  "h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring";

function PerfilPage() {
  const { data: me } = useSuspenseQuery(meQuery);
  const { data: promotions } = useSuspenseQuery(myPromotionsQuery(me.id));
  const { data: shop } = useSuspenseQuery(shopQuery);
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const extra = parseExtraData(me.profile.extra_data);
  const trainingStatusKey =
    extra.training_status ?? syncTrainingStatusForRank(me.profile.rank, me.profile.group_role);
  const trainingStatus = TRAINING_STATUS_LABEL[trainingStatusKey];
  const { maxSlots, activeSlot, slots } = readSlotsFromExtra(
    me.profile.extra_data,
    me.profile.rank,
    me.profile.division,
    extra.equipped_banner,
    me.profile.equipped_tag,
  );
  const activeSlotObj = slots.find((s) => s.slot === activeSlot) ?? slots[0];
  const medals = readMedalsFromExtra(me.profile.extra_data);
  const vipActive = isVipActive(me.profile.extra_data);

  const [editingSlot, setEditingSlot] = useState<RankSlot | null>(null);

  const notifyDiscordProfile = useProfileDiscordWebhook();

  const selectSlot = useAction(
    async (slotNumber: number) => {
      await rpcCall(
        "select_active_slot",
        { _slot: slotNumber },
        "Não foi possível trocar o slot ativo.",
      );
      return slotNumber;
    },
    {
      refresh: ["me", "members"],
      success: (slotNumber) => {
        const chosen = slots.find((s) => s.slot === slotNumber);
        if (chosen) {
          notifyDiscordProfile({
            discordId: me.profile.discord_username,
            rank: chosen.rank,
            division: chosen.division,
          });
        }
        return "🎖️ Slot ativado! Patente, divisão, banner e tag atualizados.";
      },
    },
  );

  const unlockSlotCoins = useAction(
    () => rpcCall("unlock_slot_coins", {}, "Não foi possível desbloquear um novo slot."),
    {
      refresh: ["me", "admin"],
      success: () =>
        "🎉 Novo slot desbloqueado! Agora você pode acumular mais uma patente/divisão.",
    },
  );

  const resetCdpVip = useAction(
    () => rpcCall("use_vip_reset_cdp", {}, "Não foi possível usar o reset de CDP."),
    {
      refresh: ["me", "admin"],
      success: () => "⚡ CDP zerado com seu benefício VIP Mensal!",
    },
  );

  const [exitVerifyOpen, setExitVerifyOpen] = useState(false);

  async function completeSignOut() {
    clearVerifiedSession();
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    setExitVerifyOpen(false);
    toast.success("Saída confirmada com sucesso.");
    await navigate({ to: "/auth", replace: true });
  }

  // IMPORTANTE: Creator (5858801016 / rip_zio850) nunca exibe tag visual "Admin".
  const roleLabel =
    [
      me.isCreator
        ? "👑 Creator"
        : me.profile.rank === "Zio Company"
          ? "🛡️ Zio Company"
          : me.isOwner
            ? "👑 Comando Supremo"
            : me.isAdmin
              ? "Admin"
              : null,
      me.isInstructor ? "Instrutor" : null,
    ]
      .filter(Boolean)
      .join(" · ") || "Militar";

  const highRank = isHighOrSpecialRank(me.profile.rank);

  const rows: [string, ReactNode][] = [
    [
      "Nick do Roblox",
      <span key="rnick" className="inline-flex items-center justify-end gap-1.5">
        <span>@{me.profile.nick}</span>
        {isCreatorIdentity(me.profile.roblox_id, me.profile.nick, me.profile.rank) ? (
          <CreatorVerifiedBadge compact />
        ) : null}
      </span>,
    ],
    [
      `Patente Ativa (Slot ${activeSlot})`,
      <span key="rank" className="inline-flex flex-wrap items-center justify-end gap-x-2 gap-y-1">
        {rankInfo(me.profile.rank).studioItem ? (
          <StudioRankChip rank={me.profile.rank} />
        ) : (
          <span className={highRank ? "font-bold text-primary" : ""}>{me.profile.rank}</span>
        )}
        <DivisionBadge code={me.profile.division} />
      </span>,
    ],
    ["Status de Treino", `${trainingStatus.emoji} ${trainingStatus.label}`],
    ["Divisão", divisionInfo(me.profile.division).name],
    ["Na patente desde", formatDate(me.profile.rank_since)],
    ["Alistado em", formatDate(me.profile.created_at)],
    ["Cargo no grupo", me.profile.group_role ?? "Fora do grupo"],
    ["Função", roleLabel],
    [
      "Emperor Coins",
      <span key="coins" title={me.profile.coins.toLocaleString("pt-BR")} className="tabular-nums">
        {formatCompactCoins(me.profile.coins)}
      </span>,
    ],
    ["Promoções recebidas", String(promotions.filter((p) => p.kind === "promotion").length)],
    ["Presenças confirmadas", String(me.attendanceCount)],
  ];

  const isCreator = hasSupremeCreatorBannerAccess(
    me.profile.roblox_id,
    me.profile.rank,
    me.profile.nick,
  );
  const canSeeZioSecret = hasZioSecretBannerAccess(
    me.profile.roblox_id,
    me.profile.rank,
    slots,
    shop.owned,
  );
  ensureEventRewardsRegistered();
  const allPerfilStudioItems = [
    ...shop.studioItems,
    ...getAllStudioItems().filter(
      (st) => st.id.startsWith("evt_") && !shop.studioItems.some((s) => s.id === st.id),
    ),
  ];

  const ownsStudio = (st: { id: string; rewardValue: string; destination: string }) =>
    (st.destination === "inventory_creator" && isCreator) ||
    shop.owned.includes(st.id) ||
    (st.rewardValue ? shop.owned.includes(st.rewardValue) : false);

  const availableBanners = [
    ...ALL_BANNERS_LIST.filter((b) => {
      if (b.id === SUPREME_CREATOR_BANNER_ID) return isCreator;
      if (b.id === SECRET_BANNER_ID) return canSeeZioSecret;
      return shop.owned.includes(b.id);
    }),
    ...allPerfilStudioItems
      .filter((s) => s.kind === "banner" && ownsStudio(s))
      .map((s) => bannerInfo(s.id))
      .filter((b): b is NonNullable<typeof b> => Boolean(b)),
  ];
  const availableTags = [
    ...ALL_TAGS_LIST.filter((t) => {
      if (isCreatorExclusiveCosmetic(t.id)) return isCreator;
      if (shop.owned.includes(t.id)) return true;
      if (t.id === "tag_creator" && isCreator) return true;
      if (
        t.id === "tag_subcreator" &&
        (me.profile.rank === "Sub-Creator" || slots.some((s) => s.rank === "Sub-Creator"))
      )
        return true;
      if (
        t.id === "tag_ziocompany" &&
        (me.profile.rank === "Zio Company" || slots.some((s) => s.rank === "Zio Company"))
      )
        return true;
      if (t.id === "tag_headadmin" && me.profile.rank === "HeadAdmin") return true;
      if (t.id === "tag_vip" && vipActive) return true;
      if (t.id === "tag_instrutor" && me.isInstructor) return true;
      return false;
    }),
    ...allPerfilStudioItems
      .filter((s) => s.kind === "tag" && ownsStudio(s))
      .map((s) => tagInfo(s.id))
      .filter((t): t is NonNullable<typeof t> => Boolean(t)),
  ];

  const availableNickEffects = [
    ...(isCreator ? [CREATOR_PRISMATIC_NICK] : []),
    ...NICK_EFFECTS.filter((n) => shop.owned.includes(n.id)),
    ...shop.studioItems
      .filter((s) => s.kind === "nick_effect" && ownsStudio(s))
      .map((s) => nickEffectInfo(s.id))
      .filter((n): n is NonNullable<typeof n> => Boolean(n)),
  ];
  const availableSpecialDivisions = [
    ...SPECIAL_SHOP_DIVISIONS.filter(
      (d) => d.specialItemId && shop.owned.includes(d.specialItemId),
    ),
    ...shop.studioItems
      .filter((s) => s.kind === "division" && ownsStudio(s))
      .map((s) => ({
        code: s.rewardValue,
        name: s.name,
        specialItemId: s.id,
      })),
  ];
  const safeBanner =
    extra.equipped_banner && isCreatorExclusiveCosmetic(extra.equipped_banner) && !isCreator
      ? null
      : (extra.equipped_banner ?? null);
  const safeFrame =
    me.profile.equipped_frame && isCreatorExclusiveCosmetic(me.profile.equipped_frame) && !isCreator
      ? null
      : me.profile.equipped_frame;
  const safeTag =
    me.profile.equipped_tag && isCreatorExclusiveCosmetic(me.profile.equipped_tag) && !isCreator
      ? null
      : me.profile.equipped_tag;
  const safeNickEffect =
    extra.equipped_nick_effect &&
    isCreatorExclusiveCosmetic(extra.equipped_nick_effect) &&
    !isCreator
      ? null
      : (extra.equipped_nick_effect ?? null);

  return (
    <>
      <PageHeader title="Perfil" />

      <section className="rounded-xl border border-border bg-card p-5">
        {safeBanner ? (
          <div className="mb-4">
            <ProfileBanner bannerId={safeBanner} slotTitle={activeSlotObj?.title ?? null} />
          </div>
        ) : (
          <div className="mb-4 flex items-center justify-between gap-2 rounded-lg border border-dashed border-border bg-background/50 px-3 py-2 text-xs text-muted-foreground">
            <span>Nenhum banner animado equipado neste slot.</span>
            <Link to="/inventario" className="font-semibold text-primary hover:underline">
              Abrir Inventário →
            </Link>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold uppercase tracking-wide">
            Ficha do militar
          </h2>
          <Link to="/inventario" className="text-xs font-semibold text-primary hover:underline">
            Gerenciar no Inventário →
          </Link>
        </div>
        <div className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4">
          <MemberAvatar robloxId={me.profile.roblox_id} frame={safeFrame} />
          <div className="min-w-0">
            <p className="truncate font-display text-2xl font-bold leading-none tracking-wide">
              <NickDisplay
                name={me.profile.war_name ?? me.profile.nick}
                effectId={safeNickEffect}
                customPalette={extra.nick_palette ?? null}
                allowCreatorPrismatic={isCreator}
              />
            </p>
            <p className="mt-1 flex items-center gap-1.5 truncate text-sm text-muted-foreground">
              <span className="truncate">@{me.profile.nick}</span>
              {isCreatorIdentity(me.profile.roblox_id, me.profile.nick, me.profile.rank) ? (
                <CreatorVerifiedBadge />
              ) : null}
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 empty:hidden">
              {me.profile.discord_username ? (
                <DiscordBadge rank={syncedDiscordRole(me.profile.rank, me.profile.group_role)} />
              ) : null}
              <TagBadge tag={safeTag} />
              {activeSlotObj?.title ? (
                <span className="rounded-md border border-primary/40 bg-primary/10 px-2 py-0.5 text-[0.7rem] font-semibold text-primary">
                  🏷️ {activeSlotObj.title}
                </span>
              ) : null}
              <TempPassProfileBadge userId={me.id} />
            </div>
          </div>
        </div>

        <WarNameForm
          current={me.profile.war_name}
          discordId={me.profile.discord_username}
          rank={me.profile.rank}
          division={me.profile.division}
        />
        <DiscordForm
          current={me.profile.discord_username}
          rank={me.profile.rank}
          division={me.profile.division}
          syncedRole={syncedDiscordRole(me.profile.rank, me.profile.group_role)}
        />

        <dl className="mt-3 divide-y divide-border">
          {rows.map(([label, value]) => (
            <div
              key={label}
              className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-4 py-2.5 text-sm"
            >
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="min-w-0 text-right font-semibold">
                {typeof value === "string" ? (
                  <span className="block truncate">{value}</span>
                ) : (
                  value
                )}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      {/* Slots Selecionáveis e Personalizáveis */}
      <section id="slots" className="mt-6 scroll-mt-16 rounded-xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-display text-lg font-bold uppercase tracking-wide">
            <Layers className="size-5 text-primary" /> Slots Selecionáveis ({slots.length}/
            {MAX_SLOTS})
          </h2>
          {vipActive && !extra.vip_cdp_reset_used ? (
            <Button
              size="sm"
              variant="secondary"
              disabled={resetCdpVip.isPending}
              onClick={() => resetCdpVip.mutate(undefined)}
            >
              <Sparkles className="size-3.5" /> Resetar CDP (VIP 1x)
            </Button>
          ) : null}
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          Clique em qualquer slot liberado para trocar imediatamente sua patente e divisão ativas, e
          personalize Banner, Tag e Título de cada slot separadamente.
        </p>

        <ul className="mt-3 space-y-2.5">
          {slots.map((s) => {
            const isActive = s.slot === activeSlot;
            const cosmetics = readSlotCosmetics(me.profile.extra_data, s.slot);
            const nickEffectMeta = nickEffectInfo(cosmetics.nickEffect);
            return (
              <li
                key={s.slot}
                className={`rounded-xl border p-3 transition-colors ${
                  isActive
                    ? "border-primary/70 bg-primary/10"
                    : "border-border bg-background/70 hover:border-primary/40"
                }`}
              >
                {s.banner && (!isCreatorExclusiveCosmetic(s.banner) || isCreator) ? (
                  <ProfileBanner
                    bannerId={s.banner}
                    slotTitle={s.title}
                    compact
                    className="mb-2.5"
                  />
                ) : null}
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                        Slot {s.slot} {s.slot === 1 ? "(Principal)" : "(Extra)"}
                      </span>
                      {isActive ? (
                        <span className="inline-flex items-center gap-1 rounded bg-primary/20 px-1.5 py-0.5 text-[0.65rem] font-bold text-primary">
                          <CheckCircle2 className="size-3" /> Ativo
                        </span>
                      ) : null}
                      {s.title ? (
                        <span className="rounded border border-primary/30 bg-background/60 px-1.5 py-0.5 text-[0.65rem] font-semibold text-primary">
                          {s.title}
                        </span>
                      ) : null}
                      {nickEffectMeta &&
                      (!isCreatorExclusiveCosmetic(nickEffectMeta.id) || isCreator) ? (
                        <span className="rounded border border-primary/30 bg-background/60 px-1.5 py-0.5 text-[0.65rem] font-semibold text-primary">
                          🎨 {nickEffectMeta.name}
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      {rankInfo(s.rank).studioItem ? (
                        <StudioRankChip rank={s.rank} />
                      ) : (
                        <p className="font-semibold text-primary">🎖️ {s.rank}</p>
                      )}
                      <DivisionBadge code={cosmetics.specialDivision ?? s.division} />
                      <TagBadge
                        tag={
                          s.tag && isCreatorExclusiveCosmetic(s.tag) && !isCreator ? null : s.tag
                        }
                      />
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {!isActive ? (
                      <Button
                        size="sm"
                        className="btn-glow"
                        disabled={selectSlot.isPending}
                        onClick={() => selectSlot.mutate(s.slot)}
                      >
                        Usar Slot
                      </Button>
                    ) : null}
                    <Button size="sm" variant="outline" onClick={() => setEditingSlot(s)}>
                      <Paintbrush className="size-3.5" /> Personalizar
                    </Button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>

        {maxSlots < MAX_SLOTS ? (
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            <Button
              className="btn-glow w-full font-semibold"
              disabled={unlockSlotCoins.isPending || me.profile.coins < SLOT_COIN_PRICE}
              onClick={() => unlockSlotCoins.mutate(undefined)}
            >
              <Coins /> Liberar Slot ({SLOT_COIN_PRICE.toLocaleString("pt-BR")} Coins)
            </Button>
            <Button asChild variant="secondary" className="w-full font-semibold">
              <Link to="/loja" search={{ tab: "vip" }}>
                Liberar via Pix ({formatBRL(SLOT_PIX_CENTS)})
              </Link>
            </Button>
          </div>
        ) : (
          <p className="mt-3 text-xs font-semibold text-primary">
            ✓ Todos os {MAX_SLOTS} slots estão desbloqueados!
          </p>
        )}
      </section>

      <CustomizeSlotDialog
        slot={editingSlot}
        discordId={me.profile.discord_username}
        extraData={me.profile.extra_data}
        previewNick={me.profile.war_name ?? me.profile.nick}
        onClose={() => setEditingSlot(null)}
        availableBanners={availableBanners}
        availableTags={availableTags}
        availableNickEffects={availableNickEffects}
        availableSpecialDivisions={availableSpecialDivisions}
      />

      {/* Paleta de Cores Individual do Nick */}
      <section className="mt-6">
        <Suspense fallback={<TabSkeleton rows={1} />}>
          <LazyNickPaletteEditor
            nick={me.profile.war_name ?? me.profile.nick}
            currentPalette={extra.nick_palette ?? null}
            isCreator={isCreator}
            hasActiveShopEffect={Boolean(safeNickEffect)}
          />
        </Suspense>
      </section>

      {/* Medalhas */}
      <section className="mt-6 rounded-xl border border-border bg-card p-5">
        <h2 className="flex items-center gap-2 font-display text-lg font-bold uppercase tracking-wide">
          <Award className="size-5 text-primary" /> Medalhas &amp; Condecorações
        </h2>
        {medals.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">
            Você ainda não recebeu medalhas do comando.
          </p>
        ) : (
          <div className="mt-3 flex flex-wrap gap-2">
            {medals.map((m) => (
              <span
                key={m}
                className="inline-flex items-center gap-1 rounded-md border border-primary/40 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary"
              >
                🏅 {m}
              </span>
            ))}
          </div>
        )}
      </section>

      <section className="mt-6">
        <h2 className="mb-3 font-display text-lg font-bold uppercase tracking-wide">
          Histórico de promoções e divisões
        </h2>
        {promotions.length === 0 ? (
          <EmptyState>Você ainda não tem promoções nem mudanças de divisão.</EmptyState>
        ) : (
          <PromotionList promotions={promotions} />
        )}
      </section>

      <section className="mt-6 rounded-xl border border-border bg-card p-5">
        <h2 className="font-display text-lg font-bold uppercase tracking-wide">Dados do usuário</h2>
        <dl className="mt-3 space-y-2 text-sm">
          <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-4">
            <dt className="text-muted-foreground">Conta Roblox</dt>
            <dd className="truncate text-right font-semibold">
              {me.profile.display_name ?? me.profile.nick} (@{me.profile.nick})
            </dd>
          </div>
          <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-4">
            <dt className="text-muted-foreground">ID no Roblox</dt>
            <dd className="truncate text-right font-semibold">{me.profile.roblox_id ?? "—"}</dd>
          </div>
          <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-4">
            <dt className="text-muted-foreground">Grupo</dt>
            <dd className="truncate text-right">
              <a
                href={GROUP_URL}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-primary"
              >
                {GROUP_NAME} · {GROUP_ID} <ExternalLink className="size-3.5" />
              </a>
            </dd>
          </div>
        </dl>
      </section>

      {me.isInstructor ? <InstructorManager me={me} /> : null}

      <Button
        variant="outline"
        size="lg"
        className="mt-6 w-full"
        onClick={() => setExitVerifyOpen(true)}
      >
        <LogOut /> Sair da conta
      </Button>

      {exitVerifyOpen ? (
        <Suspense fallback={null}>
          <LazyAccountVerificationDialog
            open={exitVerifyOpen}
            onOpenChange={setExitVerifyOpen}
            mode="exit"
            targetNick={me.profile.nick}
            targetDisplayName={me.profile.display_name}
            targetRank={me.profile.rank}
            targetRobloxId={me.profile.roblox_id}
            onVerified={completeSignOut}
          />
        </Suspense>
      ) : null}
    </>
  );
}

function CustomizeSlotDialog({
  slot,
  discordId,
  extraData,
  previewNick,
  onClose,
  availableBanners,
  availableTags,
  availableNickEffects,
  availableSpecialDivisions,
}: {
  slot: RankSlot | null;
  discordId: string | null;
  extraData: unknown;
  previewNick: string;
  onClose: () => void;
  availableBanners: readonly { id: string; name: string }[];
  availableTags: readonly { id: string; name: string }[];
  availableNickEffects: readonly { id: string; name: string }[];
  availableSpecialDivisions: readonly { code: string; name: string; specialItemId?: string }[];
}) {
  const [banner, setBanner] = useState<string>("");
  const [tag, setTag] = useState<string>("");
  const [title, setTitle] = useState<string>("");
  const [nickEffect, setNickEffect] = useState<string>("");
  const [specialDivisionItem, setSpecialDivisionItem] = useState<string>("");
  const [syncedId, setSyncedId] = useState<number | null>(null);

  if (slot && syncedId !== slot.slot) {
    const cosmetics = readSlotCosmetics(extraData, slot.slot);
    const matchingDiv = cosmetics.specialDivision
      ? availableSpecialDivisions.find((d) => d.code === cosmetics.specialDivision)?.specialItemId
      : undefined;
    setSyncedId(slot.slot);
    setBanner(slot.banner ?? "");
    setTag(slot.tag ?? "");
    setTitle(slot.title ?? "");
    setNickEffect(cosmetics.nickEffect ?? "");
    setSpecialDivisionItem(matchingDiv ?? "");
  } else if (!slot && syncedId !== null) {
    setSyncedId(null);
  }

  const notifyDiscordProfile = useProfileDiscordWebhook();

  const save = useAction(
    async () => {
      await rpcCall(
        "customize_slot",
        {
          _slot: slot?.slot ?? 1,
          _banner: banner || null,
          _tag: tag || null,
          _title: title,
          _nick_effect: nickEffect || null,
          _special_division: specialDivisionItem || null,
        },
        "Não foi possível personalizar este slot.",
      );
      return {
        rank: slot?.rank ?? "",
        division:
          availableSpecialDivisions.find((d) => d.specialItemId === specialDivisionItem)?.code ??
          slot?.division ??
          null,
      };
    },
    {
      refresh: ["me", "members"],
      success: (res) => {
        if (res.rank) {
          notifyDiscordProfile({
            discordId,
            rank: res.rank,
            division: res.division,
          });
        }
        return `✨ Personalização do Slot ${slot?.slot ?? 1} salva!`;
      },
    },
  );

  function submit(e: FormEvent) {
    e.preventDefault();
    save.mutate(undefined, { onSuccess: onClose });
  }

  return (
    <Dialog open={Boolean(slot)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] max-w-[calc(100vw-2rem)] overflow-y-auto rounded-xl sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl uppercase tracking-wide">
            🎨 Personalizar Slot {slot?.slot}
          </DialogTitle>
          <DialogDescription>
            Patente: {slot?.rank} {slot?.division ? `· ${slot.division}` : ""}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          {banner ? <ProfileBanner bannerId={banner} slotTitle={title || null} compact /> : null}
          {nickEffect ? (
            <div className="rounded-lg border border-border bg-background/70 px-3 py-2 text-center font-display text-xl font-bold">
              <NickDisplay name={previewNick} effectId={nickEffect} />
            </div>
          ) : null}

          <div className="space-y-1">
            <Label htmlFor="slot-title">Título do Slot</Label>
            <Input
              id="slot-title"
              placeholder="Ex.: Comando Operacional, Elite Tática…"
              maxLength={32}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="slot-banner">Banner Animado</Label>
            <select
              id="slot-banner"
              className={SELECT_CLASS}
              value={banner}
              onChange={(e) => setBanner(e.target.value)}
            >
              <option value="" className="bg-card">
                Sem banner neste slot
              </option>
              {availableBanners.map((b) => (
                <option key={b.id} value={b.id} className="bg-card">
                  {b.name}
                </option>
              ))}
            </select>
            {availableBanners.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Compre banners animados na aba Loja para equipar aqui.
              </p>
            ) : null}
          </div>

          <div className="space-y-1">
            <Label htmlFor="slot-tag">Tag do Slot</Label>
            <select
              id="slot-tag"
              className={SELECT_CLASS}
              value={tag}
              onChange={(e) => setTag(e.target.value)}
            >
              <option value="" className="bg-card">
                Sem tag neste slot
              </option>
              {availableTags.map((t) => (
                <option key={t.id} value={t.id} className="bg-card">
                  {t.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <Label htmlFor="slot-nick-effect">Efeito Animado do Nick</Label>
            <select
              id="slot-nick-effect"
              className={SELECT_CLASS}
              value={nickEffect}
              onChange={(e) => setNickEffect(e.target.value)}
            >
              <option value="" className="bg-card">
                Sem efeito no nick
              </option>
              {availableNickEffects.map((n) => (
                <option key={n.id} value={n.id} className="bg-card">
                  {n.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <Label htmlFor="slot-special-division">Divisão Especial Comprada</Label>
            <select
              id="slot-special-division"
              className={SELECT_CLASS}
              value={specialDivisionItem}
              onChange={(e) => setSpecialDivisionItem(e.target.value)}
            >
              <option value="" className="bg-card">
                Manter divisão padrão do slot
              </option>
              {availableSpecialDivisions.map((d) =>
                d.specialItemId ? (
                  <option key={d.specialItemId} value={d.specialItemId} className="bg-card">
                    {d.name}
                  </option>
                ) : null,
              )}
            </select>
          </div>

          <Button type="submit" className="btn-glow w-full font-semibold" disabled={save.isPending}>
            {save.isPending ? "Salvando…" : "Salvar Personalização"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function WarNameForm({
  current,
  discordId,
  rank,
  division,
}: {
  current: string | null;
  discordId: string | null;
  rank: string;
  division: string | null;
}) {
  const notifyDiscordProfile = useProfileDiscordWebhook();
  const [name, setName] = useState(current ?? "");
  const save = useAction(
    async () => {
      const { error } = await supabase.rpc("set_war_name", { _name: name });
      if (error) throw actionError(error, "Não foi possível salvar o nome de exibição.");
    },
    {
      refresh: ["me"],
      success: () => {
        notifyDiscordProfile({ discordId, rank, division });
        return "Nome de exibição salvo";
      },
    },
  );
  function submit(event: FormEvent) {
    event.preventDefault();
    save.mutate(undefined);
  }
  return (
    <form onSubmit={submit} className="mt-4">
      <label htmlFor="war-name" className="text-sm text-muted-foreground">
        Nome de Exibição (nome de guerra)
      </label>
      <div className="mt-1.5 grid grid-cols-[minmax(0,1fr)_auto] gap-2">
        <Input
          id="war-name"
          placeholder="Como você quer ser chamado"
          maxLength={24}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <Button type="submit" disabled={save.isPending || name.trim() === (current ?? "")}>
          Salvar
        </Button>
      </div>
      <p className="mt-1.5 text-xs text-muted-foreground">
        O Nick do Roblox é fixo e não pode ser alterado.
      </p>
    </form>
  );
}

function DiscordForm({
  current,
  rank,
  division,
  syncedRole,
}: {
  current: string | null;
  rank: string;
  division: string | null;
  syncedRole: string;
}) {
  const notifyDiscordProfile = useProfileDiscordWebhook();
  const [username, setUsername] = useState("");
  const [code, setCode] = useState<string | null>(null);
  const clean = normalizeDiscord(username);

  const link = useAction(
    async () => {
      const { error } = await supabase.rpc("link_discord", {
        _username: clean ?? "",
        _code: code ?? "",
      });
      if (error) throw actionError(error, "Não foi possível vincular o Discord.");
      return clean ?? "";
    },
    {
      refresh: ["me", "members"],
      success: (linkedId) => {
        if (linkedId) {
          notifyDiscordProfile({ discordId: linkedId, rank, division });
        }
        return "Discord vinculado e cargo sincronizado!";
      },
    },
  );
  const unlink = useAction(
    async () => {
      const { error } = await supabase.rpc("unlink_discord");
      if (error) throw actionError(error, "Não foi possível desvincular o Discord.");
      setUsername("");
      setCode(null);
    },
    { refresh: ["me", "members"], success: () => "Discord desvinculado" },
  );

  if (current) {
    return (
      <div className="mt-4">
        <p className="text-sm text-muted-foreground">
          Discord (cargo sincronizado com grupo 739314350)
        </p>
        <div className="mt-1.5 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-lg border border-border bg-background/60 px-3 py-2">
          <div className="min-w-0">
            <p className="truncate font-semibold">@{current}</p>
            <p className="truncate text-xs text-discord">Cargo sincronizado: {syncedRole}</p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={unlink.isPending}
            onClick={() => unlink.mutate(undefined)}
          >
            Desvincular
          </Button>
        </div>
      </div>
    );
  }

  function generate(event: FormEvent) {
    event.preventDefault();
    if (clean) setCode(newDiscordCode());
  }

  return (
    <form onSubmit={generate} className="mt-4">
      <label htmlFor="discord-username" className="text-sm text-muted-foreground">
        Vincular Discord (sincroniza cargo com patente do grupo 739314350)
      </label>
      <div className="mt-1.5 grid grid-cols-[minmax(0,1fr)_auto] gap-2">
        <Input
          id="discord-username"
          placeholder="@username"
          maxLength={33}
          autoCapitalize="none"
          autoCorrect="off"
          value={username}
          onChange={(e) => {
            setUsername(e.target.value);
            setCode(null);
          }}
        />
        <Button type="submit" variant={code ? "outline" : "default"} disabled={!clean}>
          {code ? "Novo Código" : "Gerar Código"}
        </Button>
      </div>
      {username.trim() && !clean ? (
        <p className="mt-1.5 text-xs text-muted-foreground">
          Use de 2 a 32 letras, números, ponto ou _.
        </p>
      ) : null}
      {code && clean ? (
        <div className="mt-3 rounded-lg border border-border bg-background p-3 text-center">
          <p className="text-xs text-muted-foreground">Código de vinculação de @{clean}</p>
          <p className="mt-1 font-display text-3xl font-bold tracking-widest text-primary">
            {code}
          </p>
          <Button
            type="button"
            className="mt-3 w-full"
            disabled={link.isPending}
            onClick={() => link.mutate(undefined)}
          >
            Confirmar Vinculação
          </Button>
        </div>
      ) : null}
    </form>
  );
}

function InstructorManager({ me }: { me: Me }) {
  const queryClient = useQueryClient();
  const { data: members, isPending, isError } = useQuery(membersQuery);
  const [search, setSearch] = useState("");

  const setRole = useMutation({
    mutationFn: async ({ userId, makeInstructor }: { userId: string; makeInstructor: boolean }) => {
      const { error } = makeInstructor
        ? await supabase.from("user_roles").insert({ user_id: userId, role: "instructor" })
        : await supabase.from("user_roles").delete().eq("user_id", userId).eq("role", "instructor");
      if (error) throw error;
      return makeInstructor;
    },
    onSuccess: async (made) => {
      await queryClient.invalidateQueries({ queryKey: ["members"] });
      toast.success(made ? "Agora é instrutor" : "Deixou de ser instrutor");
    },
    onError: () => toast.error("Não foi possível alterar a função."),
  });

  const term = search.trim().toLowerCase();
  const shown = (members ?? []).filter(
    (m) => m.id !== me.id && m.nick.toLowerCase().includes(term),
  );

  return (
    <section className="mt-6 rounded-xl border border-border bg-card p-5">
      <h2 className="flex items-center gap-2 font-display text-lg font-bold uppercase tracking-wide">
        <ShieldCheck className="size-5 text-primary" /> Instrutores
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Dê ou retire a função de instrutor de outros militares.
      </p>
      <Input
        className="mt-3"
        placeholder="Buscar por nick"
        aria-label="Buscar militar por nick"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      {isPending && !members ? (
        <TabSkeleton rows={2} />
      ) : isError ? (
        <p className="mt-3 text-sm text-muted-foreground">Não foi possível carregar a lista.</p>
      ) : shown.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">Nenhum outro militar encontrado.</p>
      ) : (
        <ul className="mt-3 divide-y divide-border">
          {shown.map((m) => (
            <li
              key={m.id}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-2.5"
            >
              <div className="min-w-0">
                <p className="truncate font-semibold">{m.nick}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {m.rank}
                  {m.isInstructor ? " · Instrutor" : ""}
                </p>
              </div>
              <Button
                size="sm"
                variant={m.isInstructor ? "outline" : "default"}
                disabled={setRole.isPending}
                onClick={() => setRole.mutate({ userId: m.id, makeInstructor: !m.isInstructor })}
              >
                {m.isInstructor ? "Remover" : "Tornar instrutor"}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
