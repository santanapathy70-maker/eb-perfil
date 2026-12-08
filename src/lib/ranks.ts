// Patentes em ordem crescente. cdpDays = dias de espera (CDP) nessa patente antes da próxima promoção.
// `secret` = patente oculta da lista pública comum (aparece apenas para quem possui ou para o Creator).
// `creatorOnly` = apenas o Creator (5858801016 / rip_zio850) pode atribuir ou remover.
import type { CustomRankRecord } from "./app-types";
import { getStudioItem, type StudioItem } from "./studio";

export type RankDef = {
  name: string;
  short: string;
  group: string;
  cdpDays: number;
  level?: number;
  colorHex?: string;
  permissions?: string[];
  customId?: string;
  staff?: boolean;
  creatorOnly?: boolean;
  secret?: boolean;
  studioItem?: StudioItem;
};

export const RANKS: readonly RankDef[] = [
  // Praças Iniciais
  { name: "Civil / Visitante", short: "Civil", group: "Praças Iniciais", cdpDays: 0 },
  { name: "Alistado", short: "Al", group: "Praças Iniciais", cdpDays: 1 },
  { name: "Recruta", short: "Rec", group: "Praças Iniciais", cdpDays: 1 },
  { name: "Soldado", short: "Sd", group: "Praças Iniciais", cdpDays: 2 },
  { name: "Soldado de 1ª Classe", short: "Sd 1ª Cl", group: "Praças Iniciais", cdpDays: 2 },
  { name: "Soldado Engajado", short: "Sd Eng", group: "Praças Iniciais", cdpDays: 3 },
  { name: "Cabo", short: "Cb", group: "Praças Iniciais", cdpDays: 3 },
  // Taifeiros
  { name: "Taifeiro de 2ª Classe", short: "T2", group: "Taifeiros", cdpDays: 2 },
  { name: "Taifeiro de 1ª Classe", short: "T1", group: "Taifeiros", cdpDays: 3 },
  { name: "Taifeiro-Mor", short: "TM", group: "Taifeiros", cdpDays: 3 },
  // Graduados
  { name: "3º Sargento", short: "3º Sgt", group: "Graduados", cdpDays: 5 },
  { name: "2º Sargento", short: "2º Sgt", group: "Graduados", cdpDays: 5 },
  { name: "1º Sargento", short: "1º Sgt", group: "Graduados", cdpDays: 7 },
  { name: "Subtenente", short: "ST", group: "Graduados", cdpDays: 7 },
  // Praças Especiais
  { name: "Aluno de Formação", short: "CFS/EsPCEx/ESA/IME", group: "Praças Especiais", cdpDays: 7 },
  { name: "Cadete", short: "AMAN 1º-4º", group: "Praças Especiais", cdpDays: 10 },
  { name: "Aspirante a Oficial", short: "Asp", group: "Praças Especiais", cdpDays: 10 },
  // Oficiais Subalternos e Intermediários
  {
    name: "2º Tenente",
    short: "2º Ten",
    group: "Oficiais Subalternos e Intermediários",
    cdpDays: 10,
  },
  {
    name: "1º Tenente",
    short: "1º Ten",
    group: "Oficiais Subalternos e Intermediários",
    cdpDays: 14,
  },
  { name: "Capitão", short: "Cap", group: "Oficiais Subalternos e Intermediários", cdpDays: 14 },
  // Oficiais Superiores
  { name: "Major", short: "Maj", group: "Oficiais Superiores", cdpDays: 21 },
  { name: "Tenente-Coronel", short: "Ten Cel", group: "Oficiais Superiores", cdpDays: 21 },
  { name: "Coronel", short: "Cel", group: "Oficiais Superiores", cdpDays: 30 },
  // Oficiais Generais e Alto Comando
  {
    name: "General de Brigada",
    short: "Gen Bda",
    group: "Oficiais Generais e Alto Comando",
    cdpDays: 30,
  },
  {
    name: "General de Divisão",
    short: "Gen Div",
    group: "Oficiais Generais e Alto Comando",
    cdpDays: 45,
  },
  {
    name: "General de Exército",
    short: "Gen Ex",
    group: "Oficiais Generais e Alto Comando",
    cdpDays: 60,
  },
  { name: "Marechal", short: "Mar", group: "Oficiais Generais e Alto Comando", cdpDays: 0 },
  {
    name: "Comandante Geral / Alto Comando Supremo",
    short: "Cmd Geral",
    group: "Oficiais Generais e Alto Comando",
    cdpDays: 0,
  },
  {
    name: "Subcomandante Geral",
    short: "Subcmd Geral",
    group: "Oficiais Generais e Alto Comando",
    cdpDays: 0,
  },
  {
    name: "Chefe do Estado-Maior",
    short: "CEM",
    group: "Oficiais Generais e Alto Comando",
    cdpDays: 0,
  },
  // Cargos Especiais e Administração
  {
    name: "HeadAdmin",
    short: "HeadAdmin",
    group: "Cargos Especiais e Administração",
    cdpDays: 0,
    staff: true,
  },
  {
    name: "Zio Company",
    short: "ZIO",
    group: "Cargos Especiais e Administração",
    cdpDays: 0,
    staff: true,
    creatorOnly: true,
    secret: true,
  },
  {
    name: "Sub-Creator",
    short: "Sub-Creator",
    group: "Cargos Especiais e Administração",
    cdpDays: 0,
    staff: true,
    creatorOnly: true,
  },
  {
    name: "Creator",
    short: "Creator",
    group: "Cargos Especiais e Administração",
    cdpDays: 0,
    staff: true,
    creatorOnly: true,
  },
];

