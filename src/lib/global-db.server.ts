import fs from "node:fs";
import path from "node:path";

export type GlobalJson =
  string | number | boolean | null | GlobalJson[] | { [key: string]: GlobalJson };

export type GlobalRecord = Record<string, GlobalJson>;

export type GlobalStoreSnapshot = {
  revision: number;
  updatedAt: string;
  users: GlobalRecord[];
  profiles: GlobalRecord[];
  user_roles: GlobalRecord[];
  trainings: GlobalRecord[];
  training_attendance: GlobalRecord[];
  promotions: GlobalRecord[];
  avisos_eb: GlobalRecord[];
  app_settings: GlobalRecord[];
  shop_items: GlobalRecord[];
  user_items: GlobalRecord[];
  vip_products: GlobalRecord[];
  roulette_prizes: GlobalRecord[];
  pix_orders: GlobalRecord[];
  bank_ledger: GlobalRecord[];
  promo_codes: GlobalRecord[];
  promo_redemptions: GlobalRecord[];
};

const LOCAL_DB_PATH = path.join("/tmp", "eb-perfil-global-db-v1.json");
const BLOB_META_PATH = path.join("/tmp", "eb-perfil-global-blob-id.txt");
const JSONBLOB_BASE = "https://jsonblob.com/api/jsonBlob";
const CLOUD_TIMEOUT_MS = 2500;

let cachedSnapshot: GlobalStoreSnapshot | null = null;
let cachedBlobId: string | null = process.env["EB_GLOBAL_JSONBLOB_ID"]?.trim() || null;

function readBlobId(): string | null {
  if (cachedBlobId) return cachedBlobId;
  try {
    if (fs.existsSync(BLOB_META_PATH)) {
      const id = fs.readFileSync(BLOB_META_PATH, "utf8").trim();
      if (/^[a-zA-Z0-9_-]{8,64}$/.test(id)) {
        cachedBlobId = id;
        return id;
      }
    }
  } catch {
    // Ignore fs read failures in serverless read-only environments.
  }
  return null;
}

function saveBlobId(id: string): void {
  if (!/^[a-zA-Z0-9_-]{8,64}$/.test(id)) return;
  cachedBlobId = id;
  try {
    fs.writeFileSync(BLOB_META_PATH, id, "utf8");
  } catch {
    // Ignore fs write failures.
  }
}

function isValidSnapshot(val: unknown): val is GlobalStoreSnapshot {
  if (!val || typeof val !== "object" || Array.isArray(val)) return false;
  const obj = val as Record<string, unknown>;
  return (
    typeof obj["revision"] === "number" &&
    Array.isArray(obj["profiles"]) &&
    Array.isArray(obj["users"])
  );
}

function readLocalSnapshot(): GlobalStoreSnapshot | null {
  if (cachedSnapshot) return cachedSnapshot;
  try {
    if (fs.existsSync(LOCAL_DB_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(LOCAL_DB_PATH, "utf8")) as unknown;
      if (isValidSnapshot(parsed)) {
        cachedSnapshot = parsed;
        return parsed;
      }
    }
  } catch {
    // Ignore parse/read error.
  }
  return null;
}

function writeLocalSnapshot(snapshot: GlobalStoreSnapshot): void {
  cachedSnapshot = snapshot;
  try {
    fs.writeFileSync(LOCAL_DB_PATH, JSON.stringify(snapshot), "utf8");
  } catch {
    // Ignore disk write error in read-only runtimes; in-memory cache still holds state.
  }
}

function mergeArrayByKey<T extends Record<string, unknown>>(
  base: T[],
  incoming: T[],
  keyFn: (item: T) => string,
  preferIncoming: boolean,
): T[] {
  const map = new Map<string, T>();
  for (const item of base) {
    const k = keyFn(item);
    if (k) map.set(k, item);
  }
  for (const item of incoming) {
    const k = keyFn(item);
    if (!k) continue;
    if (preferIncoming || !map.has(k)) {
      map.set(k, item);
    }
  }
  return Array.from(map.values());
}

/**
 * Combina o estado global existente com uma alteração recebida de outro celular/cliente,
 * preservando todos os militares verificados e registros globais mesmo em edições simultâneas.
 */
