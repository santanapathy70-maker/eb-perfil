import { SPECIAL_SHOP_DIVISIONS } from "./divisions";
import { CREATOR_NICK, CREATOR_ROBLOX_ID, normalizeRankName } from "./ranks";
import { getStudioItem, resolveStudioColor, type StudioItem } from "./studio";

// Regras da Loja, das Emperor Coins, VIP Mensal, Roleta, Slots, Loja Limitada e Pix.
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

// Aparência das molduras (incluindo as 16 novas animadas e 2 limitadas).
const FRAME_CLASSES: Record<string, string> = {
  frame_ferro: "avatar-frame-ferro",
  frame_camuflagem: "avatar-frame-camuflagem",
  frame_aco: "avatar-frame-aco",
  frame_ouro: "avatar-frame-ouro",
  frame_fogo: "avatar-frame-fogo",
  frame_aura: "avatar-frame-aura",
  frame_vip_dourada: "avatar-frame-vip-dourada",
  frame_zio_secreta: "avatar-frame-zio-secreta",
  // 16 Molduras Animadas da Loja de Moedas
  frame_plasma_azul: "avatar-frame-plasma-azul",
  frame_aura_dourada_giratoria: "avatar-frame-aura-dourada-giratoria",
  frame_fogo_carmesim_pulsante: "avatar-frame-fogo-carmesim-pulsante",
  frame_neon_rgb: "avatar-frame-neon-rgb",
  frame_cristal_esmeralda: "avatar-frame-cristal-esmeralda",
  frame_trovao_violeta: "avatar-frame-trovao-violeta",
  frame_escudo_ciano: "avatar-frame-escudo-ciano",
  frame_coroa_luz_branca: "avatar-frame-coroa-luz-branca",
  frame_orbita_estelar: "avatar-frame-orbita-estelar",
  frame_chama_negra_roxa: "avatar-frame-chama-negra-roxa",
  frame_radar_militar_verde: "avatar-frame-radar-militar-verde",
  frame_engrenagem_dourada: "avatar-frame-engrenagem-dourada",
  frame_estrela_supernova: "avatar-frame-estrela-supernova",
  frame_aura_glacial_azul: "avatar-frame-aura-glacial-azul",
  frame_espinhos_rubi: "avatar-frame-espinhos-rubi",
  frame_prisma_holografico: "avatar-frame-prisma-holografico",
  // Molduras Limitadas
  lim_frame_coroa_suprema: "avatar-frame-lim-coroa-suprema",
  lim_frame_trono_cosmico: "avatar-frame-lim-trono-cosmico",
  // Moldura Exclusiva Prismática Giratória do Creator
  frame_creator_prismatico: "avatar-frame-creator-prismatico",
};

export function normalizeShopKey(value: string | null | undefined): string {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\p{Extended_Pictographic}\p{Emoji_Presentation}]/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function dedupeShopEntries<
  T extends { id: string; name?: string | null; kind?: string | null },
>(items: readonly T[]): T[] {
  const seenIds = new Set<string>();
  const seenKindNames = new Set<string>();
  const out: T[] = [];
  for (const item of items) {
    const idKey = item.id.trim().toLowerCase();
    if (!idKey || seenIds.has(idKey)) continue;
    const rawKind = (item.kind ?? "").toLowerCase().trim();
    const normKind = rawKind === "division" ? "division_special" : rawKind;
    const normName = normalizeShopKey(item.name ?? item.id);
    const nameKey = normName ? `${normKind}::${normName}` : "";
    if (nameKey && seenKindNames.has(nameKey)) continue;
    seenIds.add(idKey);
    if (nameKey) seenKindNames.add(nameKey);
    out.push(item);
  }
  return out;
}

export function specialFrameAnimClass(idOrName: string | null | undefined): string {
  const key = normalizeShopKey(idOrName);
  if (!key) return "";
  if (key.includes("glacial") || key.includes("gelo") || key.includes("artico")) {
    return "frame-anim-glacial";
  }
  if (key.includes("espinho") || key.includes("thorn")) {
    return "frame-anim-espinhos";
  }
  if (key.includes("prisma") || key.includes("holograf")) {
    return "frame-anim-prisma";
  }
  if (key.includes("laser") || key.includes("feixe")) {
    return "frame-anim-laser";
  }
  return "";
}

export function specialNickAnimClass(idOrName: string | null | undefined): string {
  const key = normalizeShopKey(idOrName);
  if (!key) return "";
  if (key.includes("via lactea") || key.includes("vialactea")) {
    return "nick-effect-via-lactea";
  }
  if (key.includes("onda fluor") || key.includes("ondafluor") || key.includes("fluor")) {
    return "nick-effect-onda-fluor";
  }
  if (key.includes("roxo cosmico") || key.includes("roxocosmico")) {
    return "nick-effect-roxo-cosmico";
  }
  return "";
}

export const frameClass = (id: string | null | undefined) => {
  if (!id) return "avatar-frame-none";
  if (FRAME_CLASSES[id]) return FRAME_CLASSES[id];
  const st = getStudioItem(id);
  if (st && st.kind === "frame") {
    const special = specialFrameAnimClass(`${st.id} ${st.name}`);
    return special ? `studio-frame-wrap ${special}` : "studio-frame-wrap";
  }
  const special = specialFrameAnimClass(id);
  return special || "avatar-frame-none";
};

export function isKnownFrame(id: string | null | undefined): boolean {
  if (!id) return false;
  if (FRAME_CLASSES[id]) return true;
  const st = getStudioItem(id);
  return Boolean(st && st.kind === "frame");
}

export type FrameMeta = {
  id: string;
  name: string;
  tierLabel: string;
  limited?: boolean;
  secret?: boolean;
  creatorOnly?: boolean;
  studioItem?: StudioItem;
};

