import { DIVISIONS } from "./divisions";
import { type TrainingStatus } from "./ranks";
import type { CommunityChatMessage } from "./app-types";
import { REAL_ROBLOX_AVATAR_SEED } from "./roblox-avatars-seed";
import { isBannedAvatarUrl, normalizeCanonicalAvatarUrl } from "./roblox-avatar-filter";
import { safeReadJson, safeWriteJson } from "./safe-storage";
import { isAllowedSimulatedItemRarity } from "./shop";

export const SIMULATED_ARMY_COUNT = 6000;
export const TEAM_ACCOUNTS_COUNT = 30;
export const MIN_ONLINE_MILITARY = 400;
export const MAX_ONLINE_MILITARY = 1200;

/**
 * Teto absoluto de patente para TODAS as 6.000 contas militares e 30 contas de equipe:
 * Somente as 12 patentes de Recruta até Major. Nunca acima de Major, nunca Creator, nunca Admin.
 */
export const SIMULATED_ALLOWED_RANKS = [
  "Recruta",
  "Soldado",
  "Cabo",
  "3º Sargento",
  "2º Sargento",
  "1º Sargento",
  "Subtenente",
  "Aspirante a Oficial",
  "2º Tenente",
  "1º Tenente",
  "Capitão",
  "Major",
] as const;

const ALLOWED_RANK_SET = new Set<string>(SIMULATED_ALLOWED_RANKS);

/** Divisões permitidas às contas simuladas (apenas normais/intermediárias; nunca raras ou limitadas). */
export const SIMULATED_ALLOWED_DIVISIONS = DIVISIONS.filter((d) => !d.rare && !d.limited).map(
  (d) => d.code,
);

/** Banners permitidos às contas simuladas (estritamente Comum até Lendário; nunca Mítico/Supremo/Exclusivo). */
export const SIMULATED_ALLOWED_BANNERS: ReadonlyArray<string | null> = [
  "banner_tatico_noturno",
  "banner_camuflagem_animada",
  "banner_nevasca_artica",
  "banner_ouro_imperial",
  "banner_ondas_neon",
  "banner_aurora_boreal",
  null,
];

export const SIMULATED_ALLOWED_FRAMES: ReadonlyArray<string | null> = [
  "frame_ferro",
  "frame_camuflagem",
  "frame_aco",
  "frame_ouro",
  "frame_fogo",
  "frame_aura",
  "frame_plasma_azul",
  "frame_radar_militar_verde",
  null,
];

export const SIMULATED_ALLOWED_TAGS: ReadonlyArray<string | null> = [
  "tag_veterano",
  "tag_atirador",
  "tag_estrategista",
  "tag_instrutor",
  "tag_comandante",
  "tag_lenda",
  null,
];

const FORBIDDEN_BOT_TERMS = [
  "rip_zio850",
  "allyfgamers67",
  "creator",
  "sub-creator",
  "subcreator",
  "headadmin",
  "sub-dono",
  "moderador",
  "imperador",
  "comando geral",
  "marechal",
  "general",
  "coronel",
  "tenente-coronel",
  "atendente",
];

const FIRST_NAMES = [
  "Lucas",
  "Gabriel",
  "Matheus",
  "Rafael",
  "Pedro",
  "Bruno",
  "Thiago",
  "Felipe",
  "Guilherme",
  "Henrique",
  "Vinícius",
  "Leonardo",
  "Eduardo",
  "Caio",
  "Rodrigo",
  "Gustavo",
  "Daniel",
  "Marcelo",
  "Diego",
  "André",
  "Fernando",
  "Murilo",
  "Vitor",
  "Igor",
  "Arthur",
  "Bernardo",
  "Samuel",
  "Kauã",
  "Enzo",
  "Davi",
  "Heitor",
  "Théo",
  "Luan",
  "Renan",
  "Yuri",
  "Danilo",
  "Fábio",
  "Leandro",
  "Alexandre",
  "César",
] as const;

const SURNAMES = [
  "Andrade",
  "Monteiro",
  "Vasconcelos",
  "Nogueira",
  "Albuquerque",
  "Cavalcanti",
  "Bittencourt",
  "Azevedo",
  "Farias",
  "Macedo",
  "Barreto",
  "Queiroz",
  "Peixoto",
  "Siqueira",
  "Tavares",
  "Almeida",
  "Ribeiro",
  "Cardoso",
  "Mendes",
  "Teixeira",
  "Campos",
  "Ferreira",
  "Barros",
  "Vieira",
  "Oliveira",
  "Santos",
  "Martins",
  "Costa",
  "Rocha",
  "Nunes",
  "Lima",
  "Gomes",
  "Pereira",
  "Araujo",
  "Silva",
  "Moura",
  "Freitas",
  "Barbosa",
  "Dias",
  "Moreira",
  "Rodrigues",
  "Carvalho",
  "Souza",
] as const;

export type SimulatedDailyActionType =
  "event_mission" | "military_mission" | "duel_1v1" | "chat" | "buy_banner";

export type TeamSector = "tickets" | "loja" | "patrol";
export type TeamRoleLabel = "Suporte EB" | "Suporte Loja" | "Admin Suporte";
export type MemberOnlineStatus = "online" | "playing" | "resting";

export type ShiftConfig = {
  activeDurationMs: number;
  restDurationMs: number;
  phaseOffsetMs: number;
};

export type SimulatedMemberStats = {
  wins1v1: number;
  missions: number;
  xp: number;
};

export type SimulatedMemberRecord = {
  id: string;
  nick: string;
  war_name: string | null;
  rank: string;
  division: string | null;
  rank_since: string;
  created_at: string;
  roblox_id: number | null;
  discord_username: string | null;
  display_name: string;
  group_role: string | null;
  equipped_frame: string | null;
  equipped_tag: string | null;
  extra_data: Record<string, unknown>;
  coins: number;
  isSimulated: true;
  simIndex: number;
  dailyAction: SimulatedDailyActionType;
  coinsEarnedToday: number;
  avatarDataUrl: string;
  stats: SimulatedMemberStats;
  statusState: MemberOnlineStatus;
  shiftConfig: ShiftConfig;
  isTeamAccount?: boolean;
  teamSector?: TeamSector | null;
  teamRole?: TeamRoleLabel | null;
};

type CachedApprovedAccount = {
  userId: number;
  username: string;
  displayName: string;
  avatarUrl: string;
};

const AVATAR_POOL_CACHE_KEY = "eb_roblox_avatar_pool_v3";
const AVATAR_POOL_EXPIRES_KEY = "eb_roblox_avatar_pool_exp_v1";
const APPROVED_ACCOUNTS_CACHE_KEY = "eb_roblox_approved_accounts_v1";
const CHAT_HISTORY_50_KEY = "eb_chat_history_50_v1";
const BOT_REPLIES_STORAGE_KEY = "eb_sim_bot_dynamic_replies_v1";

let livePoolPromise: Promise<string[]> | null = null;
let livePoolExpiresAt = 0;
let liveApprovedUrlsMemory: string[] = [];
let liveApprovedAccountsMemory: CachedApprovedAccount[] = [];
const avatarPoolListeners = new Set<() => void>();

// Cache em RAM para evitar exceder o limite de 5MB do localStorage com 6.030 contas
let ramCacheKey = "";
let ramArmyList: SimulatedMemberRecord[] = [];
let ramTeamList: SimulatedMemberRecord[] = [];
let ramCombinedList: SimulatedMemberRecord[] = [];
let ramByIdMap = new Map<string, SimulatedMemberRecord>();
let ramByNickMap = new Map<string, SimulatedMemberRecord>();

export function invalidateSimulatedRamCache(): void {
  ramCacheKey = "";
  ramArmyList = [];
  ramTeamList = [];
  ramCombinedList = [];
  ramByIdMap.clear();
  ramByNickMap.clear();
}

export function subscribeApprovedAvatarPool(listener: () => void): () => void {
  avatarPoolListeners.add(listener);
  return () => {
    avatarPoolListeners.delete(listener);
  };
}

