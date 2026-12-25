import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState, type FormEvent } from "react";
import {
  ArrowLeftRight,
  Bot,
  CalendarClock,
  Check,
  Coins,
  Crown,
  ExternalLink,
  Gamepad2,
  Gift,
  KeyRound,
  Layers,
  LogOut,
  MapPin,
  Settings,
  Shield,
  ShieldCheck,
  Sparkles,
  Store,
  Ticket,
  User,
} from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";

import { supabase } from "@/integrations/supabase/client";
import {
  clearVerifiedSession,
  readSavedAccounts,
  subscribeSavedAccounts,
  upsertSavedAccount,
  type SavedAccount,
} from "@/lib/auth-storage";
import { meQuery, rpcCall, trainingsQuery } from "@/lib/queries";
import {
  TRAINING_STATUS_LABEL,
  cdpProgress,
  isHighOrSpecialRank,
  rankInfo,
  readMedalsFromExtra,
  readSlotsFromExtra,
  syncTrainingStatusForRank,
  visibleRankLabel,
} from "@/lib/ranks";
import { isVipActive, parseExtraData } from "@/lib/app-types";
import { formatCompactCoins, formatDateTime } from "@/lib/format";
import {
  CREATOR_PRISMATIC_FRAME_ID,
  CREATOR_PRISMATIC_NICK_ID,
  CREATOR_PRISMATIC_TAG_ID,
  DAILY_COINS,
  VIP_DAILY_BONUS,
  actionError,
  dailyClaim,
  hasCreatorPrismaticAccess,
  isCreatorExclusiveCosmetic,
} from "@/lib/shop";
import {
  configureAdminShortcut,
  getAdminShortcutStatus,
  verifyAdminShortcut,
} from "@/lib/roblox.functions";
import { tryRedeemLiveGiftCode } from "@/lib/live-hub";
import { useAction } from "@/hooks/use-action";
import { useToggleAttendance } from "@/hooks/use-attendance";
import { useCdpDiscordWebhook } from "@/hooks/use-cdp-discord-webhook";
import { LiveNowBadge } from "@/components/live-gift-banner";
import {
  BrandMark,
  DISCORD_INVITE_URL,
  GAME_MAP_URL,
  GROUP_ID,
  GROUP_NAME,
  GROUP_URL,
  PageHeader,
} from "@/components/brand";
import { DivisionBadge, StudioRankChip } from "@/components/division-badge";
import {
  CreatorVerifiedBadge,
  MemberAvatar,
  NickDisplay,
  TagBadge,
  isCreatorIdentity,
} from "@/components/member-avatar";
import { ProfileBanner } from "@/components/profile-banner";
import { ConfettiBurst } from "@/components/confetti";
import { useVisibilityAwareNow } from "@/components/countdown-clock";
import {
  AccountVerificationDialog,
  SwitchAccountDialog,
} from "@/components/account-verification-dialog";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EmptyState, RouteError, RouteNotFound } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Carousel, CarouselContent, CarouselItem } from "@/components/ui/carousel";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

