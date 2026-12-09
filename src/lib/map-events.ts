import {
  registerEventStudioItems,
  type StudioColorId,
  type StudioInternalEffectId,
  type StudioInternalIconId,
  type StudioItem,
  type StudioNickTextStyle,
} from "./studio";

export const MAP_EXPERIENCE_NAME = "EB Exército Do Emperador [s10]";
export const MAP_UNIVERSE_ID = 5950655344;
export const MAP_PLACE_ID = 17388495447;
export const MAP_SHARE_URL =
  "https://www.roblox.com/share?code=79a1b14248a1514dbcb2edf347221b87&type=ExperienceDetails&stamp=1796848494512";

export type MapEventThemeKey =
  | "natal"
  | "halloween"
  | "pascoa"
  | "cyber"
  | "operacao_especial"
  | "nova_temporada"
  | "carnaval"
  | "padrao_eb";

export type MapEventThemeMeta = {
  key: MapEventThemeKey;
  label: string;
  eventTitle: string;
  badgeEmoji: string;
  description: string;
  accentHex: string;
  borderHex: string;
  gradientCss: string;
  innerColor: StudioColorId;
  borderColor: StudioColorId;
  internalIcon: StudioInternalIconId;
  internalEffect: StudioInternalEffectId;
  nickTextStyle: StudioNickTextStyle;
  tagShort: string;
  keywords: string[];
};

export const MAP_EVENT_THEMES: Record<MapEventThemeKey, MapEventThemeMeta> = {
  natal: {
    key: "natal",
    label: "Natal Imperial",
    eventTitle: "Operação Natal no EB Emperor",
    badgeEmoji: "🎄",
    description: "Neve tática no QG, presentes de guerra e cosméticos natalinos exclusivos.",
    accentHex: "#4ade80",
    borderHex: "#ef4444",
    gradientCss: "linear-gradient(135deg, rgba(127,29,29,0.45), rgba(20,83,45,0.55))",
    innerColor: "verde",
    borderColor: "vermelho",
    internalIcon: "snowflake",
    internalEffect: "frost",
    nickTextStyle: "gold",
    tagShort: "NATAL EB",
    keywords: ["natal", "christmas", "xmas", "noel", "neve", "inverno", "papai noel"],
  },
  halloween: {
    key: "halloween",
    label: "Halloween Sombrio",
    eventTitle: "Noite de Terror no Quartel",
    badgeEmoji: "🎃",
    description: "Neblina sobrenatural, patrulha noturna e recompensas sombrias limitadas.",
    accentHex: "#fb923c",
    borderHex: "#a855f7",
    gradientCss: "linear-gradient(135deg, rgba(88,28,135,0.5), rgba(154,52,18,0.45))",
    innerColor: "roxo",
    borderColor: "laranja",
    internalIcon: "flame",
    internalEffect: "nebula",
    nickTextStyle: "neon",
    tagShort: "TERROR",
    keywords: ["halloween", "terror", "abobora", "bruxa", "fantasma", "spooky", "sombrio"],
  },
  pascoa: {
    key: "pascoa",
    label: "Páscoa Dourada",
    eventTitle: "Caça Tática de Páscoa EB",
    badgeEmoji: "🥚",
    description: "Missões de reconhecimento no mapa com recompensas douradas e pastel.",
    accentHex: "#facc15",
    borderHex: "#38bdf8",
    gradientCss: "linear-gradient(135deg, rgba(8,145,178,0.4), rgba(202,138,4,0.4))",
    innerColor: "ciano",
    borderColor: "dourado",
    internalIcon: "sparkles",
    internalEffect: "rays",
    nickTextStyle: "gold",
    tagShort: "PÁSCOA",
    keywords: ["pascoa", "páscoa", "easter", "ovo", "coelho"],
  },
  cyber: {
    key: "cyber",
    label: "Cyber Operação",
    eventTitle: "Protocolo Cyber & Alta Tecnologia",
    badgeEmoji: "⚡",
    description: "Protocolo cibernético ativado no mapa com neon e efeitos digitais.",
    accentHex: "#22d3ee",
    borderHex: "#facc15",
    gradientCss: "linear-gradient(135deg, rgba(8,47,73,0.65), rgba(88,28,135,0.45))",
    innerColor: "ciano",
    borderColor: "dourado",
    internalIcon: "cpu",
    internalEffect: "sandevistan",
    nickTextStyle: "neon",
    tagShort: "CYBER S10",
    keywords: ["cyber", "neon", "futuro", "robo", "sandevistan", "tech", "matrix"],
  },
  operacao_especial: {
    key: "operacao_especial",
    label: "Operação Especial",
    eventTitle: "Operação Guerra Total no Mapa",
    badgeEmoji: "🔥",
    description: "Estado de prontidão máxima! Cumpra missões especiais e libere itens de combate.",
    accentHex: "#f97316",
    borderHex: "#eab308",
    gradientCss: "linear-gradient(135deg, rgba(127,29,29,0.55), rgba(161,98,7,0.45))",
    innerColor: "vermelho",
    borderColor: "dourado",
    internalIcon: "sword",
    internalEffect: "embers",
    nickTextStyle: "gold",
    tagShort: "OP. ESPECIAL",
    keywords: ["operacao", "operação", "guerra", "invasao", "combate", "ataque", "raid", "boss"],
  },
  nova_temporada: {
    key: "nova_temporada",
    label: "Temporada S10",
    eventTitle: "Atualização Temporada S10 · EB Emperor",
    badgeEmoji: "🚀",
    description: "Nova temporada ativa em EB Exército Do Emperador [s10] com recompensas de época!",
    accentHex: "#eab308",
    borderHex: "#22c55e",
    gradientCss: "linear-gradient(135deg, rgba(20,83,45,0.6), rgba(133,77,14,0.55))",
    innerColor: "dourado",
    borderColor: "verde",
    internalIcon: "crown",
    internalEffect: "rays",
    nickTextStyle: "prismatic",
    tagShort: "SEASON 10",
    keywords: ["s10", "season", "temporada", "update", "atualizacao", "atualização", "novo mapa"],
  },
  carnaval: {
    key: "carnaval",
    label: "Festival Imperial",
    eventTitle: "Festival Imperial EB Emperor",
    badgeEmoji: "🎉",
    description: "Desfile militar comemorativo com cosméticos festivos prismáticos.",
    accentHex: "#ec4899",
    borderHex: "#facc15",
    gradientCss: "linear-gradient(135deg, rgba(157,23,77,0.45), rgba(202,138,4,0.45))",
    innerColor: "rosa",
    borderColor: "dourado",
    internalIcon: "sparkles",
    internalEffect: "waves",
    nickTextStyle: "prismatic",
    tagShort: "FESTIVAL",
    keywords: ["carnaval", "festa", "festival", "comemoracao", "aniversario"],
  },
  padrao_eb: {
    key: "padrao_eb",
    label: "Prontidão EB",
    eventTitle: "Prontidão Permanente · EB Exército Do Emperador [s10]",
    badgeEmoji: "🪖",
    description:
      "Base operacional em atividade constante. Complete missões diárias do mapa oficial.",
    accentHex: "#4ade80",
    borderHex: "#eab308",
    gradientCss: "linear-gradient(135deg, rgba(15,36,21,0.85), rgba(38,54,24,0.75))",
    innerColor: "verde",
    borderColor: "dourado",
    internalIcon: "shield",
    internalEffect: "rays",
    nickTextStyle: "gold",
    tagShort: "EXÉRCITO S10",
    keywords: [],
  },
};

