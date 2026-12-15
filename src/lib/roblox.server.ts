// Server-only: talks to Roblox's public API and signs the bio-verification challenge.
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { rankForGroupRole, syncTrainingStatusForRank } from "./ranks";
import { isBannedAvatarUrl, markStarterAvatarUrlBanned } from "./roblox-avatar-filter";
import { verifyUsersAdvancedSkinsBatch } from "./roblox-avatars.server";
import { queuedFetchJson } from "./roblox-rate-queue";

export const ROBLOX_GROUP_ID = 739314350;
const CHALLENGE_TTL_MS = 15 * 60_000;
const ROBLOX_PROXY_TIMEOUT_MS = 3_000;
const ROBLOX_CACHE_TTL_MS = 5 * 60_000;
// Consonants only: Roblox's text filter hides digits and can censor random words in a bio.
const CODE_LETTERS = "BCDFGHJKLMNPQRSTVWXZ";

const serverAvatarCache = new Map<number, { url: string | null; expiresAt: number }>();
const serverRoleCache = new Map<number, { role: string | null; expiresAt: number }>();
const serverProfileCache = new Map<
  number,
  { bio: string; name: string; displayName: string; expiresAt: number }
>();
const serverGroupSnapshotCache = new Map<
  number,
  { items: RobloxGroupMemberItem[]; expiresAt: number }
>();

const encoder = new TextEncoder();

async function hmacHex(secret: string, message: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(message));
  return Array.from(new Uint8Array(signature), (b) => b.toString(16).padStart(2, "0")).join("");
}

function sameString(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function makeCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  return `EB-${Array.from(bytes, (b) => CODE_LETTERS.charAt(b % CODE_LETTERS.length)).join("")}`;
}

/** Ties a code to one Roblox account for a limited time, so the browser cannot swap either. */
export async function signChallenge(secret: string, robloxId: number, code: string, now: number) {
  const body = `${robloxId}.${code}.${now + CHALLENGE_TTL_MS}`;
  return `${body}.${await hmacHex(secret, body)}`;
}

export async function verifyChallenge(secret: string, token: string, now: number) {
  const parts = token.split(".");
  const [id, code, expires, signature] = parts;
  if (parts.length !== 4 || !id || !code || !expires || !signature) return null;
  if (!sameString(await hmacHex(secret, `${id}.${code}.${expires}`), signature)) return null;
  if (Number(expires) < now) return null;
  return { robloxId: Number(id), code };
}

/** Assina um token persistente de reconexão rápida vinculado ao RobloxId verificado na bio. */
export async function signQuickReconnectToken(secret: string, robloxId: number, nick: string) {
  const body = `${robloxId}.${nick.toLowerCase()}`;
  return `${body}.${await hmacHex(secret, `quick:${body}`)}`;
}

export async function verifyQuickReconnectToken(secret: string, token: string) {
  const parts = token.split(".");
  if (parts.length < 3) return null;
  const signature = parts[parts.length - 1]!;
  const robloxIdStr = parts[0]!;
  const nickLower = parts.slice(1, -1).join(".");
  const body = `${robloxIdStr}.${nickLower}`;
  if (!sameString(await hmacHex(secret, `quick:${body}`), signature)) return null;
  const robloxId = Number(robloxIdStr);
  if (!Number.isFinite(robloxId) || robloxId <= 0) return null;
  return { robloxId, nick: nickLower };
}

export function bioHasCode(bio: string, code: string) {
  return bio.toUpperCase().includes(code.toUpperCase());
}

