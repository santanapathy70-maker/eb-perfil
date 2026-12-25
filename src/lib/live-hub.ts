import { useEffect, useState } from "react";

import { supabase } from "@/integrations/supabase/client";
import type { Json, TablesUpdate } from "@/integrations/supabase/types";
import { parseExtraData } from "@/lib/app-types";
import { divisionInfo } from "@/lib/divisions";
import { rpcCall } from "@/lib/queries";

// ---------------------------------------------------------------------------
// Constantes oficiais
// ---------------------------------------------------------------------------

export const OFFICIAL_DISCORD_INVITE_URL = "https://discord.gg/zq82apwxQw";
export const DISCORD_VERIFICATION_CODE = "EB2026";
export const TEMP_PASS_DAYS = 21;
const DAY_MS = 86_400_000;
const TEMP_PASS_MS = TEMP_PASS_DAYS * DAY_MS;

const GATE_KEY_PREFIX = "eb_discord_gate_v1:";
const LIVE_STATE_KEY = "eb_live_hub_state_v1";
const LIVE_CHAT_KEY = "eb_live_chat_messages_v1";
const LIVE_VIEWERS_KEY = "eb_live_active_viewers_v1";
const LIVE_ANNOUNCEMENTS_KEY = "eb_live_gift_announcements_v1";
const LIVE_REWARD_CODES_KEY = "eb_live_reward_codes_v1";
const LIVE_REWARD_CLAIMS_KEY = "eb_live_reward_claims_v1";
const LIVE_LOCAL_COINS_KEY = "eb_live_local_coin_deltas_v1";
const LIVE_INVENTORY_KEY = "eb_live_reward_inventory_v1";
const DISMISSED_GIFT_KEY = "eb_dismissed_gift_banners_v1";

const MAX_CHAT_MESSAGES = 80;
const ACTIVE_VIEWER_TTL_MS = 3 * 60_000;
const CHANNEL_NAME = "eb_live_hub_sync_v1";

const ALLOWED_LIVE_HOSTS = new Set([
  "tiktok.com",
  "www.tiktok.com",
  "m.tiktok.com",
  "vm.tiktok.com",
  "vt.tiktok.com",
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "youtu.be",
]);

// ---------------------------------------------------------------------------
// Barramento leve (zero polling pesado; sincroniza abas via BroadcastChannel)
// ---------------------------------------------------------------------------

type Listener = () => void;
const listeners = new Set<Listener>();
let broadcastChannel: BroadcastChannel | null = null;
let storageBound = false;

function notifyAll() {
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      // Isola erro de listener individual.
    }
  }
}

function broadcastChange() {
  notifyAll();
  if (typeof window === "undefined") return;
  try {
    if (!broadcastChannel && "BroadcastChannel" in window) {
      broadcastChannel = new BroadcastChannel(CHANNEL_NAME);
      broadcastChannel.onmessage = () => notifyAll();
    }
    broadcastChannel?.postMessage({ ts: Date.now() });
  } catch {
    // Ambientes sem BroadcastChannel usam apenas listeners locais + evento storage.
  }
}

export function subscribeLiveHub(listener: Listener): () => void {
  listeners.add(listener);
  if (typeof window !== "undefined" && !storageBound) {
    storageBound = true;
    window.addEventListener("storage", (event) => {
      if (event.key && event.key.startsWith("eb_")) {
        notifyAll();
      }
    });
    if ("BroadcastChannel" in window && !broadcastChannel) {
      try {
        broadcastChannel = new BroadcastChannel(CHANNEL_NAME);
        broadcastChannel.onmessage = () => notifyAll();
      } catch {
        // Ignora indisponibilidade.
      }
    }
  }
  return () => {
    listeners.delete(listener);
  };
}

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignora limite de quota / modo privado.
  }
}

function makeId(prefix: string): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

// ---------------------------------------------------------------------------
// 1. Portão de Verificação Discord & Passe Temporário (21 dias)
// ---------------------------------------------------------------------------

export type DiscordGateRecord =
  { status: "verified"; verifiedAt: string } | { status: "temp_pass"; startedAt: string };

export type DiscordGateState = {
  access: "verified" | "temp_active" | "temp_expired" | "unverified";
  daysLeft: number;
  startedAt: string | null;
  verifiedAt: string | null;
};