export const LIMITED_RANKS: readonly RankDef[] = [
  {
    name: "General Imperial",
    short: "Gen Imp",
    group: "Patentes Limitadas",
    cdpDays: 0,
  },
  {
    name: "Marechal Supremo",
    short: "Mar Sup",
    group: "Patentes Limitadas",
    cdpDays: 0,
  },
];

export const ALL_RANKS: readonly RankDef[] = [...RANKS, ...LIMITED_RANKS];
export const RANK_NAMES: string[] = RANKS.map((r) => r.name);
export const ALL_RANK_NAMES: string[] = ALL_RANKS.map((r) => r.name);

export function isStudioRank(rank: string): boolean {
  const st = getStudioItem(rank);
  return Boolean(st && st.kind === "rank");
}

export function isLimitedRank(rank: string): boolean {
  const norm = normalizeRankName(rank);
  return LIMITED_RANKS.some((r) => r.name === norm) || isStudioRank(rank);
}

export const PUBLIC_RANKS = RANKS.filter((r) => !r.secret);

/** Patentes agrupadas por círculo hierárquico (oculta patentes secretas). */
export const RANK_GROUPS: { group: string; ranks: string[] }[] = [];
for (const rank of PUBLIC_RANKS) {
  const last = RANK_GROUPS[RANK_GROUPS.length - 1];
  if (last && last.group === rank.group) last.ranks.push(rank.name);
  else RANK_GROUPS.push({ group: rank.group, ranks: [rank.name] });
}

let dynamicRankRegistry: CustomRankRecord[] = [];

export function registerDynamicRanks(items: CustomRankRecord[]): void {
  dynamicRankRegistry = [...items].sort((a, b) => a.sortOrder - b.sortOrder || a.level - b.level);
}

export function getDynamicRanks(): CustomRankRecord[] {
  return dynamicRankRegistry;
}

