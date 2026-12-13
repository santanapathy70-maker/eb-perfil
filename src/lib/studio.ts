import type { CSSProperties } from "react";
import type { CustomNickPalette } from "./app-types";
import { CREATOR_NICK, CREATOR_ROBLOX_ID, normalizeRankName } from "./ranks";

export type StudioItemKind = "rank" | "division" | "frame" | "banner" | "tag" | "nick_effect";

export type StudioDestination =
  "coin_shop" | "limited_shop" | "real_money" | "all_shops" | "inventory_creator";

export type StudioInternalIconId =
  | "none"
  | "crown"
  | "flame"
  | "snowflake"
  | "sparkles"
  | "zap"
  | "shield"
  | "sword"
  | "trophy"
  | "cpu"
  | "moon"
  | "star"
  | "target";

export type StudioInternalEffectId =
  | "none"
  | "embers"
  | "frost"
  | "matrix"
  | "nebula"
  | "lightning"
  | "rays"
  | "waves"
  | "sandevistan";

export type StudioColorId =
  | "vermelho"
  | "azul"
  | "verde"
  | "roxo"
  | "rosa"
  | "ciano"
  | "laranja"
  | "branco"
  | "preto"
  | "dourado"
  | "prismatico"
  | "custom";

export type StudioNickTextStyle = "solid" | "split_letters" | "neon" | "gold" | "prismatic";

export type StudioAutoAnimEffect =
  | "pulse_glow"
  | "floating_particles"
  | "gradient_flow"
  | "orbit_spin"
  | "prismatic_letters"
  | "neon_sweep"
  | "swing_oscillate"
  | "sandevistan_trail"
  | "float_gentle"
  | "tremor_shake"
  | "tilt_sway"
  | "zoom_breathe"
  | "wave_ripple";

export const STUDIO_AUTO_ANIM_LABELS: Record<StudioAutoAnimEffect, string> = {
  swing_oscillate: "↔️ Balanço de Pêndulo",
  float_gentle: "🎈 Flutuação Suave",
  pulse_glow: "🫀 Pulso de Respiração",
  tremor_shake: "⚡ Tremor de Impacto (Glitch Shake)",
  tilt_sway: "📐 Inclinação 3D (Sway)",
  zoom_breathe: "🔍 Zoom de Respiração",
  wave_ripple: "🌊 Onda Contínua",
  orbit_spin: "🌪️ Rotação Contínua (Vórtice)",
  floating_particles: "✨ Partículas Flutuantes",
  gradient_flow: "🌈 Gradiente Fluido",
  prismatic_letters: "💎 Letras Prismáticas",
  neon_sweep: "🔦 Varredura Neon",
  sandevistan_trail: "⚡ Sandevistan Afterimage",
};

export type StudioEffectConfig = {
  swingEnabled?: boolean | undefined;
  /** Ângulo de oscilação pendular (ex: 7 deg -> balança de -7° a +7°, sem giro de 360°) */
  swingAngleDeg?: number | undefined;
  /** Velocidade do ciclo pendular em segundos (menor = mais rápido) */
  swingSpeedSec?: number | undefined;
  sandevistanEnabled?: boolean | undefined;
  /** Cores das silhuetas neon Sandevistan (ex: ciano, verde, roxo, dourado) */
  sandevistanColors?: string[] | undefined;
  sandevistanSpeedSec?: number | undefined;
  /** Camadas internas combinadas simultaneamente */
  layeredEffects?: StudioInternalEffectId[] | undefined;
  particlesEnabled?: boolean | undefined;
  particleColor?: string | undefined;
  glowEnabled?: boolean | undefined;
  glowColor?: string | undefined;
  effectDirection?: "outward" | "inward" | undefined;
  effectType?: string | undefined;
  effectIntensity?: number | undefined;
  effectSpeed?: number | undefined;
  summary?: string | undefined;
};

export type StudioColorPreset = {
  id: StudioColorId;
  label: string;
  hex: string;
  brightHex: string;
  deepHex: string;
  glowRgba: string;
  isPrismatic?: boolean;
};

export const STUDIO_COLORS: readonly StudioColorPreset[] = [
  {
    id: "vermelho",
    label: "Vermelho",
    hex: "#ef4444",
    brightHex: "#fca5a5",
    deepHex: "#450a0a",
    glowRgba: "rgba(239, 68, 68, 0.72)",
  },
  {
    id: "azul",
    label: "Azul",
    hex: "#3b82f6",
    brightHex: "#93c5fd",
    deepHex: "#0f2557",
    glowRgba: "rgba(59, 130, 246, 0.72)",
  },
  {
    id: "verde",
    label: "Verde",
    hex: "#22c55e",
    brightHex: "#86efac",
    deepHex: "#063b1b",
    glowRgba: "rgba(34, 197, 94, 0.72)",
  },
  {
    id: "roxo",
    label: "Roxo",
    hex: "#a855f7",
    brightHex: "#d8b4fe",
    deepHex: "#311068",
    glowRgba: "rgba(168, 85, 247, 0.74)",
  },
  {
    id: "rosa",
    label: "Rosa",
    hex: "#ec4899",
    brightHex: "#f9a8d4",
    deepHex: "#500724",
    glowRgba: "rgba(236, 72, 153, 0.72)",
  },
  {
    id: "ciano",
    label: "Ciano",
    hex: "#06b6d4",
    brightHex: "#67e8f9",
    deepHex: "#083344",
    glowRgba: "rgba(6, 182, 212, 0.74)",
  },
  {
    id: "laranja",
    label: "Laranja",
    hex: "#f97316",
    brightHex: "#fdba74",
    deepHex: "#431407",
    glowRgba: "rgba(249, 115, 22, 0.74)",
  },
  {
    id: "branco",
    label: "Branco",
    hex: "#f8fafc",
    brightHex: "#ffffff",
    deepHex: "#334155",
    glowRgba: "rgba(248, 250, 252, 0.76)",
  },
  {
    id: "preto",
    label: "Preto",
    hex: "#27272a",
    brightHex: "#a1a1aa",
    deepHex: "#09090b",
    glowRgba: "rgba(161, 161, 170, 0.55)",
  },
  {
    id: "dourado",
    label: "Dourado Metálico",
    hex: "#eab308",
    brightHex: "#fef08a",
    deepHex: "#422006",
    glowRgba: "rgba(234, 179, 8, 0.8)",
  },
  {
    id: "prismatico",
    label: "Prismático Arco-Íris",
    hex: "#38bdf8",
    brightHex: "#fde047",
    deepHex: "#1e1b4b",
    glowRgba: "rgba(217, 70, 239, 0.78)",
    isPrismatic: true,
  },
];

export const STUDIO_KIND_LABELS: Record<StudioItemKind, string> = {
  banner: "Banner",
  frame: "Moldura",
  tag: "Tag",
  nick_effect: "Estilo de Nick",
  rank: "Patente",
  division: "Divisão",
};

export const STUDIO_DESTINATION_LABELS: Record<StudioDestination, string> = {
  coin_shop: "Loja de Moedas (Ilimitada)",
  limited_shop: "Loja Limitada (Estoque)",
  real_money: "Loja de Dinheiro Real (R$)",
  all_shops: "Todas as Lojas",
  inventory_creator: "Apenas no Meu Inventário (Creator)",
};

export const STUDIO_NICK_STYLE_LABELS: Record<StudioNickTextStyle, string> = {
  solid: "Cor Sólida + Brilho Automático",
  split_letters: "Letras com Cores Separadas",
  neon: "Brilho Neon Pulsante",
  gold: "Dourado Metálico",
  prismatic: "Prismático Arco-Íris",
};

