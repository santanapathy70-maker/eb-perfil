import { REAL_ROBLOX_AVATAR_SEED } from "./roblox-avatars-seed";

const PRIMARY_EB_GROUP_ID = 739314350;

const PUBLIC_MILITARY_AND_POPULAR_GROUPS = [
  PRIMARY_EB_GROUP_ID, // Grupo Oficial EB Emperor
  1200769,
  2868472,
  4245324,
  3255059,
  2648601,
  7,
  1027592,
];

const EXCLUDED_USER_IDS = new Set<number>([
  5858801016, // rip_zio850 (Creator)
]);

const CACHE_TTL_MS = 30 * 60_000;

export type RoProxyGroupMemberAvatar = {
  userId: number;
  username: string;
  displayName: string;
  roleName: string;
  avatarUrl: string;
};

let cachedPool: {
  urls: string[];
  groupMembers: RoProxyGroupMemberAvatar[];
  source: string;
  updatedAt: string;
  expiresAt: number;
} | null = null;

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

async function fetchJsonWithTimeout<T>(
  url: string,
  init?: RequestInit,
  timeoutMs = 4000,
): Promise<T | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const res = await fetch(url, {
      ...init,
      headers: {
        accept: "application/json",
        "user-agent": "Mozilla/5.0 (compatible; EBPerfil/1.0)",
        ...init?.headers,
      },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

async function fetchExcludedCreatorAndProtectedUrls(): Promise<Set<string>> {
  const excluded = new Set<string>();
  const ids = new Set<number>([5858801016]);

  try {
    const userJson =
      (await fetchJsonWithTimeout<{ data?: Array<{ id?: number }> }>(
        "https://users.roproxy.com/v1/usernames/users",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            usernames: ["rip_zio850", "allyfgamers67"],
            excludeBannedUsers: false,
          }),
        },
      )) ??
      (await fetchJsonWithTimeout<{ data?: Array<{ id?: number }> }>(
        "https://users.roblox.com/v1/usernames/users",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            usernames: ["rip_zio850", "allyfgamers67"],
            excludeBannedUsers: false,
          }),
        },
      ));

    for (const item of userJson?.data ?? []) {
      if (typeof item.id === "number" && item.id > 0) ids.add(item.id);
    }

    const idsCsv = Array.from(ids).join(",");
    const thumbJson =
      (await fetchJsonWithTimeout<{ data?: Array<{ imageUrl?: string | null }> }>(
        `https://thumbnails.roproxy.com/v1/users/avatar-headshot?userIds=${idsCsv}&size=150x150&format=Png&isCircular=false`,
      )) ??
      (await fetchJsonWithTimeout<{ data?: Array<{ imageUrl?: string | null }> }>(
        `https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=${idsCsv}&size=150x150&format=Png&isCircular=false`,
      ));

    for (const t of thumbJson?.data ?? []) {
      if (t.imageUrl) excluded.add(t.imageUrl);
    }
  } catch {
    // Ignore transient lookup errors
  }
  return excluded;
}

type RawGroupUserRow = {
  user?: {
    userId?: number;
    username?: string;
    displayName?: string;
  };
  role?: {
    name?: string;
  };
};

async function fetchRoProxyGroupUsers(
  groupId: number,
  limit: number,
): Promise<Array<{ userId: number; username: string; displayName: string; roleName: string }>> {
  const roproxyUrl = `https://groups.roproxy.com/v1/groups/${groupId}/users?limit=${limit}&sortOrder=Desc`;
  const directUrl = `https://groups.roblox.com/v1/groups/${groupId}/users?limit=${limit}&sortOrder=Desc`;

  const json =
    (await fetchJsonWithTimeout<{ data?: RawGroupUserRow[] }>(roproxyUrl)) ??
    (await fetchJsonWithTimeout<{ data?: RawGroupUserRow[] }>(directUrl));

  const out: Array<{ userId: number; username: string; displayName: string; roleName: string }> =
    [];
  for (const row of json?.data ?? []) {
    const uid = row.user?.userId;
    if (typeof uid !== "number" || uid <= 0 || EXCLUDED_USER_IDS.has(uid)) continue;
    const uname = (row.user?.username ?? "").trim();
    if (uname.toLowerCase() === "rip_zio850" || uname.toLowerCase() === "allyfgamers67") continue;
    out.push({
      userId: uid,
      username: uname || `Militar_${uid}`,
      displayName: (row.user?.displayName ?? uname).trim() || `Militar ${uid}`,
      roleName: (row.role?.name ?? "Recruta").trim() || "Recruta",
    });
  }
  return out;
}

