export const VERIFIED_SESSION_KEY = "eb_perfil_verified_session_v1";
export const SAVED_ACCOUNTS_KEY = "eb_perfil_saved_accounts_v1";

export type VerifiedSession = {
  verified: true;
  userId: string;
  email: string;
  nick: string;
  robloxId: number;
  displayName: string;
  groupRole: string | null;
  rank: string;
  fixedRank: boolean;
  trainingStatus: string;
  accessToken: string;
  avatarUrl?: string | null;
  quickToken?: string | null;
  verifiedAt: string;
};

export type SavedAccount = {
  userId: string;
  email: string;
  nick: string;
  robloxId: number;
  displayName: string;
  groupRole: string | null;
  rank: string;
  avatarUrl?: string | null;
  accessToken?: string | null;
  quickToken?: string | null;
  fixedRank?: boolean;
  trainingStatus?: string;
  lastUsedAt: string;
};

let memoryVerifiedSession: VerifiedSession | null = null;
let memorySavedAccounts: SavedAccount[] = [];
const savedAccountsListeners = new Set<() => void>();

function notifySavedAccounts() {
  for (const listener of savedAccountsListeners) listener();
}

function isValidSession(value: unknown): value is VerifiedSession {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<VerifiedSession>;
  return (
    candidate.verified === true &&
    typeof candidate.userId === "string" &&
    candidate.userId.length > 0 &&
    typeof candidate.email === "string" &&
    candidate.email.length > 0 &&
    typeof candidate.nick === "string" &&
    candidate.nick.length > 0 &&
    typeof candidate.robloxId === "number" &&
    Number.isFinite(candidate.robloxId) &&
    candidate.robloxId > 0
  );
}

function isValidSavedAccount(value: unknown): value is SavedAccount {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<SavedAccount>;
  return (
    typeof candidate.userId === "string" &&
    candidate.userId.length > 0 &&
    typeof candidate.email === "string" &&
    candidate.email.length > 0 &&
    typeof candidate.nick === "string" &&
    candidate.nick.length > 0 &&
    typeof candidate.robloxId === "number" &&
    Number.isFinite(candidate.robloxId) &&
    candidate.robloxId > 0 &&
    typeof candidate.displayName === "string" &&
    typeof candidate.rank === "string"
  );
}

