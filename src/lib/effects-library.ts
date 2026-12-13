import {
  DEFAULT_SANDEVISTAN_COLORS,
  sanitizeAutoAnimations,
  sanitizeStudioEffectConfig,
  type StudioAutoAnimEffect,
  type StudioColorId,
  type StudioEffectConfig,
  type StudioInternalEffectId,
  type StudioInternalIconId,
  type StudioItemKind,
  type StudioNickTextStyle,
} from "@/lib/studio";

export type SavedEffectCategory =
  "prontas" | "anime" | "desenhos" | "militar" | "cosmico" | "personalizado";

export interface SavedEffectPreset {
  id: string;
  name: string;
  description: string;
  prompt: string;
  category?: SavedEffectCategory | undefined;
  targetKind?: StudioItemKind | undefined;
  autoAnimations: StudioAutoAnimEffect[];
  internalEffect: StudioInternalEffectId;
  effectConfig: StudioEffectConfig;
  innerColor?: StudioColorId | undefined;
  borderColor?: StudioColorId | undefined;
  nickTextStyle?: StudioNickTextStyle | undefined;
  internalIcon?: StudioInternalIconId | undefined;
  createdAt: string;
  isBuiltin?: boolean | undefined;
}

const EFFECTS_LIBRARY_STORAGE_KEY = "eb_saved_effects_library_v2";
const EFFECTS_LIBRARY_CHANGE_EVENT = "eb-effects-library-change";