const EXTRA_FRAMES_META: Record<string, FrameMeta> = {
  frame_vip_dourada: {
    id: "frame_vip_dourada",
    name: "VIP Dourada Real",
    tierLabel: "VIP / Loja",
  },
  frame_zio_secreta: {
    id: "frame_zio_secreta",
    name: "Aura Zio Company",
    tierLabel: "Secreto",
    secret: true,
  },
  lim_frame_coroa_suprema: {
    id: "lim_frame_coroa_suprema",
    name: "Moldura Coroa Imperial",
    tierLabel: "Limitado",
    limited: true,
  },
  lim_frame_trono_cosmico: {
    id: "lim_frame_trono_cosmico",
    name: "Moldura Trono Cósmico",
    tierLabel: "Limitado",
    limited: true,
  },
  frame_creator_prismatico: {
    id: "frame_creator_prismatico",
    name: "Moldura Prismática Giratória",
    tierLabel: "Exclusivo Creator",
    creatorOnly: true,
  },
};

export function frameInfo(id: string | null | undefined): FrameMeta | null {
  if (!id) return null;
  if (EXTRA_FRAMES_META[id]) return EXTRA_FRAMES_META[id];
  const seed = COIN_SHOP_FRAME_ITEMS.find((f) => f.id === id);
  if (seed) {
    return {
      id: seed.id,
      name: seed.name,
      tierLabel: seed.price >= 12_000 ? "Supremo" : seed.price >= 4_500 ? "Animada" : "Clássica",
    };
  }
  const st = getStudioItem(id);
  if (st && st.kind === "frame") {
    return {
      id: st.id,
      name: st.name,
      tierLabel: st.destination === "limited_shop" ? "Limitado · Estúdio" : "Estúdio",
      limited: st.destination === "limited_shop",
      creatorOnly: st.destination === "inventory_creator",
      studioItem: st,
    };
  }
  return isKnownFrame(id) ? { id, name: id, tierLabel: "Moldura" } : null;
}

export const CREATOR_PRISMATIC_TAG_ID = "tag_creator_prismatico";
export const CREATOR_PRISMATIC_FRAME_ID = "frame_creator_prismatico";
export const CREATOR_PRISMATIC_NICK_ID = "nick_creator_prismatico";
export const CREATOR_PRISMATIC_IDS = [
  CREATOR_PRISMATIC_TAG_ID,
  CREATOR_PRISMATIC_FRAME_ID,
  CREATOR_PRISMATIC_NICK_ID,
] as const;

export type TagMeta = {
  id: string;
  name: string;
  colorVar: string;
  animClass: string;
  shopPrice?: number;
  creatorOnly?: boolean;
  studioItem?: StudioItem;
};

const TAGS: Record<string, TagMeta> = {
  [CREATOR_PRISMATIC_TAG_ID]: {
    id: CREATOR_PRISMATIC_TAG_ID,
    name: "CREATOR",
    colorVar: "--tag-creator",
    animClass: "tag-anim-creator-prismatico",
    creatorOnly: true,
  },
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
    shopPrice: 1800,
  },
  tag_veterano: {
    id: "tag_veterano",
    name: "🎖️ Veterano",
    colorVar: "--tag-veterano",
    animClass: "tag-anim-veterano",
    shopPrice: 400,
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
    shopPrice: 650,
  },
  tag_estrategista: {
    id: "tag_estrategista",
    name: "🧭 Estrategista",
    colorVar: "--tag-estrategista",
    animClass: "tag-anim-estrategista",
    shopPrice: 900,
  },
  tag_lenda: {
    id: "tag_lenda",
    name: "🔥 Lenda do EB",
    colorVar: "--tag-lenda",
    animClass: "tag-anim-lenda",
    shopPrice: 1300,
  },
  tag_comandante: {
    id: "tag_comandante",
    name: "🦅 Comandante Tático",
    colorVar: "--tag-comandante",
    animClass: "tag-anim-comandante",
    shopPrice: 1150,
  },
  tag_operacoes: {
    id: "tag_operacoes",
    name: "☠️ Força Especial",
    colorVar: "--tag-operacoes",
    animClass: "tag-anim-operacoes",
    shopPrice: 1550,
  },
  // 22 Tags Coloridas e Brilhantes da Super Coleção
  tag_lenda_viva: {
    id: "tag_lenda_viva",
    name: "🌟 Lenda Viva",
    colorVar: "--tag-lenda",
    animClass: "tag-anim-creator",
    shopPrice: 4500,
  },
  tag_comandante_supremo: {
    id: "tag_comandante_supremo",
    name: "👑 Comandante Supremo",
    colorVar: "--tag-creator",
    animClass: "tag-anim-creator",
    shopPrice: 12000,
  },
  tag_sombra_tatica: {
    id: "tag_sombra_tatica",
    name: "🕶️ Sombra Tática",
    colorVar: "--tag-sombra",
    animClass: "tag-anim-zio",
    shopPrice: 5200,
  },
  tag_guardiao_imperial: {
    id: "tag_guardiao_imperial",
    name: "🛡️ Guardião Imperial",
    colorVar: "--tag-vip",
    animClass: "tag-anim-vip",
    shopPrice: 6800,
  },
  tag_mestre_guerra: {
    id: "tag_mestre_guerra",
    name: "⚔️ Mestre de Guerra",
    colorVar: "--tag-headadmin",
    animClass: "tag-anim-headadmin",
    shopPrice: 7500,
  },
  tag_veterano_elite: {
    id: "tag_veterano_elite",
    name: "🎖️ Veterano de Elite",
    colorVar: "--tag-instrutor",
    animClass: "tag-anim-instrutor",
    shopPrice: 4200,
  },
  tag_fundador: {
    id: "tag_fundador",
    name: "🏛️ Fundador",
    colorVar: "--tag-creator",
    animClass: "tag-anim-creator",
    shopPrice: 18000,
  },
  tag_guerreiro_neon: {
    id: "tag_guerreiro_neon",
    name: "💠 Guerreiro Neon",
    colorVar: "--tag-ciber",
    animClass: "tag-anim-neon",
    shopPrice: 6400,
  },
  tag_sentinela_cosmico: {
    id: "tag_sentinela_cosmico",
    name: "🌌 Sentinela Cósmico",
    colorVar: "--tag-cosmico",
    animClass: "tag-anim-cosmico",
    shopPrice: 9200,
  },
  tag_elite_dourada: {
    id: "tag_elite_dourada",
    name: "✨ Elite Dourada",
    colorVar: "--tag-vip",
    animClass: "tag-anim-vip",
    shopPrice: 8500,
  },
  tag_tempestade_azul: {
    id: "tag_tempestade_azul",
    name: "⚡ Tempestade Azul",
    colorVar: "--tag-ciber",
    animClass: "tag-anim-neon",
    shopPrice: 7000,
  },
  tag_furia_vermelha: {
    id: "tag_furia_vermelha",
    name: "🔥 Fúria Vermelha",
    colorVar: "--tag-rubi",
    animClass: "tag-anim-fogo",
    shopPrice: 7800,
  },
  tag_cacador_supremo: {
    id: "tag_cacador_supremo",
    name: "🎯 Caçador Supremo",
    colorVar: "--tag-zio",
    animClass: "tag-anim-zio",
    shopPrice: 8200,
  },
  tag_relampago_prateado: {
    id: "tag_relampago_prateado",
    name: "🌩️ Relâmpago Prateado",
    colorVar: "--tag-prata",
    animClass: "tag-anim-neon",
    shopPrice: 6600,
  },
  tag_dragao_imperial: {
    id: "tag_dragao_imperial",
    name: "🐉 Dragão Imperial",
    colorVar: "--tag-rubi",
    animClass: "tag-anim-fogo",
    shopPrice: 11000,
  },
  tag_imperador_eb: {
    id: "tag_imperador_eb",
    name: "🦅 Imperador do EB",
    colorVar: "--tag-creator",
    animClass: "tag-anim-creator",
    shopPrice: 25000,
  },
  tag_carrasco_tatico: {
    id: "tag_carrasco_tatico",
    name: "💀 Carrasco Tático",
    colorVar: "--tag-operacoes",
    animClass: "tag-anim-cosmico",
    shopPrice: 8900,
  },
  tag_fantasma_noturno: {
    id: "tag_fantasma_noturno",
    name: "👻 Fantasma Noturno",
    colorVar: "--tag-cosmico",
    animClass: "tag-anim-cosmico",
    shopPrice: 7400,
  },
  tag_titan_dourado: {
    id: "tag_titan_dourado",
    name: "🗿 Titan Dourado",
    colorVar: "--tag-subcreator",
    animClass: "tag-anim-vip",
    shopPrice: 13500,
  },
  tag_aguia_fogo: {
    id: "tag_aguia_fogo",
    name: "🦅 Águia de Fogo",
    colorVar: "--tag-zio",
    animClass: "tag-anim-fogo",
    shopPrice: 9600,
  },
  tag_mestre_armas: {
    id: "tag_mestre_armas",
    name: "🔫 Mestre das Armas",
    colorVar: "--tag-instrutor",
    animClass: "tag-anim-instrutor",
    shopPrice: 6200,
  },
  tag_conquistador: {
    id: "tag_conquistador",
    name: "🏆 Conquistador",
    colorVar: "--tag-creator",
    animClass: "tag-anim-creator",
    shopPrice: 15000,
  },
};

