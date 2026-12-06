// Status Online/Offline: o app grava `last_seen` em profiles.extra_data ao navegar.
const ONLINE_WINDOW_MS = 3 * 60_000;

/** Lê o `last_seen` de dentro do extra_data da ficha. */
export function lastSeenOf(extra: unknown): string | null {
  if (typeof extra !== "object" || extra === null) return null;
  const value = (extra as Record<string, unknown>)["last_seen"];
  return typeof value === "string" ? value : null;
}

/** Online = visto há menos de 3 minutos. */
export function isOnline(lastSeen: string | null, now: Date) {
  if (!lastSeen) return false;
  const seen = new Date(lastSeen).getTime();
  return Number.isFinite(seen) && now.getTime() - seen < ONLINE_WINDOW_MS;
}