export function getAllDynamicRankDefs(): RankDef[] {
  const customDefs: RankDef[] = dynamicRankRegistry
    .filter((c) => !ALL_RANKS.some((b) => b.name.toLowerCase() === c.name.toLowerCase()))
    .map((c) => ({
      name: c.name,
      short: c.short || c.name,
      group: c.group || "Patentes do Creator",
      cdpDays: c.cdpDays,
      level: c.level,
      colorHex: c.colorHex,
      permissions: c.permissions,
      customId: c.id,
      staff: Boolean(c.staff),
      creatorOnly: Boolean(c.creatorOnly),
      secret: Boolean(c.secret),
    }));
  return [...ALL_RANKS, ...customDefs];
}

/** Conta do Roblox da Creator (rip_zio850). */
export const CREATOR_ROBLOX_ID = 5858801016;
export const CREATOR_NICK = "rip_zio850";

/** Patentes exclusivas que SOMENTE o Creator (5858801016) pode dar ou tirar. */
export const CREATOR_EXCLUSIVE_RANKS: string[] = RANKS.filter((r) => r.creatorOnly).map(
  (r) => r.name,
);

/** Patentes protegidas de comando/administração. */
export const PROTECTED_RANKS: string[] = RANKS.filter((r) => r.staff).map((r) => r.name);

export function isCreatorAccount(
  robloxId: number | null | undefined,
  nick?: string | null,
): boolean {
  return robloxId === CREATOR_ROBLOX_ID || (nick ? nick.toLowerCase() === CREATOR_NICK : false);
}

/** Normaliza nomes legados para os atuais ao calcular ordem hierárquica. */
export function normalizeRankName(rank: string): string {
  const aliases: Record<string, string> = {
    "Taifeiro 2ª Classe": "Taifeiro de 2ª Classe",
    "Taifeiro 1ª Classe": "Taifeiro de 1ª Classe",
    Aluno: "Aluno de Formação",
    "Sub-creator": "Sub-Creator",
    "Sub Creator": "Sub-Creator",
    Headmin: "HeadAdmin",
    HeadAdmin: "HeadAdmin",
    Zio: "Zio Company",
    "Comandante Supremo": "Comandante Geral / Alto Comando Supremo",
  };
  return aliases[rank] ?? rank;
}

/**
 * Nível hierárquico de autoridade do sistema:
 * Creator (100) > Sub-Creator (80) > Zio Company (60) > HeadAdmin (40) > Admin (30) > Oficiais (20) > Membro (10).
 */
export function privilegeLevel(
  rank: string,
  robloxId?: number | null,
  roles: readonly string[] = [],
  extraData?: unknown,
): number {
  const norm = normalizeRankName(rank);
  if (isCreatorAccount(robloxId) || norm === "Creator" || roles.includes("owner")) return 100;
  const { slots } = readSlotsFromExtra(extraData, norm, null);
  const allRanks = [norm, ...slots.map((s) => normalizeRankName(s.rank))];
  if (allRanks.includes("Sub-Creator")) return 80;
  if (allRanks.includes("Zio Company")) return 60;
  if (allRanks.includes("HeadAdmin")) return 40;
  if (roles.includes("admin")) return 30;
  if (roles.includes("instructor") || isOfficer(norm)) return 20;
  return 10;
}

/** Acesso exclusivo ao Painel de Comandos Especiais Zio: Zio Company, Sub-Creator e Creator. */
export function hasZioPanelAccess(
  rank: string,
  robloxId: number | null | undefined,
  extraData?: unknown,
): boolean {
  if (isCreatorAccount(robloxId)) return true;
  const norm = normalizeRankName(rank);
  if (norm === "Creator" || norm === "Sub-Creator" || norm === "Zio Company") return true;
  const { slots } = readSlotsFromExtra(extraData, norm, null);
  return slots.some((s) => {
    const sr = normalizeRankName(s.rank);
    return sr === "Creator" || sr === "Sub-Creator" || sr === "Zio Company";
  });
}