export const ALL_TAGS_LIST: readonly TagMeta[] = Object.values(TAGS);
export function tagInfo(id: string | null | undefined): TagMeta | null {
  if (!id) return null;
  if (TAGS[id]) return TAGS[id];
  const st = getStudioItem(id);
  if (st && st.kind === "tag") {
    return {
      id: st.id,
      name: st.shortText || st.name,
      colorVar: "--primary",
      animClass: "studio-tag-anim",
      ...(st.destination === "coin_shop" ? { shopPrice: st.priceCoins } : {}),
      creatorOnly: st.destination === "inventory_creator",
      studioItem: st,
    };
  }
  return null;
}

export const SECRET_BANNER_ID = "banner_zio_secreto";
export const SUPREME_CREATOR_BANNER_ID = "banner_supremo_creator";

export type BannerMeta = {
  id: string;
  name: string;
  subtitle: string;
  className: string;
  tierLabel: string;
  emblem?: "crown" | "flame" | "zap" | "waves" | "cpu" | "stars" | "sparkles" | "shield";
  secret?: boolean;
  creatorOnly?: boolean;
  limited?: boolean;
  particles?: boolean;
  studioItem?: StudioItem;
};

const BANNERS: Record<string, BannerMeta> = {
  // Banners Clássicos
  banner_tatico_noturno: {
    id: "banner_tatico_noturno",
    name: "Batalhão Noturno",
    subtitle: "Radar tático em varredura contínua",
    className: "banner-tatico-noturno",
    tierLabel: "Épico",
    emblem: "shield",
  },
  banner_camuflagem_animada: {
    id: "banner_camuflagem_animada",
    name: "Camuflagem Dinâmica",
    subtitle: "Camuflagem militar tática em movimento contínuo",
    className: "banner-camuflagem-animada",
    tierLabel: "Épico",
    emblem: "shield",
  },
  banner_ondas_neon: {
    id: "banner_ondas_neon",
    name: "Ondas de Neon",
    subtitle: "Ondas de energia cibernética em pulso sincronizado",
    className: "banner-ondas-neon",
    tierLabel: "Lendário",
    emblem: "waves",
    particles: true,
  },
  banner_ouro_imperial: {
    id: "banner_ouro_imperial",
    name: "Ouro Imperial",
    subtitle: "Brilho metálico dourado do Alto Comando",
    className: "banner-ouro-imperial",
    tierLabel: "Lendário",
    emblem: "sparkles",
    particles: true,
  },
  banner_fogo_combate: {
    id: "banner_fogo_combate",
    name: "Partículas de Fogo",
    subtitle: "Brasas ardentes e ondas térmicas em ascensão",
    className: "banner-fogo-combate",
    tierLabel: "Lendário",
    emblem: "flame",
    particles: true,
  },
  banner_matrix_digital: {
    id: "banner_matrix_digital",
    name: "Chuva Digital Matrix",
    subtitle: "Fluxo de dados criptografados em cascata verde neon",
    className: "banner-matrix-digital",
    tierLabel: "Mítico",
    emblem: "cpu",
  },
  banner_relampago_elite: {
    id: "banner_relampago_elite",
    name: "Tempestade de Raios",
    subtitle: "Descargas elétricas de alta tensão sobre blindagem",
    className: "banner-relampago-elite",
    tierLabel: "Mítico",
    emblem: "zap",
  },
  banner_galaxia_cosmica: {
    id: "banner_galaxia_cosmica",
    name: "Galáxia Cósmica",
    subtitle: "Nebulosa estelar profunda com poeira cósmica dourada",
    className: "banner-galaxia-cosmica",
    tierLabel: "Supremo",
    emblem: "stars",
    particles: true,
  },
  banner_alto_comando: {
    id: "banner_alto_comando",
    name: "Coroa Suprema EB",
    subtitle: "Nebulosa imperial dourada de comando máximo",
    className: "banner-alto-comando",
    tierLabel: "Supremo",
    emblem: "crown",
    particles: true,
  },
  // 19 Novos Banners Animados (completando os 20 da Super Coleção junto de Ouro Imperial)
  banner_aurora_boreal: {
    id: "banner_aurora_boreal",
    name: "Aurora Boreal Neon",
    subtitle: "Véus luminosos verde-turquesa e violeta em fluxo ártico",
    className: "banner-aurora-boreal",
    tierLabel: "Lendário",
    emblem: "waves",
    particles: true,
  },
  banner_tempestade_cibernetica: {
    id: "banner_tempestade_cibernetica",
    name: "Tempestade Cibernética",
    subtitle: "Feixes neon azul-ciano cortando o campo tático",
    className: "banner-tempestade-cibernetica",
    tierLabel: "Lendário",
    emblem: "zap",
    particles: true,
  },
  banner_chamas_dragao: {
    id: "banner_chamas_dragao",
    name: "Chamas do Dragão",
    subtitle: "Fogo imperial rubi e ouro em espiral incandescente",
    className: "banner-chamas-dragao",
    tierLabel: "Mítico",
    emblem: "flame",
    particles: true,
  },
  banner_oceano_eletrico: {
    id: "banner_oceano_eletrico",
    name: "Oceano Elétrico",
    subtitle: "Correntes subaquáticas azul-elétrico com faíscas",
    className: "banner-oceano-eletrico",
    tierLabel: "Lendário",
    emblem: "waves",
  },
  banner_galaxia_purpura: {
    id: "banner_galaxia_purpura",
    name: "Galáxia Púrpura",
    subtitle: "Nebulosa púrpura profunda com poeira estelar cintilante",
    className: "banner-galaxia-purpura",
    tierLabel: "Mítico",
    emblem: "stars",
    particles: true,
  },
  banner_matriz_verde: {
    id: "banner_matriz_verde",
    name: "Matriz Verde",
    subtitle: "Malha tática de código militar em queda luminosa",
    className: "banner-matriz-verde",
    tierLabel: "Mítico",
    emblem: "cpu",
  },
  banner_eclipse_solar: {
    id: "banner_eclipse_solar",
    name: "Eclipse Solar",
    subtitle: "Coroa solar dourada eclipsada em brilho contínuo",
    className: "banner-eclipse-solar",
    tierLabel: "Supremo",
    emblem: "sparkles",
    particles: true,
  },
  banner_nevasca_artica: {
    id: "banner_nevasca_artica",
    name: "Nevasca Ártica",
    subtitle: "Cristais de gelo azul-claro em rajada glacial",
    className: "banner-nevasca-artica",
    tierLabel: "Épico",
    emblem: "sparkles",
    particles: true,
  },
  banner_vulcao_lava: {
    id: "banner_vulcao_lava",
    name: "Vulcão de Lava",
    subtitle: "Magma incandescente pulsando entre placas vulcânicas",
    className: "banner-vulcao-lava",
    tierLabel: "Mítico",
    emblem: "flame",
    particles: true,
  },
  banner_cristal_diamante: {
    id: "banner_cristal_diamante",
    name: "Cristal Diamante",
    subtitle: "Reflexos prismáticos cristalinos de alto brilho",
    className: "banner-cristal-diamante",
    tierLabel: "Supremo",
    emblem: "sparkles",
    particles: true,
  },
  banner_arco_iris_prismatico: {
    id: "banner_arco_iris_prismatico",
    name: "Arco-Íris Prismático",
    subtitle: "Espectro RGB contínuo com varredura luminosa",
    className: "banner-arco-iris-prismatico",
    tierLabel: "Mítico",
    emblem: "waves",
    particles: true,
  },
  banner_chuva_meteoros: {
    id: "banner_chuva_meteoros",
    name: "Chuva de Meteoros",
    subtitle: "Rastros dourados cruzando a atmosfera noturna",
    className: "banner-chuva-meteoros",
    tierLabel: "Supremo",
    emblem: "stars",
    particles: true,
  },
  banner_horizonte_carmesim: {
    id: "banner_horizonte_carmesim",
    name: "Horizonte Carmesim",
    subtitle: "Crepúsculo vermelho-sangue de operações táticas",
    className: "banner-horizonte-carmesim",
    tierLabel: "Lendário",
    emblem: "flame",
  },
  banner_nucleo_quantico: {
    id: "banner_nucleo_quantico",
    name: "Núcleo Quântico",
    subtitle: "Pulso de energia ciano-violeta em rotação constante",
    className: "banner-nucleo-quantico",
    tierLabel: "Supremo",
    emblem: "cpu",
    particles: true,
  },
  banner_camuflagem_neon_tatica: {
    id: "banner_camuflagem_neon_tatica",
    name: "Camuflagem Neon Tática",
    subtitle: "Padrão tático verde-lima neon de combate futurista",
    className: "banner-camuflagem-neon-tatica",
    tierLabel: "Lendário",
    emblem: "shield",
  },
  banner_trovao_dourado: {
    id: "banner_trovao_dourado",
    name: "Trovão Dourado",
    subtitle: "Relâmpagos dourados de alta tensão do comando",
    className: "banner-trovao-dourado",
    tierLabel: "Supremo",
    emblem: "zap",
    particles: true,
  },
  banner_nebulosa_esmeralda: {
    id: "banner_nebulosa_esmeralda",
    name: "Nebulosa Esmeralda",
    subtitle: "Nuvens estelares esmeralda com brilho cintilante",
    className: "banner-nebulosa-esmeralda",
    tierLabel: "Mítico",
    emblem: "stars",
    particles: true,
  },
  banner_inferno_rubi: {
    id: "banner_inferno_rubi",
    name: "Inferno Rubi",
    subtitle: "Chamas rubi intensas com borda incandescente",
    className: "banner-inferno-rubi",
    tierLabel: "Supremo",
    emblem: "flame",
    particles: true,
  },
  banner_portal_dimensional: {
    id: "banner_portal_dimensional",
    name: "Portal Dimensional",
    subtitle: "Vórtice interdimensional violeta e turquesa",
    className: "banner-portal-dimensional",
    tierLabel: "Supremo",
    emblem: "stars",
    particles: true,
  },
  // Banners Limitados
  lim_banner_soberano: {
    id: "lim_banner_soberano",
    name: "Banner Soberano Eterno",
    subtitle: "Edição limitada forjada em ouro sólido e obsidiana",
    className: "banner-lim-soberano",
    tierLabel: "Limitado",
    emblem: "crown",
    limited: true,
    particles: true,
  },
  lim_banner_imperial_alpha: {
    id: "lim_banner_imperial_alpha",
    name: "Banner Império Ômega",
    subtitle: "Aura cósmica imperial raríssima da Loja Limitada",
    className: "banner-lim-omega",
    tierLabel: "Limitado",
    emblem: "crown",
    limited: true,
    particles: true,
  },
  // Secret & Creator Supreme
  [SECRET_BANNER_ID]: {
    id: SECRET_BANNER_ID,
    name: "Zio Company · Eclipse",
    subtitle: "Banner secreto exclusivo da divisão Zio Company",
    className: "banner-zio-secreto",
    tierLabel: "Secreto",
    emblem: "crown",
    secret: true,
    particles: true,
  },
  [SUPREME_CREATOR_BANNER_ID]: {
    id: SUPREME_CREATOR_BANNER_ID,
    name: "Banner Supremo Creator",
    subtitle: "Soldado coroado, raios imperiais, aura flamejante e partículas douradas",
    className: "banner-supremo-creator",
    tierLabel: "Exclusivo Creator",
    emblem: "crown",
    creatorOnly: true,
    particles: true,
  },
};