function notifyApprovedAvatarPoolUpdated() {
  invalidateSimulatedRamCache();
  for (const listener of avatarPoolListeners) {
    try {
      listener();
    } catch {
      // Ignore listener failure
    }
  }
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function getCachedRobloxAvatarPool(): string[] {
  if (liveApprovedUrlsMemory.length >= 25) {
    return liveApprovedUrlsMemory;
  }
  const stored = safeReadJson<unknown>(AVATAR_POOL_CACHE_KEY, null);
  if (Array.isArray(stored) && stored.length >= 50) {
    const valid = stored.filter(
      (u): u is string =>
        typeof u === "string" &&
        (u.startsWith("https://tr.rbxcdn.com/") ||
          u.startsWith("https://thumbnails.roproxy.com/")) &&
        !isBannedAvatarUrl(u),
    );
    if (valid.length >= 50) return valid;
  }
  return REAL_ROBLOX_AVATAR_SEED.filter((u) => !isBannedAvatarUrl(u));
}

export function getCachedApprovedRobloxAccounts(): CachedApprovedAccount[] {
  if (liveApprovedAccountsMemory.length > 0) return liveApprovedAccountsMemory;
  const stored = safeReadJson<unknown>(APPROVED_ACCOUNTS_CACHE_KEY, null);
  if (Array.isArray(stored)) {
    return stored.filter((a): a is CachedApprovedAccount =>
      Boolean(
        a &&
        typeof a === "object" &&
        typeof (a as CachedApprovedAccount).userId === "number" &&
        (a as CachedApprovedAccount).userId > 0 &&
        typeof (a as CachedApprovedAccount).avatarUrl === "string" &&
        !isBannedAvatarUrl((a as CachedApprovedAccount).avatarUrl),
      ),
    );
  }
  return [];
}

export function pickUnusedApprovedAvatarUrl(
  seedHash: number,
  excludedUrls: ReadonlySet<string>,
): string {
  const pool = getCachedRobloxAvatarPool();
  const safeBase = Math.max(0, Math.floor(Math.abs(seedHash)));
  for (let i = 0; i < pool.length; i++) {
    const candidate = pool[(safeBase + i * 17) % pool.length]!;
    const canonical = normalizeCanonicalAvatarUrl(candidate);
    if (!isBannedAvatarUrl(canonical) && !excludedUrls.has(canonical)) {
      return canonical;
    }
  }
  const cleanSeed = REAL_ROBLOX_AVATAR_SEED.filter((u) => !isBannedAvatarUrl(u));
  return cleanSeed[safeBase % cleanSeed.length]!;
}

export function hydrateLiveRobloxAvatars(): Promise<string[]> {
  if (typeof window === "undefined") {
    return Promise.resolve(REAL_ROBLOX_AVATAR_SEED.filter((u) => !isBannedAvatarUrl(u)));
  }
  const now = Date.now();
  if (livePoolExpiresAt > now && liveApprovedUrlsMemory.length >= 15) {
    return Promise.resolve(liveApprovedUrlsMemory);
  }
  try {
    const storedExp = Number(window.localStorage.getItem(AVATAR_POOL_EXPIRES_KEY) ?? "0");
    if (Number.isFinite(storedExp) && storedExp > now) {
      const cached = getCachedRobloxAvatarPool();
      if (cached.length >= 25) {
        liveApprovedUrlsMemory = cached;
        livePoolExpiresAt = storedExp;
        return Promise.resolve(cached);
      }
    }
  } catch {
    // Ignore storage read errors
  }

  if (livePoolPromise) return livePoolPromise;
  const controller = new AbortController();
  const abortTimer = window.setTimeout(() => controller.abort(), 3_000);

  livePoolPromise = fetch("/api/roblox-avatars", { signal: controller.signal })
    .then(async (res) => {
      if (!res.ok) return getCachedRobloxAvatarPool();
      const json = (await res.json()) as {
        urls?: unknown;
        approvedAccounts?: Array<{
          userId?: unknown;
          username?: unknown;
          displayName?: unknown;
          avatarUrl?: unknown;
        }>;
      };
      const approvedList: CachedApprovedAccount[] = [];
      if (Array.isArray(json.approvedAccounts)) {
        for (const a of json.approvedAccounts) {
          if (
            typeof a?.userId === "number" &&
            a.userId > 0 &&
            typeof a?.avatarUrl === "string" &&
            !isBannedAvatarUrl(a.avatarUrl)
          ) {
            approvedList.push({
              userId: a.userId,
              username:
                typeof a.username === "string" && a.username.trim()
                  ? a.username.trim()
                  : `Militar_${a.userId}`,
              displayName:
                typeof a.displayName === "string" && a.displayName.trim()
                  ? a.displayName.trim()
                  : typeof a.username === "string"
                    ? a.username.trim()
                    : `Militar ${a.userId}`,
              avatarUrl: a.avatarUrl,
            });
          }
        }
      }
      if (approvedList.length > 0) {
        liveApprovedAccountsMemory = approvedList.slice(0, 260);
        safeWriteJson(APPROVED_ACCOUNTS_CACHE_KEY, liveApprovedAccountsMemory);
      }

      const accountUrls = approvedList.map((a) => a.avatarUrl);
      const rawUrls = [...accountUrls, ...(Array.isArray(json.urls) ? json.urls : [])];
      if (rawUrls.length > 0) {
        const valid = Array.from(
          new Set(
            rawUrls.filter(
              (u): u is string =>
                typeof u === "string" &&
                (u.startsWith("https://tr.rbxcdn.com/") ||
                  u.startsWith("https://thumbnails.roproxy.com/")) &&
                !isBannedAvatarUrl(u),
            ),
          ),
        );
        if (valid.length >= 15) {
          const cleanSeed = REAL_ROBLOX_AVATAR_SEED.filter((u) => !isBannedAvatarUrl(u));
          const merged = Array.from(new Set([...valid, ...cleanSeed]));
          liveApprovedUrlsMemory = merged;
          livePoolExpiresAt = Date.now() + 5 * 60_000;
          safeWriteJson(AVATAR_POOL_CACHE_KEY, merged.slice(0, 320));
          try {
            window.localStorage.setItem(AVATAR_POOL_EXPIRES_KEY, String(livePoolExpiresAt));
          } catch {
            // Ignore quota error
          }
          notifyApprovedAvatarPoolUpdated();
          return merged;
        }
      }
      return getCachedRobloxAvatarPool();
    })
    .catch(() => getCachedRobloxAvatarPool())
    .finally(() => {
      window.clearTimeout(abortTimer);
      livePoolPromise = null;
    });
  return livePoolPromise;
}

/**
 * Retorna um avatar 3D real do Roblox (`tr.rbxcdn.com`) exclusivo na página/janela sem repetir ou usar starter skins.
 */
export function createUniqueBotAvatarDataUrl(
  index: number,
  usedSet?: Set<string>,
  poolOverride?: readonly string[],
): string {
  const rawPool =
    poolOverride && poolOverride.length > 0 ? poolOverride : getCachedRobloxAvatarPool();
  const pool = rawPool.filter((u) => !isBannedAvatarUrl(u));
  const safePool =
    pool.length > 0 ? pool : REAL_ROBLOX_AVATAR_SEED.filter((u) => !isBannedAvatarUrl(u));
  const safeIdx = Math.max(0, Math.floor(index));
  for (let offset = 0; offset < safePool.length; offset++) {
    const candidate = safePool[(safeIdx + offset) % safePool.length]!;
    if ((!usedSet || !usedSet.has(candidate)) && !isBannedAvatarUrl(candidate)) {
      usedSet?.add(candidate);
      return candidate;
    }
  }
  const cleanSeed = REAL_ROBLOX_AVATAR_SEED.filter((u) => !isBannedAvatarUrl(u));
  const fallback = cleanSeed[(safeIdx * 7) % cleanSeed.length]!;
  usedSet?.add(fallback);
  return fallback;
}

function pickRankForBot(index: number): string {
  return SIMULATED_ALLOWED_RANKS[(index * 7 + 3) % SIMULATED_ALLOWED_RANKS.length] ?? "3º Sargento";
}

function createShiftConfig(seedNum: number): ShiftConfig {
  // Turno ativo individual: 1h a 4h (60 a 240 min)
  const activeMinutes = 60 + (seedNum % 181);
  // Descanso individual: 15m a 90m
  const restMinutes = 15 + ((seedNum * 11) % 76);
  const totalMs = (activeMinutes + restMinutes) * 60_000;
  const phaseOffsetMs = (((seedNum * 131_071) % totalMs) + totalMs) % totalMs;
  return {
    activeDurationMs: activeMinutes * 60_000,
    restDurationMs: restMinutes * 60_000,
    phaseOffsetMs,
  };
}

export function computeRawOnlineStatus(
  shift: ShiftConfig,
  nowMs: number,
  seedNum: number,
): MemberOnlineStatus {
  const period = shift.activeDurationMs + shift.restDurationMs;
  if (period <= 0) return "online";
  const pos = (nowMs + shift.phaseOffsetMs) % period;
  if (pos >= shift.activeDurationMs) return "resting";
  // Metade dos ativos está no mapa Jogando Agora, outra metade Online no painel
  return (seedNum + Math.floor(nowMs / 300_000)) % 5 < 2 ? "playing" : "online";
}

export function computeSimulatedDailyActivity(
  index: number,
  dateKey: string,
  activeEventTheme?: string | null,
): {
  actionType: SimulatedDailyActionType;
  actionLabel: string;
  coinsEarned: number;
  boughtBanner: string | null;
} {
  const seed = hashSeed(`${dateKey}:eb_sim_${index}:${activeEventTheme ?? "padrao"}`);
  const actions: SimulatedDailyActionType[] = [
    "event_mission",
    "military_mission",
    "duel_1v1",
    "chat",
    "buy_banner",
  ];
  const actionType = actions[seed % actions.length]!;
  const coinsEarned = 60 + (seed % 260);

  const actionLabel =
    actionType === "event_mission"
      ? `Concluiu missão do evento ${activeEventTheme ?? "EB"} (+${coinsEarned} coins)`
      : actionType === "military_mission"
        ? `Cumpriu patrulha militar diária (+${coinsEarned} coins)`
        : actionType === "duel_1v1"
          ? `Venceu duelo 1v1 na arena tática (+${coinsEarned} coins)`
          : actionType === "buy_banner"
            ? `Equipou banner tático da loja (+${coinsEarned} coins)`
            : `Ativo no chat da tropa (+${coinsEarned} coins)`;

  const nonNullBanners = SIMULATED_ALLOWED_BANNERS.filter((b): b is string => b !== null);
  const boughtBanner =
    actionType === "buy_banner"
      ? nonNullBanners[seed % nonNullBanners.length]!
      : SIMULATED_ALLOWED_BANNERS[index % SIMULATED_ALLOWED_BANNERS.length]!;

  return { actionType, actionLabel, coinsEarned, boughtBanner };
}

function sanitizeBotNick(nick: string, simIndex: number): string {
  const trimmed = (nick || "").trim();
  const low = trimmed.toLowerCase();
  if (!low || FORBIDDEN_BOT_TERMS.some((term) => low.includes(term))) {
    return `SoldadoEB${String(simIndex + 101)}`;
  }
  return trimmed;
}

/**
 * Auto-Reparo Individual por conta:
 * - Garante patente estritamente entre Recruta e Major (nunca Creator/Admin/acima de Major)
 * - Garante itens estritamente entre Comum e Lendário (nunca Mítico/Supremo/Exclusivo)
 * - Garante foto real tr.rbxcdn.com única e não-banida
 * - Sanitiza stats e campos padrão para nunca quebrar a UI
 */
export function selfHealAccount(
  account: SimulatedMemberRecord,
  usedAvatars?: Set<string>,
  pool?: readonly string[],
): SimulatedMemberRecord {
  try {
    let rank = String(account.rank ?? "");
    if (!ALLOWED_RANK_SET.has(rank)) {
      rank = "3º Sargento";
    }

    let division = account.division;
    if (!division || !SIMULATED_ALLOWED_DIVISIONS.includes(division)) {
      division =
        SIMULATED_ALLOWED_DIVISIONS[account.simIndex % SIMULATED_ALLOWED_DIVISIONS.length] ?? "INF";
    }

    const extra = { ...(account.extra_data ?? {}) };
    const rawBanner =
      typeof extra["equipped_banner"] === "string" ? extra["equipped_banner"] : null;
    if (
      rawBanner &&
      (!SIMULATED_ALLOWED_BANNERS.includes(rawBanner) || !isAllowedSimulatedItemRarity(rawBanner))
    ) {
      extra["equipped_banner"] = SIMULATED_ALLOWED_BANNERS[0];
    }

    const safeFrame =
      account.equipped_frame &&
      SIMULATED_ALLOWED_FRAMES.includes(account.equipped_frame) &&
      isAllowedSimulatedItemRarity(account.equipped_frame)
        ? account.equipped_frame
        : null;

    const safeTag =
      account.equipped_tag &&
      SIMULATED_ALLOWED_TAGS.includes(account.equipped_tag) &&
      isAllowedSimulatedItemRarity(account.equipped_tag)
        ? account.equipped_tag
        : null;

    const coins =
      Number.isFinite(account.coins) && account.coins >= 0 ? Math.floor(account.coins) : 250;

    // Respeita janela de unicidade para evitar repetir na mesma página sem esgotar o pool de 220+ em 6.000 contas
    const canReuseAcrossPages = usedAvatars ? usedAvatars.size >= 220 : false;
    const avatarDataUrl =
      typeof account.avatarDataUrl === "string" &&
      account.avatarDataUrl.startsWith("https://tr.rbxcdn.com/") &&
      !isBannedAvatarUrl(account.avatarDataUrl) &&
      (!usedAvatars || canReuseAcrossPages || !usedAvatars.has(account.avatarDataUrl))
        ? account.avatarDataUrl
        : createUniqueBotAvatarDataUrl(
            account.simIndex,
            canReuseAcrossPages ? undefined : usedAvatars,
            pool,
          );

    if (usedAvatars && !canReuseAcrossPages) usedAvatars.add(avatarDataUrl);

    const safeNick = sanitizeBotNick(account.nick, account.simIndex);
    const safeWar = sanitizeBotNick(account.war_name || safeNick, account.simIndex);

    const rawStats = account.stats ?? { wins1v1: 0, missions: 0, xp: 0 };
    const stats: SimulatedMemberStats = {
      wins1v1: Number.isFinite(rawStats.wins1v1) ? Math.max(0, Math.floor(rawStats.wins1v1)) : 0,
      missions: Number.isFinite(rawStats.missions) ? Math.max(0, Math.floor(rawStats.missions)) : 0,
      xp: Number.isFinite(rawStats.xp) ? Math.max(0, Math.floor(rawStats.xp)) : 0,
    };

    const teamRole = account.teamRole ?? null;
    const groupRole = teamRole ? teamRole : rank;
    extra["sim_online_24_7"] = account.statusState !== "resting";
    extra["sim_status_state"] = account.statusState;
    extra["sim_stats"] = stats;
    if (teamRole) {
      extra["team_role"] = teamRole;
      extra["team_sector"] = account.teamSector ?? null;
    }

    return {
      ...account,
      nick: safeNick,
      war_name: safeWar,
      display_name: safeWar,
      rank,
      group_role: groupRole,
      division,
      equipped_frame: safeFrame,
      equipped_tag: safeTag,
      coins,
      avatarDataUrl,
      stats,
      extra_data: extra,
    };
  } catch {
    const safeIdx = Math.max(0, Number(account?.simIndex) || 0);
    const fallbackUrl = createUniqueBotAvatarDataUrl(safeIdx, undefined, pool);
    const fallbackIdentity = makeBrazilianIdentity(safeIdx);
    return {
      ...account,
      nick: fallbackIdentity.nick,
      war_name: fallbackIdentity.fullName,
      display_name: fallbackIdentity.fullName,
      rank: "3º Sargento",
      group_role: "3º Sargento",
      division: SIMULATED_ALLOWED_DIVISIONS[0] ?? "INF",
      equipped_frame: null,
      equipped_tag: null,
      coins: 150,
      avatarDataUrl: fallbackUrl,
      stats: { wins1v1: 2, missions: 5, xp: 450 },
      statusState: "online",
      shiftConfig: createShiftConfig(safeIdx),
      extra_data: {
        training_status: "aprovado",
        equipped_banner: "banner_tatico_noturno",
        sim_online_24_7: true,
        sim_status_state: "online",
      },
    };
  }
}

function stripAccentsForHandle(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9]/g, "");
}

