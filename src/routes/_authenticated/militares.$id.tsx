import { useState } from "react";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Activity, ArrowLeft, Award, Layers, Shield, Swords, Trophy } from "lucide-react";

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
import { formatDate } from "@/lib/format";
import { getSimulatedMemberById } from "@/lib/simulated-army";
import { pushLiveNotification } from "@/lib/notifications";
import {
  SUPREME_CREATOR_BANNER_ID,
  hasCreatorPrismaticAccess,
  hasSupremeCreatorBannerAccess,
  isCreatorExclusiveCosmetic,
} from "@/lib/shop";
import {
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

// Ficha de outro militar: somente leitura, sem moedas, giros, pedidos ou botões de edição.
function FichaPage() {
  const { id } = Route.useParams();
  const { data: members } = useSuspenseQuery(directoryQuery);
  const { data: me } = useSuspenseQuery(meQuery);
  const [duelResult, setDuelResult] = useState<DuelOutcome | null>(null);

  const simEnabled = me.globalConfig?.simulatedOnlineEnabled !== false;
  const realMember = members.find((m) => m.id === id);
  const simMember = !realMember && simEnabled ? getSimulatedMemberById(id) : null;
  const member = realMember ?? simMember;
  if (!member) return <EmptyState>Militar não encontrado.</EmptyState>;

  const isSelf = member.id === me.id;
  const visibleRank = visibleRankLabel(member.rank, me.profile.roblox_id, isSelf);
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
      title: won ? "⚔️ Vitória no Duelo 1v1!" : "🛡️ Duelo 1v1 Concluído",
      message: summary,
      showToast: true,
    });
  }

  const rows: [string, string][] = [
    ["Nick do Roblox", `@${member.nick}`],
    [`Patente Ativa (Slot ${activeSlot})`, visibleRank],
    ["Status de Treino", `${status?.emoji ?? "🎖️"} ${status?.label ?? "Pronto"}`],
    ["Divisão", divisionInfo(member.division)?.name ?? "Sem divisão"],
    ["Cargo no grupo", member.group_role ?? "Fora do grupo"],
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
          <MemberAvatar
            robloxId={member.roblox_id}
            avatarDataUrl={simMember?.avatarDataUrl ?? null}
            frame={safeFrame}
            className="size-24 sm:size-28"
          />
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
              <span className="break-all">@{member.nick}</span>
              {isCreatorIdentity(member.roblox_id, member.nick, member.rank) ? (
                <CreatorVerifiedBadge />
              ) : null}
              {simMember ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                  <span className="size-1.5 rounded-full bg-emerald-400" />
                  Online 24/7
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
    </>
  );
}