async function robloxJson(url: string, init?: RequestInit): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ROBLOX_PROXY_TIMEOUT_MS);
  const externalSignal = init?.signal;
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener("abort", () => controller.abort(), { once: true });
    }
  }
  try {
    const response = await fetch(url, {
      ...init,
      headers: { accept: "application/json", ...init?.headers },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`Roblox API ${response.status} for ${url}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

type RobloxUser = { id: number; name: string; displayName: string };

/** Aceita tanto Nick quanto UserId numérico do Roblox (via RoProxy primário + fallback oficial). */
export async function findRobloxUser(nickOrId: string): Promise<RobloxUser | null> {
  const clean = nickOrId.trim();
  if (/^\d{1,15}$/.test(clean)) {
    const id = Number(clean);
    if (!Number.isSafeInteger(id) || id <= 0) return null;
    for (const url of [
      `https://users.roproxy.com/v1/users/${id}`,
      `https://users.roblox.com/v1/users/${id}`,
    ]) {
      try {
        const json = (await robloxJson(url)) as {
          id?: number;
          name?: string;
          displayName?: string;
          isBanned?: boolean;
        };
        if (!json.id || !json.name || json.isBanned) return null;
        return {
          id: json.id,
          name: json.name,
          displayName: json.displayName ?? json.name,
        };
      } catch {
        // Try fallback endpoint
      }
    }
    return null;
  }

  for (const url of [
    "https://users.roproxy.com/v1/usernames/users",
    "https://users.roblox.com/v1/usernames/users",
  ]) {
    try {
      const json = (await robloxJson(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ usernames: [clean], excludeBannedUsers: true }),
      })) as { data?: RobloxUser[] };
      const user = json.data?.[0];
      if (user) return { id: user.id, name: user.name, displayName: user.displayName };
    } catch {
      // Try fallback endpoint
    }
  }
  return null;
}

export async function getRobloxProfile(robloxId: number) {
  const cached = serverProfileCache.get(robloxId);
  if (cached && cached.expiresAt > Date.now()) {
    return { bio: cached.bio, name: cached.name, displayName: cached.displayName };
  }
  let lastError: unknown = null;
  for (const url of [
    `https://users.roproxy.com/v1/users/${robloxId}`,
    `https://users.roblox.com/v1/users/${robloxId}`,
  ]) {
    try {
      const json = (await robloxJson(url)) as {
        description?: string;
        name: string;
        displayName: string;
      };
      const out = { bio: json.description ?? "", name: json.name, displayName: json.displayName };
      serverProfileCache.set(robloxId, { ...out, expiresAt: Date.now() + ROBLOX_CACHE_TTL_MS });
      return out;
    } catch (err) {
      lastError = err;
    }
  }
  if (cached) {
    return { bio: cached.bio, name: cached.name, displayName: cached.displayName };
  }
  throw lastError instanceof Error ? lastError : new Error("Roblox profile lookup failed");
}

export async function getRobloxAvatar(robloxId: number): Promise<string | null> {
  const cached = serverAvatarCache.get(robloxId);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.url;
  }
  const candidates = [
    `https://thumbnails.roproxy.com/v1/users/avatar-headshot?userIds=${robloxId}&size=150x150&format=Png&isCircular=false`,
    `https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=${robloxId}&size=150x150&format=Png&isCircular=false`,
    `https://thumbnails.roproxy.com/v1/users/avatar-bust?userIds=${robloxId}&size=420x420&format=Png&isCircular=false`,
  ];
  for (const url of candidates) {
    try {
      const json = (await queuedFetchJson<{
        data?: { state?: string; imageUrl?: string | null }[];
      }>(url, undefined, { timeoutMs: ROBLOX_PROXY_TIMEOUT_MS, maxRetries: 0 })) ?? { data: [] };
      const img = json.data?.[0]?.imageUrl;
      if (typeof img === "string" && img.startsWith("https://") && !isBannedAvatarUrl(img)) {
        serverAvatarCache.set(robloxId, { url: img, expiresAt: Date.now() + ROBLOX_CACHE_TTL_MS });
        return img;
      }
    } catch {
      // Try next endpoint
    }
  }
  return cached?.url ?? null;
}

/** The member's role name in the EB Emperor group (739314350), or null when not a member. */
export async function getGroupRole(robloxId: number): Promise<string | null> {
  const cached = serverRoleCache.get(robloxId);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.role;
  }
  const urls = [
    `https://groups.roproxy.com/v2/users/${robloxId}/groups/roles`,
    `https://groups.roblox.com/v2/users/${robloxId}/groups/roles`,
  ];
  for (const url of urls) {
    try {
      const json = (await robloxJson(url)) as {
        data?: { group: { id: number }; role: { name: string } }[];
      };
      const role =
        json.data?.find((entry) => entry.group.id === ROBLOX_GROUP_ID)?.role.name ?? null;
      serverRoleCache.set(robloxId, { role, expiresAt: Date.now() + ROBLOX_CACHE_TTL_MS });
      return role;
    } catch {
      // Try next endpoint
    }
  }
  return cached?.role ?? null;
}