/**
 * Verifica se o ator (Creator, Sub-Creator ou Zio Company) pode agir sobre o alvo:
 * - Zio Company tem poderes acima de HeadAdmin e Admin, mas NUNCA pode alterar nem punir Creator ou Sub-Creator.
 * - Sub-Creator não pode alterar nem punir Creator.
 */
export function canZioActOnTarget(
  actorRank: string,
  actorRobloxId: number | null | undefined,
  actorExtra: unknown,
  targetRank: string,
  targetRobloxId: number | null | undefined,
  targetExtra?: unknown,
): boolean {
  if (isCreatorAccount(actorRobloxId) || normalizeRankName(actorRank) === "Creator") {
    return true;
  }
  const actorLevel = privilegeLevel(actorRank, actorRobloxId, [], actorExtra);
  if (actorLevel < 60) return false;
  if (isCreatorAccount(targetRobloxId)) return false;
  const targetLevel = privilegeLevel(targetRank, targetRobloxId, [], targetExtra);
  return actorLevel > targetLevel;
}

/** Patentes que podem ser concedidas no painel Zio (respeitando trava Creator/Sub-Creator). */
export function zioGrantableRanks(
  actorRank: string,
  actorRobloxId: number | null | undefined,
): string[] {
  const dynamicNames = dynamicRankRegistry.filter((c) => !c.creatorOnly).map((c) => c.name);
  if (isCreatorAccount(actorRobloxId) || normalizeRankName(actorRank) === "Creator") {
    return [...new Set([...ALL_RANK_NAMES, ...dynamicRankRegistry.map((c) => c.name)])];
  }
  return [
    ...new Set([
      ...RANK_NAMES.filter((r) => !CREATOR_EXCLUSIVE_RANKS.includes(r)),
      ...dynamicNames,
    ]),
  ];
}

/** Patentes visíveis para exibição pública; patente secreta aparece só para quem a possui ou para o Creator. */
export function isSecretRank(rank: string): boolean {
  const norm = normalizeRankName(rank);
  if (RANKS.some((r) => r.name === norm && r.secret)) return true;
  return dynamicRankRegistry.some((c) => c.name === norm && Boolean(c.secret));
}

export function visibleRankLabel(
  rank: string,
  viewerRobloxId: number | null,
  isSelf = false,
): string {
  if (isSecretRank(rank) && !isSelf && viewerRobloxId !== CREATOR_ROBLOX_ID) {
    return "Patente Confidencial";
  }
  return normalizeRankName(rank);
}

/** Patentes que este militar pode escolher ao registrar uma promoção. */
export function grantableRanks(robloxId: number | null) {
  const customAllowed = dynamicRankRegistry
    .filter((c) => robloxId === CREATOR_ROBLOX_ID || (!c.creatorOnly && !c.secret))
    .map((c) => c.name);
  const base =
    robloxId === CREATOR_ROBLOX_ID
      ? RANK_NAMES
      : RANK_NAMES.filter((r) => !CREATOR_EXCLUSIVE_RANKS.includes(r) && !isSecretRank(r));
  if (customAllowed.length === 0) return base;
  return [...new Set([...base, ...customAllowed])];
}

export function grantableRankGroups(robloxId: number | null) {
  const allowed = new Set(grantableRanks(robloxId));
  const groups: { group: string; ranks: string[] }[] = [];
  for (const rank of [...RANKS, ...getAllDynamicRankDefs().slice(ALL_RANKS.length)]) {
    if (!allowed.has(rank.name)) continue;
    const existing = groups.find((g) => g.group === rank.group);
    if (existing) existing.ranks.push(rank.name);
    else groups.push({ group: rank.group, ranks: [rank.name] });
  }
  return groups;
}