export function readDiscordGateRecord(userId: string): DiscordGateRecord | null {
  if (!userId) return null;
  return readJson<DiscordGateRecord | null>(`${GATE_KEY_PREFIX}${userId}`, null);
}

export function getDiscordGateStatus(userId: string, nowMs = Date.now()): DiscordGateState {
  const record = readDiscordGateRecord(userId);
  if (!record) {
    return { access: "unverified", daysLeft: 0, startedAt: null, verifiedAt: null };
  }
  if (record.status === "verified") {
    return {
      access: "verified",
      daysLeft: 0,
      startedAt: null,
      verifiedAt: record.verifiedAt,
    };
  }
  const startMs = Date.parse(record.startedAt);
  if (Number.isNaN(startMs)) {
    return { access: "unverified", daysLeft: 0, startedAt: null, verifiedAt: null };
  }
  const elapsed = Math.max(0, nowMs - startMs);
  const remaining = TEMP_PASS_MS - elapsed;
  if (remaining <= 0) {
    return {
      access: "temp_expired",
      daysLeft: 0,
      startedAt: record.startedAt,
      verifiedAt: null,
    };
  }
  return {
    access: "temp_active",
    daysLeft: Math.min(TEMP_PASS_DAYS, Math.ceil(remaining / DAY_MS)),
    startedAt: record.startedAt,
    verifiedAt: null,
  };
}

export function verifyDiscordGateCode(userId: string, inputCode: string): boolean {
  if (!userId) return false;
  if (inputCode.trim().toUpperCase() !== DISCORD_VERIFICATION_CODE) return false;
  const record: DiscordGateRecord = {
    status: "verified",
    verifiedAt: new Date().toISOString(),
  };
  writeJson(`${GATE_KEY_PREFIX}${userId}`, record);
  broadcastChange();
  return true;
}

export function startTemporaryPass(userId: string, nowIso = new Date().toISOString()): void {
  if (!userId) return;
  const existing = readDiscordGateRecord(userId);
  if (existing?.status === "verified") return;
  if (existing?.status === "temp_pass") {
    // Nunca reinicia o contador de 21 dias se o passe já foi iniciado.
    return;
  }
  const record: DiscordGateRecord = {
    status: "temp_pass",
    startedAt: nowIso,
  };
  writeJson(`${GATE_KEY_PREFIX}${userId}`, record);
  broadcastChange();
}

export function useDiscordGateStatus(userId: string): DiscordGateState {
  const [state, setState] = useState<DiscordGateState>(() => getDiscordGateStatus(userId));
  useEffect(() => {
    setState(getDiscordGateStatus(userId));
    return subscribeLiveHub(() => {
      setState(getDiscordGateStatus(userId));
    });
  }, [userId]);
  return state;
}

// ---------------------------------------------------------------------------
// 2. Estado "AO VIVO" da Central de Lives
// ---------------------------------------------------------------------------

export type LiveState = {
  isLive: boolean;
  streamUrl: string;
  title: string;
  notice: string;
  updatedAt: string;
  updatedBy: string;
};

const DEFAULT_LIVE_STATE: LiveState = {
  isLive: false,
  streamUrl: "",
  title: "Transmissão Oficial EB Emperor",
  notice: "",
  updatedAt: "",
  updatedBy: "",
};

/** Valida apenas URLs HTTPS oficiais de TikTok ou YouTube (ou vazio). */
export function sanitizeLiveStreamUrl(raw: string): { ok: boolean; url: string; error?: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, url: "" };
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      ok: false,
      url: "",
      error: "Informe um link válido começando com https:// (TikTok ou YouTube).",
    };
  }
  if (parsed.protocol !== "https:") {
    return { ok: false, url: "", error: "Use apenas links seguros com https://." };
  }
  if (!ALLOWED_LIVE_HOSTS.has(parsed.hostname.toLowerCase())) {
    return {
      ok: false,
      url: "",
      error: "Aceitamos apenas links oficiais do TikTok ou YouTube.",
    };
  }
  return { ok: true, url: parsed.toString() };
}

export function readLiveState(): LiveState {
  return readJson<LiveState>(LIVE_STATE_KEY, DEFAULT_LIVE_STATE);
}