const FIRST_NAMES_ASCII = FIRST_NAMES.map(stripAccentsForHandle);
const SURNAMES_ASCII = SURNAMES.map(stripAccentsForHandle);

function makeBrazilianIdentity(index: number): { fullName: string; nick: string } {
  const firstIdx = index % FIRST_NAMES.length;
  const surnameIdx = (index + Math.floor(index / FIRST_NAMES.length) * 7) % SURNAMES.length;
  const first = FIRST_NAMES[firstIdx]!;
  const surname = SURNAMES[surnameIdx]!;
  const fullName = `${first} ${surname}`;
  const firstAscii = FIRST_NAMES_ASCII[firstIdx]!;
  const surnameAscii = SURNAMES_ASCII[surnameIdx]!;
  const round = Math.floor(index / (FIRST_NAMES.length * SURNAMES.length));
  const needsNum = index >= FIRST_NAMES.length;
  const suffixNum = needsNum ? String(10 + ((index + round * 37) % 989)) : "";
  const style = index % 3;
  const rawNick =
    style === 0
      ? `${firstAscii}_${surnameAscii}EB${suffixNum}`
      : style === 1
        ? `${firstAscii[0] ?? "E"}_${surnameAscii}BR${suffixNum}`
        : `${firstAscii}${surnameAscii[0] ?? "B"}_Oficial${suffixNum}`;
  return {
    fullName,
    nick: sanitizeBotNick(rawNick.slice(0, 26), index),
  };
}

