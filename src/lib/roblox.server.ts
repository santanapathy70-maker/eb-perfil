// Server-only: talks to Roblox's public API and signs the bio-verification challenge.
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { syncTrainingStatusForRank } from "./ranks";

export const ROBLOX_GROUP_ID = 739314350;
const CHALLENGE_TTL_MS = 15 * 60_000;
// Consonants only: Roblox's text filter hides digits and can censor random words in a bio.
const CODE_LETTERS = "BCDFGHJKLMNPQRSTVWXZ";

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
  const response = await fetch(url, {
    ...init,
    headers: { accept: "application/json", ...init?.headers },
  });
  if (!response.ok) throw new Error(`Roblox API ${response.status} for ${url}`);
  return response.json();
}

type RobloxUser = { id: number; name: string; displayName: string };

/** Aceita tanto Nick quanto UserId numérico do Roblox. */
export async function findRobloxUser(nickOrId: string): Promise<RobloxUser | null> {
  const clean = nickOrId.trim();
  if (/^\d{1,15}$/.test(clean)) {
    const id = Number(clean);
    if (!Number.isSafeInteger(id) || id <= 0) return null;
    try {
      const json = (await robloxJson(`https://users.roblox.com/v1/users/${id}`)) as {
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
      return null;
    }
  }

  const json = (await robloxJson("https://users.roblox.com/v1/usernames/users", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ usernames: [clean], excludeBannedUsers: true }),
  })) as { data?: RobloxUser[] };
  const user = json.data?.[0];
  return user ? { id: user.id, name: user.name, displayName: user.displayName } : null;
}

export async function getRobloxProfile(robloxId: number) {
  const json = (await robloxJson(`https://users.roblox.com/v1/users/${robloxId}`)) as {
    description?: string;
    name: string;
    displayName: string;
  };
  return { bio: json.description ?? "", name: json.name, displayName: json.displayName };
}

export async function getRobloxAvatar(robloxId: number): Promise<string | null> {
  try {
    const json = (await robloxJson(
      `https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=${robloxId}&size=150x150&format=Png&isCircular=false`,
    )) as { data?: { imageUrl?: string | null }[] };
    return json.data?.[0]?.imageUrl ?? null;
  } catch {
    return null;
  }
}

/** The member's role name in the EB Emperor group (739314350), or null when not a member. */
export async function getGroupRole(robloxId: number): Promise<string | null> {
  const json = (await robloxJson(
    `https://groups.roblox.com/v2/users/${robloxId}/groups/roles`,
  )) as { data?: { group: { id: number }; role: { name: string } }[] };
  return json.data?.find((entry) => entry.group.id === ROBLOX_GROUP_ID)?.role.name ?? null;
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