export function saveLiveState(input: {
  isLive: boolean;
  streamUrl: string;
  title: string;
  notice: string;
  updatedBy: string;
}): { ok: boolean; state?: LiveState; error?: string } {
  const urlCheck = sanitizeLiveStreamUrl(input.streamUrl);
  if (!urlCheck.ok) {
    return { ok: false, error: urlCheck.error ?? "Link inválido." };
  }
  const next: LiveState = {
    isLive: Boolean(input.isLive),
    streamUrl: urlCheck.url,
    title: input.title.trim().slice(0, 80) || "Transmissão Oficial EB Emperor",
    notice: input.notice.trim().slice(0, 220),
    updatedAt: new Date().toISOString(),
    updatedBy: input.updatedBy.trim() || "Creator",
  };
  writeJson(LIVE_STATE_KEY, next);
  broadcastChange();
  return { ok: true, state: next };
}

export function useLiveState(): LiveState {
  const [state, setState] = useState<LiveState>(() => readLiveState());
  useEffect(() => {
    setState(readLiveState());
    return subscribeLiveHub(() => setState(readLiveState()));
  }, []);
  return state;
}

// ---------------------------------------------------------------------------
// 3. Chat Exclusivo da Live, Usuários Ativos & Presentes Virtuais (EB Coins)
// ---------------------------------------------------------------------------

export type LiveGiftDef = {
  id: string;
  name: string;
  emoji: string;
  costCoins: number;
  accentClass: string;
};

export const LIVE_VIRTUAL_GIFTS: readonly LiveGiftDef[] = [
  {
    id: "coracao",
    name: "Coração",
    emoji: "❤️",
    costCoins: 50,
    accentClass: "border-rose-500/45 bg-rose-500/12 text-rose-200",
  },
  {
    id: "rosquinha",
    name: "Rosquinha",
    emoji: "🍩",
    costCoins: 150,
    accentClass: "border-amber-500/45 bg-amber-500/12 text-amber-200",
  },
  {
    id: "bandeira",
    name: "Bandeira EB",
    emoji: "🚩",
    costCoins: 300,
    accentClass: "border-primary/45 bg-primary/12 text-primary",
  },
  {
    id: "trofeu",
    name: "Troféu",
    emoji: "🏆",
    costCoins: 600,
    accentClass: "border-yellow-400/50 bg-yellow-500/12 text-yellow-200",
  },
  {
    id: "galaxia",
    name: "Galáxia",
    emoji: "🌌",
    costCoins: 1000,
    accentClass: "border-purple-400/50 bg-purple-500/15 text-purple-200",
  },
] as const;

export type LiveChatMessage = {
  id: string;
  userId: string;
  nick: string;
  displayName: string;
  rank: string;
  isCreator: boolean;
  kind: "chat" | "gift" | "coins" | "system";
  text: string;
  giftId?: string;
  giftName?: string;
  giftEmoji?: string;
  coinsAmount?: number;
  recipientNick?: string;
  createdAt: string;
};

export type LiveActiveViewer = {
  userId: string;
  nick: string;
  displayName: string;
  rank: string;
  lastSeenAt: string;
};

export function readLiveChatMessages(): LiveChatMessage[] {
  return readJson<LiveChatMessage[]>(LIVE_CHAT_KEY, []);
}

export function appendLiveChatMessage(
  msg: Omit<LiveChatMessage, "id" | "createdAt">,
): LiveChatMessage {
  const full: LiveChatMessage = {
    ...msg,
    text: msg.text.trim().slice(0, 320),
    id: makeId("live_msg"),
    createdAt: new Date().toISOString(),
  };
  const next = [...readLiveChatMessages(), full].slice(-MAX_CHAT_MESSAGES);
  writeJson(LIVE_CHAT_KEY, next);
  broadcastChange();
  return full;
}

export function readActiveLiveViewers(nowMs = Date.now()): LiveActiveViewer[] {
  const all = readJson<LiveActiveViewer[]>(LIVE_VIEWERS_KEY, []);
  return all.filter((v) => {
    const ts = Date.parse(v.lastSeenAt);
    return !Number.isNaN(ts) && nowMs - ts <= ACTIVE_VIEWER_TTL_MS;
  });
}