export const ALL_BANNERS_LIST: readonly BannerMeta[] = Object.values(BANNERS);

export function bannerInfo(id: string | null | undefined): BannerMeta | null {
  if (!id) return null;
  if (BANNERS[id]) return BANNERS[id];
  const st = getStudioItem(id);
  if (st && st.kind === "banner") {
    return {
      id: st.id,
      name: st.name,
      subtitle:
        st.subtitle || `Criação ${resolveStudioColor(st.innerColor, st.innerCustomHex).label}`,
      className: "studio-banner-anim",
      tierLabel: st.destination === "limited_shop" ? "Limitado · Estúdio" : "Estúdio",
      emblem: "sparkles",
      creatorOnly: st.destination === "inventory_creator",
      limited: st.destination === "limited_shop",
      particles: (st.autoAnimations ?? []).includes("floating_particles"),
      studioItem: st,
    };
  }
  return null;
}

/** 5 Efeitos Animados de Nick equipáveis na Loja de Moedas e Slots + Exclusivo Creator. */
export type NickEffectMeta = {
  id: string;
  name: string;
  description: string;
  className: string;
  price: number;
  creatorOnly?: boolean;
  studioItem?: StudioItem;
};

export const NICK_EFFECTS: readonly NickEffectMeta[] = [
  {
    id: "nick_dourado_brilhante",
    name: "Nome Dourado Brilhante",
    description: "Brilho metálico dourado cintilante sobre seu nome.",
    className: "nick-effect-dourado",
    price: 25_000,
  },
  {
    id: "nick_fogo_pulsante",
    name: "Nome Fogo Pulsante",
    description: "Aura incandescente laranja e rubi pulsando ao vivo.",
    className: "nick-effect-fogo",
    price: 38_000,
  },
  {
    id: "nick_neon_azul",
    name: "Nome Neon Azul Elétrico",
    description: "Luz azul elétrica de alta tensão estilo cibernético.",
    className: "nick-effect-neon-azul",
    price: 45_000,
  },
  {
    id: "nick_arco_iris_rgb",
    name: "Nome Arco-Íris RGB",
    description: "Gradiente RGB animado deslizando continuamente.",
    className: "nick-effect-rgb",
    price: 75_000,
  },
  {
    id: "nick_roxo_cosmico",
    name: "Nome Roxo Cósmico",
    description: "Brilho estelar violeta e magenta de elite suprema.",
    className: "nick-effect-roxo-cosmico",
    price: 90_000,
  },
];

