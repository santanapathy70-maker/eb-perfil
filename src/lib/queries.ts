import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  CREATOR_ROBLOX_ID,
  hasZioPanelAccess,
  isCreatorAccount,
  isOfficer,
  normalizeRankName,
  registerDynamicRanks,
} from "@/lib/ranks";
import { registerDynamicDivisions } from "@/lib/divisions";
import { getAvatarUrl } from "@/lib/roblox.functions";
import {
  DEFAULT_GLOBAL_CONFIG,
  parseExtraData,
  resolveAdminPermissions,
  type AuditLogEntry,
  type CommunityChatMessage,
  type CommunityEvent,
  type CustomDivisionRecord,
  type CustomRankRecord,
  type CustomSystemDefinition,
  type EventShopItem,
  type GlobalAnnouncement,
  type GlobalSystemConfig,
  type SupportTicket,
  type TafEvaluation,
  type TafScheduleEntry,
  type TradeOffer,
} from "@/lib/app-types";
export type { CommunityChatMessage, CommunityEvent, EventShopItem, TradeOffer };
import { getProfileBigCoins } from "@/lib/format";
import { getUtcDateKey } from "@/lib/missions";
import { actionError, isCreatorExclusiveCosmetic } from "@/lib/shop";
import {
  canUserAccessStudio,
  registerStudioItems,
  type StudioApprovalRequest,
  type StudioItem,
} from "@/lib/studio";
import {
  DEFAULT_MAP_EVENT_SNAPSHOT,
  ensureEventRewardsRegistered,
  readCachedMapEvent,
  type MapEventSnapshot,
} from "@/lib/map-events";
import { clearVerifiedSession, readSavedAccounts } from "@/lib/auth-storage";
import { reportHealError } from "@/lib/self-healing";
import { isBannedAvatarUrl } from "@/lib/roblox-avatar-filter";
import { canAccessAdminPanel } from "@/lib/eb-autonomous-engine";
import { safeReadJson, safeWriteJson } from "@/lib/safe-storage";
import {
  DEFAULT_CACHE_TTL_MS,
  DEFAULT_LIST_PAGE_SIZE,
  DEFAULT_NETWORK_TIMEOUT_MS,
  fetchWithCacheAndTimeout,
  offlineSwrOptions,
  ttlCacheInvalidate,
  withAbortTimeout,
} from "@/lib/performance";
import { runWithRateLimit } from "@/lib/roblox-rate-queue";

const DEFAULT_DB_BOOT_TIMEOUT_MS = 10_000;

export async function rpcCall<T = unknown>(
  fn: string,
  args?: Record<string, unknown>,
  fallbackError = "Não foi possível concluir a ação.",
): Promise<T> {
  const client = supabase as unknown as {
    rpc: (
      name: string,
      params?: Record<string, unknown>,
    ) => Promise<{ data: T; error: { code?: string; message: string } | null }>;
  };
  const { data, error } = await withAbortTimeout(
    () => client.rpc(fn, args),
    DEFAULT_NETWORK_TIMEOUT_MS,
    "A operação",
  );
  if (error) throw actionError(error, fallbackError);
  ttlCacheInvalidate([
    "me",
    "shop",
    "directory",
    "members",
    "admin",
    "creator",
    "avisos",
    "community",
    "trade",
    "tickets",
    "audit",
    "trainings",
    "promotions",
    "taf",
  ]);
  return data;
}

async function fetchMe() {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    clearVerifiedSession();
    throw new Error("Sessão expirada. Entre novamente.");
  }
  const [profileResS, rolesResS, attendanceResS, todayAttResS] = await Promise.allSettled([
    supabase.from("profiles").select("*").eq("id", user.id).single(),
    supabase.from("user_roles").select("role").eq("user_id", user.id),
    supabase
      .from("training_attendance")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id),
    supabase
      .from("training_attendance")
      .select("id, created_at")
      .eq("user_id", user.id)
      .gte("created_at", `${getUtcDateKey()}T00:00:00.000Z`),
  ]);
  const profileRes =
    profileResS.status === "fulfilled"
      ? profileResS.value
      : { data: null, error: new Error("Perfil indisponível no momento.") };
  if (profileRes.error || !profileRes.data) {
    throw profileRes.error ?? new Error("Perfil indisponível.");
  }
  const rolesRes =
    rolesResS.status === "fulfilled" && !rolesResS.value.error
      ? rolesResS.value
      : { data: [] as Array<{ role: string }>, error: null };
  const attendanceRes =
    attendanceResS.status === "fulfilled" && !attendanceResS.value.error
      ? attendanceResS.value
      : { count: 0 };
  const todayAttRes =
    todayAttResS.status === "fulfilled" && !todayAttResS.value.error
      ? todayAttResS.value
      : { data: [] as Array<{ id: string; created_at: string }> };

  const profile = profileRes.data;
  const isCreator = isCreatorAccount(profile.roblox_id, profile.nick);
  const isInstructor = isCreator || rolesRes.data.some((r) => r.role === "instructor");
  const isOwner = isCreator || rolesRes.data.some((r) => r.role === "owner");
  const isZioAccess = hasZioPanelAccess(profile.rank, profile.roblox_id, profile.extra_data);
  const normRank = normalizeRankName(profile.rank);
  const hasStaffRank =
    normRank === "HeadAdmin" ||
    normRank === "Sub-Creator" ||
    normRank === "Creator" ||
    normRank === "Zio Company" ||
    isZioAccess;
  const roleList = rolesRes.data.map((r) => r.role);
  const hasStudioAccess = canUserAccessStudio(
    profile.roblox_id,
    profile.nick,
    profile.rank,
    profile.extra_data,
    roleList,
  );

  // Hidrata itens do Estúdio, patentes customizadas, divisões customizadas e config global (com limit 15).
  const [studioSettled, customRankSettled, customDivSettled, globalCfgSettled] =
    await Promise.allSettled([
      supabase
        .from("avisos_eb")
        .select("dados")
        .eq("tipo", "studio_item")
        .limit(DEFAULT_LIST_PAGE_SIZE),
      supabase
        .from("avisos_eb")
        .select("dados")
        .eq("tipo", "custom_rank")
        .limit(DEFAULT_LIST_PAGE_SIZE),
      supabase
        .from("avisos_eb")
        .select("dados")
        .eq("tipo", "custom_division")
        .limit(DEFAULT_LIST_PAGE_SIZE),
      supabase.from("avisos_eb").select("dados").eq("tipo", "global_config").limit(1),
    ]);

  const studioRowsRes =
    studioSettled.status === "fulfilled" ? studioSettled.value : { data: null, error: true };
  const customRankRes =
    customRankSettled.status === "fulfilled"
      ? customRankSettled.value
      : { data: null, error: true };
  const customDivRes =
    customDivSettled.status === "fulfilled" ? customDivSettled.value : { data: null, error: true };
  const globalCfgRes =
    globalCfgSettled.status === "fulfilled" ? globalCfgSettled.value : { data: null, error: true };

  ensureEventRewardsRegistered();

  if (!studioRowsRes.error && studioRowsRes.data) {
    const items = studioRowsRes.data
      .map((r) => r.dados)
      .filter((d): d is StudioItem => Boolean(d && typeof d === "object" && "id" in d));
    registerStudioItems(items);
  }
  const customRanks: CustomRankRecord[] = (
    !customRankRes.error && customRankRes.data
      ? customRankRes.data
          .map((r) => r.dados as unknown as CustomRankRecord)
          .filter((d) => Boolean(d && typeof d.id === "string" && typeof d.name === "string"))
      : []
  ).sort((a, b) => a.sortOrder - b.sortOrder || a.level - b.level);
  registerDynamicRanks(customRanks);

  const customDivisions: CustomDivisionRecord[] = (
    !customDivRes.error && customDivRes.data
      ? customDivRes.data
          .map((r) => r.dados as unknown as CustomDivisionRecord)
          .filter((d) => Boolean(d && typeof d.id === "string" && typeof d.code === "string"))
      : []
  ).sort((a, b) => a.sortOrder - b.sortOrder);
  registerDynamicDivisions(customDivisions);

  const rawGlobalCfg = globalCfgRes.data?.[0]?.dados as Partial<GlobalSystemConfig> | undefined;
  const globalConfig: GlobalSystemConfig = {
    ...DEFAULT_GLOBAL_CONFIG,
    ...(rawGlobalCfg && typeof rawGlobalCfg === "object" ? rawGlobalCfg : {}),
  };

  const extraParsed = parseExtraData(profile.extra_data);
  const exactCoins = getProfileBigCoins(profile).toString();
  const adminPermissions = resolveAdminPermissions(profile.extra_data, isCreator);
  const todayKey = getUtcDateKey();
  const attendanceToday =
    (todayAttRes.data?.length ?? 0) > 0 ||
    Boolean(extraParsed.missions?.attendedTrainingDates?.includes(todayKey));
  const rawTeamRole =
    typeof (profile.extra_data as Record<string, unknown> | null)?.["team_role"] === "string"
      ? String((profile.extra_data as Record<string, unknown>)["team_role"])
      : profile.group_role;

  return {
    id: user.id,
    email: user.email ?? "",
    profile,
    exactCoins,
    isCreator,
    isInstructor,
    isOwner,
    isZioAccess,
    hasStudioAccess,
    adminPermissions,
    globalConfig,
    customRanks,
    customDivisions,
    // Aba Admin & Cofre: Creator, Sub-Creator, Zio Company, HeadAdmin e Admins adicionados (bloqueia "Admin Suporte").
    isAdmin: canAccessAdminPanel({
      isCreator,
      isOwner,
      hasStaffRank,
      roles: roleList,
      teamRole: rawTeamRole,
      userId: user.id,
    }),
    // Instrutores, oficiais (2º Tenente+) e staff registram promoções e divisões.
    canRegister: isInstructor || isOfficer(profile.rank) || isZioAccess,
    attendanceCount: attendanceRes.count ?? 0,
    attendanceToday,
  };
}
export type Me = Awaited<ReturnType<typeof fetchMe>>;
export const meQuery = queryOptions({
  queryKey: ["me"],
  queryFn: () =>
    fetchWithCacheAndTimeout("me", () => fetchMe(), {
      ttlMs: DEFAULT_CACHE_TTL_MS,
      timeoutMs: DEFAULT_DB_BOOT_TIMEOUT_MS,
      label: "Perfil",
    }),
  ...offlineSwrOptions<Me>("me"),
});