export const DEFAULT_SAVED_EFFECT_PRESETS: SavedEffectPreset[] = [
  // 1. ANIMAÇÕES PRONTAS
  {
    id: "builtin_sandevistan_swing",
    name: "⚡ Sandevistan + Balanço Pendular",
    description:
      "Silhuetas multicor (ciano, verde, roxo e dourado) com balanço suave para lá e para cá.",
    prompt:
      "quero uma animação oscilando para lá e para cá junto com o efeito do Sandevistan ativando",
    category: "prontas",
    autoAnimations: ["swing_oscillate", "sandevistan_trail", "neon_sweep"],
    internalEffect: "sandevistan",
    effectConfig: {
      swingEnabled: true,
      swingAngleDeg: 7,
      swingSpeedSec: 2.3,
      sandevistanEnabled: true,
      sandevistanColors: ["#06b6d4", "#22c55e", "#a855f7", "#facc15"],
      sandevistanSpeedSec: 1.5,
      layeredEffects: ["sandevistan", "lightning"],
      particlesEnabled: false,
      effectDirection: "outward",
      summary: "Balanço pendular + Sandevistan multicor em camadas",
    },
    innerColor: "preto",
    borderColor: "ciano",
    nickTextStyle: "neon",
    internalIcon: "zap",
    createdAt: "2026-01-01T00:00:00.000Z",
    isBuiltin: true,
  },
  {
    id: "builtin_pendulum_swing",
    name: "↔️ Balanço de Pêndulo",
    description:
      "Balanço lateral pendular de -8° a +8° sem giro 360°, mantendo o centro estabilizado.",
    prompt: "animação de balanço de pêndulo oscilando para lá e para cá de forma contínua",
    category: "prontas",
    autoAnimations: ["swing_oscillate", "neon_sweep"],
    internalEffect: "none",
    effectConfig: {
      swingEnabled: true,
      swingAngleDeg: 8,
      swingSpeedSec: 1.8,
      effectDirection: "outward",
      summary: "Balanço de pêndulo oscilando lateralmente",
    },
    createdAt: "2026-01-01T00:00:00.000Z",
    isBuiltin: true,
  },
  {
    id: "builtin_float_gentle",
    name: "🎈 Flutuação Suave (Float)",
    description: "Movimento vertical flutuante contínuo simulando levitação e gravidade zero.",
    prompt: "animação de flutuação suave subindo e descendo com leveza",
    category: "prontas",
    autoAnimations: ["float_gentle", "floating_particles"],
    internalEffect: "none",
    effectConfig: {
      effectDirection: "outward",
      particlesEnabled: true,
      particleColor: "#38bdf8",
      summary: "Flutuação suave vertical contínua",
    },
    createdAt: "2026-01-01T00:00:00.000Z",
    isBuiltin: true,
  },
  {
    id: "builtin_pulse_breathe",
    name: "🫀 Pulso de Respiração (Pulse)",
    description: "Expansão e contração rítmica com brilho luminoso pulsante e aura viva.",
    prompt: "animação de pulso de respiração com brilho neon pulsante",
    category: "prontas",
    autoAnimations: ["pulse_glow"],
    internalEffect: "none",
    effectConfig: {
      effectDirection: "outward",
      glowEnabled: true,
      glowColor: "#06b6d4",
      summary: "Pulso rítmico de respiração",
    },
    createdAt: "2026-01-01T00:00:00.000Z",
    isBuiltin: true,
  },
  {
    id: "builtin_tremor_impact",
    name: "⚡ Tremor de Impacto (Glitch Shake)",
    description:
      "Vibração de alto impacto militar com micro-deslocamentos estilo terremoto/glitch.",
    prompt: "efeito de tremor de impacto com micro terremoto e vibração rápida",
    category: "prontas",
    autoAnimations: ["tremor_shake", "neon_sweep"],
    internalEffect: "lightning",
    effectConfig: {
      effectDirection: "outward",
      glowEnabled: true,
      glowColor: "#facc15",
      layeredEffects: ["lightning"],
      summary: "Tremor de impacto militar e choque",
    },
    createdAt: "2026-01-01T00:00:00.000Z",
    isBuiltin: true,
  },
  {
    id: "builtin_tilt_sway",
    name: "📐 Inclinação 3D (Tilt Sway)",
    description:
      "Balanço angular suave com perspectiva tridimensional e inclinação nos eixos Y e X.",
    prompt: "efeito de inclinação 3D espacial com balanço suave em perspectiva",
    category: "prontas",
    autoAnimations: ["tilt_sway", "gradient_flow"],
    internalEffect: "none",
    effectConfig: {
      effectDirection: "outward",
      summary: "Inclinação 3D e balanço espacial",
    },
    createdAt: "2026-01-01T00:00:00.000Z",
    isBuiltin: true,
  },
  {
    id: "builtin_zoom_breathe",
    name: "🔍 Zoom de Respiração (Zoom In/Out)",
    description: "Zoom progressivo suave aproximando e afastando ritmicamente.",
    prompt: "animação com zoom suave de respiração aproximando e afastando",
    category: "prontas",
    autoAnimations: ["zoom_breathe"],
    internalEffect: "none",
    effectConfig: {
      effectDirection: "inward",
      summary: "Zoom dinâmico contínuo",
    },
    createdAt: "2026-01-01T00:00:00.000Z",
    isBuiltin: true,
  },
  {
    id: "builtin_wave_ripple",
    name: "🌊 Onda Contínua (Wave Ripple)",
    description: "Ondulação fluida contínua transmitindo movimento orgânico e energético.",
    prompt: "efeito de onda contínua fluida com ondulação de energia",
    category: "prontas",
    autoAnimations: ["wave_ripple", "gradient_flow"],
    internalEffect: "waves",
    effectConfig: {
      effectDirection: "outward",
      layeredEffects: ["waves"],
      summary: "Onda fluida de energia contínua",
    },
    createdAt: "2026-01-01T00:00:00.000Z",
    isBuiltin: true,
  },
  {
    id: "builtin_spin_vortex",
    name: "🌪️ Rotação Contínua (Vórtice 360°)",
    description: "Giro orbital contínuo e suave em 360 graus com vórtice concêntrico.",
    prompt: "rotação orbital contínua em vórtice de 360 graus",
    category: "prontas",
    autoAnimations: ["orbit_spin", "neon_sweep"],
    internalEffect: "rays",
    effectConfig: {
      effectDirection: "outward",
      layeredEffects: ["rays"],
      summary: "Rotação orbital contínua 360°",
    },
    createdAt: "2026-01-01T00:00:00.000Z",
    isBuiltin: true,
  },

  // 2. ANIME & SHONEN
  {
    id: "theme_super_saiyajin",
    name: "⚡ Super Saiyajin (Aura Dourada)",
    description:
      "Aura dourada flamejante, centelhas incandescentes e raios azuis transbordando para fora.",
    prompt: "efeito super saiyajin aura dourada com raios azuis transbordando para fora",
    category: "anime",
    autoAnimations: ["pulse_glow", "floating_particles", "neon_sweep"],
    internalEffect: "lightning",
    effectConfig: {
      effectDirection: "outward",
      glowEnabled: true,
      glowColor: "#facc15",
      particleColor: "#facc15",
      particlesEnabled: true,
      layeredEffects: ["lightning", "rays"],
      summary: "Aura dourada Super Saiyajin com raios",
    },
    innerColor: "dourado",
    borderColor: "ciano",
    nickTextStyle: "gold",
    internalIcon: "zap",
    createdAt: "2026-01-01T00:00:00.000Z",
    isBuiltin: true,
  },
  {
    id: "theme_dominio_infinito",
    name: "🌌 Domínio Infinito (Vórtice Violeta)",
    description:
      "Espaço cósmico com névoa roxa, distorção gravitacional e partículas infinitas vazando.",
    prompt: "domínio infinito vórtice cósmico violeta com partículas infinitas",
    category: "anime",
    autoAnimations: ["gradient_flow", "floating_particles", "orbit_spin"],
    internalEffect: "nebula",
    effectConfig: {
      effectDirection: "outward",
      glowEnabled: true,
      glowColor: "#a855f7",
      particleColor: "#38bdf8",
      particlesEnabled: true,
      layeredEffects: ["nebula", "waves"],
      summary: "Domínio infinito cósmico violeta",
    },
    innerColor: "roxo",
    borderColor: "ciano",
    nickTextStyle: "neon",
    internalIcon: "sparkles",
    createdAt: "2026-01-01T00:00:00.000Z",
    isBuiltin: true,
  },
  {
    id: "theme_sharingan_chidori",
    name: "👁️ Sharingan & Chidori",
    description: "Chamas negras com descarga elétrica cortante ciano de alta voltagem.",
    prompt: "sharingan com chidori descarga elétrica cortante e chamas",
    category: "anime",
    autoAnimations: ["sandevistan_trail", "pulse_glow", "neon_sweep"],
    internalEffect: "lightning",
    effectConfig: {
      effectDirection: "outward",
      sandevistanEnabled: true,
      sandevistanColors: ["#06b6d4", "#ef4444", "#3b82f6", "#ffffff"],
      sandevistanSpeedSec: 1.1,
      layeredEffects: ["lightning", "sandevistan"],
      summary: "Sharingan & Chidori elétrico",
    },
    innerColor: "preto",
    borderColor: "vermelho",
    nickTextStyle: "split_letters",
    internalIcon: "zap",
    createdAt: "2026-01-01T00:00:00.000Z",
    isBuiltin: true,
  },
  {
    id: "theme_bankai_imperial",
    name: "⚔️ Bankai Imperial",
    description: "Pressão espiritual esmagadora com lâminas de energia douradas e balanço suave.",
    prompt: "bankai imperial com pressão espiritual e lâminas de energia",
    category: "anime",
    autoAnimations: ["swing_oscillate", "neon_sweep", "floating_particles"],
    internalEffect: "rays",
    effectConfig: {
      effectDirection: "outward",
      swingEnabled: true,
      swingAngleDeg: 6,
      swingSpeedSec: 1.9,
      layeredEffects: ["rays", "embers"],
      summary: "Bankai imperial e pressão espiritual",
    },
    innerColor: "preto",
    borderColor: "dourado",
    nickTextStyle: "gold",
    internalIcon: "sword",
    createdAt: "2026-01-01T00:00:00.000Z",
    isBuiltin: true,
  },

  // 3. DESENHOS & NOSTALGIA
  {
    id: "theme_fogo_sagrado",
    name: "🔥 Fogo Sagrado Cartoon",
    description: "Chamas vivas de cartoon com brasas subindo e brilho alaranjado.",
    prompt: "fogo sagrado cartoon chamas vivas com brasas alaranjadas",
    category: "desenhos",
    autoAnimations: ["pulse_glow", "floating_particles"],
    internalEffect: "embers",
    effectConfig: {
      effectDirection: "outward",
      glowEnabled: true,
      glowColor: "#f97316",
      particleColor: "#facc15",
      particlesEnabled: true,
      layeredEffects: ["embers"],
      summary: "Fogo sagrado cartoon e brasas",
    },
    innerColor: "vermelho",
    borderColor: "laranja",
    nickTextStyle: "neon",
    internalIcon: "flame",
    createdAt: "2026-01-01T00:00:00.000Z",
    isBuiltin: true,
  },
  {
    id: "theme_gelo_artico",
    name: "❄️ Gelo Ártico & Cristais",
    description: "Cristais de gelo translúcidos caindo suavemente com reflexo luminoso ciano.",
    prompt: "gelo ártico cristais caindo com reflexo luminoso",
    category: "desenhos",
    autoAnimations: ["float_gentle", "pulse_glow"],
    internalEffect: "frost",
    effectConfig: {
      effectDirection: "inward",
      glowEnabled: true,
      glowColor: "#38bdf8",
      layeredEffects: ["frost"],
      summary: "Gelo ártico com cristais caindo",
    },
    innerColor: "ciano",
    borderColor: "branco",
    nickTextStyle: "neon",
    internalIcon: "snowflake",
    createdAt: "2026-01-01T00:00:00.000Z",
    isBuiltin: true,
  },
  {
    id: "theme_ben10_omnitrix",
    name: "⌚ Ben 10 Omnitrix",
    description: "Núcleo alienígena verde néon pulsante com varredura tática e partículas ativas.",
    prompt: "ben 10 omnitrix verde néon pulsante com varredura alienígena",
    category: "desenhos",
    autoAnimations: ["pulse_glow", "neon_sweep", "floating_particles"],
    internalEffect: "matrix",
    effectConfig: {
      effectDirection: "outward",
      glowEnabled: true,
      glowColor: "#22c55e",
      particleColor: "#86efac",
      particlesEnabled: true,
      layeredEffects: ["matrix", "waves"],
      summary: "Ben 10 Omnitrix verde alienígena",
    },
    innerColor: "preto",
    borderColor: "verde",
    nickTextStyle: "neon",
    internalIcon: "cpu",
    createdAt: "2026-01-01T00:00:00.000Z",
    isBuiltin: true,
  },
  {
    id: "theme_cartoon_bounce",
    name: "🤾 Cartoon Bounce",
    description: "Elástico esticando com pulso cômico e oscilação rápida para lá e para cá.",
    prompt: "cartoon bounce elástico esticando com balanço pendular",
    category: "desenhos",
    autoAnimations: ["swing_oscillate", "zoom_breathe"],
    internalEffect: "waves",
    effectConfig: {
      effectDirection: "outward",
      swingEnabled: true,
      swingAngleDeg: 10,
      swingSpeedSec: 1.1,
      layeredEffects: ["waves"],
      summary: "Cartoon bounce elástico",
    },
    innerColor: "laranja",
    borderColor: "dourado",
    nickTextStyle: "split_letters",
    internalIcon: "star",
    createdAt: "2026-01-01T00:00:00.000Z",
    isBuiltin: true,
  },

  // 4. MILITAR & FORÇAS ESPECIAIS
  {
    id: "theme_visao_noturna_nvg",
    name: "🥽 Visão Noturna NVG Tática",
    description: "Fósforo verde militar de alta definição com mira tática e ruído operacional.",
    prompt: "visão noturna nvg verde fósforo tático com mira ativa",
    category: "militar",
    autoAnimations: ["pulse_glow", "neon_sweep"],
    internalEffect: "matrix",
    effectConfig: {
      effectDirection: "inward",
      glowEnabled: true,
      glowColor: "#22c55e",
      layeredEffects: ["matrix"],
      summary: "Visão noturna tática NVG",
    },
    innerColor: "preto",
    borderColor: "verde",
    nickTextStyle: "neon",
    internalIcon: "target",
    createdAt: "2026-01-01T00:00:00.000Z",
    isBuiltin: true,
  },
  {
    id: "theme_radar_militar",
    name: "📡 Radar Militar Ativo",
    description: "Varredura circular de radar com feixe de detecção contínua e eco verde.",
    prompt: "radar militar ativo com varredura circular e mira",
    category: "militar",
    autoAnimations: ["orbit_spin", "neon_sweep"],
    internalEffect: "rays",
    effectConfig: {
      effectDirection: "outward",
      glowEnabled: true,
      glowColor: "#22c55e",
      layeredEffects: ["rays"],
      summary: "Radar militar com varredura ativa",
    },
    innerColor: "verde",
    borderColor: "branco",
    nickTextStyle: "solid",
    internalIcon: "target",
    createdAt: "2026-01-01T00:00:00.000Z",
    isBuiltin: true,
  },
  {
    id: "theme_camuflagem_cibernetica",
    name: "🛡️ Camuflagem Cibernética",
    description: "Matriz hexagonal tática com linhas cibernéticas e escudo reforçado.",
    prompt: "camuflagem cibernética tática com linhas digitais e escudo",
    category: "militar",
    autoAnimations: ["neon_sweep", "gradient_flow"],
    internalEffect: "matrix",
    effectConfig: {
      effectDirection: "inward",
      glowEnabled: true,
      glowColor: "#06b6d4",
      layeredEffects: ["matrix"],
      summary: "Camuflagem cibernética tática",
    },
    innerColor: "preto",
    borderColor: "ciano",
    nickTextStyle: "neon",
    internalIcon: "shield",
    createdAt: "2026-01-01T00:00:00.000Z",
    isBuiltin: true,
  },
  {
    id: "theme_alerta_vermelho",
    name: "🚨 Alerta Vermelho de Combate",
    description: "Luz estroboscópica de emergência militar com tremor de alerta e impacto visual.",
    prompt: "alerta vermelho de combate luz estroboscópica com tremor",
    category: "militar",
    autoAnimations: ["tremor_shake", "pulse_glow"],
    internalEffect: "lightning",
    effectConfig: {
      effectDirection: "outward",
      glowEnabled: true,
      glowColor: "#ef4444",
      layeredEffects: ["lightning"],
      summary: "Alerta vermelho de combate militar",
    },
    innerColor: "vermelho",
    borderColor: "branco",
    nickTextStyle: "neon",
    internalIcon: "shield",
    createdAt: "2026-01-01T00:00:00.000Z",
    isBuiltin: true,
  },

  // 5. CÓSMICO & MITOLÓGICO
  {
    id: "theme_tempestade_solar",
    name: "☀️ Tempestade Solar Incandescente",
    description: "Lava cósmica fluida, labaredas douradas e emissão de radiação solar para fora.",
    prompt: "tempestade solar lava cósmica e labaredas solares",
    category: "cosmico",
    autoAnimations: ["pulse_glow", "floating_particles", "gradient_flow"],
    internalEffect: "embers",
    effectConfig: {
      effectDirection: "outward",
      glowEnabled: true,
      glowColor: "#f59e0b",
      particleColor: "#facc15",
      particlesEnabled: true,
      layeredEffects: ["embers", "rays"],
      summary: "Tempestade solar incandescente",
    },
    innerColor: "laranja",
    borderColor: "dourado",
    nickTextStyle: "gold",
    internalIcon: "flame",
    createdAt: "2026-01-01T00:00:00.000Z",
    isBuiltin: true,
  },
  {
    id: "theme_buraco_negro",
    name: "🕳️ Buraco Negro Gravitacional",
    description: "Distorção de horizonte de eventos, matéria sendo sugada e névoa violeta escura.",
    prompt: "buraco negro gravitacional com distorção e névoa violeta",
    category: "cosmico",
    autoAnimations: ["orbit_spin", "pulse_glow"],
    internalEffect: "nebula",
    effectConfig: {
      effectDirection: "outward",
      glowEnabled: true,
      glowColor: "#7c3aed",
      layeredEffects: ["nebula"],
      summary: "Buraco negro gravitacional",
    },
    innerColor: "preto",
    borderColor: "roxo",
    nickTextStyle: "solid",
    internalIcon: "moon",
    createdAt: "2026-01-01T00:00:00.000Z",
    isBuiltin: true,
  },
  {
    id: "theme_relampago_zeus",
    name: "⚡ Relâmpago de Zeus",
    description: "Trovões celestiais dourados com centelhas e descargas elétricas divinas.",
    prompt: "relâmpago de zeus trovões celestiais dourados e centelhas",
    category: "cosmico",
    autoAnimations: ["tremor_shake", "neon_sweep", "pulse_glow"],
    internalEffect: "lightning",
    effectConfig: {
      effectDirection: "outward",
      glowEnabled: true,
      glowColor: "#eab308",
      layeredEffects: ["lightning", "rays"],
      summary: "Relâmpago celestial de Zeus",
    },
    innerColor: "dourado",
    borderColor: "branco",
    nickTextStyle: "gold",
    internalIcon: "zap",
    createdAt: "2026-01-01T00:00:00.000Z",
    isBuiltin: true,
  },
  {
    id: "theme_fenix_renascida",
    name: "🦅 Fênix Renascida",
    description: "Cinzas incandescentes douradas e penas de fogo eterno que nunca se apagam.",
    prompt: "fênix renascida cinzas incandescentes e penas de fogo eterno",
    category: "cosmico",
    autoAnimations: ["float_gentle", "floating_particles", "pulse_glow"],
    internalEffect: "embers",
    effectConfig: {
      effectDirection: "outward",
      glowEnabled: true,
      glowColor: "#ef4444",
      particleColor: "#facc15",
      particlesEnabled: true,
      layeredEffects: ["embers", "waves"],
      summary: "Fênix renascida em chamas eternas",
    },
    innerColor: "vermelho",
    borderColor: "dourado",
    nickTextStyle: "neon",
    internalIcon: "flame",
    createdAt: "2026-01-01T00:00:00.000Z",
    isBuiltin: true,
  },
];

