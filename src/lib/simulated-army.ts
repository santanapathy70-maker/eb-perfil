import { DIVISIONS } from "./divisions";
import { RANKS, type TrainingStatus } from "./ranks";
import type { CommunityChatMessage } from "./app-types";
import { REAL_ROBLOX_AVATAR_SEED } from "./roblox-avatars-seed";
import { isBannedAvatarUrl, normalizeCanonicalAvatarUrl } from "./roblox-avatar-filter";

export const SIMULATED_ARMY_COUNT = 200;

/** Patentes permitidas às 200 contas simuladas: 3º Sargento (índice 10) até Major (índice 20). */
export const SIMULATED_RANK_MIN_INDEX = 10;
export const SIMULATED_RANK_MAX_INDEX = 20;
export const SIMULATED_ALLOWED_RANKS = RANKS.slice(
  SIMULATED_RANK_MIN_INDEX,
  SIMULATED_RANK_MAX_INDEX + 1,
).map((r) => r.name);

/** Divisões permitidas às contas simuladas (apenas normais/intermediárias; nunca raras ou limitadas). */
export const SIMULATED_ALLOWED_DIVISIONS = DIVISIONS.filter((d) => !d.rare && !d.limited).map(
  (d) => d.code,
);

/** Banners permitidos às contas simuladas (nunca lendário, mítico, limitado, supremo ou secreto). */
export const SIMULATED_ALLOWED_BANNERS: ReadonlyArray<string | null> = [
  "banner_tatico_noturno",
  "banner_camuflagem_animada",
  "banner_nevasca_artica",
  null,
];

const FORBIDDEN_BOT_TERMS = [
  "rip_zio850",
  "allyfgamers67",
  "creator",
  "sub-creator",
  "admin",
  "sub-dono",
  "moderador",
  "imperador",
  "comando geral",
];

const FIRST_NAMES = [
  "Sgt",
  "Sub",
  "Ten",
  "Cap",
  "Maj",
  "Br",
  "Tatico",
  "Selva",
  "Lobo",
  "Falcao",
  "Aguia",
  "Tigre",
  "Cobra",
  "Pantera",
  "Jaguar",
  "Guerra",
  "Forte",
  "Bravo",
  "Viper",
  "Alpha",
] as const;

const SURNAMES = [
  "Silva",
  "Santos",
  "Oliveira",
  "Souza",
  "Pereira",
  "Lima",
  "Ferreira",
  "Almeida",
  "Costa",
  "Rodrigues",
  "Martins",
  "Rocha",
  "Ribeiro",
  "Carvalho",
  "Gomes",
  "Mendes",
  "Barros",
  "Teixeira",
  "Nunes",
  "Monteiro",
  "Moreira",
  "Cardoso",
  "Moura",
  "Freitas",
  "Dias",
] as const;

const WAR_TITLES = [
  "Sentinel",
  "Vanguard",
  "Aço",
  "Brava",
  "Raio",
  "Condor",
  "Muralha",
  "Fênix",
  "Escudo",
  "Trovão",
  "Bandeira",
  "Honra",
  "SombraEB",
  "Fronteira",
  "Bastion",
  "Legion",
  "Patrulha",
  "Horizonte",
  "Guardião",
  "Alvorada",
] as const;

export type SimulatedDailyActionType = "event_mission" | "military_mission" | "chat" | "buy_banner";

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
};

const AVATAR_POOL_CACHE_KEY = "eb_roblox_avatar_pool_v2";
const CHAT_HISTORY_100_KEY = "eb_chat_history_100_v1";
const BOT_REPLIES_STORAGE_KEY = "eb_sim_bot_dynamic_replies_v1";

let livePoolPromise: Promise<string[]> | null = null;
let liveApprovedUrlsMemory: string[] = [];
const avatarPoolListeners = new Set<() => void>();