export const CREATOR_PRISMATIC_NICK: NickEffectMeta = {
  id: CREATOR_PRISMATIC_NICK_ID,
  name: "Nick Prismático Creator",
  description:
    "Cada letra exibe uma cor prismática separada em movimento, brilho neon intenso, partículas cintilantes e coroa prismática brilhante.",
  className: "nick-effect-creator-prismatico",
  price: 0,
  creatorOnly: true,
};

export const ALL_NICK_EFFECTS: readonly NickEffectMeta[] = [
  ...NICK_EFFECTS,
  CREATOR_PRISMATIC_NICK,
];

export function nickEffectInfo(id: string | null | undefined): NickEffectMeta | null {
  if (!id) return null;
  const staticFound = ALL_NICK_EFFECTS.find((n) => n.id === id);
  if (staticFound) return staticFound;
  const st = getStudioItem(id);
  if (st && st.kind === "nick_effect") {
    return {
      id: st.id,
      name: st.name,
      description: st.subtitle || "Estilo personalizado do Estúdio de Criação.",
      className:
        st.nickTextStyle === "neon"
          ? "studio-nick-neon"
          : st.nickTextStyle === "gold"
            ? "studio-nick-gold"
            : st.nickTextStyle === "prismatic"
              ? "studio-nick-prismatic"
              : "studio-nick-solid",
      price: st.priceCoins,
      creatorOnly: st.destination === "inventory_creator",
      studioItem: st,
    };
  }
  return null;
}

