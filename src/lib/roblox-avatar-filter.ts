/**
 * Filtro de qualidade e blacklist absoluta contra skins iniciantes/padrão do Roblox
 * (Bacon Hair / Pal Hair, Touca Vermelha / Red Roblox Cap, corpos noob amarelos sem roupa e contas com poucos itens).
 */

export const BANNED_STARTER_ASSET_IDS = new Set<number>([
  // Cabelos / Chapéus iniciantes gratuitos padrão
  63690008, // Pal Hair (Bacon Hair)
  48474313, // Red Roblox Cap (Touca/boné vermelho padrão)
  48474294, // ROBLOX Girl - Hair
  376524487, // Blonde Spiked Hair
  376526888, // Chestnut Bun
  451220849, // Lavender Updo
  451221329, // True Blue Hair
  62234425, // Brown Hair
  62724852, // Chestnut Hair
  376548738, // Orange Beanie with Black Hair (starter free)
  // Roupas gratuitas padrão de conta recém-criada
  144076358, // Blue and Black Motorcycle Shirt (Bacon)
  144076760, // Dark Green Jeans (Bacon)
  382537950, // Black Jeans (Starter)
  382537569, // Grey Striped Shirt (Starter)
  382538059, // Starter Jeans variant
  398633584, // Roblox Jacket (Starter)
  398634295, // Jean Shorts (Starter)
  398635081, // Teal Shirt (Starter)
  398635338, // Pink Jean Jacket (Starter)
  607785314, // Roblox Shirt classic starter
]);

export const MIN_ACCOUNT_AGE_DAYS = 90;

/**
 * Valida se a conta Roblox possui pelo menos 90 dias de existência quando `created` está disponível.
 * Retorna `false` somente quando a data é válida e inferior a `minDays`.
 */
export function isAccountOlderThanMinDays(
  createdIso: string | null | undefined,
  minDays = MIN_ACCOUNT_AGE_DAYS,
): boolean {
  if (!createdIso || typeof createdIso !== "string") return true;
  const parsed = Date.parse(createdIso);
  if (!Number.isFinite(parsed)) return true;
  const ageDays = (Date.now() - parsed) / 86_400_000;
  return ageDays >= minDays;
}

export const DEFAULT_STARTER_FACE_IDS = new Set<number>([
  144075659, // Smile starter
  7074764, // Classic Smile
  86487700, // Silly Fun
  405705854, // Check It
]);

export const BANNED_STARTER_ASSET_NAMES_REGEX =
  /\b(pal hair|red roblox cap|bacon hair|brown charmer hair|chestnut bun|blonde spiked hair|lavender updo|true blue hair|blue and black motorcycle|dark green jeans|black jeans|grey striped shirt|roblox jacket|jean shorts|roblox girl - hair|orange beanie with black hair)\b/i;

const BODY_MESH_SLOT_NAMES = new Set([
  "torso",
  "leftarm",
  "rightarm",
  "leftleg",
  "rightleg",
  "left arm",
  "right arm",
  "left leg",
  "right leg",
  "head",
]);

const CLOTHING_SLOT_NAMES = new Set([
  "shirt",
  "pants",
  "tshirt",
  "t-shirt",
  "shirtaccessory",
  "pantsaccessory",
  "jacketaccessory",
  "sweateraccessory",
  "tshirtaccessory",
  "shortsaccessory",
  "dressskirtaccessory",
]);

const ACCESSORY_SLOT_NAMES = new Set([
  "hairaccessory",
  "hat",
  "faceaccessory",
  "neckaccessory",
  "shoulderaccessory",
  "frontaccessory",
  "backaccessory",
  "waistaccessory",
  "eyebrowaccessory",
  "eyelashaccessory",
  "gear",
]);

const MILITARY_STYLE_REGEX =
  /\b(tactical|military|helmet|camo|vest|armor|armour|combat|beret|army|soldier|nvg|goggles|rig|plate|carrier|spec\s?ops|swatch|swat|police|officer|kapitan|farda|boina|colete|capacete|militar)\b/i;