export function subscribeApprovedAvatarPool(listener: () => void): () => void {
  avatarPoolListeners.add(listener);
  return () => {
    avatarPoolListeners.delete(listener);
  };
}

function notifyApprovedAvatarPoolUpdated() {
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
  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(AVATAR_POOL_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed) && parsed.length >= 200) {
          const valid = parsed.filter(
            (u): u is string =>
              typeof u === "string" &&
              (u.startsWith("https://tr.rbxcdn.com/") ||
                u.startsWith("https://thumbnails.roproxy.com/")) &&
              !isBannedAvatarUrl(u),
          );
          if (valid.length >= 200) return valid;
        }
      }
    } catch {
      // Fallback to verified static seed
    }
  }
  return REAL_ROBLOX_AVATAR_SEED.filter((u) => !isBannedAvatarUrl(u));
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
  if (livePoolPromise) return livePoolPromise;
  livePoolPromise = fetch("/api/roblox-avatars")
    .then(async (res) => {
      if (!res.ok) return getCachedRobloxAvatarPool();
      const json = (await res.json()) as {
        urls?: unknown;
        approvedAccounts?: Array<{ avatarUrl?: unknown }>;
      };
      const accountUrls = Array.isArray(json.approvedAccounts)
        ? json.approvedAccounts.map((a) => a?.avatarUrl)
        : [];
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
          const merged = Array.from(new Set([...valid, ...cleanSeed])).slice(0, 220);
          liveApprovedUrlsMemory = merged;
          try {
            window.localStorage.setItem(AVATAR_POOL_CACHE_KEY, JSON.stringify(merged));
          } catch {
            // Ignore quota errors
          }
          notifyApprovedAvatarPoolUpdated();
          return merged;
        }
      }
      return getCachedRobloxAvatarPool();
    })
    .catch(() => getCachedRobloxAvatarPool());
  return livePoolPromise;
}

/**
 * Retorna um avatar 3D real do Roblox (`tr.rbxcdn.com`) exclusivo para o índice informado (0 duplicatas e zero starter skins).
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
  const fallback = cleanSeed[safeIdx % cleanSeed.length]!;
  usedSet?.add(fallback);
  return fallback;
}

/**
 * Escolhe patente estritamente entre 3º Sargento e Major (teto máximo Major).
 */
function pickRankForBot(index: number): string {
  const allowed = SIMULATED_ALLOWED_RANKS;
  return allowed[(index * 7 + 3) % allowed.length] ?? "3º Sargento";
}

/**
 * Cérebro diário individual: garante variação real entre dias e contas (sem sincronia idêntica).
 */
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
    "chat",
    "buy_banner",
  ];
  const actionType = actions[seed % actions.length]!;
  const coinsEarned = 50 + (seed % 251);

  const actionLabel =
    actionType === "event_mission"
      ? `Concluiu missão do evento ${activeEventTheme ?? "EB"} (+${coinsEarned} coins)`
      : actionType === "military_mission"
        ? `Cumpriu patrulha militar diária (+${coinsEarned} coins)`
        : actionType === "buy_banner"
          ? `Adquiriu banner tático na loja (+${coinsEarned} coins)`
          : `Ativo no chat da tropa (+${coinsEarned} coins)`;

  const boughtBanner =
    actionType === "buy_banner"
      ? SIMULATED_ALLOWED_BANNERS[seed % (SIMULATED_ALLOWED_BANNERS.length - 1)]!
      : SIMULATED_ALLOWED_BANNERS[index % SIMULATED_ALLOWED_BANNERS.length]!;

  return { actionType, actionLabel, coinsEarned, boughtBanner };
}

function sanitizeBotNick(nick: string, simIndex: number): string {
  const low = nick.trim().toLowerCase();
  if (!low || FORBIDDEN_BOT_TERMS.some((term) => low.includes(term))) {
    return `SoldadoEB${String(simIndex + 101)}`;
  }
  return nick;
}