async function fetchTrainings() {
  const since = new Date(Date.now() - 2 * 3_600_000).toISOString();
  const { data, error } = await supabase
    .from("trainings")
    .select(
      "id, title, location, starts_at, created_by, profiles(nick), training_attendance(user_id)",
    )
    .gte("starts_at", since)
    .order("starts_at")
    .limit(DEFAULT_LIST_PAGE_SIZE);
  if (error) throw error;
  return data;
}
export type Training = Awaited<ReturnType<typeof fetchTrainings>>[number];
export const trainingsQuery = queryOptions({
  queryKey: ["trainings"],
  queryFn: () =>
    fetchWithCacheAndTimeout("trainings", () => fetchTrainings(), {
      ttlMs: DEFAULT_CACHE_TTL_MS,
      timeoutMs: DEFAULT_NETWORK_TIMEOUT_MS,
      label: "Treinos",
      fallback: [],
    }),
  ...offlineSwrOptions<Training[]>("trainings", []),
});

export const tafSchedulesQuery = queryOptions({
  queryKey: ["taf-schedules"],
  ...offlineSwrOptions<TafScheduleEntry[]>("taf-schedules", []),
  queryFn: async (): Promise<TafScheduleEntry[]> =>
    fetchWithCacheAndTimeout(
      "taf-schedules",
      async () => {
        const { data, error } = await supabase
          .from("avisos_eb")
          .select("id, titulo, mensagem, autor_nick, criado_em, dados")
          .eq("tipo", "taf_schedule")
          .order("criado_em", { ascending: false })
          .limit(DEFAULT_LIST_PAGE_SIZE);
        if (error) throw error;
        return data.map((row) => {
          const d = (row.dados ?? {}) as Record<string, unknown>;
          return {
            id: row.id,
            day: String(d["day"] ?? "A definir"),
            title: String(d["title"] ?? row.titulo),
            requirements: String(d["requirements"] ?? row.mensagem),
            instructor: String(d["instructor"] ?? row.autor_nick),
            createdAt: String(d["createdAt"] ?? row.criado_em),
          };
        });
      },
      {
        ttlMs: DEFAULT_CACHE_TTL_MS,
        timeoutMs: DEFAULT_NETWORK_TIMEOUT_MS,
        label: "Cronograma TAF",
        fallback: [],
      },
    ),
});

export const tafEvaluationsQuery = queryOptions({
  queryKey: ["taf-evaluations"],
  ...offlineSwrOptions<TafEvaluation[]>("taf-evaluations", []),
  queryFn: async (): Promise<TafEvaluation[]> =>
    fetchWithCacheAndTimeout(
      "taf-evaluations",
      async () => {
        const { data, error } = await supabase
          .from("avisos_eb")
          .select("id, titulo, mensagem, autor_nick, criado_em, dados")
          .eq("tipo", "taf_eval")
          .order("criado_em", { ascending: false })
          .limit(DEFAULT_LIST_PAGE_SIZE);
        if (error) throw error;
        return data.map((row) => {
          const d = (row.dados ?? {}) as Record<string, unknown>;
          const res = d["result"];
          return {
            id: row.id,
            memberId: String(d["memberId"] ?? ""),
            memberNick: String(d["memberNick"] ?? row.titulo),
            evaluatorNick: String(d["evaluatorNick"] ?? row.autor_nick),
            result: res === "aprovado" || res === "reprovado" ? res : "pendente",
            score: String(d["score"] ?? ""),
            note: String(d["note"] ?? row.mensagem),
            createdAt: String(d["createdAt"] ?? row.criado_em),
          };
        });
      },
      {
        ttlMs: DEFAULT_CACHE_TTL_MS,
        timeoutMs: DEFAULT_NETWORK_TIMEOUT_MS,
        label: "Avaliações TAF",
        fallback: [],
      },
    ),
});

const PROMOTION_FIELDS =
  "id, kind, player_nick, player_id, old_rank, new_rank, old_division, new_division, reason, proof_path, created_at, instructor:profiles!promotions_instructor_id_fkey(nick)";

async function fetchPromotions() {
  const { data, error } = await supabase
    .from("promotions")
    .select(PROMOTION_FIELDS)
    .order("created_at", { ascending: false })
    .limit(DEFAULT_LIST_PAGE_SIZE);
  if (error) throw error;
  return data;
}
export type Promotion = Awaited<ReturnType<typeof fetchPromotions>>[number];
export const promotionsQuery = queryOptions({
  queryKey: ["promotions"],
  queryFn: () =>
    fetchWithCacheAndTimeout("promotions", fetchPromotions, {
      ttlMs: DEFAULT_CACHE_TTL_MS,
      timeoutMs: DEFAULT_NETWORK_TIMEOUT_MS,
      label: "Promoções",
      fallback: [],
    }),
  ...offlineSwrOptions<Promotion[]>("promotions", []),
});