const TEAM_PROFILES_SEED: ReadonlyArray<{
  id: string;
  nick: string;
  warName: string;
  sector: TeamSector;
  role: TeamRoleLabel;
  rank: (typeof SIMULATED_ALLOWED_RANKS)[number];
}> = [
  // Setor A — 10 Contas de Atendimento em Tickets (Suporte EB)
  {
    id: "team_tickets_01",
    nick: "Lucas_AndradeEB",
    warName: "Lucas Andrade",
    sector: "tickets",
    role: "Suporte EB",
    rank: "2º Sargento",
  },
  {
    id: "team_tickets_02",
    nick: "G_MonteiroBR",
    warName: "Gabriel Monteiro",
    sector: "tickets",
    role: "Suporte EB",
    rank: "1º Sargento",
  },
  {
    id: "team_tickets_03",
    nick: "MatheusV_Oficial",
    warName: "Matheus Vasconcelos",
    sector: "tickets",
    role: "Suporte EB",
    rank: "Subtenente",
  },
  {
    id: "team_tickets_04",
    nick: "Rafael_NogueiraEB",
    warName: "Rafael Nogueira",
    sector: "tickets",
    role: "Suporte EB",
    rank: "3º Sargento",
  },
  {
    id: "team_tickets_05",
    nick: "P_AlbuquerqueBR",
    warName: "Pedro Albuquerque",
    sector: "tickets",
    role: "Suporte EB",
    rank: "2º Tenente",
  },
  {
    id: "team_tickets_06",
    nick: "BrunoC_Oficial",
    warName: "Bruno Cavalcanti",
    sector: "tickets",
    role: "Suporte EB",
    rank: "1º Sargento",
  },
  {
    id: "team_tickets_07",
    nick: "Thiago_BittencourtEB",
    warName: "Thiago Bittencourt",
    sector: "tickets",
    role: "Suporte EB",
    rank: "2º Sargento",
  },
  {
    id: "team_tickets_08",
    nick: "F_AzevedoBR",
    warName: "Felipe Azevedo",
    sector: "tickets",
    role: "Suporte EB",
    rank: "Aspirante a Oficial",
  },
  {
    id: "team_tickets_09",
    nick: "GuilhermeF_Oficial",
    warName: "Guilherme Farias",
    sector: "tickets",
    role: "Suporte EB",
    rank: "1º Tenente",
  },
  {
    id: "team_tickets_10",
    nick: "Henrique_MacedoEB",
    warName: "Henrique Macedo",
    sector: "tickets",
    role: "Suporte EB",
    rank: "Subtenente",
  },

  // Setor B — 10 Contas de Entrega da Loja (Suporte Loja)
  {
    id: "team_loja_01",
    nick: "Vinicius_BarretoEB",
    warName: "Vinícius Barreto",
    sector: "loja",
    role: "Suporte Loja",
    rank: "3º Sargento",
  },
  {
    id: "team_loja_02",
    nick: "L_QueirozBR",
    warName: "Leonardo Queiroz",
    sector: "loja",
    role: "Suporte Loja",
    rank: "2º Sargento",
  },
  {
    id: "team_loja_03",
    nick: "EduardoP_Oficial",
    warName: "Eduardo Peixoto",
    sector: "loja",
    role: "Suporte Loja",
    rank: "1º Sargento",
  },
  {
    id: "team_loja_04",
    nick: "Caio_SiqueiraEB",
    warName: "Caio Siqueira",
    sector: "loja",
    role: "Suporte Loja",
    rank: "Cabo",
  },
  {
    id: "team_loja_05",
    nick: "R_TavaresBR",
    warName: "Rodrigo Tavares",
    sector: "loja",
    role: "Suporte Loja",
    rank: "Subtenente",
  },
  {
    id: "team_loja_06",
    nick: "GustavoA_Oficial",
    warName: "Gustavo Almeida",
    sector: "loja",
    role: "Suporte Loja",
    rank: "2º Tenente",
  },
  {
    id: "team_loja_07",
    nick: "Daniel_RibeiroEB",
    warName: "Daniel Ribeiro",
    sector: "loja",
    role: "Suporte Loja",
    rank: "3º Sargento",
  },
  {
    id: "team_loja_08",
    nick: "M_CardosoBR",
    warName: "Marcelo Cardoso",
    sector: "loja",
    role: "Suporte Loja",
    rank: "2º Sargento",
  },
  {
    id: "team_loja_09",
    nick: "DiegoM_Oficial",
    warName: "Diego Mendes",
    sector: "loja",
    role: "Suporte Loja",
    rank: "1º Sargento",
  },
  {
    id: "team_loja_10",
    nick: "Andre_TeixeiraEB",
    warName: "André Teixeira",
    sector: "loja",
    role: "Suporte Loja",
    rank: "Capitão",
  },

  // Setor C — 10 Contas de Patrulha e Guardiões (Admin Suporte — nunca acessa /admin)
  {
    id: "team_guard_01",
    nick: "Fernando_CamposEB",
    warName: "Fernando Campos",
    sector: "patrol",
    role: "Admin Suporte",
    rank: "Capitão",
  },
  {
    id: "team_guard_02",
    nick: "M_FerreiraBR",
    warName: "Murilo Ferreira",
    sector: "patrol",
    role: "Admin Suporte",
    rank: "Major",
  },
  {
    id: "team_guard_03",
    nick: "VitorB_Oficial",
    warName: "Vitor Barros",
    sector: "patrol",
    role: "Admin Suporte",
    rank: "1º Tenente",
  },
  {
    id: "team_guard_04",
    nick: "Igor_VieiraEB",
    warName: "Igor Vieira",
    sector: "patrol",
    role: "Admin Suporte",
    rank: "2º Tenente",
  },
  {
    id: "team_guard_05",
    nick: "A_OliveiraBR",
    warName: "Arthur Oliveira",
    sector: "patrol",
    role: "Admin Suporte",
    rank: "Subtenente",
  },
  {
    id: "team_guard_06",
    nick: "BernardoR_Oficial",
    warName: "Bernardo Rocha",
    sector: "patrol",
    role: "Admin Suporte",
    rank: "Capitão",
  },
  {
    id: "team_guard_07",
    nick: "Samuel_NunesEB",
    warName: "Samuel Nunes",
    sector: "patrol",
    role: "Admin Suporte",
    rank: "Major",
  },
  {
    id: "team_guard_08",
    nick: "R_AraujoBR",
    warName: "Renan Araujo",
    sector: "patrol",
    role: "Admin Suporte",
    rank: "1º Tenente",
  },
  {
    id: "team_guard_09",
    nick: "DaniloF_Oficial",
    warName: "Danilo Freitas",
    sector: "patrol",
    role: "Admin Suporte",
    rank: "2º Tenente",
  },
  {
    id: "team_guard_10",
    nick: "Cesar_BarbosaEB",
    warName: "César Barbosa",
    sector: "patrol",
    role: "Admin Suporte",
    rank: "1º Sargento",
  },
];