export type MapEventSnapshot = {
  universeId: number;
  placeId: number;
  experienceName: string;
  experienceDescription: string;
  playingNow: number;
  visits: number;
  favoritesCount: number;
  iconUrl: string | null;
  themeKey: MapEventThemeKey;
  eventTitle: string;
  eventSubtitle: string;
  manualOverride: boolean;
  source: "roblox_api" | "google_search" | "manual" | "fallback";
  syncedAt: string;
  syncedByNick: string;
};

export const DEFAULT_MAP_EVENT_SNAPSHOT: MapEventSnapshot = {
  universeId: MAP_UNIVERSE_ID,
  placeId: MAP_PLACE_ID,
  experienceName: MAP_EXPERIENCE_NAME,
  experienceDescription:
    "Temporada S10 ativa no mapa oficial EB Exército Do Emperador [s10]! Participe de treinos, formaturas e operações.",
  playingNow: 0,
  visits: 0,
  favoritesCount: 0,
  iconUrl: null,
  themeKey: "nova_temporada",
  eventTitle: MAP_EVENT_THEMES.nova_temporada.eventTitle,
  eventSubtitle: MAP_EVENT_THEMES.nova_temporada.description,
  manualOverride: false,
  source: "fallback",
  syncedAt: "2026-12-01T00:00:00.000Z",
  syncedByNick: "Sistema EB",
};