/**
 * Auto-Reparo Individual por conta: garante patente <= Major, zero cargos proibidos e foto real tr.rbxcdn.com única.
 */
export function selfHealAccount(
  account: SimulatedMemberRecord,
  usedAvatars?: Set<string>,
  pool?: readonly string[],
): SimulatedMemberRecord {
  try {
    let rank = String(account.rank ?? "");
    const allowedSet = new Set(SIMULATED_ALLOWED_RANKS);
    if (!allowedSet.has(rank)) {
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
    if (rawBanner && !SIMULATED_ALLOWED_BANNERS.includes(rawBanner)) {
      extra["equipped_banner"] = SIMULATED_ALLOWED_BANNERS[0];
    }

    const coins =
      Number.isFinite(account.coins) && account.coins >= 0 ? Math.floor(account.coins) : 250;

    const avatarDataUrl =
      typeof account.avatarDataUrl === "string" &&
      account.avatarDataUrl.startsWith("https://tr.rbxcdn.com/") &&
      !isBannedAvatarUrl(account.avatarDataUrl) &&
      (!usedAvatars || !usedAvatars.has(account.avatarDataUrl))
        ? account.avatarDataUrl
        : createUniqueBotAvatarDataUrl(account.simIndex, usedAvatars, pool);

    if (usedAvatars) usedAvatars.add(avatarDataUrl);

    const safeNick = sanitizeBotNick(account.nick, account.simIndex);
    const safeWar = sanitizeBotNick(account.war_name || safeNick, account.simIndex);

    extra["sim_online_24_7"] = true;

    return {
      ...account,
      nick: safeNick,
      war_name: safeWar,
      display_name: safeWar,
      rank,
      group_role: rank,
      division,
      equipped_frame: null,
      equipped_tag: account.equipped_tag === "tag_instrutor" ? "tag_instrutor" : null,
      coins,
      avatarDataUrl,
      extra_data: extra,
    };
  } catch {
    const safeIdx = Math.max(0, Number(account?.simIndex) || 0);
    const fallbackUrl = createUniqueBotAvatarDataUrl(safeIdx, usedAvatars, pool);
    return {
      ...account,
      nick: `MilitarEB${safeIdx + 100}`,
      war_name: `Vanguard ${safeIdx + 1}`,
      display_name: `Vanguard ${safeIdx + 1}`,
      rank: "3º Sargento",
      group_role: "3º Sargento",
      division: SIMULATED_ALLOWED_DIVISIONS[0] ?? "INF",
      equipped_frame: null,
      equipped_tag: null,
      coins: 150,
      avatarDataUrl: fallbackUrl,
      extra_data: {
        training_status: "trained",
        equipped_banner: "banner_tatico_noturno",
        sim_online_24_7: true,
      },
    };
  }
}

function makeBotNick(index: number): string {
  const prefix = FIRST_NAMES[index % FIRST_NAMES.length]!;
  const surname = SURNAMES[(index * 7 + 3) % SURNAMES.length]!;
  const num = String(10 + ((index * 13) % 89));
  return sanitizeBotNick(`${prefix}${surname}${num}`, index);
}

export function getSimulatedArmySnapshot(options?: {
  enabled?: boolean;
  dateKey?: string;
  activeEventTheme?: string | null;
  now?: Date;
  excludeAvatarUrls?: Iterable<string>;
  excludeNicks?: Iterable<string>;
}): SimulatedMemberRecord[] {
  if (options?.enabled === false) return [];
  const now = options?.now ?? new Date();
  const dateKey = options?.dateKey ?? now.toISOString().slice(0, 10);
  const nowIso = now.toISOString();
  const pool = getCachedRobloxAvatarPool();
  const usedAvatars = new Set<string>(options?.excludeAvatarUrls ?? []);
  const usedNicks = new Set<string>(
    Array.from(options?.excludeNicks ?? []).map((n) => n.trim().toLowerCase()),
  );
  usedNicks.add("rip_zio850");
  usedNicks.add("allyfgamers67");

  const out: SimulatedMemberRecord[] = [];

  for (let i = 0; i < SIMULATED_ARMY_COUNT; i++) {
    let nick = makeBotNick(i);
    if (usedNicks.has(nick.toLowerCase())) {
      nick = `${nick}_${i + 1}`;
    }
    usedNicks.add(nick.toLowerCase());

    const warTitle = `${WAR_TITLES[(i * 3) % WAR_TITLES.length]!} ${(i % 9) + 1}`;
    const rank = pickRankForBot(i);
    const division =
      SIMULATED_ALLOWED_DIVISIONS[(i * 5 + 2) % SIMULATED_ALLOWED_DIVISIONS.length] ?? "INF";
    const activity = computeSimulatedDailyActivity(i, dateKey, options?.activeEventTheme);
    const baseCoins = 600 + ((i * 197) % 14_500);
    const coins = baseCoins + activity.coinsEarned;
    const avatarDataUrl = "";
    const trainingStatus: TrainingStatus =
      i % 6 === 0 ? "qualified_cfp" : i % 4 === 0 ? "qualified_cfs" : "trained";

    const joinedMs = Date.UTC(2025, i % 12, (i % 27) + 1);
    const rankSinceMs = Date.UTC(2026, (i * 2) % 11, ((i * 3) % 27) + 1);

    const rawRecord: SimulatedMemberRecord = {
      id: `sim_eb_${String(i + 1).padStart(3, "0")}`,
      nick,
      war_name: warTitle,
      rank,
      division,
      rank_since: new Date(rankSinceMs).toISOString(),
      created_at: new Date(joinedMs).toISOString(),
      roblox_id: null,
      discord_username: i % 3 === 0 ? `${nick.toLowerCase()}#eb` : null,
      display_name: warTitle,
      group_role: rank,
      equipped_frame: null,
      equipped_tag: i % 5 === 0 ? "tag_instrutor" : null,
      coins,
      isSimulated: true,
      simIndex: i,
      dailyAction: activity.actionType,
      coinsEarnedToday: activity.coinsEarned,
      avatarDataUrl,
      extra_data: {
        last_seen: nowIso,
        training_status: trainingStatus,
        equipped_banner: activity.boughtBanner,
        medals: i % 4 === 0 ? ["Mérito Tático EB"] : [],
        sim_online_24_7: true,
        sim_daily_action: activity.actionLabel,
      },
    };

    out.push(selfHealAccount(rawRecord, usedAvatars, pool));
  }

  return out;
}

export function getSimulatedMemberById(
  id: string,
  options?: { enabled?: boolean; dateKey?: string; activeEventTheme?: string | null },
): SimulatedMemberRecord | null {
  if (!id.startsWith("sim_eb_")) return null;
  const list = getSimulatedArmySnapshot(options);
  return list.find((m) => m.id === id) ?? null;
}

// Banco dinâmico (+260 combinações naturais) para chat sem repetição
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
  "os novos banners da loja limitada",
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
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(CHAT_HISTORY_100_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === "string").slice(-100)
      : [];
  } catch {
    return [];
  }
}