export const nickEffectClass = (id: string | null | undefined): string => {
  const info = nickEffectInfo(id);
  const special = specialNickAnimClass(`${id ?? ""} ${info?.name ?? ""}`);
  if (special) return special;
  return info?.className ?? "";
};

/** Catálogo completo de itens da Loja de Moedas (ilimitados). */
export type ShopSeedItem = {
  id: string;
  kind: "frame" | "tag" | "banner" | "division_special" | "nick_effect";
  name: string;
  price: number;
  sort: number;
};

export const COIN_SHOP_BANNER_ITEMS: readonly ShopSeedItem[] = [
  { id: "banner_tatico_noturno", kind: "banner", name: "Batalhão Noturno", price: 15000, sort: 1 },
  {
    id: "banner_camuflagem_animada",
    kind: "banner",
    name: "Camuflagem Dinâmica",
    price: 22000,
    sort: 2,
  },
  { id: "banner_ouro_imperial", kind: "banner", name: "Ouro Imperial", price: 28000, sort: 3 },
  { id: "banner_ondas_neon", kind: "banner", name: "Ondas de Neon", price: 36000, sort: 4 },
  { id: "banner_fogo_combate", kind: "banner", name: "Partículas de Fogo", price: 45000, sort: 5 },
  {
    id: "banner_matrix_digital",
    kind: "banner",
    name: "Chuva Digital Matrix",
    price: 58000,
    sort: 6,
  },
  {
    id: "banner_relampago_elite",
    kind: "banner",
    name: "Tempestade de Raios",
    price: 70000,
    sort: 7,
  },
  { id: "banner_galaxia_cosmica", kind: "banner", name: "Galáxia Cósmica", price: 85000, sort: 8 },
  { id: "banner_alto_comando", kind: "banner", name: "Coroa Suprema EB", price: 100000, sort: 9 },
  {
    id: "banner_aurora_boreal",
    kind: "banner",
    name: "Aurora Boreal Neon",
    price: 32000,
    sort: 10,
  },
  {
    id: "banner_tempestade_cibernetica",
    kind: "banner",
    name: "Tempestade Cibernética",
    price: 40000,
    sort: 11,
  },
  { id: "banner_chamas_dragao", kind: "banner", name: "Chamas do Dragão", price: 52000, sort: 12 },
  { id: "banner_oceano_eletrico", kind: "banner", name: "Oceano Elétrico", price: 38000, sort: 13 },
  { id: "banner_galaxia_purpura", kind: "banner", name: "Galáxia Púrpura", price: 62000, sort: 14 },
  { id: "banner_matriz_verde", kind: "banner", name: "Matriz Verde", price: 48000, sort: 15 },
  { id: "banner_eclipse_solar", kind: "banner", name: "Eclipse Solar", price: 78000, sort: 16 },
  { id: "banner_nevasca_artica", kind: "banner", name: "Nevasca Ártica", price: 26000, sort: 17 },
  { id: "banner_vulcao_lava", kind: "banner", name: "Vulcão de Lava", price: 54000, sort: 18 },
  {
    id: "banner_cristal_diamante",
    kind: "banner",
    name: "Cristal Diamante",
    price: 88000,
    sort: 19,
  },
  {
    id: "banner_arco_iris_prismatico",
    kind: "banner",
    name: "Arco-Íris Prismático",
    price: 68000,
    sort: 20,
  },
  {
    id: "banner_chuva_meteoros",
    kind: "banner",
    name: "Chuva de Meteoros",
    price: 92000,
    sort: 21,
  },
  {
    id: "banner_horizonte_carmesim",
    kind: "banner",
    name: "Horizonte Carmesim",
    price: 44000,
    sort: 22,
  },
  { id: "banner_nucleo_quantico", kind: "banner", name: "Núcleo Quântico", price: 96000, sort: 23 },
  {
    id: "banner_camuflagem_neon_tatica",
    kind: "banner",
    name: "Camuflagem Neon Tática",
    price: 34000,
    sort: 24,
  },
  { id: "banner_trovao_dourado", kind: "banner", name: "Trovão Dourado", price: 82000, sort: 25 },
  {
    id: "banner_nebulosa_esmeralda",
    kind: "banner",
    name: "Nebulosa Esmeralda",
    price: 64000,
    sort: 26,
  },
  { id: "banner_inferno_rubi", kind: "banner", name: "Inferno Rubi", price: 90000, sort: 27 },
  {
    id: "banner_portal_dimensional",
    kind: "banner",
    name: "Portal Dimensional",
    price: 100000,
    sort: 28,
  },
  { id: SECRET_BANNER_ID, kind: "banner", name: "Zio Company · Eclipse", price: 100000, sort: 29 },
  {
    id: SUPREME_CREATOR_BANNER_ID,
    kind: "banner",
    name: "Banner Supremo Creator",
    price: 0,
    sort: 30,
  },
];