export function touchActiveLiveViewer(viewer: Omit<LiveActiveViewer, "lastSeenAt">): void {
  const current = readActiveLiveViewers();
  const nowIso = new Date().toISOString();
  const filtered = current.filter((v) => v.userId !== viewer.userId);
  const next = [{ ...viewer, lastSeenAt: nowIso }, ...filtered].slice(0, 100);
  writeJson(LIVE_VIEWERS_KEY, next);
  notifyAll();
}

export function useLiveChatData() {
  const [messages, setMessages] = useState<LiveChatMessage[]>(() => readLiveChatMessages());
  const [viewers, setViewers] = useState<LiveActiveViewer[]>(() => readActiveLiveViewers());
  useEffect(() => {
    const sync = () => {
      setMessages(readLiveChatMessages());
      setViewers(readActiveLiveViewers());
    };
    sync();
    return subscribeLiveHub(sync);
  }, []);
  return { messages, viewers };
}

// Ajustes locais de saldo (usados quando o app está em modo local/offline sem RPC de débito por membro)
export function readLocalCoinDelta(userId: string): number {
  const map = readJson<Record<string, number>>(LIVE_LOCAL_COINS_KEY, {});
  return Number(map[userId] ?? 0);
}

export function addLocalCoinDelta(userId: string, delta: number): number {
  const map = readJson<Record<string, number>>(LIVE_LOCAL_COINS_KEY, {});
  const next = Number(map[userId] ?? 0) + delta;
  map[userId] = next;
  writeJson(LIVE_LOCAL_COINS_KEY, map);
  broadcastChange();
  return next;
}

export function readLiveRewardInventory(userId: string): string[] {
  const map = readJson<Record<string, string[]>>(LIVE_INVENTORY_KEY, {});
  return Array.isArray(map[userId]) ? map[userId] : [];
}

function addLiveRewardInventory(userId: string, items: string[]) {
  const map = readJson<Record<string, string[]>>(LIVE_INVENTORY_KEY, {});
  const existing = Array.isArray(map[userId]) ? map[userId] : [];
  map[userId] = Array.from(new Set([...existing, ...items]));
  writeJson(LIVE_INVENTORY_KEY, map);
}

/**
 * Envia EB Coins diretamente para um militar ativo no chat da live (ou todos ativos).
 * Apenas o Criador/Dono deve chamar esta ação.
 */
export async function sendLiveCoinsToViewer(params: {
  senderNick: string;
  senderDisplayName: string;
  senderId: string;
  senderRank: string;
  targetUserId: string;
  targetNick: string;
  amount: number;
}): Promise<void> {
  const amount = Math.floor(params.amount);
  if (!Number.isSafeInteger(amount) || amount < 1) {
    throw new Error("Informe uma quantidade válida de EB Coins.");
  }
  const active = readActiveLiveViewers();
  const isActiveInApp = active.some((v) => v.userId === params.targetUserId);
  if (!isActiveInApp) {
    throw new Error("Apenas militares ativos no chat da Live dentro do app recebem EB Coins.");
  }
  let syncedOnDb = false;
  try {
    await rpcCall(
      "admin_give_coins",
      {
        _user: params.targetUserId,
        _amount: amount,
      },
      "Erro ao enviar EB Coins.",
    );
    syncedOnDb = true;
  } catch {
    syncedOnDb = false;
  }
  if (!syncedOnDb) {
    addLocalCoinDelta(params.targetUserId, amount);
  }
  appendLiveChatMessage({
    userId: params.senderId,
    nick: params.senderNick,
    displayName: params.senderDisplayName,
    rank: params.senderRank,
    isCreator: true,
    kind: "coins",
    text: `enviou +${amount.toLocaleString("pt-BR")} EB Coins para @${params.targetNick} (ativo no chat da Live)!`,
    coinsAmount: amount,
    recipientNick: params.targetNick,
  });
}

// ---------------------------------------------------------------------------
// 4. Mini Tabela de Recompensas, Anúncios de Presentes & Códigos Resgatáveis
// ---------------------------------------------------------------------------

export type TikTokGiftTier = "rosquinha" | "moedas100" | "galaxia";

