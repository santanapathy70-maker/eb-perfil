import {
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

export interface SavedEffectPreset {
  id: string;
  name: string;
  description: string;
  prompt: string;
  targetKind?: StudioItemKind;
  autoAnimations: StudioAutoAnimEffect[];
  internalEffect: StudioInternalEffectId;
  effectConfig: StudioEffectConfig;
  innerColor?: StudioColorId;
  borderColor?: StudioColorId;
  nickTextStyle?: StudioNickTextStyle;
  internalIcon?: StudioInternalIconId;
  createdAt: string;
  isBuiltin?: boolean;
}

const EFFECTS_LIBRARY_STORAGE_KEY = "eb_saved_effects_library_v1";
const EFFECTS_LIBRARY_CHANGE_EVENT = "eb-effects-library-change";

export const DEFAULT_SAVED_EFFECT_PRESETS: SavedEffectPreset[] = [
  {
    id: "builtin_sandevistan_swing",
    name: "⚡ Sandevistan + Balanço Pendular",
    description:
      "Silhuetas multicor (ciano, verde, roxo e dourado) com balanço suave para lá e para cá.",
    prompt:
      "quero uma animação oscilando para lá e para cá junto com o efeito do Sandevistan ativando",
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
    id: "builtin_brasas_turbo",
    name: "🔥 Brasas + Pulso Turbo",
    description: "Brasas subindo em camadas com brilho pulsante e varredura neon dourada.",
    prompt: "efeito de brasas subindo com brilho pulsante e varredura neon dourada",
    autoAnimations: ["pulse_glow", "neon_sweep", "floating_particles"],
    internalEffect: "embers",
    effectConfig: {
      swingEnabled: false,
      swingAngleDeg: 6,
      swingSpeedSec: 2.6,
      sandevistanEnabled: false,
      sandevistanColors: ["#f97316", "#facc15", "#ef4444", "#fb923c"],
      sandevistanSpeedSec: 1.8,
      layeredEffects: ["embers", "rays"],
      particlesEnabled: true,
      summary: "Brasas táticas + pulso luminoso",
    },
    innerColor: "vermelho",
    borderColor: "dourado",
    nickTextStyle: "gold",
    internalIcon: "flame",
    createdAt: "2026-01-01T00:00:00.000Z",
    isBuiltin: true,
  },
  {
    id: "builtin_nebulosa_prism",
    name: "🌌 Nebulosa + Partículas Prismáticas",
    description: "Brilho cósmico multicor, gradiente fluido e partículas flutuantes contínuas.",
    prompt: "efeito nebulosa cósmica com partículas flutuantes e letras prismáticas",
    autoAnimations: ["animated_gradient", "floating_particles", "prismatic_letters"],
    internalEffect: "nebula",
    effectConfig: {
      swingEnabled: false,
      swingAngleDeg: 5,
      swingSpeedSec: 2.8,
      sandevistanEnabled: false,
      sandevistanColors: ["#a855f7", "#38bdf8", "#ec4899", "#facc15"],
      sandevistanSpeedSec: 1.9,
      layeredEffects: ["nebula", "waves"],
      particlesEnabled: true,
      summary: "Nebulosa cósmica prismática",
    },
    innerColor: "roxo",
    borderColor: "prismatico",
    nickTextStyle: "prismatic",
    internalIcon: "sparkles",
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
    sandevistanColors: ["#06b6d4", "#22c55e", "#a855f7", "#facc15"],
    sandevistanSpeedSec: 1.6,
    layeredEffects: [],
    particlesEnabled: autoAnimations.includes("floating_particles"),
  };

  return {
    id,
    name: name.slice(0, 64),
    description: typeof r["description"] === "string" ? r["description"].slice(0, 180) : "",
    prompt: typeof r["prompt"] === "string" ? r["prompt"].slice(0, 300) : "",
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
    autoAnimations: sanitizeAutoAnimations(input.autoAnimations),
    effectConfig: sanitizeStudioEffectConfig(input.effectConfig) ?? {
      swingEnabled: input.autoAnimations.includes("swing_oscillate"),
      swingAngleDeg: 7,
      swingSpeedSec: 2.4,
      sandevistanEnabled:
        input.autoAnimations.includes("sandevistan_trail") ||
        input.internalEffect === "sandevistan",
      sandevistanColors: ["#06b6d4", "#22c55e", "#a855f7", "#facc15"],
      sandevistanSpeedSec: 1.6,
      layeredEffects: [],
      particlesEnabled: input.autoAnimations.includes("floating_particles"),
    },
    createdAt: new Date().toISOString(),
    isBuiltin: false,
  };
  const filtered = current.filter((item) => item.id !== nextItem.id);
  return writeStorageRaw([nextItem, ...filtered].slice(0, 40));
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