export const myPromotionsQuery = (userId: string) =>
  queryOptions({
    queryKey: ["promotions", "mine", userId],
    ...offlineSwrOptions<Promotion[]>(`promotions-mine:${userId}`, []),
    queryFn: () =>
      fetchWithCacheAndTimeout(
        `promotions-mine:${userId}`,
        async () => {
          const { data, error } = await supabase
            .from("promotions")
            .select(PROMOTION_FIELDS)
            .eq("player_id", userId)
            .order("created_at", { ascending: false })
            .limit(DEFAULT_LIST_PAGE_SIZE);
          if (error) throw error;
          return data;
        },
        {
          ttlMs: DEFAULT_CACHE_TTL_MS,
          timeoutMs: DEFAULT_NETWORK_TIMEOUT_MS,
          label: "Minhas Promoções",
          fallback: [],
        },
      ),
  });

export const membersQuery = queryOptions({
  queryKey: ["members"],
  ...offlineSwrOptions<Array<{ id: string; nick: string; rank: string; isInstructor: boolean }>>(
    "members-list",
    [],
  ),
  queryFn: () =>
    fetchWithCacheAndTimeout(
      "members-list",
      async () => {
        const [profilesRes, rolesRes] = await Promise.allSettled([
          supabase
            .from("profiles")
            .select("id, nick, rank")
            .order("nick")
            .limit(DEFAULT_LIST_PAGE_SIZE),
          supabase.from("user_roles").select("user_id, role").limit(DEFAULT_LIST_PAGE_SIZE),
        ]);
        const profiles =
          profilesRes.status === "fulfilled"
            ? profilesRes.value
            : { data: null, error: new Error("Membros indisponíveis") };
        if (profiles.error || !profiles.data) throw profiles.error ?? new Error("Erro");
        const rolesData =
          rolesRes.status === "fulfilled" && !rolesRes.value.error
            ? (rolesRes.value.data ?? [])
            : [];
        const instructors = new Set(
          rolesData.filter((r) => r.role === "instructor").map((r) => r.user_id),
        );
        return profiles.data.map((p) => ({ ...p, isInstructor: instructors.has(p.id) }));
      },
      {
        ttlMs: DEFAULT_CACHE_TTL_MS,
        timeoutMs: DEFAULT_NETWORK_TIMEOUT_MS,
        label: "Membros",
        fallback: [],
      },
    ),
});

const DIRECTORY_FIELDS =
  "id, nick, war_name, display_name, rank, rank_since, division, group_role, roblox_id, equipped_frame, equipped_tag, discord_username, created_at, extra_data";

export type DirectoryMember = {
  id: string;
  nick: string;
  war_name: string | null;
  display_name: string;
  rank: string;
  rank_since: string;
  division: string | null;
  group_role: string | null;
  roblox_id: number | null;
  equipped_frame: string | null;
  equipped_tag: string | null;
  discord_username: string | null;
  created_at: string;
  extra_data: unknown;
};

const DIRECTORY_CACHE_KEY = "eb_perfil_directory_cache_v2";

export const CREATOR_MASTER_DIRECTORY_MEMBER: DirectoryMember = {
  id: "creator_5858801016",
  nick: "rip_zio850",
  war_name: "rip_zio850",
  display_name: "rip_zio850",
  rank: "Creator",
  rank_since: "2024-01-01T00:00:00.000Z",
  division: "COPESP",
  group_role: "Owner",
  roblox_id: 5858801016,
  equipped_frame: "frame_soberano",
  equipped_tag: "tag_creator_supremo",
  discord_username: "rip_zio850",
  created_at: "2024-01-01T00:00:00.000Z",
  extra_data: {
    training_status: "trained",
    equipped_banner: "banner_supremo_creator",
    medals: ["Honra ao Mérito Imperial", "Ordem de Batalha EB", "Fundador Supremo"],
    max_slots: 5,
    slots: [
      {
        slot: 1,
        rank: "Creator",
        division: "COPESP",
        banner: "banner_supremo_creator",
        tag: "tag_creator_supremo",
        title: "Comando Geral",
      },
    ],
  },
};

export function readCachedDirectory(): DirectoryMember[] | null {
  const parsed = safeReadJson<unknown>(DIRECTORY_CACHE_KEY, null);
  return Array.isArray(parsed) ? (parsed as DirectoryMember[]) : null;
}

export function saveCachedDirectory(items: DirectoryMember[]): void {
  safeWriteJson(DIRECTORY_CACHE_KEY, items.slice(0, 200));
}

function isDuplicateCreatorAlias(row: DirectoryMember): boolean {
  const nickLow = (row.nick || "").trim().toLowerCase();
  const warLow = (row.war_name || "").trim().toLowerCase();
  return (
    row.roblox_id === CREATOR_ROBLOX_ID ||
    nickLow === "rip_zio850" ||
    warLow === "imperador zio" ||
    warLow === "creator zio"
  );
}

function sanitizeCopiedMember(row: DirectoryMember): DirectoryMember {
  const isOfficialCreator = row.roblox_id === CREATOR_ROBLOX_ID;
  if (isOfficialCreator) {
    return {
      ...row,
      nick: "rip_zio850",
      war_name: "rip_zio850",
      display_name: "rip_zio850",
      rank: "Creator",
    };
  }

  const nickLow = (row.nick || "").trim().toLowerCase();
  const warLow = (row.war_name || "").trim().toLowerCase();
  const rankLow = (row.rank || "").trim().toLowerCase();
  const extra = parseExtraData(row.extra_data);

  const hasCreatorCopyAttempt =
    nickLow === "rip_zio850" ||
    warLow === "imperador zio" ||
    warLow === "creator zio" ||
    rankLow === "creator" ||
    isCreatorExclusiveCosmetic(row.equipped_frame) ||
    isCreatorExclusiveCosmetic(row.equipped_tag) ||
    isCreatorExclusiveCosmetic(extra.equipped_banner) ||
    isCreatorExclusiveCosmetic(extra.equipped_nick_effect);

  if (!hasCreatorCopyAttempt) return row;

  if (typeof window !== "undefined") {
    void import("./notifications").then(({ pushLiveNotification }) => {
      pushLiveNotification({
        kind: "anticopy",
        title: "Sistema Anti-Cópia Ativado",
        message: `Tentativa de cópia detectada em "${row.nick}" e convertida automaticamente para soldado padrão.`,
        showToast: false,
      });
    });
  }

  const safeSuffix = (row.id || "001").slice(-4);
  const safeNick = nickLow === "rip_zio850" ? `Soldado_${safeSuffix}` : row.nick;
  return {
    ...row,
    nick: safeNick,
    war_name: safeNick,
    display_name: safeNick,
    rank: rankLow === "creator" ? "3º Sargento" : row.rank,
    division: row.division === "COPESP" ? "INF" : row.division,
    equipped_frame: isCreatorExclusiveCosmetic(row.equipped_frame) ? null : row.equipped_frame,
    equipped_tag: isCreatorExclusiveCosmetic(row.equipped_tag) ? null : row.equipped_tag,
    extra_data: {
      ...(typeof row.extra_data === "object" && row.extra_data !== null ? row.extra_data : {}),
      equipped_banner: isCreatorExclusiveCosmetic(extra.equipped_banner)
        ? null
        : extra.equipped_banner,
      equipped_nick_effect: isCreatorExclusiveCosmetic(extra.equipped_nick_effect)
        ? null
        : extra.equipped_nick_effect,
    },
  };
}