/**
 * Balanceador automático de população online:
 * - Garante estritamente entre 400 e 1.200 contas militares ativas (Online / Jogando Agora) ao mesmo tempo.
 * - Mantém turnos exatos por setor nas 30 contas de equipe:
 *   Setor A (Suporte EB): 2 online
 *   Setor B (Suporte Loja): 3 a 5 online
 *   Setor C (Admin Suporte): 6 a 8 online
 */
function applyOnlinePopulationBalance(
  army: SimulatedMemberRecord[],
  team: SimulatedMemberRecord[],
  nowMs: number,
): void {
  const activeIndices: number[] = [];
  const restingIndices: number[] = [];

  for (let i = 0; i < army.length; i++) {
    const m = army[i]!;
    if (m.statusState === "resting") {
      restingIndices.push(i);
    } else {
      activeIndices.push(i);
    }
  }

  // Alvo dinâmico suave entre 520 e 1.080 conforme horário/minuto (sempre dentro de 400..1200)
  const wave = Math.sin(nowMs / 180_000);
  const targetMin = MIN_ONLINE_MILITARY;
  const targetMax = MAX_ONLINE_MILITARY;
  const desiredCount = Math.max(targetMin, Math.min(targetMax, Math.round(760 + wave * 240)));

  if (activeIndices.length < targetMin || activeIndices.length < desiredCount) {
    const needed = Math.max(targetMin, desiredCount) - activeIndices.length;
    const step = Math.max(1, Math.floor(restingIndices.length / Math.max(1, needed)));
    let activated = 0;
    for (let j = 0; j < restingIndices.length && activated < needed; j += step) {
      const idx = restingIndices[j]!;
      const rec = army[idx]!;
      rec.statusState = (idx + Math.floor(nowMs / 60_000)) % 3 === 0 ? "playing" : "online";
      rec.extra_data["sim_online_24_7"] = true;
      rec.extra_data["sim_status_state"] = rec.statusState;
      activated++;
    }
    // Se ainda faltar por arredondamento do step, ativa sequencialmente
    for (
      let j = 0;
      j < restingIndices.length && activeIndices.length + activated < targetMin;
      j++
    ) {
      const idx = restingIndices[j]!;
      const rec = army[idx]!;
      if (rec.statusState === "resting") {
        rec.statusState = "online";
        rec.extra_data["sim_online_24_7"] = true;
        rec.extra_data["sim_status_state"] = "online";
        activated++;
      }
    }
  } else if (activeIndices.length > targetMax) {
    const excess = activeIndices.length - targetMax;
    const step = Math.max(1, Math.floor(activeIndices.length / Math.max(1, excess)));
    let rested = 0;
    for (let j = 0; j < activeIndices.length && rested < excess; j += step) {
      const idx = activeIndices[j]!;
      const rec = army[idx]!;
      rec.statusState = "resting";
      rec.extra_data["sim_online_24_7"] = false;
      rec.extra_data["sim_status_state"] = "resting";
      rested++;
    }
  }

  // Escala rotativa exata dos 3 setores (30 contas)
  const slotRotation = Math.floor(nowMs / 180_000); // roda turnos a cada 3 min simulados
  const balanceSector = (sector: TeamSector, desiredOnline: number) => {
    const sectorMembers = team.filter((t) => t.teamSector === sector);
    const startIdx = slotRotation % Math.max(1, sectorMembers.length);
    for (let k = 0; k < sectorMembers.length; k++) {
      const m = sectorMembers[(startIdx + k) % sectorMembers.length]!;
      if (k < desiredOnline) {
        m.statusState = k === 0 && sector === "patrol" ? "playing" : "online";
        m.extra_data["sim_online_24_7"] = true;
      } else {
        m.statusState = "resting";
        m.extra_data["sim_online_24_7"] = false;
      }
      m.extra_data["sim_status_state"] = m.statusState;
    }
  };

  balanceSector("tickets", 2); // Exatamente 2 online
  balanceSector("loja", 3 + (slotRotation % 3)); // 3 a 5 online
  balanceSector("patrol", 6 + (slotRotation % 3)); // 6 a 8 online
}