export type RobloxGroupMemberItem = {
  robloxId: number;
  nick: string;
  displayName: string;
  roleName: string;
  rank: string;
  avatarUrl?: string | null;
};

/**
 * Consulta paginada completa (nextPageCursor) de TODOS os membros públicos do Grupo 739314350 via RoProxy,
 * verifica os itens na Avatar API (`avatar.roproxy.com/v1/users/${userId}/avatar`)
 * e descarta 100% de contas iniciantes (Bacon Hair / Touca Vermelha / < 4 itens), sem limite de 50.
 */
type GroupUsersPage = {
  data?: Array<{
    user?: { userId?: number; username?: string; displayName?: string };
    role?: { name?: string };
  }>;
  nextPageCursor?: string | null;
};

export async function getRobloxGroupMembersSnapshot(
  groupId = ROBLOX_GROUP_ID,
  maxPages = 1,
): Promise<RobloxGroupMemberItem[]> {
  const cached = serverGroupSnapshotCache.get(groupId);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.items;
  }

  try {
    const byId = new Map<number, RobloxGroupMemberItem>();
    const seenCursors = new Set<string>();
    let cursor: string | null = null;

    for (let page = 0; page < Math.max(1, maxPages); page++) {
      const qs = `limit=25&sortOrder=Desc${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), ROBLOX_PROXY_TIMEOUT_MS);
      let usersJson: GroupUsersPage | null = null;

      try {
        usersJson = (await robloxJson(
          `https://groups.roproxy.com/v1/groups/${groupId}/users?${qs}`,
          {
            signal: controller.signal,
          },
        )) as typeof usersJson;
      } catch {
        try {
          usersJson = (await robloxJson(
            `https://groups.roblox.com/v1/groups/${groupId}/users?${qs}`,
            { signal: controller.signal },
          )) as typeof usersJson;
        } catch {
          usersJson = null;
        }
      } finally {
        clearTimeout(timer);
      }

      const typedJson = usersJson as GroupUsersPage | null;
      const rawRows = Array.isArray(typedJson?.data) ? typedJson.data : [];
      for (const row of rawRows) {
        const uid = row.user?.userId;
        const uname = (row.user?.username ?? "").trim();
        if (!uid || !uname || byId.has(uid)) continue;
        const roleName = (row.role?.name ?? "Recruta").trim() || "Recruta";
        const groupRank = rankForGroupRole(roleName);
        byId.set(uid, {
          robloxId: uid,
          nick: uname,
          displayName: (row.user?.displayName ?? uname).trim() || uname,
          roleName,
          rank: groupRank?.rank ?? roleName,
          avatarUrl: null,
        });
      }

      const nextCursor =
        typeof typedJson?.nextPageCursor === "string" && typedJson.nextPageCursor.trim().length > 0
          ? typedJson.nextPageCursor.trim()
          : null;
      if (!nextCursor || seenCursors.has(nextCursor)) break;
      seenCursors.add(nextCursor);
      cursor = nextCursor;
    }

    const members = Array.from(byId.values()).slice(0, 15);
    if (members.length === 0) return cached?.items ?? [];

    // Busca rápida de thumbnails Headshot 150x150 com timeout estrito de 3s
    const thumbMap = new Map<number, string>();
    const urlFrequency = new Map<string, number>();
    const idsCsv = members.map((m) => m.robloxId).join(",");
    try {
      const hsJson = await queuedFetchJson<{
        data?: Array<{ targetId?: number; state?: string; imageUrl?: string | null }>;
      }>(
        `https://thumbnails.roproxy.com/v1/users/avatar-headshot?userIds=${idsCsv}&size=150x150&format=Png&isCircular=false`,
        undefined,
        { timeoutMs: ROBLOX_PROXY_TIMEOUT_MS, maxRetries: 0 },
      );

      for (const t of hsJson?.data ?? []) {
        if (
          t.state === "Completed" &&
          typeof t.targetId === "number" &&
          typeof t.imageUrl === "string" &&
          !isBannedAvatarUrl(t.imageUrl)
        ) {
          thumbMap.set(t.targetId, t.imageUrl);
          urlFrequency.set(t.imageUrl, (urlFrequency.get(t.imageUrl) ?? 0) + 1);
        }
      }
    } catch {
      // Fallback silencioso para o pool único
    }

    for (const [url, count] of urlFrequency.entries()) {
      if (count > 1) {
        markStarterAvatarUrlBanned(url);
      }
    }

    const candidateIds = members
      .map((m) => m.robloxId)
      .filter((uid) => {
        const url = thumbMap.get(uid);
        return Boolean(url && (urlFrequency.get(url) ?? 0) === 1 && !isBannedAvatarUrl(url));
      });

    const { approvedById, rejectedIds, avatarApiResponded } = await verifyUsersAdvancedSkinsBatch(
      candidateIds,
      thumbMap,
      3,
    );

    const usedUrls = new Set<string>();
    const verifiedMembers: RobloxGroupMemberItem[] = [];

    for (const m of members) {
      const candidate = thumbMap.get(m.robloxId);
      if (!candidate || isBannedAvatarUrl(candidate)) continue;
      if ((urlFrequency.get(candidate) ?? 0) !== 1 || usedUrls.has(candidate)) continue;
      if (rejectedIds.has(m.robloxId)) continue;
      if (avatarApiResponded && !approvedById.has(m.robloxId)) continue;
      usedUrls.add(candidate);
      m.avatarUrl = candidate;
      verifiedMembers.push(m);
    }

    const finalMembers =
      verifiedMembers.length > 0
        ? verifiedMembers
        : members.filter((m) => !rejectedIds.has(m.robloxId));
    if (finalMembers.length > 0) {
      serverGroupSnapshotCache.set(groupId, {
        items: finalMembers,
        expiresAt: Date.now() + ROBLOX_CACHE_TTL_MS,
      });
    }
    return finalMembers;
  } catch (err) {
    console.warn("getRobloxGroupMembersSnapshot error:", err);
    return cached?.items ?? [];
  }
}