export const STUDIO_INTERNAL_ICONS: ReadonlyArray<{ id: StudioInternalIconId; label: string }> = [
  { id: "none", label: "Sem Ícone" },
  { id: "crown", label: "Coroa" },
  { id: "flame", label: "Chamas" },
  { id: "snowflake", label: "Cristal Gelo" },
  { id: "sparkles", label: "Estrelas" },
  { id: "zap", label: "Relâmpago" },
  { id: "shield", label: "Escudo" },
  { id: "sword", label: "Espada" },
  { id: "trophy", label: "Troféu" },
  { id: "cpu", label: "Cyber Chip" },
  { id: "moon", label: "Lua Sombria" },
  { id: "star", label: "Estrela" },
  { id: "target", label: "Mira Tática" },
];

export const STUDIO_INTERNAL_EFFECTS: ReadonlyArray<{
  id: StudioInternalEffectId;
  label: string;
}> = [
  { id: "none", label: "Padrão" },
  { id: "embers", label: "Brasas & Fogo" },
  { id: "frost", label: "Cristais de Gelo" },
  { id: "matrix", label: "Chuva Digital Cyber" },
  { id: "nebula", label: "Nebulosa Cósmica" },
  { id: "lightning", label: "Descarga Elétrica" },
  { id: "rays", label: "Raios Imperiais" },
  { id: "waves", label: "Ondas Neon" },
  { id: "sandevistan", label: "⚡ Sandevistan (Afterimages)" },
];

export type StudioItem = {
  id: string;
  kind: StudioItemKind;
  name: string;
  shortText: string;
  subtitle: string;
  innerColor: StudioColorId;
  innerCustomHex: string | null;
  borderColor: StudioColorId;
  borderCustomHex: string | null;
  imageUrl: string | null;
  videoUrl?: string | null | undefined;
  internalIcon?: StudioInternalIconId | null | undefined;
  internalEffect?: StudioInternalEffectId | null | undefined;
  themeName?: string | null | undefined;
  batchId?: string | null | undefined;
  nickTextStyle: StudioNickTextStyle;
  nickLetterColors: string[];
  autoAnimations: StudioAutoAnimEffect[];
  effectConfig?: StudioEffectConfig | null | undefined;
  destination: StudioDestination;
  priceCoins: number;
  maxStock: number;
  maxStockExact?: string | null | undefined;
  priceCents: number;
  paymentUrl: string | null;
  vipProductId: string | null;
  rewardValue: string;
  protectedApproved: boolean;
  createdById: string;
  createdByNick: string;
  createdAt: string;
};

export type StudioApprovalStatus = "pending" | "approved" | "rejected";

export type StudioDraftPayload = {
  kind: StudioItemKind;
  name: string;
  shortText: string;
  subtitle: string;
  innerColor: StudioColorId;
  innerCustomHex: string | null;
  borderColor: StudioColorId;
  borderCustomHex: string | null;
  imageUrl: string | null;
  videoUrl?: string | null | undefined;
  internalIcon?: StudioInternalIconId | null | undefined;
  internalEffect?: StudioInternalEffectId | null | undefined;
  themeName?: string | null | undefined;
  batchId?: string | null | undefined;
  nickTextStyle: StudioNickTextStyle;
  nickLetterColors: string[];
  autoAnimations?: StudioAutoAnimEffect[] | undefined;
  effectConfig?: StudioEffectConfig | null | undefined;
  destination: StudioDestination;
  priceCoins: number;
  maxStock: number;
  maxStockExact?: string | null | undefined;
  priceCents: number;
  paymentUrl: string | null;
};

export type StudioApprovalRequest = {
  id: string;
  matchedTerms: string[];
  requesterId: string;
  requesterNick: string;
  status: StudioApprovalStatus;
  decidedByNick: string | null;
  decisionNote: string | null;
  decidedAt: string | null;
  createdAt: string;
  draft: StudioDraftPayload;
};

export const PRISM_PALETTE = [
  "#ff5c77",
  "#ffb703",
  "#4ade80",
  "#38bdf8",
  "#a78bfa",
  "#f472b6",
] as const;

export const DEFAULT_SANDEVISTAN_COLORS = ["#06b6d4", "#22c55e", "#a855f7", "#facc15"] as const;

export function normalizeHex(hex: string | null | undefined, fallback = "#eab308"): string {
  if (!hex) return fallback;
  const trimmed = hex.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const [, r, g, b] = trimmed.split("");
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return fallback;
}

function darkenHex(hex: string, factor = 0.34): string {
  const clean = normalizeHex(hex).slice(1);
  const r = Math.round(parseInt(clean.slice(0, 2), 16) * factor);
  const g = Math.round(parseInt(clean.slice(2, 4), 16) * factor);
  const b = Math.round(parseInt(clean.slice(4, 6), 16) * factor);
  return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`;
}

function lightenHex(hex: string, mix = 0.42): string {
  const clean = normalizeHex(hex).slice(1);
  const r = Math.round(
    parseInt(clean.slice(0, 2), 16) + (255 - parseInt(clean.slice(0, 2), 16)) * mix,
  );
  const g = Math.round(
    parseInt(clean.slice(2, 4), 16) + (255 - parseInt(clean.slice(2, 4), 16)) * mix,
  );
  const b = Math.round(
    parseInt(clean.slice(4, 6), 16) + (255 - parseInt(clean.slice(4, 6), 16)) * mix,
  );
  return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`;
}

function hexGlowRgba(hex: string, alpha = 0.72): string {
  const clean = normalizeHex(hex).slice(1);
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function resolveStudioColor(
  colorId: StudioColorId | null | undefined,
  customHex?: string | null,
): StudioColorPreset {
  if (colorId === "custom") {
    const hex = normalizeHex(customHex, "#eab308");
    return {
      id: "custom",
      label: "Personalizada",
      hex,
      brightHex: lightenHex(hex, 0.45),
      deepHex: darkenHex(hex, 0.32),
      glowRgba: hexGlowRgba(hex, 0.74),
    };
  }
  const found = STUDIO_COLORS.find((c) => c.id === colorId);
  return found ?? STUDIO_COLORS[9]!; // dourado fallback
}

const VALID_AUTO_ANIMS: ReadonlySet<StudioAutoAnimEffect> = new Set([
  "pulse_glow",
  "floating_particles",
  "gradient_flow",
  "orbit_spin",
  "prismatic_letters",
  "neon_sweep",
  "swing_oscillate",
  "sandevistan_trail",
  "float_gentle",
  "tremor_shake",
  "tilt_sway",
  "zoom_breathe",
  "wave_ripple",
]);

const VALID_EFFECT_IDS: ReadonlySet<StudioInternalEffectId> = new Set([
  "none",
  "embers",
  "frost",
  "matrix",
  "nebula",
  "lightning",
  "rays",
  "waves",
  "sandevistan",
]);

export function sanitizeAutoAnimations(raw: unknown): StudioAutoAnimEffect[] {
  if (!Array.isArray(raw)) return [];
  const out = new Set<StudioAutoAnimEffect>();
  for (const item of raw) {
    if (typeof item === "string" && VALID_AUTO_ANIMS.has(item as StudioAutoAnimEffect)) {
      out.add(item as StudioAutoAnimEffect);
    }
  }
  return Array.from(out);
}

export function sanitizeStudioEffectConfig(raw: unknown): StudioEffectConfig | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const rec = raw as Record<string, unknown>;
  const swingEnabled = Boolean(rec["swingEnabled"]);
  const rawAngle = Number(rec["swingAngleDeg"]);
  const swingAngleDeg = Number.isFinite(rawAngle)
    ? Math.max(2, Math.min(15, Math.round(rawAngle * 10) / 10))
    : 7;
  const rawSwingSpeed = Number(rec["swingSpeedSec"]);
  const swingSpeedSec = Number.isFinite(rawSwingSpeed)
    ? Math.max(0.45, Math.min(4, Math.round(rawSwingSpeed * 100) / 100))
    : 1.5;

  const sandevistanEnabled = Boolean(rec["sandevistanEnabled"]);
  const sandevistanColors = Array.isArray(rec["sandevistanColors"])
    ? rec["sandevistanColors"]
        .filter((c): c is string => typeof c === "string")
        .map((c) => normalizeHex(c, "#06b6d4"))
        .slice(0, 6)
    : [...DEFAULT_SANDEVISTAN_COLORS];
  const rawSandSpeed = Number(rec["sandevistanSpeedSec"]);
  const sandevistanSpeedSec = Number.isFinite(rawSandSpeed)
    ? Math.max(0.5, Math.min(2.5, Math.round(rawSandSpeed * 100) / 100))
    : 1.05;

  const layeredEffects = Array.isArray(rec["layeredEffects"])
    ? Array.from(
        new Set(
          rec["layeredEffects"].filter(
            (e): e is StudioInternalEffectId =>
              typeof e === "string" &&
              e !== "none" &&
              VALID_EFFECT_IDS.has(e as StudioInternalEffectId),
          ),
        ),
      ).slice(0, 5)
    : [];

  return {
    swingEnabled,
    swingAngleDeg,
    swingSpeedSec,
    sandevistanEnabled,
    sandevistanColors:
      sandevistanColors.length >= 2 ? sandevistanColors : [...DEFAULT_SANDEVISTAN_COLORS],
    sandevistanSpeedSec,
    layeredEffects,
    particlesEnabled:
      rec["particlesEnabled"] !== undefined ? Boolean(rec["particlesEnabled"]) : undefined,
    particleColor:
      typeof rec["particleColor"] === "string"
        ? normalizeHex(rec["particleColor"], "#facc15")
        : undefined,
    glowEnabled: rec["glowEnabled"] !== undefined ? Boolean(rec["glowEnabled"]) : undefined,
    glowColor:
      typeof rec["glowColor"] === "string" ? normalizeHex(rec["glowColor"], "#06b6d4") : undefined,
    effectDirection:
      rec["effectDirection"] === "outward" || rec["effectDirection"] === "inward"
        ? (rec["effectDirection"] as "outward" | "inward")
        : "inward",
    effectType: typeof rec["effectType"] === "string" ? rec["effectType"].slice(0, 32) : undefined,
    effectIntensity: Number.isFinite(Number(rec["effectIntensity"]))
      ? Math.max(1, Math.min(10, Number(rec["effectIntensity"])))
      : undefined,
    effectSpeed: Number.isFinite(Number(rec["effectSpeed"]))
      ? Math.max(0.5, Math.min(3, Number(rec["effectSpeed"])))
      : undefined,
    summary: typeof rec["summary"] === "string" ? rec["summary"].slice(0, 140) : undefined,
  };
}