export function rankPosition(rank: string): number {
  const norm = normalizeRankName(rank);
  const idx = RANK_NAMES.indexOf(norm);
  if (idx >= 0) return idx;
  const limIdx = LIMITED_RANKS.findIndex((r) => r.name === norm);
  if (limIdx >= 0) return RANK_NAMES.indexOf("Chefe do Estado-Maior") + 1 + limIdx;
  const dyn = dynamicRankRegistry.find((c) => c.name === norm || c.id === rank);
  if (dyn) return Math.max(1, Math.min(30, Math.round((dyn.level / 100) * 29)));
  return -1;
}

/** Oficiais (2º Tenente em diante) e cargos especiais registram promoções e divisões. */
export function isOfficer(rank: string) {
  const norm = normalizeRankName(rank);
  const index = RANK_NAMES.indexOf(norm);
  const dyn = dynamicRankRegistry.find((c) => c.name === norm || c.id === rank);
  if (dyn && (dyn.level >= 55 || dyn.staff)) return true;
  return (
    (index >= RANK_NAMES.indexOf("2º Tenente") &&
      index <= RANK_NAMES.indexOf("Chefe do Estado-Maior")) ||
    isLimitedRank(norm) ||
    norm === "HeadAdmin" ||
    norm === "Zio Company" ||
    norm === "Sub-Creator" ||
    norm === "Creator"
  );
}

/** Patentes de alto escalão, administração ou exclusivas que recebem brilho metálico. */
export function isHighOrSpecialRank(rank: string): boolean {
  const norm = normalizeRankName(rank);
  if (isLimitedRank(norm) || isStudioRank(rank)) return true;
  const dyn = dynamicRankRegistry.find((c) => c.name === norm || c.id === rank);
  if (dyn && dyn.level >= 75) return true;
  const idx = RANK_NAMES.indexOf(norm);
  return idx >= RANK_NAMES.indexOf("General de Brigada");
}

export function rankInfo(rank: string): RankDef {
  const norm = normalizeRankName(rank);
  const builtIn = ALL_RANKS.find((r) => r.name === norm);
  if (builtIn) return builtIn;
  const dyn = dynamicRankRegistry.find((c) => c.name === norm || c.id === rank);
  if (dyn) {
    return {
      name: dyn.name,
      short: dyn.short || dyn.name,
      group: dyn.group || "Patentes do Creator",
      cdpDays: dyn.cdpDays,
      level: dyn.level,
      colorHex: dyn.colorHex,
      permissions: dyn.permissions,
      customId: dyn.id,
      staff: Boolean(dyn.staff),
      creatorOnly: Boolean(dyn.creatorOnly),
      secret: Boolean(dyn.secret),
    };
  }
  const st = getStudioItem(rank);
  if (st && st.kind === "rank") {
    return {
      name: st.name,
      short: st.shortText || st.name,
      group: "Estúdio de Criação",
      cdpDays: 0,
      studioItem: st,
    };
  }
  return {
    name: rank,
    short: rank,
    group: "Carreira",
    cdpDays: 0,
  };
}

// Cargos do grupo do Roblox que valem sempre por uma patente.
const GROUP_ROLE_RANKS: Record<string, string> = {
  Owner: "Creator",
  Creator: "Creator",
};

/**
 * Patente que um cargo do grupo do Roblox representa. `fixed` = o cargo sempre vale essa patente;
 * senão ela só serve de patente inicial de uma conta nova (nunca uma patente exclusiva do Creator).
 */
export function rankForGroupRole(role: string | null): { rank: string; fixed: boolean } | null {
  if (!role) return null;
  const mapped = GROUP_ROLE_RANKS[role];
  if (mapped) return { rank: mapped, fixed: true };
  const norm = normalizeRankName(role);
  return RANK_NAMES.includes(norm) &&
    !CREATOR_EXCLUSIVE_RANKS.includes(norm) &&
    norm !== "HeadAdmin"
    ? { rank: norm, fixed: false }
    : null;
}

export type TrainingStatus = "aprovado" | "pendente" | "concluido";