export const COIN_SHOP_FRAME_ITEMS: readonly ShopSeedItem[] = [
  { id: "frame_ferro", kind: "frame", name: "Recruta de Ferro", price: 300, sort: 1 },
  { id: "frame_camuflagem", kind: "frame", name: "Camuflagem Tática", price: 500, sort: 2 },
  { id: "frame_aco", kind: "frame", name: "Aço Blindado", price: 750, sort: 3 },
  { id: "frame_ouro", kind: "frame", name: "Ouro Imperial", price: 1000, sort: 4 },
  { id: "frame_fogo", kind: "frame", name: "Fogo de Combate", price: 1400, sort: 5 },
  { id: "frame_aura", kind: "frame", name: "Aura Suprema", price: 2000, sort: 6 },
  { id: "frame_vip_dourada", kind: "frame", name: "VIP Dourada Real", price: 2800, sort: 7 },
  // 16 Molduras Animadas
  { id: "frame_plasma_azul", kind: "frame", name: "Anel de Plasma Azul", price: 4500, sort: 8 },
  {
    id: "frame_aura_dourada_giratoria",
    kind: "frame",
    name: "Aura Dourada Giratória",
    price: 7500,
    sort: 9,
  },
  {
    id: "frame_fogo_carmesim_pulsante",
    kind: "frame",
    name: "Fogo Carmesim Pulsante",
    price: 8800,
    sort: 10,
  },
  { id: "frame_neon_rgb", kind: "frame", name: "Neon Arco-Íris (RGB)", price: 12000, sort: 11 },
  {
    id: "frame_cristal_esmeralda",
    kind: "frame",
    name: "Cristal Esmeralda",
    price: 6800,
    sort: 12,
  },
  { id: "frame_trovao_violeta", kind: "frame", name: "Trovão Violeta", price: 9200, sort: 13 },
  {
    id: "frame_escudo_ciano",
    kind: "frame",
    name: "Escudo de Energia Ciano",
    price: 7900,
    sort: 14,
  },
  {
    id: "frame_coroa_luz_branca",
    kind: "frame",
    name: "Coroa de Luz Branca",
    price: 14500,
    sort: 15,
  },
  { id: "frame_orbita_estelar", kind: "frame", name: "Órbita Estelar", price: 16000, sort: 16 },
  {
    id: "frame_chama_negra_roxa",
    kind: "frame",
    name: "Chama Negra Roxa",
    price: 13500,
    sort: 17,
  },
  {
    id: "frame_radar_militar_verde",
    kind: "frame",
    name: "Radar Militar Verde",
    price: 5400,
    sort: 18,
  },
  {
    id: "frame_engrenagem_dourada",
    kind: "frame",
    name: "Engrenagem Dourada Giratória",
    price: 11500,
    sort: 19,
  },
  {
    id: "frame_estrela_supernova",
    kind: "frame",
    name: "Estrela Supernova",
    price: 19500,
    sort: 20,
  },
  {
    id: "frame_aura_glacial_azul",
    kind: "frame",
    name: "Aura Glacial Azul",
    price: 9800,
    sort: 21,
  },
  { id: "frame_espinhos_rubi", kind: "frame", name: "Espinhos de Rubi", price: 15000, sort: 22 },
  {
    id: "frame_prisma_holografico",
    kind: "frame",
    name: "Prisma Holográfico",
    price: 22000,
    sort: 23,
  },
];

export const COIN_SHOP_TAG_ITEMS: readonly ShopSeedItem[] = ALL_TAGS_LIST.filter(
  (t) => typeof t.shopPrice === "number",
).map((t, index) => ({
  id: t.id,
  kind: "tag" as const,
  name: t.name,
  price: t.shopPrice ?? 1000,
  sort: index + 1,
}));

export const COIN_SHOP_SPECIAL_DIVISION_ITEMS: readonly ShopSeedItem[] = SPECIAL_SHOP_DIVISIONS.map(
  (d, index) => ({
    id: d.specialItemId ?? d.code,
    kind: "division_special" as const,
    name: d.name,
    price: 35_000 + index * 12_500,
    sort: index + 1,
  }),
);

export const COIN_SHOP_NICK_EFFECT_ITEMS: readonly ShopSeedItem[] = NICK_EFFECTS.map(
  (n, index) => ({
    id: n.id,
    kind: "nick_effect" as const,
    name: n.name,
    price: n.price,
    sort: index + 1,
  }),
);

export const SHOP_CATALOG_SEED: readonly ShopSeedItem[] = [
  ...COIN_SHOP_FRAME_ITEMS,
  ...COIN_SHOP_TAG_ITEMS,
  ...COIN_SHOP_BANNER_ITEMS,
  ...COIN_SHOP_SPECIAL_DIVISION_ITEMS,
  ...COIN_SHOP_NICK_EFFECT_ITEMS,
];

/** Loja de Itens Limitados: EXCLUSIVA em Coins com preços altos (Bilhões e Trilhões) e estoque global. */
export type LimitedShopItemDef = {
  id: string;
  kind: "banner" | "frame" | "rank" | "division";
  name: string;
  description: string;
  priceCoins: number;
  maxStock: number;
  rewardValue: string;
  tierLabel: string;
};

export const LIMITED_SHOP_ITEMS: readonly LimitedShopItemDef[] = [
  {
    id: "lim_banner_soberano_item",
    kind: "banner",
    name: "Banner Soberano Eterno",
    description: "Banner animado limitado em ouro maciço e obsidiana.",
    priceCoins: 500_000_000_000,
    maxStock: 15,
    rewardValue: "lim_banner_soberano",
    tierLabel: "Banner Limitado",
  },
  {
    id: "lim_frame_coroa_suprema_item",
    kind: "frame",
    name: "Moldura Coroa Imperial",
    description: "Moldura giratória limitada com coroa de ouro e aura real.",
    priceCoins: 750_000_000_000,
    maxStock: 12,
    rewardValue: "lim_frame_coroa_suprema",
    tierLabel: "Moldura Limitada",
  },
  {
    id: "lim_div_fef_item",
    kind: "division",
    name: "Divisão: Força Especial Fantasma",
    description: "Insígnia especial FEF equipada diretamente no seu slot ativo.",
    priceCoins: 1_000_000_000_000,
    maxStock: 10,
    rewardValue: "FEF",
    tierLabel: "Divisão Limitada",
  },
  {
    id: "lim_banner_imperial_alpha_item",
    kind: "banner",
    name: "Banner Império Ômega",
    description: "Banner cósmico imperial animado ultrarraro.",
    priceCoins: 2_000_000_000_000,
    maxStock: 8,
    rewardValue: "lim_banner_imperial_alpha",
    tierLabel: "Banner Limitado",
  },
  {
    id: "lim_frame_trono_cosmico_item",
    kind: "frame",
    name: "Moldura Trono Cósmico",
    description: "Moldura de energia cósmica roxo-dourada de edição limitada.",
    priceCoins: 3_000_000_000_000,
    maxStock: 6,
    rewardValue: "lim_frame_trono_cosmico",
    tierLabel: "Moldura Limitada",
  },
  {
    id: "lim_div_gri_item",
    kind: "division",
    name: "Divisão: Guarda Real do Imperador",
    description: "Insígnia dourada exclusiva GRI de honra máxima.",
    priceCoins: 5_000_000_000_000,
    maxStock: 5,
    rewardValue: "GRI",
    tierLabel: "Divisão Limitada",
  },
  {
    id: "lim_rank_general_imperial_item",
    kind: "rank",
    name: "Patente: General Imperial",
    description: "Patente limitada rara de prestígio máximo com brilho metálico.",
    priceCoins: 5_000_000_000_000,
    maxStock: 5,
    rewardValue: "General Imperial",
    tierLabel: "Patente Limitada",
  },
  {
    id: "lim_rank_marechal_supremo_item",
    kind: "rank",
    name: "Patente: Marechal Supremo",
    description: "A patente limitada mais rara da Loja Limitada do EB Emperor.",
    priceCoins: 10_000_000_000_000,
    maxStock: 3,
    rewardValue: "Marechal Supremo",
    tierLabel: "Patente Limitada",
  },
];

