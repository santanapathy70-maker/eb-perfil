import { CREATOR_NICK, CREATOR_ROBLOX_ID, normalizeRankName } from "./ranks";

// Regras da Loja, das Emperor Coins, VIP Mensal, Roleta, Slots e Pix.
export const PIX_KEY = "santana900biel@gmail.com";
export const DAILY_COINS = 500;
export const VIP_DAILY_BONUS = 100;
export const DAILY_INTERVAL_HOURS = 16;
export const DAILY_INTERVAL_MS = DAILY_INTERVAL_HOURS * 3_600_000;
export const ROULETTE_COST_COINS = 500;
export const SLOT_COST_COINS = 3000;
export const SLOT_PIX_CENTS = 980;

/** Preço com o desconto percentual da loja aplicado. */
export function discounted(price: number, pct: number) {
  return Math.round((price * (100 - pct)) / 100);
}

export function formatBRL(cents: number) {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

/** Converte "12,50" ou "R$ 12" em centavos; null quando não é um valor válido maior que zero. */
export function parseBRL(text: string): number | null {
  const clean = text
    .replace(/[R$\s]/g, "")
    .replace(/\./g, "")
    .replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
  const cents = Math.round(Number(clean) * 100);
  return cents > 0 ? cents : null;
}

/** O resgate diário vale 1 vez a cada 16h. */
export function dailyClaim(lastClaim: string | null, now: Date) {
  const waitMs = Math.max(
    0,
    lastClaim ? new Date(lastClaim).getTime() + DAILY_INTERVAL_MS - now.getTime() : 0,
  );
  const hoursLeft = Math.floor(waitMs / 3_600_000);
  const minutesLeft = Math.floor((waitMs % 3_600_000) / 60_000);
  const secondsLeft = Math.floor((waitMs % 60_000) / 1000);
  return {
    available: waitMs <= 0,
    waitMs,
    hoursLeft,
    minutesLeft,
    secondsLeft,
    formattedLeft: `${String(hoursLeft).padStart(2, "0")}:${String(minutesLeft).padStart(2, "0")}:${String(secondsLeft).padStart(2, "0")}`,
  };
}

export type GamePass = {
  id: string;
  name: string;
  robux: number;
  description: string;
  url: string;
};

export const ROBLOX_GAME_PASSES: readonly GamePass[] = [
  {
    id: "856991079",
    name: "VIP",
    robux: 59,
    description: "Passe VIP oficial dentro do servidor do EB Emperor no Roblox.",
    url: "https://www.roblox.com/game-pass/856991079",
  },
  {
    id: "856843180",
    name: "HeadAdmin",
    robux: 100,
    description: "Passe oficial HeadAdmin com comandos avançados no mapa.",
    url: "https://www.roblox.com/game-pass/856843180",
  },
  {
    id: "856942145",
    name: "Admin",
    robux: 200,
    description: "Passe oficial Admin no mapa do EB Emperor.",
    url: "https://www.roblox.com/game-pass/856942145",
  },
];

// Aparência das molduras e tags; as cores são tokens em src/styles.css.
const FRAME_CLASSES: Record<string, string> = {
  frame_ferro: "avatar-frame-ferro",
  frame_camuflagem: "avatar-frame-camuflagem",
  frame_aco: "avatar-frame-aco",
  frame_ouro: "avatar-frame-ouro",
  frame_fogo: "avatar-frame-fogo",
  frame_aura: "avatar-frame-aura",
  frame_vip_dourada: "avatar-frame-vip-dourada",
  frame_zio_secreta: "avatar-frame-zio-secreta",
};
export const frameClass = (id: string | null | undefined) =>
  (id && FRAME_CLASSES[id]) || "avatar-frame-none";

export type TagMeta = {
  id: string;
  name: string;
  colorVar: string;
  animClass: string;
};

const TAGS: Record<string, TagMeta> = {
  tag_creator: {
    id: "tag_creator",
    name: "👑 Creator",
    colorVar: "--tag-creator",
    animClass: "tag-anim-creator",
  },
  tag_subcreator: {
    id: "tag_subcreator",
    name: "👑 Sub-Creator",
    colorVar: "--tag-subcreator",
    animClass: "tag-anim-subcreator",
  },
  tag_ziocompany: {
    id: "tag_ziocompany",
    name: "🛡️ Zio Company",
    colorVar: "--tag-zio",
    animClass: "tag-anim-zio",
  },
  tag_headadmin: {
    id: "tag_headadmin",
    name: "⚔️ HeadAdmin",
    colorVar: "--tag-headadmin",
    animClass: "tag-anim-headadmin",
  },
  tag_vip: {
    id: "tag_vip",
    name: "🌟 VIP",
    colorVar: "--tag-vip",
    animClass: "tag-anim-vip",
  },
  tag_elite: {
    id: "tag_elite",
    name: "⚡ Elite Imperial",
    colorVar: "--tag-elite",
    animClass: "tag-anim-elite",
  },
  tag_veterano: {
    id: "tag_veterano",
    name: "🎖️ Veterano",
    colorVar: "--tag-veterano",
    animClass: "tag-anim-veterano",
  },
  tag_instrutor: {
    id: "tag_instrutor",
    name: "🪖 Instrutor",
    colorVar: "--tag-instrutor",
    animClass: "tag-anim-instrutor",
  },
  tag_atirador: {
    id: "tag_atirador",
    name: "🎯 Atirador de Elite",
    colorVar: "--tag-atirador",
    animClass: "tag-anim-atirador",
  },
  tag_estrategista: {
    id: "tag_estrategista",
    name: "🧭 Estrategista",
    colorVar: "--tag-estrategista",
    animClass: "tag-anim-estrategista",
  },
  tag_lenda: {
    id: "tag_lenda",
    name: "🔥 Lenda do EB",
    colorVar: "--tag-lenda",
    animClass: "tag-anim-lenda",
  },
  tag_comandante: {
    id: "tag_comandante",
    name: "🦅 Comandante Tático",
    colorVar: "--tag-comandante",
    animClass: "tag-anim-comandante",
  },
  tag_operacoes: {
    id: "tag_operacoes",
    name: "☠️ Força Especial",
    colorVar: "--tag-operacoes",
    animClass: "tag-anim-operacoes",
  },
};

export const ALL_TAGS_LIST: readonly TagMeta[] = Object.values(TAGS);
export const tagInfo = (id: string | null | undefined) => (id ? (TAGS[id] ?? null) : null);

export const SECRET_BANNER_ID = "banner_zio_secreto";
export const SUPREME_CREATOR_BANNER_ID = "banner_supremo_creator";

export type BannerMeta = {
  id: string;
  name: string;
  subtitle: string;
  className: string;
  tierLabel: string;
  secret?: boolean;
  creatorOnly?: boolean;
};

const BANNERS: Record<string, BannerMeta> = {
  banner_tatico_noturno: {
    id: "banner_tatico_noturno",
    name: "Batalhão Noturno",
    subtitle: "Radar tático em varredura contínua",
    className: "banner-tatico-noturno",
    tierLabel: "Épico",
  },
  banner_camuflagem_animada: {
    id: "banner_camuflagem_animada",
    name: "Camuflagem Dinâmica",
    subtitle: "Camuflagem militar tática em movimento contínuo",
    className: "banner-camuflagem-animada",
    tierLabel: "Épico",
  },
  banner_ondas_neon: {
    id: "banner_ondas_neon",
    name: "Ondas de Neon",
    subtitle: "Ondas de energia cibernética em pulso sincronizado",
    className: "banner-ondas-neon",
    tierLabel: "Lendário",
  },
  banner_ouro_imperial: {
    id: "banner_ouro_imperial",
    name: "Ouro Imperial",
    subtitle: "Brilho metálico dourado do Alto Comando",
    className: "banner-ouro-imperial",
    tierLabel: "Lendário",
  },
  banner_fogo_combate: {
    id: "banner_fogo_combate",
    name: "Partículas de Fogo",
    subtitle: "Brasas ardentes e ondas térmicas em ascensão",
    className: "banner-fogo-combate",
    tierLabel: "Lendário",
  },
  banner_matrix_digital: {
    id: "banner_matrix_digital",
    name: "Chuva Digital Matrix",
    subtitle: "Fluxo de dados criptografados em cascata verde neon",
    className: "banner-matrix-digital",
    tierLabel: "Mítico",
  },
  banner_relampago_elite: {
    id: "banner_relampago_elite",
    name: "Tempestade de Raios",
    subtitle: "Descargas elétricas de alta tensão sobre blindagem",
    className: "banner-relampago-elite",
    tierLabel: "Mítico",
  },
  banner_galaxia_cosmica: {
    id: "banner_galaxia_cosmica",
    name: "Galáxia Cósmica",
    subtitle: "Nebulosa estelar profunda com poeira cósmica dourada",
    className: "banner-galaxia-cosmica",
    tierLabel: "Supremo",
  },
  banner_alto_comando: {
    id: "banner_alto_comando",
    name: "Coroa Suprema EB",
    subtitle: "Nebulosa imperial dourada de comando máximo",
    className: "banner-alto-comando",
    tierLabel: "Supremo",
  },
  [SECRET_BANNER_ID]: {
    id: SECRET_BANNER_ID,
    name: "Zio Company · Eclipse",
    subtitle: "Banner secreto exclusivo da divisão Zio Company",
    className: "banner-zio-secreto",
    tierLabel: "Secreto",
    secret: true,
  },
  [SUPREME_CREATOR_BANNER_ID]: {
    id: SUPREME_CREATOR_BANNER_ID,
    name: "Banner Supremo Creator",
    subtitle: "Aura dourada imperial, borda radiante e partículas exclusivas do Criador",
    className: "banner-supremo-creator",
    tierLabel: "Exclusivo Creator",
    creatorOnly: true,
  },
};

export const ALL_BANNERS_LIST: readonly BannerMeta[] = Object.values(BANNERS);

export const bannerInfo = (id: string | null | undefined): BannerMeta | null =>
  id ? (BANNERS[id] ?? null) : null;

export function hasZioSecretBannerAccess(
  robloxId: number | null | undefined,
  primaryRank: string,
  slots: Array<{ rank: string }> = [],
  ownedIds: readonly string[] = [],
): boolean {
  if (robloxId === CREATOR_ROBLOX_ID) return true;
  const norm = normalizeRankName(primaryRank);
  if (norm === "Creator" || norm === "Zio Company") return true;
  if (slots.some((s) => normalizeRankName(s.rank) === "Zio Company")) return true;
  return ownedIds.includes(SECRET_BANNER_ID);
}

/**
 * Regra absoluta: SOMENTE o Creator (UserID 5858801016 / nick rip_zio850 / patente Creator)
 * pode possuir ou equipar o Banner Supremo Creator.
 */
export function hasSupremeCreatorBannerAccess(
  robloxId: number | null | undefined,
  primaryRank: string,
  nick?: string | null,
): boolean {
  if (robloxId === CREATOR_ROBLOX_ID) return true;
  if (nick && nick.toLowerCase() === CREATOR_NICK) return true;
  return normalizeRankName(primaryRank) === "Creator";
}

/** Mensagem escrita pelas regras do banco (em português) ou um aviso genérico. */
export function actionError(error: { code?: string; message: string }, fallback: string) {
  return new Error(error.code === "P0001" ? error.message : fallback);
}