const ANIME_STYLE_REGEX =
  /\b(anime|aura|katana|ninja|shonen|saiyan|gojo|sukuna|naruto|uchiha|demon|slayer|bankai|domain|cyber|sandevistan|samurai|kitsune|fox|vampire|wings|halo|crimson|eclipse|nebula|horns|hood|mask|valk|dominus|fedora|headphones)\b/i;

/**
 * Hashes conhecidos de thumbnails padrão / touca vermelha / bacon hair / noob e lista dinâmica em runtime.
 */
export const BANNED_STARTER_THUMBNAIL_HASHES = new Set<string>([
  "CLONEDREDTOUCA000000000000000001",
  "DEFAULTSMRBLX0000000000000000000",
]);

const runtimeBannedAvatarUrls = new Set<string>();
const runtimeBannedThumbnailHashes = new Set<string>();

export type RobloxAvatarAssetInput = {
  id?: number | null;
  name?: string | null;
  assetType?: {
    id?: number | null;
    name?: string | null;
  } | null;
};

export type RobloxAvatarDetailsInput = {
  assets?: RobloxAvatarAssetInput[] | null;
  bodyColors?: {
    headColorId?: number | null;
    torsoColorId?: number | null;
    rightArmColorId?: number | null;
    leftArmColorId?: number | null;
    rightLegColorId?: number | null;
    leftLegColorId?: number | null;
  } | null;
  playerAvatarType?: string | null;
};

export type AvatarQualityEvaluation = {
  approved: boolean;
  reason?:
    | "missing_data"
    | "starter_item_banned"
    | "default_noob_body"
    | "insufficient_items"
    | "missing_clothing_or_accessories";
  itemCount: number;
  clothingCount: number;
  accessoryCount: number;
  styleTag: "military" | "anime" | "advanced";
};

export function extractRobloxThumbnailHash(url?: string | null): string | null {
  if (!url || typeof url !== "string") return null;
  const match = url.match(/Avatar(?:Headshot)?-([A-Za-z0-9]{16,64})-/i);
  return match?.[1]?.toUpperCase() ?? null;
}

export function normalizeCanonicalAvatarUrl(rawUrl?: string | null): string {
  if (!rawUrl || typeof rawUrl !== "string") return "";
  const trimmed = rawUrl.trim();
  if (!trimmed) return "";
  try {
    if (trimmed.startsWith("/api/img-proxy")) {
      const parsed = new URL(trimmed, "https://ebperfil.local");
      const inner = parsed.searchParams.get("url");
      return inner ? inner.trim() : trimmed;
    }
  } catch {
    // Ignore parse error
  }
  return trimmed;
}

export function markStarterAvatarUrlBanned(url?: string | null): void {
  const canonical = normalizeCanonicalAvatarUrl(url);
  if (!canonical) return;
  runtimeBannedAvatarUrls.add(canonical);
  const hash = extractRobloxThumbnailHash(canonical);
  if (hash) {
    runtimeBannedThumbnailHashes.add(hash);
  }
}

export function clearRuntimeBannedAvatarsForTest(): void {
  runtimeBannedAvatarUrls.clear();
  runtimeBannedThumbnailHashes.clear();
}

export function isBannedAvatarUrl(rawUrl?: string | null): boolean {
  if (!rawUrl || typeof rawUrl !== "string") return true;
  const trimmed = rawUrl.trim();
  if (!trimmed) return true;

  // Bloqueio total a SVG, base64 ou placeholders locais
  if (
    trimmed.startsWith("data:") ||
    trimmed.startsWith("blob:") ||
    trimmed.includes("image/svg+xml")
  ) {
    return true;
  }

  const canonical = normalizeCanonicalAvatarUrl(trimmed);
  if (!canonical.startsWith("https://")) return true;

  const low = canonical.toLowerCase();
  if (
    low.includes("no-avatar") ||
    low.includes("placeholder") ||
    low.includes("default_avatar") ||
    low.includes("bacon") ||
    low.includes("touca") ||
    low.includes("382538059")
  ) {
    return true;
  }

  if (runtimeBannedAvatarUrls.has(canonical)) return true;

  const hash = extractRobloxThumbnailHash(canonical);
  if (
    hash &&
    (BANNED_STARTER_THUMBNAIL_HASHES.has(hash) || runtimeBannedThumbnailHashes.has(hash))
  ) {
    return true;
  }

  return false;
}

