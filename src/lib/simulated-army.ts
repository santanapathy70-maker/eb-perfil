import { DIVISIONS } from "./divisions";
import { RANKS, type TrainingStatus } from "./ranks";
import type { CommunityChatMessage } from "./app-types";

export const SIMULATED_ARMY_COUNT = 200;

/** Patentes permitidas às 200 contas simuladas: 3º Sargento (índice 10) até Marechal (índice 26). */
export const SIMULATED_RANK_MIN_INDEX = 10;
export const SIMULATED_RANK_MAX_INDEX = 26;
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

const FIRST_NAMES = [
  "Sgt",
  "Sub",
  "Ten",
  "Cap",
  "Maj",
  "Cel",
  "Gen",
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

const SKIN_TONES = [
  "#f5cfa0",
  "#eab682",
  "#d99b66",
  "#c68642",
  "#a86a3e",
  "#8d5524",
  "#6b3e1b",
  "#f2c1a5",
  "#e0ac69",
  "#bd7d48",
] as const;

const HELMET_COLORS = [
  "#2f4f2f",
  "#3b5323",
  "#1f2937",
  "#374151",
  "#4b5320",
  "#1e3a2f",
  "#2d3748",
  "#3f4d36",
  "#27272a",
  "#14532d",
  "#312e2b",
  "#1b3b2b",
] as const;

const UNIFORM_COLORS = [
  "#1b3b20",
  "#264027",
  "#1f2d24",
  "#2f3e2e",
  "#17251d",
  "#364531",
  "#28362a",
  "#1a2a21",
] as const;

const ACCENT_COLORS = [
  "#eab308",
  "#22c55e",
  "#38bdf8",
  "#f97316",
  "#a3e635",
  "#94a3b8",
  "#fbbf24",
  "#34d399",
  "#f43f5e",
  "#60a5fa",
  "#e2e8f0",
  "#d97706",
] as const;

const BG_PALETTES = [
  ["#07140b", "#132c19"],
  ["#0b1320", "#172740"],
  ["#161209", "#2c220f"],
  ["#121614", "#222b26"],
  ["#0e1713", "#1b3327"],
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

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Gera uma skin SVG exclusiva estilo Roblox para cada uma das 200 contas (0 duplicatas garantido).
 */
export function createUniqueBotAvatarDataUrl(index: number): string {
  const idx = Math.max(0, Math.floor(index));
  const bg = BG_PALETTES[idx % BG_PALETTES.length]!;
  const skin = SKIN_TONES[(idx * 3 + 1) % SKIN_TONES.length]!;
  const helmet = HELMET_COLORS[(idx * 5 + 2) % HELMET_COLORS.length]!;
  const uniform = UNIFORM_COLORS[(idx * 7 + 3) % UNIFORM_COLORS.length]!;
  const accent = ACCENT_COLORS[(idx * 11 + 4) % ACCENT_COLORS.length]!;
  const eyeType = idx % 5; // 0: padrão, 1: óculos escuros, 2: visor tático, 3: cicatriz, 4: determinado
  const headgearType = (idx >> 2) % 5; // 0: capacete, 1: boina, 2: boné, 3: fone tático, 4: cabelo topete
  const accessoryType = (idx >> 4) % 4; // 0: estrela, 1: medalha, 2: divisa, 3: rádio
  const stripeHue = ((idx * 37) % 360).toFixed(0);
  const badgeCode = `B${String(idx + 1).padStart(3, "0")}`;

  const headgearSvg =
    headgearType === 0
      ? `<path d="M18 32c0-13 10-20 22-20s22 7 22 20H18z" fill="${helmet}" stroke="${accent}" stroke-width="1.6"/>
         <rect x="16" y="29" width="48" height="5" rx="2.5" fill="${accent}" opacity="0.85"/>`
      : headgearType === 1
        ? `<path d="M19 30c2-11 14-17 26-15 8 1 16 6 16 14l-42 1z" fill="${helmet}" stroke="${accent}" stroke-width="1.4"/>
           <circle cx="48" cy="23" r="3" fill="${accent}"/>`
        : headgearType === 2
          ? `<rect x="20" y="18" width="40" height="14" rx="5" fill="${helmet}"/>
             <rect x="16" y="28" width="46" height="4" rx="2" fill="${accent}"/>`
          : headgearType === 3
            ? `<path d="M17 34c0-13 10-21 23-21s23 8 23 21" fill="none" stroke="${accent}" stroke-width="3.2"/>
               <rect x="13" y="31" width="7" height="14" rx="3" fill="${helmet}" stroke="${accent}" stroke-width="1.2"/>
               <rect x="60" y="31" width="7" height="14" rx="3" fill="${helmet}" stroke="${accent}" stroke-width="1.2"/>`
            : `<path d="M20 31c1-12 9-18 20-18s19 6 20 18l-8-4-6 3-6-4-6 4-6-3z" fill="${helmet}"/>`;

  const faceSvg =
    eyeType === 1
      ? `<rect x="25" y="35" width="12" height="7" rx="2" fill="#0f172a" stroke="${accent}" stroke-width="1.2"/>
         <rect x="43" y="35" width="12" height="7" rx="2" fill="#0f172a" stroke="${accent}" stroke-width="1.2"/>
         <line x1="37" y1="38" x2="43" y2="38" stroke="${accent}" stroke-width="1.5"/>`
      : eyeType === 2
        ? `<rect x="24" y="34" width="32" height="8" rx="3" fill="#082f49" stroke="#38bdf8" stroke-width="1.4"/>
           <line x1="27" y1="38" x2="53" y2="38" stroke="#7dd3fc" stroke-width="1.3" opacity="0.85"/>`
        : eyeType === 3
          ? `<circle cx="32" cy="39" r="2.6" fill="#111827"/>
             <circle cx="48" cy="39" r="2.6" fill="#111827"/>
             <line x1="45" y1="33" x2="52" y2="44" stroke="#991b1b" stroke-width="1.6"/>`
          : `<circle cx="32" cy="39" r="2.7" fill="#111827"/>
             <circle cx="48" cy="39" r="2.7" fill="#111827"/>
             <circle cx="31.2" cy="38.2" r="0.9" fill="#ffffff"/>
             <circle cx="47.2" cy="38.2" r="0.9" fill="#ffffff"/>`;

  const chestSvg =
    accessoryType === 0
      ? `<polygon points="40,59 42,64 47,64 43,67 45,72 40,69 35,72 37,67 33,64 38,64" fill="${accent}"/>`
      : accessoryType === 1
        ? `<rect x="25" y="61" width="9" height="4" rx="1" fill="${accent}"/>
           <rect x="46" y="61" width="9" height="4" rx="1" fill="hsl(${stripeHue},75%,55%)"/>`
        : accessoryType === 2
          ? `<path d="M26 62l14 6 14-6" fill="none" stroke="${accent}" stroke-width="2.5"/>`
          : `<rect x="24" y="59" width="7" height="12" rx="1.5" fill="#111827" stroke="${accent}" stroke-width="1.2"/>
             <line x1="26" y1="54" x2="26" y2="59" stroke="${accent}" stroke-width="1.5"/>`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80" data-sim-skin="${badgeCode}">
  <defs>
    <linearGradient id="bg${idx}" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${bg[0]}"/>
      <stop offset="100%" stop-color="${bg[1]}"/>
    </linearGradient>
  </defs>
  <rect width="80" height="80" rx="14" fill="url(#bg${idx})"/>
  <circle cx="${18 + (idx % 45)}" cy="${16 + ((idx * 3) % 24)}" r="${10 + (idx % 9)}" fill="hsl(${stripeHue},70%,50%)" opacity="0.14"/>
  <rect x="16" y="54" width="48" height="26" rx="10" fill="${uniform}" stroke="${accent}" stroke-opacity="0.5" stroke-width="1.3"/>
  <rect x="34" y="49" width="12" height="9" rx="3" fill="${skin}"/>
  <rect x="21" y="25" width="38" height="28" rx="9" fill="${skin}" stroke="#000000" stroke-opacity="0.18" stroke-width="1"/>
  ${headgearSvg}
  ${faceSvg}
  <path d="M35 47q5 3 10 0" fill="none" stroke="#3f2718" stroke-width="1.6" stroke-linecap="round"/>
  ${chestSvg}
  <text x="68" y="75" text-anchor="end" font-family="monospace" font-size="6.5" fill="${accent}" opacity="0.72">${badgeCode}</text>
</svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/**
 * Escolhe patente entre 3º Sargento (10) e Marechal (26) garantindo no máximo 2 Marechais no total.
 */
function pickRankForBot(index: number): string {
  // No máximo 2 Marechais em todo o plantel de 200 contas
  if (index === 149 || index === 199) {
    return "Marechal";
  }
  const nonMarechal = SIMULATED_ALLOWED_RANKS.filter((r) => r !== "Marechal");
  // Distribuição realista: maior parte nas patentes intermediárias (3º Sgt a Coronel)
  const midTier = nonMarechal.slice(0, 12); // 3º Sgt até Coronel
  const highTier = nonMarechal.slice(12); // General de Brigada até General de Exército
  if (index % 14 === 0 && highTier.length > 0) {
    return highTier[(index / 14) % highTier.length]!;
  }
  return midTier[(index * 3 + 1) % midTier.length]!;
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
  const coinsEarned = 50 + (seed % 251); // 50..300 coins realistas por ação diária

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
      ? SIMULATED_ALLOWED_BANNERS[seed % (SIMULATED_ALLOWED_BANNERS.length - 1)]! // banner não-nulo
      : SIMULATED_ALLOWED_BANNERS[index % SIMULATED_ALLOWED_BANNERS.length]!;

  return { actionType, actionLabel, coinsEarned, boughtBanner };
}

/**
 * Auto-Reparo Individual por conta: se qualquer campo de uma conta simulada estiver corrompido,
 * repara exclusivamente essa conta dentro de try/catch sem derrubar as outras 199.
 */
export function selfHealAccount(
  account: SimulatedMemberRecord,
  marechalCounter = { count: 0 },
): SimulatedMemberRecord {
  try {
    let rank = String(account.rank ?? "");
    const allowedSet = new Set(SIMULATED_ALLOWED_RANKS);
    if (!allowedSet.has(rank)) {
      rank = "3º Sargento";
    }
    if (rank === "Marechal") {
      marechalCounter.count += 1;
      if (marechalCounter.count > 2) {
        rank = "General de Exército";
      }
    }

    let division = account.division;
    if (!division || !SIMULATED_ALLOWED_DIVISIONS.includes(division)) {
      division =
        SIMULATED_ALLOWED_DIVISIONS[account.simIndex % SIMULATED_ALLOWED_DIVISIONS.length]!;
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
      account.avatarDataUrl.startsWith("data:image/svg+xml")
        ? account.avatarDataUrl
        : createUniqueBotAvatarDataUrl(account.simIndex);

    extra["sim_avatar_svg"] = avatarDataUrl;
    extra["sim_online_24_7"] = true;

    return {
      ...account,
      rank,
      division,
      coins,
      avatarDataUrl,
      extra_data: extra,
    };
  } catch {
    const safeIdx = Math.max(0, Number(account?.simIndex) || 0);
    const fallbackSvg = createUniqueBotAvatarDataUrl(safeIdx);
    return {
      ...account,
      rank: "3º Sargento",
      division: SIMULATED_ALLOWED_DIVISIONS[0] ?? "INF",
      coins: 150,
      avatarDataUrl: fallbackSvg,
      extra_data: {
        training_status: "trained",
        equipped_banner: "banner_tatico_noturno",
        sim_avatar_svg: fallbackSvg,
        sim_online_24_7: true,
      },
    };
  }
}

function makeBotNick(index: number): string {
  const prefix = FIRST_NAMES[index % FIRST_NAMES.length]!;
  const surname = SURNAMES[(index * 7 + 3) % SURNAMES.length]!;
  const num = String(10 + ((index * 13) % 89));
  return `${prefix}${surname}${num}`;
}

export function getSimulatedArmySnapshot(options?: {
  enabled?: boolean;
  dateKey?: string;
  activeEventTheme?: string | null;
  now?: Date;
}): SimulatedMemberRecord[] {
  if (options?.enabled === false) return [];
  const now = options?.now ?? new Date();
  const dateKey = options?.dateKey ?? now.toISOString().slice(0, 10);
  const nowIso = now.toISOString();
  const marechalCounter = { count: 0 };

  const out: SimulatedMemberRecord[] = [];

  for (let i = 0; i < SIMULATED_ARMY_COUNT; i++) {
    const nick = makeBotNick(i);
    const warTitle = `${WAR_TITLES[(i * 3) % WAR_TITLES.length]!} ${(i % 9) + 1}`;
    const rank = pickRankForBot(i);
    const division = SIMULATED_ALLOWED_DIVISIONS[(i * 5 + 2) % SIMULATED_ALLOWED_DIVISIONS.length]!;
    const activity = computeSimulatedDailyActivity(i, dateKey, options?.activeEventTheme);
    const baseCoins = 600 + ((i * 197) % 14_500);
    const coins = baseCoins + activity.coinsEarned;
    const avatarDataUrl = createUniqueBotAvatarDataUrl(i);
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
        sim_avatar_svg: avatarDataUrl,
        sim_online_24_7: true,
        sim_daily_action: activity.actionLabel,
      },
    };

    out.push(selfHealAccount(rawRecord, marechalCounter));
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

const CHAT_TEMPLATES_GENERAL = [
  "Alguém online agora para fazer patrulha no mapa EB Exército Do Emperador [s10]?",
  "Acabei de bater a meta diária de moedas e equipar um banner tático novo!",
  "Tropa formada no QG, instrutores preparando o próximo TAF.",
  "Boa tarde militares! Foco no CDP para buscar a próxima patente.",
  "Quem já concluiu as missões diárias na aba Updates hoje?",
  "Divisão pronta para operação noturna no servidor principal!",
  "Treino básico começando em breve, mantenham o fardamento padrão.",
  "Consegui +220 Emperor Coins hoje na rotina da base!",
] as const;

/**
 * Gera mensagens diárias variadas no chat da comunidade vindas das contas simuladas online.
 */
export function getSimulatedChatMessages(options?: {
  enabled?: boolean;
  dateKey?: string;
  activeEventTheme?: string | null;
  activeEventTitle?: string | null;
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

  const eventLines = options?.activeEventTitle
    ? [
        `Evento ativo detectado: ${options.activeEventTitle}! Já peguei minha recompensa no Updates!`,
        `Partiu completar as missões do evento ${options.activeEventTitle} no mapa!`,
      ]
    : [];

  const allLines = [...eventLines, ...CHAT_TEMPLATES_GENERAL];
  const dayHash = hashSeed(dateKey);
  const chatBots = army.filter((b) => b.dailyAction === "chat").slice(0, 6);
  const picked = chatBots.length >= 4 ? chatBots : army.slice(0, 5);

  return picked.map((bot, idx) => {
    const minutesAgo = (picked.length - idx) * 7 + (dayHash % 5);
    const createdAt = new Date(now.getTime() - minutesAgo * 60_000).toISOString();
    const line = allLines[(dayHash + bot.simIndex + idx) % allLines.length]!;
    return {
      id: `sim_chat_${dateKey}_${bot.id}`,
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
  });
}