export function limitedItemInfo(id: string | null | undefined): LimitedShopItemDef | null {
  if (!id) return null;
  return LIMITED_SHOP_ITEMS.find((i) => i.id === id) ?? null;
}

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

/**
 * Trava Rígida do Conjunto Exclusivo Prismático do Creator (Tag 'CREATOR', Moldura Giratória e Nick Prismático).
 * Apenas a conta rip_zio850 (UserID 5858801016 / patente Creator) pode ver, equipar ou utilizar.
 */
export function hasCreatorPrismaticAccess(
  robloxId: number | null | undefined,
  primaryRank: string,
  nick?: string | null,
): boolean {
  return hasSupremeCreatorBannerAccess(robloxId, primaryRank, nick);
}

export function isCreatorExclusiveCosmetic(itemId: string | null | undefined): boolean {
  if (!itemId) return false;
  if (
    itemId === SUPREME_CREATOR_BANNER_ID ||
    itemId === CREATOR_PRISMATIC_TAG_ID ||
    itemId === CREATOR_PRISMATIC_FRAME_ID ||
    itemId === CREATOR_PRISMATIC_NICK_ID
  ) {
    return true;
  }
  const st = getStudioItem(itemId);
  return Boolean(st && st.destination === "inventory_creator");
}

export function isRestrictedHighRarityItem(itemId: string | null | undefined): boolean {
  return isCreatorExclusiveCosmetic(itemId);
}

export type SimulatedItemRarity =
  "Comum" | "Raro" | "Épico" | "Lendário" | "Mítico" | "Supremo" | "Exclusivo";

export const ALLOWED_SIMULATED_RARITIES: readonly SimulatedItemRarity[] = [
  "Comum",
  "Raro",
  "Épico",
  "Lendário",
];

export function getShopItemRarity(itemId: string | null | undefined): SimulatedItemRarity {
  if (!itemId) return "Comum";
  if (isCreatorExclusiveCosmetic(itemId)) return "Exclusivo";
  if (itemId === SECRET_BANNER_ID || itemId.startsWith("lim_") || limitedItemInfo(itemId)) {
    return "Supremo";
  }

  const banner = BANNERS[itemId];
  if (banner) {
    if (banner.creatorOnly || banner.secret) return "Exclusivo";
    if (banner.limited || banner.tierLabel === "Supremo") return "Supremo";
    if (banner.tierLabel === "Mítico") return "Mítico";
    if (banner.tierLabel === "Lendário") return "Lendário";
    if (banner.tierLabel === "Épico") return "Épico";
    if (banner.tierLabel === "Raro") return "Raro";
    return "Comum";
  }

  const frame = COIN_SHOP_FRAME_ITEMS.find((f) => f.id === itemId);
  if (frame) {
    if (frame.price >= 16_000) return "Supremo";
    if (frame.price >= 12_000) return "Mítico";
    if (frame.price >= 6_800) return "Lendário";
    if (frame.price >= 1_400) return "Épico";
    if (frame.price >= 750) return "Raro";
    return "Comum";
  }

  const tag = TAGS[itemId];
  if (tag) {
    if (tag.creatorOnly) return "Exclusivo";
    if (itemId === "tag_instrutor") return "Raro";
    const p = tag.shopPrice ?? 0;
    if (p >= 15_000 || p === 0) return "Supremo";
    if (p >= 9_000) return "Mítico";
    if (p >= 4_000) return "Lendário";
    if (p >= 1_000) return "Épico";
    if (p >= 500) return "Raro";
    return "Comum";
  }

  const nickFx = NICK_EFFECTS.find((n) => n.id === itemId);
  if (nickFx) {
    if (nickFx.price >= 75_000) return "Mítico";
    if (nickFx.price >= 25_000) return "Lendário";
    return "Épico";
  }

  const st = getStudioItem(itemId);
  if (st) {
    if (st.destination === "inventory_creator") return "Exclusivo";
    if (st.destination === "limited_shop") return "Supremo";
    if (st.priceCoins >= 80_000) return "Mítico";
    if (st.priceCoins >= 30_000) return "Lendário";
    if (st.priceCoins >= 5_000) return "Épico";
    if (st.priceCoins >= 1_000) return "Raro";
    return "Comum";
  }

  return "Comum";
}

export function isAllowedSimulatedItemRarity(itemId: string | null | undefined): boolean {
  if (!itemId) return true;
  const rarity = getShopItemRarity(itemId);
  return ALLOWED_SIMULATED_RARITIES.includes(rarity);
}

/** Mensagem escrita pelas regras do banco (em português) ou um aviso genérico. */
export function actionError(error: { code?: string; message: string }, fallback: string) {
  return new Error(error.code === "P0001" ? error.message : fallback);
}