async function fetchRoProxyThumbnailsMap(
  userIds: number[],
  mode: "headshot" | "fullbody" = "headshot",
): Promise<Map<number, string>> {
  const result = new Map<number, string>();
  const uniqueIds = Array.from(new Set(userIds.filter((id) => id > 0)));

  for (let i = 0; i < uniqueIds.length; i += 50) {
    const chunk = uniqueIds.slice(i, i + 50);
    if (chunk.length === 0) continue;
    const idsCsv = chunk.join(",");
    const endpoint =
      mode === "fullbody"
        ? `https://thumbnails.roproxy.com/v1/users/avatar?userIds=${idsCsv}&size=352x352&format=Png&isCircular=false`
        : `https://thumbnails.roproxy.com/v1/users/avatar-headshot?userIds=${idsCsv}&size=150x150&format=Png&isCircular=false`;
    const backupEndpoint =
      mode === "fullbody"
        ? `https://thumbnails.roblox.com/v1/users/avatar?userIds=${idsCsv}&size=352x352&format=Png&isCircular=false`
        : `https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=${idsCsv}&size=150x150&format=Png&isCircular=false`;

    const json =
      (await fetchJsonWithTimeout<{
        data?: Array<{ targetId?: number; state?: string; imageUrl?: string | null }>;
      }>(endpoint, undefined, 4500)) ??
      (await fetchJsonWithTimeout<{
        data?: Array<{ targetId?: number; state?: string; imageUrl?: string | null }>;
      }>(backupEndpoint, undefined, 4500));

    for (const item of json?.data ?? []) {
      if (
        item.state === "Completed" &&
        typeof item.targetId === "number" &&
        typeof item.imageUrl === "string" &&
        (item.imageUrl.startsWith("https://tr.rbxcdn.com/") ||
          item.imageUrl.startsWith("https://thumbnails.roproxy.com/"))
      ) {
        result.set(item.targetId, item.imageUrl);
      }
    }
  }
  return result;
}

export async function getLiveRobloxAvatarsPool(): Promise<{
  urls: string[];
  groupMembers: RoProxyGroupMemberAvatar[];
  source: string;
  updatedAt: string;
}> {
  if (cachedPool && Date.now() < cachedPool.expiresAt) {
    return {
      urls: cachedPool.urls,
      groupMembers: cachedPool.groupMembers,
      source: cachedPool.source,
      updatedAt: cachedPool.updatedAt,
    };
  }

  const excludedUrls = await fetchExcludedCreatorAndProtectedUrls();

  // 1. Busca os 50 membros mais recentes do Grupo Oficial EB Emperor (739314350) via RoProxy
  const primaryGroupUsers = await fetchRoProxyGroupUsers(PRIMARY_EB_GROUP_ID, 50);

  // 2. Complementa com outros grupos ativos via RoProxy para alimentar o pool único das 200+ contas
  const collectedIds = new Set<number>(primaryGroupUsers.map((u) => u.userId));
  for (const groupId of PUBLIC_MILITARY_AND_POPULAR_GROUPS.slice(1)) {
    if (collectedIds.size >= 340) break;
    const rows = await fetchRoProxyGroupUsers(groupId, 100);
    for (const row of rows) {
      collectedIds.add(row.userId);
    }
  }

  const idList = Array.from(collectedIds).slice(0, 320);

  // 3. Busca fotos 3D Headshot via thumbnails.roproxy.com
  const headshotMap = await fetchRoProxyThumbnailsMap(idList, "headshot");

  // 4. Se algum usuário do grupo principal não retornou headshot, tenta corpo inteiro 352x352 via RoProxy
  const missingPrimaryIds = primaryGroupUsers
    .map((u) => u.userId)
    .filter((uid) => !headshotMap.has(uid));
  if (missingPrimaryIds.length > 0) {
    const bodyMap = await fetchRoProxyThumbnailsMap(missingPrimaryIds, "fullbody");
    for (const [uid, url] of bodyMap.entries()) {
      if (!headshotMap.has(uid)) headshotMap.set(uid, url);
    }
  }

  // 5. Conta ocorrências de URL para eliminar 100% de avatares padrão clonados (ex: touca vermelha / bacon hair)
  const urlCounts = new Map<string, number>();
  for (const u of headshotMap.values()) {
    urlCounts.set(u, (urlCounts.get(u) ?? 0) + 1);
  }

  const uniqueSet = new Set<string>();
  const uniquePrimaryMembers: RoProxyGroupMemberAvatar[] = [];
  const usedPrimaryUrls = new Set<string>();

  for (const member of primaryGroupUsers) {
    const img = headshotMap.get(member.userId);
    if (!img) continue;
    const isDuplicateDefault = (urlCounts.get(img) ?? 0) > 1;
    if (excludedUrls.has(img) || isDuplicateDefault || usedPrimaryUrls.has(img)) continue;
    usedPrimaryUrls.add(img);
    uniqueSet.add(img);
    uniquePrimaryMembers.push({
      userId: member.userId,
      username: member.username,
      displayName: member.displayName,
      roleName: member.roleName,
      avatarUrl: img,
    });
  }

  for (const url of headshotMap.values()) {
    if (urlCounts.get(url) === 1 && !excludedUrls.has(url)) {
      uniqueSet.add(url);
    }
  }

  const source = uniqueSet.size > 0 ? "roproxy_live" : "seed_fallback";

  // Garante 220 URLs reais únicas complementando com o seed pré-verificado do tr.rbxcdn.com
  for (const seedUrl of REAL_ROBLOX_AVATAR_SEED) {
    if (uniqueSet.size >= 220) break;
    if (!excludedUrls.has(seedUrl)) uniqueSet.add(seedUrl);
  }

  const finalUrls = Array.from(uniqueSet).slice(0, 220);
  const updatedAt = new Date().toISOString();

  cachedPool = {
    urls: finalUrls,
    groupMembers: uniquePrimaryMembers.slice(0, 50),
    source,
    updatedAt,
    expiresAt: Date.now() + CACHE_TTL_MS,
  };

  return {
    urls: cachedPool.urls,
    groupMembers: cachedPool.groupMembers,
    source: cachedPool.source,
    updatedAt: cachedPool.updatedAt,
  };
}