export function buildHybridDirectory(dbRows: DirectoryMember[]): DirectoryMember[] {
  const byId = new Map<string, DirectoryMember>();
  const byRobloxId = new Map<number, DirectoryMember>();
  const seenNicks = new Set<string>();
  let creatorAdded = false;

  // 1. Prioriza o perfil real único do Creator no banco se existir; caso contrário usa CREATOR_MASTER_DIRECTORY_MEMBER
  const realCreatorRow = dbRows.find((r) => r.roblox_id === CREATOR_ROBLOX_ID);
  const creatorEntry = realCreatorRow
    ? sanitizeCopiedMember(realCreatorRow)
    : CREATOR_MASTER_DIRECTORY_MEMBER;

  byId.set(creatorEntry.id, creatorEntry);
  if (creatorEntry.roblox_id) byRobloxId.set(creatorEntry.roblox_id, creatorEntry);
  seenNicks.add(creatorEntry.nick.trim().toLowerCase());
  creatorAdded = true;

  // 2. Perfis reais vindos do banco de dados ou do cache (removendo cópias e duplicatas)
  for (const rawRow of dbRows) {
    if (!rawRow?.id) continue;
    if (creatorAdded && isDuplicateCreatorAlias(rawRow)) {
      // Remove qualquer duplicata de Imperador Zio / Creator Zio / segundo rip_zio850
      continue;
    }
    const row = sanitizeCopiedMember(rawRow);
    const nickKey = (row.nick || "").trim().toLowerCase();
    if (seenNicks.has(nickKey)) continue;
    if (row.roblox_id && byRobloxId.has(row.roblox_id)) continue;

    byId.set(row.id, row);
    seenNicks.add(nickKey);
    if (row.roblox_id) byRobloxId.set(row.roblox_id, row);
  }

  // 3. Contas já verificadas neste dispositivo (readSavedAccounts)
  try {
    const saved = readSavedAccounts();
    for (const acc of saved) {
      if (acc.robloxId === CREATOR_ROBLOX_ID) continue;
      if (acc.robloxId && byRobloxId.has(acc.robloxId)) continue;
      if (byId.has(acc.userId)) continue;
      const nickKey = (acc.nick || "").trim().toLowerCase();
      if (!nickKey || seenNicks.has(nickKey)) continue;

      const syntheticMember = sanitizeCopiedMember({
        id: acc.userId,
        nick: acc.nick,
        war_name: acc.displayName || acc.nick,
        display_name: acc.displayName || acc.nick,
        rank: acc.rank || "Recruta",
        rank_since: acc.lastUsedAt || new Date().toISOString(),
        division: null,
        group_role: acc.groupRole || acc.rank || "Recruta",
        roblox_id: acc.robloxId,
        equipped_frame: null,
        equipped_tag: null,
        discord_username: null,
        created_at: acc.lastUsedAt || new Date().toISOString(),
        extra_data: {
          training_status: acc.trainingStatus || "aprovado",
          equipped_banner: null,
          medals: [],
        },
      });
      byId.set(syntheticMember.id, syntheticMember);
      seenNicks.add(syntheticMember.nick.trim().toLowerCase());
      if (syntheticMember.roblox_id) {
        byRobloxId.set(syntheticMember.roblox_id, syntheticMember);
      }
    }
  } catch {
    // fallback
  }

  return Array.from(byId.values()).sort((a, b) => a.nick.localeCompare(b.nick));
}

// Aba Militares: carregamento híbrido ultra-resiliente com limite 15 e fallback instantâneo de cache
async function fetchDirectory(): Promise<DirectoryMember[]> {
  const cached = readCachedDirectory();
  try {
    const { data, error } = await supabase
      .from("profiles")
      .select(DIRECTORY_FIELDS)
      .order("nick")
      .limit(DEFAULT_LIST_PAGE_SIZE);
    if (!error && Array.isArray(data)) {
      const merged = buildHybridDirectory(data as DirectoryMember[]);
      saveCachedDirectory(merged);
      return merged;
    }
    if (error) {
      reportHealError("Directory", error.message, "fetchDirectory");
    }
  } catch (err) {
    reportHealError("Directory", err, "fetchDirectory");
  }

  if (cached && cached.length > 0) {
    return buildHybridDirectory(cached);
  }
  return buildHybridDirectory([]);
}

export const directoryQuery = queryOptions({
  queryKey: ["members", "directory"],
  queryFn: () =>
    fetchWithCacheAndTimeout("directory", () => fetchDirectory(), {
      ttlMs: DEFAULT_CACHE_TTL_MS,
      timeoutMs: DEFAULT_NETWORK_TIMEOUT_MS,
      label: "Diretório",
      fallback: buildHybridDirectory(readCachedDirectory() ?? []),
    }),
  ...offlineSwrOptions<DirectoryMember[]>(
    "directory",
    buildHybridDirectory(readCachedDirectory() ?? []),
  ),
});

async function fetchAvisos() {
  const { data, error } = await supabase
    .from("avisos_eb")
    .select("id, titulo, mensagem, categoria, autor_nick, criado_em, dados")
    .eq("tipo", "aviso")
    .order("criado_em", { ascending: false })
    .limit(DEFAULT_LIST_PAGE_SIZE);
  if (error) throw error;
  return data;
}
export type AvisoRow = Awaited<ReturnType<typeof fetchAvisos>>[number];
export const avisosQuery = queryOptions({
  queryKey: ["avisos"],
  queryFn: () =>
    fetchWithCacheAndTimeout("avisos", fetchAvisos, {
      ttlMs: DEFAULT_CACHE_TTL_MS,
      timeoutMs: DEFAULT_NETWORK_TIMEOUT_MS,
      label: "Avisos",
      fallback: [],
    }),
  ...offlineSwrOptions<AvisoRow[]>("avisos", []),
});

export const globalAnnouncementsQuery = queryOptions({
  queryKey: ["global-announcements"],
  queryFn: async (): Promise<GlobalAnnouncement[]> =>
    fetchWithCacheAndTimeout(
      "global-announcements",
      async () => {
        const { data, error } = await supabase
          .from("avisos_eb")
          .select("id, titulo, mensagem, categoria, autor_nick, criado_em, dados")
          .eq("tipo", "global_announcement")
          .order("criado_em", { ascending: false })
          .limit(10);
        if (error) throw error;
        return data.map((row) => {
          const d = (row.dados ?? {}) as Record<string, unknown>;
          const prio = d["priority"];
          return {
            id: row.id,
            title: String(d["title"] ?? row.titulo),
            message: String(d["message"] ?? row.mensagem),
            priority: prio === "urgent" || prio === "normal" ? prio : "zio",
            authorNick: String(d["authorNick"] ?? row.autor_nick),
            authorRank: String(d["authorRank"] ?? "Zio Company"),
            createdAt: String(d["createdAt"] ?? row.criado_em),
          };
        });
      },
      {
        ttlMs: DEFAULT_CACHE_TTL_MS,
        timeoutMs: DEFAULT_NETWORK_TIMEOUT_MS,
        label: "Comunicados",
        fallback: [],
      },
    ),
  ...offlineSwrOptions<GlobalAnnouncement[]>("global-announcements", []),
});

export const avatarQuery = (robloxId: number | null) =>
  queryOptions({
    queryKey: ["avatar", robloxId],
    queryFn: async () => {
      if (!robloxId) return null;
      return fetchWithCacheAndTimeout(
        `avatar:${robloxId}`,
        async () => {
          const url = await runWithRateLimit(() => getAvatarUrl({ data: { robloxId } }));
          return url && !isBannedAvatarUrl(url) ? url : null;
        },
        {
          ttlMs: DEFAULT_CACHE_TTL_MS,
          timeoutMs: DEFAULT_NETWORK_TIMEOUT_MS,
          label: "Avatar Roblox",
          fallback: null,
        },
      );
    },
    ...offlineSwrOptions<string | null>(`avatar:${robloxId ?? 0}`, null),
  });

