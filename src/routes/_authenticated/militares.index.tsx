import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, RefreshCw, Search, Shield, ShieldAlert, Users } from "lucide-react";

import {
  buildHybridDirectory,
  directoryQuery,
  mapEventQuery,
  meQuery,
  rpcCall,
  type DirectoryMember,
} from "@/lib/queries";
import { fetchRobloxGroupMembers } from "@/lib/roblox.functions";
import { matchesMember } from "@/lib/discord";
import { useAction } from "@/hooks/use-action";
import {
  TRAINING_STATUS_LABEL,
  isHighOrSpecialRank,
  rankInfo,
  readMedalsFromExtra,
  readSlotsFromExtra,
  syncTrainingStatusForRank,
  visibleRankLabel,
} from "@/lib/ranks";
import {
  SUPREME_CREATOR_BANNER_ID,
  hasCreatorPrismaticAccess,
  hasSupremeCreatorBannerAccess,
  isCreatorExclusiveCosmetic,
} from "@/lib/shop";
import { parseExtraData } from "@/lib/app-types";
import {
  createUniqueBotAvatarDataUrl,
  getSimulatedArmySnapshot,
  getTeamAccountsSnapshot,
  type MemberOnlineStatus,
  type SimulatedMemberRecord,
} from "@/lib/simulated-army";
import { useAutonomousSnapshot } from "@/lib/eb-autonomous-engine";
import {
  DEFAULT_CACHE_TTL_MS,
  ttlCacheGetStale,
  ttlCacheSet,
  useDebouncedValue,
  withAbortTimeout,
} from "@/lib/performance";
import {
  fetchBatchRobloxAvatars,
  readAllCachedBatchAvatars,
  readCachedBatchAvatars,
} from "@/lib/roblox-batch-avatars";
import { isBannedAvatarUrl } from "@/lib/roblox-avatar-filter";
import { DivisionBadge, StudioRankChip } from "@/components/division-badge";
import { ErrorBoundary } from "@/components/error-boundary";
import { LoadMoreBar } from "@/components/load-more-bar";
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
import { GROUP_ID, GROUP_NAME, PageHeader } from "@/components/brand";
import { EmptyState, RouteNotFound } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const PAGE_SIZE = 20;
const SWR_TIMEOUT_MS = 4_000;
const MILITARES_DIR_CACHE_KEY = "militares_directory_5m_v1";
const MILITARES_GROUP_CACHE_KEY = `militares_group_5m_${GROUP_ID}`;

type DirectoryFilterTab = "todos" | "militares" | "equipe";

export const Route = createFileRoute("/_authenticated/militares/")({
  validateSearch: (search: Record<string, unknown>) => ({
    q: typeof search["q"] === "string" ? search["q"] : "",
  }),
  head: () => ({
    meta: [
      { title: "Militares — EB Perfil" },
      {
        name: "description",
        content: "Busque militares do EB Emperor e veja patentes, divisões, treino e medalhas.",
      },
      { property: "og:title", content: "Militares — EB Perfil" },
      {
        property: "og:description",
        content: "Busque militares do EB Emperor e veja patentes, divisões, treino e medalhas.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context }) => {
    void context.queryClient.prefetchQuery(meQuery);
    void context.queryClient.prefetchQuery(mapEventQuery);
  },
  component: MilitaresPage,
  notFoundComponent: RouteNotFound,
});

type CombinedDirectoryEntry =
  | (DirectoryMember & {
      isSimulated: false;
      avatarDataUrl: string | null;
      isTeamAccount?: false;
      teamRole?: null;
      statusState?: MemberOnlineStatus;
    })
  | SimulatedMemberRecord;

function convertGroupItemsToDirectory(
  groupMem: Awaited<ReturnType<typeof fetchRobloxGroupMembers>>,
): DirectoryMember[] {
  if (!Array.isArray(groupMem) || groupMem.length === 0) return [];
  const nowIso = new Date().toISOString();
  return groupMem.slice(0, PAGE_SIZE).map((gm) => ({
    id: `rbx_grp_${gm.robloxId}`,
    nick: gm.nick,
    war_name: gm.displayName || gm.nick,
    display_name: gm.displayName || gm.nick,
    rank: gm.rank,
    rank_since: nowIso,
    division: null,
    group_role: gm.roleName,
    roblox_id: gm.robloxId,
    equipped_frame: null,
    equipped_tag: null,
    discord_username: null,
    created_at: nowIso,
    extra_data: {
      training_status: syncTrainingStatusForRank(gm.rank, gm.roleName),
      equipped_banner: null,
      medals: [],
      roproxy_avatar_url: gm.avatarUrl ?? null,
    },
  }));
}

function StatusPill({ status }: { status: MemberOnlineStatus }) {
  if (status === "playing") {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300">
        <span className="size-1.5 rounded-full bg-sky-400" />
        Jogando Agora
      </span>
    );
  }
  if (status === "resting") {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-zinc-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-400">
        <span className="size-1.5 rounded-full bg-zinc-500" />
        Offline (Descansando)
      </span>
    );
  }
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
      <span className="size-1.5 rounded-full bg-emerald-400" />
      Online
    </span>
  );
}