export function hasSwingOscillate(
  item?: {
    autoAnimations?: readonly StudioAutoAnimEffect[] | undefined;
    effectConfig?: StudioEffectConfig | null | undefined;
  } | null,
): boolean {
  if (!item) return false;
  return Boolean(
    item.effectConfig?.swingEnabled || item.autoAnimations?.includes("swing_oscillate"),
  );
}

export function hasSandevistanLayer(
  item?: {
    internalEffect?: StudioInternalEffectId | null | undefined;
    autoAnimations?: readonly StudioAutoAnimEffect[] | undefined;
    effectConfig?: StudioEffectConfig | null | undefined;
  } | null,
): boolean {
  if (!item) return false;
  return Boolean(
    item.internalEffect === "sandevistan" ||
    item.effectConfig?.sandevistanEnabled ||
    item.autoAnimations?.includes("sandevistan_trail") ||
    item.effectConfig?.layeredEffects?.includes("sandevistan"),
  );
}

export function deriveAutoAnimations(input: {
  kind: StudioItemKind;
  innerColor: StudioColorId;
  borderColor: StudioColorId;
  hasImage: boolean;
  nickTextStyle?: StudioNickTextStyle | undefined;
  internalEffect?: StudioInternalEffectId | null | undefined;
  effectConfig?: StudioEffectConfig | null | undefined;
}): StudioAutoAnimEffect[] {
  const set = new Set<StudioAutoAnimEffect>(["pulse_glow", "gradient_flow"]);
  const hasPrism = input.innerColor === "prismatico" || input.borderColor === "prismatico";
  const hasGoldOrGlow =
    input.innerColor === "dourado" ||
    input.borderColor === "dourado" ||
    input.innerColor === "ciano" ||
    input.borderColor === "ciano" ||
    input.innerColor === "roxo" ||
    input.borderColor === "roxo" ||
    input.innerColor === "rosa" ||
    input.borderColor === "rosa";

  if (input.kind === "frame") {
    set.add("orbit_spin");
  }
  if (
    input.hasImage ||
    hasPrism ||
    hasGoldOrGlow ||
    input.kind === "banner" ||
    input.kind === "rank" ||
    input.effectConfig?.particlesEnabled
  ) {
    set.add("floating_particles");
  }
  if (hasPrism || input.nickTextStyle === "prismatic" || input.nickTextStyle === "split_letters") {
    set.add("prismatic_letters");
  }
  if (hasGoldOrGlow || input.nickTextStyle === "neon" || input.nickTextStyle === "gold") {
    set.add("neon_sweep");
  }
  if (input.effectConfig?.swingEnabled) {
    set.add("swing_oscillate");
  }
  if (
    input.internalEffect === "sandevistan" ||
    input.effectConfig?.sandevistanEnabled ||
    input.effectConfig?.layeredEffects?.includes("sandevistan")
  ) {
    set.add("sandevistan_trail");
  }
  return Array.from(set);
}

/** Garante apenas URLs seguras (https/http/relative ou data:image raster) contra XSS. */
export function sanitizeStudioImageUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed.length <= 1_800_000 ? trimmed : null;
  }
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

/** Garante apenas URLs de vídeo seguras (YouTube, MP4/WebM/Mov via http/https). */
export function sanitizeStudioVideoUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

export function sanitizePaymentUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Converte uma imagem/GIF da galeria em DataURL Base64 preservando 100% da animação em GIFs
 * e a fidelidade original de fotos abaixo de ~900 KB. Comprime apenas fotos muito pesadas.
 */
export async function compressImageFileToDataUrl(file: File, maxDim = 640): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Selecione um arquivo de imagem válido (PNG, JPG, WebP ou GIF).");
  }
  if (file.type === "image/svg+xml") {
    throw new Error("Arquivos SVG externos não são permitidos; envie PNG, JPG, WebP ou GIF.");
  }
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Não foi possível ler a imagem."));
    reader.readAsDataURL(file);
  });

  // GIFs animados nunca devem passar por canvas (perderiam os frames da animação)
  if (file.type === "image/gif") {
    if (rawDataUrl.length > 1_800_000) {
      throw new Error(
        "Esse GIF ultrapassa 1,3 MB. Envie um GIF menor ou cole o link direto da imagem.",
      );
    }
    return rawDataUrl;
  }

  // Preserva fotos normais sem perda visual
  if (rawDataUrl.length <= 900_000) {
    return rawDataUrl;
  }

  if (typeof Image === "undefined" || typeof document === "undefined") {
    return rawDataUrl;
  }
  return await new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const targetDim = Math.max(maxDim, 640);
      const ratio = Math.min(1, targetDim / Math.max(img.width || 1, img.height || 1));
      const w = Math.max(1, Math.round(img.width * ratio));
      const h = Math.max(1, Math.round(img.height * ratio));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(rawDataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      const webp = canvas.toDataURL("image/webp", 0.9);
      const result = webp.startsWith("data:image/webp") ? webp : canvas.toDataURL("image/png");
      resolve(result.length <= 1_800_000 ? result : rawDataUrl.slice(0, 1_800_000));
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}

function normalizeProtectedCandidate(text: string): { spaced: string; compact: string } {
  const base = text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/0/g, "o")
    .replace(/1/g, "i")
    .replace(/3/g, "e")
    .replace(/4/g, "a")
    .replace(/5/g, "s")
    .replace(/7/g, "t");
  const spaced = base.replace(/[^a-z0-9]+/g, " ").trim();
  const compact = base.replace(/[^a-z0-9]/g, "");
  return { spaced, compact };
}