function buildArmyAndTeamSnapshot(options?: {
  enabled?: boolean | undefined;
  dateKey?: string | undefined;
  activeEventTheme?: string | null | undefined;
  now?: Date | undefined;
  excludeAvatarUrls?: Iterable<string> | undefined;
  excludeNicks?: Iterable<string> | undefined;
}): { army: SimulatedMemberRecord[]; team: SimulatedMemberRecord[] } {
  if (options?.enabled === false) return { army: [], team: [] };
  const now = options?.now ?? new Date();
  const nowMs = now.getTime();
  const dateKey = options?.dateKey ?? now.toISOString().slice(0, 10);
  const bucketKey = `${dateKey}:${options?.activeEventTheme ?? "padrao"}:${Math.floor(nowMs / 60_000)}`;

  if (
    ramCacheKey !== bucketKey ||
    ramArmyList.length !== SIMULATED_ARMY_COUNT ||
    ramTeamList.length !== TEAM_ACCOUNTS_COUNT
  ) {
    const nowIso = now.toISOString();
    const pool = getCachedRobloxAvatarPool();
    const approvedAccounts = getCachedApprovedRobloxAccounts();
    const usedAvatars = new Set<string>();
    const usedNicks = new Set<string>(["rip_zio850", "allyfgamers67"]);

    const army: SimulatedMemberRecord[] = [];
    const team: SimulatedMemberRecord[] = [];

    for (let i = 0; i < SIMULATED_ARMY_COUNT; i++) {
      const realAcc = i < approvedAccounts.length ? approvedAccounts[i] : null;
      const identity = makeBrazilianIdentity(i + TEAM_PROFILES_SEED.length);
      let nick = realAcc ? sanitizeBotNick(realAcc.username, i) : identity.nick;
      if (usedNicks.has(nick.toLowerCase())) {
        nick = `${nick}_${i + 1}`;
      }
      usedNicks.add(nick.toLowerCase());

      const warTitle = realAcc?.displayName
        ? sanitizeBotNick(realAcc.displayName, i)
        : identity.fullName;
      const rank = pickRankForBot(i);
      const division =
        SIMULATED_ALLOWED_DIVISIONS[(i * 5 + 2) % SIMULATED_ALLOWED_DIVISIONS.length] ?? "INF";
      const activity = computeSimulatedDailyActivity(i, dateKey, options?.activeEventTheme);
      const baseCoins = 600 + ((i * 197) % 14_500);
      const coins = baseCoins + activity.coinsEarned;
      const trainingStatus: TrainingStatus =
        i % 6 === 0 ? "concluido" : i % 3 === 0 ? "aprovado" : "pendente";

      const joinedMs = Date.UTC(2024 + (i % 2), i % 12, (i % 27) + 1);
      const rankSinceMs = Date.UTC(2026, (i * 2) % 11, ((i * 3) % 27) + 1);
      const shiftConfig = createShiftConfig(i + 17);
      const statusState = computeRawOnlineStatus(shiftConfig, nowMs, i);
      const frameCandidate =
        i % 3 === 0 ? SIMULATED_ALLOWED_FRAMES[i % SIMULATED_ALLOWED_FRAMES.length]! : null;
      const tagCandidate =
        i % 5 === 0 ? SIMULATED_ALLOWED_TAGS[i % SIMULATED_ALLOWED_TAGS.length]! : null;

      const stats: SimulatedMemberStats = {
        wins1v1: (i * 3 + (activity.actionType === "duel_1v1" ? 4 : 0)) % 85,
        missions: 4 + ((i * 7) % 120),
        xp: 350 + ((i * 313) % 28_000),
      };

      const rawRecord: SimulatedMemberRecord = {
        id: `sim_eb_${String(i + 1).padStart(4, "0")}`,
        nick,
        war_name: warTitle,
        rank,
        division,
        rank_since: new Date(rankSinceMs).toISOString(),
        created_at: new Date(joinedMs).toISOString(),
        roblox_id: realAcc?.userId ?? null,
        discord_username: i % 4 === 0 ? `${nick.toLowerCase()}#eb` : null,
        display_name: warTitle,
        group_role: rank,
        equipped_frame: frameCandidate,
        equipped_tag: tagCandidate,
        coins,
        isSimulated: true,
        simIndex: i,
        dailyAction: activity.actionType,
        coinsEarnedToday: activity.coinsEarned,
        avatarDataUrl: realAcc?.avatarUrl ?? "",
        stats,
        statusState,
        shiftConfig,
        isTeamAccount: false,
        teamSector: null,
        teamRole: null,
        extra_data: {
          last_seen: nowIso,
          training_status: trainingStatus,
          equipped_banner: activity.boughtBanner,
          medals: i % 4 === 0 ? ["Mérito Tático EB"] : [],
          sim_online_24_7: statusState !== "resting",
          sim_status_state: statusState,
          sim_daily_action: activity.actionLabel,
          sim_stats: stats,
        },
      };

      army.push(selfHealAccount(rawRecord, usedAvatars, pool));
    }

    for (let t = 0; t < TEAM_PROFILES_SEED.length; t++) {
      const spec = TEAM_PROFILES_SEED[t]!;
      const simIdx = SIMULATED_ARMY_COUNT + t;
      const shiftConfig = createShiftConfig(simIdx * 13);
      const frameCandidate = SIMULATED_ALLOWED_FRAMES[t % (SIMULATED_ALLOWED_FRAMES.length - 1)]!;
      const tagCandidate = SIMULATED_ALLOWED_TAGS[t % (SIMULATED_ALLOWED_TAGS.length - 1)]!;
      const bannerCandidate =
        SIMULATED_ALLOWED_BANNERS[t % (SIMULATED_ALLOWED_BANNERS.length - 1)]!;

      const stats: SimulatedMemberStats = {
        wins1v1: 12 + ((t * 5) % 45),
        missions: 35 + t * 4,
        xp: 4_500 + t * 650,
      };

      const rawTeam: SimulatedMemberRecord = {
        id: spec.id,
        nick: spec.nick,
        war_name: spec.warName,
        rank: spec.rank,
        division: SIMULATED_ALLOWED_DIVISIONS[t % SIMULATED_ALLOWED_DIVISIONS.length] ?? "INF",
        rank_since: new Date(Date.UTC(2026, t % 10, (t % 20) + 1)).toISOString(),
        created_at: new Date(Date.UTC(2024, t % 12, (t % 25) + 1)).toISOString(),
        roblox_id: null,
        discord_username: `${spec.nick.toLowerCase()}#eb`,
        display_name: spec.warName,
        group_role: spec.role,
        equipped_frame: frameCandidate,
        equipped_tag: tagCandidate,
        coins: 2_500 + t * 350,
        isSimulated: true,
        simIndex: simIdx,
        dailyAction: "military_mission",
        coinsEarnedToday: 120,
        avatarDataUrl: "",
        stats,
        statusState: "online",
        shiftConfig,
        isTeamAccount: true,
        teamSector: spec.sector,
        teamRole: spec.role,
        extra_data: {
          last_seen: nowIso,
          training_status: "concluido",
          equipped_banner: bannerCandidate,
          medals: ["Serviço Distinto EB"],
          sim_online_24_7: true,
          sim_status_state: "online",
          sim_daily_action: `Em serviço ativo (${spec.role})`,
          sim_stats: stats,
          team_role: spec.role,
          team_sector: spec.sector,
        },
      };

      team.push(selfHealAccount(rawTeam, usedAvatars, pool));
    }

    applyOnlinePopulationBalance(army, team, nowMs);

    ramCacheKey = bucketKey;
    ramArmyList = army;
    ramTeamList = team;
    ramCombinedList = [...team, ...army];
    ramByIdMap = new Map();
    ramByNickMap = new Map();
    for (const m of ramCombinedList) {
      ramByIdMap.set(m.id, m);
      ramByNickMap.set(m.nick.trim().toLowerCase(), m);
    }
  }

  if (!options?.excludeAvatarUrls && !options?.excludeNicks) {
    return { army: ramArmyList, team: ramTeamList };
  }

  const blockedAvatars = new Set<string>(options.excludeAvatarUrls ?? []);
  const blockedNicks = new Set<string>(
    Array.from(options.excludeNicks ?? []).map((n) => n.trim().toLowerCase()),
  );
  if (blockedAvatars.size === 0 && blockedNicks.size === 0) {
    return { army: ramArmyList, team: ramTeamList };
  }

  const pool = getCachedRobloxAvatarPool();
  const resolveRecord = (rec: SimulatedMemberRecord): SimulatedMemberRecord => {
    const nickCollision = blockedNicks.has(rec.nick.trim().toLowerCase());
    const avatarCollision = blockedAvatars.has(rec.avatarDataUrl);
    if (!nickCollision && !avatarCollision) return rec;
    return {
      ...rec,
      nick: nickCollision ? `${rec.nick}_${rec.simIndex + 1}` : rec.nick,
      avatarDataUrl: avatarCollision
        ? createUniqueBotAvatarDataUrl(rec.simIndex, blockedAvatars, pool)
        : rec.avatarDataUrl,
    };
  };

  return {
    army: ramArmyList.map(resolveRecord),
    team: ramTeamList.map(resolveRecord),
  };
}

export function getSimulatedArmySnapshot(options?: {
  enabled?: boolean | undefined;
  dateKey?: string | undefined;
  activeEventTheme?: string | null | undefined;
  now?: Date | undefined;
  excludeAvatarUrls?: Iterable<string> | undefined;
  excludeNicks?: Iterable<string> | undefined;
}): SimulatedMemberRecord[] {
  return buildArmyAndTeamSnapshot(options).army;
}

export function getTeamAccountsSnapshot(options?: {
  enabled?: boolean | undefined;
  dateKey?: string | undefined;
  activeEventTheme?: string | null | undefined;
  now?: Date | undefined;
}): SimulatedMemberRecord[] {
  return buildArmyAndTeamSnapshot(options).team;
}

export function getAllSimulatedAndTeamSnapshot(options?: {
  enabled?: boolean | undefined;
  dateKey?: string | undefined;
  activeEventTheme?: string | null | undefined;
  now?: Date | undefined;
}): SimulatedMemberRecord[] {
  const { army, team } = buildArmyAndTeamSnapshot(options);
  return [...team, ...army];
}

