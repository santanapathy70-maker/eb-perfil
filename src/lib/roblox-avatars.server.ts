import { REAL_ROBLOX_AVATAR_SEED } from "./roblox-avatars-seed";

const PUBLIC_MILITARY_AND_POPULAR_GROUPS = [
  739314350, // Grupo Oficial EB Emperor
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

let cachedPool: {
  urls: string[];
  source: string;
  updatedAt: string;
  expiresAt: number;
} | null = null;

async function fetchExcludedCreatorAndProtectedUrls(): Promise<Set<string>> {
  const excluded = new Set<string>();
  try {
    const userRes = await fetch("https://users.roblox.com/v1/usernames/users", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        usernames: ["rip_zio850", "allyfgamers67"],
        excludeBannedUsers: false,
      }),
    });
    const ids = new Set<number>([5858801016]);
    if (userRes.ok) {
      const json = (await userRes.json()) as { data?: Array<{ id?: number }> };
      for (const item of json.data ?? []) {
        if (typeof item.id === "number" && item.id > 0) ids.add(item.id);
      }
    }
    const thumbRes = await fetch(
      `https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=${Array.from(ids).join(",")}&size=420x420&format=Png&isCircular=false`,
      { headers: { accept: "application/json" } },
    );
    if (thumbRes.ok) {
      const tJson = (await thumbRes.json()) as {
        data?: Array<{ imageUrl?: string | null }>;
      };
      for (const t of tJson.data ?? []) {
        if (t.imageUrl) excluded.add(t.imageUrl);
      }
    }
  } catch {
    // Ignore transient lookup errors
  }
  return excluded;
}

async function fetchGoogleSearchFallbackAvatars(): Promise<string[]> {
  const apiKey = process.env["GEMINI_API_KEY"]?.trim();
  if (!apiKey) return [];
  try {
    const { GoogleGenAI, ThinkingLevel } = await import("@google/genai");
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });
    const res = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents:
        'Pesquise URLs reais e ativas de imagens PNG do Roblox avatar-headshot no formato https://tr.rbxcdn.com/30DAY-AvatarHeadshot-... usando "roblox avatar headshot png" OR "site:tr.rbxcdn.com/30DAY-AvatarHeadshot". Retorne apenas URLs encontradas.',
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        tools: [{ googleSearch: {} }],
      },
    });
    const text = res.text ?? "";
    const matches = text.match(
      /https:\/\/tr\.rbxcdn\.com\/30DAY-AvatarHeadshot-[A-Za-z0-9_-]+[^\s"')\]>]*/g,
    );
    return matches ? Array.from(new Set(matches)) : [];
  } catch {
    return [];
  }
}

export async function getLiveRobloxAvatarsPool(): Promise<{
  urls: string[];
  source: string;
  updatedAt: string;
}> {
  if (cachedPool && Date.now() < cachedPool.expiresAt) {
    return {
      urls: cachedPool.urls,
      source: cachedPool.source,
      updatedAt: cachedPool.updatedAt,
    };
  }

  const excludedUrls = await fetchExcludedCreatorAndProtectedUrls();
  const collectedIds = new Set<number>();

  for (const groupId of PUBLIC_MILITARY_AND_POPULAR_GROUPS) {
    if (collectedIds.size >= 340) break;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
      const res = await fetch(
        `https://groups.roblox.com/v1/groups/${groupId}/users?limit=100&sortOrder=Desc`,
        {
          headers: { accept: "application/json" },
          signal: controller.signal,
        },
      );
      clearTimeout(timer);
      if (!res.ok) continue;
      const json = (await res.json()) as {
        data?: Array<{ user?: { userId?: number } }>;
      };
      for (const row of json.data ?? []) {
        const uid = row.user?.userId;
        if (typeof uid === "number" && uid > 0 && !EXCLUDED_USER_IDS.has(uid)) {
          collectedIds.add(uid);
        }
      }
    } catch {
      // Continue across groups
    }
  }

  const idList = Array.from(collectedIds).slice(0, 320);
  const rawUrls: string[] = [];

  for (let i = 0; i < idList.length; i += 100) {
    const chunk = idList.slice(i, i + 100);
    if (chunk.length === 0) continue;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4000);
      const res = await fetch(
        `https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=${chunk.join(",")}&size=420x420&format=Png&isCircular=false`,
        {
          headers: { accept: "application/json" },
          signal: controller.signal,
        },
      );
      clearTimeout(timer);
      if (!res.ok) continue;
      const json = (await res.json()) as {
        data?: Array<{ state?: string; imageUrl?: string | null }>;
      };
      for (const item of json.data ?? []) {
        if (
          item.state === "Completed" &&
          typeof item.imageUrl === "string" &&
          item.imageUrl.startsWith("https://tr.rbxcdn.com/") &&
          !excludedUrls.has(item.imageUrl)
        ) {
          rawUrls.push(item.imageUrl);
        }
      }
    } catch {
      // Continue batching
    }
  }

  // Conta ocorrências para descartar skins padrão/iniciantes (Bacon Hair / Noob compartilham o mesmo hash)
  const counts = new Map<string, number>();
  for (const u of rawUrls) {
    counts.set(u, (counts.get(u) ?? 0) + 1);
  }

  const uniqueSet = new Set<string>();
  for (const u of rawUrls) {
    if (counts.get(u) === 1 && !excludedUrls.has(u)) {
      uniqueSet.add(u);
    }
  }

  let source = "roblox_api";
  if (uniqueSet.size < 200) {
    const googleUrls = await fetchGoogleSearchFallbackAvatars();
    for (const gu of googleUrls) {
      if (!excludedUrls.has(gu)) uniqueSet.add(gu);
    }
    if (googleUrls.length > 0) source = "roblox_api+google_search";
  }

  // Garante 220 URLs reais únicas complementando com o seed pré-verificado do tr.rbxcdn.com
  for (const seedUrl of REAL_ROBLOX_AVATAR_SEED) {
    if (uniqueSet.size >= 220) break;
    if (!excludedUrls.has(seedUrl)) uniqueSet.add(seedUrl);
  }

  const finalUrls = Array.from(uniqueSet).slice(0, 220);
  const updatedAt = new Date().toISOString();

  cachedPool = {
    urls: finalUrls,
    source,
    updatedAt,
    expiresAt: Date.now() + CACHE_TTL_MS,
  };

  return { urls: finalUrls, source, updatedAt };
}

export async function handleRobloxAvatarsApi(): Promise<Response> {
  try {
    const data = await getLiveRobloxAvatarsPool();
    return new Response(
      JSON.stringify({
        urls: data.urls,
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
  const safeTarget = isAllowedRobloxImageHost(targetParam);
  const fallbackUrl = REAL_ROBLOX_AVATAR_SEED[0]!;
  const urlsToTry = safeTarget ? [safeTarget.toString(), fallbackUrl] : [fallbackUrl];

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