function MilitaresPage() {
  return (
    <ErrorBoundary moduleName="Militares">
      <MilitaresPageInner />
    </ErrorBoundary>
  );
}

function MilitaresPageInner() {
  const queryClient = useQueryClient();
  const { q = "" } = Route.useSearch();
  const safeQ = typeof q === "string" ? q : "";
  const navigate = Route.useNavigate();

  // Stale-While-Revalidate (0ms): carrega imediatamente o último snapshot salvo no localStorage
  const [cachedRealSnapshot, setCachedRealSnapshot] = useState<DirectoryMember[]>(
    () => ttlCacheGetStale<DirectoryMember[]>(MILITARES_DIR_CACHE_KEY) ?? buildHybridDirectory([]),
  );
  const [groupSyncMembers, setGroupSyncMembers] = useState<DirectoryMember[]>(
    () => ttlCacheGetStale<DirectoryMember[]>(MILITARES_GROUP_CACHE_KEY) ?? [],
  );
  const [batchAvatars, setBatchAvatars] = useState<Record<number, string>>(() =>
    readAllCachedBatchAvatars(),
  );

  const { data: me } = useQuery(meQuery);
  const { data: mapEvent } = useQuery(mapEventQuery);
  const {
    data: realMembersData,
    refetch,
    isFetching,
    isError,
  } = useQuery({
    ...directoryQuery,
    staleTime: DEFAULT_CACHE_TTL_MS,
    refetchOnMount: false,
  });

  const autoSnap = useAutonomousSnapshot();
  const [filterTab, setFilterTab] = useState<DirectoryFilterTab>("todos");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [searchInput, setSearchInput] = useState(safeQ);
  const debouncedQuery = useDebouncedValue(searchInput, 400);

  // useRef garante busca silenciosa apenas UMA vez ao abrir a aba (sem loops)
  const hasFetchedOnMountRef = useRef(false);
  const lastBatchKeyRef = useRef("");
  const manualRefreshControllerRef = useRef<AbortController | null>(null);
  const scrollSentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return () => {
      manualRefreshControllerRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    setSearchInput(safeQ);
  }, [safeQ]);

  useEffect(() => {
    const normalized = debouncedQuery ?? "";
    if (normalized !== safeQ) {
      void navigate({ to: ".", search: { q: normalized }, replace: true });
    }
  }, [debouncedQuery, safeQ, navigate]);

  // Persiste no localStorage sempre que chegam dados frescos sem apagar o que já estava na tela
  useEffect(() => {
    if (Array.isArray(realMembersData) && realMembersData.length > 0) {
      setCachedRealSnapshot(realMembersData);
      ttlCacheSet(MILITARES_DIR_CACHE_KEY, realMembersData, DEFAULT_CACHE_TTL_MS);
    }
  }, [realMembersData]);

  // Stale-While-Revalidate silencioso em segundo plano: executa UMA única vez ao abrir com AbortController de 4s
  useEffect(() => {
    if (hasFetchedOnMountRef.current) return;
    hasFetchedOnMountRef.current = true;

    let active = true;
    const controller = new AbortController();

    void Promise.allSettled([
      withAbortTimeout(
        async (timeoutSignal) => {
          if (controller.signal.aborted || timeoutSignal.aborted) return;
          const res = await refetch();
          if (
            active &&
            !controller.signal.aborted &&
            Array.isArray(res.data) &&
            res.data.length > 0
          ) {
            setCachedRealSnapshot(res.data);
            ttlCacheSet(MILITARES_DIR_CACHE_KEY, res.data, DEFAULT_CACHE_TTL_MS);
          }
        },
        SWR_TIMEOUT_MS,
        "Atualização silenciosa Militares",
      ),
      withAbortTimeout(
        async (timeoutSignal) => {
          if (controller.signal.aborted || timeoutSignal.aborted) return;
          const groupMem = await fetchRobloxGroupMembers();
          if (!active || controller.signal.aborted) return;
          const converted = convertGroupItemsToDirectory(groupMem);
          if (converted.length > 0) {
            ttlCacheSet(MILITARES_GROUP_CACHE_KEY, converted, DEFAULT_CACHE_TTL_MS);
            setGroupSyncMembers(converted);
          }
        },
        SWR_TIMEOUT_MS,
        "Membros do Grupo 739314350",
      ),
    ]);

    return () => {
      active = false;
      controller.abort();
    };
  }, [refetch]);

  const meId = me?.id ?? "";
  const meRobloxId = me?.profile.roblox_id ?? null;
  const viewerIsCreator = isCreatorIdentity(
    me?.profile.roblox_id,
    me?.profile.nick,
    me?.profile.rank,
  );
  const banAccountAction = useAction(
    (userId: string) => rpcCall("ban_app_account", { _user_id: userId }, "Erro ao banir conta."),
    { refresh: ["directory"], success: () => "Conta banida do aplicativo!" },
  );

  const handleBanAccount = useCallback(
    (id: string) => banAccountAction.mutate(id),
    [banAccountAction],
  );

  const handleManualRefresh = useCallback(() => {
    manualRefreshControllerRef.current?.abort();
    const controller = new AbortController();
    manualRefreshControllerRef.current = controller;
    void Promise.allSettled([
      withAbortTimeout(() => refetch(), SWR_TIMEOUT_MS, "Atualizar Militares"),
      withAbortTimeout(
        async (timeoutSignal) => {
          if (controller.signal.aborted || timeoutSignal.aborted) return;
          const groupMem = await fetchRobloxGroupMembers();
          if (controller.signal.aborted) return;
          const converted = convertGroupItemsToDirectory(groupMem);
          if (converted.length > 0) {
            ttlCacheSet(MILITARES_GROUP_CACHE_KEY, converted, DEFAULT_CACHE_TTL_MS);
            setGroupSyncMembers(converted);
          }
        },
        SWR_TIMEOUT_MS,
        "Grupo Roblox",
      ),
    ]);
  }, [refetch]);

  const realMembers =
    realMembersData && realMembersData.length > 0 ? realMembersData : cachedRealSnapshot;
  const simEnabled = me?.globalConfig?.simulatedOnlineEnabled !== false;
  const themeKey = mapEvent?.themeKey ?? "nova_temporada";

  const { simulatedMembers, teamMembers } = useMemo(() => {
    const excludeNicks = [
      ...realMembers.map((m) => m.nick),
      ...groupSyncMembers.map((m) => m.nick),
    ];
    return {
      simulatedMembers: getSimulatedArmySnapshot({
        enabled: simEnabled,
        activeEventTheme: themeKey,
        excludeNicks,
      }),
      teamMembers: getTeamAccountsSnapshot({
        enabled: simEnabled,
        activeEventTheme: themeKey,
      }),
    };
  }, [simEnabled, themeKey, realMembers, groupSyncMembers]);

  const combinedMembers = useMemo(() => {
    const byId = new Map<string, CombinedDirectoryEntry>();
    const byRoblox = new Map<number, CombinedDirectoryEntry>();

    if (filterTab !== "equipe") {
      for (const m of realMembers) {
        const entry: CombinedDirectoryEntry = {
          ...m,
          isSimulated: false as const,
          avatarDataUrl: null as string | null,
          isTeamAccount: false,
          teamRole: null,
          statusState: "online",
        };
        byId.set(m.id, entry);
        if (m.roblox_id) byRoblox.set(m.roblox_id, entry);
      }

      for (const gm of groupSyncMembers) {
        if (gm.roblox_id && !byRoblox.has(gm.roblox_id) && !byId.has(gm.id)) {
          const extraRec =
            gm.extra_data && typeof gm.extra_data === "object" && !Array.isArray(gm.extra_data)
              ? (gm.extra_data as Record<string, unknown>)
              : {};
          const roproxyUrl =
            typeof extraRec["roproxy_avatar_url"] === "string"
              ? extraRec["roproxy_avatar_url"]
              : null;
          const entry: CombinedDirectoryEntry = {
            ...gm,
            isSimulated: false as const,
            avatarDataUrl: roproxyUrl,
            isTeamAccount: false,
            teamRole: null,
            statusState: "online",
          };
          byId.set(gm.id, entry);
          if (gm.roblox_id) byRoblox.set(gm.roblox_id, entry);
        }
      }
    }

    if (filterTab === "todos" || filterTab === "equipe") {
      for (const tm of teamMembers) {
        if (!byId.has(tm.id)) {
          byId.set(tm.id, tm);
        }
      }
    }

    if (filterTab === "todos" || filterTab === "militares") {
      for (const sm of simulatedMembers) {
        if (!byId.has(sm.id)) {
          byId.set(sm.id, sm);
        }
      }
    }

    return Array.from(byId.values());
  }, [realMembers, groupSyncMembers, simulatedMembers, teamMembers, filterTab]);

  const found = useMemo(() => {
    const safeSearch = debouncedQuery ?? "";
    const query = safeSearch.trim().toLowerCase();
    if (!query) return combinedMembers;
    return combinedMembers.filter(
      (m) =>
        matchesMember(m, safeSearch) ||
        Boolean(m.teamRole && m.teamRole.toLowerCase().includes(query)),
    );
  }, [combinedMembers, debouncedQuery]);

  // Volta para os primeiros 20 apenas quando muda o filtro ou a busca
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [debouncedQuery, filterTab]);

  const rawShown = useMemo(() => found.slice(0, visibleCount), [found, visibleCount]);
  const hasMore = rawShown.length < found.length;

  // Scroll Infinito automático ao rolar para baixo + botão Ver mais
  useEffect(() => {
    if (!hasMore || typeof IntersectionObserver === "undefined") return;
    const target = scrollSentinelRef.current;
    if (!target) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisibleCount((c) => Math.min(found.length, c + PAGE_SIZE));
        }
      },
      { rootMargin: "240px" },
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, [hasMore, found.length]);

  // Busca avatares em lote único com AbortController de 4s para IDs visíveis sem cache
  const visibleRealIds = useMemo(() => {
    const ids: number[] = [];
    const seen = new Set<number>();
    for (const member of rawShown) {
      const uid = member.roblox_id;
      if (!uid || seen.has(uid)) continue;
      if (member.isSimulated) continue;
      if (member.avatarDataUrl && !isBannedAvatarUrl(member.avatarDataUrl)) continue;
      seen.add(uid);
      ids.push(uid);
    }
    return ids;
  }, [rawShown]);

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
    const batchKey = missing.slice(0, 20).join(",");
    if (lastBatchKeyRef.current === batchKey) return;
    lastBatchKeyRef.current = batchKey;

    const controller = new AbortController();
    let active = true;

    void fetchBatchRobloxAvatars(missing.slice(0, 20), {
      queryClient,
      signal: controller.signal,
      timeoutMs: SWR_TIMEOUT_MS,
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

  const shown = useMemo(() => {
    const usedUrls = new Set<string>();
    return rawShown.map((member, index): CombinedDirectoryEntry => {
      const batchUrl = member.roblox_id ? batchAvatars[member.roblox_id] : undefined;
      const candidate = batchUrl && !isBannedAvatarUrl(batchUrl) ? batchUrl : member.avatarDataUrl;
      const isCreator = isCreatorIdentity(member.roblox_id, member.nick, member.rank);

      if (isCreator) {
        if (candidate && !isBannedAvatarUrl(candidate)) {
          usedUrls.add(candidate);
          return member.avatarDataUrl === candidate
            ? member
            : { ...member, avatarDataUrl: candidate };
        }
        return member.isSimulated ? member : { ...member, avatarDataUrl: null };
      }

      if (candidate && !isBannedAvatarUrl(candidate) && !usedUrls.has(candidate)) {
        usedUrls.add(candidate);
        return member.avatarDataUrl === candidate
          ? member
          : { ...member, avatarDataUrl: candidate };
      }

      const uniqueFallback = createUniqueBotAvatarDataUrl(index * 3 + 1, usedUrls);
      return {
        ...member,
        avatarDataUrl: uniqueFallback,
      };
    });
  }, [rawShown, batchAvatars]);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PageHeader title="Militares" />
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={isFetching}
          onClick={handleManualRefresh}
          className="touch-manipulation gap-1.5 border-primary/40 text-xs font-bold text-primary hover:bg-primary/10"
        >
          <RefreshCw className={`size-3.5 ${isFetching ? "animate-spin" : ""}`} />
          {isFetching ? "Atualizando..." : "Tentar de novo / Recarregar"}
        </Button>
      </div>

      {isError ? (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
          <span>
            Rede externa instável. Exibindo cache instantâneo local (Creator, contas salvas e
            diretório salvo).
          </span>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={handleManualRefresh}
            className="h-7 touch-manipulation text-xs font-bold text-amber-300 hover:bg-amber-500/20"
          >
            Tentar de novo
          </Button>
        </div>
      ) : null}

      {/* Filtros: Todos | Militares | Equipe EB */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {(
          [
            {
              id: "todos",
              label: `Todos (${(simulatedMembers.length + teamMembers.length + realMembers.length).toLocaleString("pt-BR")})`,
            },
            {
              id: "militares",
              label: `Militares (${(simulatedMembers.length + realMembers.length).toLocaleString("pt-BR")})`,
            },
            { id: "equipe", label: `Equipe EB (${teamMembers.length})` },
          ] as const
        ).map((tab) => (
          <Button
            key={tab.id}
            type="button"
            size="sm"
            variant={filterTab === tab.id ? "default" : "outline"}
            onClick={() => setFilterTab(tab.id)}
            className="touch-manipulation text-xs font-bold"
          >
            {tab.id === "equipe" ? <Shield className="mr-1 size-3.5" /> : null}
            {tab.label}
          </Button>
        ))}
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          className="pl-9"
          placeholder="Buscar por Nick, @Discord, patente ou cargo da equipe..."
          aria-label="Buscar militar por nick do Roblox, @ do Discord ou patente"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
        />
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <Users className="size-3.5 text-primary" />
          Exibindo {shown.length.toLocaleString("pt-BR")} de {found.length.toLocaleString("pt-BR")}{" "}
          {found.length === 1 ? "militar" : "militares"} · {GROUP_NAME} · ID {GROUP_ID}
        </span>
        {simEnabled ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
              <span className="size-2 rounded-full bg-emerald-400" />
              {autoSnap.onlineMilitary.toLocaleString("pt-BR")} Online agora
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-sky-500/35 bg-sky-500/10 px-2 py-0.5 text-[10px] font-semibold text-sky-300">
              {autoSnap.playingMilitary.toLocaleString("pt-BR")} no Mapa
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-zinc-500/35 bg-zinc-500/10 px-2 py-0.5 text-[10px] font-semibold text-zinc-400">
              {autoSnap.restingMilitary.toLocaleString("pt-BR")} Descansando
            </span>
          </div>
        ) : null}
      </div>

      {shown.length === 0 ? (
        <div className="mt-4">
          <EmptyState>Nenhum militar encontrado.</EmptyState>
        </div>
      ) : (
        <ul className="mt-4 grid gap-2.5 md:grid-cols-2">
          {shown.map((m, idx) => (
            <MilitaryDirectoryCard
              key={m.id}
              member={m}
              uniqueSeed={idx + 1}
              meId={meId}
              meRobloxId={meRobloxId}
              viewerIsCreator={viewerIsCreator}
              banPending={banAccountAction.isPending}
              onBanAccount={handleBanAccount}
            />
          ))}
        </ul>
      )}

      {hasMore ? (
        <div ref={scrollSentinelRef} className="mt-3">
          <LoadMoreBar
            shownCount={shown.length}
            totalCount={found.length}
            step={PAGE_SIZE}
            onLoadMore={() => setVisibleCount((c) => Math.min(found.length, c + PAGE_SIZE))}
            itemLabel="militares"
          />
        </div>
      ) : null}
    </>
  );
}