async function fetchEventShopItems(): Promise<EventShopItem[]> {
  const { data, error } = await supabase
    .from("avisos_eb")
    .select("id, titulo, mensagem, autor_nick, criado_em, dados")
    .eq("tipo", "event_shop")
    .order("criado_em", { ascending: false });
  if (error) throw error;
  return data.map((row) => {
    const d = (row.dados ?? {}) as Record<string, unknown>;
    return {
      id: row.id,
      title: String(d["title"] ?? row.titulo),
      description: String(d["description"] ?? row.mensagem),
      priceCoins: Number(d["priceCoins"] ?? 5000),
      rewardType: (d["rewardType"] as EventShopItem["rewardType"]) ?? "tag",
      rewardValue: String(d["rewardValue"] ?? ""),
      createdBy: String(d["createdBy"] ?? row.autor_nick),
      createdAt: String(d["createdAt"] ?? row.criado_em),
    };
  });
}
export const eventShopQuery = queryOptions({
  queryKey: ["event-shop"],
  queryFn: fetchEventShopItems,
});

async function fetchLimitedClaims(): Promise<Record<string, number>> {
  const { data, error } = await supabase
    .from("avisos_eb")
    .select("dados")
    .eq("tipo", "limited_claim");
  if (error) throw error;
  const counts: Record<string, number> = {};
  for (const row of data) {
    const d = (row.dados ?? {}) as Record<string, unknown>;
    const itemId = typeof d["itemId"] === "string" ? d["itemId"] : null;
    if (itemId) counts[itemId] = (counts[itemId] ?? 0) + 1;
  }
  return counts;
}

async function fetchStudioData() {
  const [itemsSettled, approvalsSettled] = await Promise.allSettled([
    supabase
      .from("avisos_eb")
      .select("id, dados, criado_em")
      .eq("tipo", "studio_item")
      .order("criado_em", { ascending: false }),
    supabase
      .from("avisos_eb")
      .select("id, dados, criado_em")
      .eq("tipo", "studio_approval")
      .order("criado_em", { ascending: false }),
  ]);
  const itemsRes = itemsSettled.status === "fulfilled" ? itemsSettled.value : { data: [] };
  const approvalsRes =
    approvalsSettled.status === "fulfilled" ? approvalsSettled.value : { data: [] };
  const items: StudioItem[] = (itemsRes.data ?? [])
    .map((r) => r.dados as unknown as StudioItem)
    .filter((d) => Boolean(d && typeof d.id === "string"));
  registerStudioItems(items);
  const approvals: StudioApprovalRequest[] = (approvalsRes.data ?? [])
    .map((r) => r.dados as unknown as StudioApprovalRequest)
    .filter((d) => Boolean(d && typeof d.id === "string"));
  return { items, approvals };
}
export const studioQuery = queryOptions({
  queryKey: ["studio"],
  queryFn: () =>
    fetchWithCacheAndTimeout("studio", fetchStudioData, {
      ttlMs: DEFAULT_CACHE_TTL_MS,
      timeoutMs: DEFAULT_NETWORK_TIMEOUT_MS,
      label: "Estúdio",
      fallback: { items: [], approvals: [] },
    }),
  ...offlineSwrOptions<{ items: StudioItem[]; approvals: StudioApprovalRequest[] }>("studio", {
    items: [],
    approvals: [],
  }),
});

export const customSystemsQuery = queryOptions({
  queryKey: ["custom-systems"],
  queryFn: () =>
    fetchWithCacheAndTimeout(
      "custom-systems",
      async (): Promise<CustomSystemDefinition[]> => {
        const { data, error } = await supabase
          .from("avisos_eb")
          .select("id, dados, criado_em")
          .eq("tipo", "custom_system")
          .order("criado_em", { ascending: true })
          .limit(DEFAULT_LIST_PAGE_SIZE);
        if (error) throw error;
        return (data ?? [])
          .map((r) => r.dados as unknown as CustomSystemDefinition)
          .filter((d) => Boolean(d && typeof d.id === "string" && typeof d.slug === "string"));
      },
      {
        ttlMs: DEFAULT_CACHE_TTL_MS,
        timeoutMs: DEFAULT_NETWORK_TIMEOUT_MS,
        label: "Sistemas",
        fallback: [],
      },
    ),
  ...offlineSwrOptions<CustomSystemDefinition[]>("custom-systems", []),
});

async function fetchDeletedShopIds(): Promise<string[]> {
  const { data, error } = await supabase
    .from("avisos_eb")
    .select("dados")
    .eq("tipo", "deleted_shop_item");
  if (error) return [];
  const ids: string[] = [];
  for (const row of data ?? []) {
    const d = (row.dados ?? {}) as Record<string, unknown>;
    const itemId = typeof d["itemId"] === "string" ? d["itemId"] : null;
    if (itemId) ids.push(itemId);
  }
  return ids;
}

const SHOP_CACHE_KEY = "eb_cached_shop_v1";

function readCachedShop(): Shop | null {
  return safeReadJson<Shop | null>(SHOP_CACHE_KEY, null);
}

function saveCachedShop(data: Shop): void {
  safeWriteJson(SHOP_CACHE_KEY, data);
}

async function fetchShop(): Promise<Shop> {
  const cached = readCachedShop();
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      if (cached) return cached;
      throw new Error("Sessão expirada. Entre novamente.");
    }
    const [
      settingsS,
      itemsS,
      ownedS,
      productsS,
      prizesS,
      ordersS,
      eventItemsS,
      limitedClaimsS,
      studioDataS,
      deletedShopIdsS,
    ] = await Promise.allSettled([
      supabase.from("app_settings").select("coin_discount, vip_discount").single(),
      supabase.from("shop_items").select("id, kind, name, price").order("sort"),
      supabase.from("user_items").select("item_id"),
      supabase
        .from("vip_products")
        .select("id, kind, name, description, price_cents, spins")
        .order("sort"),
      supabase.from("roulette_prizes").select("rank, tier, weight"),
      supabase
        .from("pix_orders")
        .select("id, product_name, division, amount_cents, status, created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(DEFAULT_LIST_PAGE_SIZE),
      fetchEventShopItems(),
      fetchLimitedClaims(),
      fetchStudioData(),
      fetchDeletedShopIds(),
    ]);
    ensureEventRewardsRegistered();
    const settingsVal =
      settingsS.status === "fulfilled" && !settingsS.value.error && settingsS.value.data
        ? settingsS.value.data
        : (cached?.settings ?? { coin_discount: 0, vip_discount: 0 });
    const itemsVal =
      itemsS.status === "fulfilled" && !itemsS.value.error && itemsS.value.data
        ? itemsS.value.data
        : (cached?.items ?? []);
    const ownedVal =
      ownedS.status === "fulfilled" && !ownedS.value.error && ownedS.value.data
        ? ownedS.value.data.map((o) => o.item_id)
        : (cached?.owned ?? []);
    const productsVal =
      productsS.status === "fulfilled" && !productsS.value.error && productsS.value.data
        ? productsS.value.data
        : (cached?.products ?? []);
    const prizesVal =
      prizesS.status === "fulfilled" && !prizesS.value.error && prizesS.value.data
        ? prizesS.value.data
        : (cached?.prizes ?? []);
    const ordersVal =
      ordersS.status === "fulfilled" && !ordersS.value.error && ordersS.value.data
        ? ordersS.value.data
        : (cached?.orders ?? []);
    const result: Shop = {
      settings: settingsVal,
      items: itemsVal,
      owned: ownedVal,
      products: productsVal,
      prizes: prizesVal,
      orders: ordersVal,
      eventItems:
        eventItemsS.status === "fulfilled" ? eventItemsS.value : (cached?.eventItems ?? []),
      limitedClaims:
        limitedClaimsS.status === "fulfilled"
          ? limitedClaimsS.value
          : (cached?.limitedClaims ?? {}),
      studioItems:
        studioDataS.status === "fulfilled" ? studioDataS.value.items : (cached?.studioItems ?? []),
      deletedShopIds:
        deletedShopIdsS.status === "fulfilled"
          ? deletedShopIdsS.value
          : (cached?.deletedShopIds ?? []),
    };
    saveCachedShop(result);
    return result;
  } catch (err) {
    reportHealError("Shop", err, "fetchShop");
    if (cached) return cached;
    throw err;
  }
}
export type Shop = {
  settings: { coin_discount: number; vip_discount: number };
  items: Array<{ id: string; kind: string; name: string; price: number }>;
  owned: string[];
  products: Array<{
    id: string;
    kind: string;
    name: string;
    description: string;
    price_cents: number;
    spins: number;
  }>;
  prizes: Array<{ rank: string; tier: string; weight: number }>;
  orders: Array<{
    id: string;
    product_name: string;
    division: string | null;
    amount_cents: number;
    status: string;
    created_at: string;
  }>;
  eventItems: EventShopItem[];
  limitedClaims: Record<string, number>;
  studioItems: StudioItem[];
  deletedShopIds: string[];
};
export type VipProduct = Shop["products"][number];
export const shopQuery = queryOptions({
  queryKey: ["shop"],
  queryFn: () =>
    fetchWithCacheAndTimeout("shop", () => fetchShop(), {
      ttlMs: DEFAULT_CACHE_TTL_MS,
      timeoutMs: DEFAULT_DB_BOOT_TIMEOUT_MS,
      label: "Loja",
    }),
  ...offlineSwrOptions<Shop>("shop", readCachedShop() ?? undefined),
});

