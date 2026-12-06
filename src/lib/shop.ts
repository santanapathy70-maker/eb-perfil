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

const TAGS: Record<string, { name: string; colorVar: string }> = {
  tag_creator: { name: "👑 Creator", colorVar: "--tag-creator" },
  tag_subcreator: { name: "👑 Sub-Creator", colorVar: "--tag-subcreator" },
  tag_ziocompany: { name: "🛡️ Zio Company", colorVar: "--tag-zio" },
  tag_headadmin: { name: "⚔️ HeadAdmin", colorVar: "--tag-headadmin" },
  tag_vip: { name: "🌟 VIP", colorVar: "--tag-vip" },
  tag_instrutor: { name: "🪖 Instrutor", colorVar: "--tag-instrutor" },
  tag_veterano: { name: "Veterano", colorVar: "--tag-veterano" },
  tag_atirador: { name: "Atirador de Elite", colorVar: "--tag-atirador" },
  tag_estrategista: { name: "Estrategista", colorVar: "--tag-estrategista" },
  tag_lenda: { name: "Lenda do EB", colorVar: "--tag-lenda" },
  tag_elite: { name: "Elite Imperial", colorVar: "--tag-elite" },
};
export const tagInfo = (id: string | null | undefined) => (id ? (TAGS[id] ?? null) : null);

export const SECRET_BANNER_ID = "banner_zio_secreto";

export type BannerMeta = {
  id: string;
  name: string;
  subtitle: string;
  className: string;
  tierLabel: string;
  secret?: boolean;
};

const BANNERS: Record<string, BannerMeta> = {
  banner_tatico_noturno: {
    id: "banner_tatico_noturno",
    name: "Batalhão Noturno",
    subtitle: "Radar tático em varredura contínua",
    className: "banner-tatico-noturno",
    tierLabel: "Épico",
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
    name: "Fogo de Artilharia",
    subtitle: "Brasas e ondas térmicas em movimento",
    className: "banner-fogo-combate",
    tierLabel: "Lendário",
  },
  banner_relampago_elite: {
    id: "banner_relampago_elite",
    name: "Tempestade de Elite",
    subtitle: "Descargas elétricas sobre blindagem escura",
    className: "banner-relampago-elite",
    tierLabel: "Mítico",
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
};

export const bannerInfo = (id: string | null | undefined): BannerMeta | null =>
  id ? (BANNERS[id] ?? null) : null;

export function hasZioSecretBannerAccess(
  robloxId: number | null | undefined,
  primaryRank: string,
  slots: Array<{ rank: string }> = [],
  ownedIds: readonly string[] = [],
): boolean {
  if (robloxId === 5858801016) return true;
  if (primaryRank === "Creator" || primaryRank === "Zio Company") return true;
  if (slots.some((s) => s.rank === "Zio Company")) return true;
  return ownedIds.includes(SECRET_BANNER_ID);
}

/** Mensagem escrita pelas regras do banco (em português) ou um aviso genérico. */
export function actionError(error: { code?: string; message: string }, fallback: string) {
  return new Error(error.code === "P0001" ? error.message : fallback);
}