function sanitizePreset(raw: unknown): SavedEffectPreset | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const id = typeof r["id"] === "string" && r["id"].trim() ? r["id"].trim() : null;
  const name = typeof r["name"] === "string" && r["name"].trim() ? r["name"].trim() : null;
  if (!id || !name) return null;

  const autoAnimations = sanitizeAutoAnimations(r["autoAnimations"]);
  const effectConfig = sanitizeStudioEffectConfig(r["effectConfig"]) ?? {
    swingEnabled: autoAnimations.includes("swing_oscillate"),
    swingAngleDeg: 7,
    swingSpeedSec: 2.4,
    sandevistanEnabled:
      autoAnimations.includes("sandevistan_trail") || r["internalEffect"] === "sandevistan",
    sandevistanColors: [...DEFAULT_SANDEVISTAN_COLORS],
    sandevistanSpeedSec: 1.6,
    layeredEffects: [],
    particlesEnabled: autoAnimations.includes("floating_particles"),
  };

  const rawCat = r["category"];
  const category: SavedEffectCategory =
    rawCat === "prontas" ||
    rawCat === "anime" ||
    rawCat === "desenhos" ||
    rawCat === "militar" ||
    rawCat === "cosmico" ||
    rawCat === "personalizado"
      ? (rawCat as SavedEffectCategory)
      : "personalizado";

  return {
    id,
    name: name.slice(0, 64),
    description: typeof r["description"] === "string" ? r["description"].slice(0, 180) : "",
    prompt: typeof r["prompt"] === "string" ? r["prompt"].slice(0, 300) : "",
    category,
    targetKind:
      typeof r["targetKind"] === "string" ? (r["targetKind"] as StudioItemKind) : undefined,
    autoAnimations,
    internalEffect:
      typeof r["internalEffect"] === "string"
        ? (r["internalEffect"] as StudioInternalEffectId)
        : "none",
    effectConfig,
    innerColor:
      typeof r["innerColor"] === "string" ? (r["innerColor"] as StudioColorId) : undefined,
    borderColor:
      typeof r["borderColor"] === "string" ? (r["borderColor"] as StudioColorId) : undefined,
    nickTextStyle:
      typeof r["nickTextStyle"] === "string"
        ? (r["nickTextStyle"] as StudioNickTextStyle)
        : undefined,
    internalIcon:
      typeof r["internalIcon"] === "string"
        ? (r["internalIcon"] as StudioInternalIconId)
        : undefined,
    createdAt: typeof r["createdAt"] === "string" ? r["createdAt"] : new Date().toISOString(),
    isBuiltin: Boolean(r["isBuiltin"]),
  };
}