/**
 * Trava de Segurança de Nomes Protegidos:
 * Detecta Creator, Sub Creator, Sub-Creator, Zio Company e variações de escrita.
 */
export function detectProtectedStudioNames(texts: Array<string | null | undefined>): {
  isProtected: boolean;
  matchedTerms: string[];
} {
  const matched = new Set<string>();
  for (const raw of texts) {
    if (!raw) continue;
    const { spaced, compact } = normalizeProtectedCandidate(raw);
    if (!compact) continue;

    if (compact.includes("subcreator") || /\bsub\s+creator\b/.test(spaced)) {
      matched.add("Sub-Creator");
    }
    if (
      /\bcreator\b/.test(spaced) ||
      (compact.includes("creator") && !compact.includes("subcreator")) ||
      compact.includes("criador")
    ) {
      matched.add("Creator");
    }
    if (compact.includes("ziocompany") || (/\bzio\b/.test(spaced) && /\bcompany\b/.test(spaced))) {
      matched.add("Zio Company");
    }
  }
  return {
    isProtected: matched.size > 0,
    matchedTerms: Array.from(matched),
  };
}

export function canUserAccessStudio(
  robloxId: number | null | undefined,
  nick: string | null | undefined,
  rank: string | null | undefined,
  extraData: unknown,
  roles: readonly string[] = [],
): boolean {
  if (
    robloxId === CREATOR_ROBLOX_ID ||
    (nick && nick.toLowerCase() === CREATOR_NICK) ||
    (rank && normalizeRankName(rank) === "Creator")
  ) {
    return true;
  }
  const extra =
    typeof extraData === "object" && extraData !== null
      ? (extraData as Record<string, unknown>)
      : {};
  if (extra["studio_access"] !== true) return false;
  const norm = rank ? normalizeRankName(rank) : "";
  const isAdminRank =
    norm === "HeadAdmin" || norm === "Sub-Creator" || norm === "Zio Company" || norm === "Creator";
  return isAdminRank || roles.includes("admin") || roles.includes("owner");
}

/** Monta variáveis CSS dinâmicas para interior e borda separados + animações automáticas + Sandevistan + Balanço Pendular. */
export function buildStudioVisualVars(item: {
  innerColor: StudioColorId;
  innerCustomHex?: string | null | undefined;
  borderColor: StudioColorId;
  borderCustomHex?: string | null | undefined;
  effectConfig?: StudioEffectConfig | null | undefined;
}): CSSProperties {
  const inner = resolveStudioColor(item.innerColor, item.innerCustomHex);
  const border = resolveStudioColor(item.borderColor, item.borderCustomHex);
  const cfg = item.effectConfig;
  const sColors =
    cfg?.sandevistanColors && cfg.sandevistanColors.length > 0
      ? cfg.sandevistanColors
      : [...DEFAULT_SANDEVISTAN_COLORS];
  const swingAngle = cfg?.swingAngleDeg ?? 7;
  const swingSpeed = cfg?.swingSpeedSec ?? 1.5;
  const sandSpeed = cfg?.sandevistanSpeedSec ?? 1.05;

  return {
    "--studio-inner": inner.hex,
    "--studio-inner-bright": inner.brightHex,
    "--studio-inner-deep": inner.deepHex,
    "--studio-border": border.hex,
    "--studio-border-bright": border.brightHex,
    "--studio-glow": cfg?.glowColor ? hexGlowRgba(cfg.glowColor, 0.78) : border.glowRgba,
    "--studio-inner-glow": inner.glowRgba,
    "--swing-angle": `${swingAngle}deg`,
    "--swing-speed": `${swingSpeed}s`,
    "--sandevistan-c1": sColors[0] ?? "#06b6d4",
    "--sandevistan-c2": sColors[1] ?? sColors[0] ?? "#22c55e",
    "--sandevistan-c3": sColors[2] ?? sColors[1] ?? "#a855f7",
    "--sandevistan-c4": sColors[3] ?? sColors[0] ?? "#facc15",
    "--sandevistan-speed": `${sandSpeed}s`,
  } as CSSProperties;
}

export function studioBorderBackground(item: {
  borderColor: StudioColorId;
  borderCustomHex?: string | null | undefined;
}): string {
  const border = resolveStudioColor(item.borderColor, item.borderCustomHex);
  if (border.isPrismatic) {
    return "conic-gradient(from var(--aura-angle, 0deg), #ef4444, #eab308, #22c55e, #06b6d4, #a855f7, #ec4899, #ef4444)";
  }
  return `conic-gradient(from var(--aura-angle, 0deg), ${border.hex}, ${border.brightHex}, ${border.deepHex}, ${border.brightHex}, ${border.hex})`;
}

export function studioInnerBackground(item: {
  innerColor: StudioColorId;
  innerCustomHex?: string | null | undefined;
}): string {
  const inner = resolveStudioColor(item.innerColor, item.innerCustomHex);
  if (inner.isPrismatic) {
    return "linear-gradient(125deg, #7f1d1d, #854d0e, #14532d, #164e63, #581c87, #831843)";
  }
  return `linear-gradient(130deg, ${inner.deepHex} 0%, ${inner.hex} 52%, ${inner.deepHex} 100%)`;
}

// ============================================================================
// Registro em Memória Sincronizado com o Banco Global (Store / Queries)
// ============================================================================

const studioById = new Map<string, StudioItem>();
const studioByReward = new Map<string, StudioItem>();
const eventRewardById = new Map<string, StudioItem>();

export function registerEventStudioItems(items: readonly StudioItem[]): void {
  for (const item of items) {
    eventRewardById.set(item.id, item);
    if (item.rewardValue) {
      eventRewardById.set(item.rewardValue, item);
    }
  }
}

export function registerStudioItems(items: readonly StudioItem[]): void {
  studioById.clear();
  studioByReward.clear();
  for (const item of items) {
    studioById.set(item.id, item);
    if (item.rewardValue) {
      studioByReward.set(item.rewardValue, item);
    }
  }
}

export function upsertStudioItem(item: StudioItem): void {
  studioById.set(item.id, item);
  if (item.rewardValue) {
    studioByReward.set(item.rewardValue, item);
  }
}

export function removeStudioItemFromRegistry(id: string): void {
  const existing = studioById.get(id);
  if (existing?.rewardValue) {
    studioByReward.delete(existing.rewardValue);
  }
  studioById.delete(id);
}

export function getStudioItem(idOrReward: string | null | undefined): StudioItem | null {
  if (!idOrReward) return null;
  return (
    studioById.get(idOrReward) ??
    studioByReward.get(idOrReward) ??
    eventRewardById.get(idOrReward) ??
    null
  );
}

export function getAllStudioItems(): StudioItem[] {
  const merged = new Map<string, StudioItem>();
  for (const item of eventRewardById.values()) {
    merged.set(item.id, item);
  }
  for (const item of studioById.values()) {
    merged.set(item.id, item);
  }
  return Array.from(merged.values());
}

export function getStudioItemsByKind(kind: StudioItemKind): StudioItem[] {
  return getAllStudioItems().filter((i) => i.kind === kind);
}