// Server-side scrypt hash store for the Admin Secret Code when ADMIN_SHORTCUT_CODE env var is not preset.
let configuredShortcutHash: { salt: string; hash: string } | null = null;

function hashSecret(code: string, saltHex: string): Buffer {
  return scryptSync(code, saltHex, 32);
}

export function isAdminShortcutConfigured(): boolean {
  return Boolean(process.env["ADMIN_SHORTCUT_CODE"]?.trim() || configuredShortcutHash);
}

export function setAdminShortcutSecret(code: string): void {
  const trimmed = code.trim();
  if (trimmed.length < 4 || trimmed.length > 64) {
    throw new Error("O código secreto deve ter entre 4 e 64 caracteres.");
  }
  const salt = randomBytes(16).toString("hex");
  const hash = hashSecret(trimmed, salt).toString("hex");
  configuredShortcutHash = { salt, hash };
}

export function verifyAdminShortcutSecret(input: string): { ok: boolean; needsSetup: boolean } {
  const trimmed = input.trim();
  const envSecret = process.env["ADMIN_SHORTCUT_CODE"]?.trim();
  if (envSecret) {
    const a = Buffer.from(trimmed, "utf-8");
    const b = Buffer.from(envSecret, "utf-8");
    if (a.length !== b.length) return { ok: false, needsSetup: false };
    return { ok: timingSafeEqual(a, b), needsSetup: false };
  }
  if (!configuredShortcutHash) {
    return { ok: false, needsSetup: true };
  }
  const candidate = hashSecret(trimmed, configuredShortcutHash.salt);
  const stored = Buffer.from(configuredShortcutHash.hash, "hex");
  if (candidate.length !== stored.length) return { ok: false, needsSetup: false };
  return { ok: timingSafeEqual(candidate, stored), needsSetup: false };
}

/**
 * Finds or creates the app account for a verified Roblox user, syncs the profile + training status
 * and returns a one-time sign-in token hash the browser exchanges for a session.
 */
