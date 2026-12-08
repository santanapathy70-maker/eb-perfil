import type { TrainingStatus } from "./ranks";

export type VipTier = "vip_14" | "vip_19";

export type SlotExtraConfig = {
  slot: number;
  rank: string;
  division: string | null;
  banner?: string | null;
  tag?: string | null;
  title?: string | null;
  nick_effect?: string | null;
  special_division?: string | null;
};

export type PlayerWarning = {
  id: string;
  reason: string;
  authorNick: string;
  createdAt: string;
};

export type NickPaletteMode =
  "solid" | "gradient" | "creator_prismatic_letters" | "creator_prismatic_wave";

export type CustomNickPalette = {
  mode: NickPaletteMode;
  color1: string;
  color2: string;
  glow: boolean;
  pulse: boolean;
  letterColors: string[];
};

export type CustomSystemIconName =
  | "wind"
  | "compass"
  | "crosshair"
  | "shield"
  | "plane"
  | "truck"
  | "radar"
  | "swords"
  | "book_open"
  | "trophy"
  | "flag"
  | "anchor"
  | "flame"
  | "target"
  | "award"
  | "zap";

export type CustomSystemLevel = {
  level: number;
  title: string;
  minCount: number;
  perk: string;
};

export type CustomSystemMission = {
  id: string;
  title: string;
  targetCount: number;
  rewardLabel: string;
};

export type CustomSystemDefinition = {
  id: string;
  slug: string;
  title: string;
  shortTitle: string;
  themeKey: string;
  description: string;
  sourcePrompt: string;
  iconName: CustomSystemIconName;
  accentHex: string;
  counterLabel: string;
  counterUnit: string;
  actionLabel: string;
  secondaryActionLabel: string;
  badgeName: string;
  badgeAwardAtCount: number;
  levels: CustomSystemLevel[];
  missions: CustomSystemMission[];
  rules: string[];
  createdById: string;
  createdByNick: string;
  createdAt: string;
  updatedAt: string;
};

export type PlayerSystemProgress = {
  count: number;
  secondaryCount: number;
  completedMissionIds: string[];
  unlockedBadge: boolean;
  lastActionAt: string | null;
  logHistory: Array<{ action: string; at: string }>;
};

export type PlayerMissionsState = {
  oneTimeClaimed: string[];
  dailyClaimed: Record<string, string[]>;
  dailyCheckinDates: string[];
  visitedTaf: boolean;
  consultedAiDates: string[];
  attendedTrainingDates: string[];
  configuredSlot?: boolean;
};

export type ExtraProfileData = {
  last_seen?: string;
  training_status?: TrainingStatus;
  max_slots?: number;
  active_slot?: number;
  slots?: SlotExtraConfig[];
  slot1_banner?: string | null;
  slot1_tag?: string | null;
  slot1_title?: string | null;
  slot1_nick_effect?: string | null;
  slot1_special_division?: string | null;
  medals?: string[];
  vip_tier?: VipTier | null;
  vip_activated_at?: string | null;
  vip_expires_at?: string | null;
  vip_cdp_reset_used?: boolean;
  equipped_banner?: string | null;
  equipped_nick_effect?: string | null;
  equipped_special_division?: string | null;
  nick_palette?: CustomNickPalette | null;
  previous_base_rank?: string | null;
  muted_until?: string | null;
  banned_until?: string | null;
  ban_reason?: string | null;
  warnings?: PlayerWarning[];
  studio_access?: boolean;
  system_progress?: Record<string, PlayerSystemProgress>;
  missions?: PlayerMissionsState;
};

export function parseExtraData(raw: unknown): ExtraProfileData {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  return raw as ExtraProfileData;
}

export function isVipActive(extra: unknown, now = new Date()): boolean {
  const data = parseExtraData(extra);
  if (!data.vip_tier) return false;
  if (!data.vip_expires_at) return true;
  return new Date(data.vip_expires_at).getTime() > now.getTime();
}

export type GlobalAnnouncement = {
  id: string;
  title: string;
  message: string;
  priority: "normal" | "urgent" | "zio";
  authorNick: string;
  authorRank: string;
  createdAt: string;
};

export type EventShopRewardType =
  "rank" | "division" | "frame" | "tag" | "banner" | "skip_cdp" | "extra_slot" | "spins";

export type EventShopItem = {
  id: string;
  title: string;
  description: string;
  priceCoins: number;
  rewardType: EventShopRewardType;
  rewardValue: string;
  createdBy: string;
  createdAt: string;
};

export type TafEvaluationResult = "aprovado" | "pendente" | "reprovado";

export type TafEvaluation = {
  id: string;
  memberId: string;
  memberNick: string;
  evaluatorNick: string;
  result: TafEvaluationResult;
  score: string;
  note: string;
  createdAt: string;
};

export type TafScheduleEntry = {
  id: string;
  day: string;
  title: string;
  requirements: string;
  instructor: string;
  createdAt: string;
};

export type TicketCategory =
  "Dúvidas" | "Erro de Patente/Treino" | "Pagamento VIP/Pix" | "Denúncia de Admin Abuser";

export type TicketStatus = "aberto" | "em_atendimento" | "resolvido";

export type TicketReply = {
  id: string;
  authorId: string;
  authorNick: string;
  isStaff: boolean;
  message: string;
  createdAt: string;
};

export type SupportTicket = {
  id: string;
  userId: string;
  userNick: string;
  category: TicketCategory;
  subject: string;
  message: string;
  proofUrl: string | null;
  status: TicketStatus;
  replies: TicketReply[];
  createdAt: string;
  updatedAt: string;
};

export type CommunityChatMessage = {
  id: string;
  userId: string;
  nick: string;
  rank: string;
  equippedTag: string | null;
  equippedFrame: string | null;
  equippedNickEffect?: string | null;
  nickPalette?: CustomNickPalette | null;
  isCreatorSender?: boolean;
  message: string;
  createdAt: string;
};

export type CommunityEvent = {
  id: string;
  title: string;
  description: string;
  location: string;
  category: string;
  startsAt: string;
  authorNick: string;
  createdAt: string;
};

export type TradeOfferStatus = "open" | "accepted" | "cancelled";

export type TradeOffer = {
  id: string;
  fromUserId: string;
  fromNick: string;
  offerCoins: number;
  offerItemId: string | null;
  requestCoins: number;
  requestItemId: string | null;
  note: string;
  status: TradeOfferStatus;
  acceptedByNick: string | null;
  createdAt: string;
};

export type AuditLogEntry = {
  id: string;
  actorId: string;
  actorNick: string;
  action: string;
  target: string;
  details: string;
  createdAt: string;
};