/** Status de Treinamento sincronizado automaticamente com a patente/cargo no grupo 739314350. */
export function syncTrainingStatusForRank(rank: string, groupRole: string | null): TrainingStatus {
  if (!groupRole) return "pendente";
  const norm = normalizeRankName(rank);
  if (norm === "Civil / Visitante" || norm === "Alistado" || norm === "Recruta") {
    return "pendente";
  }
  if (rankPosition(norm) >= RANK_NAMES.indexOf("3º Sargento")) {
    return "concluido";
  }
  return "aprovado";
}

export const TRAINING_STATUS_LABEL: Record<TrainingStatus, { label: string; emoji: string }> = {
  pendente: { label: "Pendente", emoji: "🟡" },
  aprovado: { label: "Aprovado", emoji: "🟢" },
  concluido: { label: "Concluído", emoji: "🎖️" },
};

const DAY = 86_400_000;

export type CdpProgress = {
  nextRank: string | null;
  percent: number;
  daysLeft: number;
  ready: boolean;
};

/** Quanto do tempo de espera (CDP) da patente atual já foi cumprido; `cleared` = CDP zerado. */
export function cdpProgress(rank: string, since: Date, now: Date, cleared = false): CdpProgress {
  const norm = normalizeRankName(rank);
  const index = RANKS.findIndex((r) => r.name === norm);
  const current = RANKS[index];
  const next = RANKS[index + 1];
  if (!current || !next || current.cdpDays === 0 || next.staff) {
    return { nextRank: null, percent: 100, daysLeft: 0, ready: false };
  }
  if (cleared) return { nextRank: next.name, percent: 100, daysLeft: 0, ready: true };
  const total = current.cdpDays * DAY;
  const elapsed = Math.max(0, now.getTime() - since.getTime());
  return {
    nextRank: next.name,
    percent: Math.min(100, Math.floor((elapsed / total) * 100)),
    daysLeft: Math.max(0, Math.ceil((total - elapsed) / DAY)),
    ready: elapsed >= total,
  };
}

export type RankSlot = {
  slot: number;
  rank: string;
  division: string | null;
  banner: string | null;
  tag: string | null;
  title: string | null;
};

export const SLOT_COIN_PRICE = 3000;
export const SLOT_PIX_CENTS = 980;
export const MAX_SLOTS = 5;
export const CREATOR_ABSOLUTE_MAX_SLOTS = 10;

export function readSlotsFromExtra(
  extra: unknown,
  primaryRank: string,
  primaryDivision: string | null,
  fallbackBanner?: string | null,
  fallbackTag?: string | null,
): { maxSlots: number; activeSlot: number; slots: RankSlot[] } {
  const obj = typeof extra === "object" && extra !== null ? (extra as Record<string, unknown>) : {};
  const rawMax = Number(obj["max_slots"] ?? 1);
  const maxSlots = Number.isFinite(rawMax)
    ? Math.min(CREATOR_ABSOLUTE_MAX_SLOTS, Math.max(1, rawMax))
    : 1;
  const rawActive = Number(obj["active_slot"] ?? 1);
  const activeSlot = Number.isFinite(rawActive) ? Math.min(maxSlots, Math.max(1, rawActive)) : 1;
  const rawSlots = Array.isArray(obj["slots"]) ? obj["slots"] : [];
  const slot1Meta = rawSlots.find(
    (s): s is Record<string, unknown> =>
      typeof s === "object" && s !== null && Number((s as Record<string, unknown>)["slot"]) === 1,
  );
  const slot1Banner =
    typeof obj["slot1_banner"] === "string"
      ? obj["slot1_banner"]
      : typeof slot1Meta?.["banner"] === "string"
        ? slot1Meta["banner"]
        : (fallbackBanner ??
          (typeof obj["equipped_banner"] === "string" ? obj["equipped_banner"] : null));
  const slot1Tag =
    typeof obj["slot1_tag"] === "string"
      ? obj["slot1_tag"]
      : typeof slot1Meta?.["tag"] === "string"
        ? slot1Meta["tag"]
        : (fallbackTag ?? null);
  const slot1Title =
    typeof obj["slot1_title"] === "string"
      ? obj["slot1_title"]
      : typeof slot1Meta?.["title"] === "string"
        ? slot1Meta["title"]
        : null;

  const slots: RankSlot[] = [
    {
      slot: 1,
      rank: typeof slot1Meta?.["rank"] === "string" ? slot1Meta["rank"] : primaryRank,
      division:
        typeof slot1Meta?.["division"] === "string" ? slot1Meta["division"] : primaryDivision,
      banner: slot1Banner ?? null,
      tag: slot1Tag ?? null,
      title: slot1Title ?? null,
    },
  ];
  for (let i = 2; i <= maxSlots; i++) {
    const found = rawSlots.find(
      (s): s is Record<string, unknown> =>
        typeof s === "object" && s !== null && Number((s as Record<string, unknown>)["slot"]) === i,
    );
    slots.push({
      slot: i,
      rank: typeof found?.["rank"] === "string" ? found["rank"] : "Recruta",
      division: typeof found?.["division"] === "string" ? found["division"] : null,
      banner: typeof found?.["banner"] === "string" ? found["banner"] : null,
      tag: typeof found?.["tag"] === "string" ? found["tag"] : null,
      title: typeof found?.["title"] === "string" ? found["title"] : null,
    });
  }
  return { maxSlots, activeSlot, slots };
}