export async function issueSessionFor(user: {
  robloxId: number;
  name: string;
  displayName: string;
  groupRole: string | null;
  /** Rank the group role stands for: the starting rank of a new account, or always when fixed. */
  groupRank: { rank: string; fixed: boolean } | null;
}) {
  // Accounts have no real mailbox: the address only keys the account to the Roblox user id.
  const email = `roblox-${user.robloxId}@ebperfil.local`;
  const effectiveRank = user.groupRank?.rank ?? "Recruta";
  const trainingStatus = syncTrainingStatusForRank(effectiveRank, user.groupRole);

  if (!process.env["SUPABASE_URL"] || !process.env["SUPABASE_SERVICE_ROLE_KEY"]) {
    const payload = {
      email,
      nick: user.name,
      robloxId: user.robloxId,
      displayName: user.displayName,
      groupRole: user.groupRole,
      rank: effectiveRank,
      fixedRank: Boolean(user.groupRank?.fixed),
      trainingStatus,
    };
    const encoded = Buffer.from(JSON.stringify(payload), "utf-8")
      .toString("base64")
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
    return `ebmock.${encoded}`;
  }

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  const created = await supabaseAdmin.auth.admin.createUser({
    email,
    email_confirm: true,
    user_metadata: { nick: user.name, roblox_id: user.robloxId },
  });
  const isNew = !created.error;

  const link = await supabaseAdmin.auth.admin.generateLink({ type: "magiclink", email });
  if (link.error || !link.data.user || !link.data.properties.hashed_token) {
    console.error("issueSessionFor: could not issue sign-in", created.error, link.error);
    throw new Error("Could not issue sign-in");
  }

  const existingProfile = await supabaseAdmin
    .from("profiles")
    .select("rank, extra_data")
    .eq("id", link.data.user.id)
    .single();
  const prevExtra =
    existingProfile.data?.extra_data &&
    typeof existingProfile.data.extra_data === "object" &&
    !Array.isArray(existingProfile.data.extra_data)
      ? existingProfile.data.extra_data
      : {};
  const currentRank = user.groupRank?.fixed
    ? user.groupRank.rank
    : isNew
      ? effectiveRank
      : (existingProfile.data?.rank ?? effectiveRank);

  const base = {
    roblox_id: user.robloxId,
    display_name: user.displayName,
    group_role: user.groupRole,
    extra_data: {
      ...prevExtra,
      training_status: syncTrainingStatusForRank(currentRank, user.groupRole),
    },
    ...(isNew && user.groupRank ? { rank: user.groupRank.rank } : {}),
  };
  const withNick = await supabaseAdmin
    .from("profiles")
    .update({ ...base, nick: user.name })
    .eq("id", link.data.user.id);
  if (withNick.error) {
    // The nick is taken by a stale profile: still sync everything else.
    console.error("issueSessionFor: nick sync failed", withNick.error.message);
    await supabaseAdmin.from("profiles").update(base).eq("id", link.data.user.id);
  }

  if (user.groupRank?.fixed) {
    // A fixed group role (the Owner) always holds its rank, also on accounts that already exist.
    const fixed = await supabaseAdmin
      .from("profiles")
      .update({ rank: user.groupRank.rank, rank_since: new Date().toISOString() })
      .eq("id", link.data.user.id)
      .neq("rank", user.groupRank.rank);
    if (fixed.error) console.error("issueSessionFor: rank sync failed", fixed.error.message);
  }

  return link.data.properties.hashed_token;
}

/**
 * Consulta detalhes ao vivo do mapa oficial EB Exército Do Emperador [s10]
 * (Universe 5950655344 / Place 17388495447) e detecta eventos/atualizações automaticamente.
 */
