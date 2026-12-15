import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Award, Coins, Crown, Flame, Medal, Target, Trophy } from "lucide-react";

import {
  buildHybridDirectory,
  directoryQuery,
  mapEventQuery,
  meQuery,
  type DirectoryMember,
  type Me,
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
import { getSimulatedArmySnapshot, type SimulatedMemberRecord } from "@/lib/simulated-army";
import {
  DEFAULT_CACHE_TTL_MS,
  ttlCacheGet,
  ttlCacheGetStale,
  ttlCacheSet,
} from "@/lib/performance";
import { fetchBatchRobloxAvatars, readCachedBatchAvatars } from "@/lib/roblox-batch-avatars";
import { isBannedAvatarUrl } from "@/lib/roblox-avatar-filter";
import { PageHeader } from "@/components/brand";
import { DivisionBadge, StudioRankChip } from "@/components/division-badge";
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

const TOP_RANKING_LIMIT = 20;
const RANKING_CACHE_PREFIX = "ranking_top20_5m_v1";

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

type CandidateMetric = {
  s1: number;
  s2: number;
  s3: number;
  medalsCount: number;
  rankScore: number;
  coinsNum: number;
  coinsText: string;
  missionsScore: number;
  isCreator: boolean;
  isSim: boolean;
  source: DirectoryMember | SimulatedMemberRecord;
};

function rankingCacheKey(tab: RankingCategory, simEnabled: boolean, meId: string): string {
  return `${RANKING_CACHE_PREFIX}:${tab}:${simEnabled ? "1" : "0"}:${meId || "anon"}`;
}

export const Route = createFileRoute("/_authenticated/ranking")({
  head: () => ({
    meta: [
      { title: "Ranking & Pódio ao Vivo — EB Perfil" },
      {
        name: "description",
        content:
          "Top 20 de patentes, Emperor Coins e militares mais ativos em missões do EB Emperor.",
      },
      { property: "og:title", content: "Ranking & Pódio ao Vivo — EB Perfil" },
      { property: "og:type", content: "website" },
    ],
  }),
  loader: ({ context }) => {
    void context.queryClient.prefetchQuery(meQuery);
    void context.queryClient.prefetchQuery(mapEventQuery);
    // Só atualiza o diretório em segundo plano se o cache local de 5 minutos expirou
    const hasFreshRanking =
      ttlCacheGet<RankedEntry[]>(rankingCacheKey("patentes", true, "anon")) !== null ||
      ttlCacheGet<RankedEntry[]>("ranking_top20_any_5m") !== null;
    if (!hasFreshRanking) {
      void context.queryClient.prefetchQuery({
        ...directoryQuery,
        staleTime: DEFAULT_CACHE_TTL_MS,
      });
    }
  },
  component: RankingPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function computeRankNumericScore(rank: string, isCreator: boolean): number {
  if (isCreator) return 10_000;
  const info = rankInfo(rank);
  const idx = RANK_NAMES.indexOf(normalizeRankName(rank));
  const numericRank = idx >= 0 ? idx + 1 : Math.max(1, info.level ?? 5);
  return Math.max(1, numericRank) * 100;
}

function compareCandidateDesc(a: CandidateMetric, b: CandidateMetric): number {
  return b.s1 - a.s1 || b.s2 - a.s2 || b.s3 - a.s3;
}

function insertIntoTop20(top: CandidateMetric[], candidate: CandidateMetric): void {
  if (top.length === TOP_RANKING_LIMIT) {
    const worst = top[TOP_RANKING_LIMIT - 1]!;
    if (compareCandidateDesc(candidate, worst) >= 0) {
      return;
    }
  }
  let insertAt = top.length;
  for (let i = 0; i < top.length; i++) {
    if (compareCandidateDesc(candidate, top[i]!) < 0) {
      insertAt = i;
      break;
    }
  }
  top.splice(insertAt, 0, candidate);
  if (top.length > TOP_RANKING_LIMIT) {
    top.pop();
  }
}

/**
 * Seleciona e ordena EXCLUSIVAMENTE o Top 20 usando buffer parcial O(N),
 * sem nunca alocar nem ordenar 6.000+ objetos completos no celular.
 */
function selectTop20Ranking(
  tab: RankingCategory,
  realMembers: readonly DirectoryMember[],
  simulatedMembers: readonly SimulatedMemberRecord[],
  me: Me | undefined,
): RankedEntry[] {
  const seenIds = new Set<string>();
  const top: CandidateMetric[] = [];
  const meId = me?.id ?? "";

  const considerMember = (m: DirectoryMember | SimulatedMemberRecord, isSim: boolean): void => {
    if (seenIds.has(m.id)) return;
    seenIds.add(m.id);

    const isCreator =
      hasCreatorPrismaticAccess(m.roblox_id, m.rank, m.nick) ||
      isCreatorIdentity(m.roblox_id, m.nick, m.rank);
    const medals = readMedalsFromExtra(m.extra_data);
    const medalsCount = medals.length;
    const rankScore = computeRankNumericScore(m.rank, isCreator);

    let coinsNum = 0;
    let coinsText = "";
    if (me && m.id === meId) {
      const myBig = getProfileBigCoins(me.profile);
      coinsNum = Number(myBig > 9_007_199_254_740_991n ? 9_007_199_254_740_991n : myBig);
      coinsText =
        myBig > 999_999_999n ? formatBigCoinsFull(myBig) : `${formatCompactCoins(coinsNum)} coins`;
    } else if (isSim) {
      coinsNum = (m as SimulatedMemberRecord).coins ?? 500;
      coinsText = `${formatCompactCoins(coinsNum)} coins`;
    } else if (isCreator) {
      coinsNum = 9_999_999_999;
      coinsText = "∞ Creator Coins";
    } else {
      coinsNum = rankScore * 12 + medalsCount * 450;
      coinsText = `${formatCompactCoins(coinsNum)} pts`;
    }

    const extra = parseExtraData(m.extra_data);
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
        (me && m.id === meId ? me.attendanceCount * 12 : 0);

    const missionsScore = medalsCount * 20 + missionBonus + (isCreator ? 500 : 0);

    const s1 = tab === "patentes" ? rankScore : tab === "moedas" ? coinsNum : missionsScore;
    const s2 = tab === "patentes" ? medalsCount : tab === "moedas" ? rankScore : medalsCount;
    const s3 = tab === "patentes" ? missionsScore : tab === "moedas" ? medalsCount : rankScore;

    if (top.length === TOP_RANKING_LIMIT) {
      const worst = top[TOP_RANKING_LIMIT - 1]!;
      if (s1 < worst.s1) return;
      if (s1 === worst.s1 && s2 < worst.s2) return;
      if (s1 === worst.s1 && s2 === worst.s2 && s3 <= worst.s3) return;
    }

    insertIntoTop20(top, {
      s1,
      s2,
      s3,
      medalsCount,
      rankScore,
      coinsNum,
      coinsText,
      missionsScore,
      isCreator,
      isSim,
      source: m,
    });
  };

  for (const rm of realMembers) {
    considerMember(rm, false);
  }
  for (const sm of simulatedMembers) {
    considerMember(sm, true);
  }

  return top.map((item): RankedEntry => {
    const m = item.source;
    const extra = parseExtraData(m.extra_data);
    const simRecord = item.isSim ? (m as SimulatedMemberRecord) : null;
    const safeFrame =
      m.equipped_frame && isCreatorExclusiveCosmetic(m.equipped_frame) && !item.isCreator
        ? null
        : m.equipped_frame;
    const safeTag =
      m.equipped_tag && isCreatorExclusiveCosmetic(m.equipped_tag) && !item.isCreator
        ? null
        : m.equipped_tag;
    const safeNickEffect =
      extra.equipped_nick_effect &&
      isCreatorExclusiveCosmetic(extra.equipped_nick_effect) &&
      !item.isCreator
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
      isCreator: item.isCreator,
      isSimulated: item.isSim,
      medalsCount: item.medalsCount,
      rankScore: item.rankScore,
      coinsScore: item.coinsNum,
      coinsDisplay: item.coinsText,
      missionsScore: item.missionsScore,
    };
  });
}

const PodiumCard = memo(function PodiumCard({
  place,
  entry,
  avatarUrl,
  metricLabel,
  meRobloxId,
  meId,
}: {
  place: 1 | 2 | 3;
  entry: RankedEntry;
  avatarUrl: string | null;
  metricLabel: string;
  meRobloxId: number | null;
  meId: string;
}) {
  const crownColors =
    place === 1
      ? "border-amber-400/80 bg-gradient-to-b from-amber-500/20 via-card to-card"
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
      className={`flex touch-manipulation flex-col justify-between gap-2.5 rounded-2xl border p-4 transition-colors hover:border-primary/60 ${crownColors}`}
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
        <ProfileBanner bannerId={entry.equippedBanner} compact lite className="mt-1" />
      ) : null}

      <div className="flex items-center gap-3">
        <MemberAvatar
          robloxId={entry.robloxId}
          avatarDataUrl={avatarUrl}
          uniqueSeed={place}
          frame={entry.equippedFrame}
          className={place === 1 ? "size-16" : "size-14"}
          lite
          disableIndividualFetch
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
        <TagBadge tag={entry.equippedTag} lite />
      </div>
    </Link>
  );
});

