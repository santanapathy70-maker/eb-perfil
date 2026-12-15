import { REAL_ROBLOX_AVATAR_SEED, VERIFIED_STYLISH_ROBLOX_IDS } from "./roblox-avatars-seed";
import {
  evaluateRobloxAvatarQuality,
  isAccountOlderThanMinDays,
  isBannedAvatarUrl,
  markStarterAvatarUrlBanned,
  type RobloxAvatarDetailsInput,
} from "./roblox-avatar-filter";
import { queuedFetchJson, runBatchedSettled } from "./roblox-rate-queue";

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

const CACHE_TTL_MS = 5 * 60_000;

export type RoProxyGroupMemberAvatar = {
  userId: number;
  username: string;
  displayName: string;
  roleName: string;
  avatarUrl: string;
  itemCount?: number;
  styleTag?: "military" | "anime" | "advanced";
};

export type ApprovedRobloxAvatarAccount = {
  userId: number;
  username: string;
  displayName: string;
  avatarUrl: string;
  itemCount: number;
  styleTag: "military" | "anime" | "advanced";
};

let cachedPool: {
  urls: string[];
  groupMembers: RoProxyGroupMemberAvatar[];
  approvedAccounts: ApprovedRobloxAvatarAccount[];
  source: string;
  updatedAt: string;
  expiresAt: number;
} | null = null;