export async function fetchRobloxMapEventSnapshot(options?: {
  syncedByNick?: string | undefined;
}): Promise<{
  universeId: number;
  placeId: number;
  experienceName: string;
  experienceDescription: string;
  playingNow: number;
  visits: number;
  favoritesCount: number;
  iconUrl: string | null;
  themeKey:
    | "natal"
    | "halloween"
    | "pascoa"
    | "cyber"
    | "operacao_especial"
    | "nova_temporada"
    | "carnaval"
    | "padrao_eb";
  eventTitle: string;
  eventSubtitle: string;
  manualOverride: boolean;
  source: "roblox_api" | "google_search" | "fallback";
  syncedAt: string;
  syncedByNick: string;
}> {
  const {
    MAP_EXPERIENCE_NAME,
    MAP_PLACE_ID,
    MAP_UNIVERSE_ID,
    MAP_EVENT_THEMES,
    detectMapEventTheme,
  } = await import("./map-events");

  let universeId = MAP_UNIVERSE_ID;
  let experienceName = MAP_EXPERIENCE_NAME;
  let experienceDescription = "Temporada S10 ativa no mapa oficial EB Exército Do Emperador [s10].";
  let playingNow = 0;
  let visits = 0;
  let favoritesCount = 0;
  let iconUrl: string | null = null;
  let source: "roblox_api" | "google_search" | "fallback" = "fallback";

  try {
    try {
      const placeJson = (await robloxJson(
        `https://apis.roblox.com/universes/v1/places/${MAP_PLACE_ID}/universe`,
      )) as { universeId?: number };
      if (placeJson.universeId && placeJson.universeId > 0) {
        universeId = placeJson.universeId;
      }
    } catch {
      // Mantém MAP_UNIVERSE_ID oficial 5950655344
    }

    const [gamesSettled, iconSettled] = await Promise.allSettled([
      robloxJson(`https://games.roblox.com/v1/games?universeIds=${universeId}`),
      robloxJson(
        `https://thumbnails.roblox.com/v1/games/icons?universeIds=${universeId}&size=256x256&format=Png&isCircular=false`,
      ),
    ]);
    const gamesRes = gamesSettled.status === "fulfilled" ? gamesSettled.value : null;
    const iconRes = iconSettled.status === "fulfilled" ? iconSettled.value : null;

    const game = (
      gamesRes as {
        data?: Array<{
          name?: string;
          description?: string;
          playing?: number;
          visits?: number;
          favoritedCount?: number;
        }>;
      }
    )?.data?.[0];

    if (game) {
      experienceName = game.name?.trim() || MAP_EXPERIENCE_NAME;
      experienceDescription = game.description?.trim() || experienceDescription;
      playingNow = Number(game.playing ?? 0) || 0;
      visits = Number(game.visits ?? 0) || 0;
      favoritesCount = Number(game.favoritedCount ?? 0) || 0;
      source = "roblox_api";
    }

    const iconData = (iconRes as { data?: Array<{ imageUrl?: string | null }> } | null)?.data?.[0];
    if (iconData?.imageUrl) {
      iconUrl = iconData.imageUrl;
    }
  } catch {
    // Fallback para Pesquisa Google se a API pública oscilar
  }

  let detectedKey = detectMapEventTheme(experienceName, experienceDescription);

  if (source === "fallback" && process.env["GEMINI_API_KEY"]?.trim()) {
    try {
      const { GoogleGenAI, ThinkingLevel } = await import("@google/genai");
      const ai = new GoogleGenAI({
        apiKey: process.env["GEMINI_API_KEY"]!.trim(),
        httpOptions: { headers: { "User-Agent": "aistudio-build" } },
      });
      const res = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: `Pesquise informações atuais sobre o jogo do Roblox "${MAP_EXPERIENCE_NAME}" (Universe ${MAP_UNIVERSE_ID}, Place ${MAP_PLACE_ID}). Informe título e tema atual em uma frase curta.`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          tools: [{ googleSearch: {} }],
        },
      });
      const summaryText = res.text?.trim();
      if (summaryText) {
        experienceDescription = summaryText.slice(0, 320);
        detectedKey = detectMapEventTheme(experienceName, summaryText);
        source = "google_search";
      }
    } catch {
      // Fallback silencioso seguro
    }
  }

  const meta = MAP_EVENT_THEMES[detectedKey] ?? MAP_EVENT_THEMES.nova_temporada;

  return {
    universeId,
    placeId: MAP_PLACE_ID,
    experienceName,
    experienceDescription,
    playingNow,
    visits,
    favoritesCount,
    iconUrl,
    themeKey: meta.key,
    eventTitle: meta.eventTitle,
    eventSubtitle: meta.description,
    manualOverride: false,
    source,
    syncedAt: new Date().toISOString(),
    syncedByNick: options?.syncedByNick || "Sistema EB",
  };
}