export function readMedalsFromExtra(extra: unknown): string[] {
  const obj = typeof extra === "object" && extra !== null ? (extra as Record<string, unknown>) : {};
  if (!Array.isArray(obj["medals"])) return [];
  return obj["medals"].filter((m): m is string => typeof m === "string");
}

export function readSlotCosmetics(
  extra: unknown,
  slotNum: number,
): { nickEffect: string | null; specialDivision: string | null } {
  const obj = typeof extra === "object" && extra !== null ? (extra as Record<string, unknown>) : {};
  const rawSlots = Array.isArray(obj["slots"]) ? obj["slots"] : [];
  const found = rawSlots.find(
    (s): s is Record<string, unknown> =>
      typeof s === "object" &&
      s !== null &&
      Number((s as Record<string, unknown>)["slot"]) === slotNum,
  );
  const nickEffect =
    typeof found?.["nick_effect"] === "string"
      ? found["nick_effect"]
      : slotNum === 1
        ? typeof obj["slot1_nick_effect"] === "string"
          ? obj["slot1_nick_effect"]
          : typeof obj["equipped_nick_effect"] === "string"
            ? obj["equipped_nick_effect"]
            : null
        : null;
  const specialDivision =
    typeof found?.["special_division"] === "string"
      ? found["special_division"]
      : slotNum === 1
        ? typeof obj["slot1_special_division"] === "string"
          ? obj["slot1_special_division"]
          : typeof obj["equipped_special_division"] === "string"
            ? obj["equipped_special_division"]
            : null
        : null;
  return { nickEffect: nickEffect ?? null, specialDivision: specialDivision ?? null };
}

export function readSlotFrame(
  extra: unknown,
  slotNum: number,
  fallbackFrame?: string | null,
): string | null {
  const obj = typeof extra === "object" && extra !== null ? (extra as Record<string, unknown>) : {};
  const rawSlots = Array.isArray(obj["slots"]) ? obj["slots"] : [];
  const found = rawSlots.find(
    (s): s is Record<string, unknown> =>
      typeof s === "object" &&
      s !== null &&
      Number((s as Record<string, unknown>)["slot"]) === slotNum,
  );
  if (typeof found?.["frame"] === "string") return found["frame"];
  if (slotNum === 1) {
    if (typeof obj["slot1_frame"] === "string") return obj["slot1_frame"];
    return fallbackFrame ?? null;
  }
  return null;
}