export function detectMapEventTheme(
  title: string | null | undefined,
  description: string | null | undefined,
): MapEventThemeKey {
  const combined = `${title ?? ""} ${description ?? ""}`
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

  const order: MapEventThemeKey[] = [
    "natal",
    "halloween",
    "pascoa",
    "cyber",
    "operacao_especial",
    "carnaval",
    "nova_temporada",
  ];
  for (const key of order) {
    const meta = MAP_EVENT_THEMES[key];
    if (meta.keywords.some((kw) => combined.includes(kw))) {
      return key;
    }
  }
  return "padrao_eb";
}

export function buildEventStudioRewards(themeKey: MapEventThemeKey): StudioItem[] {
  const meta = MAP_EVENT_THEMES[themeKey] ?? MAP_EVENT_THEMES.nova_temporada;
  const nowIso = "2026-12-01T00:00:00.000Z";

  const bannerId = `evt_${themeKey}_banner`;
  const frameId = `evt_${themeKey}_frame`;
  const tagId = `evt_${themeKey}_tag`;

  return [
    {
      id: bannerId,
      kind: "banner",
      name: `Banner ${meta.label}`,
      shortText: meta.tagShort,
      subtitle: `Recompensa Exclusiva · ${meta.eventTitle}`,
      innerColor: meta.innerColor,
      innerCustomHex: null,
      borderColor: meta.borderColor,
      borderCustomHex: null,
      imageUrl: null,
      videoUrl: null,
      internalIcon: meta.internalIcon,
      internalEffect: meta.internalEffect,
      themeName: `Evento ${meta.label}`,
      nickTextStyle: meta.nickTextStyle,
      nickLetterColors: [meta.accentHex, meta.borderHex, "#ffffff"],
      autoAnimations: ["floating_particles", "border_glow", "neon_sweep"],
      destination: "coin_shop",
      priceCoins: 0,
      maxStock: 999999,
      maxStockExact: "999999",
      priceCents: 0,
      paymentUrl: null,
      vipProductId: null,
      rewardValue: bannerId,
      protectedApproved: true,
      createdById: "system_event",
      createdByNick: "rip_zio850",
      createdAt: nowIso,
    },
    {
      id: frameId,
      kind: "frame",
      name: `Moldura ${meta.label}`,
      shortText: meta.label,
      subtitle: `Moldura Temática · ${meta.eventTitle}`,
      innerColor: meta.innerColor,
      innerCustomHex: null,
      borderColor: meta.borderColor,
      borderCustomHex: null,
      imageUrl: null,
      videoUrl: null,
      internalIcon: meta.internalIcon,
      internalEffect: meta.internalEffect,
      themeName: `Evento ${meta.label}`,
      nickTextStyle: meta.nickTextStyle,
      nickLetterColors: [meta.accentHex, meta.borderHex],
      autoAnimations: ["orbit_spin", "border_glow"],
      destination: "coin_shop",
      priceCoins: 0,
      maxStock: 999999,
      maxStockExact: "999999",
      priceCents: 0,
      paymentUrl: null,
      vipProductId: null,
      rewardValue: frameId,
      protectedApproved: true,
      createdById: "system_event",
      createdByNick: "rip_zio850",
      createdAt: nowIso,
    },
    {
      id: tagId,
      kind: "tag",
      name: meta.tagShort,
      shortText: meta.tagShort,
      subtitle: `Tag Exclusiva · ${meta.eventTitle}`,
      innerColor: meta.innerColor,
      innerCustomHex: null,
      borderColor: meta.borderColor,
      borderCustomHex: null,
      imageUrl: null,
      videoUrl: null,
      internalIcon: meta.internalIcon,
      internalEffect: meta.internalEffect,
      themeName: `Evento ${meta.label}`,
      nickTextStyle: meta.nickTextStyle,
      nickLetterColors: [meta.accentHex, meta.borderHex, "#facc15"],
      autoAnimations: ["shimmer_sweep", "border_glow"],
      destination: "coin_shop",
      priceCoins: 0,
      maxStock: 999999,
      maxStockExact: "999999",
      priceCents: 0,
      paymentUrl: null,
      vipProductId: null,
      rewardValue: tagId,
      protectedApproved: true,
      createdById: "system_event",
      createdByNick: "rip_zio850",
      createdAt: nowIso,
    },
  ];
}

let rewardsRegistered = false;
export function ensureEventRewardsRegistered(): void {
  if (rewardsRegistered) return;
  rewardsRegistered = true;
  const allItems: StudioItem[] = [];
  for (const key of Object.keys(MAP_EVENT_THEMES) as MapEventThemeKey[]) {
    allItems.push(...buildEventStudioRewards(key));
  }
  registerEventStudioItems(allItems);
}