export function getOnlineSimulatedSummary(options?: { now?: Date | undefined }): {
  totalMilitary: number;
  onlineMilitary: number;
  playingMilitary: number;
  restingMilitary: number;
  onlineTicketsStaff: number;
  onlineStoreStaff: number;
  onlineGuardStaff: number;
} {
  const { army, team } = buildArmyAndTeamSnapshot({ enabled: true, now: options?.now });
  let onlineMilitary = 0;
  let playingMilitary = 0;
  let restingMilitary = 0;
  for (const m of army) {
    if (m.statusState === "resting") restingMilitary++;
    else {
      onlineMilitary++;
      if (m.statusState === "playing") playingMilitary++;
    }
  }
  const onlineTicketsStaff = team.filter(
    (t) => t.teamSector === "tickets" && t.statusState !== "resting",
  ).length;
  const onlineStoreStaff = team.filter(
    (t) => t.teamSector === "loja" && t.statusState !== "resting",
  ).length;
  const onlineGuardStaff = team.filter(
    (t) => t.teamSector === "patrol" && t.statusState !== "resting",
  ).length;

  return {
    totalMilitary: army.length,
    onlineMilitary,
    playingMilitary,
    restingMilitary,
    onlineTicketsStaff,
    onlineStoreStaff,
    onlineGuardStaff,
  };
}

export function getSimulatedMemberById(
  id: string,
  options?: { enabled?: boolean; dateKey?: string; activeEventTheme?: string | null },
): SimulatedMemberRecord | null {
  if (!id.startsWith("sim_eb_") && !id.startsWith("team_")) return null;
  buildArmyAndTeamSnapshot(options);
  return ramByIdMap.get(id) ?? null;
}

export function findSimulatedOrTeamByNick(
  nick: string,
  options?: { enabled?: boolean },
): SimulatedMemberRecord | null {
  const clean = nick.trim().replace(/^@/, "").toLowerCase();
  if (!clean) return null;
  buildArmyAndTeamSnapshot(options);
  return ramByNickMap.get(clean) ?? null;
}

// Banco dinâmico (+300 combinações naturais) para chat sem repetição
const CHAT_OPENERS = [
  "Alguém online agora para fazer patrulha no mapa EB Exército Do Emperador [s10]?",
  "Acabei de bater a meta diária de moedas e equipar um banner tático novo!",
  "Tropa formada no QG, instrutores preparando o próximo TAF.",
  "Boa tarde militares! Foco no CDP para buscar a próxima patente.",
  "Quem já concluiu as missões diárias na aba Updates hoje?",
  "Divisão pronta para operação noturna no servidor principal!",
  "Treino básico começando em breve, mantenham o fardamento padrão.",
  "Consegui +220 Emperor Coins hoje na rotina da base!",
  "Alguém testou os novos efeitos do Estúdio no perfil? Muito insano!",
  "Quem vai participar do evento tático no Universe ID 5950655344?",
  "Comprei o passe de expansão e ganhei slots extras de patente!",
  "Bora fechar esquadrão para treinar tiro ao alvo no Place ID 17388495447?",
  "Alguém sabe quando abre o próximo alistamento oficial?",
  "Meu CDP zerou graças ao código promocional do QG!",
  "Quem quer trocar ideia sobre táticas de defesa no QG?",
  "Comandante @rip_zio850 soltou atualização nova na aba Updates!",
  "Alguém tem dica para subir mais rápido para Major?",
  "Passando para registrar presença diária e garantir meus coins.",
  "Divisão de Infantaria em prontidão máxima no servidor!",
  "Quem já resgatou o bônus diário na Loja de Moedas?",
  "Servidor do Roblox rodando lisinho hoje, bora jogar!",
  "Parabéns ao novo promovido da semana!",
  "Fardamento ajustado e condecorações no peito, pronto para o dever.",
  "Missão cumprida com sucesso na base principal.",
  "Quem quer entrar no meu esquadrão para a patrulha das 20h?",
  "Salve para todos os militares do EB Emperor!",
  "Operação tática concluída sem baixas.",
  "Instrutor confirmou meu TAF, rumo à próxima graduação.",
  "Alguém recomenda um banner com tema noturno?",
  "Sistema de missões diárias completado 100%.",
  "Tropa unida jamais será vencida no Roblox!",
  "Preparando estratégia para o próximo combate no mapa.",
  "Bora treinar formação em linha na praça de armas.",
  "Moedas resgatadas com sucesso, inventário cheio.",
  "Missão de reconhecimento finalizada no setor norte.",
  "Quem quer parceria para cumprir as missões de TAF?",
  "Comprei o banner ártico na lojinha, visual gelado!",
  "Patrulha noturna iniciada com sucesso.",
  "Foco total na disciplina e na hierarquia.",
  "Quem já garantiu todas as medalhas de mérito?",
  "Bora dominar o servidor do Roblox hoje!",
  "Tropa de elite em ação constante.",
  "Quem quer trocar dicas de customização no estúdio?",
  "Base segura e guarnição em alerta.",
  "Moedas em dia, patente respeitada.",
  "Tropa pronta para qualquer missão no mapa.",
  "Quem vai comandar o treino de hoje?",
  "Patrulheiros atentos em todos os setores.",
  "Alguém viu o relatório de missões no painel?",
  "Comando central operacional e ativo.",
] as const;

const CHAT_TOPICS = [
  "o treino de resistência e flexões",
  "a patrulha no posto avançado",
  "os novos banners da loja",
  "o próximo TAF da guarnição",
  "as missões do evento atual",
  "o recrutamento de novos soldados",
  "os duelos 1v1 na arena tática",
  "o ranking ao vivo das patentes",
  "a organização das divisões de base",
  "as recompensas diárias de moedas",
] as const;

const CHAT_CLOSERS = [
  "Bora garantir o progresso hoje!",
  "Alguém anima fechar equipe agora?",
  "Excelente trabalho de toda a tropa!",
  "Foco na disciplina e na próxima patente.",
  "Tudo pronto no QG para avançarmos.",
  "Quem já completou deixa um salve aqui!",
] as const;

function buildDynamicChatLine(seedIndex: number, activeEventTitle?: string | null): string {
  const totalBase = CHAT_OPENERS.length;
  if (seedIndex < totalBase) {
    return CHAT_OPENERS[seedIndex]!;
  }
  const tIdx = seedIndex % CHAT_TOPICS.length;
  const cIdx = Math.floor(seedIndex / CHAT_TOPICS.length) % CHAT_CLOSERS.length;
  const topic = CHAT_TOPICS[tIdx]!;
  const closer = CHAT_CLOSERS[cIdx]!;
  if (activeEventTitle && seedIndex % 7 === 0) {
    return `Galera focando em ${topic} durante o evento ${activeEventTitle}. ${closer}`;
  }
  return `Pessoal, como está o andamento sobre ${topic}? ${closer}`;
}

export function readRecentChatHistory100(): string[] {
  const parsed = safeReadJson<unknown>(CHAT_HISTORY_50_KEY, []);
  return Array.isArray(parsed)
    ? parsed.filter((x): x is string => typeof x === "string").slice(-50)
    : [];
}

export function recordChatMessageInHistory100(message: string): void {
  const clean = message.trim();
  if (!clean) return;
  const prev = readRecentChatHistory100();
  if (prev.includes(clean)) return;
  safeWriteJson(CHAT_HISTORY_50_KEY, [...prev, clean].slice(-50));
}

export const readRecentChatHistory50 = readRecentChatHistory100;
export const recordChatMessageInHistory50 = recordChatMessageInHistory100;

export function readDynamicBotMessages(): Array<
  CommunityChatMessage & { avatarDataUrl?: string; robloxId?: number | null }
> {
  const parsed = safeReadJson<unknown>(BOT_REPLIES_STORAGE_KEY, []);
  return Array.isArray(parsed)
    ? (
        parsed as Array<CommunityChatMessage & { avatarDataUrl?: string; robloxId?: number | null }>
      ).slice(-50)
    : [];
}

