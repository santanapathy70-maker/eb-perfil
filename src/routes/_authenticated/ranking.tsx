import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { Award, Coins, Crown, Flame, Medal, Target, Trophy } from "lucide-react";

import {
  buildHybridDirectory,
  directoryQuery,
  mapEventQuery,
  meQuery,
  type DirectoryMember,
} from "@/lib/queries";
import { parseExtraData } from "@/lib/app-types";
import { formatBigCoinsFull, formatCompactCoins, getProfileBigCoins } from "@/lib/format";
import {
  RANK_NAMES,
  isHighOrSpecialRank,
  normalizeRankName,
  rankInfo,
  readMedalsFromExtra,
  visibleRankLabel,
} from "@/lib/ranks";
import {
  SUPREME_CREATOR_BANNER_ID,
  hasCreatorPrismaticAccess,
  hasSupremeCreatorBannerAccess,
  isCreatorExclusiveCosmetic,
} from "@/lib/shop";
import {
  getSimulatedArmySnapshot,
  hydrateLiveRobloxAvatars,
  type SimulatedMemberRecord,
} from "@/lib/simulated-army";
import { DEFAULT_LIST_PAGE_SIZE } from "@/lib/performance";
import { PageHeader } from "@/components/brand";
import { DivisionBadge, StudioRankChip } from "@/components/division-badge";
import { LoadMoreBar } from "@/components/load-more-bar";
import {
  CreatorVerifiedBadge,
  MemberAvatar,
  NickDisplay,
  TagBadge,
  isCreatorIdentity,
} from "@/components/member-avatar";
import { ProfileBanner } from "@/components/profile-banner";
import { RouteError, RouteNotFound } from "@/components/states";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export const Route = createFileRoute("/_authenticated/ranking")({
  head: () => ({
    meta: [
      { title: "Ranking & Pódio ao Vivo — EB Perfil" },
      {
        name: "description",
        content:
          "Ranking em tempo real de patentes, Emperor Coins e militares mais ativos em missões.",
      },
      { property: "og:title", content: "Ranking & Pódio ao Vivo — EB Perfil" },
      { property: "og:type", content: "website" },
    ],
  }),
  loader: async ({ context }) => {
    try {
      await Promise.allSettled([
        context.queryClient.ensureQueryData(directoryQuery),
        context.queryClient.ensureQueryData(meQuery),
        context.queryClient.ensureQueryData(mapEventQuery),
      ]);
    } catch {
      // contingência resiliente
    }
  },
  component: RankingPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

type RankingCategory = "patentes" | "moedas" | "missoes";

type RankedEntry = {
  id: string;
  nick: string;
  warName: string;
  rank: string;
  division: string | null;
  robloxId: number | null;
  avatarDataUrl: string | null;
  equippedFrame: string | null;
  equippedTag: string | null;
  equippedBanner: string | null;
  equippedNickEffect: string | null;
  nickPalette: ReturnType<typeof parseExtraData>["nick_palette"];
  isCreator: boolean;
  isSimulated: boolean;
  medalsCount: number;
  rankScore: number;
  coinsScore: number;
  coinsDisplay: string;
  missionsScore: number;
};

function computeRankNumericScore(rank: string, isCreator: boolean): number {
  if (isCreator) return 10_000;
  const info = rankInfo(rank);
  const idx = RANK_NAMES.indexOf(normalizeRankName(rank));
  const numericRank = idx >= 0 ? idx + 1 : Math.max(1, info.level ?? 5);
  return Math.max(1, numericRank) * 100;
}

function PodiumCard({
  place,
  entry,
  metricLabel,
  meRobloxId,
  meId,
}: {
  place: 1 | 2 | 3;
  entry: RankedEntry;
  metricLabel: string;
  meRobloxId: number | null;
  meId: string;
}) {
  const crownColors =
    place === 1
      ? "border-amber-400/80 bg-gradient-to-b from-amber-500/20 via-card to-card shadow-[0_0_24px_rgba(250,204,21,0.2)]"
      : place === 2
        ? "border-slate-300/60 bg-gradient-to-b from-slate-400/15 via-card to-card"
        : "border-orange-500/60 bg-gradient-to-b from-orange-500/15 via-card to-card";

  const crownBadge = place === 1 ? "👑 1º LUGAR" : place === 2 ? "🥈 2º LUGAR" : "🥉 3º LUGAR";
  const rankLabel = visibleRankLabel(entry.rank, meRobloxId, entry.id === meId);
  const canShowBanner =
    Boolean(entry.equippedBanner) &&
    (entry.equippedBanner !== SUPREME_CREATOR_BANNER_ID ||
      hasSupremeCreatorBannerAccess(entry.robloxId, entry.rank, entry.nick));

  return (
    <Link
      to="/militares/$id"
      params={{ id: entry.id }}
      className={`flex flex-col justify-between gap-2.5 rounded-2xl border p-4 transition-transform hover:-translate-y-0.5 ${crownColors}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 rounded-full border border-current/30 bg-background/80 px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
          {place === 1 ? (
            <Crown className="size-3.5 text-amber-400" />
          ) : (
            <Medal className="size-3.5" />
          )}
          {crownBadge}
        </span>
        {entry.isSimulated ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
            <span className="size-1.5 rounded-full bg-emerald-400" />
            Online
          </span>
        ) : null}
      </div>

      {canShowBanner ? (
        <ProfileBanner bannerId={entry.equippedBanner} compact className="mt-1" />
      ) : null}

      <div className="flex items-center gap-3">
        <MemberAvatar
          robloxId={entry.robloxId}
          avatarDataUrl={entry.avatarDataUrl}
          frame={entry.equippedFrame}
          className={place === 1 ? "size-16" : "size-14"}
        />
        <div className="min-w-0 flex-1">
          <p className="font-display text-lg font-bold leading-snug break-words">
            <NickDisplay
              name={entry.warName}
              effectId={entry.equippedNickEffect}
              customPalette={entry.nickPalette ?? null}
              allowCreatorPrismatic={entry.isCreator}
              showCreatorBadge={entry.isCreator}
            />
          </p>
          <p className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
            <span>@{entry.nick}</span>
            {entry.isCreator ? <CreatorVerifiedBadge compact /> : null}
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-1">
            {rankInfo(entry.rank).studioItem ? (
              <StudioRankChip rank={entry.rank} />
            ) : (
              <span className="rounded bg-primary/15 px-1.5 py-0.5 text-[11px] font-bold text-primary">
                🎖️ {rankLabel}
              </span>
            )}
            <DivisionBadge code={entry.division} />
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between border-t border-border/60 pt-2 text-xs">
        <span className="font-bold text-primary">{metricLabel}</span>
        <TagBadge tag={entry.equippedTag} />
      </div>
    </Link>
  );
}

function RankingPage() {
  const { data: realMembersData } = useQuery(directoryQuery);
  const { data: me } = useSuspenseQuery(meQuery);
  const { data: mapEvent } = useSuspenseQuery(mapEventQuery);
  const [tab, setTab] = useState<RankingCategory>("patentes");
  const [visibleRestCount, setVisibleRestCount] = useState(DEFAULT_LIST_PAGE_SIZE);
  const [livePoolNonce, setLivePoolNonce] = useState(0);

  useEffect(() => {
    let active = true;
    void hydrateLiveRobloxAvatars().then(() => {
      if (active) setLivePoolNonce((n) => n + 1);
    });
    return () => {
      active = false;
    };
  }, []);

  const realMembers = realMembersData ?? buildHybridDirectory([]);
  const simEnabled = me.globalConfig?.simulatedOnlineEnabled !== false;
  const simulatedMembers = useMemo(() => {
    void livePoolNonce;
    return getSimulatedArmySnapshot({
      enabled: simEnabled,
      activeEventTheme: mapEvent.themeKey,
      excludeNicks: realMembers.map((m) => m.nick),
    });
  }, [simEnabled, mapEvent.themeKey, realMembers, livePoolNonce]);

  const entries = useMemo<RankedEntry[]>(() => {
    const mapEntry = (m: DirectoryMember | SimulatedMemberRecord, isSim: boolean): RankedEntry => {
      const extra = parseExtraData(m.extra_data);
      const isCreator =
        hasCreatorPrismaticAccess(m.roblox_id, m.rank, m.nick) ||
        isCreatorIdentity(m.roblox_id, m.nick, m.rank);
      const medals = readMedalsFromExtra(m.extra_data);
      const rankScore = computeRankNumericScore(m.rank, isCreator);

      let coinsNum = 0;
      let coinsText = "";
      if (m.id === me.id) {
        const myBig = getProfileBigCoins(me.profile);
        coinsNum = Number(myBig > 9_007_199_254_740_991n ? 9_007_199_254_740_991n : myBig);
        coinsText =
          myBig > 999_999_999n
            ? formatBigCoinsFull(myBig)
            : `${formatCompactCoins(coinsNum)} coins`;
      } else if (isSim) {
        coinsNum = (m as SimulatedMemberRecord).coins ?? 500;
        coinsText = `${formatCompactCoins(coinsNum)} coins`;
      } else if (isCreator) {
        coinsNum = 9_999_999_999;
        coinsText = "∞ Creator Coins";
      } else {
        // Pontuação pública estimada para militares reais (sem expor saldo privado)
        coinsNum = rankScore * 12 + medals.length * 450;
        coinsText = `${formatCompactCoins(coinsNum)} pts`;
      }

      const simRecord = isSim ? (m as SimulatedMemberRecord) : null;
      const dailyClaimsCount = Object.values(extra.missions?.dailyClaimed ?? {}).reduce(
        (acc, list) => acc + (Array.isArray(list) ? list.length : 0),
        0,
      );
      const oneTimeClaimsCount = extra.missions?.oneTimeClaimed?.length ?? 0;
      const missionBonus = simRecord
        ? (simRecord.dailyAction === "event_mission" || simRecord.dailyAction === "military_mission"
            ? 25
            : 10) + Math.floor((simRecord.coinsEarnedToday ?? 100) / 10)
        : (oneTimeClaimsCount + dailyClaimsCount) * 15 +
          (m.id === me.id ? me.attendanceCount * 12 : 0);

      const missionsScore = medals.length * 20 + missionBonus + (isCreator ? 500 : 0);

      const safeFrame =
        m.equipped_frame && isCreatorExclusiveCosmetic(m.equipped_frame) && !isCreator
          ? null
          : m.equipped_frame;
      const safeTag =
        m.equipped_tag && isCreatorExclusiveCosmetic(m.equipped_tag) && !isCreator
          ? null
          : m.equipped_tag;
      const safeNickEffect =
        extra.equipped_nick_effect &&
        isCreatorExclusiveCosmetic(extra.equipped_nick_effect) &&
        !isCreator
          ? null
          : extra.equipped_nick_effect;

      return {
        id: m.id,
        nick: m.nick,
        warName: m.war_name ?? m.nick,
        rank: m.rank,
        division: m.division,
        robloxId: m.roblox_id,
        avatarDataUrl: simRecord?.avatarDataUrl ?? null,
        equippedFrame: safeFrame,
        equippedTag: safeTag,
        equippedBanner: extra.equipped_banner ?? null,
        equippedNickEffect: safeNickEffect ?? null,
        nickPalette: extra.nick_palette ?? null,
        isCreator,
        isSimulated: isSim,
        medalsCount: medals.length,
        rankScore,
        coinsScore: coinsNum,
        coinsDisplay: coinsText,
        missionsScore,
      };
    };

    const byId = new Map<string, RankedEntry>();
    for (const rm of realMembers) {
      byId.set(rm.id, mapEntry(rm, false));
    }
    for (const sm of simulatedMembers) {
      if (!byId.has(sm.id)) {
        byId.set(sm.id, mapEntry(sm, true));
      }
    }
    return Array.from(byId.values());
  }, [realMembers, simulatedMembers, me]);

  const sorted = useMemo(() => {
    const copy = [...entries];
    if (tab === "patentes") {
      copy.sort(
        (a, b) =>
          b.rankScore - a.rankScore ||
          b.medalsCount - a.medalsCount ||
          b.missionsScore - a.missionsScore,
      );
    } else if (tab === "moedas") {
      copy.sort(
        (a, b) =>
          b.coinsScore - a.coinsScore || b.rankScore - a.rankScore || b.medalsCount - a.medalsCount,
      );
    } else {
      copy.sort(
        (a, b) =>
          b.missionsScore - a.missionsScore ||
          b.medalsCount - a.medalsCount ||
          b.rankScore - a.rankScore,
      );
    }
    return copy;
  }, [entries, tab]);

  const top3 = sorted.slice(0, 3);
  const restTotal = Math.max(0, sorted.length - 3);
  const restList = sorted.slice(3, 3 + visibleRestCount);

  const formatMetric = (entry: RankedEntry): string => {
    if (tab === "patentes") {
      return `${visibleRankLabel(entry.rank, me.profile.roblox_id, entry.id === me.id)} · ${entry.medalsCount} medalhas`;
    }
    if (tab === "moedas") {
      return `🪙 ${entry.coinsDisplay}`;
    }
    return `🎯 ${entry.missionsScore} pts de missão`;
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="🏆 Ranking & Pódio ao Vivo"
        subtitle="Classificação em tempo real dos militares por Patente, Emperor Coins e Atividade em Missões."
      />

      <Tabs
        value={tab}
        onValueChange={(v) => {
          setTab(v as RankingCategory);
          setVisibleRestCount(DEFAULT_LIST_PAGE_SIZE);
        }}
      >
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="patentes" className="gap-1.5 text-xs font-bold">
            <Award className="size-3.5 text-amber-400" /> Top Patentes
          </TabsTrigger>
          <TabsTrigger value="moedas" className="gap-1.5 text-xs font-bold">
            <Coins className="size-3.5 text-yellow-400" /> Top Moedas
          </TabsTrigger>
          <TabsTrigger value="missoes" className="gap-1.5 text-xs font-bold">
            <Target className="size-3.5 text-emerald-400" /> Top Missões
          </TabsTrigger>
        </TabsList>

        <TabsContent value={tab} className="mt-4 space-y-5">
          {/* Pódio 1º, 2º e 3º */}
          <section className="grid gap-3 md:grid-cols-3">
            {top3.map((entry, idx) => (
              <PodiumCard
                key={entry.id}
                place={(idx + 1) as 1 | 2 | 3}
                entry={entry}
                metricLabel={formatMetric(entry)}
                meRobloxId={me.profile.roblox_id}
                meId={me.id}
              />
            ))}
          </section>

          {/* Classificação Geral */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-display text-lg font-bold uppercase tracking-wide">
                <Trophy className="size-4 text-primary" /> Classificação Geral ({sorted.length}{" "}
                militares)
              </h2>
              <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                <Flame className="size-3.5 text-amber-400" /> Atualizado ao vivo
              </span>
            </div>

            <ul className="space-y-2.5">
              {restList.map((entry, idx) => {
                const pos = idx + 4;
                const rankLabel = visibleRankLabel(
                  entry.rank,
                  me.profile.roblox_id,
                  entry.id === me.id,
                );
                const highRank = isHighOrSpecialRank(entry.rank);
                const canShowBanner =
                  Boolean(entry.equippedBanner) &&
                  (entry.equippedBanner !== SUPREME_CREATOR_BANNER_ID ||
                    hasSupremeCreatorBannerAccess(entry.robloxId, entry.rank, entry.nick));

                return (
                  <li key={entry.id}>
                    <Link
                      to="/militares/$id"
                      params={{ id: entry.id }}
                      className="block rounded-xl border border-border bg-card p-3 transition-colors hover:border-primary/50"
                    >
                      {canShowBanner ? (
                        <ProfileBanner bannerId={entry.equippedBanner} compact className="mb-2" />
                      ) : null}
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-border bg-background/80 font-display text-sm font-bold text-primary">
                          #{pos}
                        </span>
                        <MemberAvatar
                          robloxId={entry.robloxId}
                          avatarDataUrl={entry.avatarDataUrl}
                          frame={entry.equippedFrame}
                          className="size-12"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="font-semibold leading-snug break-words">
                              <NickDisplay
                                name={entry.warName}
                                effectId={entry.equippedNickEffect}
                                customPalette={entry.nickPalette ?? null}
                                allowCreatorPrismatic={entry.isCreator}
                                showCreatorBadge={entry.isCreator}
                              />
                            </p>
                            <span className="text-xs text-muted-foreground">@{entry.nick}</span>
                            <TagBadge tag={entry.equippedTag} />
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            {rankInfo(entry.rank).studioItem ? (
                              <StudioRankChip rank={entry.rank} />
                            ) : (
                              <span className="text-xs font-semibold text-primary">
                                🎖️{" "}
                                <span className={highRank ? "rank-shimmer" : ""}>{rankLabel}</span>
                              </span>
                            )}
                            <DivisionBadge code={entry.division} />
                          </div>
                        </div>
                        <span className="shrink-0 rounded-lg border border-primary/35 bg-primary/10 px-2.5 py-1 text-xs font-bold text-primary">
                          {formatMetric(entry)}
                        </span>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
            <LoadMoreBar
              shownCount={restList.length}
              totalCount={restTotal}
              step={DEFAULT_LIST_PAGE_SIZE}
              onLoadMore={() => setVisibleRestCount((c) => c + DEFAULT_LIST_PAGE_SIZE)}
              itemLabel="militares no ranking"
            />
          </section>
        </TabsContent>
      </Tabs>
    </div>
  );
}