export type GiftRewardTierDef = {
  tier: TikTokGiftTier;
  label: string;
  emoji: string;
  summary: string;
  shortTag: string;
  defaultCoins: number;
  kitBannerId: string;
  kitFrameId: string;
  grantsRank: boolean;
  grantsDivision: boolean;
  isGlobalCode: boolean;
};

export const GIFT_REWARD_TIERS: readonly GiftRewardTierDef[] = [
  {
    tier: "rosquinha",
    label: "Rosquinha",
    emoji: "🍩",
    summary: "Direito a pedir a criação de um Kit exclusivo (Banner + Moldura personalizados).",
    shortTag: "Kit Exclusivo",
    defaultCoins: 500,
    kitBannerId: "banner_tatico_noturno",
    kitFrameId: "frame_ouro",
    grantsRank: false,
    grantsDivision: false,
    isGlobalCode: false,
  },
  {
    tier: "moedas100",
    label: "Presente de 100 Moedas",
    emoji: "🪙",
    summary: "Direito a um Kit exclusivo + escolha de Patente + Código promocional próprio.",
    shortTag: "Kit + Patente + Código",
    defaultCoins: 1500,
    kitBannerId: "banner_camuflagem_animada",
    kitFrameId: "frame_fogo",
    grantsRank: true,
    grantsDivision: false,
    isGlobalCode: false,
  },
  {
    tier: "galaxia",
    label: "Galáxia",
    emoji: "🌌",
    summary:
      "Direito a um Kit exclusivo + Patente + Divisão + Criação de um Código Global (Code) para todos os usuários do app resgatarem.",
    shortTag: "Kit + Patente + Divisão + Code Global",
    defaultCoins: 5000,
    kitBannerId: "banner_tatico_noturno",
    kitFrameId: "frame_aura",
    grantsRank: true,
    grantsDivision: true,
    isGlobalCode: true,
  },
] as const;

export function getGiftTierDef(tier: TikTokGiftTier): GiftRewardTierDef {
  return GIFT_REWARD_TIERS.find((t) => t.tier === tier) ?? GIFT_REWARD_TIERS[0]!;
}

export type LiveGiftAnnouncement = {
  id: string;
  giftTier: TikTokGiftTier;
  giftLabel: string;
  giftEmoji: string;
  viewerHandle: string;
  code: string;
  rewardsSummary: string;
  isGlobal: boolean;
  createdAt: string;
  createdBy: string;
};

export type LiveRewardCode = {
  code: string;
  giftTier: TikTokGiftTier;
  giftLabel: string;
  giftEmoji: string;
  viewerHandle: string;
  isGlobal: boolean;
  maxUses: number;
  uses: number;
  coins: number;
  bannerId: string | null;
  frameId: string | null;
  rank: string | null;
  division: string | null;
  createdAt: string;
  createdBy: string;
};

export type LiveRedeemResult = {
  code: string;
  giftLabel: string;
  giftEmoji: string;
  coins: number;
  deliveredItems: string[];
  rank: string | null;
  division: string | null;
  isGlobal: boolean;
};

function generateUniqueGiftCode(tier: TikTokGiftTier): string {
  const existing = new Set(readLiveRewardCodes().map((c) => c.code));
  const prefix = tier === "galaxia" ? "GALAXIA" : tier === "moedas100" ? "MOEDAS100" : "ROSQUINHA";
  const year = new Date().getFullYear();
  if (tier === "galaxia" && !existing.has(`GALAXIA-VIP${year}`)) {
    return `GALAXIA-VIP${year}`;
  }
  for (let i = 0; i < 12; i++) {
    const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
    const candidate = `${prefix}-${suffix}`;
    if (!existing.has(candidate)) return candidate;
  }
  return `${prefix}-${Date.now().toString(36).toUpperCase().slice(-5)}`;
}

export function readLiveGiftAnnouncements(): LiveGiftAnnouncement[] {
  return readJson<LiveGiftAnnouncement[]>(LIVE_ANNOUNCEMENTS_KEY, []);
}

export function readLiveRewardCodes(): LiveRewardCode[] {
  return readJson<LiveRewardCode[]>(LIVE_REWARD_CODES_KEY, []);
}

export function readDismissedGiftIds(): string[] {
  return readJson<string[]>(DISMISSED_GIFT_KEY, []);
}