function readFromStorage(storage: Storage | undefined): VerifiedSession | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(VERIFIED_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    return isValidSession(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function readSavedAccountsFromStorage(storage: Storage | undefined): SavedAccount[] | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(SAVED_ACCOUNTS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return null;
    return parsed.filter(isValidSavedAccount);
  } catch {
    return null;
  }
}

function writeKeyToStorage(storage: Storage | undefined, key: string, serialized: string): void {
  if (!storage) return;
  try {
    storage.setItem(key, serialized);
  } catch {
    // Ignore restricted/quota storage errors; fallback layers remain active.
  }
}

function removeKeyFromStorage(storage: Storage | undefined, key: string): void {
  if (!storage) return;
  try {
    storage.removeItem(key);
  } catch {
    // Ignore storage removal errors.
  }
}

export function readSavedAccounts(): SavedAccount[] {
  if (typeof window !== "undefined") {
    const fromLocal = readSavedAccountsFromStorage(window.localStorage);
    if (fromLocal) {
      memorySavedAccounts = fromLocal;
      return fromLocal;
    }
    const fromSession = readSavedAccountsFromStorage(window.sessionStorage);
    if (fromSession) {
      memorySavedAccounts = fromSession;
      writeKeyToStorage(window.localStorage, SAVED_ACCOUNTS_KEY, JSON.stringify(fromSession));
      return fromSession;
    }
  }
  return memorySavedAccounts;
}

export function upsertSavedAccount(
  entry: Omit<SavedAccount, "lastUsedAt"> & { lastUsedAt?: string },
): SavedAccount[] {
  const existing = readSavedAccounts();
  const prevMatch = existing.find(
    (item) => item.robloxId === entry.robloxId || item.userId === entry.userId,
  );
  const nextEntry: SavedAccount = {
    userId: entry.userId,
    email: entry.email,
    nick: entry.nick,
    robloxId: entry.robloxId,
    displayName: entry.displayName || entry.nick,
    groupRole: entry.groupRole,
    rank: entry.rank || "Recruta",
    avatarUrl: entry.avatarUrl ?? prevMatch?.avatarUrl ?? null,
    accessToken: entry.accessToken ?? prevMatch?.accessToken ?? null,
    quickToken: entry.quickToken ?? prevMatch?.quickToken ?? null,
    fixedRank: entry.fixedRank ?? prevMatch?.fixedRank ?? false,
    trainingStatus: entry.trainingStatus ?? prevMatch?.trainingStatus ?? "pendente",
    lastUsedAt: entry.lastUsedAt ?? new Date().toISOString(),
  };
  const next = [
    nextEntry,
    ...existing.filter(
      (item) => item.robloxId !== nextEntry.robloxId && item.userId !== nextEntry.userId,
    ),
  ];
  memorySavedAccounts = next;
  if (typeof window !== "undefined") {
    const serialized = JSON.stringify(next);
    writeKeyToStorage(window.localStorage, SAVED_ACCOUNTS_KEY, serialized);
    writeKeyToStorage(window.sessionStorage, SAVED_ACCOUNTS_KEY, serialized);
  }
  notifySavedAccounts();
  return next;
}

export function removeSavedAccount(robloxId: number): SavedAccount[] {
  const existing = readSavedAccounts();
  const next = existing.filter((item) => item.robloxId !== robloxId);
  memorySavedAccounts = next;
  if (typeof window !== "undefined") {
    const serialized = JSON.stringify(next);
    writeKeyToStorage(window.localStorage, SAVED_ACCOUNTS_KEY, serialized);
    writeKeyToStorage(window.sessionStorage, SAVED_ACCOUNTS_KEY, serialized);
  }
  notifySavedAccounts();
  return next;
}

export function clearSavedAccounts(): void {
  memorySavedAccounts = [];
  if (typeof window !== "undefined") {
    removeKeyFromStorage(window.localStorage, SAVED_ACCOUNTS_KEY);
    removeKeyFromStorage(window.sessionStorage, SAVED_ACCOUNTS_KEY);
  }
  notifySavedAccounts();
}

export function subscribeSavedAccounts(listener: () => void): () => void {
  savedAccountsListeners.add(listener);
  return () => {
    savedAccountsListeners.delete(listener);
  };
}

export function saveVerifiedSession(session: VerifiedSession): VerifiedSession {
  memoryVerifiedSession = session;
  if (typeof window !== "undefined") {
    const serialized = JSON.stringify(session);
    writeKeyToStorage(window.localStorage, VERIFIED_SESSION_KEY, serialized);
    writeKeyToStorage(window.sessionStorage, VERIFIED_SESSION_KEY, serialized);
  }
  upsertSavedAccount({
    userId: session.userId,
    email: session.email,
    nick: session.nick,
    robloxId: session.robloxId,
    displayName: session.displayName,
    groupRole: session.groupRole,
    rank: session.rank,
    avatarUrl: session.avatarUrl ?? null,
    accessToken: session.accessToken,
    quickToken: session.quickToken ?? null,
    fixedRank: session.fixedRank,
    trainingStatus: session.trainingStatus,
    lastUsedAt: session.verifiedAt,
  });
  return session;
}

export function readVerifiedSession(): VerifiedSession | null {
  if (typeof window !== "undefined") {
    const fromLocal = readFromStorage(window.localStorage);
    if (fromLocal) {
      memoryVerifiedSession = fromLocal;
      return fromLocal;
    }
    const fromSession = readFromStorage(window.sessionStorage);
    if (fromSession) {
      memoryVerifiedSession = fromSession;
      writeKeyToStorage(window.localStorage, VERIFIED_SESSION_KEY, JSON.stringify(fromSession));
      return fromSession;
    }
  }
  return memoryVerifiedSession;
}

export function clearVerifiedSession(): void {
  memoryVerifiedSession = null;
  if (typeof window !== "undefined") {
    removeKeyFromStorage(window.localStorage, VERIFIED_SESSION_KEY);
    removeKeyFromStorage(window.sessionStorage, VERIFIED_SESSION_KEY);
  }
}