export function mergeSnapshots(
  current: GlobalStoreSnapshot | null,
  incoming: GlobalStoreSnapshot,
): GlobalStoreSnapshot {
  if (!current) {
    return {
      ...incoming,
      revision: Math.max(1, incoming.revision || 1),
      updatedAt: new Date().toISOString(),
    };
  }

  const incomingIsNewer = incoming.revision >= current.revision;
  const nowIso = new Date().toISOString();

  const mergedUsers = mergeArrayByKey(
    current.users,
    incoming.users,
    (u) => String(u["email"] ?? u["id"] ?? ""),
    incomingIsNewer,
  );

  // Perfis: nunca perder militares de nenhum cliente; se o snapshot incoming for mais recente ou o perfil só existir lá, atualizar.
  const mergedProfiles = mergeArrayByKey(
    current.profiles,
    incoming.profiles,
    (p) => String(p["id"] ?? ""),
    incomingIsNewer,
  );

  const mergedRoles =
    incoming.revision > current.revision
      ? incoming.user_roles
      : mergeArrayByKey(
          current.user_roles,
          incoming.user_roles,
          (r) => `${String(r["user_id"] ?? "")}:${String(r["role"] ?? "")}`,
          incomingIsNewer,
        );

  const mergedUserItems =
    incoming.revision > current.revision
      ? incoming.user_items
      : mergeArrayByKey(
          current.user_items,
          incoming.user_items,
          (u) => `${String(u["user_id"] ?? "")}:${String(u["item_id"] ?? "")}`,
          incomingIsNewer,
        );

  const mergedAttendance = mergeArrayByKey(
    current.training_attendance,
    incoming.training_attendance,
    (a) => `${String(a["training_id"] ?? "")}:${String(a["user_id"] ?? "")}`,
    incomingIsNewer,
  );

  const mergedPromotions = mergeArrayByKey(
    current.promotions,
    incoming.promotions,
    (p) => String(p["id"] ?? ""),
    incomingIsNewer,
  ).sort((a, b) => String(b["created_at"] ?? "").localeCompare(String(a["created_at"] ?? "")));

  const mergedAvisos =
    (incomingIsNewer ? incoming.avisos_eb : current.avisos_eb).length > 0
      ? mergeArrayByKey(
          current.avisos_eb,
          incoming.avisos_eb,
          (a) => String(a["id"] ?? ""),
          incomingIsNewer,
        ).sort((a, b) => String(b["criado_em"] ?? "").localeCompare(String(a["criado_em"] ?? "")))
      : current.avisos_eb;

  // Para exclusões de Event Shop / Avisos pelo Admin/Zio, quando incoming.revision > current.revision, respeitar a lista de avisos do autor mais recente.
  const finalAvisos = incoming.revision > current.revision ? incoming.avisos_eb : mergedAvisos;

  const mergedCodes = mergeArrayByKey(
    current.promo_codes,
    incoming.promo_codes,
    (c) => String(c["code"] ?? c["id"] ?? ""),
    incomingIsNewer,
  );

  const mergedRedemptions = mergeArrayByKey(
    current.promo_redemptions,
    incoming.promo_redemptions,
    (r) => `${String(r["code_id"] ?? "")}:${String(r["user_id"] ?? "")}`,
    incomingIsNewer,
  );

  const mergedTrainings = mergeArrayByKey(
    current.trainings,
    incoming.trainings,
    (t) => String(t["id"] ?? ""),
    incomingIsNewer,
  );

  const mergedOrders = mergeArrayByKey(
    current.pix_orders,
    incoming.pix_orders,
    (o) => String(o["id"] ?? ""),
    incomingIsNewer,
  );

  const mergedLedger = mergeArrayByKey(
    current.bank_ledger,
    incoming.bank_ledger,
    (l) => String(l["id"] ?? ""),
    incomingIsNewer,
  );

  const nextRevision = Math.max(current.revision, incoming.revision) + 1;

  return {
    revision: nextRevision,
    updatedAt: nowIso,
    users: mergedUsers,
    profiles: mergedProfiles,
    user_roles: mergedRoles,
    trainings: mergedTrainings,
    training_attendance: mergedAttendance,
    promotions: mergedPromotions,
    avisos_eb: finalAvisos,
    app_settings:
      incomingIsNewer && incoming.app_settings.length > 0
        ? incoming.app_settings
        : current.app_settings,
    shop_items:
      incoming.shop_items.length >= current.shop_items.length
        ? incoming.shop_items
        : current.shop_items,
    user_items: mergedUserItems,
    vip_products:
      incoming.vip_products.length >= current.vip_products.length
        ? incoming.vip_products
        : current.vip_products,
    roulette_prizes:
      incoming.roulette_prizes.length >= current.roulette_prizes.length
        ? incoming.roulette_prizes
        : current.roulette_prizes,
    pix_orders: mergedOrders,
    bank_ledger: mergedLedger,
    promo_codes: mergedCodes,
    promo_redemptions: mergedRedemptions,
  };
}

async function fetchJsonBlob(blobId: string): Promise<GlobalStoreSnapshot | null> {
  if (!/^[a-zA-Z0-9_-]{8,64}$/.test(blobId)) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CLOUD_TIMEOUT_MS);
  try {
    const res = await fetch(`${JSONBLOB_BASE}/${blobId}`, {
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as unknown;
    return isValidSnapshot(data) ? data : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function pushJsonBlob(snapshot: GlobalStoreSnapshot): Promise<void> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CLOUD_TIMEOUT_MS);
  try {
    const existingId = readBlobId();
    if (existingId) {
      const res = await fetch(`${JSONBLOB_BASE}/${existingId}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(snapshot),
        signal: controller.signal,
      });
      if (res.ok) return;
    }

    const createRes = await fetch(JSONBLOB_BASE, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(snapshot),
      signal: controller.signal,
    });
    if (createRes.ok) {
      const location = createRes.headers.get("Location") || createRes.headers.get("X-jsonblob");
      if (location) {
        const parts = location.split("/");
        const newId = parts[parts.length - 1]?.trim();
        if (newId) saveBlobId(newId);
      }
    }
  } catch {
    // Graceful fallback: local server cache/disk stays authoritative when external cloud is unreachable.
  } finally {
    clearTimeout(timer);
  }
}

export async function readGlobalSnapshotServer(): Promise<{
  snapshot: GlobalStoreSnapshot | null;
  cloudBlobId: string | null;
}> {
  let local = readLocalSnapshot();
  const blobId = readBlobId();

  if (blobId) {
    const remote = await fetchJsonBlob(blobId);
    if (remote && (!local || remote.revision > local.revision)) {
      local = remote;
      writeLocalSnapshot(remote);
    }
  }

  return { snapshot: local, cloudBlobId: blobId };
}

export async function writeGlobalSnapshotServer(
  incoming: GlobalStoreSnapshot,
): Promise<{ snapshot: GlobalStoreSnapshot; cloudBlobId: string | null }> {
  const current = readLocalSnapshot();
  const merged = mergeSnapshots(current, incoming);
  writeLocalSnapshot(merged);
  // Espelha na nuvem pública jsonblob.com automaticamente sem exigir cadastro do usuário.
  await pushJsonBlob(merged);
  return { snapshot: merged, cloudBlobId: readBlobId() };
}
