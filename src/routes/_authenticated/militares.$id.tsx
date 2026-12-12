import { useState } from "react";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import {
  Activity,
  ArrowLeft,
  Award,
  Box,
  Layers,
  Shield,
  Sparkles,
  Swords,
  Trophy,
} from "lucide-react";

import { directoryQuery, meQuery } from "@/lib/queries";
import { divisionInfo } from "@/lib/divisions";
import { syncedDiscordRole } from "@/lib/discord";
import {
  RANK_NAMES,
  TRAINING_STATUS_LABEL,
  isHighOrSpecialRank,
  normalizeRankName,
  rankInfo,
  readMedalsFromExtra,
  readSlotCosmetics,
  readSlotsFromExtra,
  syncTrainingStatusForRank,
  visibleRankLabel,
} from "@/lib/ranks";
import { parseExtraData } from "@/lib/app-types";
import { formatCompactCoins, formatDate } from "@/lib/format";
import { getSimulatedMemberById, type MemberOnlineStatus } from "@/lib/simulated-army";
import { pushLiveNotification } from "@/lib/notifications";
import {
  SUPREME_CREATOR_BANNER_ID,
  frameInfo,
  hasCreatorPrismaticAccess,
  hasSupremeCreatorBannerAccess,
  isCreatorExclusiveCosmetic,
  tagInfo,
} from "@/lib/shop";
import { ErrorBoundary } from "@/components/error-boundary";
import {
  ClickableRobloxNick,
  CreatorVerifiedBadge,
  DiscordBadge,
  MemberAvatar,
  NickDisplay,
  TagBadge,
  isCreatorIdentity,
} from "@/components/member-avatar";
import { ProfileBanner } from "@/components/profile-banner";
import { PageHeader } from "@/components/brand";
import { DivisionBadge, StudioRankChip } from "@/components/division-badge";
import { EmptyState, RouteError } from "@/components/states";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export const Route = createFileRoute("/_authenticated/militares/$id")({
  head: () => ({
    meta: [
      { title: "Ficha do militar — EB Perfil" },
      { name: "description", content: "Ficha pública de um militar do EB Emperor." },
      { name: "robots", content: "noindex" },
    ],
  }),
  loader: async ({ context, params }) => {
    try {
      const [members, me] = await Promise.all([
        context.queryClient.ensureQueryData(directoryQuery),
        context.queryClient.ensureQueryData(meQuery),
      ]);
      const simEnabled = me.globalConfig?.simulatedOnlineEnabled !== false;
      const foundSim = simEnabled ? getSimulatedMemberById(params.id) : null;
      if (!members.some((m) => m.id === params.id) && !foundSim) throw notFound();
    } catch (err) {
      if (typeof err === "object" && err !== null && "isNotFound" in err) throw err;
      // Em caso de oscilação de rede, permite a renderização da página com fallback
    }
  },
  component: FichaPage,
  errorComponent: RouteError,
  notFoundComponent: () => (
    <>
      <BackLink />
      <EmptyState>Militar não encontrado.</EmptyState>
    </>
  ),
});

function BackLink() {
  return (
    <Link
      to="/militares"
      search={{ q: "" }}
      className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-primary"
    >
      <ArrowLeft className="size-4" /> Militares
    </Link>
  );
}

function computeDuelPower(params: {
  rank: string;
  division: string | null;
  medalCount: number;
  isCreator: boolean;
}): { rankScore: number; divisionBonus: number; medalBonus: number; totalBase: number } {
  const info = rankInfo(params.rank);
  const idx = RANK_NAMES.indexOf(normalizeRankName(params.rank));
  const numericRank = idx >= 0 ? idx + 1 : Math.max(1, info.level ?? 5);
  const rankScore = Math.max(10, numericRank * 6);
  const divisionBonus = params.division ? 18 : 6;
  const medalBonus = params.medalCount * 9;
  const creatorBonus = params.isCreator ? 85 : 0;
  return {
    rankScore,
    divisionBonus,
    medalBonus,
    totalBase: rankScore + divisionBonus + medalBonus + creatorBonus,
  };
}