/** Valida e higieniza a Paleta Individual de Nick do jogador (com trava Creator para modos prismáticos). */
export function sanitizeNickPalette(
  raw: unknown,
  allowCreatorPrismatic: boolean,
): CustomNickPalette | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const rawMode = String(obj["mode"] ?? "solid");
  const isCreatorMode =
    rawMode === "creator_prismatic_letters" || rawMode === "creator_prismatic_wave";
  if (isCreatorMode && !allowCreatorPrismatic) return null;

  const mode: CustomNickPalette["mode"] =
    rawMode === "gradient" ||
    rawMode === "creator_prismatic_letters" ||
    rawMode === "creator_prismatic_wave"
      ? rawMode
      : "solid";

  const color1 = normalizeHex(typeof obj["color1"] === "string" ? obj["color1"] : null, "#facc15");
  const color2 = normalizeHex(typeof obj["color2"] === "string" ? obj["color2"] : null, "#38bdf8");
  const glow = Boolean(obj["glow"]);
  const pulse = Boolean(obj["pulse"]);
  const rawLetters = Array.isArray(obj["letterColors"]) ? obj["letterColors"] : [];
  const letterColors = rawLetters
    .slice(0, 32)
    .map((c, idx) =>
      normalizeHex(typeof c === "string" ? c : null, PRISM_PALETTE[idx % PRISM_PALETTE.length]!),
    );

  return { mode, color1, color2, glow, pulse, letterColors };
}

// ============================================================================
// Motor Procedural Interno Sem API Externa (0s / Zero 503 / Zero Cota)
// ============================================================================

type ThemeTemplate = {
  key: string;
  label: string;
  keywords: string[];
  innerColor: StudioColorId;
  innerCustomHex: string | null;
  borderColor: StudioColorId;
  borderCustomHex: string | null;
  internalIcon: StudioInternalIconId;
  internalEffect: StudioInternalEffectId;
  nickTextStyle: StudioNickTextStyle;
  letterColors: string[];
  prefixes: string[];
  tagShort: string;
  divisionCode: string;
};

const STUDIO_THEME_TEMPLATES: readonly ThemeTemplate[] = [
  {
    key: "esportes",
    label: "Esportes",
    keywords: ["esporte", "esportes", "futebol", "copa", "campeao", "atleta", "olimpico", "arena"],
    innerColor: "verde",
    innerCustomHex: null,
    borderColor: "dourado",
    borderCustomHex: null,
    internalIcon: "trophy",
    internalEffect: "rays",
    nickTextStyle: "gold",
    letterColors: ["#22c55e", "#facc15", "#ffffff", "#22c55e"],
    prefixes: [
      "Campeão Arena",
      "Taça EB",
      "Atleta Supremo",
      "Ouro Olímpico",
      "Estádio Tático",
      "MVP Emperor",
    ],
    tagShort: "CAMPEÃO",
    divisionCode: "ESP-EB",
  },
  {
    key: "militar",
    label: "Militar EB",
    keywords: [
      "militar",
      "eb",
      "exercito",
      "exercito brasileiro",
      "tatico",
      "selva",
      "guerra",
      "soldado",
      "elite",
    ],
    innerColor: "verde",
    innerCustomHex: null,
    borderColor: "dourado",
    borderCustomHex: null,
    internalIcon: "shield",
    internalEffect: "rays",
    nickTextStyle: "gold",
    letterColors: ["#4ade80", "#eab308", "#a3e635"],
    prefixes: [
      "Comandos Selva",
      "Força Tática",
      "Blindado EB",
      "Guardião Pátria",
      "Brigada Elite",
      "Vanguarda",
    ],
    tagShort: "TÁTICO",
    divisionCode: "TAC-EB",
  },
  {
    key: "fogo",
    label: "Fogo Infernal",
    keywords: ["fogo", "chama", "chamas", "vulcao", "lava", "brasa", "inferno", "phoenix", "fenix"],
    innerColor: "vermelho",
    innerCustomHex: null,
    borderColor: "laranja",
    borderCustomHex: null,
    internalIcon: "flame",
    internalEffect: "embers",
    nickTextStyle: "neon",
    letterColors: ["#ef4444", "#f97316", "#facc15"],
    prefixes: [
      "Chama Eterna",
      "Brasa Suprema",
      "Fênix Rubra",
      "Vulcão Tático",
      "Labareda Real",
      "Ígneo",
    ],
    tagShort: "CHAMAS",
    divisionCode: "FOGO-X",
  },
  {
    key: "gelo",
    label: "Gelo Ártico",
    keywords: ["gelo", "artico", "nevasca", "frio", "cristal", "diamante", "frost", "glacial"],
    innerColor: "ciano",
    innerCustomHex: null,
    borderColor: "branco",
    borderCustomHex: null,
    internalIcon: "snowflake",
    internalEffect: "frost",
    nickTextStyle: "neon",
    letterColors: ["#67e8f9", "#e0f2fe", "#38bdf8"],
    prefixes: [
      "Tempestade Polar",
      "Cristal Glacial",
      "Zero Absoluto",
      "Nevasca Real",
      "Geleira Alpha",
      "Ártico",
    ],
    tagShort: "GLACIAL",
    divisionCode: "GELO-A",
  },
  {
    key: "galaxia",
    label: "Galáxia Cósmica",
    keywords: [
      "galaxia",
      "espaco",
      "cosmico",
      "cosmo",
      "estrelas",
      "universo",
      "nebula",
      "nebulosa",
      "astral",
    ],
    innerColor: "roxo",
    innerCustomHex: null,
    borderColor: "rosa",
    borderCustomHex: null,
    internalIcon: "sparkles",
    internalEffect: "nebula",
    nickTextStyle: "prismatic",
    letterColors: ["#a855f7", "#ec4899", "#38bdf8", "#facc15"],
    prefixes: [
      "Nebulosa Orion",
      "Supernova",
      "Horizonte Estelar",
      "Via Láctea",
      "Vórtice Cósmico",
      "Astral",
    ],
    tagShort: "GALÁXIA",
    divisionCode: "COSM-1",
  },
  {
    key: "neon",
    label: "Neon Elétrico",
    keywords: ["neon", "luz", "brilho", "eletrico", "laser", "rgb", "prismatico", "arco iris"],
    innerColor: "ciano",
    innerCustomHex: null,
    borderColor: "rosa",
    borderCustomHex: null,
    internalIcon: "zap",
    internalEffect: "waves",
    nickTextStyle: "prismatic",
    letterColors: ["#06b6d4", "#ec4899", "#a855f7", "#22c55e"],
    prefixes: [
      "Pulso Neon",
      "Laser Hiper",
      "Prisma Elétrico",
      "Onda Fluor",
      "Energia Máxima",
      "Spectrum",
    ],
    tagShort: "NEON",
    divisionCode: "NEON-9",
  },
  {
    key: "ouro",
    label: "Ouro Imperial",
    keywords: ["ouro", "dourado", "gold", "rico", "luxo", "tesouro", "soberano", "rei", "coroa"],
    innerColor: "dourado",
    innerCustomHex: null,
    borderColor: "branco",
    borderCustomHex: null,
    internalIcon: "crown",
    internalEffect: "rays",
    nickTextStyle: "gold",
    letterColors: ["#fef08a", "#eab308", "#f59e0b"],
    prefixes: [
      "Ouro Maciço",
      "Coroa Dourada",
      "Cetro Real",
      "Reserva Imperial",
      "Legado Áureo",
      "Monarca",
    ],
    tagShort: "OURO",
    divisionCode: "AU-777",
  },
  {
    key: "cyber",
    label: "Cyber Matrix",
    keywords: [
      "cyber",
      "cibernetico",
      "matrix",
      "hacker",
      "robo",
      "futuro",
      "tech",
      "digital",
      "ia",
    ],
    innerColor: "preto",
    innerCustomHex: null,
    borderColor: "verde",
    borderCustomHex: null,
    internalIcon: "cpu",
    internalEffect: "matrix",
    nickTextStyle: "neon",
    letterColors: ["#22c55e", "#67e8f9", "#4ade80"],
    prefixes: [
      "Núcleo Cyber",
      "Código Matrix",
      "Protocolo X",
      "Firewall Alpha",
      "Sintético V9",
      "HyperBot",
    ],
    tagShort: "CYBER",
    divisionCode: "CYB-01",
  },
  {
    key: "sombra",
    label: "Sombra Noturna",
    keywords: [
      "sombra",
      "sombras",
      "trevas",
      "noturno",
      "noite",
      "dark",
      "preto",
      "fantasma",
      "ninja",
    ],
    innerColor: "preto",
    innerCustomHex: null,
    borderColor: "roxo",
    borderCustomHex: null,
    internalIcon: "moon",
    internalEffect: "lightning",
    nickTextStyle: "split_letters",
    letterColors: ["#a855f7", "#64748b", "#c084fc", "#f8fafc"],
    prefixes: [
      "Espectro Noturno",
      "Lâmina Oculta",
      "Eclipse Sombrio",
      "Corvo Fantasma",
      "Vulto Negro",
      "Abismo",
    ],
    tagShort: "SOMBRA",
    divisionCode: "SHD-00",
  },
  {
    key: "imperial",
    label: "Imperial Supremo",
    keywords: ["imperial", "imperio", "emperor", "supremo", "alto comando", "lendario", "mitico"],
    innerColor: "dourado",
    innerCustomHex: null,
    borderColor: "vermelho",
    borderCustomHex: null,
    internalIcon: "sword",
    internalEffect: "rays",
    nickTextStyle: "gold",
    letterColors: ["#ef4444", "#facc15", "#ffffff"],
    prefixes: [
      "Guarda Imperial",
      "Legião Emperor",
      "Trono Dourado",
      "Marechal Supremo",
      "Ordem Real",
      "Imperador",
    ],
    tagShort: "IMPERIAL",
    divisionCode: "IMP-EB",
  },
  {
    key: "sandevistan",
    label: "Sandevistan Cyber",
    keywords: [
      "sandevistan",
      "david",
      "martinez",
      "edgerunners",
      "cyberpunk",
      "cyberware",
      "afterimage",
      "velocidade",
      "militech",
    ],
    innerColor: "preto",
    innerCustomHex: null,
    borderColor: "dourado",
    borderCustomHex: null,
    internalIcon: "zap",
    internalEffect: "sandevistan",
    nickTextStyle: "split_letters",
    letterColors: ["#facc15", "#06b6d4", "#22c55e", "#fde047"],
    prefixes: [
      "Sandevistan Mk.V",
      "David Martinez",
      "Edgerunner Spine",
      "Vulto Neural",
      "Sinal Apogee",
      "Cyber Velocidade",
    ],
    tagShort: "SANDEVISTAN",
    divisionCode: "SAND-V5",
  },
];