function readStorageRaw(): SavedEffectPreset[] {
  if (typeof window === "undefined") return [...DEFAULT_SAVED_EFFECT_PRESETS];
  try {
    const raw = window.localStorage.getItem(EFFECTS_LIBRARY_STORAGE_KEY);
    if (!raw) {
      window.localStorage.setItem(
        EFFECTS_LIBRARY_STORAGE_KEY,
        JSON.stringify(DEFAULT_SAVED_EFFECT_PRESETS),
      );
      return [...DEFAULT_SAVED_EFFECT_PRESETS];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...DEFAULT_SAVED_EFFECT_PRESETS];
    const clean = parsed
      .map(sanitizePreset)
      .filter((item): item is SavedEffectPreset => Boolean(item));
    return clean.length > 0 ? clean : [...DEFAULT_SAVED_EFFECT_PRESETS];
  } catch {
    return [...DEFAULT_SAVED_EFFECT_PRESETS];
  }
}

function writeStorageRaw(list: SavedEffectPreset[]): SavedEffectPreset[] {
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(EFFECTS_LIBRARY_STORAGE_KEY, JSON.stringify(list));
      window.dispatchEvent(new CustomEvent(EFFECTS_LIBRARY_CHANGE_EVENT));
    } catch {
      // ignora quota errors
    }
  }
  return list;
}

