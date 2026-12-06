// Patentes em ordem crescente. cdpDays = dias de espera (CDP) nessa patente antes da próxima promoção.
// `secret` = patente oculta da lista pública comum (aparece apenas para quem possui ou para o Creator).
// `creatorOnly` = apenas o Creator (5858801016 / rip_zio850) pode atribuir ou remover.
export type RankDef = {
  name: string;
  short: string;
  group: string;
  cdpDays: number;
  staff?: boolean;
  creatorOnly?: boolean;
  secret?: boolean;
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
  {
    name: "Zio Company",
    short: "ZIO",
    group: "Cargos Especiais e Administração",
    cdpDays: 0,
    staff: true,
    creatorOnly: true,
    secret: true,
  },
];

export const RANK_NAMES: string[] = RANKS.map((r) => r.name);

export const PUBLIC_RANKS = RANKS.filter((r) => !r.secret);

/** Patentes agrupadas por círculo hierárquico (oculta patentes secretas). */
export const RANK_GROUPS: { group: string; ranks: string[] }[] = [];
for (const rank of PUBLIC_RANKS) {
  const last = RANK_GROUPS[RANK_GROUPS.length - 1];
  if (last && last.group === rank.group) last.ranks.push(rank.name);
  else RANK_GROUPS.push({ group: rank.group, ranks: [rank.name] });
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

/** Patentes visíveis para exibição pública; patente secreta aparece só para quem a possui ou para o Creator. */
export function isSecretRank(rank: string): boolean {
  return RANKS.some((r) => r.name === rank && r.secret);
}

export function visibleRankLabel(
  rank: string,
  viewerRobloxId: number | null,
  isSelf = false,
): string {
  if (isSecretRank(rank) && !isSelf && viewerRobloxId !== CREATOR_ROBLOX_ID) {
    return "Patente Confidencial";
  }
  return rank;
}

/** Patentes que este militar pode escolher ao registrar uma promoção. */
export function grantableRanks(robloxId: number | null) {
  return robloxId === CREATOR_ROBLOX_ID
    ? RANK_NAMES
    : RANK_NAMES.filter((r) => !CREATOR_EXCLUSIVE_RANKS.includes(r) && !isSecretRank(r));
}

export function grantableRankGroups(robloxId: number | null) {
  const allowed = new Set(grantableRanks(robloxId));
  const groups: { group: string; ranks: string[] }[] = [];
  for (const rank of RANKS) {
    if (!allowed.has(rank.name)) continue;
    const last = groups[groups.length - 1];
    if (last && last.group === rank.group) last.ranks.push(rank.name);
    else groups.push({ group: rank.group, ranks: [rank.name] });
  }
  return groups;
}

/** Normaliza nomes legados para os atuais ao calcular ordem hierárquica. */
export function normalizeRankName(rank: string): string {
  const aliases: Record<string, string> = {
    "Taifeiro 2ª Classe": "Taifeiro de 2ª Classe",
    "Taifeiro 1ª Classe": "Taifeiro de 1ª Classe",
    Aluno: "Aluno de Formação",
    "Sub-creator": "Sub-Creator",
    "Comandante Supremo": "Comandante Geral / Alto Comando Supremo",
  };
  return aliases[rank] ?? rank;
}

export function rankPosition(rank: string): number {
  return RANK_NAMES.indexOf(normalizeRankName(rank));
}

/** Oficiais (2º Tenente em diante) e cargos especiais registram promoções e divisões. */
export function isOfficer(rank: string) {
  const norm = normalizeRankName(rank);
  const index = RANK_NAMES.indexOf(norm);
  return (
    (index >= RANK_NAMES.indexOf("2º Tenente") &&
      index <= RANK_NAMES.indexOf("Chefe do Estado-Maior")) ||
    norm === "HeadAdmin" ||
    norm === "Sub-Creator" ||
    norm === "Creator" ||
    norm === "Zio Company"
  );
}

/** Patentes de alto escalão, administração ou exclusivas que recebem brilho metálico. */
export function isHighOrSpecialRank(rank: string): boolean {
  const norm = normalizeRankName(rank);
  const idx = RANK_NAMES.indexOf(norm);
  return idx >= RANK_NAMES.indexOf("General de Brigada");
}

export function rankInfo(rank: string): RankDef {
  const norm = normalizeRankName(rank);
  return (
    RANKS.find((r) => r.name === norm) ?? {
      name: rank,
      short: rank,
      group: "Carreira",
      cdpDays: 0,
    }
  );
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
};

export const SLOT_COIN_PRICE = 3000;
export const SLOT_PIX_CENTS = 980;
export const MAX_SLOTS = 5;

export function readSlotsFromExtra(
  extra: unknown,
  primaryRank: string,
  primaryDivision: string | null,
): { maxSlots: number; slots: RankSlot[] } {
  const obj = typeof extra === "object" && extra !== null ? (extra as Record<string, unknown>) : {};
  const rawMax = Number(obj["max_slots"] ?? 1);
  const maxSlots = Number.isFinite(rawMax) ? Math.min(MAX_SLOTS, Math.max(1, rawMax)) : 1;
  const rawSlots = Array.isArray(obj["slots"]) ? obj["slots"] : [];
  const slots: RankSlot[] = [{ slot: 1, rank: primaryRank, division: primaryDivision }];
  for (let i = 2; i <= maxSlots; i++) {
    const found = rawSlots.find(
      (s): s is Record<string, unknown> =>
        typeof s === "object" && s !== null && Number((s as Record<string, unknown>)["slot"]) === i,
    );
    slots.push({
      slot: i,
      rank: typeof found?.["rank"] === "string" ? found["rank"] : "Recruta",
      division: typeof found?.["division"] === "string" ? found["division"] : null,
    });
  }
  return { maxSlots, slots };
}

export function readMedalsFromExtra(extra: unknown): string[] {
  const obj = typeof extra === "object" && extra !== null ? (extra as Record<string, unknown>) : {};
  if (!Array.isArray(obj["medals"])) return [];
  return obj["medals"].filter((m): m is string => typeof m === "string");
}