const RankingRowCard = memo(function RankingRowCard({
  pos,
  entry,
  avatarUrl,
  metricLabel,
  meRobloxId,
  meId,
}: {
  pos: number;
  entry: RankedEntry;
  avatarUrl: string | null;
  metricLabel: string;
  meRobloxId: number | null;
  meId: string;
}) {
  const rankLabel = visibleRankLabel(entry.rank, meRobloxId, entry.id === meId);
  const highRank = isHighOrSpecialRank(entry.rank);
  const canShowBanner =
    Boolean(entry.equippedBanner) &&
    (entry.equippedBanner !== SUPREME_CREATOR_BANNER_ID ||
      hasSupremeCreatorBannerAccess(entry.robloxId, entry.rank, entry.nick));

  return (
    <li>
      <Link
        to="/militares/$id"
        params={{ id: entry.id }}
        className="block touch-manipulation rounded-xl border border-border bg-card p-3 transition-colors hover:border-primary/50"
      >
        {canShowBanner ? (
          <ProfileBanner bannerId={entry.equippedBanner} compact lite className="mb-2" />
        ) : null}
        <div className="flex flex-wrap items-center gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-border bg-background/80 font-display text-sm font-bold text-primary">
            #{pos}
          </span>
          <MemberAvatar
            robloxId={entry.robloxId}
            avatarDataUrl={avatarUrl}
            uniqueSeed={pos}
            frame={entry.equippedFrame}
            lite
            disableIndividualFetch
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
              <TagBadge tag={entry.equippedTag} lite />
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              {rankInfo(entry.rank).studioItem ? (
                <StudioRankChip rank={entry.rank} />
              ) : (
                <span className="text-xs font-semibold text-primary">
                  🎖️ <span className={highRank ? "font-bold" : ""}>{rankLabel}</span>
                </span>
              )}
              <DivisionBadge code={entry.division} />
            </div>
          </div>
          <span className="shrink-0 rounded-lg border border-primary/35 bg-primary/10 px-2.5 py-1 text-xs font-bold text-primary">
            {metricLabel}
          </span>
        </div>
      </Link>
    </li>
  );
});

function RankingPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<RankingCategory>("patentes");
  const { data: me } = useQuery(meQuery);
  const { data: mapEvent } = useQuery(mapEventQuery);

  const meId = me?.id ?? "";
  const meRobloxId = me?.profile.roblox_id ?? null;
  const simEnabled = me?.globalConfig?.simulatedOnlineEnabled !== false;
  const themeKey = mapEvent?.themeKey ?? "nova_temporada";
  const cacheKey = rankingCacheKey(tab, simEnabled, meId);

  const hasFreshTabCache = ttlCacheGet<RankedEntry[]>(cacheKey) !== null;
  const { data: realMembersData } = useQuery({
    ...directoryQuery,
    staleTime: DEFAULT_CACHE_TTL_MS,
    refetchOnMount: !hasFreshTabCache,
  });

  const [batchAvatars, setBatchAvatars] = useState<Record<number, string>>({});
  const lastBatchKeyRef = useRef("");

  // Passo 1 (0ms): Lê o Top 20 já salvo no localStorage (5 min) sem tela bloqueante
  const staleOrCachedTop20 = useMemo(() => ttlCacheGetStale<RankedEntry[]>(cacheKey), [cacheKey]);

  const realMembers = realMembersData ?? buildHybridDirectory([]);
  const shouldUseLiveData = Boolean(realMembersData) || staleOrCachedTop20 === null;

  const computedTop20 = useMemo<RankedEntry[]>(() => {
    if (!shouldUseLiveData && staleOrCachedTop20) {
      return staleOrCachedTop20;
    }
    const simulatedMembers = getSimulatedArmySnapshot({
      enabled: simEnabled,
      activeEventTheme: themeKey,
      excludeNicks: realMembers.map((m) => m.nick),
    });
    return selectTop20Ranking(tab, realMembers, simulatedMembers, me);
  }, [shouldUseLiveData, staleOrCachedTop20, simEnabled, themeKey, realMembers, tab, me]);

  const top20 = useMemo(
    () => (computedTop20.length > 0 ? computedTop20 : (staleOrCachedTop20 ?? [])),
    [computedTop20, staleOrCachedTop20],
  );

  // Persiste Top 20 no localStorage por 5 minutos
  useEffect(() => {
    if (computedTop20.length > 0) {
      ttlCacheSet(cacheKey, computedTop20, DEFAULT_CACHE_TTL_MS);
      ttlCacheSet("ranking_top20_any_5m", computedTop20, DEFAULT_CACHE_TTL_MS);
    }
  }, [cacheKey, computedTop20]);

  // Busca avatares em LOTE ÚNICO apenas para os IDs reais visíveis no Top 20
  const visibleRealIds = useMemo(() => {
    const ids: number[] = [];
    const seen = new Set<number>();
    for (const entry of top20) {
      const uid = entry.robloxId;
      if (!uid || seen.has(uid)) continue;
      if (entry.isSimulated) continue;
      if (entry.avatarDataUrl && !isBannedAvatarUrl(entry.avatarDataUrl)) continue;
      seen.add(uid);
      ids.push(uid);
    }
    return ids;
  }, [top20]);

  useEffect(() => {
    if (visibleRealIds.length === 0) return;
    const syncHits = readCachedBatchAvatars(visibleRealIds);
    const missing = visibleRealIds.filter((id) => !syncHits[id]);

    if (Object.keys(syncHits).length > 0) {
      setBatchAvatars((prev) => {
        let changed = false;
        for (const [k, v] of Object.entries(syncHits)) {
          if (prev[Number(k)] !== v) {
            changed = true;
            break;
          }
        }
        return changed ? { ...prev, ...syncHits } : prev;
      });
    }

    if (missing.length === 0) return;
    const batchKey = missing.slice(0, TOP_RANKING_LIMIT).join(",");
    if (lastBatchKeyRef.current === batchKey) return;
    lastBatchKeyRef.current = batchKey;

    const controller = new AbortController();
    let active = true;

    void fetchBatchRobloxAvatars(missing.slice(0, TOP_RANKING_LIMIT), {
      queryClient,
      signal: controller.signal,
    }).then((resolved) => {
      if (!active || controller.signal.aborted) return;
      if (Object.keys(resolved).length > 0) {
        setBatchAvatars((prev) => ({ ...prev, ...resolved }));
      }
    });

    return () => {
      active = false;
      controller.abort();
    };
  }, [visibleRealIds, queryClient]);

  const top3 = top20.slice(0, 3);
  const restList = top20.slice(3, TOP_RANKING_LIMIT);

  const resolveAvatar = useCallback(
    (entry: RankedEntry): string | null => {
      if (entry.robloxId && batchAvatars[entry.robloxId]) {
        return batchAvatars[entry.robloxId] ?? entry.avatarDataUrl;
      }
      return entry.avatarDataUrl;
    },
    [batchAvatars],
  );

  const formatMetric = useCallback(
    (entry: RankedEntry): string => {
      if (tab === "patentes") {
        return `${visibleRankLabel(entry.rank, meRobloxId, entry.id === meId)} · ${entry.medalsCount} medalhas`;
      }
      if (tab === "moedas") {
        return `🪙 ${entry.coinsDisplay}`;
      }
      return `🎯 ${entry.missionsScore} pts de missão`;
    },
    [tab, meRobloxId, meId],
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="🏆 Ranking & Pódio ao Vivo"
        subtitle="Top 20 militares em Patente, Emperor Coins e Atividade em Missões."
      />

      <Tabs value={tab} onValueChange={(v) => setTab(v as RankingCategory)}>
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="patentes" className="touch-manipulation gap-1.5 text-xs font-bold">
            <Award className="size-3.5 text-amber-400" /> Top Patentes
          </TabsTrigger>
          <TabsTrigger value="moedas" className="touch-manipulation gap-1.5 text-xs font-bold">
            <Coins className="size-3.5 text-yellow-400" /> Top Moedas
          </TabsTrigger>
          <TabsTrigger value="missoes" className="touch-manipulation gap-1.5 text-xs font-bold">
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
                avatarUrl={resolveAvatar(entry)}
                metricLabel={formatMetric(entry)}
                meRobloxId={meRobloxId}
                meId={meId}
              />
            ))}
          </section>

          {/* Classificação Geral Top 20 */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-display text-lg font-bold uppercase tracking-wide">
                <Trophy className="size-4 text-primary" /> Top {top20.length} Classificação Geral
              </h2>
              <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                <Flame className="size-3.5 text-amber-400" /> Cache instantâneo · Top 20
              </span>
            </div>

            <ul className="space-y-2.5">
              {restList.map((entry, idx) => (
                <RankingRowCard
                  key={entry.id}
                  pos={idx + 4}
                  entry={entry}
                  avatarUrl={resolveAvatar(entry)}
                  metricLabel={formatMetric(entry)}
                  meRobloxId={meRobloxId}
                  meId={meId}
                />
              ))}
            </ul>
          </section>
        </TabsContent>
      </Tabs>
    </div>
  );
}
