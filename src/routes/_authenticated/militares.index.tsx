import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import {
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  Users,
} from "lucide-react";

import {
  buildHybridDirectory,
  mapEventQuery,
  directoryQuery,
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
  hydrateLiveRobloxAvatars,
  type MemberOnlineStatus,
  type SimulatedMemberRecord,
} from "@/lib/simulated-army";
import { useAutonomousSnapshot } from "@/lib/eb-autonomous-engine";
import {
  DEFAULT_CACHE_TTL_MS,
  DEFAULT_NETWORK_TIMEOUT_MS,
  fetchWithCacheAndTimeout,
  useDebouncedValue,
} from "@/lib/performance";
import { isBannedAvatarUrl } from "@/lib/roblox-avatar-filter";
import { DivisionBadge, StudioRankChip } from "@/components/division-badge";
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
import { GROUP_ID, GROUP_NAME, PageHeader } from "@/components/brand";
import { EmptyState, RouteNotFound } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const PAGE_SIZE = 15;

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
    void context.queryClient.prefetchQuery(directoryQuery);
    void context.queryClient.prefetchQuery(meQuery);
    void context.queryClient.prefetchQuery(mapEventQuery);
  },
  component: MilitaresPage,
  notFoundComponent: RouteNotFound,
});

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
  const { data: realMembersData, refetch, isFetching, isError } = useQuery(directoryQuery);
  const { data: me } = useSuspenseQuery(meQuery);
  const { data: mapEvent } = useSuspenseQuery(mapEventQuery);
  const { q } = Route.useSearch();
  const navigate = Route.useNavigate();
  const autoSnap = useAutonomousSnapshot();

  const [groupSyncMembers, setGroupSyncMembers] = useState<DirectoryMember[]>([]);
  const [livePoolNonce, setLivePoolNonce] = useState(0);
  const [filterTab, setFilterTab] = useState<DirectoryFilterTab>("todos");
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState(q);
  const debouncedQuery = useDebouncedValue(searchInput, 400);

  useEffect(() => {
    setSearchInput(q);
  }, [q]);

  useEffect(() => {
    if (debouncedQuery !== q) {
      void navigate({ to: ".", search: { q: debouncedQuery }, replace: true });
    }
  }, [debouncedQuery, q, navigate]);

  useEffect(() => {
    let active = true;
    void hydrateLiveRobloxAvatars().then(() => {
      if (active) setLivePoolNonce((n) => n + 1);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    void fetchWithCacheAndTimeout(`roblox_group_${GROUP_ID}`, () => fetchRobloxGroupMembers(), {
      ttlMs: DEFAULT_CACHE_TTL_MS,
      timeoutMs: DEFAULT_NETWORK_TIMEOUT_MS,
      label: "Membros do Grupo Roblox",
      fallback: [],
    })
      .then((groupMem) => {
        if (!active || !Array.isArray(groupMem) || groupMem.length === 0) return;
        const converted: DirectoryMember[] = groupMem.map((gm) => ({
          id: `rbx_grp_${gm.robloxId}`,
          nick: gm.nick,
          war_name: gm.displayName || gm.nick,
          display_name: gm.displayName || gm.nick,
          rank: gm.rank,
          rank_since: new Date().toISOString(),
          division: null,
          group_role: gm.roleName,
          roblox_id: gm.robloxId,
          equipped_frame: null,
          equipped_tag: null,
          discord_username: null,
          created_at: new Date().toISOString(),
          extra_data: {
            training_status: syncTrainingStatusForRank(gm.rank, gm.roleName),
            equipped_banner: null,
            medals: [],
            roproxy_avatar_url: gm.avatarUrl ?? null,
          },
        }));
        setGroupSyncMembers(converted);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const viewerIsCreator = isCreatorIdentity(me.profile.roblox_id, me.profile.nick, me.profile.rank);
  const banAccountAction = useAction(
    (userId: string) => rpcCall("ban_app_account", { _user_id: userId }, "Erro ao banir conta."),
    { refresh: ["directory"], success: () => "Conta banida do aplicativo!" },
  );

  const realMembers = realMembersData ?? buildHybridDirectory([]);
  const simEnabled = me.globalConfig?.simulatedOnlineEnabled !== false;

  const { simulatedMembers, teamMembers } = useMemo(() => {
    void livePoolNonce;
    void autoSnap.tick;
    const excludeNicks = [
      ...realMembers.map((m) => m.nick),
      ...groupSyncMembers.map((m) => m.nick),
    ];
    return {
      simulatedMembers: getSimulatedArmySnapshot({
        enabled: simEnabled,
        activeEventTheme: mapEvent.themeKey,
        excludeNicks,
      }),
      teamMembers: getTeamAccountsSnapshot({
        enabled: simEnabled,
        activeEventTheme: mapEvent.themeKey,
      }),
    };
  }, [simEnabled, mapEvent.themeKey, realMembers, groupSyncMembers, livePoolNonce, autoSnap.tick]);

  type CombinedDirectoryEntry =
    | (DirectoryMember & {
        isSimulated: false;
        avatarDataUrl: string | null;
        isTeamAccount?: false;
        teamRole?: null;
        statusState?: MemberOnlineStatus;
      })
    | SimulatedMemberRecord;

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
    const query = debouncedQuery.trim().toLowerCase();
    if (!query) return combinedMembers;
    return combinedMembers.filter(
      (m) =>
        matchesMember(m, debouncedQuery) ||
        Boolean(m.teamRole && m.teamRole.toLowerCase().includes(query)),
    );
  }, [combinedMembers, debouncedQuery]);

  const totalPages = Math.max(1, Math.ceil(found.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);

  useEffect(() => {
    setPage(1);
  }, [debouncedQuery, filterTab]);

  const shown = useMemo(() => {
    void livePoolNonce;
    const start = (safePage - 1) * PAGE_SIZE;
    const rawSlice = found.slice(start, start + PAGE_SIZE);
    const usedUrls = new Set<string>();
    return rawSlice.map((member, index) => {
      const isCreator = isCreatorIdentity(member.roblox_id, member.nick, member.rank);
      if (isCreator) {
        if (member.avatarDataUrl && !isBannedAvatarUrl(member.avatarDataUrl)) {
          usedUrls.add(member.avatarDataUrl);
          return member;
        }
        return { ...member, avatarDataUrl: null };
      }
      const candidate = member.avatarDataUrl;
      if (candidate && !isBannedAvatarUrl(candidate) && !usedUrls.has(candidate)) {
        usedUrls.add(candidate);
        return member;
      }
      if (member.roblox_id && (!candidate || isBannedAvatarUrl(candidate)) && !member.isSimulated) {
        return { ...member, avatarDataUrl: null };
      }
      const uniqueFallback = createUniqueBotAvatarDataUrl(start + index * 3 + 1, usedUrls);
      return {
        ...member,
        avatarDataUrl: uniqueFallback,
      };
    });
  }, [found, safePage, livePoolNonce]);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PageHeader title="Militares" />
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={isFetching}
          onClick={() => void refetch()}
          className="gap-1.5 border-primary/40 text-xs font-bold text-primary hover:bg-primary/10"
        >
          <RefreshCw className={`size-3.5 ${isFetching ? "animate-spin" : ""}`} />
          {isFetching ? "Atualizando..." : "Tentar de novo / Recarregar"}
        </Button>
      </div>

      {isError ? (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
          <span>
            Rede externa instável. Exibindo contingência híbrida local (Creator, contas salvas e
            6.030 contas ativas).
          </span>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => void refetch()}
            className="h-7 text-xs font-bold text-amber-300 hover:bg-amber-500/20"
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
            className="text-xs font-bold"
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
          {found.length.toLocaleString("pt-BR")} {found.length === 1 ? "militar" : "militares"} ·{" "}
          {GROUP_NAME} · ID {GROUP_ID}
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
          {shown.map((m, idx) => {
            const rankLabel = visibleRankLabel(
              m.rank || "Recruta",
              me.profile.roblox_id,
              m.id === me.id,
            );
            const extra = parseExtraData(m.extra_data);
            const statusKey =
              extra.training_status ?? syncTrainingStatusForRank(m.rank, m.group_role);
            const status = TRAINING_STATUS_LABEL[statusKey] || { emoji: "🎖️", label: "Pronto" };
            const medals = readMedalsFromExtra(m.extra_data);
            const highRank = isHighOrSpecialRank(m.rank);
            const { activeSlot, slots } = readSlotsFromExtra(
              m.extra_data,
              rankLabel,
              m.division,
              extra.equipped_banner,
              m.equipped_tag,
            );
            const activeSlotObj = slots.find((s) => s.slot === activeSlot) ?? slots[0];
            const memberIsCreator = hasCreatorPrismaticAccess(m.roblox_id, m.rank, m.nick);
            const canShowBanner =
              Boolean(extra.equipped_banner) &&
              (extra.equipped_banner !== SUPREME_CREATOR_BANNER_ID ||
                hasSupremeCreatorBannerAccess(m.roblox_id, m.rank, m.nick));
            const safeFrame =
              m.equipped_frame && isCreatorExclusiveCosmetic(m.equipped_frame) && !memberIsCreator
                ? null
                : m.equipped_frame;
            const safeTag =
              m.equipped_tag && isCreatorExclusiveCosmetic(m.equipped_tag) && !memberIsCreator
                ? null
                : m.equipped_tag;
            const safeNickEffect =
              extra.equipped_nick_effect &&
              isCreatorExclusiveCosmetic(extra.equipped_nick_effect) &&
              !memberIsCreator
                ? null
                : extra.equipped_nick_effect;
            const statusState: MemberOnlineStatus = m.isSimulated ? m.statusState : "online";

            return (
              <li key={m.id} className="relative group">
                <Link
                  to="/militares/$id"
                  params={{ id: m.id }}
                  className="block rounded-xl border border-border bg-card p-3 transition-colors hover:border-primary/50"
                >
                  {canShowBanner ? (
                    <ProfileBanner
                      bannerId={extra.equipped_banner}
                      slotTitle={activeSlotObj?.title ?? null}
                      compact
                      lite
                      className="mb-2.5"
                    />
                  ) : null}
                  <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
                    <MemberAvatar
                      robloxId={m.roblox_id}
                      avatarDataUrl={m.avatarDataUrl}
                      frame={safeFrame}
                      uniqueSeed={(safePage - 1) * PAGE_SIZE + idx + 1}
                      lite
                      className="size-14"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="font-semibold leading-snug break-words">
                          <NickDisplay
                            name={m.war_name ?? m.nick}
                            effectId={safeNickEffect}
                            customPalette={extra.nick_palette ?? null}
                            allowCreatorPrismatic={memberIsCreator}
                            showCreatorBadge={
                              isCreatorIdentity(m.roblox_id, m.nick, m.rank) || memberIsCreator
                            }
                          />
                        </p>
                        <TagBadge tag={safeTag} lite />
                        {m.isSimulated ? <StatusPill status={statusState} /> : null}
                        {m.isTeamAccount && m.teamRole ? (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                            {m.teamRole}
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-0.5 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                        <ClickableRobloxNick nick={m.nick} robloxId={m.roblox_id} stopPropagation />
                        {isCreatorIdentity(m.roblox_id, m.nick, m.rank) ? (
                          <CreatorVerifiedBadge compact />
                        ) : null}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        {rankInfo(m.rank).studioItem ? (
                          <StudioRankChip rank={m.rank} />
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded border border-primary/25 bg-primary/10 px-1.5 py-0.5 text-xs font-semibold text-primary">
                            🎖️{" "}
                            <span className={highRank ? "font-bold text-amber-300" : ""}>
                              {rankLabel}
                            </span>
                          </span>
                        )}
                        <DivisionBadge code={m.division} />
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[0.7rem] text-muted-foreground">
                        <span>
                          {status?.emoji ?? "🎖️"} {status?.label ?? "Pronto"}
                        </span>
                        {medals.length > 0 ? <span>🏅 {medals.length}</span> : null}
                        {m.discord_username ? (
                          <DiscordBadge className="px-1.5 py-0 text-[0.65rem]" />
                        ) : null}
                      </div>
                    </div>
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                  </div>
                </Link>
                {viewerIsCreator &&
                !m.isSimulated &&
                !isCreatorIdentity(m.roblox_id, m.nick, m.rank) ? (
                  <div className="absolute top-3 right-3 z-20 opacity-85 group-hover:opacity-100">
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="size-7 text-amber-500 hover:bg-amber-500/10"
                      title="Banir Conta do App (Creator)"
                      disabled={banAccountAction.isPending}
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        banAccountAction.mutate(m.id);
                      }}
                    >
                      <ShieldAlert className="size-4" />
                    </Button>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      {/* Paginação sob demanda leve (apenas 15 cards da página atual renderizados) */}
      {found.length > PAGE_SIZE ? (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 text-xs">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={safePage <= 1}
            onClick={() => {
              setPage((p) => Math.max(1, p - 1));
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className="gap-1 font-bold"
          >
            <ChevronLeft className="size-4" /> Anterior
          </Button>
          <span className="font-semibold text-muted-foreground">
            Página <strong className="text-foreground">{safePage}</strong> de{" "}
            <strong className="text-foreground">{totalPages}</strong> · Exibindo {shown.length} de{" "}
            {found.length.toLocaleString("pt-BR")} militares
          </span>
          <Button
            type="button"
            variant="default"
            size="sm"
            disabled={safePage >= totalPages}
            onClick={() => {
              setPage((p) => Math.min(totalPages, p + 1));
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className="gap-1 font-bold"
          >
            Carregar mais 15 <ChevronRight className="size-4" />
          </Button>
        </div>
      ) : null}
    </>
  );
}