type DuelOutcome = {
  myTotal: number;
  oppTotal: number;
  myRoll: number;
  oppRoll: number;
  won: boolean;
  summary: string;
};

type Viewer3dState = {
  open: boolean;
  loading: boolean;
  imageUrl: string | null;
  angleDeg: number;
  zoom: number;
};

function StatusBadge({ status }: { status: MemberOnlineStatus }) {
  if (status === "playing") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold text-sky-300">
        <span className="size-1.5 rounded-full bg-sky-400" />
        Jogando Agora
      </span>
    );
  }
  if (status === "resting") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-zinc-500/20 px-2 py-0.5 text-[10px] font-semibold text-zinc-400">
        <span className="size-1.5 rounded-full bg-zinc-500" />
        Offline (Descansando)
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
      <span className="size-1.5 rounded-full bg-emerald-400" />
      Online
    </span>
  );
}

function FichaPage() {
  return (
    <ErrorBoundary moduleName="Ficha do Militar">
      <FichaPageInner />
    </ErrorBoundary>
  );
}

// Ficha pública completa: Banner, Avatar 3D Busto + Ver 3D, Nick clicável, Status, Stats, Slots e Duelo.
function FichaPageInner() {
  const { id } = Route.useParams();
  const { data: members } = useSuspenseQuery(directoryQuery);
  const { data: me } = useSuspenseQuery(meQuery);
  const [duelResult, setDuelResult] = useState<DuelOutcome | null>(null);
  const [viewer3d, setViewer3d] = useState<Viewer3dState>({
    open: false,
    loading: false,
    imageUrl: null,
    angleDeg: 0,
    zoom: 1,
  });

  const simEnabled = me.globalConfig?.simulatedOnlineEnabled !== false;
  const realMember = members.find((m) => m.id === id);
  const simMember = !realMember && simEnabled ? getSimulatedMemberById(id) : null;
  const member = realMember ?? simMember;
  if (!member) return <EmptyState>Militar não encontrado.</EmptyState>;

  const isSelf = member.id === me.id;
  const visibleRank = visibleRankLabel(member.rank || "Recruta", me.profile.roblox_id, isSelf);
  const extra = parseExtraData(member.extra_data);
  const rawExtra = (member.extra_data ?? {}) as Record<string, unknown>;
  const simDailyAction =
    typeof rawExtra["sim_daily_action"] === "string" ? rawExtra["sim_daily_action"] : null;
  const statusKey =
    extra.training_status ?? syncTrainingStatusForRank(member.rank, member.group_role);
  const status = TRAINING_STATUS_LABEL[statusKey] || { emoji: "🎖️", label: "Pronto" };
  const { slots, activeSlot, maxSlots } = readSlotsFromExtra(
    member.extra_data,
    visibleRank,
    member.division,
    extra.equipped_banner,
    member.equipped_tag,
  );
  const activeSlotObj = slots.find((s) => s.slot === activeSlot) ?? slots[0];
  const medals = readMedalsFromExtra(member.extra_data);
  const memberIsCreator = hasCreatorPrismaticAccess(member.roblox_id, member.rank, member.nick);
  const canShowMainBanner =
    Boolean(extra.equipped_banner) &&
    (extra.equipped_banner !== SUPREME_CREATOR_BANNER_ID ||
      hasSupremeCreatorBannerAccess(member.roblox_id, member.rank, member.nick));
  const safeFrame =
    member.equipped_frame && isCreatorExclusiveCosmetic(member.equipped_frame) && !memberIsCreator
      ? null
      : member.equipped_frame;
  const safeTag =
    member.equipped_tag && isCreatorExclusiveCosmetic(member.equipped_tag) && !memberIsCreator
      ? null
      : member.equipped_tag;
  const safeNickEffect =
    extra.equipped_nick_effect &&
    isCreatorExclusiveCosmetic(extra.equipped_nick_effect) &&
    !memberIsCreator
      ? null
      : extra.equipped_nick_effect;

  const statusState: MemberOnlineStatus = simMember ? simMember.statusState : "online";
  const dynamicStats = simMember?.stats ?? {
    wins1v1: Math.max(0, medals.length * 3),
    missions: Math.max(1, medals.length * 6),
    xp: Math.max(500, medals.length * 850 + (memberIsCreator ? 95000 : 1200)),
  };

  const myMedals = readMedalsFromExtra(me.profile.extra_data);
  const myPower = computeDuelPower({
    rank: me.profile.rank,
    division: me.profile.division,
    medalCount: myMedals.length,
    isCreator: me.isCreator,
  });
  const oppPower = computeDuelPower({
    rank: member.rank,
    division: member.division,
    medalCount: medals.length,
    isCreator: memberIsCreator,
  });

  async function open3dViewer() {
    if (!member) return;
    setViewer3d({
      open: true,
      loading: Boolean(member.roblox_id),
      imageUrl: simMember?.avatarDataUrl ?? null,
      angleDeg: 0,
      zoom: 1,
    });
    if (!member.roblox_id) return;
    try {
      const res = await fetch(`/api/roblox-avatar-3d?userId=${member.roblox_id}`);
      if (res.ok) {
        const json = (await res.json()) as {
          fullBodyUrl?: string | null;
          bustUrl?: string | null;
          avatar3dUrl?: string | null;
        };
        const chosen = json.fullBodyUrl || json.bustUrl || json.avatar3dUrl || null;
        setViewer3d((prev) => ({
          ...prev,
          loading: false,
          imageUrl: chosen ?? prev.imageUrl,
        }));
        return;
      }
    } catch {
      // Silencioso para fallback
    }
    setViewer3d((prev) => ({ ...prev, loading: false }));
  }

  function startDuel() {
    if (!member) return;
    const myRoll = Math.floor(Math.random() * 45) + 12;
    const oppRoll = Math.floor(Math.random() * 45) + 12;
    const myTotal = myPower.totalBase + myRoll;
    const oppTotal = oppPower.totalBase + oppRoll;
    const won = myTotal >= oppTotal;
    const summary = won
      ? `Vitória tática de @${me.profile.nick} sobre @${member.nick} (${myTotal} vs ${oppTotal} pts)!`
      : `@${member.nick} venceu a simulação tática contra @${me.profile.nick} (${oppTotal} vs ${myTotal} pts).`;
    setDuelResult({ myTotal, oppTotal, myRoll, oppRoll, won, summary });
    pushLiveNotification({
      kind: "duel",
      title: won ? "Vitória no Duelo 1v1!" : "Duelo 1v1 Concluído",
      message: summary,
      showToast: true,
    });
  }

  const rows: [string, string][] = [
    [`Patente Ativa (Slot ${activeSlot})`, visibleRank],
    ["Status de Treino", `${status?.emoji ?? "🎖️"} ${status?.label ?? "Pronto"}`],
    ["Divisão", divisionInfo(member.division)?.name ?? "Sem divisão"],
    ["Cargo no grupo / Equipe", member.group_role ?? "Tropa Geral"],
    [
      "Discord",
      member.discord_username
        ? `@${member.discord_username} (${syncedDiscordRole(visibleRank, member.group_role)})`
        : "Não vinculado",
    ],
    ["Na patente desde", formatDate(member.rank_since)],
    ["Alistado em", formatDate(member.created_at)],
  ];

  return (
    <>
      <BackLink />
      <PageHeader title="Ficha do militar" />
      <section className="animate-cascade rounded-xl border border-border bg-card p-5">
        {canShowMainBanner ? (
          <div className="mb-4">
            <ProfileBanner
              bannerId={extra.equipped_banner}
              slotTitle={activeSlotObj?.title ?? null}
            />
          </div>
        ) : null}

        <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4">
          <div className="flex flex-col items-center gap-2">
            <MemberAvatar
              robloxId={member.roblox_id}
              avatarDataUrl={simMember?.avatarDataUrl ?? null}
              frame={safeFrame}
              className="size-24 sm:size-28"
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void open3dViewer()}
              className="h-7 gap-1 border-primary/40 px-2.5 text-[11px] font-bold text-primary hover:bg-primary/10"
            >
              <Box className="size-3.5" /> Ver 3D
            </Button>
          </div>
          <div className="min-w-0">
            <p className="font-display text-2xl font-bold leading-tight tracking-wide break-words">
              <NickDisplay
                name={member.war_name ?? member.nick}
                effectId={safeNickEffect}
                customPalette={extra.nick_palette ?? null}
                allowCreatorPrismatic={memberIsCreator}
                showCreatorBadge={
                  isCreatorIdentity(member.roblox_id, member.nick, member.rank) || memberIsCreator
                }
              />
            </p>
            <p className="mt-1 flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
              <ClickableRobloxNick nick={member.nick} robloxId={member.roblox_id} />
              {isCreatorIdentity(member.roblox_id, member.nick, member.rank) ? (
                <CreatorVerifiedBadge />
              ) : null}
              {simMember ? <StatusBadge status={statusState} /> : null}
              {simMember?.isTeamAccount && simMember.teamRole ? (
                <span className="rounded border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                  {simMember.teamRole}
                </span>
              ) : null}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {rankInfo(member.rank).studioItem ? (
                <StudioRankChip rank={member.rank} />
              ) : (
                <span className="rounded-md border border-primary/40 bg-primary/10 px-2 py-0.5 text-xs font-bold text-primary">
                  🎖️ {visibleRank}
                </span>
              )}
              <DivisionBadge code={member.division} showFullName />
              {member.discord_username ? (
                <DiscordBadge rank={syncedDiscordRole(visibleRank, member.group_role)} />
              ) : null}
              <TagBadge tag={safeTag} />
              {activeSlotObj?.title ? (
                <span className="rounded-md border border-primary/40 bg-primary/10 px-2 py-0.5 text-[0.7rem] font-semibold text-primary">
                  🏷️ {activeSlotObj.title}
                </span>
              ) : null}
            </div>
          </div>
        </div>

        {/* Stats Dinâmicos */}
        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-xl border border-border bg-background/60 p-3">
            <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              Vitórias 1v1
            </p>
            <p className="mt-0.5 font-display text-lg font-bold text-amber-300">
              {dynamicStats.wins1v1}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-background/60 p-3">
            <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              Missões
            </p>
            <p className="mt-0.5 font-display text-lg font-bold text-emerald-300">
              {dynamicStats.missions}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-background/60 p-3">
            <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              XP Tático
            </p>
            <p className="mt-0.5 font-display text-lg font-bold text-sky-300">
              {dynamicStats.xp.toLocaleString("pt-BR")}
            </p>
          </div>
          {simMember ? (
            <div className="rounded-xl border border-border bg-background/60 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                Moedas (Simulado)
              </p>
              <p className="mt-0.5 font-display text-lg font-bold text-primary">
                {formatCompactCoins(simMember.coins ?? 0)}
              </p>
            </div>
          ) : (
            <div className="rounded-xl border border-border bg-background/60 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                Ingresso
              </p>
              <p className="mt-0.5 text-xs font-bold text-foreground">
                {formatDate(member.created_at)}
              </p>
            </div>
          )}
        </div>

        {/* Slots de Equipamentos */}
        <div className="mt-4 rounded-xl border border-border bg-background/50 p-3.5">
          <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
            <Sparkles className="size-3.5 text-primary" /> Equipamentos Ativos
          </p>
          <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
            <div className="rounded-lg border border-border/70 bg-card/70 px-2.5 py-2">
              <span className="block text-[10px] text-muted-foreground">Moldura</span>
              <strong className="text-foreground">{frameInfo(safeFrame)?.name ?? "Padrão"}</strong>
            </div>
            <div className="rounded-lg border border-border/70 bg-card/70 px-2.5 py-2">
              <span className="block text-[10px] text-muted-foreground">Banner</span>
              <strong className="text-foreground">
                {extra.equipped_banner ? "Equipado" : "Nenhum"}
              </strong>
            </div>
            <div className="rounded-lg border border-border/70 bg-card/70 px-2.5 py-2">
              <span className="block text-[10px] text-muted-foreground">Acessório / Tag</span>
              <strong className="text-foreground">{tagInfo(safeTag)?.name ?? "Nenhum"}</strong>
            </div>
            <div className="rounded-lg border border-border/70 bg-card/70 px-2.5 py-2">
              <span className="block text-[10px] text-muted-foreground">Título</span>
              <strong className="text-foreground">
                {activeSlotObj?.title ?? member.war_name ?? visibleRank}
              </strong>
            </div>
          </div>
        </div>

        {/* Simulador Tático de Duelo 1v1 */}
        {!isSelf ? (
          <div className="mt-4 rounded-xl border border-amber-500/40 bg-gradient-to-r from-amber-500/10 via-primary/10 to-background p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="flex items-center gap-1.5 font-display text-base font-bold uppercase tracking-wide text-amber-300">
                  <Swords className="size-4 text-amber-400" /> Arena Tática · Duelo 1v1
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Seu poder base: <strong className="text-foreground">{myPower.totalBase}</strong>{" "}
                  pts vs Poder de @{member.nick}:{" "}
                  <strong className="text-foreground">{oppPower.totalBase}</strong> pts
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                onClick={startDuel}
                className="btn-glow gap-1.5 font-bold uppercase"
              >
                <Swords className="size-4" />
                {duelResult ? "Desafiar Novamente (1v1)" : "Desafiar para Duelo 1v1"}
              </Button>
            </div>

            {duelResult ? (
              <div
                className={`mt-3 rounded-lg border p-3 text-xs ${
                  duelResult.won
                    ? "border-emerald-500/50 bg-emerald-500/12 text-emerald-200"
                    : "border-rose-500/45 bg-rose-500/10 text-rose-200"
                }`}
              >
                <p className="flex items-center gap-1.5 font-bold text-sm">
                  {duelResult.won ? (
                    <Trophy className="size-4 text-amber-400" />
                  ) : (
                    <Shield className="size-4 text-rose-300" />
                  )}
                  {duelResult.summary}
                </p>
                <p className="mt-1 opacity-90">
                  Você: {myPower.totalBase} base + {duelResult.myRoll} tática ={" "}
                  <strong>{duelResult.myTotal}</strong> · Oponente: {oppPower.totalBase} base +{" "}
                  {duelResult.oppRoll} tática = <strong>{duelResult.oppTotal}</strong>
                </p>
              </div>
            ) : null}
          </div>
        ) : null}

        <dl className="mt-4 divide-y divide-border">
          {rows.map(([label, value]) => (
            <div
              key={label}
              className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-4 py-2.5 text-sm"
            >
              <dt className="text-muted-foreground">{label}</dt>
              <dd
                className={`min-w-0 break-words text-right font-semibold ${
                  label.startsWith("Patente Ativa") && isHighOrSpecialRank(member.rank)
                    ? "rank-shimmer text-primary"
                    : ""
                }`}
              >
                {label.startsWith("Patente Ativa") && rankInfo(member.rank).studioItem ? (
                  <StudioRankChip rank={member.rank} />
                ) : (
                  value
                )}
              </dd>
            </div>
          ))}
        </dl>

        {/* Atividade Recente */}
        <div className="mt-4 border-t border-border pt-4">
          <h2 className="flex items-center gap-1.5 font-display text-sm font-bold uppercase tracking-wider text-muted-foreground">
            <Activity className="size-4 text-primary" /> Atividade Recente no QG
          </h2>
          <p className="mt-2 rounded-lg border border-border/70 bg-background/60 px-3 py-2 text-xs text-foreground/90">
            {simDailyAction
              ? `⚡ ${simDailyAction}`
              : memberIsCreator
                ? "👑 Comandando o EB Exército Do Emperador [s10] e gerenciando eventos oficiais."
                : `🎖️ Em serviço ativo na patente ${visibleRank} (${divisionInfo(member.division)?.name ?? "Tropa Geral"}).`}
          </p>
        </div>

        {slots.length > 1 ? (
          <div className="mt-4 border-t border-border pt-4">
            <h2 className="flex items-center gap-1.5 font-display text-sm font-bold uppercase tracking-wider text-muted-foreground">
              <Layers className="size-4 text-primary" /> Slots de Patente ({slots.length}/{maxSlots}
              )
            </h2>
            <ul className="mt-2 grid gap-2.5 sm:grid-cols-2">
              {slots.map((s) => {
                const canShowSlotBanner =
                  Boolean(s.banner) &&
                  (s.banner !== SUPREME_CREATOR_BANNER_ID ||
                    hasSupremeCreatorBannerAccess(member.roblox_id, member.rank, member.nick));
                const slotCosmetics = readSlotCosmetics(member.extra_data, s.slot);
                return (
                  <li
                    key={s.slot}
                    className={`rounded-lg border px-3 py-2.5 text-xs ${
                      s.slot === activeSlot
                        ? "border-primary/60 bg-primary/10"
                        : "border-border bg-background/60"
                    }`}
                  >
                    {canShowSlotBanner ? (
                      <ProfileBanner
                        bannerId={s.banner}
                        slotTitle={s.title}
                        compact
                        className="mb-2"
                      />
                    ) : null}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold">
                        Slot {s.slot}: {visibleRankLabel(s.rank, me.profile.roblox_id, isSelf)}
                      </span>
                      <div className="flex flex-wrap items-center gap-1">
                        <DivisionBadge code={slotCosmetics.specialDivision ?? s.division} />
                        <TagBadge
                          tag={
                            s.tag && isCreatorExclusiveCosmetic(s.tag) && !memberIsCreator
                              ? null
                              : s.tag
                          }
                        />
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}

        <div className="mt-4 border-t border-border pt-4">
          <h2 className="flex items-center gap-1.5 font-display text-sm font-bold uppercase tracking-wider text-muted-foreground">
            <Award className="size-4 text-primary" /> Medalhas e Condecorações
          </h2>
          {medals.length === 0 ? (
            <p className="mt-2 text-xs text-muted-foreground">Nenhuma medalha registrada ainda.</p>
          ) : (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {medals.map((medal) => (
                <span
                  key={medal}
                  className="inline-flex items-center gap-1 rounded-md border border-primary/40 bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary"
                >
                  🏅 {medal}
                </span>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Visualizador Interativo 3D */}
      <Dialog
        open={viewer3d.open}
        onOpenChange={(open) => setViewer3d((prev) => ({ ...prev, open }))}
      >
        <DialogContent className="max-w-md rounded-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 font-display text-xl uppercase tracking-wide">
              <Box className="size-5 text-primary" /> Visualização 3D · @{member.nick}
            </DialogTitle>
            <DialogDescription>
              Gire ou ajuste o zoom do avatar 3D completo em alta definição.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="relative grid h-72 place-items-center overflow-hidden rounded-xl border border-border bg-gradient-to-b from-primary/10 via-background to-background">
              {viewer3d.loading ? (
                <p className="text-xs font-semibold text-muted-foreground">
                  Carregando modelo 3D via RoProxy...
                </p>
              ) : (
                <div
                  className="transition-transform duration-300 ease-out"
                  style={{
                    transform: `perspective(700px) rotateY(${viewer3d.angleDeg}deg) scale(${viewer3d.zoom})`,
                  }}
                >
                  {viewer3d.imageUrl ? (
                    <img
                      src={viewer3d.imageUrl}
                      alt={`Avatar 3D de ${member.nick}`}
                      loading="lazy"
                      decoding="async"
                      className="h-60 w-60 object-contain drop-shadow-[0_12px_24px_rgba(0,0,0,0.65)]"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <MemberAvatar
                      robloxId={member.roblox_id}
                      avatarDataUrl={simMember?.avatarDataUrl ?? null}
                      frame={safeFrame}
                      className="size-48"
                    />
                  )}
                </div>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setViewer3d((p) => ({ ...p, angleDeg: p.angleDeg - 30 }))}
                >
                  ↺ Girar Esq.
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setViewer3d((p) => ({ ...p, angleDeg: p.angleDeg + 30 }))}
                >
                  Girar Dir. ↻
                </Button>
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setViewer3d((p) => ({
                      ...p,
                      zoom: Math.max(0.8, Number((p.zoom - 0.15).toFixed(2))),
                    }))
                  }
                >
                  -
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setViewer3d((p) => ({
                      ...p,
                      zoom: Math.min(1.6, Number((p.zoom + 0.15).toFixed(2))),
                    }))
                  }
                >
                  +
                </Button>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