export async function handleRobloxAvatarsApi(): Promise<Response> {
  try {
    const data = await getLiveRobloxAvatarsPool();
    return new Response(
      JSON.stringify({
        urls: data.urls,
        groupMembers: data.groupMembers,
        count: data.urls.length,
        source: data.source,
        updatedAt: data.updatedAt,
      }),
      {
        status: 200,
        headers: {
          "content-type": "application/json; charset=utf-8",
          "cache-control": "public, max-age=1800",
        },
      },
    );
  } catch {
    return new Response(
      JSON.stringify({
        urls: REAL_ROBLOX_AVATAR_SEED,
        groupMembers: [],
        count: REAL_ROBLOX_AVATAR_SEED.length,
        source: "seed_fallback",
        updatedAt: new Date().toISOString(),
      }),
      {
        status: 200,
        headers: { "content-type": "application/json; charset=utf-8" },
      },
    );
  }
}

function isAllowedRobloxImageHost(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return null;
    const host = parsed.hostname.toLowerCase();
    if (
      host === "tr.rbxcdn.com" ||
      host.endsWith(".rbxcdn.com") ||
      host === "thumbnails.roproxy.com" ||
      host === "thumbnails.roblox.com" ||
      host === "www.roblox.com"
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export async function handleImgProxyApi(request: Request): Promise<Response> {
  const reqUrl = new URL(request.url);
  const targetParam = reqUrl.searchParams.get("url") ?? "";
  const idxParam = Number(reqUrl.searchParams.get("idx"));
  const baseIdx =
    Number.isFinite(idxParam) && idxParam >= 0
      ? Math.floor(idxParam)
      : hashString(targetParam || reqUrl.search);

  const safeTarget = isAllowedRobloxImageHost(targetParam);
  // Nunca devolve o mesmo índice 0 para todas as contas em falha: usa salto determinístico único
  const fallbackA = REAL_ROBLOX_AVATAR_SEED[baseIdx % REAL_ROBLOX_AVATAR_SEED.length]!;
  const fallbackB = REAL_ROBLOX_AVATAR_SEED[(baseIdx + 29) % REAL_ROBLOX_AVATAR_SEED.length]!;
  const fallbackC = REAL_ROBLOX_AVATAR_SEED[(baseIdx + 73) % REAL_ROBLOX_AVATAR_SEED.length]!;

  const urlsToTry = safeTarget
    ? [safeTarget.toString(), fallbackA, fallbackB, fallbackC]
    : [fallbackA, fallbackB, fallbackC];

  for (const candidate of urlsToTry) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6000);
      const upstream = await fetch(candidate, {
        headers: {
          "user-agent": "Mozilla/5.0 (compatible; EBPerfil/1.0)",
          accept: "image/png,image/webp,image/*,*/*",
        },
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (upstream.ok && upstream.body) {
        const bytes = await upstream.arrayBuffer();
        if (bytes.byteLength > 200) {
          const contentType = upstream.headers.get("content-type") || "image/png";
          return new Response(bytes, {
            status: 200,
            headers: {
              "content-type": contentType.startsWith("image/") ? contentType : "image/png",
              "cache-control": "public, max-age=86400",
              "access-control-allow-origin": "*",
            },
          });
        }
      }
    } catch {
      // Try next fallback URL
    }
  }

  return new Response("Image unavailable", { status: 404 });
}