export const mapEventQuery = queryOptions({
  queryKey: ["map-event"],
  queryFn: async (): Promise<MapEventSnapshot> => {
    ensureEventRewardsRegistered();
    return fetchWithCacheAndTimeout(
      "map-event",
      async () => {
        const { data, error } = await supabase
          .from("avisos_eb")
          .select("dados")
          .eq("tipo", "roblox_map_event")
          .order("criado_em", { ascending: false })
          .limit(1);
        if (!error && data?.[0]?.dados && typeof data[0].dados === "object") {
          const parsed = data[0].dados as Partial<MapEventSnapshot>;
          if (parsed.themeKey) {
            return {
              ...DEFAULT_MAP_EVENT_SNAPSHOT,
              ...parsed,
            };
          }
        }
        return readCachedMapEvent() ?? DEFAULT_MAP_EVENT_SNAPSHOT;
      },
      {
        ttlMs: DEFAULT_CACHE_TTL_MS,
        timeoutMs: DEFAULT_NETWORK_TIMEOUT_MS,
        label: "Evento do Mapa",
        fallback: readCachedMapEvent() ?? DEFAULT_MAP_EVENT_SNAPSHOT,
      },
    );
  },
  ...offlineSwrOptions<MapEventSnapshot>(
    "map-event",
    readCachedMapEvent() ?? DEFAULT_MAP_EVENT_SNAPSHOT,
  ),
});

function parseTickets(
  rows: Array<{
    id: string;
    titulo: string;
    mensagem: string;
    categoria: string;
    autor_nick: string;
    criado_em: string;
    dados: unknown;
  }>,
): SupportTicket[] {
  return rows.map((row) => {
    const d = (row.dados ?? {}) as Record<string, unknown>;
    return {
      id: row.id,
      userId: String(d["userId"] ?? ""),
      userNick: String(d["userNick"] ?? row.autor_nick),
      category: (d["category"] as SupportTicket["category"]) ?? "Dúvidas",
      subject: String(d["subject"] ?? row.titulo),
      message: String(d["message"] ?? row.mensagem),
      proofUrl: typeof d["proofUrl"] === "string" ? d["proofUrl"] : null,
      status: (d["status"] as SupportTicket["status"]) ?? "aberto",
      replies: Array.isArray(d["replies"]) ? (d["replies"] as SupportTicket["replies"]) : [],
      createdAt: String(d["createdAt"] ?? row.criado_em),
      updatedAt: String(d["updatedAt"] ?? row.criado_em),
    };
  });
}

export const supportTicketsQuery = queryOptions({
  queryKey: ["support-tickets"],
  ...offlineSwrOptions<SupportTicket[]>("support-tickets", []),
  queryFn: async (): Promise<SupportTicket[]> =>
    fetchWithCacheAndTimeout(
      "support-tickets",
      async () => {
        const { data, error } = await supabase
          .from("avisos_eb")
          .select("id, titulo, mensagem, categoria, autor_nick, criado_em, dados")
          .eq("tipo", "ticket")
          .order("criado_em", { ascending: false })
          .limit(DEFAULT_LIST_PAGE_SIZE);
        if (error) throw error;
        return parseTickets(data);
      },
      {
        ttlMs: DEFAULT_CACHE_TTL_MS,
        timeoutMs: DEFAULT_NETWORK_TIMEOUT_MS,
        label: "Suporte",
        fallback: [],
      },
    ),
});

const COMMUNITY_CHAT_CACHE_KEY = "eb_cached_community_chat_v2";
const COMMUNITY_EVENTS_CACHE_KEY = "eb_cached_community_events_v2";
const TRADE_OFFERS_CACHE_KEY = "eb_cached_trade_offers_v2";

function readCachedCommunityChat(): CommunityChatMessage[] | null {
  return safeReadJson<CommunityChatMessage[] | null>(COMMUNITY_CHAT_CACHE_KEY, null);
}

function saveCachedCommunityChat(data: CommunityChatMessage[]): void {
  safeWriteJson(COMMUNITY_CHAT_CACHE_KEY, data.slice(-60));
}

function readCachedCommunityEvents(): CommunityEvent[] | null {
  return safeReadJson<CommunityEvent[] | null>(COMMUNITY_EVENTS_CACHE_KEY, null);
}

function saveCachedCommunityEvents(data: CommunityEvent[]): void {
  safeWriteJson(COMMUNITY_EVENTS_CACHE_KEY, data.slice(0, 40));
}

function readCachedTradeOffers(): TradeOffer[] | null {
  return safeReadJson<TradeOffer[] | null>(TRADE_OFFERS_CACHE_KEY, null);
}

function saveCachedTradeOffers(data: TradeOffer[]): void {
  safeWriteJson(TRADE_OFFERS_CACHE_KEY, data.slice(0, 40));
}

export const communityChatQuery = queryOptions({
  queryKey: ["community-chat"],
  queryFn: async (): Promise<CommunityChatMessage[]> =>
    fetchWithCacheAndTimeout(
      "community-chat",
      async () => {
        try {
          const { data, error } = await supabase
            .from("avisos_eb")
            .select("id, mensagem, autor_nick, criado_em, dados")
            .eq("tipo", "community_chat")
            .order("criado_em", { ascending: false })
            .limit(DEFAULT_LIST_PAGE_SIZE);
          if (!error && Array.isArray(data)) {
            const msgs = data
              .map((row) => {
                const d = (row.dados ?? {}) as Record<string, unknown>;
                const rawPalette = d["nickPalette"];
                return {
                  id: row.id,
                  userId: String(d["userId"] ?? ""),
                  nick: String(d["nick"] ?? row.autor_nick),
                  rank: String(d["rank"] ?? "Militar"),
                  equippedTag: typeof d["equippedTag"] === "string" ? d["equippedTag"] : null,
                  equippedFrame: typeof d["equippedFrame"] === "string" ? d["equippedFrame"] : null,
                  equippedNickEffect:
                    typeof d["equippedNickEffect"] === "string" ? d["equippedNickEffect"] : null,
                  nickPalette:
                    rawPalette && typeof rawPalette === "object" && !Array.isArray(rawPalette)
                      ? (parseExtraData({ nick_palette: rawPalette }).nick_palette ?? null)
                      : null,
                  isCreatorSender: Boolean(d["isCreatorSender"]),
                  message: String(d["message"] ?? row.mensagem),
                  createdAt: String(d["createdAt"] ?? row.criado_em),
                };
              })
              .reverse();
            saveCachedCommunityChat(msgs);
            return msgs;
          }
        } catch (err) {
          reportHealError("CommunityChat", err, "communityChatQuery");
        }
        return readCachedCommunityChat() ?? [];
      },
      {
        ttlMs: DEFAULT_CACHE_TTL_MS,
        timeoutMs: DEFAULT_NETWORK_TIMEOUT_MS,
        label: "Chat",
        fallback: readCachedCommunityChat() ?? [],
      },
    ),
  ...offlineSwrOptions<CommunityChatMessage[]>("community-chat", readCachedCommunityChat() ?? []),
});