function stripAccentsLower(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export type ProceduralCommandResult = {
  summary: string;
  themeLabel: string;
  themeName: string | null;
  destination: StudioDestination;
  isThemedStore: boolean;
  isPackage: boolean;
  protectedMatch: { isProtected: boolean; matchedTerms: string[] };
  drafts: StudioDraftPayload[];
};

/**
 * Motor procedural determinístico interno (0 ms, sem API externa, sem erro 503):
 * interpreta comandos como "criar pacote de Esportes", "criar 5 banners limitados de Fogo",
 * "criar loja temática Galáxia" ou "criar patentes de Elite".
 */
export function parseStudioCommandAndGenerate(
  rawCommand: string,
  options?: { isCreator?: boolean },
): ProceduralCommandResult {
  const command = rawCommand.trim();
  const norm = stripAccentsLower(command);
  const words = norm.split(/[^a-z0-9]+/).filter(Boolean);

  // 1. Detectar Tema
  let matchedTheme = STUDIO_THEME_TEMPLATES.find((t) =>
    t.keywords.some((kw) => {
      if (kw.includes(" ")) return norm.includes(kw);
      return words.includes(kw) || norm.includes(kw);
    }),
  );
  if (!matchedTheme) {
    matchedTheme = STUDIO_THEME_TEMPLATES[1]!; // Militar EB padrão
  }

  // 2. Detectar Modo (Loja Temática / Pacote / Itens Específicos)
  const isThemedStore =
    /\bloja\s+tematica\b/.test(norm) ||
    /\bnova\s+loja\b/.test(norm) ||
    /\bloja\s+de\b/.test(norm) ||
    /\bvitrine\b/.test(norm);
  const isPackage =
    !isThemedStore &&
    (/\bpacote\b/.test(norm) ||
      /\bpack\b/.test(norm) ||
      /\bkit\b/.test(norm) ||
      /\bconjunto\b/.test(norm) ||
      /\bcolecao\b/.test(norm));

  // 3. Detectar Destino
  let destination: StudioDestination = "coin_shop";
  if (/\btodas\s+as\s+lojas\b/.test(norm)) {
    destination = "all_shops";
  } else if (
    /\blimitad[oa]s?\b/.test(norm) ||
    /\bestoque\b/.test(norm) ||
    /\bedicao\s+limitada\b/.test(norm)
  ) {
    destination = "limited_shop";
  } else if (/\bdinheiro\b|\breais\b|\breal\b|\bpix\b|\br\$/.test(norm)) {
    destination = "real_money";
  } else if (
    /\bmeu\s+inventario\b|\bexclusivo\s+creator\b|\binventario\s+creator\b/.test(norm) &&
    options?.isCreator
  ) {
    destination = "inventory_creator";
  }

  // 4. Detectar Quantidade (1..12)
  const countMatch = norm.match(/\b(\d{1,2})\b/);
  const explicitCount = countMatch ? Math.max(1, Math.min(12, Number(countMatch[1]))) : null;

  // 5. Detectar Categorias explícitas
  const requestedKinds: StudioItemKind[] = [];
  if (/\bbanners?\b/.test(norm)) requestedKinds.push("banner");
  if (/\bmolduras?\b|\bframes?\b/.test(norm)) requestedKinds.push("frame");
  if (/\btags?\b/.test(norm)) requestedKinds.push("tag");
  if (/\bpatentes?\b|\branks?\b/.test(norm)) requestedKinds.push("rank");
  if (/\bdivis(ao|oes)\b/.test(norm)) requestedKinds.push("division");
  if (/\bnicks?\b|\bestilos?\b|\befeitos?\b/.test(norm)) requestedKinds.push("nick_effect");

  // 6. Nome da Loja Temática / Pacote (para agrupamento e exclusão em lote)
  const themeName = isThemedStore
    ? `Loja ${matchedTheme.label}`
    : isPackage
      ? `Pacote ${matchedTheme.label}`
      : null;

  const baseKinds: StudioItemKind[] = isThemedStore
    ? ["banner", "frame", "tag", "nick_effect", "rank", "division"]
    : isPackage
      ? requestedKinds.length > 0
        ? requestedKinds
        : ["banner", "frame", "tag", "nick_effect", "division"]
      : requestedKinds.length > 0
        ? requestedKinds
        : ["banner"];

  const targetCount = explicitCount ?? (isThemedStore ? 6 : isPackage ? baseKinds.length : 1);

  const KIND_NOUN: Record<StudioItemKind, string> = {
    banner: "Banner",
    frame: "Moldura",
    tag: "Tag",
    nick_effect: "Nick",
    rank: "Patente",
    division: "Divisão",
  };

  const drafts: StudioDraftPayload[] = [];
  for (let i = 0; i < targetCount; i++) {
    const kind = baseKinds[i % baseKinds.length]!;
    const variantBase =
      matchedTheme.prefixes[i % matchedTheme.prefixes.length] ?? matchedTheme.label;
    const suffixNum =
      targetCount > matchedTheme.prefixes.length || (requestedKinds.length === 1 && targetCount > 1)
        ? ` ${i + 1}`
        : "";
    const itemName =
      kind === "tag"
        ? `${matchedTheme.tagShort}${suffixNum}`
        : kind === "rank"
          ? `${variantBase}${suffixNum}`
          : kind === "division"
            ? `Divisão ${variantBase}${suffixNum}`
            : `${KIND_NOUN[kind]} ${variantBase}${suffixNum}`;

    const shortText =
      kind === "division"
        ? `${matchedTheme.divisionCode}${i > 0 ? `-${i + 1}` : ""}`
        : kind === "tag"
          ? `${matchedTheme.tagShort}${suffixNum}`
          : variantBase.slice(0, 16);

    const priceCoins =
      destination === "limited_shop"
        ? 500_000_000_000 + i * 250_000_000_000
        : kind === "rank" || kind === "division"
          ? 75_000 + i * 15_000
          : 25_000 + i * 10_000;
    const priceCents = 1490 + i * 500;
    const maxStock = Math.max(5, 25 - i * 2);

    // Alterna leve variação interna/borda em pacotes multi-itens para manter identidade visual rica
    const flipColors = i % 2 === 1 && matchedTheme.borderColor !== "branco";
    const innerColor = flipColors ? matchedTheme.borderColor : matchedTheme.innerColor;
    const borderColor = flipColors ? matchedTheme.innerColor : matchedTheme.borderColor;
    const wantsFxLayers =
      /\b(sandevistan|oscil|balanc|pendul|para la e para ca|afterimage|vulto)\b/.test(norm);
    const fxOverlay = wantsFxLayers ? parseEffectAiCommand(command, kind) : null;

    drafts.push({
      kind,
      name: itemName.slice(0, 48),
      shortText: shortText.slice(0, 24),
      subtitle: `${themeName ?? matchedTheme.label} · Gerado no Estúdio`,
      innerColor,
      innerCustomHex: matchedTheme.innerCustomHex,
      borderColor,
      borderCustomHex: matchedTheme.borderCustomHex,
      imageUrl: null,
      internalIcon: matchedTheme.internalIcon,
      internalEffect:
        fxOverlay && fxOverlay.internalEffect !== "none"
          ? fxOverlay.internalEffect
          : matchedTheme.internalEffect,
      ...(fxOverlay
        ? { autoAnimations: fxOverlay.autoAnimations, effectConfig: fxOverlay.effectConfig }
        : {}),
      themeName,
      nickTextStyle: matchedTheme.nickTextStyle,
      nickLetterColors: matchedTheme.letterColors,
      destination,
      priceCoins:
        destination === "coin_shop" || destination === "limited_shop" || destination === "all_shops"
          ? priceCoins
          : 0,
      maxStock,
      priceCents: destination === "real_money" || destination === "all_shops" ? priceCents : 0,
      paymentUrl: null,
    });
  }

  const protectedMatch = detectProtectedStudioNames([
    command,
    ...drafts.flatMap((d) => [d.name, d.shortText, d.subtitle]),
  ]);

  const summary = isThemedStore
    ? `Loja Temática "${themeName}" gerada com ${drafts.length} itens coordenados (${matchedTheme.label}).`
    : isPackage
      ? `Pacote "${themeName}" gerado com ${drafts.length} itens temáticos (${matchedTheme.label}).`
      : `${drafts.length} ${drafts.length === 1 ? "item gerado" : "itens gerados"} com tema ${matchedTheme.label}.`;

  return {
    summary,
    themeLabel: matchedTheme.label,
    themeName,
    destination,
    isThemedStore,
    isPackage,
    protectedMatch,
    drafts,
  };
}

export type GeneratedEffectsResult = {
  presetName: string;
  assistantReply: string;
  autoAnimations: StudioAutoAnimEffect[];
  internalEffect: StudioInternalEffectId;
  effectConfig: StudioEffectConfig;
  innerColor?: StudioColorId;
  borderColor?: StudioColorId;
  nickTextStyle?: StudioNickTextStyle;
  internalIcon?: StudioInternalIconId;
};

/**
 * Interpretador inteligente em português para geração de camadas combinadas de animação e efeitos CSS/Canvas
 * (ex: balanço pendular sem giro 360° + efeito Sandevistan multicolorido simultâneo).
 */
export function parseEffectAiCommand(
  rawPrompt: string,
  targetKind: StudioItemKind = "banner",
): GeneratedEffectsResult {
  const prompt = rawPrompt.trim();
  const norm = stripAccentsLower(prompt);

  const autoAnims = new Set<StudioAutoAnimEffect>(["pulse_glow", "gradient_flow"]);
  const layeredEffects: StudioInternalEffectId[] = [];

  // 1. Movimento pendular / oscilação ("oscilando para lá e para cá", "balanço", sem 360°)
  const wantsSwing =
    /\boscil/.test(norm) ||
    /\bpara la e para ca\b/.test(norm) ||
    /\bida e volta\b/.test(norm) ||
    /\bindo e vindo\b/.test(norm) ||
    /\bbalanc/.test(norm) ||
    /\bpendul/.test(norm) ||
    /\bgirando para la e para ca\b/.test(norm) ||
    /\bswing\b/.test(norm);

  const isFast = /\brapid|\bveloz|\bintens|\bturbo|\benerg|\bacelerad/.test(norm);
  const isGentle = /\bsuave|\bleve|\blent|\bcalmo|\bdevagar/.test(norm);
  const swingAngleDeg = isFast ? 10 : isGentle ? 5 : 7;
  const swingSpeedSec = isFast ? 0.78 : isGentle ? 2.4 : 1.45;

  if (wantsSwing) {
    autoAnims.add("swing_oscillate");
  }

  // 2. Efeito Sandevistan (silhuetas neon multicoloridas com delay em cascata)
  const wantsSandevistan =
    /\bsandevistan\b/.test(norm) ||
    /\bafterimage/.test(norm) ||
    /\bvulto/.test(norm) ||
    /\bcyberpunk\b/.test(norm) ||
    /\bdavid martinez\b/.test(norm) ||
    /\bsilhueta/.test(norm);

  // Paleta solicitada para Sandevistan / glow
  const sandevistanColors: string[] = [];
  if (/\bciano\b|\bcyan\b|\bazul claro\b/.test(norm)) sandevistanColors.push("#06b6d4");
  if (/\bverde\b|\bgreen\b|\besmeralda\b/.test(norm)) sandevistanColors.push("#22c55e");
  if (/\broxo\b|\bvioleta\b|\bpurpura\b|\bpurple\b/.test(norm)) sandevistanColors.push("#a855f7");
  if (/\bdourad|\bouro\b|\bamarel|\bgold\b/.test(norm)) sandevistanColors.push("#facc15");
  if (/\bvermelh|\bcarme|\bscarlet\b/.test(norm)) sandevistanColors.push("#ef4444");
  if (/\brosa\b|\bmagenta\b|\bpink\b/.test(norm)) sandevistanColors.push("#ec4899");
  if (/\bazul\b/.test(norm) && !sandevistanColors.includes("#3b82f6")) {
    sandevistanColors.push("#3b82f6");
  }
  const finalSandColors =
    sandevistanColors.length >= 2
      ? sandevistanColors
      : sandevistanColors.length === 1
        ? [sandevistanColors[0]!, "#06b6d4", "#a855f7", "#facc15"]
        : [...DEFAULT_SANDEVISTAN_COLORS];

  if (wantsSandevistan) {
    layeredEffects.push("sandevistan");
    autoAnims.add("sandevistan_trail");
    autoAnims.add("neon_sweep");
  }

  // 3. Demais camadas visuais combináveis
  if (/\bfogo\b|\bchama|\bbrasa|\blava\b/.test(norm)) layeredEffects.push("embers");
  if (/\bgelo\b|\bcristal\b|\bneve\b|\bfrost\b/.test(norm)) layeredEffects.push("frost");
  if (/\bmatrix\b|\bdigital\b|\bhacker\b|\bcodigo\b/.test(norm)) layeredEffects.push("matrix");
  if (/\bgalaxia\b|\bnebulosa\b|\bestrel|\bcosm/.test(norm)) layeredEffects.push("nebula");
  if (/\braio\b|\beletric|\brelampago\b|\btrovao\b/.test(norm)) layeredEffects.push("lightning");
  if (/\braios\b|\bimperial\b|\bsol\b|\bcoroa\b/.test(norm)) layeredEffects.push("rays");
  if (/\bonda|\bneon\b|\bwave\b/.test(norm)) layeredEffects.push("waves");

  if (/\bparticul|\bflutuant|\bfaisca|\bspark/.test(norm) || wantsSandevistan) {
    autoAnims.add("floating_particles");
  }
  if (/\bprismatic|\barco\s*iris\b|\brgb\b/.test(norm)) {
    autoAnims.add("prismatic_letters");
  }
  if (/\bvarredura\b|\bneon\b|\bscanner\b/.test(norm)) {
    autoAnims.add("neon_sweep");
  }
  if (/\borbita\b|\b360\b/.test(norm) && !wantsSwing) {
    autoAnims.add("orbit_spin");
  }

  // Se nada específico foi citado além de um comando genérico, entrega pacote estiloso combinado
  if (!wantsSwing && !wantsSandevistan && layeredEffects.length === 0) {
    layeredEffects.push("nebula");
    autoAnims.add("floating_particles");
    autoAnims.add("neon_sweep");
  }

  const primaryEffect: StudioInternalEffectId = layeredEffects[0] ?? "none";

  // Sugestão inteligente de cores quando explícitas
  let innerColor: StudioColorId | undefined;
  let borderColor: StudioColorId | undefined;
  let nickTextStyle: StudioNickTextStyle | undefined;
  let internalIcon: StudioInternalIconId | undefined;

  if (wantsSandevistan) {
    innerColor = "preto";
    borderColor = "ciano";
    nickTextStyle = "split_letters";
    internalIcon = "zap";
  } else if (layeredEffects.includes("embers")) {
    innerColor = "vermelho";
    borderColor = "laranja";
    nickTextStyle = "neon";
    internalIcon = "flame";
  } else if (layeredEffects.includes("frost")) {
    innerColor = "ciano";
    borderColor = "branco";
    nickTextStyle = "neon";
    internalIcon = "snowflake";
  } else if (/\bprismatic|\barco\s*iris\b/.test(norm)) {
    innerColor = "prismatico";
    borderColor = "prismatico";
    nickTextStyle = "prismatic";
    internalIcon = "sparkles";
  } else if (/\broxo\b/.test(norm)) {
    innerColor = "roxo";
    borderColor = "ciano";
  } else if (/\bdourad/.test(norm)) {
    innerColor = "dourado";
    borderColor = "branco";
    nickTextStyle = "gold";
  }

  // Detecção de Direção do Efeito ("para fora" / outward vs "para dentro" / inward)
  const wantsOutward =
    /\bpara fora\b/.test(norm) ||
    /\bextern/.test(norm) ||
    /\boutward\b/.test(norm) ||
    /\bvazar\b/.test(norm) ||
    /\btransbord/.test(norm) ||
    /\bexpandir\b/.test(norm) ||
    /\bsuper saiyajin\b/.test(norm) ||
    /\bdominio infinito\b/.test(norm) ||
    /\btempestade solar\b/.test(norm) ||
    /\bfenix\b/.test(norm) ||
    /\brelampago de zeus\b/.test(norm);

  const wantsInward =
    /\bpara dentro\b/.test(norm) ||
    /\bintern/.test(norm) ||
    /\binward\b/.test(norm) ||
    /\bcontido\b/.test(norm) ||
    /\bdentro\b/.test(norm) ||
    /\bvisao noturna\b/.test(norm) ||
    /\bgelo artico\b/.test(norm);

  const effectDirection: "outward" | "inward" = wantsOutward
    ? "outward"
    : wantsInward
      ? "inward"
      : "inward";

  // Detecção de Animações Prontas no texto
  if (/\bflutuac|\bfloat\b|\blevitac/.test(norm)) autoAnims.add("float_gentle");
  if (/\bpulso\b|\brespirac|\bbreathe\b/.test(norm)) autoAnims.add("pulse_glow");
  if (/\btremor\b|\bterremoto\b|\bglitch shake\b|\btreme/.test(norm)) autoAnims.add("tremor_shake");
  if (/\binclinac|\bsway\b|\btilt\b/.test(norm)) autoAnims.add("tilt_sway");
  if (/\bzoom\b|\baproxim/.test(norm)) autoAnims.add("zoom_breathe");
  if (/\bonda\b|\bripple\b/.test(norm)) autoAnims.add("wave_ripple");
  if (/\brotac|\bvortice\b|\bspin\b|\bgir/.test(norm) && !wantsSwing) autoAnims.add("orbit_spin");

  const parts: string[] = [];
  if (wantsSwing) {
    parts.push(
      `Balanço Pendular (${swingAngleDeg}° · ${isFast ? "rápido" : isGentle ? "suave" : "equilibrado"})`,
    );
  }
  if (wantsSandevistan) {
    parts.push("Sandevistan Afterimages Neon");
  }
  for (const fx of layeredEffects) {
    if (fx !== "sandevistan" && fx !== "none") {
      const fxLabel = STUDIO_INTERNAL_EFFECTS.find((e) => e.id === fx)?.label ?? fx;
      parts.push(fxLabel);
    }
  }
  if (autoAnims.has("floating_particles")) {
    parts.push("Partículas Flutuantes");
  }
  if (wantsOutward) {
    parts.push("Efeito Para Fora (Outward)");
  }

  const presetName =
    wantsSwing && wantsSandevistan
      ? "Sandevistan + Balanço Pendular"
      : wantsSandevistan
        ? "Sandevistan Cyber Multicolor"
        : wantsSwing
          ? `Balanço Pendular ${isFast ? "Turbo" : "Suave"}`
          : parts[0] || `Efeito Custom ${STUDIO_KIND_LABELS[targetKind]}`;

  const summary = parts.join(" + ") || "Efeito Visual Combinado";
  const effectConfig: StudioEffectConfig = {
    swingEnabled: wantsSwing,
    swingAngleDeg,
    swingSpeedSec,
    sandevistanEnabled: wantsSandevistan,
    sandevistanColors: finalSandColors,
    sandevistanSpeedSec: isFast ? 0.72 : 1.05,
    layeredEffects,
    particlesEnabled: autoAnims.has("floating_particles"),
    particleColor: finalSandColors[0] ?? "#06b6d4",
    glowEnabled: true,
    glowColor: finalSandColors[0] ?? "#06b6d4",
    effectDirection,
    summary,
  };

  const assistantReply = `Apliquei na prévia de ${STUDIO_KIND_LABELS[targetKind]} (${effectDirection === "outward" ? "Direção Para Fora" : "Direção Para Dentro"}): ${summary}. Você pode visualizar em tempo real acima, ajustar parâmetros ou publicar na loja.`;

  return {
    presetName: presetName.slice(0, 48),
    assistantReply,
    autoAnimations: Array.from(autoAnims),
    internalEffect: primaryEffect,
    effectConfig,
    ...(innerColor ? { innerColor } : {}),
    ...(borderColor ? { borderColor } : {}),
    ...(nickTextStyle ? { nickTextStyle } : {}),
    ...(internalIcon ? { internalIcon } : {}),
  };
}

export function resolveAutoAnimClasses(
  item?: {
    autoAnimations?: readonly StudioAutoAnimEffect[];
    effectConfig?: StudioEffectConfig | null;
  } | null,
): string {
  if (!item?.autoAnimations) return "";
  const anims = item.autoAnimations;
  const classes: string[] = [];
  if (anims.includes("float_gentle")) classes.push("studio-anim-float");
  if (anims.includes("pulse_glow")) classes.push("studio-anim-pulse");
  if (anims.includes("tremor_shake")) classes.push("studio-anim-tremor");
  if (anims.includes("tilt_sway")) classes.push("studio-anim-tilt");
  if (anims.includes("zoom_breathe")) classes.push("studio-anim-zoom");
  if (anims.includes("wave_ripple")) classes.push("studio-anim-wave");
  if (anims.includes("orbit_spin")) classes.push("studio-anim-spin");
  return classes.join(" ");
}