export function getSavedEffectsLibrary(): SavedEffectPreset[] {
  return readStorageRaw();
}

export function saveEffectPreset(
  input: Omit<SavedEffectPreset, "id" | "createdAt" | "isBuiltin"> & { id?: string },
): SavedEffectPreset[] {
  const current = readStorageRaw();
  const nextItem: SavedEffectPreset = {
    ...input,
    id: input.id ?? `fx_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: input.name.trim().slice(0, 64) || "Efeito Personalizado",
    description: input.description.trim().slice(0, 180),
    prompt: input.prompt.trim().slice(0, 300),
    category: input.category ?? "personalizado",
    autoAnimations: sanitizeAutoAnimations(input.autoAnimations),
    effectConfig: sanitizeStudioEffectConfig(input.effectConfig) ?? {
      swingEnabled: input.autoAnimations.includes("swing_oscillate"),
      swingAngleDeg: 7,
      swingSpeedSec: 2.4,
      sandevistanEnabled:
        input.autoAnimations.includes("sandevistan_trail") ||
        input.internalEffect === "sandevistan",
      sandevistanColors: [...DEFAULT_SANDEVISTAN_COLORS],
      sandevistanSpeedSec: 1.6,
      layeredEffects: [],
      particlesEnabled: input.autoAnimations.includes("floating_particles"),
    },
    createdAt: new Date().toISOString(),
    isBuiltin: false,
  };
  const filtered = current.filter((item) => item.id !== nextItem.id);
  return writeStorageRaw([nextItem, ...filtered].slice(0, 60));
}

export function deleteSavedEffectPreset(id: string): SavedEffectPreset[] {
  const current = readStorageRaw();
  const next = current.filter((item) => item.id !== id);
  return writeStorageRaw(next);
}

export function resetDefaultEffects(): SavedEffectPreset[] {
  return writeStorageRaw([...DEFAULT_SAVED_EFFECT_PRESETS]);
}

export function subscribeEffectsLibrary(cb: (list: SavedEffectPreset[]) => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => cb(getSavedEffectsLibrary());
  window.addEventListener(EFFECTS_LIBRARY_CHANGE_EVENT, handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener(EFFECTS_LIBRARY_CHANGE_EVENT, handler);
    window.removeEventListener("storage", handler);
  };
}