/**
 * Avalia se o avatar retornado por `avatar.roproxy.com/v1/users/${userId}/avatar`
 * pertence a uma conta avançada (4+ itens reais customizados, sem Bacon Hair / Touca Vermelha / noob padrão).
 */
export function evaluateRobloxAvatarQuality(
  payload: RobloxAvatarDetailsInput | null | undefined,
): AvatarQualityEvaluation {
  if (!payload || !Array.isArray(payload.assets)) {
    return {
      approved: false,
      reason: "missing_data",
      itemCount: 0,
      clothingCount: 0,
      accessoryCount: 0,
      styleTag: "advanced",
    };
  }

  let customItemCount = 0;
  let clothingCount = 0;
  let accessoryCount = 0;
  let hasMilitaryKeyword = false;
  let hasAnimeKeyword = false;

  for (const asset of payload.assets) {
    const assetId = typeof asset.id === "number" ? asset.id : 0;
    const assetName = (asset.name ?? "").trim();
    const typeName = (asset.assetType?.name ?? "").trim().toLowerCase().replace(/\s+/g, "");

    if (
      (assetId > 0 && BANNED_STARTER_ASSET_IDS.has(assetId)) ||
      (assetName && BANNED_STARTER_ASSET_NAMES_REGEX.test(assetName))
    ) {
      return {
        approved: false,
        reason: "starter_item_banned",
        itemCount: 0,
        clothingCount: 0,
        accessoryCount: 0,
        styleTag: "advanced",
      };
    }

    // Ignora partes anatômicas básicas do corpo e rostos gratuitos padrão na contagem de itens avançados
    if (BODY_MESH_SLOT_NAMES.has(typeName)) continue;
    if (assetId > 0 && DEFAULT_STARTER_FACE_IDS.has(assetId)) continue;

    customItemCount += 1;

    if (CLOTHING_SLOT_NAMES.has(typeName)) {
      clothingCount += 1;
    } else if (ACCESSORY_SLOT_NAMES.has(typeName)) {
      accessoryCount += 1;
    }

    if (assetName) {
      if (MILITARY_STYLE_REGEX.test(assetName)) hasMilitaryKeyword = true;
      if (ANIME_STYLE_REGEX.test(assetName)) hasAnimeKeyword = true;
    }
  }

  const bc = payload.bodyColors;
  const isBareYellowNoob =
    Boolean(bc && bc.headColorId === 24 && bc.torsoColorId === 24) &&
    clothingCount === 0 &&
    customItemCount < 5;

  if (isBareYellowNoob) {
    return {
      approved: false,
      reason: "default_noob_body",
      itemCount: customItemCount,
      clothingCount,
      accessoryCount,
      styleTag: "advanced",
    };
  }

  if (customItemCount < 4) {
    return {
      approved: false,
      reason: "insufficient_items",
      itemCount: customItemCount,
      clothingCount,
      accessoryCount,
      styleTag: "advanced",
    };
  }

  if (accessoryCount < 2 && clothingCount === 0) {
    return {
      approved: false,
      reason: "missing_clothing_or_accessories",
      itemCount: customItemCount,
      clothingCount,
      accessoryCount,
      styleTag: "advanced",
    };
  }

  const styleTag: AvatarQualityEvaluation["styleTag"] = hasMilitaryKeyword
    ? "military"
    : hasAnimeKeyword
      ? "anime"
      : "advanced";

  return {
    approved: true,
    itemCount: customItemCount,
    clothingCount,
    accessoryCount,
    styleTag,
  };
}