export function clearLiveRobloxAvatarsCacheForTest(): void {
  cachedPool = null;
}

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
  timeoutMs = 3_000,
): Promise<T | null> {
  return queuedFetchJson<T>(url, init, { timeoutMs: Math.min(3_000, timeoutMs), maxRetries: 0 });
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

type RawGroupMemberCandidate = {
  userId: number;
  username: string;
  displayName: string;
  roleName: string;
};

async function fetchRoProxyGroupUsersPage(
  groupId: number,
  limit: number,
  cursor?: string | null,
): Promise<{ rows: RawGroupMemberCandidate[]; nextPageCursor: string | null }> {
  const qs = `limit=${limit}&sortOrder=Desc${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`;
  const roproxyUrl = `https://groups.roproxy.com/v1/groups/${groupId}/users?${qs}`;
  const directUrl = `https://groups.roblox.com/v1/groups/${groupId}/users?${qs}`;

  const json =
    (await fetchJsonWithTimeout<{ data?: RawGroupUserRow[]; nextPageCursor?: string | null }>(
      roproxyUrl,
      undefined,
      3_000,
    )) ??
    (await fetchJsonWithTimeout<{ data?: RawGroupUserRow[]; nextPageCursor?: string | null }>(
      directUrl,
      undefined,
      3_000,
    ));

  const rows: RawGroupMemberCandidate[] = [];
  for (const row of json?.data ?? []) {
    const uid = row.user?.userId;
    if (typeof uid !== "number" || uid <= 0 || EXCLUDED_USER_IDS.has(uid)) continue;
    const uname = (row.user?.username ?? "").trim();
    if (uname.toLowerCase() === "rip_zio850" || uname.toLowerCase() === "allyfgamers67") continue;
    rows.push({
      userId: uid,
      username: uname || `Militar_${uid}`,
      displayName: (row.user?.displayName ?? uname).trim() || `Militar ${uid}`,
      roleName: (row.role?.name ?? "Recruta").trim() || "Recruta",
    });
  }
  const nextPageCursor =
    typeof json?.nextPageCursor === "string" && json.nextPageCursor.trim().length > 0
      ? json.nextPageCursor.trim()
      : null;
  return { rows, nextPageCursor };
}

export async function fetchRoProxyGroupUsersPaginated(
  groupId: number,
  maxPages = 15,
): Promise<RawGroupMemberCandidate[]> {
  const byId = new Map<number, RawGroupMemberCandidate>();
  const seenCursors = new Set<string>();
  let cursor: string | null = null;

  for (let page = 0; page < maxPages; page++) {
    const { rows, nextPageCursor } = await fetchRoProxyGroupUsersPage(groupId, 100, cursor);
    for (const r of rows) {
      if (!byId.has(r.userId)) {
        byId.set(r.userId, r);
      }
    }
    if (!nextPageCursor || seenCursors.has(nextPageCursor)) break;
    seenCursors.add(nextPageCursor);
    cursor = nextPageCursor;
  }
  return Array.from(byId.values());
}

async function fetchRoProxyThumbnailsMap(
  userIds: number[],
  mode: "headshot" | "bust" | "fullbody" = "headshot",
): Promise<Map<number, string>> {
  const result = new Map<number, string>();
  const uniqueIds = Array.from(
    new Set(userIds.filter((id) => id > 0 && !EXCLUDED_USER_IDS.has(id))),
  );
  const chunks: number[][] = [];
  for (let i = 0; i < uniqueIds.length; i += 50) {
    const chunk = uniqueIds.slice(i, i + 50);
    if (chunk.length > 0) chunks.push(chunk);
  }

  await runBatchedSettled(
    chunks,
    async (chunk) => {
      const idsCsv = chunk.join(",");
      const endpoint =
        mode === "headshot"
          ? `https://thumbnails.roproxy.com/v1/users/avatar-headshot?userIds=${idsCsv}&size=150x150&format=Png&isCircular=false`
          : mode === "bust"
            ? `https://thumbnails.roproxy.com/v1/users/avatar-bust?userIds=${idsCsv}&size=420x420&format=Png&isCircular=false`
            : `https://thumbnails.roproxy.com/v1/users/avatar?userIds=${idsCsv}&size=352x352&format=Png&isCircular=false`;
      const backupEndpoint =
        mode === "headshot"
          ? `https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=${idsCsv}&size=150x150&format=Png&isCircular=false`
          : mode === "bust"
            ? `https://thumbnails.roblox.com/v1/users/avatar-bust?userIds=${idsCsv}&size=420x420&format=Png&isCircular=false`
            : `https://thumbnails.roblox.com/v1/users/avatar?userIds=${idsCsv}&size=352x352&format=Png&isCircular=false`;

      const json =
        (await fetchJsonWithTimeout<{
          data?: Array<{ targetId?: number; state?: string; imageUrl?: string | null }>;
        }>(endpoint, undefined, 3_000)) ??
        (await fetchJsonWithTimeout<{
          data?: Array<{ targetId?: number; state?: string; imageUrl?: string | null }>;
        }>(backupEndpoint, undefined, 3_000));

      for (const item of json?.data ?? []) {
        if (
          item.state === "Completed" &&
          typeof item.targetId === "number" &&
          !EXCLUDED_USER_IDS.has(item.targetId) &&
          typeof item.imageUrl === "string" &&
          (item.imageUrl.startsWith("https://tr.rbxcdn.com/") ||
            item.imageUrl.startsWith("https://thumbnails.roproxy.com/")) &&
          !isBannedAvatarUrl(item.imageUrl)
        ) {
          result.set(item.targetId, item.imageUrl);
        }
      }
    },
    3,
  );
  return result;
}

/**
 * Consulta a Avatar API (`avatar.roproxy.com/v1/users/${userId}/avatar`) para validar itens reais equipados.
 */
export async function fetchRobloxAvatarDetails(
  userId: number,
): Promise<RobloxAvatarDetailsInput | null> {
  if (!Number.isFinite(userId) || userId <= 0) return null;
  const roproxyUrl = `https://avatar.roproxy.com/v1/users/${userId}/avatar`;
  const directUrl = `https://avatar.roblox.com/v1/users/${userId}/avatar`;
  return (
    (await fetchJsonWithTimeout<RobloxAvatarDetailsInput>(roproxyUrl, undefined, 2600)) ??
    (await fetchJsonWithTimeout<RobloxAvatarDetailsInput>(directUrl, undefined, 2600))
  );
}

export async function verifyUsersAdvancedSkinsBatch(
  userIds: number[],
  thumbMap: Map<number, string>,
  concurrency = 3,
): Promise<{
  approvedById: Map<number, { itemCount: number; styleTag: "military" | "anime" | "advanced" }>;
  rejectedIds: Set<number>;
  avatarApiResponded: boolean;
}> {
  const approvedById = new Map<
    number,
    { itemCount: number; styleTag: "military" | "anime" | "advanced" }
  >();
  const rejectedIds = new Set<number>();
  let avatarApiResponded = false;

  const queue = Array.from(new Set(userIds.filter((uid) => thumbMap.has(uid))));
  const maxBatch = Math.max(1, Math.min(10, concurrency > 3 ? 10 : concurrency));

  for (let i = 0; i < queue.length; i += maxBatch) {
    const slice = queue.slice(i, i + maxBatch);
    await Promise.allSettled(
      slice.map(async (uid) => {
        const thumb = thumbMap.get(uid);
        const [detailsRes, userInfoRes] = await Promise.allSettled([
          fetchRobloxAvatarDetails(uid),
          fetchJsonWithTimeout<{ created?: string | null }>(
            `https://users.roproxy.com/v1/users/${uid}`,
            undefined,
            3_000,
          ),
        ]);
        const details = detailsRes.status === "fulfilled" ? detailsRes.value : null;
        const userInfo = userInfoRes.status === "fulfilled" ? userInfoRes.value : null;
        if (userInfo?.created && !isAccountOlderThanMinDays(userInfo.created, 90)) {
          rejectedIds.add(uid);
          if (thumb) markStarterAvatarUrlBanned(thumb);
          return;
        }
        if (details && Array.isArray(details.assets)) {
          avatarApiResponded = true;
          const quality = evaluateRobloxAvatarQuality(details);
          if (quality.approved) {
            approvedById.set(uid, {
              itemCount: quality.itemCount,
              styleTag: quality.styleTag,
            });
          } else {
            rejectedIds.add(uid);
            if (thumb) markStarterAvatarUrlBanned(thumb);
          }
        }
      }),
    );
  }

  return { approvedById, rejectedIds, avatarApiResponded };
}

export async function getLiveRobloxAvatarsPool(): Promise<{
  urls: string[];
  groupMembers: RoProxyGroupMemberAvatar[];
  approvedAccounts: ApprovedRobloxAvatarAccount[];
  source: string;
  updatedAt: string;
}> {
  if (cachedPool && Date.now() < cachedPool.expiresAt) {
    return {
      urls: cachedPool.urls,
      groupMembers: cachedPool.groupMembers,
      approvedAccounts: cachedPool.approvedAccounts,
      source: cachedPool.source,
      updatedAt: cachedPool.updatedAt,
    };
  }

  const excludedUrls = await fetchExcludedCreatorAndProtectedUrls();

  // 1. Busca paginada (máx 6 páginas com limite seguro) dos membros do Grupo Oficial EB Emperor (739314350) via RoProxy
  const primaryGroupUsers = await fetchRoProxyGroupUsersPaginated(PRIMARY_EB_GROUP_ID, 6);

  // 2. Complementa em lote paralelo limitado caso ainda faltem candidatos
  const candidateMap = new Map<number, RawGroupMemberCandidate>();
  for (const row of primaryGroupUsers) {
    candidateMap.set(row.userId, row);
  }
  if (candidateMap.size < 340) {
    const extraGroups = await runBatchedSettled(
      PUBLIC_MILITARY_AND_POPULAR_GROUPS.slice(1),
      (groupId) => fetchRoProxyGroupUsersPage(groupId, 100),
      10,
    );
    for (const res of extraGroups) {
      if (res.status !== "fulfilled") continue;
      for (const row of res.value.rows) {
        if (!candidateMap.has(row.userId)) {
          candidateMap.set(row.userId, row);
        }
        if (candidateMap.size >= 340) break;
      }
      if (candidateMap.size >= 340) break;
    }
  }

  const idList = Array.from(candidateMap.keys());

  // 3. Busca fotos Headshot 150x150 via thumbnails.roproxy.com/v1/users/avatar-headshot (padrão oficial dos cards)
  const headshotMap = await fetchRoProxyThumbnailsMap(idList, "headshot");

  // 4a. Fallback secundário para avatar-bust caso algum membro ainda não possua headshot
  const missingHeadshotIds = idList.filter((uid) => !headshotMap.has(uid));
  if (missingHeadshotIds.length > 0) {
    const bustFallbackMap = await fetchRoProxyThumbnailsMap(missingHeadshotIds, "bust");
    for (const [uid, url] of bustFallbackMap.entries()) {
      if (!headshotMap.has(uid)) headshotMap.set(uid, url);
    }
  }

  // 4b. Busca em lote das fotos Headshot para a lista verificada de IDs com skins equipadas
  const curatedHeadshotMap = await fetchRoProxyThumbnailsMap(
    [...VERIFIED_STYLISH_ROBLOX_IDS],
    "headshot",
  );

  // 5. Conta ocorrências de URL para eliminar 100% de avatares padrão clonados (ex: touca vermelha / bacon hair)
  const urlCounts = new Map<string, number>();
  for (const u of headshotMap.values()) {
    urlCounts.set(u, (urlCounts.get(u) ?? 0) + 1);
  }
  for (const [url, count] of urlCounts.entries()) {
    if (count > 1 || isBannedAvatarUrl(url)) {
      markStarterAvatarUrlBanned(url);
    }
  }

  // Filtra candidatos com thumbnail única e não banida antes da inspeção detalhada na Avatar API
  const uniqueThumbUserIds = Array.from(candidateMap.keys()).filter((uid) => {
    const url = headshotMap.get(uid);
    if (!url) return false;
    return (urlCounts.get(url) ?? 0) === 1 && !excludedUrls.has(url) && !isBannedAvatarUrl(url);
  });

  // 6. Inspeção de qualidade com fila controlada (máx 3 simultâneas / limite seguro de 45 perfis frios)
  const { approvedById, rejectedIds, avatarApiResponded } = await verifyUsersAdvancedSkinsBatch(
    uniqueThumbUserIds.slice(0, 45),
    headshotMap,
    3,
  );

  const uniqueSet = new Set<string>();
  const uniquePrimaryMembers: RoProxyGroupMemberAvatar[] = [];
  const approvedAccounts: ApprovedRobloxAvatarAccount[] = [];
  const usedPrimaryUrls = new Set<string>();

  const isUserApproved = (uid: number, img: string): boolean => {
    if (excludedUrls.has(img) || isBannedAvatarUrl(img)) return false;
    if ((urlCounts.get(img) ?? 0) > 1) return false;
    if (rejectedIds.has(uid)) return false;
    if (avatarApiResponded) {
      return approvedById.has(uid);
    }
    return true;
  };

  for (const member of primaryGroupUsers) {
    const img = headshotMap.get(member.userId);
    if (!img || !isUserApproved(member.userId, img) || usedPrimaryUrls.has(img)) continue;
    const meta = approvedById.get(member.userId);
    usedPrimaryUrls.add(img);
    uniqueSet.add(img);
    uniquePrimaryMembers.push({
      userId: member.userId,
      username: member.username,
      displayName: member.displayName,
      roleName: member.roleName,
      avatarUrl: img,
      itemCount: meta?.itemCount ?? 5,
      styleTag: meta?.styleTag ?? "advanced",
    });
    approvedAccounts.push({
      userId: member.userId,
      username: member.username,
      displayName: member.displayName,
      avatarUrl: img,
      itemCount: meta?.itemCount ?? 5,
      styleTag: meta?.styleTag ?? "advanced",
    });
  }

  for (const uid of uniqueThumbUserIds) {
    const img = headshotMap.get(uid);
    if (!img || !isUserApproved(uid, img)) continue;
    const candidate = candidateMap.get(uid);
    const meta = approvedById.get(uid);
    if (!uniqueSet.has(img)) {
      uniqueSet.add(img);
      if (candidate) {
        approvedAccounts.push({
          userId: candidate.userId,
          username: candidate.username,
          displayName: candidate.displayName,
          avatarUrl: img,
          itemCount: meta?.itemCount ?? 5,
          styleTag: meta?.styleTag ?? "advanced",
        });
      }
    }
  }

  // Adiciona headshots verificados da lista curada (sem nunca expor ID do Creator)
  for (const [uid, curatedImg] of curatedHeadshotMap.entries()) {
    if (
      EXCLUDED_USER_IDS.has(uid) ||
      excludedUrls.has(curatedImg) ||
      isBannedAvatarUrl(curatedImg) ||
      (urlCounts.get(curatedImg) ?? 0) > 1
    ) {
      continue;
    }
    if (!uniqueSet.has(curatedImg)) {
      uniqueSet.add(curatedImg);
    }
  }

  const source = uniqueSet.size > 0 ? "roproxy_live" : "seed_fallback";

  // Garante pelo menos 220 URLs reais únicas e não banidas sem truncar caso o grupo retorne mais
  for (const seedUrl of REAL_ROBLOX_AVATAR_SEED) {
    if (uniqueSet.size >= 220) break;
    if (!excludedUrls.has(seedUrl) && !isBannedAvatarUrl(seedUrl)) {
      uniqueSet.add(seedUrl);
    }
  }

  const finalUrls = Array.from(uniqueSet);
  const updatedAt = new Date().toISOString();

  cachedPool = {
    urls: finalUrls,
    groupMembers: uniquePrimaryMembers,
    approvedAccounts,
    source,
    updatedAt,
    expiresAt: Date.now() + CACHE_TTL_MS,
  };

  return {
    urls: cachedPool.urls,
    groupMembers: cachedPool.groupMembers,
    approvedAccounts: cachedPool.approvedAccounts,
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
        approvedAccounts: data.approvedAccounts,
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
    const cleanSeed = REAL_ROBLOX_AVATAR_SEED.filter((u) => !isBannedAvatarUrl(u));
    return new Response(
      JSON.stringify({
        urls: cleanSeed,
        groupMembers: [],
        approvedAccounts: [],
        count: cleanSeed.length,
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
    if (isBannedAvatarUrl(rawUrl)) return null;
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
  const liveCandidates = (cachedPool?.urls ?? []).filter((u) => !isBannedAvatarUrl(u));
  const cleanSeed = REAL_ROBLOX_AVATAR_SEED.filter((u) => !isBannedAvatarUrl(u));
  const pool = liveCandidates.length >= 20 ? liveCandidates : cleanSeed;

  const fallbackA = pool[baseIdx % pool.length]!;
  const fallbackB = pool[(baseIdx + 29) % pool.length]!;
  const fallbackC = pool[(baseIdx + 73) % pool.length]!;

  const urlsToTry = safeTarget
    ? [safeTarget.toString(), fallbackA, fallbackB, fallbackC]
    : [fallbackA, fallbackB, fallbackC];

  for (const candidate of urlsToTry) {
    if (isBannedAvatarUrl(candidate)) continue;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3_000);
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

export async function handleRobloxAvatar3dApi(request: Request): Promise<Response> {
  try {
    const reqUrl = new URL(request.url);
    const rawId = reqUrl.searchParams.get("userId") ?? "";
    const userId = Number(rawId);
    if (!Number.isSafeInteger(userId) || userId <= 0) {
      return new Response(JSON.stringify({ error: "userId inválido" }), {
        status: 400,
        headers: { "content-type": "application/json; charset=utf-8" },
      });
    }

    const [avatar3dRes, bodyMap, bustMap] = await Promise.all([
      fetchJsonWithTimeout<{
        imageUrl?: string | null;
        targetId?: number;
        state?: string;
        obj?: string | null;
        mtl?: string | null;
      }>(`https://thumbnails.roproxy.com/v1/users/avatar-3d?userId=${userId}`, undefined, 3_000),
      fetchRoProxyThumbnailsMap([userId], "fullbody"),
      fetchRoProxyThumbnailsMap([userId], "bust"),
    ]);

    const raw3dUrl =
      typeof avatar3dRes?.imageUrl === "string" && !isBannedAvatarUrl(avatar3dRes.imageUrl)
        ? avatar3dRes.imageUrl
        : null;
    const fullBodyUrl = bodyMap.get(userId) ?? null;
    const bustUrl = bustMap.get(userId) ?? null;

    return new Response(
      JSON.stringify({
        userId,
        avatar3dUrl: raw3dUrl ?? fullBodyUrl ?? bustUrl,
        avatar3dMeta: avatar3dRes?.obj
          ? { obj: avatar3dRes.obj, mtl: avatar3dRes.mtl ?? null }
          : null,
        fullBodyUrl: fullBodyUrl ?? bustUrl,
        bustUrl: bustUrl ?? fullBodyUrl,
        source: raw3dUrl || fullBodyUrl || bustUrl ? "roproxy" : "fallback",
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
        userId: 0,
        avatar3dUrl: null,
        avatar3dMeta: null,
        fullBodyUrl: null,
        bustUrl: null,
        source: "fallback",
      }),
      {
        status: 200,
        headers: { "content-type": "application/json; charset=utf-8" },
      },
    );
  }
}