export const Route = createFileRoute("/_authenticated/painel")({
  head: () => ({
    meta: [
      { title: "Painel — EB Perfil" },
      {
        name: "description",
        content:
          "Sua identificação, progresso de promoção, moedas e acessos rápidos do EB Emperor.",
      },
      { property: "og:title", content: "Painel — EB Perfil" },
      {
        property: "og:description",
        content:
          "Sua identificação, progresso de promoção, moedas e acessos rápidos do EB Emperor.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context }) => {
    void context.queryClient.prefetchQuery(meQuery);
    void context.queryClient.prefetchQuery(trainingsQuery);
  },
  component: PainelPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

const CONDUCT = [
  "Respeite a hierarquia: trate superiores e subordinados com disciplina e educação.",
  "Use o fardamento correto em treinos, formaturas e operações.",
  "Proibido ofender, discriminar ou assediar qualquer membro.",
  "Não use trapaças, exploits ou programas de terceiros.",
  "Siga as ordens do instrutor durante o treino e peça permissão para falar.",
  "Promoções só valem quando registradas por instrutor, oficial ou admin com prova.",
];

const HOW_TO = [
  "No Painel você vê sua patente, status de treinamento, slots ativos e progresso do CDP.",
  "Resgate 500 Emperor Coins a cada 16 horas no Painel (+100 extras com VIP Mensal).",
  "Na Loja, explore a Super Coleção, Loja Limitada, Loja de Eventos, VIP e Roleta Militar.",
  "Em Treinos & TAF, confirme presença, veja cronogramas e acompanhe avaliações no grupo 739314350.",
  "Use a aba IA EB para tirar dúvidas de treinamento e a aba Suporte para abrir chamados.",
];

function DailyClaimButton({
  lastDailyClaim,
  dailyTotal,
  isPending,
  onClaim,
}: {
  lastDailyClaim: string | null;
  dailyTotal: number;
  isPending: boolean;
  onClaim: () => void;
}) {
  const now = useVisibilityAwareNow(1000);
  const daily = dailyClaim(lastDailyClaim, now);

  return (
    <Button
      className="btn-glow h-auto min-h-12 whitespace-normal py-2.5 font-semibold"
      disabled={!daily.available || isPending}
      onClick={onClaim}
    >
      <Gift />
      {daily.available
        ? `Resgatar ${dailyTotal} Coins (16h)`
        : `Próximo resgate em ${daily.formattedLeft}`}
    </Button>
  );
}

function PainelPage() {
  const { data: me } = useSuspenseQuery(meQuery);
  const { data: trainings } = useSuspenseQuery(trainingsQuery);
  const toggle = useToggleAttendance(me.id);
  const [mountNow] = useState(() => new Date());
  const [cdpNow, setCdpNow] = useState<Date>(() => new Date());
  const [confettiKey, setConfettiKey] = useState(0);

  useCdpDiscordWebhook({
    userId: me.id,
    discordId: me.profile.discord_username,
    rank: me.profile.rank,
    rankSince: me.profile.rank_since,
    cdpCleared: me.profile.cdp_cleared,
    onReachedZero: () => setCdpNow(new Date()),
  });

  const cdp = cdpProgress(
    me.profile.rank,
    new Date(me.profile.rank_since),
    cdpNow,
    me.profile.cdp_cleared,
  );
  const upcoming = trainings.slice(0, 8);
  const vipActive = isVipActive(me.profile.extra_data, mountNow);
  const dailyTotal = DAILY_COINS + (vipActive ? VIP_DAILY_BONUS : 0);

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

  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [codeOpen, setCodeOpen] = useState(false);
  const [secretOpen, setSecretOpen] = useState(false);
  const [switchOpen, setSwitchOpen] = useState(false);
  const [exitVerifyOpen, setExitVerifyOpen] = useState(false);
  const [savedAccounts, setSavedAccounts] = useState<SavedAccount[]>(() => readSavedAccounts());

  useEffect(() => {
    setSavedAccounts(readSavedAccounts());
    return subscribeSavedAccounts(() => {
      setSavedAccounts(readSavedAccounts());
    });
  }, []);

  useEffect(() => {
    if (!me.profile.roblox_id) return;
    upsertSavedAccount({
      userId: me.id,
      email: me.email || `roblox-${me.profile.roblox_id}@ebperfil.local`,
      nick: me.profile.nick,
      robloxId: me.profile.roblox_id,
      displayName: me.profile.display_name ?? me.profile.nick,
      groupRole: me.profile.group_role,
      rank: me.profile.rank,
    });
  }, [
    me.id,
    me.email,
    me.profile.roblox_id,
    me.profile.nick,
    me.profile.display_name,
    me.profile.group_role,
    me.profile.rank,
  ]);

  const canSwitchAccount = savedAccounts.length > 1;

  const claim = useAction(
    async () => {
      const { data, error } = await supabase.rpc("claim_daily");
      if (error) throw actionError(error, "Não foi possível resgatar as moedas.");
      return Number(data ?? dailyTotal);
    },
    {
      refresh: ["me"],
      success: (amount) => {
        setConfettiKey((k) => k + 1);
        return `🪙 +${amount} Emperor Coins resgatadas!`;
      },
    },
  );

  const togglePrismaticItem = useAction(
    async ({ kind, item }: { kind: "tag" | "frame" | "nick_effect"; item: string | null }) => {
      const payload: Record<string, unknown> = { _kind: kind };
      if (item !== null) payload["_item"] = item;
      await rpcCall("equip_item", payload, "Não foi possível alterar o visual prismático.");
      return item !== null;
    },
    {
      refresh: ["me", "members", "shop"],
      success: (on) =>
        on ? "🌈 Item Prismático do Creator equipado!" : "Item Prismático desequipado.",
    },
  );

  const isCreatorPrismatic = hasCreatorPrismaticAccess(
    me.profile.roblox_id,
    me.profile.rank,
    me.profile.nick,
  );
  const safeBanner =
    extra.equipped_banner &&
    isCreatorExclusiveCosmetic(extra.equipped_banner) &&
    !isCreatorPrismatic
      ? null
      : (extra.equipped_banner ?? null);
  const safeFrame =
    me.profile.equipped_frame &&
    isCreatorExclusiveCosmetic(me.profile.equipped_frame) &&
    !isCreatorPrismatic
      ? null
      : me.profile.equipped_frame;
  const safeTag =
    me.profile.equipped_tag &&
    isCreatorExclusiveCosmetic(me.profile.equipped_tag) &&
    !isCreatorPrismatic
      ? null
      : me.profile.equipped_tag;
  const safeNickEffect =
    extra.equipped_nick_effect &&
    isCreatorExclusiveCosmetic(extra.equipped_nick_effect) &&
    !isCreatorPrismatic
      ? null
      : (extra.equipped_nick_effect ?? null);

  const displayRank = visibleRankLabel(me.profile.rank, me.profile.roblox_id, true);

  return (
    <>
      <ConfettiBurst key={confettiKey} active={confettiKey > 0} />

      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <div className="min-w-0">
          <div className="mb-2 empty:hidden">
            <LiveNowBadge />
          </div>
          <PageHeader title="Painel" />
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/loja"
            search={{ tab: "moedas" }}
            aria-label={`${me.profile.coins.toLocaleString("pt-BR")} Emperor Coins. Abrir a Loja`}
            title={`${me.profile.coins.toLocaleString("pt-BR")} Emperor Coins`}
            className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 px-3 py-1.5 text-sm font-bold tabular-nums text-primary"
          >
            <Coins className="size-4" /> {formatCompactCoins(me.profile.coins)}
          </Link>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="size-9 rounded-full border-border bg-card"
                aria-label="Menu e Configurações"
                title="Menu e Configurações"
              >
                <Settings className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel className="text-xs uppercase tracking-wider text-muted-foreground">
                Configurações
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => void navigate({ to: "/perfil" })}>
                <User className="size-4" />
                <span>Meu Perfil</span>
              </DropdownMenuItem>
              {canSwitchAccount ? (
                <DropdownMenuItem onSelect={() => setSwitchOpen(true)}>
                  <ArrowLeftRight className="size-4 text-primary" />
                  <span>Trocar de conta</span>
                  <span className="ml-auto rounded bg-primary/15 px-1.5 py-0.5 text-[0.65rem] font-semibold text-primary">
                    {savedAccounts.length}
                  </span>
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onSelect={() => setExitVerifyOpen(true)}
                className="text-destructive focus:text-destructive"
              >
                <LogOut className="size-4" />
                <span>Sair da conta</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {canSwitchAccount ? (
        <SwitchAccountDialog
          open={switchOpen}
          onOpenChange={setSwitchOpen}
          accounts={savedAccounts}
          currentRobloxId={me.profile.roblox_id}
          currentUserId={me.id}
        />
      ) : null}

      <AccountVerificationDialog
        open={exitVerifyOpen}
        onOpenChange={setExitVerifyOpen}
        mode="exit"
        targetNick={me.profile.nick}
        targetDisplayName={me.profile.display_name}
        targetRank={me.profile.rank}
        targetRobloxId={me.profile.roblox_id}
        onVerified={async () => {
          clearVerifiedSession();
          await queryClient.cancelQueries();
          queryClient.clear();
          await supabase.auth.signOut();
          setExitVerifyOpen(false);
          toast.success("Saída confirmada com sucesso.");
          await navigate({ to: "/auth", replace: true });
        }}
      />

      {/* Cartão de identificação */}
      <section
        aria-label="Cartão de identificação"
        className="relative overflow-hidden rounded-xl border border-border bg-card p-5"
      >
        <BrandMark className="pointer-events-none absolute -right-6 -bottom-8 size-40 opacity-10" />
        {safeBanner ? (
          <div className="mb-4">
            <ProfileBanner bannerId={safeBanner} slotTitle={activeSlotObj?.title ?? null} />
          </div>
        ) : null}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[0.7rem] font-medium uppercase tracking-[0.2em] text-muted-foreground">
            🪖 Identificação Militar
          </p>
          <span className="inline-flex items-center gap-1 rounded-md border border-border bg-background/80 px-2 py-0.5 text-[0.7rem] font-semibold">
            {trainingStatus.emoji} Treino: {trainingStatus.label}
          </span>
        </div>

        <div className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4">
          <MemberAvatar robloxId={me.profile.roblox_id} frame={safeFrame} />
          <div className="min-w-0">
            <p className="truncate font-display text-3xl font-bold leading-none tracking-wide">
              <NickDisplay
                name={me.profile.war_name ?? me.profile.nick}
                effectId={safeNickEffect}
                customPalette={extra.nick_palette ?? null}
                allowCreatorPrismatic={isCreatorPrismatic}
              />
            </p>
            <p className="mt-1 flex items-center gap-1.5 truncate text-sm text-muted-foreground">
              <span className="truncate">@{me.profile.nick}</span>
              {isCreatorIdentity(me.profile.roblox_id, me.profile.nick, me.profile.rank) ? (
                <CreatorVerifiedBadge />
              ) : null}
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
              {rankInfo(me.profile.rank).studioItem ? (
                <StudioRankChip rank={me.profile.rank} />
              ) : (
                <p className="text-base font-semibold text-primary">
                  🎖️{" "}
                  <span className={isHighOrSpecialRank(me.profile.rank) ? "font-bold" : ""}>
                    {displayRank}
                  </span>
                </p>
              )}
              <DivisionBadge code={me.profile.division} />
              <TagBadge tag={safeTag} />
              {activeSlotObj?.title ? (
                <span className="rounded border border-primary/40 bg-primary/10 px-1.5 py-0.5 text-[0.68rem] font-semibold text-primary">
                  🏷️ {activeSlotObj.title}
                </span>
              ) : null}
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span className="rounded-md border border-border px-2.5 py-1">
            {GROUP_NAME} · ID {GROUP_ID}
          </span>
          {me.profile.group_role ? (
            <span className="rounded-md border border-border px-2.5 py-1">
              Cargo no grupo: {me.profile.group_role}
            </span>
          ) : null}
          {me.isCreator ? (
            <span className="badge-creator-glow inline-flex items-center gap-1 rounded-md bg-primary/15 px-2.5 py-1 font-semibold text-primary">
              👑 Creator
            </span>
          ) : me.profile.rank === "Zio Company" ? (
            <span className="badge-shimmer inline-flex items-center gap-1 rounded-md bg-primary/15 px-2.5 py-1 font-semibold text-primary">
              🛡️ Zio Company
            </span>
          ) : me.isAdmin ? (
            <span className="badge-shimmer inline-flex items-center gap-1 rounded-md bg-primary/15 px-2.5 py-1 font-semibold text-primary">
              <Shield className="size-3.5" /> Admin
            </span>
          ) : null}
          {me.isInstructor ? (
            <span className="badge-shimmer inline-flex items-center gap-1 rounded-md bg-primary/15 px-2.5 py-1 font-semibold text-primary">
              <ShieldCheck className="size-3.5" /> Instrutor
            </span>
          ) : null}
          {vipActive ? (
            <span className="badge-vip-glow inline-flex items-center gap-1 rounded-md border border-primary/50 bg-primary/15 px-2.5 py-1 font-semibold text-primary">
              🌟 VIP Mensal Ativo
            </span>
          ) : null}
        </div>

        {/* Slots múltiplos & Medalhas */}
        <div className="mt-4 grid gap-2 border-t border-border/70 pt-3 sm:grid-cols-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <Layers className="size-3.5 text-primary" /> Slot {activeSlot} ativo ({slots.length}/
              {maxSlots})
            </span>
            <Link to="/perfil" hash="slots" className="font-semibold text-primary hover:underline">
              Gerenciar slots →
            </Link>
          </div>
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-muted-foreground">
              🏅 Medalhas: <strong className="text-foreground">{medals.length}</strong>
            </span>
            <Link
              to="/ia"
              className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
            >
              <Bot className="size-3.5" /> IA EB →
            </Link>
          </div>
        </div>
      </section>

      {/* Interruptores rápidos do Conjunto Exclusivo Prismático (SOMENTE Creator rip_zio850 / 5858801016) */}
      {isCreatorPrismatic ? (
        <section
          aria-label="Conjunto Exclusivo Prismático do Creator"
          className="mt-4 rounded-xl border border-primary/55 bg-card p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-1.5 font-display text-base font-bold uppercase tracking-wide text-primary">
              <Crown className="size-4" /> Conjunto Prismático Exclusivo do Creator
            </h2>
            <Link to="/inventario" className="text-xs font-semibold text-primary hover:underline">
              Abrir Inventário →
            </Link>
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            <Button
              type="button"
              size="sm"
              variant={safeTag === CREATOR_PRISMATIC_TAG_ID ? "default" : "outline"}
              className="btn-glow justify-between gap-2 font-semibold"
              disabled={togglePrismaticItem.isPending}
              onClick={() =>
                togglePrismaticItem.mutate({
                  kind: "tag",
                  item: safeTag === CREATOR_PRISMATIC_TAG_ID ? null : CREATOR_PRISMATIC_TAG_ID,
                })
              }
            >
              <span className="flex items-center gap-1.5 truncate">
                <Sparkles className="size-3.5 shrink-0" /> Tag CREATOR
              </span>
              <span className="text-[0.68rem] uppercase">
                {safeTag === CREATOR_PRISMATIC_TAG_ID ? "Equipado" : "Equipar"}
              </span>
            </Button>

            <Button
              type="button"
              size="sm"
              variant={safeFrame === CREATOR_PRISMATIC_FRAME_ID ? "default" : "outline"}
              className="btn-glow justify-between gap-2 font-semibold"
              disabled={togglePrismaticItem.isPending}
              onClick={() =>
                togglePrismaticItem.mutate({
                  kind: "frame",
                  item:
                    safeFrame === CREATOR_PRISMATIC_FRAME_ID ? null : CREATOR_PRISMATIC_FRAME_ID,
                })
              }
            >
              <span className="flex items-center gap-1.5 truncate">
                <Sparkles className="size-3.5 shrink-0" /> Moldura Giratória
              </span>
              <span className="text-[0.68rem] uppercase">
                {safeFrame === CREATOR_PRISMATIC_FRAME_ID ? "Equipada" : "Equipar"}
              </span>
            </Button>

            <Button
              type="button"
              size="sm"
              variant={safeNickEffect === CREATOR_PRISMATIC_NICK_ID ? "default" : "outline"}
              className="btn-glow justify-between gap-2 font-semibold"
              disabled={togglePrismaticItem.isPending}
              onClick={() =>
                togglePrismaticItem.mutate({
                  kind: "nick_effect",
                  item:
                    safeNickEffect === CREATOR_PRISMATIC_NICK_ID ? null : CREATOR_PRISMATIC_NICK_ID,
                })
              }
            >
              <span className="flex items-center gap-1.5 truncate">
                <Crown className="size-3.5 shrink-0" /> Nick Prismático
              </span>
              <span className="text-[0.68rem] uppercase">
                {safeNickEffect === CREATOR_PRISMATIC_NICK_ID ? "Equipado" : "Equipar"}
              </span>
            </Button>
          </div>
        </section>
      ) : null}

      {/* Moedas a cada 16h + Código Promocional */}
      <section
        aria-label="Emperor Coins"
        style={{ "--stagger": 1 } as Record<string, number>}
        className="mt-4 grid gap-3 sm:grid-cols-2"
      >
        <DailyClaimButton
          lastDailyClaim={me.profile.last_daily_claim}
          dailyTotal={dailyTotal}
          isPending={claim.isPending}
          onClaim={() => claim.mutate(undefined)}
        />
        <Button
          variant="secondary"
          className="btn-glow h-auto min-h-12 whitespace-normal py-2.5 font-semibold"
          onClick={() => setCodeOpen(true)}
        >
          <Ticket /> Resgatar Código Promocional
        </Button>
      </section>
      <RedeemCodeDialog open={codeOpen} onOpenChange={setCodeOpen} userId={me.id} />

      {/* Botões de Acesso Rápido */}
      <section aria-label="Acesso rápido" className="mt-4">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="font-display text-base font-bold uppercase tracking-wide text-muted-foreground">
            Acesso Rápido EB Emperor
          </h2>
          <button
            type="button"
            onClick={() => setSecretOpen(true)}
            className="inline-flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-primary"
          >
            <KeyRound className="size-3" /> Código Admin
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <a
            href={GAME_MAP_URL}
            target="_blank"
            rel="noreferrer"
            className="btn-glow flex min-h-12 items-center justify-center gap-1.5 rounded-xl border border-border bg-card px-3 py-2 text-xs font-semibold transition-colors hover:border-primary/60"
          >
            <Gamepad2 className="size-4 text-primary" /> Mapa Roblox{" "}
            <ExternalLink className="size-3 text-muted-foreground" />
          </a>
          <a
            href={GROUP_URL}
            target="_blank"
            rel="noreferrer"
            className="btn-glow flex min-h-12 items-center justify-center gap-1.5 rounded-xl border border-border bg-card px-3 py-2 text-xs font-semibold transition-colors hover:border-primary/60"
          >
            <Shield className="size-4 text-primary" /> Grupo {GROUP_ID}{" "}
            <ExternalLink className="size-3 text-muted-foreground" />
          </a>
          <a
            href={DISCORD_INVITE_URL}
            target="_blank"
            rel="noreferrer"
            className="btn-glow flex min-h-12 items-center justify-center gap-1.5 rounded-xl border border-border bg-card px-3 py-2 text-xs font-semibold transition-colors hover:border-primary/60"
          >
            💬 Discord <ExternalLink className="size-3 text-muted-foreground" />
          </a>
          <Link
            to="/loja"
            search={{ tab: "moedas" }}
            className="btn-glow flex min-h-12 items-center justify-center gap-1.5 rounded-xl border border-primary/40 bg-primary/10 px-3 py-2 text-xs font-semibold text-primary transition-colors hover:bg-primary/20"
          >
            <Store className="size-4" /> Loja Oficial
          </Link>
        </div>
      </section>
      <AdminSecretDialog open={secretOpen} onOpenChange={setSecretOpen} />

      {/* Progresso do CDP */}
      <section className="mt-4 rounded-xl border border-border bg-card p-5">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="font-display text-lg font-bold uppercase tracking-wide">
            Próxima promoção (CDP)
          </h2>
          <span className="shrink-0 text-sm font-semibold tabular-nums text-primary">
            {cdp.percent}%
          </span>
        </div>
        <Progress
          value={cdp.percent}
          aria-label="Progresso do tempo para a próxima promoção"
          className="mt-3 h-3"
        />
        <p className="mt-3 text-sm text-muted-foreground">
          {cdp.nextRank === null
            ? "Você está na patente máxima da sua linha hierárquica."
            : cdp.ready
              ? `Tempo cumprido! Você já pode ser promovido a ${cdp.nextRank}.`
              : `Faltam ${cdp.daysLeft} ${cdp.daysLeft === 1 ? "dia" : "dias"} para poder ser promovido a ${cdp.nextRank}.`}
        </p>
      </section>

      {/* Próximos treinos */}
      <section className="mt-6">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="font-display text-lg font-bold uppercase tracking-wide">
            Próximos treinos
          </h2>
          <Link
            to="/operacoes"
            search={{ tab: "treinos" }}
            className="text-sm font-medium text-primary"
          >
            Ver todos
          </Link>
        </div>
        {upcoming.length === 0 ? (
          <EmptyState>Nenhum treino agendado no momento.</EmptyState>
        ) : (
          <Carousel opts={{ align: "start", dragFree: true }} aria-label="Próximos treinos">
            <CarouselContent className="-ml-3">
              {upcoming.map((t) => {
                const confirmed = t.training_attendance.some((a) => a.user_id === me.id);
                return (
                  <CarouselItem key={t.id} className="basis-[82%] pl-3 sm:basis-[48%]">
                    <article className="flex h-full flex-col rounded-xl border border-border bg-card p-4">
                      <h3 className="truncate font-display text-xl font-bold uppercase tracking-wide">
                        {t.title}
                      </h3>
                      <p className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
                        <CalendarClock className="size-4 shrink-0 text-primary" />
                        <span className="truncate capitalize">{formatDateTime(t.starts_at)}</span>
                      </p>
                      {t.location ? (
                        <p className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
                          <MapPin className="size-4 shrink-0 text-primary" />
                          <span className="truncate">{t.location}</span>
                        </p>
                      ) : null}
                      <Button
                        className="mt-4 w-full font-semibold"
                        variant={confirmed ? "secondary" : "default"}
                        disabled={toggle.isPending}
                        onClick={() => toggle.mutate({ trainingId: t.id, confirmed })}
                      >
                        {confirmed ? (
                          <>
                            <Check /> Presença confirmada
                          </>
                        ) : (
                          "Confirmar Presença"
                        )}
                      </Button>
                    </article>
                  </CarouselItem>
                );
              })}
            </CarouselContent>
          </Carousel>
        )}
      </section>

      <Accordion type="multiple" className="mt-6 rounded-xl border border-border bg-card px-4">
        <AccordionItem value="conduta">
          <AccordionTrigger className="font-display text-lg font-bold uppercase tracking-wide">
            Código de Conduta
          </AccordionTrigger>
          <AccordionContent>
            <ol className="list-decimal space-y-2 pl-5 text-sm text-muted-foreground">
              {CONDUCT.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ol>
          </AccordionContent>
        </AccordionItem>
        <AccordionItem value="como-usar" className="border-b-0">
          <AccordionTrigger className="font-display text-lg font-bold uppercase tracking-wide">
            Como Usar
          </AccordionTrigger>
          <AccordionContent>
            <ul className="list-disc space-y-2 pl-5 text-sm text-muted-foreground">
              {HOW_TO.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </>
  );
}

const redeemResult = z.object({ kind: z.enum(["coins", "cdp"]), coins: z.number() });

function RedeemCodeDialog({
  open,
  onOpenChange,
  userId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: string;
}) {
  const [code, setCode] = useState("");
  const redeem = useAction(
    async () => {
      if (code.trim().length < 3) throw new Error("Digite o código.");
      const liveReward = await tryRedeemLiveGiftCode(code, userId);
      if (liveReward) {
        return { kind: "live_gift" as const, liveReward };
      }
      const { data, error } = await supabase.rpc("redeem_code", { _code: code });
      if (error) throw actionError(error, "Não foi possível resgatar o código.");
      return { kind: "promo" as const, promo: redeemResult.parse(data) };
    },
    {
      refresh: ["me"],
      success: (res) => {
        if (res.kind === "live_gift") {
          return `${res.liveReward.giftEmoji} Código ${res.liveReward.code} resgatado! +${formatCompactCoins(res.liveReward.coins)} coins e itens entregues!`;
        }
        return res.promo.kind === "coins"
          ? `Código resgatado: +${formatCompactCoins(res.promo.coins)} Emperor Coins!`
          : "Código resgatado: seu CDP foi zerado!";
      },
    },
  );

  function submit(event: FormEvent) {
    event.preventDefault();
    redeem.mutate(undefined, {
      onSuccess: () => {
        setCode("");
        onOpenChange(false);
      },
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[calc(100vw-2rem)] rounded-xl sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl uppercase tracking-wide">
            Resgatar Código
          </DialogTitle>
          <DialogDescription>
            Digite um código promocional para ganhar moedas ou zerar seu CDP.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          <Input
            aria-label="Código promocional"
            placeholder="Ex.: EMPEROR2026"
            autoCapitalize="characters"
            autoComplete="off"
            maxLength={24}
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
          />
          <Button type="submit" className="w-full font-semibold" disabled={redeem.isPending}>
            Resgatar
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function AdminSecretDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const checkStatus = useServerFn(getAdminShortcutStatus);
  const setupSecret = useServerFn(configureAdminShortcut);
  const verifySecret = useServerFn(verifyAdminShortcut);
  const [code, setCode] = useState("");
  const [needsSetup, setNeedsSetup] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    void checkStatus()
      .then((res) => setNeedsSetup(!res.configured))
      .catch(() => {});
  }, [open, checkStatus]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!code.trim()) return;
    setBusy(true);
    try {
      if (needsSetup) {
        await setupSecret({ data: { code } });
        toast.success("Código secreto configurado! Validando acesso...");
      }
      const res = await verifySecret({ data: { code } });
      if (res.needsSetup) {
        setNeedsSetup(true);
        toast.info("Defina o código secreto administrativo de primeiro uso.");
        return;
      }
      if (!res.ok) {
        toast.error("Código administrativo incorreto.");
        return;
      }
      await rpcCall("activate_admin_shortcut", {}, "Não foi possível liberar o painel admin.");
      toast.success("Acesso administrativo liberado!");
      setCode("");
      onOpenChange(false);
      await router.navigate({ to: "/admin" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao validar código.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[calc(100vw-2rem)] rounded-xl sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl uppercase tracking-wide">
            Atalho Secreto Admin
          </DialogTitle>
          <DialogDescription>
            {needsSetup
              ? "Nenhum código configurado no servidor. Defina agora o código secreto de acesso rápido."
              : "Digite o código secreto do comando para acessar rapidamente o painel administrativo."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={(e) => void submit(e)} className="space-y-3">
          <Input
            type="password"
            aria-label="Código secreto administrativo"
            placeholder={
              needsSetup ? "Crie um código (mín. 4 caracteres)" : "Digite o código secreto"
            }
            value={code}
            onChange={(e) => setCode(e.target.value)}
            required
          />
          <Button type="submit" className="w-full font-semibold" disabled={busy}>
            {busy ? "Verificando…" : needsSetup ? "Salvar e Entrar" : "Desbloquear Admin"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