export const communityEventsQuery = queryOptions({
  queryKey: ["community-events"],
  ...offlineSwrOptions<CommunityEvent[]>("community-events", readCachedCommunityEvents() ?? []),
  queryFn: async (): Promise<CommunityEvent[]> =>
    fetchWithCacheAndTimeout(
      "community-events",
      async () => {
        try {
          const { data, error } = await supabase
            .from("avisos_eb")
            .select("id, titulo, mensagem, categoria, autor_nick, criado_em, dados")
            .eq("tipo", "community_event")
            .order("criado_em", { ascending: false })
            .limit(DEFAULT_LIST_PAGE_SIZE);
          if (!error && Array.isArray(data)) {
            const events = data.map((row) => {
              const d = (row.dados ?? {}) as Record<string, unknown>;
              return {
                id: row.id,
                title: row.titulo,
                description: row.mensagem,
                location: String(d["location"] ?? "Quartel General"),
                category: String(d["category"] ?? row.categoria),
                startsAt: String(d["startsAt"] ?? row.criado_em),
                authorNick: row.autor_nick,
                createdAt: row.criado_em,
              };
            });
            saveCachedCommunityEvents(events);
            return events;
          }
        } catch (err) {
          reportHealError("CommunityEvents", err, "communityEventsQuery");
        }
        return readCachedCommunityEvents() ?? [];
      },
      {
        ttlMs: DEFAULT_CACHE_TTL_MS,
        timeoutMs: DEFAULT_NETWORK_TIMEOUT_MS,
        label: "Eventos",
        fallback: readCachedCommunityEvents() ?? [],
      },
    ),
});

export const tradeOffersQuery = queryOptions({
  queryKey: ["trade-offers"],
  ...offlineSwrOptions<TradeOffer[]>("trade-offers", readCachedTradeOffers() ?? []),
  queryFn: async (): Promise<TradeOffer[]> =>
    fetchWithCacheAndTimeout(
      "trade-offers",
      async () => {
        try {
          const { data, error } = await supabase
            .from("avisos_eb")
            .select("id, autor_nick, criado_em, dados")
            .eq("tipo", "trade_offer")
            .order("criado_em", { ascending: false })
            .limit(DEFAULT_LIST_PAGE_SIZE);
          if (!error && Array.isArray(data)) {
            const trades = data.map((row) => {
              const d = (row.dados ?? {}) as Record<string, unknown>;
              return {
                id: row.id,
                fromUserId: String(d["fromUserId"] ?? ""),
                fromNick: String(d["fromNick"] ?? row.autor_nick),
                offerCoins: Number(d["offerCoins"] ?? 0),
                offerItemId: typeof d["offerItemId"] === "string" ? d["offerItemId"] : null,
                requestCoins: Number(d["requestCoins"] ?? 0),
                requestItemId: typeof d["requestItemId"] === "string" ? d["requestItemId"] : null,
                note: String(d["note"] ?? ""),
                status: (d["status"] as TradeOffer["status"]) ?? "open",
                acceptedByNick:
                  typeof d["acceptedByNick"] === "string" ? d["acceptedByNick"] : null,
                createdAt: String(d["createdAt"] ?? row.criado_em),
              };
            });
            saveCachedTradeOffers(trades);
            return trades;
          }
        } catch (err) {
          reportHealError("TradeOffers", err, "tradeOffersQuery");
        }
        return readCachedTradeOffers() ?? [];
      },
      {
        ttlMs: DEFAULT_CACHE_TTL_MS,
        timeoutMs: DEFAULT_NETWORK_TIMEOUT_MS,
        label: "Trocas",
        fallback: readCachedTradeOffers() ?? [],
      },
    ),
});

export const auditLogsQuery = queryOptions({
  queryKey: ["audit-logs"],
  ...offlineSwrOptions<AuditLogEntry[]>("audit-logs", []),
  queryFn: async (): Promise<AuditLogEntry[]> =>
    fetchWithCacheAndTimeout(
      "audit-logs",
      async () => {
        const { data, error } = await supabase
          .from("avisos_eb")
          .select("id, titulo, mensagem, autor_nick, criado_em, dados")
          .eq("tipo", "audit_log")
          .order("criado_em", { ascending: false })
          .limit(DEFAULT_LIST_PAGE_SIZE);
        if (error) throw error;
        return data.map((row) => {
          const d = (row.dados ?? {}) as Record<string, unknown>;
          return {
            id: row.id,
            actorId: String(d["actorId"] ?? ""),
            actorNick: String(d["actorNick"] ?? row.autor_nick),
            action: String(d["action"] ?? row.titulo),
            target: String(d["target"] ?? ""),
            details: String(d["details"] ?? row.mensagem),
            createdAt: String(d["createdAt"] ?? row.criado_em),
          };
        });
      },
      {
        ttlMs: DEFAULT_CACHE_TTL_MS,
        timeoutMs: DEFAULT_NETWORK_TIMEOUT_MS,
        label: "Auditoria",
        fallback: [],
      },
    ),
});

