import type { CSSProperties } from "react";
import { CREATOR_NICK, CREATOR_ROBLOX_ID, normalizeRankName } from "./ranks";

export type StudioItemKind = "rank" | "division" | "frame" | "banner" | "tag" | "nick_effect";

export type StudioDestination = "inventory_creator" | "coin_shop" | "limited_shop" | "real_money";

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
  | "neon_sweep";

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
  inventory_creator: "Inventário Exclusivo do Creator",
  coin_shop: "Loja de Moedas (Ilimitada)",
  limited_shop: "Loja Limitada (Estoque)",
  real_money: "Loja Dinheiro Real (R$)",
};

export const STUDIO_NICK_STYLE_LABELS: Record<StudioNickTextStyle, string> = {
  solid: "Cor Sólida + Brilho Automático",
  split_letters: "Letras com Cores Separadas",
  neon: "Brilho Neon Pulsante",
  gold: "Dourado Metálico",
  prismatic: "Prismático Arco-Íris",
};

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
  nickTextStyle: StudioNickTextStyle;
  nickLetterColors: string[];
  autoAnimations: StudioAutoAnimEffect[];
  destination: StudioDestination;
  priceCoins: number;
  maxStock: number;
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
  draft: {
    kind: StudioItemKind;
    name: string;
    shortText: string;
    subtitle: string;
    innerColor: StudioColorId;
    innerCustomHex: string | null;
    borderColor: StudioColorId;
    borderCustomHex: string | null;
    imageUrl: string | null;
    nickTextStyle: StudioNickTextStyle;
    nickLetterColors: string[];
    destination: StudioDestination;
    priceCoins: number;
    maxStock: number;
    priceCents: number;
    paymentUrl: string | null;
  };
};

export const PRISM_PALETTE = [
  "#ff5c77",
  "#ffb703",
  "#4ade80",
  "#38bdf8",
  "#a78bfa",
  "#f472b6",
] as const;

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

export function deriveAutoAnimations(input: {
  kind: StudioItemKind;
  innerColor: StudioColorId;
  borderColor: StudioColorId;
  hasImage: boolean;
  nickTextStyle?: StudioNickTextStyle;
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
    input.kind === "rank"
  ) {
    set.add("floating_particles");
  }
  if (hasPrism || input.nickTextStyle === "prismatic" || input.nickTextStyle === "split_letters") {
    set.add("prismatic_letters");
  }
  if (hasGoldOrGlow || input.nickTextStyle === "neon" || input.nickTextStyle === "gold") {
    set.add("neon_sweep");
  }
  return Array.from(set);
}

/** Garante apenas URLs seguras (https/http/relative ou data:image raster) contra XSS. */
export function sanitizeStudioImageUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed.length <= 450_000 ? trimmed : null;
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

/** Comprime uma imagem local em DataURL Base64 segura e leve para sincronização global. */
export async function compressImageFileToDataUrl(file: File, maxDim = 360): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Selecione um arquivo de imagem válido (PNG, JPG, WebP ou GIF).");
  }
  if (file.type === "image/svg+xml") {
    throw new Error("Arquivos SVG externos não são permitidos; envie PNG, JPG ou WebP.");
  }
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Não foi possível ler a imagem."));
    reader.readAsDataURL(file);
  });
  if (typeof Image === "undefined" || typeof document === "undefined") {
    return rawDataUrl;
  }
  return await new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const ratio = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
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
      const webp = canvas.toDataURL("image/webp", 0.84);
      const result = webp.startsWith("data:image/webp") ? webp : canvas.toDataURL("image/png");
      resolve(result);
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

/** Monta variáveis CSS dinâmicas para interior e borda separados + animações automáticas. */
export function buildStudioVisualVars(item: {
  innerColor: StudioColorId;
  innerCustomHex?: string | null;
  borderColor: StudioColorId;
  borderCustomHex?: string | null;
}): CSSProperties {
  const inner = resolveStudioColor(item.innerColor, item.innerCustomHex);
  const border = resolveStudioColor(item.borderColor, item.borderCustomHex);
  return {
    "--studio-inner": inner.hex,
    "--studio-inner-bright": inner.brightHex,
    "--studio-inner-deep": inner.deepHex,
    "--studio-border": border.hex,
    "--studio-border-bright": border.brightHex,
    "--studio-glow": border.glowRgba,
    "--studio-inner-glow": inner.glowRgba,
  } as CSSProperties;
}

export function studioBorderBackground(item: {
  borderColor: StudioColorId;
  borderCustomHex?: string | null;
}): string {
  const border = resolveStudioColor(item.borderColor, item.borderCustomHex);
  if (border.isPrismatic) {
    return "conic-gradient(from var(--aura-angle, 0deg), #ef4444, #eab308, #22c55e, #06b6d4, #a855f7, #ec4899, #ef4444)";
  }
  return `conic-gradient(from var(--aura-angle, 0deg), ${border.hex}, ${border.brightHex}, ${border.deepHex}, ${border.brightHex}, ${border.hex})`;
}

export function studioInnerBackground(item: {
  innerColor: StudioColorId;
  innerCustomHex?: string | null;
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
  return studioById.get(idOrReward) ?? studioByReward.get(idOrReward) ?? null;
}

export function getAllStudioItems(): StudioItem[] {
  return Array.from(studioById.values());
}

export function getStudioItemsByKind(kind: StudioItemKind): StudioItem[] {
  return getAllStudioItems().filter((i) => i.kind === kind);
}