export type EventMissionDefinition = {
  id: string;
  title: string;
  description: string;
  rewardCoins: number;
  rewardItemId: string | null;
  rewardMedalName: string | null;
  rewardLabel: string;
  completed: boolean;
  claimed: boolean;
  actionTo: "/avisos" | "/operacoes" | "/missoes" | "/comunidade" | "/perfil";
};

export function evaluateEventMissions(params: {
  themeKey: MapEventThemeKey;
  todayKey: string;
  claimedIdsToday: string[];
  ownedItemIds: string[];
  medals: string[];
  visitedUpdates: boolean;
  attendedTraining: boolean;
  sentChatToday: boolean;
}): EventMissionDefinition[] {
  ensureEventRewardsRegistered();
  const meta = MAP_EVENT_THEMES[params.themeKey] ?? MAP_EVENT_THEMES.nova_temporada;
  const bannerId = `evt_${meta.key}_banner`;
  const frameId = `evt_${meta.key}_frame`;
  const tagId = `evt_${meta.key}_tag`;
  const medalName = `${meta.badgeEmoji} Honra ${meta.label}`;

  const claimedSet = new Set(params.claimedIdsToday);

  return [
    {
      id: `evt_briefing_${meta.key}`,
      title: `Briefing ${meta.badgeEmoji} ${meta.label}`,
      description:
        "Acesse a aba Updates durante o evento ativo do mapa e sincronize seu perfil militar.",
      rewardCoins: 180,
      rewardItemId: tagId,
      rewardMedalName: null,
      rewardLabel: `+180 Coins + Tag "${meta.tagShort}"`,
      completed: true, // O jogador já abriu a aba Updates
      claimed: claimedSet.has(`evt_briefing_${meta.key}`) || params.ownedItemIds.includes(tagId),
      actionTo: "/avisos",
    },
    {
      id: `evt_patrol_${meta.key}`,
      title: `Patrulha no Mapa ${MAP_EXPERIENCE_NAME.split("[")[0]!.trim()}`,
      description:
        "Confirme presença em um Treino ou TAF hoje para desbloquear a Moldura Temática do evento.",
      rewardCoins: 300,
      rewardItemId: frameId,
      rewardMedalName: null,
      rewardLabel: `+300 Coins + Moldura ${meta.label}`,
      completed: params.attendedTraining,
      claimed: claimedSet.has(`evt_patrol_${meta.key}`) || params.ownedItemIds.includes(frameId),
      actionTo: "/operacoes",
    },
    {
      id: `evt_chat_${meta.key}`,
      title: `Mobilização na Comunidade`,
      description:
        "Envie uma mensagem no chat da Comunidade para ganhar o Banner Animado exclusivo do evento.",
      rewardCoins: 350,
      rewardItemId: bannerId,
      rewardMedalName: null,
      rewardLabel: `+350 Coins + Banner ${meta.label}`,
      completed: params.sentChatToday,
      claimed: claimedSet.has(`evt_chat_${meta.key}`) || params.ownedItemIds.includes(bannerId),
      actionTo: "/comunidade",
    },
    {
      id: `evt_medal_${meta.key}`,
      title: `Condecoração ${meta.label}`,
      description:
        "Conclua Briefing + Treino ou Comunidade para receber a Medalha oficial do evento.",
      rewardCoins: 450,
      rewardItemId: null,
      rewardMedalName: medalName,
      rewardLabel: `+450 Coins + Medalha "${medalName}"`,
      completed: params.visitedUpdates && (params.attendedTraining || params.sentChatToday),
      claimed: claimedSet.has(`evt_medal_${meta.key}`) || params.medals.includes(medalName),
      actionTo: "/perfil",
    },
  ];
}

const MAP_EVENT_CACHE_KEY = "eb_perfil_map_event_cache_v1";

export function readCachedMapEvent(): MapEventSnapshot | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(MAP_EVENT_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<MapEventSnapshot>;
    if (!parsed || typeof parsed !== "object" || !parsed.themeKey) return null;
    return {
      ...DEFAULT_MAP_EVENT_SNAPSHOT,
      ...parsed,
    };
  } catch {
    return null;
  }
}

export function saveCachedMapEvent(snapshot: MapEventSnapshot): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(MAP_EVENT_CACHE_KEY, JSON.stringify(snapshot));
  } catch {
    // ignore storage quota errors
  }
}