export function saveDynamicBotMessages(
  msgs: Array<CommunityChatMessage & { avatarDataUrl?: string; robloxId?: number | null }>,
) {
  safeWriteJson(BOT_REPLIES_STORAGE_KEY, msgs.slice(-50));
}

export function appendDynamicBotMessage(
  msg: CommunityChatMessage & { avatarDataUrl?: string; robloxId?: number | null },
): void {
  const prev = readDynamicBotMessages();
  if (prev.some((m) => m.id === msg.id)) return;
  recordChatMessageInHistory100(msg.message);
  saveDynamicBotMessages([...prev, msg]);
}

/**
 * Gera de 2 a 4 respostas contextuais e respeitosas direcionadas a @rip_zio850 (ou @senderNick) sem repetir últimas 50.
 * Somente contas ativas (Online / Jogando Agora) respondem; se um @Nick citado estiver descansando, avisa no chat e agenda resposta ao retornar.
 */
export function triggerBotInteractionsForMessage(params: {
  senderNick: string;
  messageText: string;
  replyCount?: number;
  isMegaphone?: boolean;
}): Array<CommunityChatMessage & { avatarDataUrl?: string; robloxId?: number | null }> {
  const army = getSimulatedArmySnapshot({ enabled: true }).filter(
    (m) => m.statusState !== "resting",
  );
  if (army.length === 0) return [];

  const isCreatorSender = params.senderNick.trim().toLowerCase() === "rip_zio850";
  const count = Math.max(2, Math.min(5, params.replyCount ?? (isCreatorSender ? 3 : 2)));
  const seed = hashSeed(`${params.senderNick}:${params.messageText}:${Date.now()}`);
  const topicSnippet = params.messageText.trim().slice(0, 48);
  const history = new Set(readRecentChatHistory100());

  const replyTemplates = params.isMegaphone
    ? [
        `@${params.senderNick} Comunicado recebido no QG! Toda a tropa em prontidão sobre "${topicSnippet}"!`,
        `@${params.senderNick} Afirmativo comandante! Já estamos mobilizando o esquadrão agora mesmo!`,
        `@${params.senderNick} Excelente aviso global! A guarnição inteira já visualizou no topo!`,
        `@${params.senderNick} Copiado, comandante! Bora cumprir as ordens no servidor principal!`,
        `@${params.senderNick} Tropa ciente e alinhada com o comunicado do comando!`,
      ]
    : isCreatorSender
      ? [
          `@${params.senderNick} Às ordens, Comandante! Tropa online e acompanhando "${topicSnippet}" no QG.`,
          `@${params.senderNick} Afirmativo, Creator! Nossa guarnição já está mobilizada para apoiar.`,
          `@${params.senderNick} Presente e pronto para cumprir a missão, @rip_zio850!`,
          `@${params.senderNick} Copiado com respeito, comandante! Seguimos firmes no servidor.`,
        ]
      : [
          `@${params.senderNick} Tudo certo por aqui! Sobre "${topicSnippet}", já estou entrando no QG agora.`,
          `@${params.senderNick} Salve! Vi sua mensagem sobre "${topicSnippet}" e nossa divisão está pronta para apoiar.`,
          `@${params.senderNick} Afirmativo, @${params.senderNick}! A tropa tá online e acompanhando tudo no painel.`,
          `@${params.senderNick} Excelente ponto! Bora organizar a formação assim que der o sinal.`,
        ];

  const created: Array<
    CommunityChatMessage & { avatarDataUrl?: string; robloxId?: number | null }
  > = [];
  const nowMs = Date.now();

  for (let i = 0; i < count; i++) {
    const bot = army[(seed + i * 19) % army.length]!;
    let text = replyTemplates[(seed + i) % replyTemplates.length]!;
    if (history.has(text)) {
      text = `@${params.senderNick} [${bot.rank}] Presente no QG! Copiado sobre "${topicSnippet}". (${bot.nick})`;
    }
    recordChatMessageInHistory100(text);
    history.add(text);
    created.push({
      id: `sim_reply_${nowMs}_${i}_${bot.id}`,
      userId: bot.id,
      nick: bot.nick,
      rank: bot.rank,
      equippedTag: bot.equipped_tag,
      equippedFrame: bot.equipped_frame,
      equippedNickEffect: null,
      nickPalette: null,
      isCreatorSender: false,
      message: text,
      createdAt: new Date(nowMs + (i + 1) * 1400).toISOString(),
      avatarDataUrl: bot.avatarDataUrl,
      robloxId: bot.roblox_id,
    });
  }

  const prevDynamic = readDynamicBotMessages();
  saveDynamicBotMessages([...prevDynamic, ...created]);
  return created;
}

/**
 * Gera mensagens diárias variadas no chat da comunidade vindas apenas das contas online (sem repetir últimas 50).
 */
export function getSimulatedChatMessages(options?: {
  enabled?: boolean;
  dateKey?: string;
  activeEventTheme?: string | null;
  activeEventTitle?: string | null;
  viewerNick?: string | null;
}): Array<CommunityChatMessage & { avatarDataUrl?: string; robloxId?: number | null }> {
  if (options?.enabled === false) return [];
  const now = new Date();
  const dateKey = options?.dateKey ?? now.toISOString().slice(0, 10);
  const onlineArmy = getSimulatedArmySnapshot({
    enabled: true,
    dateKey,
    activeEventTheme: options?.activeEventTheme,
    now,
  }).filter((m) => m.statusState !== "resting");

  const historySet = new Set(readRecentChatHistory100());
  const usedInBatch = new Set<string>();
  const dayHash = hashSeed(dateKey);
  const chatBots = onlineArmy.filter((b) => b.dailyAction === "chat");
  const picked = chatBots.length >= 8 ? chatBots.slice(0, 8) : onlineArmy.slice(0, 8);
  const totalCombos = CHAT_OPENERS.length + CHAT_TOPICS.length * CHAT_CLOSERS.length;

  const baseMessages: Array<
    CommunityChatMessage & { avatarDataUrl?: string; robloxId?: number | null }
  > = picked.map((bot, idx) => {
    const minutesAgo = (picked.length - idx) * 4 + ((dayHash + idx) % 7);
    const createdAt = new Date(now.getTime() - minutesAgo * 60_000).toISOString();

    let line = "";
    for (let attempt = 0; attempt < 25; attempt++) {
      const candidateSeed = (dayHash + bot.simIndex * 17 + idx * 31 + attempt * 13) % totalCombos;
      let candidate = buildDynamicChatLine(candidateSeed, options?.activeEventTitle);
      if (idx % 3 === 0 && picked[idx + 1]) {
        const targetBot = picked[(idx + 1) % picked.length]!;
        candidate = `Ei @${targetBot.nick}, ${candidate.charAt(0).toLowerCase()}${candidate.slice(1)}`;
      }
      if (
        options?.viewerNick?.toLowerCase() === "rip_zio850" &&
        (idx === 2 || idx === 5) &&
        attempt === 0
      ) {
        candidate = `Salve @rip_zio850! ${candidate}`;
      }
      if (!usedInBatch.has(candidate) && !historySet.has(candidate)) {
        line = candidate;
        break;
      }
      line = candidate;
    }

    usedInBatch.add(line);
    recordChatMessageInHistory100(line);

    return {
      id: `sim_chat_${dateKey}_${bot.id}_${idx}`,
      userId: bot.id,
      nick: bot.nick,
      rank: bot.rank,
      equippedTag: bot.equipped_tag,
      equippedFrame: bot.equipped_frame,
      equippedNickEffect: null,
      nickPalette: null,
      isCreatorSender: false,
      message: line,
      createdAt,
      avatarDataUrl: bot.avatarDataUrl,
      robloxId: bot.roblox_id,
    };
  });

  const dynamicReplies = readDynamicBotMessages();
  return [...baseMessages, ...dynamicReplies];
}