export function dismissGiftAnnouncement(id: string): string[] {
  const next = Array.from(new Set([...readDismissedGiftIds(), id])).slice(-40);
  writeJson(DISMISSED_GIFT_KEY, next);
  notifyAll();
  return next;
}

/**
 * Registra um presente recebido na live do TikTok:
 * 1) Dispara banner animado "NOVO PRESENTE RECEBIDO!" no topo do app para todos.
 * 2) Gera automaticamente um código único resgatável com os prêmios da categoria.
 */
export async function registerTikTokGiftAndCode(params: {
  giftTier: TikTokGiftTier;
  viewerHandle: string;
  customCode?: string;
  rank?: string | null;
  division?: string | null;
  coins?: number;
  createdBy: string;
  createdByUserId: string;
}): Promise<{ announcement: LiveGiftAnnouncement; rewardCode: LiveRewardCode }> {
  const tierDef = getGiftTierDef(params.giftTier);
  const cleanHandle = params.viewerHandle.trim().replace(/^@+/, "").slice(0, 40);
  if (!cleanHandle) {
    throw new Error("Digite o @ do espectador que enviou o presente.");
  }

  const rawCustom = (params.customCode ?? "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, "")
    .slice(0, 24);
  const code = rawCustom.length >= 4 ? rawCustom : generateUniqueGiftCode(params.giftTier);

  const coins = Math.max(0, Math.floor(params.coins ?? tierDef.defaultCoins));
  const rank = tierDef.grantsRank && params.rank?.trim() ? params.rank.trim() : null;
  const division =
    tierDef.grantsDivision && params.division?.trim() ? params.division.trim() : null;
  const maxUses = tierDef.isGlobalCode ? 500 : 1;

  const summaryParts = [
    `Kit (${tierDef.shortTag})`,
    coins > 0 ? `+${coins.toLocaleString("pt-BR")} coins` : null,
    rank ? `Patente: ${rank}` : null,
    division ? `Divisão: ${divisionInfo(division).short}` : null,
  ].filter(Boolean);
  const rewardsSummary = summaryParts.join(" · ");

  const rewardCode: LiveRewardCode = {
    code,
    giftTier: params.giftTier,
    giftLabel: tierDef.label,
    giftEmoji: tierDef.emoji,
    viewerHandle: cleanHandle,
    isGlobal: tierDef.isGlobalCode,
    maxUses,
    uses: 0,
    coins,
    bannerId: tierDef.kitBannerId,
    frameId: tierDef.kitFrameId,
    rank,
    division,
    createdAt: new Date().toISOString(),
    createdBy: params.createdBy,
  };

  const existingCodes = readLiveRewardCodes().filter((c) => c.code !== code);
  writeJson(LIVE_REWARD_CODES_KEY, [rewardCode, ...existingCodes].slice(0, 60));

  const announcement: LiveGiftAnnouncement = {
    id: makeId("gift_ann"),
    giftTier: params.giftTier,
    giftLabel: tierDef.label,
    giftEmoji: tierDef.emoji,
    viewerHandle: cleanHandle,
    code,
    rewardsSummary,
    isGlobal: tierDef.isGlobalCode,
    createdAt: new Date().toISOString(),
    createdBy: params.createdBy,
  };

  const existingAnn = readLiveGiftAnnouncements();
  writeJson(LIVE_ANNOUNCEMENTS_KEY, [announcement, ...existingAnn].slice(0, 20));

  // Best-effort: também publica no promo_codes global para aparecer na listagem do Admin.
  try {
    await supabase.from("promo_codes").insert({
      code,
      reward_kind: "coins",
      coins: Math.max(1, coins),
      max_uses: maxUses,
      created_by: params.createdByUserId,
    });
  } catch {
    // Se já existir ou estiver offline, o código continua resgatável pela Central de Lives.
  }

  // Publica também uma mensagem de destaque no chat da Live.
  appendLiveChatMessage({
    userId: params.createdByUserId,
    nick: params.createdBy,
    displayName: params.createdBy,
    rank: "Creator",
    isCreator: true,
    kind: "system",
    text: `🎉 NOVO PRESENTE RECEBIDO! @${cleanHandle} enviou ${tierDef.emoji} ${tierDef.label}! Código: ${code} (${rewardsSummary}).`,
    giftEmoji: tierDef.emoji,
    giftName: tierDef.label,
  });

  broadcastChange();
  return { announcement, rewardCode };
}

/**
 * Resgata um código gerado pela Central de Lives / Presentes TikTok.
 * Retorna `null` se o código não for um código de presente (permitindo fallback para `redeem_code`).
 */
export async function tryRedeemLiveGiftCode(
  rawCode: string,
  userId: string,
): Promise<LiveRedeemResult | null> {
  const cleanCode = rawCode.trim().toUpperCase();
  const codes = readLiveRewardCodes();
  const idx = codes.findIndex((c) => c.code === cleanCode);
  if (idx === -1) return null;

  const target = codes[idx]!;
  const claims = readJson<Record<string, string[]>>(LIVE_REWARD_CLAIMS_KEY, {});
  const userClaims = Array.isArray(claims[userId]) ? claims[userId] : [];
  if (userClaims.includes(cleanCode)) {
    throw new Error("Você já resgatou este código de presente.");
  }
  if (target.uses >= target.maxUses) {
    throw new Error("Este código de presente já atingiu o limite de usos.");
  }

  // Atualiza contagem de usos e marca como resgatado pelo usuário.
  codes[idx] = { ...target, uses: target.uses + 1 };
  writeJson(LIVE_REWARD_CODES_KEY, codes);
  claims[userId] = [...userClaims, cleanCode];
  writeJson(LIVE_REWARD_CLAIMS_KEY, claims);

  const deliveredItems: string[] = [];
  if (target.bannerId) deliveredItems.push(target.bannerId);
  if (target.frameId) deliveredItems.push(target.frameId);
  if (deliveredItems.length > 0) {
    addLiveRewardInventory(userId, deliveredItems);
  }

  if (target.coins > 0) {
    addLocalCoinDelta(userId, target.coins);
  }

  // Tenta sincronizar itens/moedas/patente/divisão no perfil Supabase (quando permitido).
  try {
    const { data: profileRow } = await supabase
      .from("profiles")
      .select("coins, extra_data, rank, division")
      .eq("id", userId)
      .maybeSingle();

    if (profileRow) {
      const extraRecord = parseExtraData(profileRow.extra_data) as Record<string, unknown>;
      const rawOwned = extraRecord["owned_items"];
      const ownedItems = Array.isArray(rawOwned)
        ? rawOwned.filter((item): item is string => typeof item === "string")
        : [];
      if (target.bannerId && !ownedItems.includes(target.bannerId)) {
        ownedItems.push(target.bannerId);
      }
      if (target.frameId && !ownedItems.includes(target.frameId)) {
        ownedItems.push(target.frameId);
      }
      const patch: TablesUpdate<"profiles"> = {
        extra_data: {
          ...extraRecord,
          owned_items: ownedItems,
        } as unknown as NonNullable<Json>,
      };
      if (target.coins > 0) {
        patch.coins = Number(profileRow.coins ?? 0) + target.coins;
      }
      if (target.rank) patch.rank = target.rank;
      if (target.division) patch.division = target.division;
      await supabase.from("profiles").update(patch).eq("id", userId);
    }
  } catch {
    // Em RLS estrito, os itens ficam salvos no inventário local de recompensas da live.
  }

  broadcastChange();
  return {
    code: target.code,
    giftLabel: target.giftLabel,
    giftEmoji: target.giftEmoji,
    coins: target.coins,
    deliveredItems,
    rank: target.rank,
    division: target.division,
    isGlobal: target.isGlobal,
  };
}

export function useLiveGiftAnnouncements() {
  const [announcements, setAnnouncements] = useState<LiveGiftAnnouncement[]>(() =>
    readLiveGiftAnnouncements(),
  );
  const [rewardCodes, setRewardCodes] = useState<LiveRewardCode[]>(() => readLiveRewardCodes());
  useEffect(() => {
    const sync = () => {
      setAnnouncements(readLiveGiftAnnouncements());
      setRewardCodes(readLiveRewardCodes());
    };
    sync();
    return subscribeLiveHub(sync);
  }, []);
  return { announcements, rewardCodes };
}