const MilitaryDirectoryCard = memo(function MilitaryDirectoryCard({
  member: m,
  uniqueSeed,
  meId,
  meRobloxId,
  viewerIsCreator,
  banPending,
  onBanAccount,
}: {
  member: CombinedDirectoryEntry;
  uniqueSeed: number;
  meId: string;
  meRobloxId: number | null;
  viewerIsCreator: boolean;
  banPending: boolean;
  onBanAccount: (id: string) => void;
}) {
  const extra = parseExtraData(m.extra_data);
  const isTargetCreator = isCreatorIdentity(m.roblox_id, m.nick, m.rank);
  const canPrismatic = hasCreatorPrismaticAccess(m.roblox_id, m.rank, m.nick);
  const canSupremeBanner = hasSupremeCreatorBannerAccess(m.roblox_id, m.rank, m.nick);
  const rawBanner = extra.equipped_banner ?? null;
  const safeBanner = rawBanner
    ? rawBanner === SUPREME_CREATOR_BANNER_ID
      ? canSupremeBanner
        ? rawBanner
        : null
      : isCreatorExclusiveCosmetic(rawBanner) && !canPrismatic
        ? null
        : rawBanner
    : null;
  const safeFrame =
    m.equipped_frame && isCreatorExclusiveCosmetic(m.equipped_frame) && !canPrismatic
      ? null
      : m.equipped_frame;
  const safeTag =
    m.equipped_tag && isCreatorExclusiveCosmetic(m.equipped_tag) && !canPrismatic
      ? null
      : m.equipped_tag;
  const safeNickEffect =
    extra.equipped_nick_effect &&
    isCreatorExclusiveCosmetic(extra.equipped_nick_effect) &&
    !canPrismatic
      ? null
      : (extra.equipped_nick_effect ?? null);

  const medals = readMedalsFromExtra(m.extra_data);
  const { slots } = readSlotsFromExtra(m.extra_data, m.rank, m.division);
  const trainingStatus = extra.training_status ?? syncTrainingStatusForRank(m.rank, m.group_role);
  const highOrSpecial = isHighOrSpecialRank(m.rank);
  const isSelf = m.id === meId || (meRobloxId !== null && m.roblox_id === meRobloxId);
  const rankLabel = visibleRankLabel(m.rank, meRobloxId, isSelf);
  const canBan =
    viewerIsCreator &&
    !m.isSimulated &&
    !m.id.startsWith("rbx_grp_") &&
    !isSelf &&
    !isTargetCreator;

  return (
    <li className="overflow-hidden rounded-xl border border-border bg-card transition-colors hover:border-primary/40">
      {safeBanner ? <ProfileBanner bannerId={safeBanner} compact lite /> : null}
      <div className="flex items-start justify-between gap-2 p-3">
        <Link
          to="/militares/$id"
          params={{ id: m.id }}
          className="flex min-w-0 flex-1 touch-manipulation items-start gap-3"
        >
          <MemberAvatar
            robloxId={m.roblox_id}
            avatarDataUrl={m.avatarDataUrl}
            uniqueSeed={uniqueSeed}
            frame={safeFrame}
            className="size-11 shrink-0"
            lite
            disableIndividualFetch
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <p className="truncate font-display text-base font-bold leading-tight">
                <NickDisplay
                  name={m.war_name ?? m.nick}
                  effectId={safeNickEffect}
                  customPalette={extra.nick_palette ?? null}
                  allowCreatorPrismatic={canPrismatic}
                />
              </p>
              {isTargetCreator ? <CreatorVerifiedBadge /> : null}
              {isSelf ? (
                <span className="rounded bg-primary/15 px-1.5 py-0.5 text-[10px] font-bold text-primary">
                  Você
                </span>
              ) : null}
              {m.statusState ? <StatusPill status={m.statusState} /> : null}
            </div>

            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
              <ClickableRobloxNick nick={m.nick} robloxId={m.roblox_id} className="truncate" />
              {m.teamRole ? (
                <span className="rounded border border-primary/35 bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                  {m.teamRole}
                </span>
              ) : null}
            </div>

            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              {rankInfo(m.rank).studioItem ? (
                <StudioRankChip rank={m.rank} />
              ) : (
                <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[11px] font-semibold text-primary">
                  {rankLabel}
                </span>
              )}
              {m.division ? <DivisionBadge code={m.division} /> : null}
              {m.discord_username ? <DiscordBadge rank={rankLabel} /> : null}
              <TagBadge tag={safeTag} lite />
              {highOrSpecial ? (
                <span className="rounded border border-amber-500/35 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                  {TRAINING_STATUS_LABEL[trainingStatus].emoji}{" "}
                  {TRAINING_STATUS_LABEL[trainingStatus].label}
                </span>
              ) : null}
              {medals.length > 0 ? (
                <span className="text-[10px] font-semibold text-muted-foreground">
                  🏅 {medals.length}
                </span>
              ) : null}
              {slots.length > 1 ? (
                <span className="text-[10px] font-semibold text-muted-foreground">
                  {slots.length} slots
                </span>
              ) : null}
            </div>
          </div>
          <ChevronRight className="mt-1 size-4 shrink-0 text-muted-foreground" />
        </Link>
        {canBan ? (
          <Button
            type="button"
            size="icon"
            variant="ghost"
            disabled={banPending}
            title="Banir conta do aplicativo"
            onClick={() => onBanAccount(m.id)}
            className="size-8 shrink-0 touch-manipulation text-destructive hover:bg-destructive/15"
          >
            <ShieldAlert className="size-4" />
          </Button>
        ) : null}
      </div>
    </li>
  );
});
