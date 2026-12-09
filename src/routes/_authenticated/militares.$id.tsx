import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowLeft, Award, Layers } from "lucide-react";

import { directoryQuery, meQuery } from "@/lib/queries";
import { divisionInfo } from "@/lib/divisions";
import { syncedDiscordRole } from "@/lib/discord";
import {
  TRAINING_STATUS_LABEL,
  isHighOrSpecialRank,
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

// Ficha de outro militar: somente leitura, sem moedas, giros, pedidos ou botões de edição.
function FichaPage() {
  const { id } = Route.useParams();
  const { data: members } = useSuspenseQuery(directoryQuery);
  const { data: me } = useSuspenseQuery(meQuery);
  const simEnabled = me.globalConfig?.simulatedOnlineEnabled !== false;
  const realMember = members.find((m) => m.id === id);
  const simMember = !realMember && simEnabled ? getSimulatedMemberById(id) : null;
  const member = realMember ?? simMember;
  if (!member) return <EmptyState>Militar não encontrado.</EmptyState>;

  const isSelf = member.id === me.id;
  const visibleRank = visibleRankLabel(member.rank, me.profile.roblox_id, isSelf);
  const extra = parseExtraData(member.extra_data);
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

  const rows: [string, string][] = [
    ["Nick do Roblox", `@${member.nick}`],
    [`Patente Ativa (Slot ${activeSlot})`, visibleRank],
    ["Status de Treino", `${status.emoji} ${status.label}`],
    ["Divisão", divisionInfo(member.division).name],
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
          />
          <div className="min-w-0">
            <p className="truncate font-display text-2xl font-bold leading-none tracking-wide">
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
            <p className="mt-1 flex items-center gap-1.5 truncate text-sm text-muted-foreground">
              <span className="truncate">@{member.nick}</span>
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
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <DivisionBadge code={member.division} />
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

        <dl className="mt-4 divide-y divide-border">
          {rows.map(([label, value]) => (
            <div
              key={label}
              className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-4 py-2.5 text-sm"
            >
              <dt className="text-muted-foreground">{label}</dt>
              <dd
                className={`min-w-0 truncate text-right font-semibold ${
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