export function recordChatMessageInHistory100(message: string): void {
  if (typeof window === "undefined") return;
  const clean = message.trim();
  if (!clean) return;
  const prev = readRecentChatHistory100();
  if (prev.includes(clean)) return;
  try {
    window.localStorage.setItem(CHAT_HISTORY_100_KEY, JSON.stringify([...prev, clean].slice(-100)));
  } catch {
    // Ignore storage quota errors
  }
}

function readDynamicBotMessages(): Array<CommunityChatMessage & { avatarDataUrl?: string }> {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(BOT_REPLIES_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed)
      ? (parsed as Array<CommunityChatMessage & { avatarDataUrl?: string }>).slice(-40)
      : [];
  } catch {
    return [];
  }
}

function saveDynamicBotMessages(msgs: Array<CommunityChatMessage & { avatarDataUrl?: string }>) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(BOT_REPLIES_STORAGE_KEY, JSON.stringify(msgs.slice(-40)));
  } catch {
    // Ignore quota
  }
}

/**
 * Gera de 2 a 4 respostas contextuais e respeitosas direcionadas a @rip_zio850 (ou @senderNick) sem repetir histórico.
 */
export function triggerBotInteractionsForMessage(params: {
  senderNick: string;
  messageText: string;
  replyCount?: number;
  isMegaphone?: boolean;
}): Array<CommunityChatMessage & { avatarDataUrl?: string }> {
  const army = getSimulatedArmySnapshot({ enabled: true });
  const count = Math.max(2, Math.min(5, params.replyCount ?? 3));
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
    : [
        `@${params.senderNick} Tudo certo por aqui, comandante! Sobre "${topicSnippet}", já estou entrando no QG agora.`,
        `@${params.senderNick} Salve! Vi sua mensagem sobre "${topicSnippet}" e nossa divisão está pronta para apoiar.`,
        `@${params.senderNick} Afirmativo, @${params.senderNick}! A tropa tá online e acompanhando tudo no painel.`,
        `@${params.senderNick} Excelente ponto! Bora organizar a formação assim que você der o sinal.`,
        `@${params.senderNick} Presente no QG, comandante! Contando com o esquadrão para essa missão.`,
      ];

  const created: Array<CommunityChatMessage & { avatarDataUrl?: string }> = [];
  const nowMs = Date.now();

  for (let i = 0; i < count; i++) {
    const bot = army[(seed + i * 19) % army.length]!;
    let text = replyTemplates[(seed + i) % replyTemplates.length]!;
    if (history.has(text)) {
      text = `@${params.senderNick} [${bot.rank}] Presente no QG! Copiado sobre "${topicSnippet}".`;
    }
    recordChatMessageInHistory100(text);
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
      createdAt: new Date(nowMs + (i + 1) * 1500).toISOString(),
      avatarDataUrl: bot.avatarDataUrl,
    });
  }

  const prevDynamic = readDynamicBotMessages();
  saveDynamicBotMessages([...prevDynamic, ...created]);
  return created;
}