async function fetchAdmin() {
  const [
    settingsS,
    ordersS,
    ledgerS,
    codesS,
    membersS,
    rolesS,
    eventItemsS,
    ticketsResS,
    auditResS,
  ] = await Promise.allSettled([
    supabase.from("app_settings").select("coin_discount, vip_discount").single(),
    supabase
      .from("pix_orders")
      .select(
        "id, product_name, division, amount_cents, discount_pct, proof_path, created_at, buyer:profiles!pix_orders_user_id_fkey(nick)",
      )
      .eq("status", "pending")
      .order("created_at")
      .limit(DEFAULT_LIST_PAGE_SIZE),
    supabase
      .from("bank_ledger")
      .select("id, kind, amount_cents, note, created_at")
      .order("created_at", { ascending: false })
      .limit(DEFAULT_LIST_PAGE_SIZE),
    supabase
      .from("promo_codes")
      .select("id, code, reward_kind, coins, max_uses, uses")
      .order("created_at", { ascending: false })
      .limit(DEFAULT_LIST_PAGE_SIZE),
    supabase
      .from("profiles")
      .select("id, nick, rank, coins, roblox_id, banned, cdp_cleared, extra_data")
      .order("nick")
      .limit(DEFAULT_LIST_PAGE_SIZE),
    supabase
      .from("user_roles")
      .select("user_id, role")
      .in("role", ["admin", "owner"])
      .limit(DEFAULT_LIST_PAGE_SIZE),
    fetchEventShopItems(),
    supabase
      .from("avisos_eb")
      .select("id, titulo, mensagem, categoria, autor_nick, criado_em, dados")
      .eq("tipo", "ticket")
      .order("criado_em", { ascending: false })
      .limit(DEFAULT_LIST_PAGE_SIZE),
    supabase
      .from("avisos_eb")
      .select("id, titulo, mensagem, autor_nick, criado_em, dados")
      .eq("tipo", "audit_log")
      .order("criado_em", { ascending: false })
      .limit(DEFAULT_LIST_PAGE_SIZE),
  ]);
  const roleRows =
    rolesS.status === "fulfilled" && !rolesS.value.error ? (rolesS.value.data ?? []) : [];
  // Creator (5858801016) nunca exibe nem salva tag "admin" no perfil.
  const roleOf = (id: string, robloxId: number | null) =>
    robloxId === CREATOR_ROBLOX_ID || roleRows.some((r) => r.user_id === id && r.role === "owner")
      ? ("owner" as const)
      : roleRows.some((r) => r.user_id === id && r.role === "admin")
        ? ("admin" as const)
        : null;
  const tickets =
    ticketsResS.status === "fulfilled" && !ticketsResS.value.error && ticketsResS.value.data
      ? parseTickets(ticketsResS.value.data)
      : [];
  const auditRows =
    auditResS.status === "fulfilled" && !auditResS.value.error ? (auditResS.value.data ?? []) : [];
  const auditLogs: AuditLogEntry[] = auditRows.map((row) => {
    const d = (row.dados ?? {}) as Record<string, unknown>;
    return {
      id: row.id,
      actorId: String(d["actorId"] ?? ""),
      actorNick: String(d["actorNick"] ?? row.autor_nick),
      action: String(d["action"] ?? row.titulo),
      target: String(d["target"] ?? ""),
      details: String(d["details"] ?? row.mensagem),
      createdAt: String(d["createdAt"] ?? row.criado_em),
    };
  });
  return {
    settings:
      settingsS.status === "fulfilled" && !settingsS.value.error && settingsS.value.data
        ? settingsS.value.data
        : { coin_discount: 0, vip_discount: 0 },
    orders:
      ordersS.status === "fulfilled" && !ordersS.value.error ? (ordersS.value.data ?? []) : [],
    ledger:
      ledgerS.status === "fulfilled" && !ledgerS.value.error ? (ledgerS.value.data ?? []) : [],
    codes: codesS.status === "fulfilled" && !codesS.value.error ? (codesS.value.data ?? []) : [],
    members: (membersS.status === "fulfilled" && !membersS.value.error
      ? (membersS.value.data ?? [])
      : []
    ).map((m) => ({ ...m, adminRole: roleOf(m.id, m.roblox_id) })),
    eventItems: eventItemsS.status === "fulfilled" ? eventItemsS.value : [],
    tickets,
    auditLogs,
  };
}
export type AdminData = Awaited<ReturnType<typeof fetchAdmin>>;
export const adminQuery = queryOptions({
  queryKey: ["admin"],
  queryFn: () =>
    fetchWithCacheAndTimeout("admin", () => fetchAdmin(), {
      ttlMs: DEFAULT_CACHE_TTL_MS,
      timeoutMs: DEFAULT_DB_BOOT_TIMEOUT_MS,
      label: "Admin",
    }),
  ...offlineSwrOptions<AdminData>("admin"),
});

async function fetchCreatorCommand() {
  const [
    adminDataS,
    shopItemsResS,
    vipProductsResS,
    fullProfilesResS,
    customRankResS,
    customDivResS,
    globalCfgResS,
    studioDataS,
    customSysResS,
  ] = await Promise.allSettled([
    fetchAdmin(),
    supabase.from("shop_items").select("*").order("sort"),
    supabase.from("vip_products").select("*").order("sort"),
    supabase.from("profiles").select("*").order("nick").limit(DEFAULT_LIST_PAGE_SIZE),
    supabase
      .from("avisos_eb")
      .select("dados")
      .eq("tipo", "custom_rank")
      .limit(DEFAULT_LIST_PAGE_SIZE),
    supabase
      .from("avisos_eb")
      .select("dados")
      .eq("tipo", "custom_division")
      .limit(DEFAULT_LIST_PAGE_SIZE),
    supabase.from("avisos_eb").select("dados").eq("tipo", "global_config").limit(1),
    fetchStudioData(),
    supabase
      .from("avisos_eb")
      .select("dados")
      .eq("tipo", "custom_system")
      .order("criado_em", { ascending: true })
      .limit(DEFAULT_LIST_PAGE_SIZE),
  ]);

  const adminData =
    adminDataS.status === "fulfilled"
      ? adminDataS.value
      : {
          settings: { coin_discount: 0, vip_discount: 0 },
          orders: [],
          ledger: [],
          codes: [],
          members: [],
          eventItems: [],
          tickets: [],
          auditLogs: [],
        };
  const customRankData =
    customRankResS.status === "fulfilled" && !customRankResS.value.error
      ? (customRankResS.value.data ?? [])
      : [];
  const customDivData =
    customDivResS.status === "fulfilled" && !customDivResS.value.error
      ? (customDivResS.value.data ?? [])
      : [];
  const globalCfgData =
    globalCfgResS.status === "fulfilled" && !globalCfgResS.value.error
      ? (globalCfgResS.value.data ?? [])
      : [];
  const studioData =
    studioDataS.status === "fulfilled" ? studioDataS.value : { items: [], approvals: [] };
  const customSysData =
    customSysResS.status === "fulfilled" && !customSysResS.value.error
      ? (customSysResS.value.data ?? [])
      : [];

  const customRanks: CustomRankRecord[] = customRankData
    .map((r) => r.dados as unknown as CustomRankRecord)
    .filter((d) => Boolean(d && typeof d.id === "string" && typeof d.name === "string"))
    .sort((a, b) => a.sortOrder - b.sortOrder || a.level - b.level);
  registerDynamicRanks(customRanks);

  const customDivisions: CustomDivisionRecord[] = customDivData
    .map((r) => r.dados as unknown as CustomDivisionRecord)
    .filter((d) => Boolean(d && typeof d.id === "string" && typeof d.code === "string"))
    .sort((a, b) => a.sortOrder - b.sortOrder);
  registerDynamicDivisions(customDivisions);

  const rawCfg = globalCfgData[0]?.dados as Partial<GlobalSystemConfig> | undefined;
  const globalConfig: GlobalSystemConfig = {
    ...DEFAULT_GLOBAL_CONFIG,
    ...(rawCfg && typeof rawCfg === "object" ? rawCfg : {}),
  };

  const customSystems: CustomSystemDefinition[] = customSysData
    .map((r) => r.dados as unknown as CustomSystemDefinition)
    .filter((d) => Boolean(d && typeof d.id === "string" && typeof d.slug === "string"));

  return {
    ...adminData,
    shopItems:
      shopItemsResS.status === "fulfilled" && !shopItemsResS.value.error
        ? (shopItemsResS.value.data ?? [])
        : [],
    vipProducts:
      vipProductsResS.status === "fulfilled" && !vipProductsResS.value.error
        ? (vipProductsResS.value.data ?? [])
        : [],
    fullProfiles:
      fullProfilesResS.status === "fulfilled" && !fullProfilesResS.value.error
        ? (fullProfilesResS.value.data ?? [])
        : [],
    customRanks,
    customDivisions,
    globalConfig,
    studioItems: studioData.items,
    studioApprovals: studioData.approvals,
    customSystems,
  };
}
export type CreatorCommandData = Awaited<ReturnType<typeof fetchCreatorCommand>>;
export const creatorCommandQuery = queryOptions({
  queryKey: ["creator-command"],
  queryFn: () =>
    fetchWithCacheAndTimeout("creator-command", () => fetchCreatorCommand(), {
      ttlMs: DEFAULT_CACHE_TTL_MS,
      timeoutMs: DEFAULT_DB_BOOT_TIMEOUT_MS,
      label: "Comando Creator",
    }),
  ...offlineSwrOptions<CreatorCommandData>("creator-command"),
});