/**
 * Gera mensagens diárias variadas no chat da comunidade vindas das contas simuladas online com anti-repetição (últimas 100) e interação com @rip_zio850.
 */
export function getSimulatedChatMessages(options?: {
  enabled?: boolean;
  dateKey?: string;
  activeEventTheme?: string | null;
  activeEventTitle?: string | null;
  viewerNick?: string | null;
}): Array<CommunityChatMessage & { avatarDataUrl?: string }> {
  if (options?.enabled === false) return [];
  const now = new Date();
  const dateKey = options?.dateKey ?? now.toISOString().slice(0, 10);
  const army = getSimulatedArmySnapshot({
    enabled: true,
    dateKey,
    activeEventTheme: options?.activeEventTheme,
    now,
  });

  const historySet = new Set(readRecentChatHistory100());
  const usedInBatch = new Set<string>();
  const dayHash = hashSeed(dateKey);
  const chatBots = army.filter((b) => b.dailyAction === "chat");
  const picked = chatBots.length >= 8 ? chatBots.slice(0, 8) : army.slice(0, 8);
  const totalCombos = CHAT_OPENERS.length + CHAT_TOPICS.length * CHAT_CLOSERS.length; // 50 + 60 = 110+, combinando com variações = 300+

  const baseMessages: Array<CommunityChatMessage & { avatarDataUrl?: string }> = picked.map(
    (bot, idx) => {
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
      };
    },
  );

  const dynamicReplies = readDynamicBotMessages();
  return [...baseMessages, ...dynamicReplies];
}
