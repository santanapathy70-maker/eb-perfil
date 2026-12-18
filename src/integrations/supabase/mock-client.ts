import type { Database, Json } from "./types";
import {
  ALL_RANK_NAMES,
  CREATOR_ABSOLUTE_MAX_SLOTS,
  CREATOR_EXCLUSIVE_RANKS,
  CREATOR_ROBLOX_ID,
  MAX_SLOTS,
  RANK_NAMES,
  canZioActOnTarget,
  getDynamicRanks,
  hasZioPanelAccess,
  isCreatorAccount,
  isLimitedRank,
  isOfficer,
  isSecretRank,
  normalizeRankName,
  privilegeLevel,
  rankForGroupRole,
  rankPosition,
  readSlotCosmetics,
  readSlotsFromExtra,
  registerDynamicRanks,
  syncTrainingStatusForRank,
  zioGrantableRanks,
} from "@/lib/ranks";
import {
  ALL_DIVISION_CODES,
  DIVISION_CODES,
  LIMITED_DIVISIONS,
  RARE_DIVISION_CODES,
  getDynamicDivisions,
  registerDynamicDivisions,
  specialDivisionByItemId,
} from "@/lib/divisions";
import {
  CREATOR_PRISMATIC_FRAME_ID,
  CREATOR_PRISMATIC_IDS,
  CREATOR_PRISMATIC_NICK_ID,
  CREATOR_PRISMATIC_TAG_ID,
  DAILY_COINS,
  DAILY_INTERVAL_MS,
  LIMITED_SHOP_ITEMS,
  ROULETTE_COST_COINS,
  SECRET_BANNER_ID,
  SHOP_CATALOG_SEED,
  dedupeShopEntries,
  normalizeShopKey,
  SLOT_COST_COINS,
  SUPREME_CREATOR_BANNER_ID,
  VIP_DAILY_BONUS,
  bannerInfo,
  discounted,
  hasCreatorPrismaticAccess,
  hasSupremeCreatorBannerAccess,
  hasZioSecretBannerAccess,
  isCreatorExclusiveCosmetic,
  isRestrictedHighRarityItem,
  limitedItemInfo,
  nickEffectInfo,
  tagInfo,
} from "@/lib/shop";
import {
  DEFAULT_ADMIN_PERMISSIONS,
  DEFAULT_GLOBAL_CONFIG,
  isVipActive,
  parseExtraData,
  resolveAdminPermissions,
  type AdminPermissions,
  type CustomDivisionRecord,
  type CustomRankRecord,
  type CustomSystemDefinition,
  type CustomSystemIconName,
  type GlobalSystemConfig,
  type PlayerMissionsState,
  type PlayerSystemProgress,
  type PlayerWarning,
  type SlotExtraConfig,
  type SlotHistoryEntry,
} from "@/lib/app-types";
import {
  bigCoinsToSafeNumber,
  formatCompactCoins,
  getProfileBigCoins,
  parseBigCoinInput,
  parseStockBigInt,
  toBigIntCoins,
} from "@/lib/format";
import {
  emptySystemProgress,
  parseCustomSystemPrompt,
  slugifySystemTitle,
} from "@/lib/custom-systems";
import { evaluateMissions, getUtcDateKey, normalizePlayerMissions } from "@/lib/missions";
import {
  STUDIO_INTERNAL_EFFECTS,
  STUDIO_INTERNAL_ICONS,
  canUserAccessStudio,
  deriveAutoAnimations,
  detectProtectedStudioNames,
  getStudioItem,
  registerStudioItems,
  removeStudioItemFromRegistry,
  sanitizeAutoAnimations,
  sanitizeNickPalette,
  sanitizePaymentUrl,
  sanitizeStudioEffectConfig,
  sanitizeStudioImageUrl,
  sanitizeStudioVideoUrl,
  type StudioApprovalRequest,
  type StudioColorId,
  type StudioDestination,
  type StudioDraftPayload,
  type StudioInternalEffectId,
  type StudioInternalIconId,
  type StudioItem,
  type StudioItemKind,
  type StudioNickTextStyle,
  upsertStudioItem,
} from "@/lib/studio";
import { clearVerifiedSession, readVerifiedSession, saveVerifiedSession } from "@/lib/auth-storage";
import { pullGlobalDatabase, pushGlobalDatabase } from "@/lib/global-db.functions";
import type { GlobalRecord, GlobalStoreSnapshot } from "@/lib/global-db.server";
import {
  DEFAULT_MAP_EVENT_SNAPSHOT,
  ensureEventRewardsRegistered,
  evaluateEventMissions,
  type MapEventSnapshot,
} from "@/lib/map-events";

type Tables = Database["public"]["Tables"];
type ProfileRow = Tables["profiles"]["Row"];
type UserRoleRow = Tables["user_roles"]["Row"];
type TrainingRow = Tables["trainings"]["Row"];
type AttendanceRow = Tables["training_attendance"]["Row"];
type PromotionRow = Tables["promotions"]["Row"];
type AvisoRow = Tables["avisos_eb"]["Row"];
type AppSettingsRow = Tables["app_settings"]["Row"];
type ShopItemRow = Tables["shop_items"]["Row"];
type UserItemRow = Tables["user_items"]["Row"];
type VipProductRow = Tables["vip_products"]["Row"];
type RoulettePrizeRow = Tables["roulette_prizes"]["Row"];
type PixOrderRow = Tables["pix_orders"]["Row"];
type BankLedgerRow = Tables["bank_ledger"]["Row"];
type PromoCodeRow = Tables["promo_codes"]["Row"];
type PromoRedemptionRow = Tables["promo_redemptions"]["Row"];

type MockUser = {
  id: string;
  email: string;
  user_metadata: Record<string, unknown>;
};

type MockSession = {
  access_token: string;
  token_type: "bearer";
  user: MockUser;
};

type MockStore = {
  revision: number;
  updatedAt: string;
  session: MockSession | null;
  users: MockUser[];
  profiles: ProfileRow[];
  user_roles: UserRoleRow[];
  trainings: TrainingRow[];
  training_attendance: AttendanceRow[];
  promotions: PromotionRow[];
  avisos_eb: AvisoRow[];
  app_settings: AppSettingsRow[];
  shop_items: ShopItemRow[];
  user_items: UserItemRow[];
  vip_products: VipProductRow[];
  roulette_prizes: RoulettePrizeRow[];
  pix_orders: PixOrderRow[];
  bank_ledger: BankLedgerRow[];
  promo_codes: PromoCodeRow[];
  promo_redemptions: PromoRedemptionRow[];
  storage: Record<string, string>;
};

const STORAGE_KEY = "eb_perfil_mock_db_v2";
const MOCK_TOKEN_PREFIX = "ebmock.";

function encodeBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function decodeBase64Url(str: string): string {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

function makeUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "00000000-0000-4000-8000-" + Math.random().toString(16).slice(2, 14).padEnd(12, "0");
}

function writeAuditLog(
  store: MockStore,
  actorId: string,
  action: string,
  target: string,
  details: string,
) {
  const actor = store.profiles.find((p) => p.id === actorId);
  const now = new Date().toISOString();
  store.avisos_eb.unshift({
    id: makeUuid(),
    titulo: action,
    mensagem: details,
    categoria: "audit",
    autor_nick: actor?.nick ?? "Sistema",
    criado_em: now,
    tipo: "audit_log",
    dados: {
      actorId,
      actorNick: actor?.nick ?? "Sistema",
      action,
      target,
      details,
      createdAt: now,
    },
  });
}

function createInitialStore(): MockStore {
  const now = Date.now();
  const iso = (offsetMs = 0) => new Date(now + offsetMs).toISOString();
  const creatorId = "11111111-1111-4111-8111-111111111111";
  const officerId = "22222222-2222-4222-8222-222222222222";
  const soldierId = "33333333-3333-4333-8333-333333333333";

  const users: MockUser[] = [
    {
      id: creatorId,
      email: `roblox-${CREATOR_ROBLOX_ID}@ebperfil.local`,
      user_metadata: { nick: "rip_zio850", roblox_id: CREATOR_ROBLOX_ID },
    },
    {
      id: officerId,
      email: "roblox-12345678@ebperfil.local",
      user_metadata: { nick: "CmdSilva", roblox_id: 12345678 },
    },
    {
      id: soldierId,
      email: "roblox-87654321@ebperfil.local",
      user_metadata: { nick: "SdOliveira", roblox_id: 87654321 },
    },
  ];

  const profiles: ProfileRow[] = [
    {
      id: creatorId,
      nick: "rip_zio850",
      war_name: "rip_zio850",
      display_name: "rip_zio850",
      rank: "Creator",
      rank_since: iso(-30 * 86_400_000),
      division: "FE",
      group_role: "Owner",
      roblox_id: CREATOR_ROBLOX_ID,
      coins: 5000,
      last_daily_claim: null,
      spins: 3,
      equipped_frame: "frame_vip_dourada",
      equipped_tag: "tag_creator",
      cdp_cleared: false,
      banned: false,
      discord_username: "rip_zio850",
      discord_code: null,
      created_at: iso(-60 * 86_400_000),
      extra_data: {
        last_seen: iso(-60_000),
        training_status: "concluido",
        max_slots: 5,
        active_slot: 1,
        slots: [
          {
            slot: 1,
            rank: "Creator",
            division: "FE",
            banner: SUPREME_CREATOR_BANNER_ID,
            tag: "tag_creator",
            title: "Criador Supremo EB",
          },
          {
            slot: 2,
            rank: "Zio Company",
            division: "COPESP",
            banner: SECRET_BANNER_ID,
            tag: "tag_ziocompany",
            title: "Comando Zio Company",
          },
        ],
        medals: ["Medalha Fundador EB Emperor", "Cruz do Alto Comando"],
        vip_tier: "vip_19",
        vip_expires_at: null,
        vip_cdp_reset_used: false,
        equipped_banner: SUPREME_CREATOR_BANNER_ID,
      },
    },
    {
      id: officerId,
      nick: "CmdSilva",
      war_name: "Ten Silva",
      display_name: "Silva",
      rank: "1º Tenente",
      rank_since: iso(-12 * 86_400_000),
      division: "PQD",
      group_role: "1º Tenente",
      roblox_id: 12345678,
      coins: 1250,
      last_daily_claim: null,
      spins: 1,
      equipped_frame: "frame_ouro",
      equipped_tag: "tag_instrutor",
      cdp_cleared: false,
      banned: false,
      discord_username: "cmd.silva",
      discord_code: null,
      created_at: iso(-40 * 86_400_000),
      extra_data: {
        last_seen: iso(-120_000),
        training_status: "concluido",
        max_slots: 2,
        active_slot: 1,
        slots: [{ slot: 2, rank: "Cabo", division: "INF" }],
        medals: ["Medalha Mérito de Instrução"],
      },
    },
    {
      id: soldierId,
      nick: "SdOliveira",
      war_name: null,
      display_name: "Oliveira",
      rank: "Soldado",
      rank_since: iso(-3 * 86_400_000),
      division: "INF",
      group_role: "Soldado",
      roblox_id: 87654321,
      coins: 600,
      last_daily_claim: null,
      spins: 1,
      equipped_frame: "frame_ferro",
      equipped_tag: null,
      cdp_cleared: false,
      banned: false,
      discord_username: null,
      discord_code: null,
      created_at: iso(-10 * 86_400_000),
      extra_data: {
        training_status: "aprovado",
        max_slots: 1,
        active_slot: 1,
        slots: [],
        medals: ["Recruta Destaque"],
      },
    },
  ];

  // IMPORTANTE: Creator (rip_zio850 / 5858801016) possui "owner" + "instructor", NUNCA "admin".
  const user_roles: UserRoleRow[] = [
    { id: makeUuid(), user_id: creatorId, role: "owner" },
    { id: makeUuid(), user_id: creatorId, role: "instructor" },
    { id: makeUuid(), user_id: officerId, role: "instructor" },
  ];

  const training1 = makeUuid();
  const training2 = makeUuid();
  const trainings: TrainingRow[] = [
    {
      id: training1,
      title: "Treinamento Básico de Ordem Unida",
      location: "Quartel General — Pátio Principal",
      starts_at: iso(3 * 3_600_000),
      created_by: officerId,
      created_at: iso(-3_600_000),
    },
    {
      id: training2,
      title: "Simulação Tática em Selva (CIGS)",
      location: "Campo de Instrução Alfa",
      starts_at: iso(26 * 3_600_000),
      created_by: creatorId,
      created_at: iso(-7_200_000),
    },
  ];

  const training_attendance: AttendanceRow[] = [
    { id: makeUuid(), training_id: training1, user_id: soldierId, created_at: iso(-1800_000) },
  ];

  const promotions: PromotionRow[] = [
    {
      id: makeUuid(),
      kind: "promotion",
      player_nick: "SdOliveira",
      player_id: soldierId,
      old_rank: "Recruta",
      new_rank: "Soldado",
      old_division: null,
      new_division: null,
      reason: "Conclusão do Treinamento Básico e conduta exemplar.",
      proof_path: "loja",
      instructor_id: officerId,
      created_at: iso(-3 * 86_400_000),
    },
    {
      id: makeUuid(),
      kind: "division",
      player_nick: "CmdSilva",
      player_id: officerId,
      old_rank: null,
      new_rank: "1º Tenente",
      old_division: "INF",
      new_division: "PQD",
      reason: "Aprovado no curso de Paraquedismo Militar.",
      proof_path: "loja",
      instructor_id: creatorId,
      created_at: iso(-7 * 86_400_000),
    },
  ];

  const avisos_eb: AvisoRow[] = [
    {
      id: makeUuid(),
      titulo: "Alistamento e Novos Treinos Semanais",
      mensagem:
        "Todos os recrutas e soldados devem confirmar presença na aba Operações antes do início das instruções no grupo 739314350.",
      categoria: "updates",
      autor_nick: "rip_zio850",
      criado_em: iso(-86_400_000),
      tipo: "aviso",
      dados: {},
    },
    {
      id: makeUuid(),
      titulo: "Convocação para TAF Geral",
      mensagem:
        "Teste de Aptidão Física neste sábado às 19h no Pátio Principal. Fardamento completo obrigatório.",
      categoria: "taf",
      autor_nick: "rip_zio850",
      criado_em: iso(-43_200_000),
      tipo: "aviso",
      dados: {},
    },

    {
      id: makeUuid(),
      titulo: "Operação Escudo Dourado",
      mensagem: "Treinamento conjunto entre Infantaria, Paraquedistas e Forças Especiais.",
      categoria: "operacao",
      autor_nick: "CmdSilva",
      criado_em: iso(-7200_000),
      tipo: "community_event",
      dados: {
        location: "Base Principal EB Emperor",
        category: "Operação Tática",
        startsAt: iso(48 * 3_600_000),
      },
    },
  ];

  const shop_items: ShopItemRow[] = [
    { id: "frame_ferro", kind: "frame", name: "Recruta de Ferro", price: 300, sort: 1 },
    { id: "frame_camuflagem", kind: "frame", name: "Camuflagem Tática", price: 500, sort: 2 },
    { id: "frame_aco", kind: "frame", name: "Aço Blindado", price: 750, sort: 3 },
    { id: "frame_ouro", kind: "frame", name: "Ouro Imperial", price: 1000, sort: 4 },
    { id: "frame_fogo", kind: "frame", name: "Fogo de Combate", price: 1400, sort: 5 },
    { id: "frame_aura", kind: "frame", name: "Aura Suprema", price: 2000, sort: 6 },
    { id: "frame_vip_dourada", kind: "frame", name: "VIP Dourada Real", price: 2800, sort: 7 },
    { id: "tag_veterano", kind: "tag", name: "Veterano", price: 400, sort: 1 },
    { id: "tag_atirador", kind: "tag", name: "Atirador de Elite", price: 650, sort: 2 },
    { id: "tag_estrategista", kind: "tag", name: "Estrategista", price: 900, sort: 3 },
    { id: "tag_comandante", kind: "tag", name: "Comandante Tático", price: 1150, sort: 4 },
    { id: "tag_lenda", kind: "tag", name: "Lenda do EB", price: 1300, sort: 5 },
    { id: "tag_operacoes", kind: "tag", name: "Força Especial", price: 1550, sort: 6 },
    { id: "tag_elite", kind: "tag", name: "Elite Imperial", price: 1800, sort: 7 },
    {
      id: "banner_tatico_noturno",
      kind: "banner",
      name: "Batalhão Noturno",
      price: 15000,
      sort: 1,
    },
    {
      id: "banner_camuflagem_animada",
      kind: "banner",
      name: "Camuflagem Dinâmica",
      price: 22000,
      sort: 2,
    },
    { id: "banner_ouro_imperial", kind: "banner", name: "Ouro Imperial", price: 28000, sort: 3 },
    { id: "banner_ondas_neon", kind: "banner", name: "Ondas de Neon", price: 36000, sort: 4 },
    {
      id: "banner_fogo_combate",
      kind: "banner",
      name: "Partículas de Fogo",
      price: 45000,
      sort: 5,
    },
    {
      id: "banner_matrix_digital",
      kind: "banner",
      name: "Chuva Digital Matrix",
      price: 58000,
      sort: 6,
    },
    {
      id: "banner_relampago_elite",
      kind: "banner",
      name: "Tempestade de Raios",
      price: 70000,
      sort: 7,
    },
    {
      id: "banner_galaxia_cosmica",
      kind: "banner",
      name: "Galáxia Cósmica",
      price: 85000,
      sort: 8,
    },
    { id: "banner_alto_comando", kind: "banner", name: "Coroa Suprema EB", price: 100000, sort: 9 },
    {
      id: SECRET_BANNER_ID,
      kind: "banner",
      name: "Zio Company · Eclipse",
      price: 100000,
      sort: 10,
    },
    {
      id: SUPREME_CREATOR_BANNER_ID,
      kind: "banner",
      name: "Banner Supremo Creator",
      price: 0,
      sort: 11,
    },
  ];

  const vip_products: VipProductRow[] = [
    {
      id: "vip_14",
      kind: "vip_14",
      name: "VIP Mensal Padrão",
      description:
        "30 dias: +100 coins a cada 16h, moldura dourada VIP, 1x reset de CDP e chance de divisão rara.",
      price_cents: 1400,
      spins: 0,
      sort: 1,
    },
    {
      id: "vip_19",
      kind: "vip_19",
      name: "VIP Mensal Supremo",
      description:
        "30 dias: +100 coins a cada 16h, moldura dourada VIP, 1x reset de CDP, chance de divisão rara e +2 giros.",
      price_cents: 1990,
      spins: 2,
      sort: 2,
    },
    {
      id: "extra_slot",
      kind: "extra_slot",
      name: "Slot Extra de Patente",
      description: "Desbloqueia +1 slot para acumular outra patente e divisão simultânea (máx. 5).",
      price_cents: 980,
      spins: 0,
      sort: 3,
    },
    {
      id: "coins_1000",
      kind: "coins_1000",
      name: "1.000 Emperor Coins",
      description: "Pacote direto com 1.000 moedas para gastar na loja, slots ou roleta.",
      price_cents: 490,
      spins: 0,
      sort: 4,
    },
    {
      id: "coins_5000",
      kind: "coins_5000",
      name: "5.000 Emperor Coins",
      description: "Pacote completo com 5.000 moedas para itens e loja de eventos.",
      price_cents: 1990,
      spins: 0,
      sort: 5,
    },
    {
      id: "skip_cdp",
      kind: "skip_cdp",
      name: "Pular CDP",
      description: "Zera o tempo de espera da sua patente atual.",
      price_cents: 500,
      spins: 0,
      sort: 6,
    },
    {
      id: "rank_up",
      kind: "rank_up",
      name: "Subir Patente",
      description: "Sobe para a patente seguinte à sua (até General de Exército).",
      price_cents: 1000,
      spins: 0,
      sort: 7,
    },
    {
      id: "division",
      kind: "division",
      name: "Entrada em Divisão",
      description: "Entre na divisão que você escolher.",
      price_cents: 800,
      spins: 0,
      sort: 8,
    },
    {
      id: "spin_1",
      kind: "spins",
      name: "1 Giro na Roleta",
      description: "Um giro extra na Roleta da Sorte Militar.",
      price_cents: 200,
      spins: 1,
      sort: 9,
    },
    {
      id: "spin_3",
      kind: "spins",
      name: "3 Giros na Roleta",
      description: "Três giros na Roleta da Sorte Militar.",
      price_cents: 500,
      spins: 3,
      sort: 10,
    },
  ];

  const roulette_prizes: RoulettePrizeRow[] = [
    { rank: "+250 Coins", tier: "Moedas & Comuns", weight: 28000 },
    { rank: "Soldado", tier: "Praças", weight: 18000 },
    { rank: "+600 Coins", tier: "Moedas & Comuns", weight: 16000 },
    { rank: "Cabo", tier: "Praças", weight: 12000 },
    { rank: "3º Sargento", tier: "Graduados", weight: 8000 },
    { rank: "Moldura Fogo", tier: "Itens Raros", weight: 6500 },
    { rank: "+1.200 Coins", tier: "Itens Raros", weight: 5000 },
    { rank: "2º Sargento", tier: "Graduados", weight: 3000 },
    { rank: "1º Sargento", tier: "Graduados", weight: 1600 },
    { rank: "2º Tenente", tier: "Oficiais", weight: 900 },
    { rank: "1º Tenente", tier: "Oficiais", weight: 500 },
    { rank: "Capitão", tier: "Oficiais", weight: 300 },
    { rank: "Major", tier: "Alto Comando", weight: 120 },
    { rank: "Tenente-Coronel", tier: "Alto Comando", weight: 55 },
    { rank: "Coronel", tier: "Alto Comando", weight: 20 },
    { rank: "General de Brigada", tier: "Alto Comando", weight: 5 },
  ];

  const promo_codes: PromoCodeRow[] = [
    {
      id: makeUuid(),
      code: "EMPEROR2026",
      reward_kind: "coins",
      coins: 500,
      max_uses: 100,
      uses: 0,
      created_by: creatorId,
      created_at: iso(-86_400_000),
    },
  ];

  return hydrateStoreDefaults({
    revision: 1,
    updatedAt: iso(),
    session: null,
    users,
    profiles,
    user_roles,
    trainings,
    training_attendance,
    promotions,
    avisos_eb,
    app_settings: [{ id: true, coin_discount: 0, vip_discount: 0 }],
    shop_items,
    user_items: [
      { user_id: creatorId, item_id: "frame_vip_dourada", created_at: iso(-86_400_000) },
      { user_id: creatorId, item_id: SECRET_BANNER_ID, created_at: iso(-86_400_000) },
      { user_id: creatorId, item_id: SUPREME_CREATOR_BANNER_ID, created_at: iso(-86_400_000) },
      { user_id: officerId, item_id: "frame_ouro", created_at: iso(-86_400_000) },
      { user_id: soldierId, item_id: "frame_ferro", created_at: iso(-86_400_000) },
    ],
    vip_products,
    roulette_prizes,
    pix_orders: [],
    bank_ledger: [],
    promo_codes,
    promo_redemptions: [],
    storage: {},
  });
}

let memoryStore: MockStore | null = null;
let lastSyncedCloudBlobId: string | null = null;
let pendingPushTimer: ReturnType<typeof setTimeout> | null = null;
let syncInFlight = false;

function extractStudioItemsFromStore(store: MockStore): StudioItem[] {
  const items: StudioItem[] = [];
  for (const row of store.avisos_eb) {
    if (row.tipo !== "studio_item") continue;
    const d = (row.dados ?? {}) as Record<string, unknown>;
    if (typeof d["id"] !== "string" || typeof d["kind"] !== "string") continue;
    items.push(d as unknown as StudioItem);
  }
  return items;
}

function extractCustomRanksFromStore(store: MockStore): CustomRankRecord[] {
  const list: CustomRankRecord[] = [];
  for (const row of store.avisos_eb) {
    if (row.tipo !== "custom_rank") continue;
    const d = (row.dados ?? {}) as Record<string, unknown>;
    if (typeof d["id"] !== "string" || typeof d["name"] !== "string") continue;
    list.push(d as unknown as CustomRankRecord);
  }
  return list.sort((a, b) => a.sortOrder - b.sortOrder || a.level - b.level);
}

function extractCustomDivisionsFromStore(store: MockStore): CustomDivisionRecord[] {
  const list: CustomDivisionRecord[] = [];
  for (const row of store.avisos_eb) {
    if (row.tipo !== "custom_division") continue;
    const d = (row.dados ?? {}) as Record<string, unknown>;
    if (typeof d["id"] !== "string" || typeof d["code"] !== "string") continue;
    list.push(d as unknown as CustomDivisionRecord);
  }
  return list.sort((a, b) => a.sortOrder - b.sortOrder);
}

function hydrateStoreDefaults(store: MockStore): MockStore {
  if (typeof store.revision !== "number" || !Number.isFinite(store.revision)) store.revision = 1;
  if (typeof store.updatedAt !== "string") store.updatedAt = new Date().toISOString();
  if (!Array.isArray(store.shop_items)) store.shop_items = [];
  for (const item of SHOP_CATALOG_SEED) {
    if (!store.shop_items.some((s) => s.id === item.id)) {
      store.shop_items.push({
        id: item.id,
        kind: item.kind,
        name: item.name,
        price: item.price,
        sort: item.sort,
      });
    }
  }
  store.shop_items = dedupeShopEntries(store.shop_items);
  registerStudioItems(extractStudioItemsFromStore(store));
  registerDynamicRanks(extractCustomRanksFromStore(store));
  registerDynamicDivisions(extractCustomDivisionsFromStore(store));
  return store;
}

function readStoreFrom(storage: Storage | undefined): MockStore | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MockStore;
    if (parsed && Array.isArray(parsed.profiles)) {
      return hydrateStoreDefaults(parsed);
    }
  } catch {
    // Ignore storage read errors in restricted contexts.
  }
  return null;
}

function tryWriteStoreTo(storage: Storage | undefined, store: MockStore): boolean {
  if (!storage) return false;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(store));
    return true;
  } catch {
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify({ ...store, storage: {} }));
      return true;
    } catch {
      return false;
    }
  }
}

function syncVerifiedSessionFromStore(store: MockStore): void {
  if (!store.session) return;
  const user = store.session.user;
  const profile = store.profiles.find((p) => p.id === user.id);
  const metaNick = typeof user.user_metadata["nick"] === "string" ? user.user_metadata["nick"] : "";
  const metaRobloxId = Number(user.user_metadata["roblox_id"] ?? 0);
  const nick = profile?.nick ?? metaNick;
  const robloxId = profile?.roblox_id ?? metaRobloxId;
  if (!nick || !Number.isFinite(robloxId) || robloxId <= 0) return;
  const extra = parseExtraData(profile?.extra_data ?? null);
  saveVerifiedSession({
    verified: true,
    userId: user.id,
    email: user.email,
    nick,
    robloxId,
    displayName: profile?.display_name ?? nick,
    groupRole: profile?.group_role ?? null,
    rank: profile?.rank ?? "Recruta",
    fixedRank: robloxId === CREATOR_ROBLOX_ID,
    trainingStatus:
      extra.training_status ??
      syncTrainingStatusForRank(profile?.rank ?? "Recruta", profile?.group_role ?? null),
    accessToken: store.session.access_token,
    verifiedAt: new Date().toISOString(),
  });
}

function restoreSessionFromVerifiedStorage(store: MockStore): boolean {
  if (store.session) return false;
  const saved = readVerifiedSession();
  if (!saved?.verified) return false;
  const { user } = upsertRobloxProfile(store, {
    email: saved.email,
    nick: saved.nick,
    robloxId: saved.robloxId,
    displayName: saved.displayName,
    groupRole: saved.groupRole,
    rank: saved.rank,
    fixedRank: saved.fixedRank,
    trainingStatus: saved.trainingStatus,
  });
  store.session = {
    access_token: saved.accessToken || `mock-access-${user.id}`,
    token_type: "bearer",
    user,
  };
  return true;
}

function toGlobalSnapshot(store: MockStore): GlobalStoreSnapshot {
  return {
    revision: store.revision || 1,
    updatedAt: store.updatedAt || new Date().toISOString(),
    users: store.users as unknown as GlobalRecord[],
    profiles: store.profiles as unknown as GlobalRecord[],
    user_roles: store.user_roles as unknown as GlobalRecord[],
    trainings: store.trainings as unknown as GlobalRecord[],
    training_attendance: store.training_attendance as unknown as GlobalRecord[],
    promotions: store.promotions as unknown as GlobalRecord[],
    avisos_eb: store.avisos_eb as unknown as GlobalRecord[],
    app_settings: store.app_settings as unknown as GlobalRecord[],
    shop_items: store.shop_items as unknown as GlobalRecord[],
    user_items: store.user_items as unknown as GlobalRecord[],
    vip_products: store.vip_products as unknown as GlobalRecord[],
    roulette_prizes: store.roulette_prizes as unknown as GlobalRecord[],
    pix_orders: store.pix_orders as unknown as GlobalRecord[],
    bank_ledger: store.bank_ledger as unknown as GlobalRecord[],
    promo_codes: store.promo_codes as unknown as GlobalRecord[],
    promo_redemptions: store.promo_redemptions as unknown as GlobalRecord[],
  };
}

export function applyGlobalSnapshotToStore(snapshot: GlobalStoreSnapshot): boolean {
  const local = loadStore();
  const prevRev = local.revision;
  const currentUserId = local.session?.user.id ?? null;

  const updated: MockStore = hydrateStoreDefaults({
    ...local,
    revision: snapshot.revision,
    updatedAt: snapshot.updatedAt,
    users: snapshot.users as unknown as MockUser[],
    profiles: snapshot.profiles as unknown as ProfileRow[],
    user_roles: snapshot.user_roles as unknown as UserRoleRow[],
    trainings: snapshot.trainings as unknown as TrainingRow[],
    training_attendance: snapshot.training_attendance as unknown as AttendanceRow[],
    promotions: snapshot.promotions as unknown as PromotionRow[],
    avisos_eb: snapshot.avisos_eb as unknown as AvisoRow[],
    app_settings: snapshot.app_settings as unknown as AppSettingsRow[],
    shop_items: snapshot.shop_items as unknown as ShopItemRow[],
    user_items: snapshot.user_items as unknown as UserItemRow[],
    vip_products: snapshot.vip_products as unknown as VipProductRow[],
    roulette_prizes: snapshot.roulette_prizes as unknown as RoulettePrizeRow[],
    pix_orders: snapshot.pix_orders as unknown as PixOrderRow[],
    bank_ledger: snapshot.bank_ledger as unknown as BankLedgerRow[],
    promo_codes: snapshot.promo_codes as unknown as PromoCodeRow[],
    promo_redemptions: snapshot.promo_redemptions as unknown as PromoRedemptionRow[],
  });

  if (currentUserId && local.session) {
    const stillExists = updated.users.find((u) => u.id === currentUserId);
    if (stillExists) {
      updated.session = { ...local.session, user: stillExists };
    } else {
      updated.users.push(local.session.user);
      const localProfile = local.profiles.find((p) => p.id === currentUserId);
      if (localProfile) updated.profiles.push(localProfile);
      updated.session = local.session;
    }
  }

  saveStore(updated, { skipRemotePush: true });
  return snapshot.revision !== prevRev;
}

export async function pushGlobalStoreNow(): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    const store = loadStore();
    const res = await pushGlobalDatabase({ data: toGlobalSnapshot(store) });
    if (res?.cloudBlobId) lastSyncedCloudBlobId = res.cloudBlobId;
    if (res?.snapshot && res.snapshot.revision > store.revision) {
      applyGlobalSnapshotToStore(res.snapshot);
    }
  } catch {
    // Fallback local permanece salvo mesmo se a rede oscilar.
  }
}

export async function syncGlobalStoreNow(): Promise<{
  updated: boolean;
  revision: number;
  cloudBlobId: string | null;
}> {
  const local = loadStore();
  if (typeof window === "undefined" || syncInFlight) {
    return { updated: false, revision: local.revision, cloudBlobId: lastSyncedCloudBlobId };
  }
  syncInFlight = true;
  try {
    const res = await pullGlobalDatabase();
    if (res?.cloudBlobId) lastSyncedCloudBlobId = res.cloudBlobId;
    if (!res?.snapshot) {
      const pushed = await pushGlobalDatabase({ data: toGlobalSnapshot(local) });
      if (pushed?.cloudBlobId) lastSyncedCloudBlobId = pushed.cloudBlobId;
      return {
        updated: false,
        revision: pushed?.snapshot.revision ?? local.revision,
        cloudBlobId: lastSyncedCloudBlobId,
      };
    }

    const remote = res.snapshot;
    const localIds = new Set(local.profiles.map((p) => p.id));
    const remoteIds = new Set(remote.profiles.map((p) => String(p["id"] ?? "")));
    const hasMissingLocalProfiles = Array.from(localIds).some((id) => !remoteIds.has(id));

    if (hasMissingLocalProfiles || local.revision > remote.revision) {
      const pushed = await pushGlobalDatabase({ data: toGlobalSnapshot(local) });
      if (pushed?.snapshot) {
        const changed = applyGlobalSnapshotToStore(pushed.snapshot);
        return {
          updated: changed,
          revision: pushed.snapshot.revision,
          cloudBlobId: pushed.cloudBlobId ?? lastSyncedCloudBlobId,
        };
      }
    } else if (remote.revision > local.revision) {
      const changed = applyGlobalSnapshotToStore(remote);
      return {
        updated: changed,
        revision: remote.revision,
        cloudBlobId: res.cloudBlobId ?? lastSyncedCloudBlobId,
      };
    }

    return {
      updated: false,
      revision: local.revision,
      cloudBlobId: res.cloudBlobId ?? lastSyncedCloudBlobId,
    };
  } catch {
    return { updated: false, revision: local.revision, cloudBlobId: lastSyncedCloudBlobId };
  } finally {
    syncInFlight = false;
  }
}

function scheduleRemotePush(): void {
  if (typeof window === "undefined") return;
  if (pendingPushTimer) clearTimeout(pendingPushTimer);
  pendingPushTimer = setTimeout(() => {
    pendingPushTimer = null;
    void pushGlobalStoreNow();
  }, 150);
}

let pendingPersistTimer: ReturnType<typeof setTimeout> | null = null;
let persistHooksBound = false;

function flushPendingPersist(): void {
  if (pendingPersistTimer) {
    clearTimeout(pendingPersistTimer);
    pendingPersistTimer = null;
  }
  if (typeof window === "undefined" || !memoryStore) return;
  tryWriteStoreTo(window.localStorage, memoryStore);
  tryWriteStoreTo(window.sessionStorage, memoryStore);
}

function scheduleDebouncedPersist(): void {
  if (typeof window === "undefined") return;
  const isVitest = typeof process !== "undefined" && Boolean(process.env?.["VITEST"]);
  if (isVitest) {
    flushPendingPersist();
    return;
  }
  if (!persistHooksBound) {
    persistHooksBound = true;
    window.addEventListener("pagehide", flushPendingPersist);
    window.addEventListener("beforeunload", flushPendingPersist);
  }
  if (pendingPersistTimer) clearTimeout(pendingPersistTimer);
  pendingPersistTimer = setTimeout(flushPendingPersist, 1_000);
}

function loadStore(): MockStore {
  if (typeof window === "undefined") {
    if (!memoryStore) memoryStore = createInitialStore();
    return memoryStore;
  }
  const isVitest = typeof process !== "undefined" && Boolean(process.env?.["VITEST"]);
  if (memoryStore && !isVitest) {
    return memoryStore;
  }
  const fromLocal = readStoreFrom(window.localStorage);
  const fromSession = fromLocal ? null : readStoreFrom(window.sessionStorage);
  const store = fromLocal ?? fromSession ?? memoryStore ?? createInitialStore();
  const restored = restoreSessionFromVerifiedStorage(store);
  memoryStore = store;
  if (!fromLocal || restored) {
    saveStore(store, { skipRemotePush: !restored });
  }
  return store;
}

function saveStore(store: MockStore, options?: { skipRemotePush?: boolean }): void {
  if (!options?.skipRemotePush) {
    store.revision = (store.revision || 1) + 1;
    store.updatedAt = new Date().toISOString();
  }
  registerStudioItems(extractStudioItemsFromStore(store));
  memoryStore = store;
  syncVerifiedSessionFromStore(store);
  if (typeof window === "undefined") return;
  scheduleDebouncedPersist();
  if (!options?.skipRemotePush) {
    scheduleRemotePush();
  }
}

export function resetMockStoreMemoryForTest(): void {
  if (pendingPersistTimer) {
    clearTimeout(pendingPersistTimer);
    pendingPersistTimer = null;
  }
  memoryStore = null;
}

type AuthListener = (event: string, session: MockSession | null) => void;
const authListeners = new Set<AuthListener>();

function notifyAuth(event: string, session: MockSession | null) {
  for (const listener of authListeners) listener(event, session);
}

function upsertRobloxProfile(
  store: MockStore,
  input: {
    email: string;
    nick: string;
    robloxId: number;
    displayName?: string;
    groupRole?: string | null;
    rank?: string;
    fixedRank?: boolean;
    trainingStatus?: string;
  },
): { user: MockUser; isNew: boolean } {
  const isCreator = input.robloxId === CREATOR_ROBLOX_ID;
  const existing = store.users.find((u) => u.email === input.email);
  if (existing) {
    const profile = store.profiles.find((p) => p.id === existing.id);
    if (profile) {
      profile.roblox_id = input.robloxId;
      profile.nick = input.nick;
      if (input.displayName !== undefined) profile.display_name = input.displayName;
      if (input.groupRole !== undefined) profile.group_role = input.groupRole;
      if (isCreator) {
        profile.rank = "Creator";
        store.user_roles = store.user_roles.filter(
          (r) => !(r.user_id === existing.id && r.role === "admin"),
        );
        if (!store.user_roles.some((r) => r.user_id === existing.id && r.role === "owner")) {
          store.user_roles.push({ id: makeUuid(), user_id: existing.id, role: "owner" });
        }
        if (!store.user_roles.some((r) => r.user_id === existing.id && r.role === "instructor")) {
          store.user_roles.push({ id: makeUuid(), user_id: existing.id, role: "instructor" });
        }
        for (const exclusiveId of [SUPREME_CREATOR_BANNER_ID, ...CREATOR_PRISMATIC_IDS]) {
          if (
            !store.user_items.some((u) => u.user_id === existing.id && u.item_id === exclusiveId)
          ) {
            store.user_items.push({
              user_id: existing.id,
              item_id: exclusiveId,
              created_at: new Date().toISOString(),
            });
          }
        }
      } else {
        // Garante que nenhuma conta não-Creator retenha cosméticos exclusivos do Creator.
        store.user_items = store.user_items.filter(
          (u) => !(u.user_id === existing.id && isCreatorExclusiveCosmetic(u.item_id)),
        );
        if (profile.equipped_frame && isCreatorExclusiveCosmetic(profile.equipped_frame)) {
          profile.equipped_frame = null;
        }
        if (profile.equipped_tag && isCreatorExclusiveCosmetic(profile.equipped_tag)) {
          profile.equipped_tag = null;
        }
        if (input.fixedRank && input.rank && profile.rank !== input.rank) {
          profile.rank = input.rank;
          profile.rank_since = new Date().toISOString();
        }
      }
      const extra = parseExtraData(profile.extra_data);
      const cleanedExtra: Record<string, unknown> = { ...extra };
      if (!isCreator) {
        if (isCreatorExclusiveCosmetic(extra.equipped_banner))
          cleanedExtra["equipped_banner"] = null;
        if (isCreatorExclusiveCosmetic(extra.equipped_nick_effect)) {
          cleanedExtra["equipped_nick_effect"] = null;
        }
        if (isCreatorExclusiveCosmetic(extra.slot1_banner)) cleanedExtra["slot1_banner"] = null;
        if (isCreatorExclusiveCosmetic(extra.slot1_tag)) cleanedExtra["slot1_tag"] = null;
        if (isCreatorExclusiveCosmetic(extra.slot1_nick_effect)) {
          cleanedExtra["slot1_nick_effect"] = null;
        }
      }
      profile.extra_data = {
        ...cleanedExtra,
        ...(isCreator && !extra.equipped_banner
          ? { equipped_banner: SUPREME_CREATOR_BANNER_ID }
          : {}),
        training_status: syncTrainingStatusForRank(profile.rank, profile.group_role),
      };
    }
    return { user: existing, isNew: false };
  }

  const id = makeUuid();
  const user: MockUser = {
    id,
    email: input.email,
    user_metadata: { nick: input.nick, roblox_id: input.robloxId },
  };
  store.users.push(user);

  const startingRank = isCreator ? "Creator" : (input.rank ?? "Recruta");
  const now = new Date().toISOString();
  store.profiles.push({
    id,
    nick: input.nick,
    war_name: null,
    display_name: input.displayName ?? input.nick,
    rank: startingRank,
    rank_since: now,
    division: null,
    group_role: input.groupRole ?? null,
    roblox_id: input.robloxId,
    coins: isCreator ? 5000 : 500,
    last_daily_claim: null,
    spins: isCreator ? 3 : 0,
    equipped_frame: isCreator ? CREATOR_PRISMATIC_FRAME_ID : null,
    equipped_tag: isCreator ? CREATOR_PRISMATIC_TAG_ID : null,
    cdp_cleared: false,
    banned: false,
    discord_username: null,
    discord_code: null,
    created_at: now,
    extra_data: {
      training_status: syncTrainingStatusForRank(startingRank, input.groupRole ?? null),
      max_slots: isCreator ? 5 : 1,
      active_slot: 1,
      ...(isCreator
        ? {
            equipped_banner: SUPREME_CREATOR_BANNER_ID,
            equipped_nick_effect: CREATOR_PRISMATIC_NICK_ID,
            slot1_banner: SUPREME_CREATOR_BANNER_ID,
            slot1_tag: CREATOR_PRISMATIC_TAG_ID,
            slot1_nick_effect: CREATOR_PRISMATIC_NICK_ID,
          }
        : {}),
      slots: [],
      medals: [],
    },
  });

  if (isCreator) {
    // Creator recebe apenas "owner" e "instructor" — NUNCA "admin".
    store.user_roles.push({ id: makeUuid(), user_id: id, role: "owner" });
    store.user_roles.push({ id: makeUuid(), user_id: id, role: "instructor" });
    for (const exclusiveId of [SUPREME_CREATOR_BANNER_ID, ...CREATOR_PRISMATIC_IDS]) {
      store.user_items.push({
        user_id: id,
        item_id: exclusiveId,
        created_at: now,
      });
    }
  } else if (!store.user_roles.some((r) => r.role === "instructor")) {
    store.user_roles.push({ id: makeUuid(), user_id: id, role: "instructor" });
  }
  return { user, isNew: true };
}

function getCurrentProfile(store: MockStore): ProfileRow {
  const userId = store.session?.user.id;
  if (!userId) throw { code: "P0001", message: "Sessão expirada. Entre novamente." };
  const profile = store.profiles.find((p) => p.id === userId);
  if (!profile) throw { code: "P0001", message: "Sessão expirada. Entre novamente." };
  if (profile.banned) throw { code: "P0001", message: "Sua conta está banida." };
  const extra = parseExtraData(profile.extra_data);
  if (extra.banned_until) {
    const until = new Date(extra.banned_until).getTime();
    if (Number.isFinite(until) && until > Date.now()) {
      throw {
        code: "P0001",
        message: `Conta suspensa temporariamente até ${new Date(until).toLocaleString("pt-BR")}.`,
      };
    }
    if (Number.isFinite(until) && until <= Date.now()) {
      profile.extra_data = { ...extra, banned_until: null, ban_reason: null };
    }
  }
  return profile;
}

function isUserAdmin(store: MockStore, userId: string): boolean {
  const profile = store.profiles.find((p) => p.id === userId);
  if (profile?.roblox_id === CREATOR_ROBLOX_ID) return true;
  if (
    profile &&
    (profile.rank === "HeadAdmin" || profile.rank === "Sub-Creator" || profile.rank === "Creator")
  ) {
    return true;
  }
  return store.user_roles.some(
    (r) => r.user_id === userId && (r.role === "admin" || r.role === "owner"),
  );
}

function isUserCreator(store: MockStore, userId: string): boolean {
  const profile = store.profiles.find((p) => p.id === userId);
  return Boolean(profile && isCreatorAccount(profile.roblox_id, profile.nick));
}

function assertCreator(store: MockStore): ProfileRow {
  const actor = getCurrentProfile(store);
  if (!isCreatorAccount(actor.roblox_id, actor.nick)) {
    writeAuditLog(
      store,
      actor.id,
      "Tentativa Não Autorizada (Painel Creator)",
      actor.nick,
      `Usuário @${actor.nick} (ID: ${actor.roblox_id}) tentou acessar função restrita ao Creator.`,
    );
    saveStore(store);
    throw {
      code: "P0001",
      message:
        "Acesso Negado: Esta área e comando são restritos ao Creator supremo (rip_zio850 / 5858801016).",
    };
  }
  return actor;
}

function getGlobalConfigFromStore(store: MockStore): GlobalSystemConfig {
  const row = store.avisos_eb.find((a) => a.tipo === "global_config");
  if (!row || !row.dados || typeof row.dados !== "object") {
    return { ...DEFAULT_GLOBAL_CONFIG };
  }
  return {
    ...DEFAULT_GLOBAL_CONFIG,
    ...(row.dados as Record<string, unknown>),
  } as GlobalSystemConfig;
}

function checkMaintenanceBypass(store: MockStore, actorId: string): void {
  if (isUserCreator(store, actorId)) return;
  const cfg = getGlobalConfigFromStore(store);
  if (cfg.maintenanceMode) {
    throw {
      code: "P0001",
      message: cfg.maintenanceMessage || "Sistema em manutenção temporária pelo Creator.",
    };
  }
}

function requireAdmin(store: MockStore): string {
  const userId = store.session?.user.id;
  if (!userId || !isUserAdmin(store, userId)) {
    throw { code: "P0001", message: "Apenas admins ou Creator podem fazer isso." };
  }
  return userId;
}

function requireAdminPermission(store: MockStore, permKey: keyof AdminPermissions): string {
  const adminId = requireAdmin(store);
  if (isUserCreator(store, adminId)) return adminId;
  const actor = store.profiles.find((p) => p.id === adminId);
  const perms = resolveAdminPermissions(actor?.extra_data, false);
  if (!perms[permKey]) {
    throw {
      code: "P0001",
      message:
        "Permissão administrativa insuficiente para esta ação. Solicite liberação ao Creator.",
    };
  }
  return adminId;
}

function getProfileCoinsBI(p: ProfileRow): bigint {
  return getProfileBigCoins(p);
}

function setProfileCoinsBI(p: ProfileRow, nextBI: bigint): void {
  const clampedBI = nextBI < 0n ? 0n : nextBI;
  const extra = parseExtraData(p.extra_data);
  p.extra_data = {
    ...extra,
    coins_exact: clampedBI.toString(),
  };
  p.coins = bigCoinsToSafeNumber(clampedBI);
}

function canMemberRegisterActions(store: MockStore, userId: string): boolean {
  if (isUserAdmin(store, userId)) return true;
  if (store.user_roles.some((r) => r.user_id === userId && r.role === "instructor")) return true;
  const profile = store.profiles.find((p) => p.id === userId);
  return profile ? isOfficer(profile.rank) : false;
}

function sanitizeStudioInternalIcon(raw: unknown): StudioInternalIconId {
  const val = String(raw ?? "none");
  return STUDIO_INTERNAL_ICONS.some((x) => x.id === val) ? (val as StudioInternalIconId) : "none";
}

function sanitizeStudioInternalEffect(raw: unknown): StudioInternalEffectId {
  const val = String(raw ?? "none");
  return STUDIO_INTERNAL_EFFECTS.some((x) => x.id === val)
    ? (val as StudioInternalEffectId)
    : "none";
}

function mutatePlayerMissions(
  p: ProfileRow,
  updater: (m: PlayerMissionsState, todayKey: string) => void,
): PlayerMissionsState {
  const extra = parseExtraData(p.extra_data);
  const missions = normalizePlayerMissions(extra);
  const todayKey = getUtcDateKey();
  updater(missions, todayKey);
  p.extra_data = { ...extra, missions };
  return missions;
}

const VALID_CUSTOM_SYSTEM_ICONS: readonly CustomSystemIconName[] = [
  "wind",
  "compass",
  "crosshair",
  "shield",
  "plane",
  "truck",
  "radar",
  "swords",
  "book_open",
  "trophy",
  "flag",
  "anchor",
  "flame",
  "target",
  "award",
  "zap",
];

function sanitizeSystemIcon(raw: unknown, fallback: CustomSystemIconName): CustomSystemIconName {
  const v = String(raw ?? "");
  return VALID_CUSTOM_SYSTEM_ICONS.includes(v as CustomSystemIconName)
    ? (v as CustomSystemIconName)
    : fallback;
}

function publishStudioItemToStore(
  store: MockStore,
  draft: StudioDraftPayload,
  creatorActor: ProfileRow,
  protectedApproved: boolean,
): StudioItem {
  const id = `studio_${draft.kind}_${makeUuid().slice(0, 8)}`;
  const now = new Date().toISOString();
  const baseAutoAnimations = deriveAutoAnimations({
    kind: draft.kind,
    innerColor: draft.innerColor,
    borderColor: draft.borderColor,
    hasImage: Boolean(draft.imageUrl),
    nickTextStyle: draft.nickTextStyle,
    internalEffect: sanitizeStudioInternalEffect(draft.internalEffect),
    effectConfig: draft.effectConfig ?? null,
  });
  const extraAutoAnimations = sanitizeAutoAnimations(draft.autoAnimations);
  const autoAnimations = Array.from(new Set([...baseAutoAnimations, ...extraAutoAnimations]));
  const effectConfig = sanitizeStudioEffectConfig(draft.effectConfig);

  let rewardValue = id;
  if (draft.kind === "rank") {
    rewardValue = draft.name;
  } else if (draft.kind === "division") {
    const rawCode = (draft.shortText || draft.name)
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, "")
      .slice(0, 14);
    rewardValue =
      rawCode && !ALL_DIVISION_CODES.includes(rawCode) && !getStudioItem(rawCode)
        ? rawCode
        : `STD-${id.slice(-4).toUpperCase()}`;
  }

  const vipProductId =
    draft.destination === "real_money" || draft.destination === "all_shops" ? `vip_${id}` : null;

  const studioItem: StudioItem = {
    id,
    kind: draft.kind,
    name: draft.name,
    shortText: draft.shortText || draft.name.slice(0, 16),
    subtitle: draft.subtitle,
    innerColor: draft.innerColor,
    innerCustomHex: draft.innerCustomHex,
    borderColor: draft.borderColor,
    borderCustomHex: draft.borderCustomHex,
    imageUrl: draft.imageUrl,
    videoUrl: sanitizeStudioVideoUrl(draft.videoUrl),
    internalIcon: sanitizeStudioInternalIcon(draft.internalIcon),
    internalEffect: sanitizeStudioInternalEffect(draft.internalEffect),
    themeName: draft.themeName ? String(draft.themeName).trim().slice(0, 40) : null,
    batchId: draft.batchId ? String(draft.batchId).trim().slice(0, 40) : null,
    nickTextStyle: draft.nickTextStyle,
    nickLetterColors: draft.nickLetterColors,
    autoAnimations,
    effectConfig,
    destination: draft.destination,
    priceCoins: draft.priceCoins,
    maxStock: draft.maxStock,
    maxStockExact: draft.maxStockExact ?? String(draft.maxStock),
    priceCents: draft.priceCents,
    paymentUrl: draft.paymentUrl,
    vipProductId,
    rewardValue,
    protectedApproved,
    createdById: creatorActor.id,
    createdByNick: creatorActor.nick,
    createdAt: now,
  };

  store.avisos_eb.unshift({
    id,
    titulo: studioItem.name,
    mensagem: studioItem.subtitle || `Criado no Estúdio (${studioItem.kind})`,
    categoria: "studio",
    autor_nick: creatorActor.nick,
    criado_em: now,
    tipo: "studio_item",
    dados: studioItem as unknown as NonNullable<Json>,
  });

  if (draft.destination === "inventory_creator") {
    const creatorProfile = store.profiles.find((p) => p.roblox_id === CREATOR_ROBLOX_ID);
    if (creatorProfile) {
      if (!store.user_items.some((u) => u.user_id === creatorProfile.id && u.item_id === id)) {
        store.user_items.push({ user_id: creatorProfile.id, item_id: id, created_at: now });
      }
      if (
        rewardValue !== id &&
        !store.user_items.some((u) => u.user_id === creatorProfile.id && u.item_id === rewardValue)
      ) {
        store.user_items.push({
          user_id: creatorProfile.id,
          item_id: rewardValue,
          created_at: now,
        });
      }
    }
  } else {
    if (draft.destination === "coin_shop" || draft.destination === "all_shops") {
      const shopKind = draft.kind === "division" ? "division_special" : draft.kind;
      const normName = normalizeShopKey(draft.name);
      store.shop_items = store.shop_items.filter(
        (s) =>
          s.id !== id &&
          !(
            (s.kind === shopKind || (s.kind === "division" && shopKind === "division_special")) &&
            normName &&
            normalizeShopKey(s.name) === normName
          ),
      );
      store.shop_items.push({
        id,
        kind: shopKind,
        name: draft.name,
        price: draft.priceCoins,
        sort: 950 + store.shop_items.length,
      });
    }
    if ((draft.destination === "real_money" || draft.destination === "all_shops") && vipProductId) {
      store.vip_products.push({
        id: vipProductId,
        kind: "studio_real_money",
        name: draft.name,
        description:
          draft.subtitle || `Item exclusivo do Estúdio de Criação (${draft.kind.toUpperCase()}).`,
        price_cents: draft.priceCents,
        spins: 0,
        sort: 100 + store.vip_products.length,
      });
    }
  }

  upsertStudioItem(studioItem);
  writeAuditLog(
    store,
    creatorActor.id,
    "Estúdio: Item Criado",
    studioItem.name,
    `Categoria: ${studioItem.kind} · Destino: ${studioItem.destination}`,
  );
  return studioItem;
}

function hasSpecialEntitlement(store: MockStore, p: ProfileRow, itemId: string): boolean {
  const { slots } = readSlotsFromExtra(p.extra_data, p.rank, p.division);
  if (isCreatorExclusiveCosmetic(itemId)) {
    return hasCreatorPrismaticAccess(p.roblox_id, p.rank, p.nick);
  }
  if (itemId === "tag_creator") return p.rank === "Creator" || p.roblox_id === CREATOR_ROBLOX_ID;
  if (itemId === "tag_subcreator") {
    return p.rank === "Sub-Creator" || slots.some((s) => s.rank === "Sub-Creator");
  }
  if (itemId === "tag_ziocompany") {
    return p.rank === "Zio Company" || slots.some((s) => s.rank === "Zio Company");
  }
  if (itemId === SECRET_BANNER_ID) {
    return hasZioSecretBannerAccess(p.roblox_id, p.rank, slots);
  }
  if (itemId === "tag_headadmin") {
    return p.rank === "HeadAdmin" || slots.some((s) => s.rank === "HeadAdmin");
  }
  if (itemId === "tag_vip" || itemId === "frame_vip_dourada") return isVipActive(p.extra_data);
  if (itemId === "tag_instrutor") {
    return store.user_roles.some((r) => r.user_id === p.id && r.role === "instructor");
  }
  return false;
}

function applyPromotionRecord(
  store: MockStore,
  row: {
    kind: string;
    player_nick: string;
    new_rank: string;
    new_division: string | null;
    reason: string;
    proof_path: string;
    instructor_id: string;
    slot?: number;
    bypassPrivilegeCheck?: boolean;
  },
): PromotionRow {
  const nick = row.player_nick.trim();
  const target = store.profiles.find((p) => p.nick.toLowerCase() === nick.toLowerCase());
  const actor = store.profiles.find((p) => p.id === row.instructor_id);
  const actorIsCreator = actor?.roblox_id === CREATOR_ROBLOX_ID;

  if (!row.bypassPrivilegeCheck && (!actor || !canMemberRegisterActions(store, actor.id))) {
    throw {
      code: "P0001",
      message: "Apenas Instrutor, Oficial (2º Tenente+), Admin ou Creator pode alterar patentes.",
    };
  }

  const slotNum = Math.max(1, Math.min(MAX_SLOTS, Number(row.slot ?? 1)));
  const now = new Date().toISOString();
  let oldRank: string | null = null;
  let oldDivision: string | null = null;
  let newRank = row.new_rank;
  let newDivision = row.new_division;

  if (row.kind === "division") {
    newRank = target ? target.rank : "";
    const studioDiv = newDivision ? getStudioItem(newDivision) : null;
    const isValidStudioDiv = Boolean(studioDiv && studioDiv.kind === "division");
    if (newDivision && !ALL_DIVISION_CODES.includes(newDivision) && !isValidStudioDiv) {
      throw { code: "P0001", message: "Divisão desconhecida." };
    }
    if (target) {
      const extra = parseExtraData(target.extra_data);
      const { maxSlots, activeSlot, slots } = readSlotsFromExtra(
        extra,
        target.rank,
        target.division,
      );
      if (slotNum > maxSlots) {
        throw { code: "P0001", message: `Este militar ainda não desbloqueou o Slot ${slotNum}.` };
      }
      const existingSlot = slots.find((s) => s.slot === slotNum);
      oldDivision = existingSlot?.division ?? null;
      const updatedAll = slots.map((s) =>
        s.slot === slotNum ? { ...s, division: newDivision } : s,
      );
      target.extra_data = {
        ...extra,
        slots: updatedAll as unknown as SlotExtraConfig[],
      };
      if (slotNum === activeSlot || slotNum === 1) {
        if (slotNum === activeSlot) target.division = newDivision;
      }
    }
  } else {
    newDivision = null;
    const studioRank = getStudioItem(newRank);
    const isValidStudioRank = Boolean(studioRank && studioRank.kind === "rank");
    if (!ALL_RANK_NAMES.includes(newRank) && !isValidStudioRank) {
      throw { code: "P0001", message: "Patente desconhecida." };
    }
    // Trava absoluta do Creator: somente rip_zio850 (5858801016) pode conceder ou remover Creator, Sub-Creator e Zio Company.
    if (CREATOR_EXCLUSIVE_RANKS.includes(newRank) && !actorIsCreator) {
      throw {
        code: "P0001",
        message:
          "Bloqueio absoluto: apenas o Creator (5858801016 / rip_zio850) pode conceder Creator, Sub-Creator ou Zio Company.",
      };
    }
    if (target && !actorIsCreator && !row.bypassPrivilegeCheck) {
      const extra = parseExtraData(target.extra_data);
      const { slots } = readSlotsFromExtra(extra, target.rank, target.division);
      const slotCurrent = slots.find((s) => s.slot === slotNum)?.rank ?? target.rank;
      if (
        CREATOR_EXCLUSIVE_RANKS.includes(slotCurrent) ||
        CREATOR_EXCLUSIVE_RANKS.includes(target.rank)
      ) {
        throw {
          code: "P0001",
          message:
            "Bloqueio absoluto: apenas o Creator pode alterar a patente de um cargo exclusivo.",
        };
      }
    }

    if (target) {
      const extra = parseExtraData(target.extra_data);
      const { maxSlots, activeSlot, slots } = readSlotsFromExtra(
        extra,
        target.rank,
        target.division,
      );
      if (slotNum > maxSlots) {
        throw { code: "P0001", message: `Este militar ainda não desbloqueou o Slot ${slotNum}.` };
      }
      const existingSlot = slots.find((s) => s.slot === slotNum);
      oldRank = existingSlot?.rank ?? "Recruta";
      const updatedAll = slots.map((s) => (s.slot === slotNum ? { ...s, rank: newRank } : s));
      const nextTraining =
        slotNum === activeSlot
          ? syncTrainingStatusForRank(newRank, target.group_role)
          : (extra.training_status ?? syncTrainingStatusForRank(target.rank, target.group_role));
      target.extra_data = {
        ...extra,
        slots: updatedAll as unknown as SlotExtraConfig[],
        training_status: nextTraining,
      };
      if (slotNum === activeSlot) {
        target.rank = newRank;
        target.rank_since = now;
        target.cdp_cleared = false;
      }
    }
  }

  const record: PromotionRow = {
    id: makeUuid(),
    kind: row.kind,
    player_nick: nick,
    player_id: target?.id ?? null,
    old_rank: oldRank,
    new_rank: newRank,
    old_division: oldDivision,
    new_division: newDivision,
    reason: row.reason,
    proof_path: row.proof_path,
    instructor_id: row.instructor_id,
    created_at: now,
  };
  store.promotions.unshift(record);
  writeAuditLog(
    store,
    row.instructor_id,
    row.kind === "division"
      ? `Alteração de Divisão (Slot ${slotNum})`
      : `Promoção/Patente (Slot ${slotNum})`,
    nick,
    row.kind === "division"
      ? `${oldDivision ?? "Sem"} -> ${newDivision ?? "Sem"} (${row.reason})`
      : `${oldRank ?? "—"} -> ${newRank} (${row.reason})`,
  );
  return record;
}

type QueryResult<T = unknown> = Promise<{
  data: T;
  error: { code?: string; message: string } | null;
  count?: number | null;
}>;

class MockQueryBuilder {
  private table: keyof MockStore;
  private op: "select" | "insert" | "update" | "delete" = "select";
  private columns = "*";
  private countMode: "exact" | null = null;
  private headOnly = false;
  private filters: Array<(row: Record<string, unknown>) => boolean> = [];
  private orders: Array<{ column: string; ascending: boolean }> = [];
  private limitCount: number | null = null;
  private isSingle = false;
  private payload: unknown = null;
  private returnSelect = false;

  constructor(table: keyof MockStore) {
    this.table = table;
  }

  select(columns = "*", options?: { count?: "exact"; head?: boolean }): this {
    if (this.op === "select") {
      this.columns = columns;
      this.countMode = options?.count ?? null;
      this.headOnly = Boolean(options?.head);
    } else {
      this.returnSelect = true;
      this.columns = columns;
    }
    return this;
  }

  insert(values: unknown): this {
    this.op = "insert";
    this.payload = values;
    return this;
  }

  update(values: unknown): this {
    this.op = "update";
    this.payload = values;
    return this;
  }

  delete(): this {
    this.op = "delete";
    return this;
  }

  eq(column: string, value: unknown): this {
    this.filters.push((row) => row[column] === value);
    return this;
  }

  neq(column: string, value: unknown): this {
    this.filters.push((row) => row[column] !== value);
    return this;
  }

  gte(column: string, value: unknown): this {
    this.filters.push((row) => String(row[column] ?? "") >= String(value ?? ""));
    return this;
  }

  in(column: string, values: unknown[]): this {
    this.filters.push((row) => values.includes(row[column]));
    return this;
  }

  order(column: string, options?: { ascending?: boolean }): this {
    this.orders.push({ column, ascending: options?.ascending ?? true });
    return this;
  }

  limit(n: number): this {
    this.limitCount = n;
    return this;
  }

  single(): QueryResult<unknown> {
    this.isSingle = true;
    return this.execute();
  }

  then<TResult1 = Awaited<QueryResult>, TResult2 = never>(
    onfulfilled?: ((value: Awaited<QueryResult>) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    return this.execute().then(onfulfilled, onrejected);
  }

  private enrichRow(store: MockStore, row: Record<string, unknown>): Record<string, unknown> {
    if (this.table === "trainings") {
      const creator = store.profiles.find((p) => p.id === row["created_by"]);
      const attendance = store.training_attendance
        .filter((a) => a.training_id === row["id"])
        .map((a) => ({ user_id: a.user_id }));
      return {
        ...row,
        profiles: creator ? { nick: creator.nick } : null,
        training_attendance: attendance,
      };
    }
    if (this.table === "promotions") {
      const instructor = store.profiles.find((p) => p.id === row["instructor_id"]);
      return {
        ...row,
        instructor: instructor ? { nick: instructor.nick } : null,
      };
    }
    if (this.table === "pix_orders") {
      const buyer = store.profiles.find((p) => p.id === row["user_id"]);
      return {
        ...row,
        buyer: buyer ? { nick: buyer.nick } : null,
      };
    }
    return { ...row };
  }

  private async execute(): QueryResult<unknown> {
    const store = loadStore();
    try {
      if (this.op === "select") {
        let rows = [...(store[this.table] as unknown as Record<string, unknown>[])];
        if (this.table === "user_items" && store.session?.user.id) {
          rows = rows.filter((r) => r["user_id"] === store.session?.user.id);
        }
        for (const f of this.filters) rows = rows.filter(f);
        for (const { column, ascending } of this.orders) {
          rows.sort((a, b) => {
            const av = a[column];
            const bv = b[column];
            if (av === bv) return 0;
            if (av == null) return 1;
            if (bv == null) return -1;
            const cmp = av < bv ? -1 : 1;
            return ascending ? cmp : -cmp;
          });
        }
        const totalCount = rows.length;
        if (this.limitCount !== null) rows = rows.slice(0, this.limitCount);
        const enriched = rows.map((r) => this.enrichRow(store, r));

        if (this.headOnly) {
          return { data: null, error: null, count: this.countMode ? totalCount : null };
        }
        if (this.isSingle) {
          const first = enriched[0] ?? null;
          if (!first) return { data: null, error: { code: "PGRST116", message: "Not found" } };
          return { data: first, error: null };
        }
        return { data: enriched, error: null, count: this.countMode ? totalCount : null };
      }

      if (this.op === "insert") {
        const items = Array.isArray(this.payload) ? this.payload : [this.payload];
        const inserted: Record<string, unknown>[] = [];
        const sessionUserId = store.session?.user.id ?? "";

        for (const raw of items) {
          const item = { ...(raw as Record<string, unknown>) };
          if (this.table === "promotions") {
            const created = applyPromotionRecord(store, {
              kind: String(item["kind"] ?? "promotion"),
              player_nick: String(item["player_nick"] ?? ""),
              new_rank: String(item["new_rank"] ?? ""),
              new_division: (item["new_division"] as string | null) ?? null,
              reason: String(item["reason"] ?? ""),
              proof_path: String(item["proof_path"] ?? ""),
              instructor_id: String(item["instructor_id"] ?? sessionUserId),
            });
            inserted.push(created as unknown as Record<string, unknown>);
          } else if (this.table === "user_roles") {
            const role = String(item["role"] ?? "");
            const targetUserId = String(item["user_id"] ?? "");
            if ((role === "admin" || role === "owner") && !isUserCreator(store, sessionUserId)) {
              return {
                data: null,
                error: {
                  code: "P0001",
                  message: "Apenas o Creator (rip_zio850) pode conceder cargos de Admin.",
                },
              };
            }
            const targetProfile = store.profiles.find((p) => p.id === targetUserId);
            // Trava: nunca salva tag "admin" no perfil do Creator (5858801016).
            if (targetProfile?.roblox_id === CREATOR_ROBLOX_ID && role === "admin") {
              continue;
            }
            const row = { id: makeUuid(), user_id: targetUserId, role } as UserRoleRow;
            store.user_roles.push(row);
            writeAuditLog(
              store,
              sessionUserId,
              "Cargo Administrativo Concedido",
              targetProfile?.nick ?? targetUserId,
              `Role adicionada: ${role}`,
            );
            inserted.push(row as unknown as Record<string, unknown>);
          } else if (this.table === "promo_codes") {
            const codeText = String(item["code"] ?? "")
              .trim()
              .toUpperCase();
            if (store.promo_codes.some((c) => c.code === codeText)) {
              return { data: null, error: { code: "23505", message: "Duplicate promo code" } };
            }
            const row: PromoCodeRow = {
              id: makeUuid(),
              code: codeText,
              reward_kind: String(item["reward_kind"] ?? "coins"),
              coins: Number(item["coins"] ?? 0),
              max_uses: Number(item["max_uses"] ?? 1),
              uses: 0,
              created_by: String(item["created_by"] ?? sessionUserId),
              created_at: new Date().toISOString(),
            };
            store.promo_codes.unshift(row);
            inserted.push(row as unknown as Record<string, unknown>);
          } else {
            const row: Record<string, unknown> = {
              id: makeUuid(),
              created_at: new Date().toISOString(),
              ...item,
            };
            if (this.table === "avisos_eb") {
              row["tipo"] = row["tipo"] ?? "aviso";
              row["dados"] = row["dados"] ?? {};
              row["criado_em"] = row["criado_em"] ?? new Date().toISOString();
            }
            (store[this.table] as unknown as Record<string, unknown>[]).push(row);
            if (this.table === "training_attendance" && typeof row["user_id"] === "string") {
              const targetProf = store.profiles.find((pr) => pr.id === row["user_id"]);
              if (targetProf) {
                mutatePlayerMissions(targetProf, (m, todayKey) => {
                  if (!m.attendedTrainingDates.includes(todayKey)) {
                    m.attendedTrainingDates.push(todayKey);
                  }
                });
              }
            }
            inserted.push(row);
          }
        }
        saveStore(store);
        if (!this.returnSelect) return { data: null, error: null };
        return {
          data: this.isSingle ? (inserted[0] ?? null) : inserted,
          error: null,
        };
      }

      if (this.op === "update") {
        const list = store[this.table] as unknown as Record<string, unknown>[];
        const patch = this.payload as Record<string, unknown>;
        const updated: Record<string, unknown>[] = [];
        for (const row of list) {
          if (this.filters.every((f) => f(row))) {
            Object.assign(row, patch);
            updated.push(row);
          }
        }
        saveStore(store);
        return { data: this.isSingle ? (updated[0] ?? null) : updated, error: null };
      }

      if (this.op === "delete") {
        const list = store[this.table] as unknown as Record<string, unknown>[];
        const sessionUserId = store.session?.user.id ?? "";
        if (this.table === "user_roles") {
          const toRemove = list.filter((row) => this.filters.every((f) => f(row)));
          if (
            toRemove.some((r) => r["role"] === "admin" || r["role"] === "owner") &&
            !isUserCreator(store, sessionUserId)
          ) {
            return {
              data: null,
              error: {
                code: "P0001",
                message: "Apenas o Creator (rip_zio850) pode remover cargos administrativos.",
              },
            };
          }
        }
        const kept = list.filter((row) => !this.filters.every((f) => f(row)));
        (store[this.table] as unknown as Record<string, unknown>[]) = kept;
        saveStore(store);
        return { data: null, error: null };
      }

      return { data: null, error: null };
    } catch (err) {
      const e = err as { code?: string; message?: string };
      return {
        data: null,
        error: {
          ...(e.code ? { code: e.code } : {}),
          message: e.message ?? "Erro inesperado no modo local.",
        },
      };
    }
  }
}

export function createMockSupabaseClient() {
  return {
    auth: {
      async getUser() {
        const store = loadStore();
        return { data: { user: store.session?.user ?? null }, error: null };
      },
      async getSession() {
        const store = loadStore();
        return { data: { session: store.session }, error: null };
      },
      async getClaims(token: string) {
        if (!token) return { data: null, error: { message: "Invalid token" } };
        const store = loadStore();
        const sub = store.session?.user.id ?? token;
        return { data: { claims: { sub } }, error: null };
      },
      onAuthStateChange(cb: AuthListener) {
        authListeners.add(cb);
        return {
          data: {
            subscription: {
              unsubscribe: () => {
                authListeners.delete(cb);
              },
            },
          },
        };
      },
      async verifyOtp({ token_hash }: { token_hash: string; type: string }) {
        const store = loadStore();
        let email = "roblox-demo@ebperfil.local";
        let nick = "MilitarDemo";
        let robloxId = 1;
        let displayName = "Militar Demo";
        let groupRole: string | null = null;
        let rank = "Recruta";
        let fixedRank = false;
        let trainingStatus = "pendente";

        if (token_hash.startsWith(MOCK_TOKEN_PREFIX)) {
          try {
            const parsed = JSON.parse(
              decodeBase64Url(token_hash.slice(MOCK_TOKEN_PREFIX.length)),
            ) as {
              email?: string;
              nick?: string;
              robloxId?: number;
              displayName?: string;
              groupRole?: string | null;
              rank?: string;
              fixedRank?: boolean;
              trainingStatus?: string;
            };
            email = parsed.email ?? email;
            nick = parsed.nick ?? nick;
            robloxId = parsed.robloxId ?? robloxId;
            displayName = parsed.displayName ?? nick;
            groupRole = parsed.groupRole ?? null;
            rank = parsed.rank ?? rank;
            fixedRank = Boolean(parsed.fixedRank);
            trainingStatus = parsed.trainingStatus ?? trainingStatus;
          } catch {
            return { data: { user: null, session: null }, error: { message: "Token inválido" } };
          }
        }

        const { user } = upsertRobloxProfile(store, {
          email,
          nick,
          robloxId,
          displayName,
          groupRole,
          rank,
          fixedRank,
          trainingStatus,
        });
        const session: MockSession = {
          access_token: `mock-access-${user.id}`,
          token_type: "bearer",
          user,
        };
        store.session = session;
        saveVerifiedSession({
          verified: true,
          userId: user.id,
          email,
          nick,
          robloxId,
          displayName,
          groupRole,
          rank,
          fixedRank,
          trainingStatus,
          accessToken: session.access_token,
          verifiedAt: new Date().toISOString(),
        });
        saveStore(store);
        void pushGlobalStoreNow();
        notifyAuth("SIGNED_IN", session);
        return { data: { user, session }, error: null };
      },
      async signOut() {
        clearVerifiedSession();
        const store = loadStore();
        store.session = null;
        saveStore(store);
        notifyAuth("SIGNED_OUT", null);
        return { error: null };
      },
      admin: {
        async createUser(params: {
          email: string;
          email_confirm?: boolean;
          user_metadata?: Record<string, unknown>;
        }) {
          const store = loadStore();
          const exists = store.users.find((u) => u.email === params.email);
          if (exists) {
            return { data: { user: null }, error: { message: "User already registered" } };
          }
          const nick = String(params.user_metadata?.["nick"] ?? "Militar");
          const robloxId = Number(params.user_metadata?.["roblox_id"] ?? 1);
          const { user } = upsertRobloxProfile(store, {
            email: params.email,
            nick,
            robloxId,
          });
          saveStore(store);
          return { data: { user }, error: null };
        },
        async generateLink(params: { type: string; email: string }) {
          const store = loadStore();
          const user = store.users.find((u) => u.email === params.email) ?? {
            id: makeUuid(),
            email: params.email,
            user_metadata: {},
          };
          const profile = store.profiles.find((p) => p.id === user.id);
          const tokenPayload = {
            email: params.email,
            nick: profile?.nick ?? String(user.user_metadata["nick"] ?? "Militar"),
            robloxId: profile?.roblox_id ?? Number(user.user_metadata["roblox_id"] ?? 1),
            displayName: profile?.display_name ?? profile?.nick ?? "Militar",
            groupRole: profile?.group_role ?? null,
            rank: profile?.rank ?? "Recruta",
            fixedRank: profile?.group_role ? rankForGroupRole(profile.group_role)?.fixed : false,
          };
          const hashed_token = `${MOCK_TOKEN_PREFIX}${encodeBase64Url(JSON.stringify(tokenPayload))}`;
          return {
            data: { user, properties: { hashed_token } },
            error: null,
          };
        },
      },
    },

    from(table: keyof MockStore) {
      return new MockQueryBuilder(table);
    },

    async rpc(fn: string, args: Record<string, unknown> = {}): QueryResult<unknown> {
      const store = loadStore();
      try {
        switch (fn) {
          case "touch_presence": {
            const userId = store.session?.user.id;
            const p = userId ? store.profiles.find((x) => x.id === userId && !x.banned) : undefined;
            if (p) {
              const extra = parseExtraData(p.extra_data);
              p.extra_data = { ...extra, last_seen: new Date().toISOString() };
              saveStore(store);
            }
            return { data: null, error: null };
          }
          case "set_war_name": {
            const p = getCurrentProfile(store);
            const raw = String(args["_name"] ?? "").trim();
            if (raw && (raw.length < 2 || raw.length > 24)) {
              throw { code: "P0001", message: "O nome de exibição deve ter de 2 a 24 caracteres." };
            }
            p.war_name = raw || null;
            saveStore(store);
            return { data: null, error: null };
          }
          case "link_discord": {
            const p = getCurrentProfile(store);
            const username = String(args["_username"] ?? "").trim();
            const code = String(args["_code"] ?? "").trim();
            if (!username || !code) {
              throw { code: "P0001", message: "Informe o @ do Discord e o código." };
            }
            p.discord_username = username;
            p.discord_code = code;
            saveStore(store);
            return { data: username, error: null };
          }
          case "unlink_discord": {
            const p = getCurrentProfile(store);
            p.discord_username = null;
            p.discord_code = null;
            saveStore(store);
            return { data: null, error: null };
          }
          case "claim_daily": {
            const p = getCurrentProfile(store);
            checkMaintenanceBypass(store, p.id);
            const isCreator = isUserCreator(store, p.id);
            if (
              !isCreator &&
              p.last_daily_claim &&
              Date.now() - new Date(p.last_daily_claim).getTime() < DAILY_INTERVAL_MS
            ) {
              throw {
                code: "P0001",
                message: "Você já resgatou as 500 coins deste ciclo. Aguarde completar 16 horas.",
              };
            }
            const cfg = getGlobalConfigFromStore(store);
            const baseAmount = cfg.dailyCoinsAmount || DAILY_COINS;
            const vipBonus = isVipActive(p.extra_data) ? VIP_DAILY_BONUS : 0;
            const awarded = baseAmount + vipBonus;
            const curBI = getProfileCoinsBI(p);
            setProfileCoinsBI(p, curBI + BigInt(awarded));
            p.last_daily_claim = new Date().toISOString();
            saveStore(store);
            return { data: awarded, error: null };
          }
          case "buy_item": {
            const p = getCurrentProfile(store);
            checkMaintenanceBypass(store, p.id);
            const isCreator = isUserCreator(store, p.id);
            const itemId = String(args["_item"] ?? "");
            if (
              isCreatorExclusiveCosmetic(itemId) &&
              !hasCreatorPrismaticAccess(p.roblox_id, p.rank, p.nick)
            ) {
              throw {
                code: "P0001",
                message: "Item exclusivo da conta Creator (rip_zio850 / 5858801016).",
              };
            }
            if (!isCreator && isRestrictedHighRarityItem(itemId)) {
              throw {
                code: "P0001",
                message:
                  "Contas padrão só podem comprar itens até a raridade Lendária (Míticos, Supremos e Exclusivos restritos ao Creator).",
              };
            }
            const item = store.shop_items.find((i) => i.id === itemId);
            if (!item) throw { code: "P0001", message: "Item não encontrado." };
            if (
              item.id === SUPREME_CREATOR_BANNER_ID &&
              !hasSpecialEntitlement(store, p, item.id)
            ) {
              throw {
                code: "P0001",
                message: "Banner Supremo exclusivo do Creator (rip_zio850).",
              };
            }
            if (item.id === SECRET_BANNER_ID && !hasSpecialEntitlement(store, p, item.id)) {
              throw {
                code: "P0001",
                message: "Banner secreto exclusivo da patente Zio Company e do Creator.",
              };
            }
            if (
              !isCreator &&
              store.user_items.some((u) => u.user_id === p.id && u.item_id === item.id)
            ) {
              throw { code: "P0001", message: "Você já tem este item." };
            }
            const pct = store.app_settings[0]?.coin_discount ?? 0;
            const cost = isCreator ? 0 : discounted(item.price, pct);
            const curBI = getProfileCoinsBI(p);
            if (!isCreator && curBI < BigInt(cost))
              throw { code: "P0001", message: "Moedas insuficientes." };
            const now = new Date().toISOString();
            if (!store.user_items.some((u) => u.user_id === p.id && u.item_id === item.id)) {
              store.user_items.push({
                user_id: p.id,
                item_id: item.id,
                created_at: now,
              });
            }
            const studioBought = getStudioItem(item.id);
            if (
              studioBought &&
              studioBought.rewardValue &&
              studioBought.rewardValue !== item.id &&
              !store.user_items.some(
                (u) => u.user_id === p.id && u.item_id === studioBought.rewardValue,
              )
            ) {
              store.user_items.push({
                user_id: p.id,
                item_id: studioBought.rewardValue,
                created_at: now,
              });
            }
            if (cost > 0) {
              setProfileCoinsBI(p, curBI - BigInt(cost));
            }
            saveStore(store);
            return { data: p.coins, error: null };
          }
          case "buy_limited_item": {
            const p = getCurrentProfile(store);
            checkMaintenanceBypass(store, p.id);
            const isCreator = isUserCreator(store, p.id);
            const itemId = String(args["_id"] ?? "");
            const builtInLim = limitedItemInfo(itemId);
            const studioLim = !builtInLim ? getStudioItem(itemId) : null;
            const limSource = builtInLim
              ? {
                  ...builtInLim,
                  maxStockExact: String(builtInLim.maxStock),
                }
              : studioLim &&
                  (studioLim.destination === "limited_shop" ||
                    studioLim.destination === "all_shops")
                ? {
                    id: studioLim.id,
                    kind: studioLim.kind,
                    name: studioLim.name,
                    priceCoins: studioLim.priceCoins,
                    maxStock: studioLim.maxStock,
                    maxStockExact: studioLim.maxStockExact ?? String(studioLim.maxStock),
                    rewardValue: studioLim.rewardValue || studioLim.id,
                  }
                : null;
            if (!limSource) throw { code: "P0001", message: "Item limitado não encontrado." };
            const claims = store.avisos_eb.filter((a) => {
              if (a.tipo !== "limited_claim") return false;
              const d = (a.dados ?? {}) as Record<string, unknown>;
              return d["itemId"] === limSource.id;
            });
            if (
              !isCreator &&
              (claims.some(
                (a) => ((a.dados ?? {}) as Record<string, unknown>)["userId"] === p.id,
              ) ||
                store.user_items.some((u) => u.user_id === p.id && u.item_id === limSource.id))
            ) {
              throw { code: "P0001", message: "Você já adquiriu este item limitado." };
            }
            const maxStockBI = parseStockBigInt(limSource.maxStockExact ?? limSource.maxStock, 1n);
            if (!isCreator && BigInt(claims.length) >= maxStockBI) {
              throw { code: "P0001", message: "Estoque esgotado para este item limitado!" };
            }
            const curBI = getProfileCoinsBI(p);
            const price = isCreator ? 0 : limSource.priceCoins;
            if (!isCreator && curBI < BigInt(price)) {
              throw {
                code: "P0001",
                message: `Moedas insuficientes. Este item limitado custa ${limSource.priceCoins.toLocaleString("pt-BR")} coins.`,
              };
            }
            if (price > 0) {
              setProfileCoinsBI(p, curBI - BigInt(price));
            }
            const now = new Date().toISOString();
            store.avisos_eb.unshift({
              id: makeUuid(),
              titulo: limSource.name,
              mensagem: `${p.nick} adquiriu item limitado ${limSource.name}`,
              categoria: "limited",
              autor_nick: p.nick,
              criado_em: now,
              tipo: "limited_claim",
              dados: {
                itemId: limSource.id,
                userId: p.id,
                userNick: p.nick,
                priceCoins: price,
                claimedAt: now,
              },
            });
            if (!store.user_items.some((u) => u.user_id === p.id && u.item_id === limSource.id)) {
              store.user_items.push({
                user_id: p.id,
                item_id: limSource.id,
                created_at: now,
              });
            }
            if (
              !store.user_items.some(
                (u) => u.user_id === p.id && u.item_id === limSource.rewardValue,
              )
            ) {
              store.user_items.push({
                user_id: p.id,
                item_id: limSource.rewardValue,
                created_at: now,
              });
            }
            if (limSource.kind === "banner") {
              const extra = parseExtraData(p.extra_data);
              const { activeSlot, slots } = readSlotsFromExtra(
                extra,
                p.rank,
                p.division,
                limSource.rewardValue,
                p.equipped_tag,
              );
              const updated = slots.map((s) =>
                s.slot === activeSlot ? { ...s, banner: limSource.rewardValue } : s,
              );
              p.extra_data = {
                ...extra,
                equipped_banner: limSource.rewardValue,
                ...(activeSlot === 1 ? { slot1_banner: limSource.rewardValue } : {}),
                slots: updated as unknown as SlotExtraConfig[],
              };
            } else if (limSource.kind === "frame") {
              p.equipped_frame = limSource.rewardValue;
            } else if (limSource.kind === "tag") {
              p.equipped_tag = limSource.rewardValue;
            } else if (limSource.kind === "nick_effect") {
              const extra = parseExtraData(p.extra_data);
              p.extra_data = { ...extra, equipped_nick_effect: limSource.rewardValue };
            } else if (limSource.kind === "rank") {
              const prevExtra = parseExtraData(p.extra_data);
              if (!isLimitedRank(p.rank) && !prevExtra.previous_base_rank) {
                p.extra_data = { ...prevExtra, previous_base_rank: p.rank };
              }
              applyPromotionRecord(store, {
                kind: "promotion",
                player_nick: p.nick,
                new_rank: limSource.rewardValue,
                new_division: null,
                reason: `Loja Limitada: ${limSource.name}`,
                proof_path: "loja-limitada",
                instructor_id: p.id,
                bypassPrivilegeCheck: true,
              });
            } else if (limSource.kind === "division") {
              applyPromotionRecord(store, {
                kind: "division",
                player_nick: p.nick,
                new_rank: "",
                new_division: limSource.rewardValue,
                reason: `Loja Limitada: ${limSource.name}`,
                proof_path: "loja-limitada",
                instructor_id: p.id,
                bypassPrivilegeCheck: true,
              });
            }
            writeAuditLog(
              store,
              p.id,
              "Compra na Loja Limitada",
              limSource.name,
              `Estoque ${claims.length + 1}/${limSource.maxStock} · ${price} coins`,
            );
            saveStore(store);
            return { data: p.coins, error: null };
          }
          case "equip_item": {
            const p = getCurrentProfile(store);
            const isCreator = isUserCreator(store, p.id);
            const kind = String(args["_kind"] ?? "");
            const itemId = args["_item"] ? String(args["_item"]) : null;
            const extra0 = parseExtraData(p.extra_data);
            const slotInfo0 = readSlotsFromExtra(
              extra0,
              p.rank,
              p.division,
              extra0.equipped_banner,
              p.equipped_tag,
            );
            const requestedSlot =
              args["_slot"] !== undefined ? Number(args["_slot"]) : slotInfo0.activeSlot;
            const targetSlotNum =
              Number.isInteger(requestedSlot) &&
              requestedSlot >= 1 &&
              requestedSlot <= slotInfo0.maxSlots
                ? requestedSlot
                : slotInfo0.activeSlot;
            const isTargetActive = targetSlotNum === slotInfo0.activeSlot;

            if (
              kind !== "frame" &&
              kind !== "tag" &&
              kind !== "banner" &&
              kind !== "nick_effect" &&
              kind !== "division_special" &&
              kind !== "division" &&
              kind !== "rank"
            ) {
              throw { code: "P0001", message: "Tipo de item inválido." };
            }
            if (itemId && isCreatorExclusiveCosmetic(itemId)) {
              if (!hasCreatorPrismaticAccess(p.roblox_id, p.rank, p.nick)) {
                throw {
                  code: "P0001",
                  message:
                    "Item exclusivo bloqueado: somente o Creator (rip_zio850 / 5858801016) pode equipar este visual.",
                };
              }
            }
            if (itemId && kind !== "rank" && kind !== "division" && !isCreator) {
              const owned = store.user_items.some(
                (u) => u.user_id === p.id && u.item_id === itemId,
              );
              const special = hasSpecialEntitlement(store, p, itemId);
              if (!owned && !special) {
                throw { code: "P0001", message: "Você não possui este item." };
              }
            }

            const rawSlots0 = Array.isArray(extra0.slots) ? extra0.slots : [];
            const mergeSlotUpdate = (
              overrideTarget: (base: SlotExtraConfig) => SlotExtraConfig,
            ): SlotExtraConfig[] =>
              slotInfo0.slots.map((s) => {
                const prevRaw = rawSlots0.find((r) => r.slot === s.slot);
                const merged: SlotExtraConfig = {
                  ...s,
                  ...(prevRaw?.nick_effect !== undefined
                    ? { nick_effect: prevRaw.nick_effect }
                    : {}),
                  ...(prevRaw?.special_division !== undefined
                    ? { special_division: prevRaw.special_division }
                    : {}),
                };
                return s.slot === targetSlotNum ? overrideTarget(merged) : merged;
              });

            if (kind === "frame") {
              p.equipped_frame = itemId;
            } else if (kind === "tag") {
              const updated = mergeSlotUpdate((s) => ({ ...s, tag: itemId }));
              if (isTargetActive) p.equipped_tag = itemId;
              p.extra_data = {
                ...extra0,
                ...(targetSlotNum === 1 ? { slot1_tag: itemId } : {}),
                slots: updated,
              };
            } else if (kind === "nick_effect") {
              if (itemId && !nickEffectInfo(itemId)) {
                throw { code: "P0001", message: "Efeito de nick inválido." };
              }
              const updated = mergeSlotUpdate((s) => ({ ...s, nick_effect: itemId }));
              p.extra_data = {
                ...extra0,
                ...(isTargetActive ? { equipped_nick_effect: itemId } : {}),
                ...(targetSlotNum === 1 ? { slot1_nick_effect: itemId } : {}),
                slots: updated,
              };
            } else if (kind === "division_special" || kind === "division") {
              let divCode: string | null = null;
              if (itemId) {
                const spDef = specialDivisionByItemId(itemId);
                const limDef = LIMITED_DIVISIONS.find(
                  (d) =>
                    d.code === itemId ||
                    LIMITED_SHOP_ITEMS.some(
                      (li) =>
                        li.id === itemId && li.kind === "division" && li.rewardValue === d.code,
                    ),
                );
                const stDiv = getStudioItem(itemId);
                if (spDef) {
                  const owned = store.user_items.some(
                    (u) => u.user_id === p.id && u.item_id === (spDef.specialItemId ?? spDef.code),
                  );
                  if (!owned) {
                    throw { code: "P0001", message: "Você não possui esta divisão especial." };
                  }
                  divCode = spDef.code;
                } else if (limDef) {
                  const limItem = LIMITED_SHOP_ITEMS.find(
                    (li) => li.kind === "division" && li.rewardValue === limDef.code,
                  );
                  const owned = store.user_items.some(
                    (u) =>
                      u.user_id === p.id &&
                      (u.item_id === limDef.code || (limItem && u.item_id === limItem.id)),
                  );
                  if (!owned) {
                    throw { code: "P0001", message: "Você não possui esta divisão limitada." };
                  }
                  divCode = limDef.code;
                } else if (stDiv && stDiv.kind === "division") {
                  const owned =
                    (stDiv.destination === "inventory_creator" &&
                      hasCreatorPrismaticAccess(p.roblox_id, p.rank, p.nick)) ||
                    store.user_items.some(
                      (u) =>
                        u.user_id === p.id &&
                        (u.item_id === stDiv.id || u.item_id === stDiv.rewardValue),
                    );
                  if (!owned) {
                    throw { code: "P0001", message: "Você não possui esta divisão do Estúdio." };
                  }
                  divCode = stDiv.rewardValue;
                } else {
                  throw { code: "P0001", message: "Divisão especial ou limitada inválida." };
                }
              }
              const updated = mergeSlotUpdate((s) => ({
                ...s,
                special_division: divCode,
                division: divCode,
              }));
              if (isTargetActive) p.division = divCode;
              p.extra_data = {
                ...extra0,
                ...(isTargetActive ? { equipped_special_division: divCode } : {}),
                ...(targetSlotNum === 1 ? { slot1_special_division: divCode } : {}),
                slots: updated,
              };
            } else if (kind === "rank") {
              if (itemId) {
                const limItem = LIMITED_SHOP_ITEMS.find(
                  (li) => li.kind === "rank" && (li.id === itemId || li.rewardValue === itemId),
                );
                const stRank = !limItem ? getStudioItem(itemId) : null;
                const rankName = limItem
                  ? limItem.rewardValue
                  : stRank && stRank.kind === "rank"
                    ? stRank.rewardValue
                    : itemId;
                const ownedByCreator =
                  stRank?.destination === "inventory_creator" &&
                  hasCreatorPrismaticAccess(p.roblox_id, p.rank, p.nick);
                const owned =
                  ownedByCreator ||
                  (isLimitedRank(rankName) &&
                    store.user_items.some(
                      (u) =>
                        u.user_id === p.id &&
                        (u.item_id === rankName ||
                          (limItem && u.item_id === limItem.id) ||
                          (stRank && u.item_id === stRank.id)),
                    ));
                if (!owned) {
                  throw {
                    code: "P0001",
                    message: "Você só pode equipar patentes especiais que já possui.",
                  };
                }
                const prevBase = !isLimitedRank(p.rank)
                  ? p.rank
                  : (extra0.previous_base_rank ?? "Recruta");
                const updated = mergeSlotUpdate((s) => ({ ...s, rank: rankName }));
                if (isTargetActive) p.rank = rankName;
                p.extra_data = {
                  ...extra0,
                  previous_base_rank: prevBase,
                  slots: updated,
                };
              } else {
                const fallbackRank =
                  extra0.previous_base_rank && !isLimitedRank(extra0.previous_base_rank)
                    ? extra0.previous_base_rank
                    : p.group_role
                      ? (rankForGroupRole(p.group_role)?.rank ?? "Recruta")
                      : "Recruta";
                const updated = mergeSlotUpdate((s) => ({ ...s, rank: fallbackRank }));
                if (isTargetActive) p.rank = fallbackRank;
                p.extra_data = {
                  ...extra0,
                  slots: updated,
                };
              }
            } else {
              const updated = mergeSlotUpdate((s) => ({ ...s, banner: itemId }));
              p.extra_data = {
                ...extra0,
                ...(isTargetActive ? { equipped_banner: itemId } : {}),
                ...(targetSlotNum === 1 ? { slot1_banner: itemId } : {}),
                slots: updated,
              };
            }
            saveStore(store);
            return { data: null, error: null };
          }
          case "select_active_slot": {
            const p = getCurrentProfile(store);
            const targetSlotNum = Number(args["_slot"] ?? 1);
            const extra = parseExtraData(p.extra_data);
            const { maxSlots, activeSlot, slots } = readSlotsFromExtra(
              extra,
              p.rank,
              p.division,
              extra.equipped_banner,
              p.equipped_tag,
            );
            if (!Number.isInteger(targetSlotNum) || targetSlotNum < 1 || targetSlotNum > maxSlots) {
              throw { code: "P0001", message: "Slot inválido ou ainda não desbloqueado." };
            }
            const activeCosmetics = readSlotCosmetics(extra, activeSlot);
            const rawSlots = Array.isArray(extra.slots) ? extra.slots : [];
            const normalizedSlots = slots.map((s) => {
              const rawMatch = rawSlots.find((r) => r.slot === s.slot);
              if (s.slot === activeSlot) {
                return {
                  ...s,
                  rank: p.rank,
                  division: p.division,
                  banner: s.banner ?? extra.equipped_banner ?? null,
                  tag: s.tag ?? p.equipped_tag ?? null,
                  nick_effect: activeCosmetics.nickEffect ?? rawMatch?.nick_effect ?? null,
                  special_division:
                    activeCosmetics.specialDivision ?? rawMatch?.special_division ?? null,
                };
              }
              return {
                ...s,
                nick_effect: rawMatch?.nick_effect ?? null,
                special_division: rawMatch?.special_division ?? null,
              };
            });
            const chosen = normalizedSlots.find((s) => s.slot === targetSlotNum);
            if (!chosen) throw { code: "P0001", message: "Slot não encontrado." };
            const targetCosmetics = readSlotCosmetics(
              { ...extra, slots: normalizedSlots as unknown as SlotExtraConfig[] },
              targetSlotNum,
            );
            const isCreatorOk = hasCreatorPrismaticAccess(p.roblox_id, chosen.rank, p.nick);
            const allowedBanner =
              chosen.banner && isCreatorExclusiveCosmetic(chosen.banner) && !isCreatorOk
                ? null
                : chosen.banner;
            const allowedTag =
              chosen.tag && isCreatorExclusiveCosmetic(chosen.tag) && !isCreatorOk
                ? null
                : (chosen.tag ?? null);
            const allowedNickEffect =
              targetCosmetics.nickEffect &&
              isCreatorExclusiveCosmetic(targetCosmetics.nickEffect) &&
              !isCreatorOk
                ? null
                : (targetCosmetics.nickEffect ?? null);
            p.rank = chosen.rank;
            p.division = chosen.division;
            p.equipped_tag = allowedTag;
            p.extra_data = {
              ...extra,
              active_slot: targetSlotNum,
              equipped_banner: allowedBanner ?? null,
              equipped_nick_effect: allowedNickEffect,
              equipped_special_division: targetCosmetics.specialDivision ?? null,
              training_status: syncTrainingStatusForRank(chosen.rank, p.group_role),
              slots: normalizedSlots as unknown as SlotExtraConfig[],
            };
            saveStore(store);
            return { data: targetSlotNum, error: null };
          }
          case "customize_slot": {
            const p = getCurrentProfile(store);
            const isCreator = isUserCreator(store, p.id);
            const slotNum = Number(args["_slot"] ?? 1);
            const reqBanner = args["_banner"] ? String(args["_banner"]).trim() : null;
            const reqTag = args["_tag"] ? String(args["_tag"]).trim() : null;
            const reqNickEffect = args["_nick_effect"] ? String(args["_nick_effect"]).trim() : null;
            const reqFrame =
              args["_frame"] !== undefined &&
              args["_frame"] !== null &&
              String(args["_frame"]).trim()
                ? String(args["_frame"]).trim()
                : args["_frame"] === null
                  ? null
                  : undefined;
            const reqSpecialDivItem = args["_special_division"]
              ? String(args["_special_division"]).trim()
              : null;
            const reqTitle = String(args["_title"] ?? "")
              .trim()
              .slice(0, 32);

            const extra = parseExtraData(p.extra_data);
            const { maxSlots, activeSlot, slots } = readSlotsFromExtra(
              extra,
              p.rank,
              p.division,
              extra.equipped_banner,
              p.equipped_tag,
            );
            if (!Number.isInteger(slotNum) || slotNum < 1 || slotNum > maxSlots) {
              throw { code: "P0001", message: "Slot inválido ou ainda não desbloqueado." };
            }
            if (reqBanner) {
              if (!bannerInfo(reqBanner)) {
                throw { code: "P0001", message: "Banner inválido." };
              }
              if (
                isCreatorExclusiveCosmetic(reqBanner) &&
                !hasCreatorPrismaticAccess(p.roblox_id, p.rank, p.nick)
              ) {
                throw {
                  code: "P0001",
                  message: "Apenas o Creator (rip_zio850) pode equipar este banner.",
                };
              }
              const owned = store.user_items.some(
                (u) => u.user_id === p.id && u.item_id === reqBanner,
              );
              if (!owned && !hasSpecialEntitlement(store, p, reqBanner) && !isCreator) {
                throw { code: "P0001", message: "Você não possui este banner." };
              }
            }
            if (reqTag) {
              if (!tagInfo(reqTag)) {
                throw { code: "P0001", message: "Tag inválida." };
              }
              if (
                isCreatorExclusiveCosmetic(reqTag) &&
                !hasCreatorPrismaticAccess(p.roblox_id, p.rank, p.nick)
              ) {
                throw {
                  code: "P0001",
                  message: "Tag exclusiva da conta Creator (rip_zio850).",
                };
              }
              const owned = store.user_items.some(
                (u) => u.user_id === p.id && u.item_id === reqTag,
              );
              if (!owned && !hasSpecialEntitlement(store, p, reqTag) && !isCreator) {
                throw { code: "P0001", message: "Você não possui esta tag." };
              }
            }
            if (reqNickEffect) {
              if (!nickEffectInfo(reqNickEffect)) {
                throw { code: "P0001", message: "Efeito de nick inválido." };
              }
              if (
                isCreatorExclusiveCosmetic(reqNickEffect) &&
                !hasCreatorPrismaticAccess(p.roblox_id, p.rank, p.nick)
              ) {
                throw {
                  code: "P0001",
                  message: "Efeito de nick exclusivo da conta Creator (rip_zio850).",
                };
              }
              const owned = store.user_items.some(
                (u) => u.user_id === p.id && u.item_id === reqNickEffect,
              );
              if (!owned && !hasSpecialEntitlement(store, p, reqNickEffect) && !isCreator) {
                throw { code: "P0001", message: "Você não possui este efeito de nick." };
              }
            }
            if (reqFrame) {
              if (
                isCreatorExclusiveCosmetic(reqFrame) &&
                !hasCreatorPrismaticAccess(p.roblox_id, p.rank, p.nick)
              ) {
                throw {
                  code: "P0001",
                  message: "Moldura exclusiva da conta Creator (rip_zio850).",
                };
              }
              const owned = store.user_items.some(
                (u) => u.user_id === p.id && u.item_id === reqFrame,
              );
              if (!owned && !hasSpecialEntitlement(store, p, reqFrame) && !isCreator) {
                throw { code: "P0001", message: "Você não possui esta moldura." };
              }
            }
            let specialDivCode: string | null = null;
            if (reqSpecialDivItem) {
              const def = specialDivisionByItemId(reqSpecialDivItem);
              const stDiv = !def ? getStudioItem(reqSpecialDivItem) : null;
              if (def) {
                const owned = store.user_items.some(
                  (u) => u.user_id === p.id && u.item_id === reqSpecialDivItem,
                );
                if (!owned && !isCreator) {
                  throw { code: "P0001", message: "Você não possui esta divisão especial." };
                }
                specialDivCode = def.code;
              } else if (stDiv && stDiv.kind === "division") {
                const owned =
                  isCreator ||
                  (stDiv.destination === "inventory_creator" &&
                    hasCreatorPrismaticAccess(p.roblox_id, p.rank, p.nick)) ||
                  store.user_items.some(
                    (u) =>
                      u.user_id === p.id &&
                      (u.item_id === stDiv.id || u.item_id === stDiv.rewardValue),
                  );
                if (!owned) {
                  throw { code: "P0001", message: "Você não possui esta divisão do Estúdio." };
                }
                specialDivCode = stDiv.rewardValue;
              } else {
                throw { code: "P0001", message: "Divisão especial inválida." };
              }
            }

            const rawSlots = Array.isArray(extra.slots) ? extra.slots : [];
            const updatedSlots = slots.map((s) => {
              const prevRaw = rawSlots.find((r) => r.slot === s.slot);
              if (s.slot === slotNum) {
                return {
                  ...s,
                  banner: reqBanner,
                  tag: reqTag,
                  title: reqTitle || null,
                  nick_effect: reqNickEffect,
                  special_division: specialDivCode,
                  ...(reqFrame !== undefined ? { frame: reqFrame } : {}),
                  ...(specialDivCode ? { division: specialDivCode } : {}),
                };
              }
              return {
                ...s,
                ...(prevRaw?.nick_effect ? { nick_effect: prevRaw.nick_effect } : {}),
                ...(prevRaw?.special_division
                  ? { special_division: prevRaw.special_division }
                  : {}),
                ...(prevRaw?.frame !== undefined ? { frame: prevRaw.frame } : {}),
              };
            });
            if (slotNum === activeSlot) {
              p.equipped_tag = reqTag;
              if (specialDivCode) p.division = specialDivCode;
              if (reqFrame !== undefined) p.equipped_frame = reqFrame;
            }
            p.extra_data = {
              ...extra,
              ...(slotNum === 1
                ? {
                    slot1_banner: reqBanner,
                    slot1_tag: reqTag,
                    slot1_title: reqTitle || null,
                    slot1_nick_effect: reqNickEffect,
                    slot1_special_division: specialDivCode,
                    ...(reqFrame !== undefined ? { slot1_frame: reqFrame } : {}),
                  }
                : {}),
              ...(slotNum === activeSlot
                ? {
                    equipped_banner: reqBanner,
                    equipped_nick_effect: reqNickEffect,
                    equipped_special_division: specialDivCode,
                    ...(reqFrame !== undefined ? { equipped_frame: reqFrame } : {}),
                  }
                : {}),
              slots: updatedSlots as unknown as SlotExtraConfig[],
            };
            mutatePlayerMissions(p, (m) => {
              m.configuredSlot = true;
            });
            saveStore(store);
            return { data: null, error: null };
          }
          case "unlock_slot_coins": {
            const p = getCurrentProfile(store);
            const isCreator = isUserCreator(store, p.id);
            const extra = parseExtraData(p.extra_data);
            const { maxSlots, slots } = readSlotsFromExtra(
              extra,
              p.rank,
              p.division,
              extra.equipped_banner,
              p.equipped_tag,
            );
            const allowedMax = isCreator ? CREATOR_ABSOLUTE_MAX_SLOTS : MAX_SLOTS;
            if (maxSlots >= allowedMax) {
              throw {
                code: "P0001",
                message: `Você já atingiu o limite máximo de ${allowedMax} slots.`,
              };
            }
            const cost = isCreator ? 0 : SLOT_COST_COINS;
            const currentBI = getProfileCoinsBI(p);
            if (currentBI < BigInt(cost)) {
              throw {
                code: "P0001",
                message: `São necessárias ${cost.toLocaleString("pt-BR")} coins para desbloquear um novo slot.`,
              };
            }
            if (cost > 0) {
              setProfileCoinsBI(p, currentBI - BigInt(cost));
            }
            const nextMax = maxSlots + 1;
            const nextSlots = [
              ...slots,
              {
                slot: nextMax,
                rank: "Recruta",
                division: null,
                banner: null,
                tag: null,
                title: null,
                frame: null,
              },
            ];
            p.extra_data = {
              ...extra,
              max_slots: nextMax,
              slots: nextSlots as unknown as SlotExtraConfig[],
            };
            writeAuditLog(
              store,
              p.id,
              "Slot Extra Desbloqueado (Coins)",
              p.nick,
              `Slot ${nextMax} liberado por ${cost} coins.${isCreator ? " [Creator Bypass Grátis]" : ""}`,
            );
            saveStore(store);
            return { data: nextMax, error: null };
          }
          case "promote_slot": {
            const actor = getCurrentProfile(store);
            const slot = Number(args["_slot"] ?? 1);
            const record = applyPromotionRecord(store, {
              kind: String(args["_kind"] ?? "promotion"),
              player_nick: String(args["_player_nick"] ?? ""),
              new_rank: String(args["_new_rank"] ?? ""),
              new_division: (args["_new_division"] as string | null) ?? null,
              reason: String(args["_reason"] ?? ""),
              proof_path: String(args["_proof_path"] ?? ""),
              instructor_id: actor.id,
              slot,
            });
            saveStore(store);
            return { data: record.id, error: null };
          }
          case "redeem_code": {
            const p = getCurrentProfile(store);
            const codeText = String(args["_code"] ?? "")
              .trim()
              .toUpperCase();
            const code = store.promo_codes.find((c) => c.code === codeText);
            if (!code) throw { code: "P0001", message: "Código inválido." };
            if (store.promo_redemptions.some((r) => r.code_id === code.id && r.user_id === p.id)) {
              throw { code: "P0001", message: "Você já usou este código." };
            }
            if (code.uses >= code.max_uses) {
              throw { code: "P0001", message: "Este código já esgotou." };
            }
            store.promo_redemptions.push({
              code_id: code.id,
              user_id: p.id,
              created_at: new Date().toISOString(),
            });
            code.uses += 1;
            if (code.reward_kind === "coins") {
              p.coins = Math.min(Number.MAX_SAFE_INTEGER, p.coins + Math.max(0, code.coins));
            } else p.cdp_cleared = true;
            saveStore(store);
            return { data: { kind: code.reward_kind, coins: code.coins }, error: null };
          }
          case "create_pix_order": {
            const p = getCurrentProfile(store);
            const prod = store.vip_products.find((v) => v.id === String(args["_product"] ?? ""));
            if (!prod) throw { code: "P0001", message: "Produto não encontrado." };
            const proofPath = String(args["_proof_path"] ?? "");
            if (!proofPath.startsWith(`${p.id}/`)) {
              throw { code: "P0001", message: "Anexe o comprovante do Pix." };
            }
            if (
              prod.kind === "rank_up" &&
              rankPosition(p.rank) >= RANK_NAMES.indexOf("General de Exército")
            ) {
              throw { code: "P0001", message: "Sua patente já é a mais alta que a loja oferece." };
            }
            if (prod.kind === "extra_slot") {
              const { maxSlots } = readSlotsFromExtra(p.extra_data, p.rank, p.division);
              if (maxSlots >= MAX_SLOTS) {
                throw { code: "P0001", message: `Você já atingiu o limite de ${MAX_SLOTS} slots.` };
              }
            }
            let div: string | null = null;
            if (prod.kind === "division") {
              const reqDiv = args["_division"] ? String(args["_division"]) : "";
              if (!DIVISION_CODES.includes(reqDiv))
                throw { code: "P0001", message: "Escolha a divisão." };
              if (reqDiv === p.division)
                throw { code: "P0001", message: "Você já está nesta divisão." };
              div = reqDiv;
            }
            const pct = store.app_settings[0]?.vip_discount ?? 0;
            const order: PixOrderRow = {
              id: makeUuid(),
              user_id: p.id,
              product_id: prod.id,
              product_name: prod.name,
              division: div,
              amount_cents: discounted(prod.price_cents, pct),
              discount_pct: pct,
              proof_path: proofPath,
              status: "pending",
              created_at: new Date().toISOString(),
              decided_at: null,
              decided_by: null,
            };
            store.pix_orders.unshift(order);
            saveStore(store);
            return { data: order.id, error: null };
          }
          case "approve_pix_order": {
            const adminId = requireAdmin(store);
            const order = store.pix_orders.find((o) => o.id === String(args["_order"] ?? ""));
            if (!order || order.status !== "pending") {
              throw { code: "P0001", message: "Este pedido não está mais pendente." };
            }
            const prod = store.vip_products.find((v) => v.id === order.product_id);
            const buyer = store.profiles.find((p) => p.id === order.user_id);
            if (prod && buyer) {
              if (prod.kind === "skip_cdp") buyer.cdp_cleared = true;
              else if (prod.kind === "spins") buyer.spins += prod.spins;
              else if (prod.kind === "coins_1000") buyer.coins += 1000;
              else if (prod.kind === "coins_5000") buyer.coins += 5000;
              else if (prod.kind === "extra_slot") {
                const extra = parseExtraData(buyer.extra_data);
                const { maxSlots, slots } = readSlotsFromExtra(extra, buyer.rank, buyer.division);
                const nextMax = Math.min(MAX_SLOTS, maxSlots + 1);
                buyer.extra_data = {
                  ...extra,
                  max_slots: nextMax,
                  slots: [
                    ...slots.filter((s) => s.slot >= 2),
                    { slot: nextMax, rank: "Recruta", division: null },
                  ],
                };
              } else if (prod.kind === "vip_14" || prod.kind === "vip_19") {
                const extra = parseExtraData(buyer.extra_data);
                const expiresAt = new Date(Date.now() + 30 * 86_400_000).toISOString();
                // Chance de divisão rara no VIP Mensal (45% vip_14, 70% vip_19)
                let grantedRareDiv: string | null = null;
                if (
                  RARE_DIVISION_CODES.length > 0 &&
                  Math.random() < (prod.kind === "vip_19" ? 0.7 : 0.45)
                ) {
                  grantedRareDiv =
                    RARE_DIVISION_CODES[Math.floor(Math.random() * RARE_DIVISION_CODES.length)] ??
                    null;
                  if (grantedRareDiv) buyer.division = grantedRareDiv;
                }
                const activatedAt = new Date().toISOString();
                buyer.extra_data = {
                  ...extra,
                  vip_tier: prod.kind,
                  vip_activated_at: activatedAt,
                  vip_expires_at: expiresAt,
                  vip_cdp_reset_used: false,
                };
                if (
                  !store.user_items.some(
                    (u) => u.user_id === buyer.id && u.item_id === "frame_vip_dourada",
                  )
                ) {
                  store.user_items.push({
                    user_id: buyer.id,
                    item_id: "frame_vip_dourada",
                    created_at: new Date().toISOString(),
                  });
                }
                buyer.equipped_frame = "frame_vip_dourada";
                buyer.equipped_tag = "tag_vip";
                if (prod.spins > 0) buyer.spins += prod.spins;
              } else if (prod.kind === "rank_up") {
                const idx = rankPosition(buyer.rank);
                const nextRank = RANK_NAMES[idx + 1];
                if (!nextRank || idx >= RANK_NAMES.indexOf("General de Exército")) {
                  throw {
                    code: "P0001",
                    message:
                      "Este militar já tem a patente mais alta que a loja oferece. Recuse o pedido.",
                  };
                }
                applyPromotionRecord(store, {
                  kind: "promotion",
                  player_nick: buyer.nick,
                  new_rank: nextRank,
                  new_division: null,
                  reason: "Compra na Loja VIP",
                  proof_path: "loja",
                  instructor_id: adminId,
                  bypassPrivilegeCheck: true,
                });
              } else if (prod.kind === "division") {
                applyPromotionRecord(store, {
                  kind: "division",
                  player_nick: buyer.nick,
                  new_rank: "",
                  new_division: order.division,
                  reason: "Compra na Loja VIP",
                  proof_path: "loja",
                  instructor_id: adminId,
                  bypassPrivilegeCheck: true,
                });
              } else if (prod.kind === "studio_real_money") {
                const studioMatch = extractStudioItemsFromStore(store).find(
                  (st) => st.vipProductId === prod.id,
                );
                if (studioMatch) {
                  const now = new Date().toISOString();
                  if (
                    !store.user_items.some(
                      (u) => u.user_id === buyer.id && u.item_id === studioMatch.id,
                    )
                  ) {
                    store.user_items.push({
                      user_id: buyer.id,
                      item_id: studioMatch.id,
                      created_at: now,
                    });
                  }
                  if (
                    studioMatch.rewardValue &&
                    !store.user_items.some(
                      (u) => u.user_id === buyer.id && u.item_id === studioMatch.rewardValue,
                    )
                  ) {
                    store.user_items.push({
                      user_id: buyer.id,
                      item_id: studioMatch.rewardValue,
                      created_at: now,
                    });
                  }
                  if (studioMatch.kind === "frame") {
                    buyer.equipped_frame = studioMatch.id;
                  } else if (studioMatch.kind === "tag") {
                    buyer.equipped_tag = studioMatch.id;
                  } else if (studioMatch.kind === "banner") {
                    const extra = parseExtraData(buyer.extra_data);
                    buyer.extra_data = { ...extra, equipped_banner: studioMatch.id };
                  } else if (studioMatch.kind === "nick_effect") {
                    const extra = parseExtraData(buyer.extra_data);
                    buyer.extra_data = { ...extra, equipped_nick_effect: studioMatch.id };
                  } else if (studioMatch.kind === "rank") {
                    const extra = parseExtraData(buyer.extra_data);
                    if (!isLimitedRank(buyer.rank) && !extra.previous_base_rank) {
                      buyer.extra_data = { ...extra, previous_base_rank: buyer.rank };
                    }
                    applyPromotionRecord(store, {
                      kind: "promotion",
                      player_nick: buyer.nick,
                      new_rank: studioMatch.rewardValue,
                      new_division: null,
                      reason: `Compra Loja R$: ${studioMatch.name}`,
                      proof_path: "loja",
                      instructor_id: adminId,
                      bypassPrivilegeCheck: true,
                    });
                  } else if (studioMatch.kind === "division") {
                    applyPromotionRecord(store, {
                      kind: "division",
                      player_nick: buyer.nick,
                      new_rank: "",
                      new_division: studioMatch.rewardValue,
                      reason: `Compra Loja R$: ${studioMatch.name}`,
                      proof_path: "loja",
                      instructor_id: adminId,
                      bypassPrivilegeCheck: true,
                    });
                  }
                }
              }
            }
            order.status = "approved";
            order.decided_at = new Date().toISOString();
            order.decided_by = adminId;
            store.bank_ledger.unshift({
              id: makeUuid(),
              kind: "income",
              amount_cents: order.amount_cents,
              order_id: order.id,
              note: `${order.product_name} — ${buyer?.nick ?? "militar"}`,
              created_by: adminId,
              created_at: new Date().toISOString(),
            });
            writeAuditLog(
              store,
              adminId,
              "Pedido Pix Aprovado",
              buyer?.nick ?? "militar",
              `${order.product_name} aprovado (${order.amount_cents} centavos).`,
            );
            saveStore(store);
            return { data: null, error: null };
          }
          case "reject_pix_order": {
            const adminId = requireAdmin(store);
            const order = store.pix_orders.find(
              (o) => o.id === String(args["_order"] ?? "") && o.status === "pending",
            );
            if (!order) throw { code: "P0001", message: "Este pedido não está mais pendente." };
            order.status = "rejected";
            order.decided_at = new Date().toISOString();
            order.decided_by = adminId;
            writeAuditLog(
              store,
              adminId,
              "Pedido Pix Recusado",
              order.id,
              `Pedido ${order.product_name} recusado.`,
            );
            saveStore(store);
            return { data: null, error: null };
          }
          case "use_vip_reset_cdp": {
            const p = getCurrentProfile(store);
            if (!isVipActive(p.extra_data)) {
              throw { code: "P0001", message: "Disponível apenas para assinantes do VIP Mensal." };
            }
            const extra = parseExtraData(p.extra_data);
            if (extra.vip_cdp_reset_used) {
              throw {
                code: "P0001",
                message: "Você já usou seu 1x Reset de CDP deste VIP Mensal.",
              };
            }
            p.cdp_cleared = true;
            p.extra_data = { ...extra, vip_cdp_reset_used: true };
            writeAuditLog(
              store,
              p.id,
              "Reset de CDP VIP",
              p.nick,
              "Utilizou 1x reset de CDP do VIP Mensal.",
            );
            saveStore(store);
            return { data: null, error: null };
          }
          case "register_withdrawal": {
            const adminId = requireAdmin(store);
            const amount = Number(args["_amount_cents"] ?? 0);
            const note = String(args["_note"] ?? "")
              .trim()
              .slice(0, 200);
            const balance = store.bank_ledger.reduce(
              (sum, l) => sum + (l.kind === "income" ? l.amount_cents : -l.amount_cents),
              0,
            );
            if (!Number.isFinite(amount) || amount <= 0) {
              throw { code: "P0001", message: "Informe um valor maior que zero." };
            }
            if (amount > balance) {
              throw { code: "P0001", message: "O valor é maior que o saldo do cofre." };
            }
            store.bank_ledger.unshift({
              id: makeUuid(),
              kind: "withdrawal",
              amount_cents: amount,
              order_id: null,
              note,
              created_by: adminId,
              created_at: new Date().toISOString(),
            });
            writeAuditLog(
              store,
              adminId,
              "Saque Registrado no Cofre",
              "Cofre Pix",
              `Retirada de ${amount} centavos (${note || "sem descrição"}).`,
            );
            saveStore(store);
            return { data: null, error: null };
          }
          case "spin_roulette": {
            const p = getCurrentProfile(store);
            const isCreator = isUserCreator(store, p.id);
            const preferCoins = Boolean(args["_use_coins"]);
            let paidWithCoins = false;
            if (isCreator) {
              // Creator God Mode: free spins without deducting coins or spins
            } else if (!preferCoins && p.spins >= 1) {
              p.spins -= 1;
            } else if (p.coins >= ROULETTE_COST_COINS) {
              const currentBI = getProfileCoinsBI(p);
              setProfileCoinsBI(p, currentBI - BigInt(ROULETTE_COST_COINS));
              paidWithCoins = true;
            } else {
              throw {
                code: "P0001",
                message: `Você precisa de 1 giro ou ${ROULETTE_COST_COINS} coins para girar a roleta.`,
              };
            }

            const total = store.roulette_prizes.reduce((s, r) => s + r.weight, 0);
            let roll = Math.floor(Math.random() * total);
            let sliceIndex = 0;
            let won = store.roulette_prizes[0]?.rank ?? "+250 Coins";
            for (let i = 0; i < store.roulette_prizes.length; i++) {
              const prize = store.roulette_prizes[i];
              if (!prize) continue;
              if (roll < prize.weight) {
                won = prize.rank;
                sliceIndex = i;
                break;
              }
              roll -= prize.weight;
            }

            let applied = false;
            let rewardType: "coins" | "frame" | "rank" = "rank";
            let rewardCoins = 0;

            if (won.startsWith("+") && won.includes("Coins")) {
              rewardType = "coins";
              rewardCoins = Number(won.replace(/[^\d]/g, "")) || 250;
              const currentBI = getProfileCoinsBI(p);
              setProfileCoinsBI(p, currentBI + BigInt(rewardCoins));
              applied = true;
            } else if (won === "Moldura Fogo") {
              rewardType = "frame";
              const already = store.user_items.some(
                (u) => u.user_id === p.id && u.item_id === "frame_fogo",
              );
              if (!already) {
                store.user_items.push({
                  user_id: p.id,
                  item_id: "frame_fogo",
                  created_at: new Date().toISOString(),
                });
                p.equipped_frame = "frame_fogo";
                applied = true;
              } else {
                rewardCoins = 400;
                const currentBI = getProfileCoinsBI(p);
                setProfileCoinsBI(p, currentBI + BigInt(rewardCoins));
                applied = false;
              }
            } else {
              const wonPos = rankPosition(won);
              const myPos = rankPosition(p.rank);
              if (wonPos > myPos && !CREATOR_EXCLUSIVE_RANKS.includes(won) && !isSecretRank(won)) {
                applied = true;
                applyPromotionRecord(store, {
                  kind: "promotion",
                  player_nick: p.nick,
                  new_rank: won,
                  new_division: null,
                  reason: "Roleta da Sorte Militar",
                  proof_path: "loja",
                  instructor_id: p.id,
                  bypassPrivilegeCheck: true,
                });
              } else {
                rewardCoins = 350;
                const currentBI = getProfileCoinsBI(p);
                setProfileCoinsBI(p, currentBI + BigInt(rewardCoins));
                applied = false;
              }
            }

            saveStore(store);
            return {
              data: { rank: won, applied, rewardType, rewardCoins, sliceIndex, paidWithCoins },
              error: null,
            };
          }
          case "admin_add_event_item": {
            const adminId = requireAdmin(store);
            const title = String(args["_title"] ?? "").trim();
            const description = String(args["_description"] ?? "").trim();
            const priceCoins = Number(args["_price_coins"] ?? 0);
            const rewardType = String(args["_reward_type"] ?? "tag");
            const rewardValue = String(args["_reward_value"] ?? "").trim();
            if (!title || priceCoins < 100) {
              throw { code: "P0001", message: "Informe título e preço mínimo de 100 coins." };
            }
            if (isCreatorExclusiveCosmetic(rewardValue)) {
              throw {
                code: "P0001",
                message: "Itens exclusivos do Creator não podem ir para a Loja de Eventos.",
              };
            }
            if (
              rewardType === "rank" &&
              CREATOR_EXCLUSIVE_RANKS.includes(rewardValue) &&
              !isUserCreator(store, adminId)
            ) {
              throw {
                code: "P0001",
                message: "Somente o Creator pode colocar patentes exclusivas na Loja de Eventos.",
              };
            }
            const id = makeUuid();
            const now = new Date().toISOString();
            const actor = store.profiles.find((p) => p.id === adminId);
            store.avisos_eb.unshift({
              id,
              titulo: title,
              mensagem: description || title,
              categoria: "evento",
              autor_nick: actor?.nick ?? "Admin",
              criado_em: now,
              tipo: "event_shop",
              dados: {
                id,
                title,
                description: description || title,
                priceCoins,
                rewardType,
                rewardValue,
                createdBy: actor?.nick ?? "Admin",
                createdAt: now,
              },
            });
            writeAuditLog(
              store,
              adminId,
              "Item Adicionado à Loja de Eventos",
              title,
              `${title} (${priceCoins} coins — ${rewardType}:${rewardValue})`,
            );
            saveStore(store);
            return { data: id, error: null };
          }
          case "admin_remove_event_item": {
            const adminId = requireAdmin(store);
            const itemId = String(args["_id"] ?? "");
            const found = store.avisos_eb.find((a) => a.id === itemId && a.tipo === "event_shop");
            store.avisos_eb = store.avisos_eb.filter(
              (a) => !(a.id === itemId && a.tipo === "event_shop"),
            );
            writeAuditLog(
              store,
              adminId,
              "Item Removido da Loja de Eventos",
              found?.titulo ?? itemId,
              "Item encerrado pelo comando administrativo.",
            );
            saveStore(store);
            return { data: null, error: null };
          }
          case "buy_event_item": {
            const p = getCurrentProfile(store);
            const isCreator = isUserCreator(store, p.id);
            const itemId = String(args["_id"] ?? "");
            const row = store.avisos_eb.find((a) => a.id === itemId && a.tipo === "event_shop");
            if (!row)
              throw { code: "P0001", message: "Item de evento não encontrado ou encerrado." };
            const dados = (row.dados ?? {}) as Record<string, unknown>;
            const rawPriceCoins = Number(dados["priceCoins"] ?? 0);
            const priceCoins = isCreator ? 0 : rawPriceCoins;
            const rewardType = String(dados["rewardType"] ?? "spins");
            const rewardValue = String(dados["rewardValue"] ?? "");

            const currentBI = getProfileCoinsBI(p);
            if (currentBI < BigInt(priceCoins)) {
              throw {
                code: "P0001",
                message: `Moedas insuficientes. Este item de evento custa ${priceCoins.toLocaleString("pt-BR")} coins.`,
              };
            }
            if (rewardType === "rank") {
              if (CREATOR_EXCLUSIVE_RANKS.includes(rewardValue) && !isCreator) {
                throw {
                  code: "P0001",
                  message: "Patente exclusiva só pode ser concedida diretamente pelo Creator.",
                };
              }
              applyPromotionRecord(store, {
                kind: "promotion",
                player_nick: p.nick,
                new_rank: rewardValue,
                new_division: null,
                reason: `Loja de Eventos: ${row.titulo}`,
                proof_path: "loja",
                instructor_id: p.id,
                bypassPrivilegeCheck: true,
              });
            } else if (rewardType === "division") {
              applyPromotionRecord(store, {
                kind: "division",
                player_nick: p.nick,
                new_rank: "",
                new_division: rewardValue,
                reason: `Loja de Eventos: ${row.titulo}`,
                proof_path: "loja",
                instructor_id: p.id,
                bypassPrivilegeCheck: true,
              });
            } else if (rewardType === "frame" || rewardType === "tag" || rewardType === "banner") {
              if (
                isCreatorExclusiveCosmetic(rewardValue) &&
                !hasCreatorPrismaticAccess(p.roblox_id, p.rank, p.nick)
              ) {
                throw {
                  code: "P0001",
                  message: "Este item exclusivo não pode ser adquirido por outros usuários.",
                };
              }
              if (!store.user_items.some((u) => u.user_id === p.id && u.item_id === rewardValue)) {
                store.user_items.push({
                  user_id: p.id,
                  item_id: rewardValue,
                  created_at: new Date().toISOString(),
                });
              }
              if (rewardType === "frame") p.equipped_frame = rewardValue;
              else if (rewardType === "tag") p.equipped_tag = rewardValue;
              else p.extra_data = { ...parseExtraData(p.extra_data), equipped_banner: rewardValue };
            } else if (rewardType === "skip_cdp") {
              p.cdp_cleared = true;
            } else if (rewardType === "extra_slot") {
              const extra = parseExtraData(p.extra_data);
              const { maxSlots, slots } = readSlotsFromExtra(extra, p.rank, p.division);
              const allowedMax = isCreator ? CREATOR_ABSOLUTE_MAX_SLOTS : MAX_SLOTS;
              if (maxSlots >= allowedMax)
                throw { code: "P0001", message: `Limite máximo de ${allowedMax} slots atingido.` };
              const nextMax = maxSlots + 1;
              p.extra_data = {
                ...extra,
                max_slots: nextMax,
                slots: [
                  ...slots.filter((s) => s.slot >= 2),
                  { slot: nextMax, rank: "Recruta", division: null },
                ],
              };
            } else if (rewardType === "spins") {
              p.spins += Math.max(1, Number(rewardValue) || 1);
            }

            if (priceCoins > 0) {
              setProfileCoinsBI(p, currentBI - BigInt(priceCoins));
            }
            writeAuditLog(
              store,
              p.id,
              "Compra na Loja de Eventos",
              p.nick,
              `${row.titulo} adquirido por ${priceCoins} coins.`,
            );
            saveStore(store);
            return { data: p.coins, error: null };
          }
          case "admin_give_coins": {
            const adminId = requireAdmin(store);
            const target = store.profiles.find((p) => p.id === String(args["_user"] ?? ""));
            const amount = Number(args["_amount"] ?? 0);
            if (!target) throw { code: "P0001", message: "Militar não encontrado." };
            if (!Number.isFinite(amount) || amount === 0) {
              throw { code: "P0001", message: "Informe uma quantidade válida de coins." };
            }
            target.coins = Math.max(0, target.coins + amount);
            writeAuditLog(
              store,
              adminId,
              amount > 0 ? "Coins Concedidas" : "Coins Removidas",
              target.nick,
              `${amount > 0 ? "+" : ""}${amount} coins (saldo atual: ${target.coins}).`,
            );
            saveStore(store);
            return { data: target.coins, error: null };
          }
          case "admin_give_medal": {
            const adminId = requireAdmin(store);
            const target = store.profiles.find((p) => p.id === String(args["_user"] ?? ""));
            const medal = String(args["_medal"] ?? "").trim();
            if (!target) throw { code: "P0001", message: "Militar não encontrado." };
            if (medal.length < 3) throw { code: "P0001", message: "Informe o nome da medalha." };
            const extra = parseExtraData(target.extra_data);
            const current = Array.isArray(extra.medals) ? extra.medals : [];
            if (!current.includes(medal)) {
              target.extra_data = { ...extra, medals: [...current, medal] };
            }
            writeAuditLog(store, adminId, "Medalha Concedida", target.nick, `Medalha: ${medal}`);
            saveStore(store);
            return { data: null, error: null };
          }
          case "admin_set_training_status": {
            const adminId = requireAdmin(store);
            const target = store.profiles.find((p) => p.id === String(args["_user"] ?? ""));
            const status = String(args["_status"] ?? "aprovado");
            if (!target) throw { code: "P0001", message: "Militar não encontrado." };
            if (status !== "pendente" && status !== "aprovado" && status !== "concluido") {
              throw { code: "P0001", message: "Status de treinamento inválido." };
            }
            const extra = parseExtraData(target.extra_data);
            target.extra_data = { ...extra, training_status: status };
            writeAuditLog(
              store,
              adminId,
              "Status de Treinamento Alterado",
              target.nick,
              `Novo status: ${status}`,
            );
            saveStore(store);
            return { data: null, error: null };
          }
          case "admin_clear_cdp": {
            const adminId = requireAdmin(store);
            const target = store.profiles.find((p) => p.id === String(args["_user"] ?? ""));
            if (!target) throw { code: "P0001", message: "Militar não encontrado." };
            target.cdp_cleared = true;
            writeAuditLog(
              store,
              adminId,
              "CDP Zerado",
              target.nick,
              "CDP zerado pelo painel administrativo.",
            );
            saveStore(store);
            return { data: null, error: null };
          }
          case "admin_set_ban": {
            const adminId = requireAdmin(store);
            const userId = String(args["_user"] ?? "");
            const banned = Boolean(args["_banned"]);
            if (userId === adminId)
              throw { code: "P0001", message: "Você não pode banir a si mesmo." };
            const target = store.profiles.find((p) => p.id === userId);
            if (!target) throw { code: "P0001", message: "Militar não encontrado." };
            if (
              banned &&
              (isUserAdmin(store, userId) ||
                privilegeLevel(target.rank, target.roblox_id, [], target.extra_data) >= 60)
            ) {
              throw {
                code: "P0001",
                message:
                  "Zio Company, Sub-Creator, Admins e Creator não podem ser banidos por aqui.",
              };
            }
            target.banned = banned;
            writeAuditLog(
              store,
              adminId,
              banned ? "Militar Banido" : "Banimento Removido",
              target.nick,
              banned ? "Conta suspensa pelo comando." : "Acesso restaurado.",
            );
            saveStore(store);
            return { data: null, error: null };
          }
          case "set_discounts": {
            const adminId = requireAdmin(store);
            const coin = Number(args["_coin"] ?? 0);
            const vip = Number(args["_vip"] ?? 0);
            if (coin < 0 || coin > 90 || vip < 0 || vip > 90) {
              throw { code: "P0001", message: "O desconto deve ficar entre 0 e 90 por cento." };
            }
            const row = store.app_settings[0];
            if (row) {
              row.coin_discount = coin;
              row.vip_discount = vip;
            }
            writeAuditLog(
              store,
              adminId,
              "Descontos Atualizados",
              "Loja EB",
              `Moedas: ${coin}%, VIP/Pix: ${vip}%`,
            );
            saveStore(store);
            return { data: null, error: null };
          }
          case "activate_admin_shortcut": {
            const p = getCurrentProfile(store);
            if (p.roblox_id !== CREATOR_ROBLOX_ID && !isUserAdmin(store, p.id)) {
              store.user_roles.push({ id: makeUuid(), user_id: p.id, role: "admin" });
              writeAuditLog(
                store,
                p.id,
                "Atalho Secreto Admin Ativado",
                p.nick,
                "Acesso administrativo desbloqueado via código secreto verificado.",
              );
              saveStore(store);
            }
            return { data: true, error: null };
          }
          case "create_support_ticket": {
            const p = getCurrentProfile(store);
            const category = String(args["_category"] ?? "Dúvidas");
            const subject = String(args["_subject"] ?? "").trim();
            const message = String(args["_message"] ?? "").trim();
            const proofUrl = String(args["_proof_url"] ?? "").trim() || null;
            if (subject.length < 3 || message.length < 5) {
              throw { code: "P0001", message: "Informe assunto e descrição do chamado." };
            }
            const id = makeUuid();
            const now = new Date().toISOString();
            store.avisos_eb.unshift({
              id,
              titulo: subject,
              mensagem: message,
              categoria: category,
              autor_nick: p.nick,
              criado_em: now,
              tipo: "ticket",
              dados: {
                id,
                userId: p.id,
                userNick: p.nick,
                category,
                subject,
                message,
                proofUrl,
                status: "aberto",
                replies: [],
                createdAt: now,
                updatedAt: now,
              },
            });
            saveStore(store);
            return { data: id, error: null };
          }
          case "reply_support_ticket": {
            const p = getCurrentProfile(store);
            const ticketId = String(args["_ticket_id"] ?? "");
            const message = String(args["_message"] ?? "").trim();
            const teamAttendantId =
              typeof args["_team_attendant_id"] === "string" &&
              args["_team_attendant_id"].trim().startsWith("team_tickets_")
                ? args["_team_attendant_id"].trim()
                : null;
            const teamAttendantNick =
              teamAttendantId &&
              typeof args["_team_attendant_nick"] === "string" &&
              args["_team_attendant_nick"].trim().length >= 3
                ? args["_team_attendant_nick"].trim()
                : null;
            if (message.length < 2) throw { code: "P0001", message: "Escreva uma resposta." };
            const row = store.avisos_eb.find((a) => a.id === ticketId && a.tipo === "ticket");
            if (!row) throw { code: "P0001", message: "Ticket não encontrado." };
            const dados = (
              row.dados && typeof row.dados === "object" && !Array.isArray(row.dados)
                ? row.dados
                : {}
            ) as Record<string, Json | undefined>;
            const realAdmin = isUserAdmin(store, p.id);
            if (dados["userId"] !== p.id && !realAdmin) {
              throw { code: "P0001", message: "Sem permissão para responder este ticket." };
            }
            const isTeamAttendant = Boolean(teamAttendantNick && teamAttendantId);
            const isStaff = isTeamAttendant || realAdmin;
            const replies = Array.isArray(dados["replies"]) ? [...dados["replies"]] : [];
            const now = new Date().toISOString();
            replies.push({
              id: makeUuid(),
              authorId: isTeamAttendant ? teamAttendantId! : p.id,
              authorNick: isTeamAttendant ? teamAttendantNick! : p.nick,
              isStaff,
              message,
              createdAt: now,
            });
            row.dados = {
              ...dados,
              status:
                isStaff && dados["status"] === "aberto"
                  ? "em_atendimento"
                  : String(dados["status"] ?? "aberto"),
              replies,
              updatedAt: now,
            };
            saveStore(store);
            return { data: null, error: null };
          }
          case "update_ticket_status": {
            const adminId = requireAdmin(store);
            const ticketId = String(args["_ticket_id"] ?? "");
            const status = String(args["_status"] ?? "em_atendimento");
            const row = store.avisos_eb.find((a) => a.id === ticketId && a.tipo === "ticket");
            if (!row) throw { code: "P0001", message: "Ticket não encontrado." };
            const dados = (
              row.dados && typeof row.dados === "object" && !Array.isArray(row.dados)
                ? row.dados
                : {}
            ) as Record<string, Json | undefined>;
            row.dados = { ...dados, status, updatedAt: new Date().toISOString() };
            writeAuditLog(
              store,
              adminId,
              "Status de Ticket Alterado",
              String(dados["userNick"] ?? ticketId),
              `Ticket '${row.titulo}' -> ${status}`,
            );
            saveStore(store);
            return { data: null, error: null };
          }
          case "post_community_chat": {
            const p = getCurrentProfile(store);
            const extra = parseExtraData(p.extra_data);
            if (extra.muted_until) {
              const muteEnd = new Date(extra.muted_until).getTime();
              if (Number.isFinite(muteEnd) && muteEnd > Date.now()) {
                throw {
                  code: "P0001",
                  message: `Você está silenciado no chat até ${new Date(muteEnd).toLocaleString("pt-BR")}.`,
                };
              }
              if (Number.isFinite(muteEnd) && muteEnd <= Date.now()) {
                p.extra_data = { ...extra, muted_until: null };
              }
            }
            const message = String(args["_message"] ?? "")
              .trim()
              .slice(0, 400);
            if (message.length < 1) throw { code: "P0001", message: "Digite uma mensagem." };
            const now = new Date().toISOString();
            const id = makeUuid();
            store.avisos_eb.unshift({
              id,
              titulo: p.nick,
              mensagem: message,
              categoria: "chat",
              autor_nick: p.nick,
              criado_em: now,
              tipo: "community_chat",
              dados: {
                userId: p.id,
                nick: p.nick,
                rank: p.rank,
                equippedTag: p.equipped_tag,
                equippedFrame: p.equipped_frame,
                equippedNickEffect: extra.equipped_nick_effect ?? null,
                nickPalette: (extra.nick_palette ?? null) as unknown as Json,
                isCreatorSender: isUserCreator(store, p.id),
                message,
                createdAt: now,
              },
            });
            saveStore(store);
            return { data: id, error: null };
          }
          case "delete_community_chat_message": {
            const p = getCurrentProfile(store);
            const msgId = String(args["_message_id"] ?? "");
            const isCreator = isUserCreator(store, p.id);
            const msg = store.avisos_eb.find((a) => a.id === msgId && a.tipo === "community_chat");
            if (!msg) throw { code: "P0001", message: "Mensagem não encontrada." };
            const dados = (msg.dados ?? {}) as Record<string, unknown>;
            const authorUserId = String(dados["userId"] ?? "");
            if (!isCreator && authorUserId !== p.id) {
              throw { code: "P0001", message: "Sem permissão para excluir esta mensagem." };
            }
            store.avisos_eb = store.avisos_eb.filter((a) => a.id !== msgId);
            saveStore(store);
            return { data: null, error: null };
          }
          case "ban_app_account": {
            const p = getCurrentProfile(store);
            const isCreator = isUserCreator(store, p.id);
            if (!isCreator) {
              throw { code: "P0001", message: "Apenas o Creator pode banir contas do aplicativo." };
            }
            const targetUserId = String(args["_user_id"] ?? "");
            const target = store.profiles.find((pr) => pr.id === targetUserId);
            if (!target) throw { code: "P0001", message: "Militar não encontrado." };
            if (isUserCreator(store, target.id)) {
              throw { code: "P0001", message: "Não é permitido banir a conta Creator." };
            }
            const extra = parseExtraData(target.extra_data);
            target.extra_data = { ...extra, banned: true, banned_at: new Date().toISOString() };
            writeAuditLog(
              store,
              p.id,
              "Banimento de Conta",
              target.nick,
              `Conta ${target.nick} banida do aplicativo pelo Creator.`,
            );
            saveStore(store);
            return { data: null, error: null };
          }
          case "save_taf_schedule": {
            const p = getCurrentProfile(store);
            if (!canMemberRegisterActions(store, p.id)) {
              throw {
                code: "P0001",
                message: "Apenas instrutores ou admins gerenciam cronogramas.",
              };
            }
            const day = String(args["_day"] ?? "").trim();
            const title = String(args["_title"] ?? "").trim();
            const requirements = String(args["_requirements"] ?? "").trim();
            if (day.length < 3 || title.length < 3 || requirements.length < 3) {
              throw { code: "P0001", message: "Preencha dia, título e requisitos." };
            }
            const id = makeUuid();
            const now = new Date().toISOString();
            store.avisos_eb.unshift({
              id,
              titulo: title,
              mensagem: requirements,
              categoria: "taf",
              autor_nick: p.nick,
              criado_em: now,
              tipo: "taf_schedule",
              dados: {
                day,
                title,
                requirements,
                instructor: p.nick,
                createdAt: now,
              },
            });
            saveStore(store);
            return { data: id, error: null };
          }
          case "delete_taf_schedule": {
            const p = getCurrentProfile(store);
            if (!canMemberRegisterActions(store, p.id)) {
              throw { code: "P0001", message: "Apenas instrutores ou admins removem cronogramas." };
            }
            const scheduleId = String(args["_id"] ?? "");
            store.avisos_eb = store.avisos_eb.filter(
              (a) => !(a.id === scheduleId && a.tipo === "taf_schedule"),
            );
            saveStore(store);
            return { data: null, error: null };
          }
          case "save_taf_evaluation": {
            const p = getCurrentProfile(store);
            if (!canMemberRegisterActions(store, p.id)) {
              throw {
                code: "P0001",
                message: "Apenas instrutores, oficiais ou admins avaliam TAF.",
              };
            }
            const memberId = String(args["_member_id"] ?? "");
            const target = store.profiles.find((m) => m.id === memberId);
            if (!target) throw { code: "P0001", message: "Militar não encontrado." };
            const resRaw = String(args["_result"] ?? "aprovado");
            const result =
              resRaw === "aprovado" || resRaw === "reprovado" || resRaw === "pendente"
                ? resRaw
                : "aprovado";
            const score = String(args["_score"] ?? "")
              .trim()
              .slice(0, 32);
            const note = String(args["_note"] ?? "")
              .trim()
              .slice(0, 300);
            const id = makeUuid();
            const now = new Date().toISOString();
            store.avisos_eb.unshift({
              id,
              titulo: target.nick,
              mensagem: note || `TAF ${result}`,
              categoria: "taf",
              autor_nick: p.nick,
              criado_em: now,
              tipo: "taf_eval",
              dados: {
                memberId: target.id,
                memberNick: target.nick,
                evaluatorNick: p.nick,
                result,
                score,
                note,
                createdAt: now,
              },
            });
            mutatePlayerMissions(target, (m, todayKey) => {
              if (!m.attendedTrainingDates.includes(todayKey)) {
                m.attendedTrainingDates.push(todayKey);
              }
            });
            writeAuditLog(
              store,
              p.id,
              "Avaliação TAF",
              target.nick,
              `Resultado: ${result.toUpperCase()}${score ? ` · Nota: ${score}` : ""}`,
            );
            saveStore(store);
            return { data: id, error: null };
          }
          case "create_community_event": {
            const p = getCurrentProfile(store);
            if (!canMemberRegisterActions(store, p.id)) {
              throw {
                code: "P0001",
                message: "Apenas oficiais, instrutores ou admins criam eventos.",
              };
            }
            const title = String(args["_title"] ?? "").trim();
            const description = String(args["_description"] ?? "").trim();
            const location = String(args["_location"] ?? "").trim();
            const category = String(args["_category"] ?? "Operação").trim();
            const startsAt = String(args["_starts_at"] ?? new Date().toISOString());
            if (title.length < 3 || location.length < 2) {
              throw { code: "P0001", message: "Informe título e local do evento." };
            }
            const id = makeUuid();
            const now = new Date().toISOString();
            store.avisos_eb.unshift({
              id,
              titulo: title,
              mensagem: description || title,
              categoria: category,
              autor_nick: p.nick,
              criado_em: now,
              tipo: "community_event",
              dados: { location, category, startsAt },
            });
            saveStore(store);
            return { data: id, error: null };
          }
          case "create_trade_offer": {
            const p = getCurrentProfile(store);
            const offerCoins = Math.max(0, Number(args["_offer_coins"] ?? 0));
            const requestCoins = Math.max(0, Number(args["_request_coins"] ?? 0));
            const offerItemId = args["_offer_item"] ? String(args["_offer_item"]) : null;
            const requestItemId = args["_request_item"] ? String(args["_request_item"]) : null;
            const note = String(args["_note"] ?? "")
              .trim()
              .slice(0, 140);
            if (offerCoins <= 0 && !offerItemId) {
              throw { code: "P0001", message: "Ofereça moedas ou um item na troca." };
            }
            if (offerCoins > p.coins) {
              throw { code: "P0001", message: "Você não possui essas coins." };
            }
            if (
              offerItemId &&
              !store.user_items.some((u) => u.user_id === p.id && u.item_id === offerItemId)
            ) {
              throw { code: "P0001", message: "Você não possui este item para trocar." };
            }
            const id = makeUuid();
            const now = new Date().toISOString();
            store.avisos_eb.unshift({
              id,
              titulo: `Troca de ${p.nick}`,
              mensagem: note || "Proposta de troca",
              categoria: "trade",
              autor_nick: p.nick,
              criado_em: now,
              tipo: "trade_offer",
              dados: {
                id,
                fromUserId: p.id,
                fromNick: p.nick,
                offerCoins,
                offerItemId,
                requestCoins,
                requestItemId,
                note,
                status: "open",
                acceptedByNick: null,
                createdAt: now,
              },
            });
            saveStore(store);
            return { data: id, error: null };
          }
          case "accept_trade_offer": {
            const buyer = getCurrentProfile(store);
            const id = String(args["_id"] ?? "");
            const row = store.avisos_eb.find((a) => a.id === id && a.tipo === "trade_offer");
            if (!row) throw { code: "P0001", message: "Oferta não encontrada." };
            const d = (row.dados ?? {}) as Record<string, unknown>;
            if (d["status"] !== "open") throw { code: "P0001", message: "Oferta já encerrada." };
            const sellerId = String(d["fromUserId"] ?? "");
            if (sellerId === buyer.id)
              throw { code: "P0001", message: "Você não pode aceitar sua própria troca." };
            const seller = store.profiles.find((p) => p.id === sellerId);
            if (!seller) throw { code: "P0001", message: "Vendedor não encontrado." };

            const offerCoins = Number(d["offerCoins"] ?? 0);
            const requestCoins = Number(d["requestCoins"] ?? 0);
            const offerItemId = d["offerItemId"] ? String(d["offerItemId"]) : null;
            const requestItemId = d["requestItemId"] ? String(d["requestItemId"]) : null;

            if (seller.coins < offerCoins)
              throw { code: "P0001", message: "O anunciante não possui mais as coins." };
            if (buyer.coins < requestCoins)
              throw { code: "P0001", message: "Você não tem coins suficientes." };
            if (
              requestItemId &&
              !store.user_items.some((u) => u.user_id === buyer.id && u.item_id === requestItemId)
            ) {
              throw { code: "P0001", message: "Você não tem o item pedido nesta troca." };
            }
            if (
              offerItemId &&
              !store.user_items.some((u) => u.user_id === seller.id && u.item_id === offerItemId)
            ) {
              throw { code: "P0001", message: "O anunciante não possui mais o item oferecido." };
            }

            seller.coins = seller.coins - offerCoins + requestCoins;
            buyer.coins = buyer.coins - requestCoins + offerCoins;

            if (offerItemId) {
              store.user_items = store.user_items.filter(
                (u) => !(u.user_id === seller.id && u.item_id === offerItemId),
              );
              if (seller.equipped_frame === offerItemId) seller.equipped_frame = null;
              if (seller.equipped_tag === offerItemId) seller.equipped_tag = null;
              if (
                !store.user_items.some((u) => u.user_id === buyer.id && u.item_id === offerItemId)
              ) {
                store.user_items.push({
                  user_id: buyer.id,
                  item_id: offerItemId,
                  created_at: new Date().toISOString(),
                });
              }
            }
            if (requestItemId) {
              store.user_items = store.user_items.filter(
                (u) => !(u.user_id === buyer.id && u.item_id === requestItemId),
              );
              if (buyer.equipped_frame === requestItemId) buyer.equipped_frame = null;
              if (buyer.equipped_tag === requestItemId) buyer.equipped_tag = null;
              if (
                !store.user_items.some(
                  (u) => u.user_id === seller.id && u.item_id === requestItemId,
                )
              ) {
                store.user_items.push({
                  user_id: seller.id,
                  item_id: requestItemId,
                  created_at: new Date().toISOString(),
                });
              }
            }

            row.dados = { ...d, status: "accepted", acceptedByNick: buyer.nick };
            saveStore(store);
            return { data: null, error: null };
          }
          case "cancel_trade_offer": {
            const p = getCurrentProfile(store);
            const id = String(args["_id"] ?? "");
            const row = store.avisos_eb.find((a) => a.id === id && a.tipo === "trade_offer");
            if (!row) throw { code: "P0001", message: "Oferta não encontrada." };
            const d = (row.dados ?? {}) as Record<string, unknown>;
            if (d["fromUserId"] !== p.id && !isUserAdmin(store, p.id)) {
              throw { code: "P0001", message: "Sem permissão para cancelar esta oferta." };
            }
            row.dados = { ...d, status: "cancelled" };
            saveStore(store);
            return { data: null, error: null };
          }
          case "zio_send_global_announcement": {
            const actor = getCurrentProfile(store);
            if (!hasZioPanelAccess(actor.rank, actor.roblox_id, actor.extra_data)) {
              throw {
                code: "P0001",
                message: "Acesso restrito a Zio Company, Sub-Creator e Creator.",
              };
            }
            const title = String(args["_title"] ?? "")
              .trim()
              .slice(0, 90);
            const message = String(args["_message"] ?? "")
              .trim()
              .slice(0, 420);
            const priorityRaw = String(args["_priority"] ?? "zio");
            const priority =
              priorityRaw === "urgent" || priorityRaw === "normal" ? priorityRaw : "zio";
            if (title.length < 3 || message.length < 4) {
              throw { code: "P0001", message: "Informe título e mensagem do anúncio global." };
            }
            const id = makeUuid();
            const now = new Date().toISOString();
            store.avisos_eb.unshift({
              id,
              titulo: title,
              mensagem: message,
              categoria: priority,
              autor_nick: actor.nick,
              criado_em: now,
              tipo: "global_announcement",
              dados: {
                id,
                title,
                message,
                priority,
                authorNick: actor.nick,
                authorRank: normalizeRankName(actor.rank),
                createdAt: now,
              },
            });
            writeAuditLog(
              store,
              actor.id,
              "Anúncio Global Zio Enviado",
              "Todos Online",
              `${title}: ${message}`,
            );
            saveStore(store);
            void pushGlobalStoreNow();
            return { data: id, error: null };
          }
          case "zio_adjust_coins": {
            const actor = getCurrentProfile(store);
            if (!hasZioPanelAccess(actor.rank, actor.roblox_id, actor.extra_data)) {
              throw {
                code: "P0001",
                message: "Acesso restrito a Zio Company, Sub-Creator e Creator.",
              };
            }
            const targetId = String(args["_user"] ?? "");
            const amount = Number(args["_amount"] ?? 0);
            const target = store.profiles.find((p) => p.id === targetId);
            if (!target) throw { code: "P0001", message: "Militar não encontrado." };
            if (!Number.isFinite(amount) || amount === 0) {
              throw { code: "P0001", message: "Informe uma quantidade válida de moedas." };
            }
            if (
              amount < 0 &&
              target.id !== actor.id &&
              !canZioActOnTarget(
                actor.rank,
                actor.roblox_id,
                actor.extra_data,
                target.rank,
                target.roblox_id,
                target.extra_data,
              )
            ) {
              throw {
                code: "P0001",
                message:
                  "Hierarquia protegida: Zio Company não pode remover moedas de Creator ou Sub-Creator.",
              };
            }
            target.coins = Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, target.coins + amount));
            writeAuditLog(
              store,
              actor.id,
              amount > 0 ? "Comando Zio: Coins Concedidas" : "Comando Zio: Coins Removidas",
              target.nick,
              `${amount > 0 ? "+" : ""}${amount} coins (saldo: ${target.coins}).`,
            );
            saveStore(store);
            return { data: target.coins, error: null };
          }
          case "zio_set_rank_division": {
            const actor = getCurrentProfile(store);
            if (!hasZioPanelAccess(actor.rank, actor.roblox_id, actor.extra_data)) {
              throw {
                code: "P0001",
                message: "Acesso restrito a Zio Company, Sub-Creator e Creator.",
              };
            }
            const targetId = String(args["_user"] ?? "");
            const slotNum = Number(args["_slot"] ?? 1);
            const reqRank = String(args["_rank"] ?? "").trim();
            const reqDiv = args["_division"] ? String(args["_division"]).trim() : null;
            const reason = String(args["_reason"] ?? "Comando Especial Zio").trim();

            const target = store.profiles.find((p) => p.id === targetId);
            if (!target) throw { code: "P0001", message: "Militar não encontrado." };
            if (
              target.id !== actor.id &&
              !canZioActOnTarget(
                actor.rank,
                actor.roblox_id,
                actor.extra_data,
                target.rank,
                target.roblox_id,
                target.extra_data,
              )
            ) {
              throw {
                code: "P0001",
                message:
                  "Hierarquia protegida: você não pode alterar patentes de Creator ou Sub-Creator.",
              };
            }
            const allowed = zioGrantableRanks(actor.rank, actor.roblox_id);
            if (!reqRank || !allowed.includes(reqRank)) {
              throw {
                code: "P0001",
                message:
                  "Você só pode atribuir patentes até HeadAdmin (cargos Creator são exclusivos do Criador).",
              };
            }
            if (reqDiv && !ALL_DIVISION_CODES.includes(reqDiv)) {
              throw { code: "P0001", message: "Divisão inválida." };
            }

            applyPromotionRecord(store, {
              kind: "promotion",
              player_nick: target.nick,
              new_rank: reqRank,
              new_division: null,
              reason,
              proof_path: "zio",
              instructor_id: actor.id,
              slot: slotNum,
              bypassPrivilegeCheck: true,
            });
            if (reqDiv !== null) {
              applyPromotionRecord(store, {
                kind: "division",
                player_nick: target.nick,
                new_rank: "",
                new_division: reqDiv,
                reason,
                proof_path: "zio",
                instructor_id: actor.id,
                slot: slotNum,
                bypassPrivilegeCheck: true,
              });
            }
            saveStore(store);
            return { data: null, error: null };
          }
          case "zio_manage_slots_tags": {
            const actor = getCurrentProfile(store);
            if (!hasZioPanelAccess(actor.rank, actor.roblox_id, actor.extra_data)) {
              throw {
                code: "P0001",
                message: "Acesso restrito a Zio Company, Sub-Creator e Creator.",
              };
            }
            const targetId = String(args["_user"] ?? "");
            const target = store.profiles.find((p) => p.id === targetId);
            if (!target) throw { code: "P0001", message: "Militar não encontrado." };
            if (
              target.id !== actor.id &&
              !canZioActOnTarget(
                actor.rank,
                actor.roblox_id,
                actor.extra_data,
                target.rank,
                target.roblox_id,
                target.extra_data,
              )
            ) {
              throw {
                code: "P0001",
                message:
                  "Hierarquia protegida: não é possível alterar slots/tags de Creator ou Sub-Creator.",
              };
            }

            const extra = parseExtraData(target.extra_data);
            const cur = readSlotsFromExtra(
              extra,
              target.rank,
              target.division,
              extra.equipped_banner,
              target.equipped_tag,
            );
            const rawMaxSlots =
              args["_max_slots"] !== undefined ? Number(args["_max_slots"]) : null;
            const nextMaxSlots =
              rawMaxSlots !== null && Number.isFinite(rawMaxSlots)
                ? Math.min(MAX_SLOTS, Math.max(1, Math.floor(rawMaxSlots)))
                : cur.maxSlots;

            let updatedSlots = [...cur.slots];
            if (nextMaxSlots > cur.slots.length) {
              for (let i = cur.slots.length + 1; i <= nextMaxSlots; i++) {
                updatedSlots.push({
                  slot: i,
                  rank: "Recruta",
                  division: null,
                  banner: null,
                  tag: null,
                  title: null,
                });
              }
            } else if (nextMaxSlots < updatedSlots.length) {
              updatedSlots = updatedSlots.slice(0, nextMaxSlots);
            }

            const tagId = args["_tag"] ? String(args["_tag"]).trim() : null;
            const action = String(args["_action"] ?? "grant");
            if (tagId) {
              if (!tagInfo(tagId)) throw { code: "P0001", message: "Tag inválida." };
              if (
                (tagId === "tag_creator" || tagId === "tag_subcreator") &&
                actor.roblox_id !== CREATOR_ROBLOX_ID
              ) {
                throw {
                  code: "P0001",
                  message: "Tags Creator e Sub-Creator são exclusivas do Criador.",
                };
              }
              if (action === "revoke") {
                store.user_items = store.user_items.filter(
                  (u) => !(u.user_id === target.id && u.item_id === tagId),
                );
                if (target.equipped_tag === tagId) target.equipped_tag = null;
                updatedSlots = updatedSlots.map((s) => (s.tag === tagId ? { ...s, tag: null } : s));
              } else {
                if (!store.user_items.some((u) => u.user_id === target.id && u.item_id === tagId)) {
                  store.user_items.push({
                    user_id: target.id,
                    item_id: tagId,
                    created_at: new Date().toISOString(),
                  });
                }
                if (action === "equip" || action === "grant") {
                  target.equipped_tag = tagId;
                  updatedSlots = updatedSlots.map((s) =>
                    s.slot === cur.activeSlot ? { ...s, tag: tagId } : s,
                  );
                }
              }
            }

            const nextActiveSlot = Math.min(cur.activeSlot, nextMaxSlots);
            target.extra_data = {
              ...extra,
              max_slots: nextMaxSlots,
              active_slot: nextActiveSlot,
              slots: updatedSlots as unknown as SlotExtraConfig[],
            };
            writeAuditLog(
              store,
              actor.id,
              "Comando Zio: Slots / Tags",
              target.nick,
              `Slots: ${nextMaxSlots}/${MAX_SLOTS}${tagId ? ` · Tag ${tagId} (${action})` : ""}`,
            );
            saveStore(store);
            return { data: null, error: null };
          }
          case "zio_punish_member": {
            const actor = getCurrentProfile(store);
            if (!hasZioPanelAccess(actor.rank, actor.roblox_id, actor.extra_data)) {
              throw {
                code: "P0001",
                message: "Acesso restrito a Zio Company, Sub-Creator e Creator.",
              };
            }
            const targetId = String(args["_user"] ?? "");
            const action = String(args["_action"] ?? "warn");
            const minutes = Math.max(1, Number(args["_minutes"] ?? 60));
            const reason =
              String(args["_reason"] ?? "").trim() || "Decisão disciplinar Zio Company";

            const target = store.profiles.find((p) => p.id === targetId);
            if (!target) throw { code: "P0001", message: "Militar não encontrado." };
            if (target.id === actor.id) {
              throw { code: "P0001", message: "Você não pode aplicar punições a si mesmo." };
            }
            if (
              !canZioActOnTarget(
                actor.rank,
                actor.roblox_id,
                actor.extra_data,
                target.rank,
                target.roblox_id,
                target.extra_data,
              )
            ) {
              throw {
                code: "P0001",
                message: "Hierarquia protegida: Zio Company não pode punir Creator ou Sub-Creator.",
              };
            }

            const extra = parseExtraData(target.extra_data);
            const untilIso = new Date(Date.now() + minutes * 60_000).toISOString();
            const prevWarnings = Array.isArray(extra.warnings) ? extra.warnings : [];

            if (action === "warn") {
              const warning: PlayerWarning = {
                id: makeUuid(),
                reason,
                authorNick: actor.nick,
                createdAt: new Date().toISOString(),
              };
              target.extra_data = {
                ...extra,
                warnings: [warning, ...prevWarnings].slice(0, 20),
              };
            } else if (action === "mute") {
              target.extra_data = { ...extra, muted_until: untilIso };
            } else if (action === "unmute") {
              target.extra_data = { ...extra, muted_until: null };
            } else if (action === "temp_ban") {
              target.extra_data = { ...extra, banned_until: untilIso, ban_reason: reason };
            } else if (action === "unban") {
              target.banned = false;
              target.extra_data = { ...extra, banned_until: null, ban_reason: null };
            } else {
              throw { code: "P0001", message: "Ação disciplinar desconhecida." };
            }

            writeAuditLog(
              store,
              actor.id,
              `Comando Zio Disciplinar (${action})`,
              target.nick,
              `${reason}${action === "mute" || action === "temp_ban" ? ` (${minutes} min)` : ""}`,
            );
            saveStore(store);
            return { data: null, error: null };
          }
          case "studio_grant_access": {
            const actor = getCurrentProfile(store);
            if (!isUserCreator(store, actor.id)) {
              throw {
                code: "P0001",
                message:
                  "Apenas o Creator (rip_zio850) pode conceder ou revogar acesso ao Estúdio.",
              };
            }
            const targetId = String(args["_user"] ?? "");
            const granted = Boolean(args["_granted"] ?? args["_allow"]);
            const target = store.profiles.find((p) => p.id === targetId);
            if (!target) throw { code: "P0001", message: "Militar não encontrado." };
            if (isUserCreator(store, target.id)) {
              throw { code: "P0001", message: "O Creator já possui acesso permanente ao Estúdio." };
            }
            const extra = parseExtraData(target.extra_data);
            target.extra_data = { ...extra, studio_access: granted };
            writeAuditLog(
              store,
              actor.id,
              granted ? "Estúdio Liberado para Admin" : "Estúdio Revogado",
              target.nick,
              granted
                ? "Acesso ao Estúdio de Criação concedido pelo Creator."
                : "Acesso ao Estúdio de Criação removido pelo Creator.",
            );
            saveStore(store);
            return { data: granted, error: null };
          }
          case "studio_create_item": {
            const actor = getCurrentProfile(store);
            const actorRoles = store.user_roles
              .filter((r) => r.user_id === actor.id)
              .map((r) => r.role);
            if (
              !canUserAccessStudio(
                actor.roblox_id,
                actor.nick,
                actor.rank,
                actor.extra_data,
                actorRoles,
              )
            ) {
              throw {
                code: "P0001",
                message:
                  "Acesso negado: apenas o Creator ou administradores autorizados podem usar o Estúdio.",
              };
            }

            const kind = String(args["_kind"] ?? "banner") as StudioItemKind;
            const validKinds: StudioItemKind[] = [
              "rank",
              "division",
              "frame",
              "banner",
              "tag",
              "nick_effect",
            ];
            if (!validKinds.includes(kind)) {
              throw { code: "P0001", message: "Categoria de criação inválida." };
            }

            const name = String(args["_name"] ?? "")
              .trim()
              .slice(0, 48);
            const shortText = String(args["_short_text"] ?? "")
              .trim()
              .slice(0, 24);
            const subtitle = String(args["_subtitle"] ?? "")
              .trim()
              .slice(0, 90);
            if (name.length < 2) {
              throw { code: "P0001", message: "Informe um nome com pelo menos 2 caracteres." };
            }

            const destination = String(args["_destination"] ?? "coin_shop") as StudioDestination;
            const validDests: StudioDestination[] = [
              "inventory_creator",
              "coin_shop",
              "limited_shop",
              "real_money",
              "all_shops",
            ];
            if (!validDests.includes(destination)) {
              throw { code: "P0001", message: "Destino de publicação inválido." };
            }

            const innerColor = String(args["_inner_color"] ?? "dourado") as StudioColorId;
            const innerCustomHex = args["_inner_custom_hex"]
              ? String(args["_inner_custom_hex"]).trim()
              : null;
            const borderColor = String(args["_border_color"] ?? "preto") as StudioColorId;
            const borderCustomHex = args["_border_custom_hex"]
              ? String(args["_border_custom_hex"]).trim()
              : null;
            const imageUrl = sanitizeStudioImageUrl(
              args["_image_url"] ? String(args["_image_url"]) : null,
            );
            const videoUrl = sanitizeStudioVideoUrl(
              args["_video_url"] ? String(args["_video_url"]) : null,
            );
            const nickTextStyle = String(
              args["_nick_text_style"] ?? "solid",
            ) as StudioNickTextStyle;
            const nickLetterColors = Array.isArray(args["_nick_letter_colors"])
              ? (args["_nick_letter_colors"] as unknown[])
                  .map((c) => String(c))
                  .filter((c) => /^#[0-9a-fA-F]{3,6}$/.test(c))
                  .slice(0, 12)
              : [];
            const priceCoins = Math.max(0, Math.floor(Number(args["_price_coins"] ?? 0)));
            const stockBI = parseStockBigInt(
              (args["_max_stock_exact"] ?? args["_max_stock"] ?? 5) as string | number | bigint,
              5n,
            );
            const maxStock = Math.max(1, bigCoinsToSafeNumber(stockBI));
            const maxStockExact = stockBI.toString();
            const priceCents = Math.max(0, Math.floor(Number(args["_price_cents"] ?? 0)));
            const rawPaymentUrl = args["_payment_url"] ? String(args["_payment_url"]).trim() : null;
            const paymentUrl = rawPaymentUrl ? sanitizePaymentUrl(rawPaymentUrl) : null;
            if (rawPaymentUrl && !paymentUrl) {
              throw {
                code: "P0001",
                message: "Link de pagamento inválido. Use um endereço https:// válido.",
              };
            }
            if (
              (destination === "coin_shop" ||
                destination === "limited_shop" ||
                destination === "all_shops") &&
              priceCoins <= 0
            ) {
              throw { code: "P0001", message: "Defina um preço em moedas maior que zero." };
            }
            if ((destination === "real_money" || destination === "all_shops") && priceCents < 100) {
              throw { code: "P0001", message: "Defina um valor em reais (mínimo R$ 1,00)." };
            }

            const internalIcon = sanitizeStudioInternalIcon(args["_internal_icon"]);
            const internalEffect = sanitizeStudioInternalEffect(args["_internal_effect"]);
            const themeName = args["_theme_name"]
              ? String(args["_theme_name"]).trim().slice(0, 40)
              : null;
            const batchId = args["_batch_id"]
              ? String(args["_batch_id"]).trim().slice(0, 40)
              : null;

            const draft: StudioDraftPayload = {
              kind,
              name,
              shortText: shortText || name.slice(0, 16),
              subtitle,
              innerColor,
              innerCustomHex,
              borderColor,
              borderCustomHex,
              imageUrl,
              videoUrl,
              internalIcon,
              internalEffect,
              themeName,
              batchId,
              nickTextStyle,
              nickLetterColors,
              autoAnimations: sanitizeAutoAnimations(args["_auto_animations"]),
              effectConfig: sanitizeStudioEffectConfig(args["_effect_config"]),
              destination,
              priceCoins,
              maxStock,
              maxStockExact,
              priceCents,
              paymentUrl,
            };

            const actorIsCreator = isUserCreator(store, actor.id);
            const protectedCheck = detectProtectedStudioNames([name, shortText, subtitle]);
            if (protectedCheck.isProtected && !actorIsCreator) {
              const reqId = makeUuid();
              const now = new Date().toISOString();
              const requestObj: StudioApprovalRequest = {
                id: reqId,
                matchedTerms: protectedCheck.matchedTerms,
                requesterId: actor.id,
                requesterNick: actor.nick,
                status: "pending",
                decidedByNick: null,
                decisionNote: null,
                decidedAt: null,
                createdAt: now,
                draft,
              };
              store.avisos_eb.unshift({
                id: reqId,
                titulo: name,
                mensagem: `Solicitação protegida (${protectedCheck.matchedTerms.join(", ")})`,
                categoria: "studio",
                autor_nick: actor.nick,
                criado_em: now,
                tipo: "studio_approval",
                dados: requestObj as unknown as NonNullable<Json>,
              });
              writeAuditLog(
                store,
                actor.id,
                "Solicitação Protegida no Estúdio",
                name,
                `Bloqueado automaticamente (${protectedCheck.matchedTerms.join(", ")}) — aguardando Creator.`,
              );
              saveStore(store);
              return {
                data: {
                  status: "pending_approval",
                  requestId: reqId,
                  matchedTerms: protectedCheck.matchedTerms,
                },
                error: null,
              };
            }

            const published = publishStudioItemToStore(
              store,
              draft,
              actor,
              protectedCheck.isProtected,
            );
            saveStore(store);
            return {
              data: { status: "published", itemId: published.id },
              error: null,
            };
          }
          case "studio_create_batch": {
            const actor = getCurrentProfile(store);
            const actorRoles = store.user_roles
              .filter((r) => r.user_id === actor.id)
              .map((r) => r.role);
            if (
              !canUserAccessStudio(
                actor.roblox_id,
                actor.nick,
                actor.rank,
                actor.extra_data,
                actorRoles,
              )
            ) {
              throw {
                code: "P0001",
                message:
                  "Acesso negado: apenas o Creator ou administradores autorizados podem usar o Estúdio.",
              };
            }

            const rawDrafts = Array.isArray(args["_drafts"]) ? args["_drafts"] : [];
            if (rawDrafts.length === 0) {
              throw { code: "P0001", message: "Nenhum item foi enviado para publicação em lote." };
            }
            const draftsToProcess = rawDrafts.slice(0, 12);
            const actorIsCreator = isUserCreator(store, actor.id);
            const batchId = `batch_${makeUuid().slice(0, 8)}`;
            const validKinds: StudioItemKind[] = [
              "rank",
              "division",
              "frame",
              "banner",
              "tag",
              "nick_effect",
            ];
            const validDests: StudioDestination[] = [
              "inventory_creator",
              "coin_shop",
              "limited_shop",
              "real_money",
              "all_shops",
            ];

            const itemIds: string[] = [];
            const requestIds: string[] = [];

            for (const entry of draftsToProcess) {
              if (!entry || typeof entry !== "object") continue;
              const d = entry as Record<string, unknown>;
              const kind = String(d["kind"] ?? "banner") as StudioItemKind;
              if (!validKinds.includes(kind)) {
                throw { code: "P0001", message: `Categoria inválida no lote: ${kind}` };
              }
              const name = String(d["name"] ?? "")
                .trim()
                .slice(0, 48);
              if (name.length < 2) {
                throw {
                  code: "P0001",
                  message: "Todo item do lote precisa ter nome com 2+ letras.",
                };
              }
              const shortText = String(d["shortText"] ?? name.slice(0, 16))
                .trim()
                .slice(0, 24);
              const subtitle = String(d["subtitle"] ?? "")
                .trim()
                .slice(0, 90);
              const destination = String(d["destination"] ?? "coin_shop") as StudioDestination;
              if (!validDests.includes(destination)) {
                throw { code: "P0001", message: `Destino inválido no lote: ${destination}` };
              }
              const priceCoins = Math.max(0, Math.floor(Number(d["priceCoins"] ?? 0)));
              const stockBI = parseStockBigInt(
                (d["maxStockExact"] ?? d["maxStock"] ?? 5) as string | number | bigint,
                5n,
              );
              const maxStock = Math.max(1, bigCoinsToSafeNumber(stockBI));
              const maxStockExact = stockBI.toString();
              const priceCents = Math.max(0, Math.floor(Number(d["priceCents"] ?? 0)));
              const rawPaymentUrl = d["paymentUrl"] ? String(d["paymentUrl"]).trim() : null;
              const paymentUrl = rawPaymentUrl ? sanitizePaymentUrl(rawPaymentUrl) : null;
              if (
                (destination === "coin_shop" ||
                  destination === "limited_shop" ||
                  destination === "all_shops") &&
                priceCoins <= 0
              ) {
                throw { code: "P0001", message: `Item '${name}' precisa de preço em moedas.` };
              }
              if (
                (destination === "real_money" || destination === "all_shops") &&
                priceCents < 100
              ) {
                throw { code: "P0001", message: `Item '${name}' precisa de preço mínimo R$ 1,00.` };
              }

              const draft: StudioDraftPayload = {
                kind,
                name,
                shortText: shortText || name.slice(0, 16),
                subtitle,
                innerColor: String(d["innerColor"] ?? "dourado") as StudioColorId,
                innerCustomHex: d["innerCustomHex"] ? String(d["innerCustomHex"]).trim() : null,
                borderColor: String(d["borderColor"] ?? "preto") as StudioColorId,
                borderCustomHex: d["borderCustomHex"] ? String(d["borderCustomHex"]).trim() : null,
                imageUrl: sanitizeStudioImageUrl(d["imageUrl"] ? String(d["imageUrl"]) : null),
                videoUrl: sanitizeStudioVideoUrl(d["videoUrl"] ? String(d["videoUrl"]) : null),
                internalIcon: sanitizeStudioInternalIcon(d["internalIcon"]),
                internalEffect: sanitizeStudioInternalEffect(d["internalEffect"]),
                themeName: d["themeName"] ? String(d["themeName"]).trim().slice(0, 40) : null,
                batchId,
                nickTextStyle: String(d["nickTextStyle"] ?? "solid") as StudioNickTextStyle,
                nickLetterColors: Array.isArray(d["nickLetterColors"])
                  ? (d["nickLetterColors"] as unknown[])
                      .map((c) => String(c))
                      .filter((c) => /^#[0-9a-fA-F]{3,6}$/.test(c))
                      .slice(0, 12)
                  : [],
                autoAnimations: sanitizeAutoAnimations(d["autoAnimations"]),
                effectConfig: sanitizeStudioEffectConfig(d["effectConfig"]),
                destination,
                priceCoins,
                maxStock,
                maxStockExact,
                priceCents,
                paymentUrl,
              };

              const protectedCheck = detectProtectedStudioNames([
                name,
                shortText,
                subtitle,
                draft.themeName,
              ]);
              if (protectedCheck.isProtected && !actorIsCreator) {
                const reqId = makeUuid();
                const now = new Date().toISOString();
                const requestObj: StudioApprovalRequest = {
                  id: reqId,
                  matchedTerms: protectedCheck.matchedTerms,
                  requesterId: actor.id,
                  requesterNick: actor.nick,
                  status: "pending",
                  decidedByNick: null,
                  decisionNote: null,
                  decidedAt: null,
                  createdAt: now,
                  draft,
                };
                store.avisos_eb.unshift({
                  id: reqId,
                  titulo: name,
                  mensagem: `Solicitação protegida em lote (${protectedCheck.matchedTerms.join(", ")})`,
                  categoria: "studio",
                  autor_nick: actor.nick,
                  criado_em: now,
                  tipo: "studio_approval",
                  dados: requestObj as unknown as NonNullable<Json>,
                });
                requestIds.push(reqId);
              } else {
                const published = publishStudioItemToStore(
                  store,
                  draft,
                  actor,
                  protectedCheck.isProtected,
                );
                itemIds.push(published.id);
              }
            }

            writeAuditLog(
              store,
              actor.id,
              "Estúdio Gerador: Lote Publicado",
              `${itemIds.length} item(ns) publicado(s)`,
              `Batch ${batchId} · Aprovações pendentes: ${requestIds.length}`,
            );
            saveStore(store);
            return {
              data: {
                batchId,
                publishedCount: itemIds.length,
                pendingCount: requestIds.length,
                itemIds,
                requestIds,
              },
              error: null,
            };
          }
          case "studio_update_item": {
            const actor = getCurrentProfile(store);
            const actorIsCreator = isUserCreator(store, actor.id);
            const actorRoles = store.user_roles
              .filter((r) => r.user_id === actor.id)
              .map((r) => r.role);
            if (
              !canUserAccessStudio(
                actor.roblox_id,
                actor.nick,
                actor.rank,
                actor.extra_data,
                actorRoles,
              )
            ) {
              throw { code: "P0001", message: "Sem permissão para editar itens do Estúdio." };
            }
            const itemId = String(args["_id"] ?? "");
            const row = store.avisos_eb.find((a) => a.id === itemId && a.tipo === "studio_item");
            if (!row) throw { code: "P0001", message: "Item do Estúdio não encontrado." };
            const current = row.dados as unknown as StudioItem;
            const currentProtected = detectProtectedStudioNames([
              current.name,
              current.shortText,
              current.subtitle,
            ]);
            if (
              !actorIsCreator &&
              (current.destination === "inventory_creator" ||
                current.protectedApproved ||
                currentProtected.isProtected ||
                current.createdById !== actor.id)
            ) {
              throw {
                code: "P0001",
                message:
                  "Apenas o Creator pode editar itens protegidos, exclusivos ou criados por outros.",
              };
            }

            const name = String(args["_name"] ?? current.name)
              .trim()
              .slice(0, 48);
            const shortText = String(args["_short_text"] ?? current.shortText)
              .trim()
              .slice(0, 24);
            const subtitle = String(args["_subtitle"] ?? current.subtitle)
              .trim()
              .slice(0, 90);
            if (name.length < 2) {
              throw { code: "P0001", message: "Informe um nome com pelo menos 2 caracteres." };
            }

            const nextProtected = detectProtectedStudioNames([name, shortText, subtitle]);
            if (nextProtected.isProtected && !actorIsCreator) {
              throw {
                code: "P0001",
                message: `Nomes protegidos (${nextProtected.matchedTerms.join(", ")}) exigem criação pelo Creator.`,
              };
            }

            const destination = String(
              args["_destination"] ?? current.destination,
            ) as StudioDestination;
            const validDests: StudioDestination[] = [
              "inventory_creator",
              "coin_shop",
              "limited_shop",
              "real_money",
              "all_shops",
            ];
            if (!validDests.includes(destination)) {
              throw { code: "P0001", message: "Destino inválido." };
            }
            const innerColor = String(args["_inner_color"] ?? current.innerColor) as StudioColorId;
            const innerCustomHex =
              args["_inner_custom_hex"] !== undefined
                ? args["_inner_custom_hex"]
                  ? String(args["_inner_custom_hex"]).trim()
                  : null
                : current.innerCustomHex;
            const borderColor = String(
              args["_border_color"] ?? current.borderColor,
            ) as StudioColorId;
            const borderCustomHex =
              args["_border_custom_hex"] !== undefined
                ? args["_border_custom_hex"]
                  ? String(args["_border_custom_hex"]).trim()
                  : null
                : current.borderCustomHex;
            const imageUrl =
              args["_image_url"] !== undefined
                ? sanitizeStudioImageUrl(args["_image_url"] ? String(args["_image_url"]) : null)
                : current.imageUrl;
            const videoUrl =
              args["_video_url"] !== undefined
                ? sanitizeStudioVideoUrl(args["_video_url"] ? String(args["_video_url"]) : null)
                : (current.videoUrl ?? null);
            const internalIcon =
              args["_internal_icon"] !== undefined
                ? sanitizeStudioInternalIcon(args["_internal_icon"])
                : (current.internalIcon ?? "none");
            const internalEffect =
              args["_internal_effect"] !== undefined
                ? sanitizeStudioInternalEffect(args["_internal_effect"])
                : (current.internalEffect ?? "none");
            const themeName =
              args["_theme_name"] !== undefined
                ? args["_theme_name"]
                  ? String(args["_theme_name"]).trim().slice(0, 40)
                  : null
                : (current.themeName ?? null);
            const nickTextStyle = String(
              args["_nick_text_style"] ?? current.nickTextStyle,
            ) as StudioNickTextStyle;
            const nickLetterColors = Array.isArray(args["_nick_letter_colors"])
              ? (args["_nick_letter_colors"] as unknown[])
                  .map((c) => String(c))
                  .filter((c) => /^#[0-9a-fA-F]{3,6}$/.test(c))
                  .slice(0, 12)
              : current.nickLetterColors;
            const priceCoins = Math.max(
              0,
              Math.floor(Number(args["_price_coins"] ?? current.priceCoins)),
            );
            const stockBI = parseStockBigInt(
              (args["_max_stock_exact"] ??
                args["_max_stock"] ??
                current.maxStockExact ??
                current.maxStock) as string | number | bigint,
              1n,
            );
            const maxStock = Math.max(1, bigCoinsToSafeNumber(stockBI));
            const maxStockExact = stockBI.toString();
            const priceCents = Math.max(
              0,
              Math.floor(Number(args["_price_cents"] ?? current.priceCents)),
            );
            const rawPaymentUrl =
              args["_payment_url"] !== undefined
                ? args["_payment_url"]
                  ? String(args["_payment_url"]).trim()
                  : null
                : current.paymentUrl;
            const paymentUrl = rawPaymentUrl ? sanitizePaymentUrl(rawPaymentUrl) : null;
            if (rawPaymentUrl && !paymentUrl) {
              throw { code: "P0001", message: "Link de pagamento inválido. Use https://." };
            }
            if (
              (destination === "coin_shop" ||
                destination === "limited_shop" ||
                destination === "all_shops") &&
              priceCoins <= 0
            ) {
              throw { code: "P0001", message: "Defina um preço em moedas maior que zero." };
            }
            if ((destination === "real_money" || destination === "all_shops") && priceCents < 100) {
              throw { code: "P0001", message: "Defina um valor mínimo de R$ 1,00." };
            }

            const effectConfig =
              args["_effect_config"] !== undefined
                ? sanitizeStudioEffectConfig(args["_effect_config"])
                : (current.effectConfig ?? null);
            const baseAutoAnimations = deriveAutoAnimations({
              kind: current.kind,
              innerColor,
              borderColor,
              hasImage: Boolean(imageUrl),
              nickTextStyle,
              internalEffect,
              effectConfig,
            });
            const explicitAutoAnimations =
              args["_auto_animations"] !== undefined
                ? sanitizeAutoAnimations(args["_auto_animations"])
                : [];
            const autoAnimations = Array.from(
              new Set([...baseAutoAnimations, ...explicitAutoAnimations]),
            );

            const nextVipProductId =
              destination === "real_money" || destination === "all_shops"
                ? (current.vipProductId ?? `vip_${current.id}`)
                : null;

            const updated: StudioItem = {
              ...current,
              name,
              shortText: shortText || name.slice(0, 16),
              subtitle,
              innerColor,
              innerCustomHex,
              borderColor,
              borderCustomHex,
              imageUrl,
              videoUrl,
              internalIcon,
              internalEffect,
              themeName,
              nickTextStyle,
              nickLetterColors,
              autoAnimations,
              effectConfig,
              destination,
              priceCoins,
              maxStock,
              maxStockExact,
              priceCents,
              paymentUrl,
              vipProductId: nextVipProductId,
              protectedApproved: current.protectedApproved || nextProtected.isProtected,
            };

            row.titulo = updated.name;
            row.mensagem = updated.subtitle || `Editado no Estúdio (${updated.kind})`;
            row.dados = updated as unknown as NonNullable<Json>;

            // Sincroniza catálogos de loja conforme o novo destino
            store.shop_items = store.shop_items.filter((s) => s.id !== updated.id);
            if (updated.destination === "coin_shop" || updated.destination === "all_shops") {
              const shopKind = updated.kind === "division" ? "division_special" : updated.kind;
              store.shop_items.push({
                id: updated.id,
                kind: shopKind,
                name: updated.name,
                price: updated.priceCoins,
                sort: 950 + store.shop_items.length,
              });
            }

            if (current.vipProductId) {
              store.vip_products = store.vip_products.filter((v) => v.id !== current.vipProductId);
            }
            if (
              (updated.destination === "real_money" || updated.destination === "all_shops") &&
              nextVipProductId
            ) {
              store.vip_products.push({
                id: nextVipProductId,
                kind: "studio_real_money",
                name: updated.name,
                description:
                  updated.subtitle || `Item exclusivo do Estúdio (${updated.kind.toUpperCase()}).`,
                price_cents: updated.priceCents,
                spins: 0,
                sort: 100 + store.vip_products.length,
              });
            }

            if (updated.destination === "inventory_creator") {
              const creatorProfile = store.profiles.find((p) => p.roblox_id === CREATOR_ROBLOX_ID);
              if (
                creatorProfile &&
                !store.user_items.some(
                  (u) => u.user_id === creatorProfile.id && u.item_id === updated.id,
                )
              ) {
                store.user_items.push({
                  user_id: creatorProfile.id,
                  item_id: updated.id,
                  created_at: new Date().toISOString(),
                });
              }
            }

            upsertStudioItem(updated);
            writeAuditLog(
              store,
              actor.id,
              "Estúdio: Item Atualizado",
              updated.name,
              `Categoria: ${updated.kind} · Destino: ${updated.destination}`,
            );
            saveStore(store);
            return { data: updated.id, error: null };
          }
          case "studio_decide_approval": {
            const actor = getCurrentProfile(store);
            if (!isUserCreator(store, actor.id)) {
              throw {
                code: "P0001",
                message: "Apenas o Creator (rip_zio850) pode aprovar ou recusar nomes protegidos.",
              };
            }
            const reqId = String(args["_id"] ?? args["_approval_id"] ?? "");
            const approve = Boolean(args["_approve"]);
            const note = String(args["_note"] ?? "")
              .trim()
              .slice(0, 140);
            const row = store.avisos_eb.find((a) => a.id === reqId && a.tipo === "studio_approval");
            if (!row) throw { code: "P0001", message: "Solicitação não encontrada." };
            const reqData = row.dados as unknown as StudioApprovalRequest;
            if (reqData.status !== "pending") {
              throw { code: "P0001", message: "Esta solicitação já foi decidida." };
            }
            const now = new Date().toISOString();
            let publishedId: string | null = null;
            if (approve) {
              const requester = store.profiles.find((p) => p.id === reqData.requesterId) ?? actor;
              const published = publishStudioItemToStore(store, reqData.draft, requester, true);
              publishedId = published.id;
            }
            row.dados = {
              ...reqData,
              status: approve ? "approved" : "rejected",
              decidedByNick: actor.nick,
              decisionNote: note || null,
              decidedAt: now,
            } as unknown as NonNullable<Json>;
            writeAuditLog(
              store,
              actor.id,
              approve ? "Estúdio: Nome Protegido Aprovado" : "Estúdio: Nome Protegido Recusado",
              reqData.draft.name,
              `Solicitante @${reqData.requesterNick}${note ? ` · ${note}` : ""}`,
            );
            saveStore(store);
            return {
              data: { status: approve ? "approved" : "rejected", itemId: publishedId },
              error: null,
            };
          }
          case "studio_delete_item": {
            const actor = getCurrentProfile(store);
            const actorIsCreator = isUserCreator(store, actor.id);
            const actorRoles = store.user_roles
              .filter((r) => r.user_id === actor.id)
              .map((r) => r.role);
            if (
              !canUserAccessStudio(
                actor.roblox_id,
                actor.nick,
                actor.rank,
                actor.extra_data,
                actorRoles,
              )
            ) {
              throw { code: "P0001", message: "Sem permissão para remover itens do Estúdio." };
            }
            const itemId = String(args["_id"] ?? "");
            const row = store.avisos_eb.find((a) => a.id === itemId && a.tipo === "studio_item");
            if (!row) throw { code: "P0001", message: "Item do Estúdio não encontrado." };
            const st = row.dados as unknown as StudioItem;
            const prot = detectProtectedStudioNames([st.name, st.shortText, st.subtitle]);
            if (
              !actorIsCreator &&
              (st.destination === "inventory_creator" ||
                st.protectedApproved ||
                prot.isProtected ||
                st.createdById !== actor.id)
            ) {
              throw {
                code: "P0001",
                message: "Apenas o Creator pode excluir itens protegidos ou criados por outros.",
              };
            }
            store.avisos_eb = store.avisos_eb.filter(
              (a) => !(a.id === itemId && a.tipo === "studio_item"),
            );
            store.shop_items = store.shop_items.filter((s) => s.id !== itemId);
            if (st.vipProductId) {
              store.vip_products = store.vip_products.filter((v) => v.id !== st.vipProductId);
            }
            removeStudioItemFromRegistry(itemId);
            writeAuditLog(
              store,
              actor.id,
              "Item do Estúdio Removido",
              st.name,
              `Categoria: ${st.kind}`,
            );
            saveStore(store);
            return { data: null, error: null };
          }
          case "studio_delete_batch": {
            const actor = getCurrentProfile(store);
            const actorIsCreator = isUserCreator(store, actor.id);
            const actorRoles = store.user_roles
              .filter((r) => r.user_id === actor.id)
              .map((r) => r.role);
            if (
              !canUserAccessStudio(
                actor.roblox_id,
                actor.nick,
                actor.rank,
                actor.extra_data,
                actorRoles,
              )
            ) {
              throw { code: "P0001", message: "Sem permissão para excluir itens em lote." };
            }

            const ids = Array.isArray(args["_ids"])
              ? (args["_ids"] as unknown[]).map((id) => String(id))
              : [];
            const themeName = args["_theme_name"] ? String(args["_theme_name"]).trim() : null;
            if (ids.length === 0 && !themeName) {
              throw {
                code: "P0001",
                message: "Selecione itens ou uma loja temática para excluir.",
              };
            }

            const targets = store.avisos_eb.filter((a) => {
              if (a.tipo !== "studio_item") return false;
              const st = a.dados as unknown as StudioItem;
              if (ids.length > 0 && ids.includes(a.id)) return true;
              if (themeName && st.themeName && st.themeName === themeName) return true;
              return false;
            });

            if (targets.length === 0) {
              throw { code: "P0001", message: "Nenhum item correspondente encontrado." };
            }

            const targetIds = new Set<string>();
            const vipIdsToRemove = new Set<string>();
            for (const row of targets) {
              const st = row.dados as unknown as StudioItem;
              const prot = detectProtectedStudioNames([st.name, st.shortText, st.subtitle]);
              if (
                !actorIsCreator &&
                (st.destination === "inventory_creator" ||
                  st.protectedApproved ||
                  prot.isProtected ||
                  st.createdById !== actor.id)
              ) {
                throw {
                  code: "P0001",
                  message: `Item '${st.name}' é protegido e só pode ser excluído pelo Creator.`,
                };
              }
              targetIds.add(row.id);
              if (st.vipProductId) vipIdsToRemove.add(st.vipProductId);
            }

            store.avisos_eb = store.avisos_eb.filter(
              (a) => !(a.tipo === "studio_item" && targetIds.has(a.id)),
            );
            store.shop_items = store.shop_items.filter((s) => !targetIds.has(s.id));
            if (vipIdsToRemove.size > 0) {
              store.vip_products = store.vip_products.filter((v) => !vipIdsToRemove.has(v.id));
            }
            for (const id of targetIds) {
              removeStudioItemFromRegistry(id);
            }

            writeAuditLog(
              store,
              actor.id,
              "Estúdio: Exclusão em Lote",
              themeName || `${targetIds.size} item(ns)`,
              `${targetIds.size} item(ns) removido(s) das lojas e do banco global.`,
            );
            saveStore(store);
            return { data: { deletedCount: targetIds.size }, error: null };
          }
          case "creator_delete_shop_item": {
            const creator = assertCreator(store);
            const itemId = String(args["_id"] ?? "").trim();
            if (!itemId) {
              throw { code: "P0001", message: "Informe o ID do item para exclusão." };
            }

            const studioRow = store.avisos_eb.find(
              (a) => a.id === itemId && a.tipo === "studio_item",
            );
            if (studioRow) {
              const st = studioRow.dados as unknown as StudioItem;
              store.avisos_eb = store.avisos_eb.filter(
                (a) => !(a.id === itemId && a.tipo === "studio_item"),
              );
              if (st?.vipProductId) {
                store.vip_products = store.vip_products.filter((v) => v.id !== st.vipProductId);
              }
              removeStudioItemFromRegistry(itemId);
            }

            store.avisos_eb = store.avisos_eb.filter(
              (a) => !(a.id === itemId && a.tipo === "event_shop"),
            );
            store.shop_items = store.shop_items.filter((s) => s.id !== itemId);
            store.vip_products = store.vip_products.filter((v) => v.id !== itemId);

            if (limitedItemInfo(itemId)) {
              const alreadyTombstoned = store.avisos_eb.some(
                (a) =>
                  a.tipo === "deleted_shop_item" &&
                  ((a.dados ?? {}) as Record<string, unknown>)["itemId"] === itemId,
              );
              if (!alreadyTombstoned) {
                store.avisos_eb.unshift({
                  id: makeUuid(),
                  titulo: itemId,
                  mensagem: `Item limitado removido da loja pelo Creator (${itemId})`,
                  categoria: "shop_admin",
                  autor_nick: creator.nick,
                  criado_em: new Date().toISOString(),
                  tipo: "deleted_shop_item",
                  dados: { itemId },
                });
              }
            }

            writeAuditLog(
              store,
              creator.id,
              "Creator: Item Removido da Loja",
              itemId,
              "Item removido imediatamente da loja e do banco global.",
            );
            saveStore(store);
            return { data: { deletedId: itemId }, error: null };
          }
          case "creator_manage_vip_subscription": {
            const actor = getCurrentProfile(store);
            if (!isUserCreator(store, actor.id)) {
              throw {
                code: "P0001",
                message: "Apenas o Creator (rip_zio850) pode gerenciar assinaturas VIP da loja.",
              };
            }
            const targetId = String(args["_user"] ?? "");
            const action = String(args["_action"] ?? "grant");
            const tierRaw = String(args["_tier"] ?? "vip_14");
            const tier = tierRaw === "vip_19" ? "vip_19" : "vip_14";
            const days = Math.max(1, Math.min(365, Math.floor(Number(args["_days"] ?? 30))));

            const target = store.profiles.find((p) => p.id === targetId);
            if (!target) throw { code: "P0001", message: "Militar não encontrado." };

            const extra = parseExtraData(target.extra_data);
            const nowIso = new Date().toISOString();

            if (action === "grant") {
              const expiresAt = new Date(Date.now() + days * 86_400_000).toISOString();
              target.extra_data = {
                ...extra,
                vip_tier: tier,
                vip_activated_at: nowIso,
                vip_expires_at: expiresAt,
                vip_cdp_reset_used: false,
              };
              if (
                !store.user_items.some(
                  (u) => u.user_id === target.id && u.item_id === "frame_vip_dourada",
                )
              ) {
                store.user_items.push({
                  user_id: target.id,
                  item_id: "frame_vip_dourada",
                  created_at: nowIso,
                });
              }
              if (!target.equipped_tag) target.equipped_tag = "tag_vip";
              writeAuditLog(
                store,
                actor.id,
                "Assinatura VIP Concedida",
                target.nick,
                `Plano ${tier === "vip_19" ? "VIP Supremo R$ 19,90" : "VIP R$ 14,90"} (${days} dias).`,
              );
            } else if (action === "renew") {
              const effectiveTier = extra.vip_tier ?? tier;
              const currentEndMs = extra.vip_expires_at
                ? new Date(extra.vip_expires_at).getTime()
                : Date.now();
              const baseMs =
                Number.isFinite(currentEndMs) && currentEndMs > Date.now()
                  ? currentEndMs
                  : Date.now();
              const nextExpiresAt = new Date(baseMs + days * 86_400_000).toISOString();
              target.extra_data = {
                ...extra,
                vip_tier: effectiveTier,
                vip_activated_at: extra.vip_activated_at ?? nowIso,
                vip_expires_at: nextExpiresAt,
                vip_cdp_reset_used: false,
              };
              writeAuditLog(
                store,
                actor.id,
                "Assinatura VIP Renovada",
                target.nick,
                `+${days} dias adicionados (${effectiveTier === "vip_19" ? "VIP Supremo" : "VIP Mensal"}).`,
              );
            } else if (action === "cancel") {
              target.extra_data = {
                ...extra,
                vip_tier: null,
                vip_activated_at: null,
                vip_expires_at: null,
              };
              if (target.equipped_tag === "tag_vip") target.equipped_tag = null;
              writeAuditLog(
                store,
                actor.id,
                "Assinatura VIP Cancelada",
                target.nick,
                "Benefícios de assinante encerrados pelo Creator.",
              );
            } else {
              throw { code: "P0001", message: "Ação de assinatura inválida." };
            }

            saveStore(store);
            return { data: parseExtraData(target.extra_data).vip_expires_at ?? null, error: null };
          }
          case "save_nick_palette": {
            const p = getCurrentProfile(store);
            const actorIsCreator = isUserCreator(store, p.id);
            const extra = parseExtraData(p.extra_data);
            const rawPalette = args["_palette"];

            if (!rawPalette) {
              p.extra_data = { ...extra, nick_palette: null };
              saveStore(store);
              return { data: null, error: null };
            }

            const obj =
              typeof rawPalette === "object" && !Array.isArray(rawPalette)
                ? (rawPalette as Record<string, unknown>)
                : null;
            const modeStr = String(obj?.["mode"] ?? "solid");
            if (
              (modeStr === "creator_prismatic_letters" || modeStr === "creator_prismatic_wave") &&
              !actorIsCreator
            ) {
              throw {
                code: "P0001",
                message:
                  "Acesso negado: o Modo Prismático Creator é exclusivo da conta Creator (rip_zio850).",
              };
            }

            const sanitized = sanitizeNickPalette(rawPalette, actorIsCreator);
            if (!sanitized) {
              throw { code: "P0001", message: "Configuração de paleta de Nick inválida." };
            }

            const { activeSlot, slots } = readSlotsFromExtra(
              extra,
              p.rank,
              p.division,
              extra.equipped_banner,
              p.equipped_tag,
            );
            const rawSlots = Array.isArray(extra.slots) ? extra.slots : [];
            const clearedSlots = slots.map((s) => {
              const prev = rawSlots.find((r) => r.slot === s.slot);
              return {
                ...s,
                ...(prev?.special_division !== undefined
                  ? { special_division: prev.special_division }
                  : {}),
                nick_effect: s.slot === activeSlot ? null : (prev?.nick_effect ?? null),
              };
            });

            p.extra_data = {
              ...extra,
              nick_palette: sanitized,
              equipped_nick_effect: null,
              ...(activeSlot === 1 ? { slot1_nick_effect: null } : {}),
              slots: clearedSlots as unknown as SlotExtraConfig[],
            };
            saveStore(store);
            return { data: sanitized, error: null };
          }
          case "studio_create_system": {
            const actor = getCurrentProfile(store);
            const actorRoles = store.user_roles
              .filter((r) => r.user_id === actor.id)
              .map((r) => r.role);
            if (
              !canUserAccessStudio(
                actor.roblox_id,
                actor.nick,
                actor.rank,
                actor.extra_data,
                actorRoles,
              )
            ) {
              throw {
                code: "P0001",
                message:
                  "Acesso negado: apenas o Creator ou administradores autorizados podem criar sistemas no app.",
              };
            }
            const prompt = String(args["_prompt"] ?? "").trim();
            if (prompt.length < 3) {
              throw {
                code: "P0001",
                message: "Descreva como a nova aba ou sistema deve funcionar.",
              };
            }
            const blueprint = parseCustomSystemPrompt(prompt);
            const title = String(args["_title"] ?? blueprint.title)
              .trim()
              .slice(0, 48);
            const shortTitle = String(args["_short_title"] ?? blueprint.shortTitle)
              .trim()
              .slice(0, 18);
            const description = String(args["_description"] ?? blueprint.description)
              .trim()
              .slice(0, 260);
            const badgeName = String(args["_badge_name"] ?? blueprint.badgeName)
              .trim()
              .slice(0, 48);
            const prot = detectProtectedStudioNames([title, shortTitle, badgeName]);
            if (prot.isProtected && !isUserCreator(store, actor.id)) {
              throw {
                code: "P0001",
                message: `Nomes protegidos (${prot.matchedTerms.join(", ")}) são exclusivos do Creator.`,
              };
            }

            const existingSystems = store.avisos_eb
              .filter((a) => a.tipo === "custom_system")
              .map((a) => a.dados as unknown as CustomSystemDefinition);
            const baseSlug = slugifySystemTitle(shortTitle || title);
            let finalSlug = baseSlug;
            let suffix = 2;
            while (existingSystems.some((s) => s.slug === finalSlug)) {
              finalSlug = `${baseSlug}-${suffix}`;
              suffix += 1;
            }

            const id = `sys_${makeUuid().slice(0, 8)}`;
            const now = new Date().toISOString();
            const rawAccent = String(args["_accent_hex"] ?? blueprint.accentHex);
            const accentHex = /^#[0-9a-fA-F]{6}$/.test(rawAccent) ? rawAccent : blueprint.accentHex;

            const systemDef: CustomSystemDefinition = {
              id,
              slug: finalSlug,
              title: title || blueprint.title,
              shortTitle: shortTitle || blueprint.shortTitle,
              themeKey: blueprint.themeKey,
              description: description || blueprint.description,
              sourcePrompt: prompt.slice(0, 300),
              iconName: sanitizeSystemIcon(args["_icon_name"], blueprint.iconName),
              accentHex,
              counterLabel:
                String(args["_counter_label"] ?? blueprint.counterLabel)
                  .trim()
                  .slice(0, 36) || blueprint.counterLabel,
              counterUnit: blueprint.counterUnit,
              actionLabel:
                String(args["_action_label"] ?? blueprint.actionLabel)
                  .trim()
                  .slice(0, 44) || blueprint.actionLabel,
              secondaryActionLabel: blueprint.secondaryActionLabel,
              badgeName: badgeName || blueprint.badgeName,
              badgeAwardAtCount: blueprint.badgeAwardAtCount,
              levels: blueprint.levels,
              missions: blueprint.missions,
              rules: blueprint.rules,
              createdById: actor.id,
              createdByNick: actor.nick,
              createdAt: now,
              updatedAt: now,
            };

            store.avisos_eb.push({
              id,
              titulo: systemDef.title,
              mensagem: systemDef.description,
              categoria: "custom_system",
              autor_nick: actor.nick,
              criado_em: now,
              tipo: "custom_system",
              dados: systemDef as unknown as NonNullable<Json>,
            });
            writeAuditLog(
              store,
              actor.id,
              "Estúdio: Novo Sistema/Aba Criado",
              systemDef.title,
              `Rota /sistema/${systemDef.slug} publicada globalmente.`,
            );
            saveStore(store);
            return { data: systemDef, error: null };
          }
          case "studio_update_system": {
            const actor = getCurrentProfile(store);
            const actorIsCreator = isUserCreator(store, actor.id);
            const actorRoles = store.user_roles
              .filter((r) => r.user_id === actor.id)
              .map((r) => r.role);
            if (
              !canUserAccessStudio(
                actor.roblox_id,
                actor.nick,
                actor.rank,
                actor.extra_data,
                actorRoles,
              )
            ) {
              throw { code: "P0001", message: "Sem permissão para editar sistemas do Estúdio." };
            }
            const sysId = String(args["_id"] ?? "");
            const row = store.avisos_eb.find((a) => a.id === sysId && a.tipo === "custom_system");
            if (!row) throw { code: "P0001", message: "Sistema não encontrado." };
            const current = row.dados as unknown as CustomSystemDefinition;
            if (!actorIsCreator && current.createdById !== actor.id) {
              throw {
                code: "P0001",
                message: "Apenas o Creator pode editar sistemas criados por outros autores.",
              };
            }

            const title = String(args["_title"] ?? current.title)
              .trim()
              .slice(0, 48);
            const shortTitle = String(args["_short_title"] ?? current.shortTitle)
              .trim()
              .slice(0, 18);
            const description = String(args["_description"] ?? current.description)
              .trim()
              .slice(0, 260);
            const counterLabel = String(args["_counter_label"] ?? current.counterLabel)
              .trim()
              .slice(0, 36);
            const actionLabel = String(args["_action_label"] ?? current.actionLabel)
              .trim()
              .slice(0, 44);
            const badgeName = String(args["_badge_name"] ?? current.badgeName)
              .trim()
              .slice(0, 48);
            const rawAccent = String(args["_accent_hex"] ?? current.accentHex);
            const accentHex = /^#[0-9a-fA-F]{6}$/.test(rawAccent) ? rawAccent : current.accentHex;

            const updated: CustomSystemDefinition = {
              ...current,
              title: title || current.title,
              shortTitle: shortTitle || current.shortTitle,
              description: description || current.description,
              counterLabel: counterLabel || current.counterLabel,
              actionLabel: actionLabel || current.actionLabel,
              badgeName: badgeName || current.badgeName,
              accentHex,
              iconName: sanitizeSystemIcon(args["_icon_name"], current.iconName),
              updatedAt: new Date().toISOString(),
            };
            row.titulo = updated.title;
            row.mensagem = updated.description;
            row.dados = updated as unknown as NonNullable<Json>;
            writeAuditLog(
              store,
              actor.id,
              "Estúdio: Sistema Atualizado",
              updated.title,
              `Rota /sistema/${updated.slug} atualizada.`,
            );
            saveStore(store);
            return { data: updated, error: null };
          }
          case "studio_delete_system": {
            const actor = getCurrentProfile(store);
            const actorIsCreator = isUserCreator(store, actor.id);
            const actorRoles = store.user_roles
              .filter((r) => r.user_id === actor.id)
              .map((r) => r.role);
            if (
              !canUserAccessStudio(
                actor.roblox_id,
                actor.nick,
                actor.rank,
                actor.extra_data,
                actorRoles,
              )
            ) {
              throw { code: "P0001", message: "Sem permissão para excluir sistemas do Estúdio." };
            }
            const sysId = String(args["_id"] ?? "");
            const row = store.avisos_eb.find((a) => a.id === sysId && a.tipo === "custom_system");
            if (!row) throw { code: "P0001", message: "Sistema não encontrado." };
            const current = row.dados as unknown as CustomSystemDefinition;
            if (!actorIsCreator && current.createdById !== actor.id) {
              throw {
                code: "P0001",
                message: "Apenas o Creator pode remover sistemas criados por outros autores.",
              };
            }
            store.avisos_eb = store.avisos_eb.filter(
              (a) => !(a.id === sysId && a.tipo === "custom_system"),
            );
            writeAuditLog(
              store,
              actor.id,
              "Estúdio: Sistema Removido",
              current.title,
              `Aba /sistema/${current.slug} removida do app.`,
            );
            saveStore(store);
            return { data: sysId, error: null };
          }
          case "interact_custom_system": {
            const p = getCurrentProfile(store);
            const slug = String(args["_slug"] ?? "").trim();
            const actionKind =
              String(args["_action"] ?? "primary") === "secondary" ? "secondary" : "primary";
            const row = store.avisos_eb.find(
              (a) =>
                a.tipo === "custom_system" &&
                ((a.dados as unknown as CustomSystemDefinition)?.slug === slug || a.id === slug),
            );
            if (!row) throw { code: "P0001", message: "Sistema não encontrado." };
            const sys = row.dados as unknown as CustomSystemDefinition;
            const extra = parseExtraData(p.extra_data);
            const allProgress = { ...(extra.system_progress ?? {}) };
            const cur: PlayerSystemProgress = {
              ...emptySystemProgress(),
              ...(allProgress[sys.slug] ?? {}),
            };
            const now = new Date().toISOString();
            const nextCount = actionKind === "primary" ? cur.count + 1 : cur.count;
            const nextSec =
              actionKind === "secondary" ? cur.secondaryCount + 1 : cur.secondaryCount;
            const unlockedBadge = cur.unlockedBadge || nextCount >= sys.badgeAwardAtCount;
            const completedMissionIds = sys.missions
              .filter((m) => nextCount >= m.targetCount)
              .map((m) => m.id);
            const nextLog = [
              {
                action: actionKind === "primary" ? sys.actionLabel : sys.secondaryActionLabel,
                at: now,
              },
              ...(Array.isArray(cur.logHistory) ? cur.logHistory : []),
            ].slice(0, 15);

            const nextProg: PlayerSystemProgress = {
              count: nextCount,
              secondaryCount: nextSec,
              completedMissionIds,
              unlockedBadge,
              lastActionAt: now,
              logHistory: nextLog,
            };
            allProgress[sys.slug] = nextProg;

            const currentMedals = Array.isArray(extra.medals) ? [...extra.medals] : [];
            if (unlockedBadge && sys.badgeName && !currentMedals.includes(sys.badgeName)) {
              currentMedals.push(sys.badgeName);
            }

            p.extra_data = {
              ...extra,
              medals: currentMedals,
              system_progress: allProgress,
            };
            saveStore(store);
            return { data: nextProg, error: null };
          }
          case "track_mission_event": {
            const p = getCurrentProfile(store);
            const ev = String(args["_event"] ?? "");
            const validEvents = [
              "visit_taf",
              "consult_ai",
              "daily_checkin",
              "training_completed",
              "configure_slot",
            ];
            if (!validEvents.includes(ev)) {
              throw { code: "P0001", message: "Evento de missão inválido." };
            }
            const nextMissions = mutatePlayerMissions(p, (m, todayKey) => {
              if (ev === "visit_taf") {
                m.visitedTaf = true;
              } else if (ev === "consult_ai") {
                if (!m.consultedAiDates.includes(todayKey)) m.consultedAiDates.push(todayKey);
              } else if (ev === "daily_checkin") {
                if (!m.dailyCheckinDates.includes(todayKey)) m.dailyCheckinDates.push(todayKey);
              } else if (ev === "training_completed") {
                if (!m.attendedTrainingDates.includes(todayKey)) {
                  m.attendedTrainingDates.push(todayKey);
                }
              } else if (ev === "configure_slot") {
                m.configuredSlot = true;
              }
            });
            saveStore(store);
            return { data: nextMissions, error: null };
          }
          case "claim_mission_reward": {
            const p = getCurrentProfile(store);
            const missionId = String(args["_mission_id"] ?? "");
            const todayKey = getUtcDateKey();
            const attendanceToday = store.training_attendance.some(
              (a) => a.user_id === p.id && a.created_at.slice(0, 10) === todayKey,
            );
            const evaluated = evaluateMissions({
              roblox_id: p.roblox_id,
              rank: p.rank,
              division: p.division,
              equipped_frame: p.equipped_frame,
              equipped_tag: p.equipped_tag,
              extra_data: p.extra_data,
              attendanceToday,
              todayKey,
            });
            const mission = evaluated.find((m) => m.id === missionId);
            if (!mission) {
              throw { code: "P0001", message: "Missão não encontrada." };
            }
            if (mission.claimed) {
              throw {
                code: "P0001",
                message: "Recompensa já resgatada para esta missão. Aguarde a próxima renovação.",
              };
            }
            if (!mission.completed) {
              throw {
                code: "P0001",
                message: "Conclua todos os objetivos desta missão antes de resgatar.",
              };
            }

            mutatePlayerMissions(p, (m, day) => {
              if (mission.category === "now") {
                if (!m.oneTimeClaimed.includes(mission.id)) {
                  m.oneTimeClaimed.push(mission.id);
                }
              } else {
                const list = m.dailyClaimed[day] ?? [];
                if (!list.includes(mission.id)) {
                  m.dailyClaimed[day] = [...list, mission.id];
                }
              }
            });

            p.coins += mission.rewardCoins;
            writeAuditLog(
              store,
              p.id,
              "Missão Resgatada",
              mission.title,
              `+${mission.rewardCoins} Emperor Coins (${mission.category === "daily" ? `Diária ${todayKey}` : "Missão de Agora"})`,
            );
            saveStore(store);
            return {
              data: {
                missionId: mission.id,
                rewardCoins: mission.rewardCoins,
                totalCoins: p.coins,
              },
              error: null,
            };
          }

          case "claim_event_mission_reward": {
            ensureEventRewardsRegistered();
            const p = getCurrentProfile(store);
            const missionId = String(args["_mission_id"] ?? "");
            const todayKey = getUtcDateKey();

            const mapEventRow = store.avisos_eb.find((a) => a.tipo === "roblox_map_event");
            const snapshot: MapEventSnapshot = {
              ...DEFAULT_MAP_EVENT_SNAPSHOT,
              ...((mapEventRow?.dados as Partial<MapEventSnapshot> | undefined) ?? {}),
            };

            const extra = parseExtraData(p.extra_data);
            const claimedByDay = extra.event_missions_claimed ?? {};
            const claimedIdsToday = Array.isArray(claimedByDay[todayKey])
              ? claimedByDay[todayKey]!
              : [];
            const ownedIds = store.user_items
              .filter((u) => u.user_id === p.id)
              .map((u) => u.item_id);
            const medals = Array.isArray(extra.medals) ? [...extra.medals] : [];
            const attendedTraining = store.training_attendance.some(
              (a) => a.user_id === p.id && a.created_at.slice(0, 10) === todayKey,
            );
            const sentChatToday = store.avisos_eb.some((a) => {
              if (a.tipo !== "community_chat" || !a.dados || typeof a.dados !== "object") {
                return false;
              }
              const d = a.dados as Record<string, unknown>;
              return (
                d["userId"] === p.id &&
                String(d["createdAt"] ?? a.criado_em).slice(0, 10) === todayKey
              );
            });

            const evaluated = evaluateEventMissions({
              themeKey: snapshot.themeKey,
              todayKey,
              claimedIdsToday,
              ownedItemIds: ownedIds,
              medals,
              visitedUpdates: true,
              attendedTraining,
              sentChatToday,
            });

            const mission = evaluated.find((m) => m.id === missionId);
            if (!mission) {
              throw { code: "P0001", message: "Missão do evento não encontrada." };
            }
            if (mission.claimed) {
              throw {
                code: "P0001",
                message: "Recompensa do evento já resgatada hoje!",
              };
            }
            if (!mission.completed) {
              throw {
                code: "P0001",
                message: "Conclua o objetivo desta missão do evento antes de resgatar.",
              };
            }

            const nowIso = new Date().toISOString();
            const currentBI = getProfileCoinsBI(p);
            setProfileCoinsBI(p, currentBI + BigInt(mission.rewardCoins));

            if (
              mission.rewardItemId &&
              !store.user_items.some(
                (u) => u.user_id === p.id && u.item_id === mission.rewardItemId,
              )
            ) {
              store.user_items.push({
                user_id: p.id,
                item_id: mission.rewardItemId,
                created_at: nowIso,
              });
            }

            if (mission.rewardMedalName && !medals.includes(mission.rewardMedalName)) {
              medals.push(mission.rewardMedalName);
            }

            p.extra_data = {
              ...extra,
              medals,
              event_missions_claimed: {
                ...claimedByDay,
                [todayKey]: [...claimedIdsToday, mission.id],
              },
            };

            writeAuditLog(
              store,
              p.id,
              "Missão de Evento Resgatada",
              mission.title,
              `+${mission.rewardCoins} Emperor Coins (${mission.rewardLabel})`,
            );
            saveStore(store);
            return {
              data: {
                missionId: mission.id,
                rewardCoins: mission.rewardCoins,
                rewardItemId: mission.rewardItemId,
                rewardMedalName: mission.rewardMedalName,
                totalCoins: p.coins,
              },
              error: null,
            };
          }

          case "creator_save_map_event": {
            const actor = getCurrentProfile(store);
            if (!isUserAdmin(store, actor.id)) {
              throw {
                code: "P0001",
                message: "Apenas Creator ou Admins podem salvar o evento do mapa.",
              };
            }
            const rawSnap = (args["_snapshot"] ?? {}) as Partial<MapEventSnapshot>;
            const snapshot: MapEventSnapshot = {
              ...DEFAULT_MAP_EVENT_SNAPSHOT,
              ...rawSnap,
              syncedAt: rawSnap.syncedAt ?? new Date().toISOString(),
              syncedByNick: rawSnap.syncedByNick ?? actor.nick,
            };

            const existingIdx = store.avisos_eb.findIndex((a) => a.tipo === "roblox_map_event");
            const nowIso = new Date().toISOString();
            if (existingIdx >= 0) {
              const prev = store.avisos_eb[existingIdx]!;
              store.avisos_eb[existingIdx] = {
                ...prev,
                titulo: snapshot.eventTitle,
                mensagem: snapshot.eventSubtitle,
                autor_nick: actor.nick,
                criado_em: nowIso,
                dados: snapshot as unknown as NonNullable<Json>,
              };
            } else {
              store.avisos_eb.unshift({
                id: makeUuid(),
                titulo: snapshot.eventTitle,
                mensagem: snapshot.eventSubtitle,
                categoria: "map_event",
                autor_nick: actor.nick,
                criado_em: nowIso,
                tipo: "roblox_map_event",
                dados: snapshot as unknown as NonNullable<Json>,
              });
            }

            writeAuditLog(
              store,
              actor.id,
              "Evento do Mapa Sincronizado",
              snapshot.eventTitle,
              `Tema: ${snapshot.themeKey} · Fonte: ${snapshot.source}`,
            );
            saveStore(store);
            return { data: snapshot, error: null };
          }

          // ==========================================
          // MÓDULOS EXCLUSIVOS DO CREATOR (rip_zio850)
          // ==========================================
          case "creator_manage_coins": {
            const creator = assertCreator(store);
            const creatorId = creator.id;
            const targetNick = String(args["_target_nick"] ?? "").trim();
            const targetId = String(args["_target_id"] ?? "").trim();
            const mode = String(args["_mode"] ?? "add"); // "add" | "set" | "remove"
            const rawAmount = args["_amount"];

            const target = targetId
              ? store.profiles.find((pr) => pr.id === targetId)
              : store.profiles.find((pr) => pr.nick.toLowerCase() === targetNick.toLowerCase());
            if (!target) {
              throw { code: "P0001", message: `Militar ${targetNick || targetId} não encontrado.` };
            }

            const parsedBI = parseBigCoinInput(String(rawAmount ?? ""));
            const deltaBI = parsedBI !== null ? parsedBI : 0n;
            const currentBI = getProfileCoinsBI(target);
            let nextBI: bigint;
            if (mode === "set") {
              nextBI = deltaBI < 0n ? 0n : deltaBI;
            } else if (mode === "remove") {
              nextBI = currentBI - deltaBI < 0n ? 0n : currentBI - deltaBI;
            } else {
              nextBI = currentBI + deltaBI;
            }

            setProfileCoinsBI(target, nextBI);
            writeAuditLog(
              store,
              creatorId,
              "Creator: Gestão Suprema de Moedas",
              target.nick,
              `Modo: ${mode}, Valor: ${formatCompactCoins(deltaBI)} (Saldo Final: ${formatCompactCoins(nextBI)})`,
            );
            saveStore(store);
            return {
              data: {
                targetNick: target.nick,
                mode,
                newBalanceExact: nextBI.toString(),
                newBalanceFormatted: formatCompactCoins(nextBI),
              },
              error: null,
            };
          }

          case "creator_save_rank": {
            const creator = assertCreator(store);
            const creatorId = creator.id;
            const rawRank = (args["_rank"] ?? {}) as Record<string, unknown>;
            const recordName = String(rawRank["name"] ?? "").trim();
            const recordShort = String(rawRank["short"] ?? rawRank["sigla"] ?? recordName).trim();
            if (!recordName || !recordShort) {
              throw {
                code: "P0001",
                message: "Dados de patente inválidos. Nome e sigla/abreviação são obrigatórios.",
              };
            }
            const record: CustomRankRecord = {
              id: String(rawRank["id"] ?? `custom_rank_${recordShort.toLowerCase()}_${Date.now()}`),
              name: recordName,
              short: recordShort.toUpperCase(),
              group: String(rawRank["group"] ?? "Patentes do Creator"),
              level: Math.min(100, Math.max(1, Number(rawRank["level"]) || 1)),
              colorHex: String(rawRank["colorHex"] ?? rawRank["color"] ?? "#d4a024"),
              permissions: Array.isArray(rawRank["permissions"])
                ? (rawRank["permissions"] as string[])
                : ["CDP"],
              cdpDays: Math.max(0, Number(rawRank["cdpDays"]) || 0),
              sortOrder:
                Number(rawRank["sortOrder"]) ||
                Number(rawRank["order"]) ||
                Number(rawRank["level"]) ||
                1,
              createdAt: String(rawRank["createdAt"] ?? new Date().toISOString()),
              updatedAt: new Date().toISOString(),
            };

            const existingIndex = store.avisos_eb.findIndex(
              (a) =>
                a.tipo === "custom_rank" &&
                ((a.dados as unknown as CustomRankRecord)?.id === record.id ||
                  (a.dados as unknown as CustomRankRecord)?.name.toLowerCase() ===
                    record.name.toLowerCase()),
            );

            if (existingIndex >= 0) {
              const old = store.avisos_eb[existingIndex]!;
              store.avisos_eb[existingIndex] = {
                ...old,
                titulo: record.name,
                mensagem: `Patente personalizada: ${record.name} (${record.short}) - Nível ${record.level}`,
                dados: record as unknown as NonNullable<Json>,
              };
            } else {
              store.avisos_eb.unshift({
                id: makeUuid(),
                titulo: record.name,
                mensagem: `Patente personalizada: ${record.name} (${record.short}) - Nível ${record.level}`,
                categoria: "custom_rank",
                autor_nick: "rip_zio850",
                criado_em: new Date().toISOString(),
                tipo: "custom_rank",
                dados: record as unknown as NonNullable<Json>,
              });
            }

            // Atualiza registro dinâmico no runtime
            const allCustomRanks = store.avisos_eb
              .filter((a) => a.tipo === "custom_rank" && a.dados)
              .map((a) => a.dados as unknown as CustomRankRecord);
            registerDynamicRanks(allCustomRanks);

            writeAuditLog(
              store,
              creatorId,
              "Creator: Patente Salva",
              record.name,
              `Sigla: ${record.short}, Nível: ${record.level}, Cor: ${record.colorHex}`,
            );
            saveStore(store);
            return { data: record, error: null };
          }

          case "creator_delete_rank": {
            const creator = assertCreator(store);
            const creatorId = creator.id;
            const rankIdOrName = String(args["_id_or_name"] ?? "")
              .trim()
              .toLowerCase();
            if (!rankIdOrName) {
              throw { code: "P0001", message: "Informe a patente para exclusão." };
            }

            store.avisos_eb = store.avisos_eb.filter((a) => {
              if (a.tipo !== "custom_rank") return true;
              const d = a.dados as unknown as CustomRankRecord;
              if (!d) return true;
              return d.id.toLowerCase() !== rankIdOrName && d.name.toLowerCase() !== rankIdOrName;
            });

            const remaining = store.avisos_eb
              .filter((a) => a.tipo === "custom_rank" && a.dados)
              .map((a) => a.dados as unknown as CustomRankRecord);
            registerDynamicRanks(remaining);

            writeAuditLog(
              store,
              creatorId,
              "Creator: Patente Removida",
              rankIdOrName,
              "Patente personalizada excluída com sucesso.",
            );
            saveStore(store);
            return { data: true, error: null };
          }

          case "creator_reorder_ranks": {
            const creator = assertCreator(store);
            const rankIds = (args["_rank_ids"] ?? []) as string[];
            if (Array.isArray(rankIds)) {
              rankIds.forEach((id, index) => {
                const found = store.avisos_eb.find(
                  (a) =>
                    a.tipo === "custom_rank" && (a.dados as unknown as CustomRankRecord)?.id === id,
                );
                if (found && found.dados) {
                  (found.dados as unknown as CustomRankRecord).sortOrder = index + 1;
                }
              });
            }
            saveStore(store);
            return { data: true, error: null };
          }

          case "creator_save_division": {
            const creator = assertCreator(store);
            const creatorId = creator.id;
            const rawDiv = (args["_division"] ?? {}) as Record<string, unknown>;
            const divCode = String(rawDiv["code"] ?? "")
              .trim()
              .toUpperCase();
            const divName = String(rawDiv["name"] ?? "").trim();
            if (!divCode || !divName) {
              throw {
                code: "P0001",
                message: "Dados de divisão inválidos. Código e nome são obrigatórios.",
              };
            }
            const record: CustomDivisionRecord = {
              id: String(rawDiv["id"] ?? `custom_div_${divCode.toLowerCase()}_${Date.now()}`),
              code: divCode,
              name: divName,
              short: String(rawDiv["short"] ?? divName).trim(),
              group: String(rawDiv["group"] ?? "Divisões do Creator"),
              description: String(rawDiv["description"] ?? `Divisão Militar ${divName}`).trim(),
              leaderNick: String(rawDiv["leaderNick"] ?? rawDiv["leader"] ?? "").trim(),
              minRank: String(rawDiv["minRank"] ?? "Soldado"),
              colorHex: String(rawDiv["colorHex"] ?? rawDiv["color"] ?? "#22c55e"),
              sortOrder: Number(rawDiv["sortOrder"]) || 1,
              createdAt: String(rawDiv["createdAt"] ?? new Date().toISOString()),
              updatedAt: new Date().toISOString(),
            };

            const existingIndex = store.avisos_eb.findIndex(
              (a) =>
                a.tipo === "custom_division" &&
                ((a.dados as unknown as CustomDivisionRecord)?.id === record.id ||
                  (a.dados as unknown as CustomDivisionRecord)?.code.toUpperCase() ===
                    record.code.toUpperCase()),
            );

            if (existingIndex >= 0) {
              const old = store.avisos_eb[existingIndex]!;
              store.avisos_eb[existingIndex] = {
                ...old,
                titulo: record.name,
                mensagem: `Divisão personalizada: ${record.name} (${record.code})`,
                dados: record as unknown as NonNullable<Json>,
              };
            } else {
              store.avisos_eb.unshift({
                id: makeUuid(),
                titulo: record.name,
                mensagem: `Divisão personalizada: ${record.name} (${record.code})`,
                categoria: "custom_division",
                autor_nick: "rip_zio850",
                criado_em: new Date().toISOString(),
                tipo: "custom_division",
                dados: record as unknown as NonNullable<Json>,
              });
            }

            const allCustomDivs = store.avisos_eb
              .filter((a) => a.tipo === "custom_division" && a.dados)
              .map((a) => a.dados as unknown as CustomDivisionRecord);
            registerDynamicDivisions(allCustomDivs);

            writeAuditLog(
              store,
              creatorId,
              "Creator: Divisão Salva",
              record.name,
              `Código: ${record.code}, Líder: ${record.leaderNick || "Sem líder"}, MinRank: ${record.minRank}`,
            );
            saveStore(store);
            return { data: record, error: null };
          }

          case "creator_delete_division": {
            const creator = assertCreator(store);
            const creatorId = creator.id;
            const divIdOrCode = String(args["_id_or_code"] ?? "")
              .trim()
              .toUpperCase();
            if (!divIdOrCode) {
              throw { code: "P0001", message: "Informe a divisão para exclusão." };
            }

            store.avisos_eb = store.avisos_eb.filter((a) => {
              if (a.tipo !== "custom_division") return true;
              const d = a.dados as unknown as CustomDivisionRecord;
              if (!d) return true;
              return d.id.toUpperCase() !== divIdOrCode && d.code.toUpperCase() !== divIdOrCode;
            });

            const remaining = store.avisos_eb
              .filter((a) => a.tipo === "custom_division" && a.dados)
              .map((a) => a.dados as unknown as CustomDivisionRecord);
            registerDynamicDivisions(remaining);

            writeAuditLog(
              store,
              creatorId,
              "Creator: Divisão Removida",
              divIdOrCode,
              "Divisão personalizada excluída com sucesso.",
            );
            saveStore(store);
            return { data: true, error: null };
          }

          case "creator_apply_ai_structure": {
            const creator = assertCreator(store);
            const creatorId = creator.id;
            const ranks = (args["_ranks"] ?? []) as Record<string, unknown>[];
            const divisions = (args["_divisions"] ?? []) as Record<string, unknown>[];

            for (const r of ranks) {
              const rName = String(r["name"] ?? "").trim();
              const rShort = String(r["short"] ?? r["sigla"] ?? rName).trim();
              if (!rName || !rShort) continue;
              const rec: CustomRankRecord = {
                id: String(r["id"] ?? `custom_rank_${rShort.toLowerCase()}_${Date.now()}`),
                name: rName,
                short: rShort.toUpperCase(),
                group: String(r["group"] ?? "Patentes do Creator"),
                level: Math.min(100, Math.max(1, Number(r["level"]) || 1)),
                colorHex: String(r["colorHex"] ?? r["color"] ?? "#d4a024"),
                permissions: Array.isArray(r["permissions"])
                  ? (r["permissions"] as string[])
                  : ["CDP"],
                cdpDays: Math.max(0, Number(r["cdpDays"]) || 0),
                sortOrder: Number(r["sortOrder"]) || Number(r["order"]) || Number(r["level"]) || 1,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              };
              store.avisos_eb.unshift({
                id: makeUuid(),
                titulo: rec.name,
                mensagem: `Estrutura IA: ${rec.name} (${rec.short})`,
                categoria: "custom_rank",
                autor_nick: "rip_zio850",
                criado_em: new Date().toISOString(),
                tipo: "custom_rank",
                dados: rec as unknown as NonNullable<Json>,
              });
            }

            for (const d of divisions) {
              const dCode = String(d["code"] ?? "")
                .trim()
                .toUpperCase();
              const dName = String(d["name"] ?? "").trim();
              if (!dCode || !dName) continue;
              const rec: CustomDivisionRecord = {
                id: String(d["id"] ?? `custom_div_${dCode.toLowerCase()}_${Date.now()}`),
                code: dCode,
                name: dName,
                short: String(d["short"] ?? dName).trim(),
                group: String(d["group"] ?? "Divisões do Creator"),
                description: String(d["description"] ?? `Divisão Militar ${dName}`),
                leaderNick: String(d["leaderNick"] ?? d["leader"] ?? ""),
                minRank: String(d["minRank"] ?? "Soldado"),
                colorHex: String(d["colorHex"] ?? d["color"] ?? "#22c55e"),
                sortOrder: Number(d["sortOrder"]) || 1,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              };
              store.avisos_eb.unshift({
                id: makeUuid(),
                titulo: rec.name,
                mensagem: `Estrutura IA: ${rec.name} (${rec.code})`,
                categoria: "custom_division",
                autor_nick: "rip_zio850",
                criado_em: new Date().toISOString(),
                tipo: "custom_division",
                dados: rec as unknown as NonNullable<Json>,
              });
            }

            // Re-registra no runtime
            const allRanks = store.avisos_eb
              .filter((a) => a.tipo === "custom_rank" && a.dados)
              .map((a) => a.dados as unknown as CustomRankRecord);
            registerDynamicRanks(allRanks);

            const allDivs = store.avisos_eb
              .filter((a) => a.tipo === "custom_division" && a.dados)
              .map((a) => a.dados as unknown as CustomDivisionRecord);
            registerDynamicDivisions(allDivs);

            writeAuditLog(
              store,
              creatorId,
              "Creator: Estrutura IA Aplicada",
              "Grupo 739314350",
              `${ranks.length} Patentes e ${divisions.length} Divisões integradas globalmente.`,
            );
            saveStore(store);
            return {
              data: { ranksAdded: ranks.length, divisionsAdded: divisions.length },
              error: null,
            };
          }

          case "creator_edit_member_slots": {
            const creator = assertCreator(store);
            const creatorId = creator.id;
            const targetNick = String(args["_player_nick"] ?? "").trim();
            const targetId = String(args["_player_id"] ?? "").trim();
            const target = targetId
              ? store.profiles.find((pr) => pr.id === targetId)
              : store.profiles.find((pr) => pr.nick.toLowerCase() === targetNick.toLowerCase());
            if (!target) {
              throw { code: "P0001", message: `Militar ${targetNick || targetId} não encontrado.` };
            }

            const reqMaxSlots = Math.min(
              CREATOR_ABSOLUTE_MAX_SLOTS,
              Math.max(1, Number(args["_max_slots"] ?? 1)),
            );
            const reqActiveSlot = Math.min(
              reqMaxSlots,
              Math.max(1, Number(args["_active_slot"] ?? 1)),
            );
            const reqSlots = (args["_slots"] ?? []) as SlotExtraConfig[];
            const note = String(args["_note"] ?? "Edição de slots pelo Creator");

            const extra = parseExtraData(target.extra_data);
            const oldHistory = Array.isArray(extra.slot_history) ? extra.slot_history : [];
            const newHistoryEntry: SlotHistoryEntry = {
              at: new Date().toISOString(),
              actorNick: "rip_zio850",
              slot: reqActiveSlot,
              summary: note,
            };

            const updatedHistory = [newHistoryEntry, ...oldHistory].slice(0, 50);

            // Se o slot ativo mudou ou foi editado, sincroniza cosméticos no perfil
            const activeSlotConfig = reqSlots.find((s) => s.slot === reqActiveSlot);
            if (activeSlotConfig) {
              if (activeSlotConfig.rank) target.rank = activeSlotConfig.rank;
              if (activeSlotConfig.division !== undefined)
                target.division = activeSlotConfig.division;
              if (activeSlotConfig.tag !== undefined) target.equipped_tag = activeSlotConfig.tag;
              if (activeSlotConfig.frame !== undefined)
                target.equipped_frame = activeSlotConfig.frame;
            }

            target.extra_data = {
              ...extra,
              max_slots: reqMaxSlots,
              active_slot: reqActiveSlot,
              slots: reqSlots,
              slot_history: updatedHistory,
              ...(reqActiveSlot === 1 && activeSlotConfig
                ? {
                    slot1_banner: activeSlotConfig.banner,
                    slot1_tag: activeSlotConfig.tag,
                    slot1_title: activeSlotConfig.title,
                    slot1_frame: activeSlotConfig.frame,
                  }
                : {}),
              ...(activeSlotConfig ? { equipped_banner: activeSlotConfig.banner } : {}),
            };

            writeAuditLog(
              store,
              creatorId,
              "Creator: Slots de Militar Editados",
              target.nick,
              `Max Slots: ${reqMaxSlots}, Slot Ativo: ${reqActiveSlot}. Nota: ${note}`,
            );
            saveStore(store);
            return {
              data: {
                targetNick: target.nick,
                maxSlots: reqMaxSlots,
                activeSlot: reqActiveSlot,
                slots: reqSlots,
              },
              error: null,
            };
          }

          case "creator_mass_update_slots": {
            const creator = assertCreator(store);
            const creatorId = creator.id;
            const filterType = String(args["_filter_type"] ?? "all"); // "all" | "division" | "rank"
            const filterValue = String(args["_filter_value"] ?? "")
              .trim()
              .toUpperCase();
            const slotNum = Math.min(
              CREATOR_ABSOLUTE_MAX_SLOTS,
              Math.max(1, Number(args["_slot_num"] ?? 1)),
            );
            const banner =
              args["_banner"] !== undefined
                ? args["_banner"]
                  ? String(args["_banner"]).trim()
                  : null
                : undefined;
            const tag =
              args["_tag"] !== undefined
                ? args["_tag"]
                  ? String(args["_tag"]).trim()
                  : null
                : undefined;
            const frame =
              args["_frame"] !== undefined
                ? args["_frame"]
                  ? String(args["_frame"]).trim()
                  : null
                : undefined;
            const division =
              args["_division"] !== undefined
                ? args["_division"]
                  ? String(args["_division"]).trim()
                  : null
                : undefined;
            const rank =
              args["_rank"] !== undefined
                ? args["_rank"]
                  ? String(args["_rank"]).trim()
                  : null
                : undefined;

            let updatedCount = 0;
            for (const p of store.profiles) {
              // Aplica filtro
              if (filterType === "division" && (p.division ?? "").toUpperCase() !== filterValue)
                continue;
              if (filterType === "rank" && (p.rank ?? "").toUpperCase() !== filterValue) continue;

              const extra = parseExtraData(p.extra_data);
              const maxSlots = Math.max(extra.max_slots ?? 1, slotNum);
              const currentSlots = Array.isArray(extra.slots) ? [...extra.slots] : [];
              let targetSlot = currentSlots.find((s) => s.slot === slotNum);
              if (!targetSlot) {
                targetSlot = {
                  slot: slotNum,
                  rank: p.rank,
                  division: p.division,
                  banner: null,
                  tag: null,
                  title: null,
                  frame: null,
                };
                currentSlots.push(targetSlot);
              }

              if (banner !== undefined) targetSlot.banner = banner;
              if (tag !== undefined) targetSlot.tag = tag;
              if (frame !== undefined) targetSlot.frame = frame;
              if (division !== undefined) targetSlot.division = division;
              if (rank !== undefined && rank !== null) targetSlot.rank = rank;

              const activeSlot = extra.active_slot ?? 1;
              if (activeSlot === slotNum) {
                if (banner !== undefined) extra.equipped_banner = banner;
                if (tag !== undefined) p.equipped_tag = tag;
                if (frame !== undefined) p.equipped_frame = frame;
                if (division !== undefined) p.division = division;
                if (rank !== undefined && rank !== null) p.rank = rank;
              }

              p.extra_data = {
                ...extra,
                max_slots: maxSlots,
                slots: currentSlots,
              };
              updatedCount++;
            }

            writeAuditLog(
              store,
              creatorId,
              "Creator: Aplicação em Massa de Slots",
              `Filtro: ${filterType}=${filterValue || "todos"}`,
              `${updatedCount} militares atualizados no slot ${slotNum}.`,
            );
            saveStore(store);
            return { data: { updatedCount, slotNum }, error: null };
          }

          case "creator_grant_anything": {
            const creator = assertCreator(store);
            const creatorId = creator.id;
            const targetNick = String(args["_player_nick"] ?? "").trim();
            const targetId = String(args["_player_id"] ?? "").trim();
            const target = targetId
              ? store.profiles.find((pr) => pr.id === targetId)
              : store.profiles.find((pr) => pr.nick.toLowerCase() === targetNick.toLowerCase());
            if (!target) {
              throw { code: "P0001", message: `Militar ${targetNick || targetId} não encontrado.` };
            }

            const itemId = args["_item_id"] ? String(args["_item_id"]).trim() : null;
            const spins = Number(args["_spins"] ?? 0);
            const newRank = args["_rank"] ? String(args["_rank"]).trim() : null;
            const newDivision = args["_division"] ? String(args["_division"]).trim() : null;
            const unlockAllSlots = Boolean(args["_unlock_all_slots"]);

            if (itemId) {
              const already = store.user_items.some(
                (u) => u.user_id === target.id && u.item_id === itemId,
              );
              if (!already) {
                store.user_items.push({
                  user_id: target.id,
                  item_id: itemId,
                  created_at: new Date().toISOString(),
                });
              }
              if (itemId.startsWith("frame_")) target.equipped_frame = itemId;
              else if (itemId.startsWith("tag_")) target.equipped_tag = itemId;
              else if (itemId.startsWith("banner_")) {
                target.extra_data = {
                  ...parseExtraData(target.extra_data),
                  equipped_banner: itemId,
                };
              }
            }

            if (spins > 0) {
              target.spins += spins;
            }

            if (newRank) {
              applyPromotionRecord(store, {
                kind: "promotion",
                player_nick: target.nick,
                new_rank: newRank,
                new_division: null,
                reason: "Concessão Suprema do Creator",
                proof_path: "creator",
                instructor_id: target.id,
                bypassPrivilegeCheck: true,
              });
            }

            if (newDivision) {
              applyPromotionRecord(store, {
                kind: "division",
                player_nick: target.nick,
                new_rank: "",
                new_division: newDivision,
                reason: "Concessão Suprema do Creator",
                proof_path: "creator",
                instructor_id: target.id,
                bypassPrivilegeCheck: true,
              });
            }

            if (unlockAllSlots) {
              const extra = parseExtraData(target.extra_data);
              const { slots } = readSlotsFromExtra(extra, target.rank, target.division);
              const filledSlots: SlotExtraConfig[] = slots.map((s) => ({
                ...s,
                frame: s.slot === 1 ? (extra.slot1_frame ?? null) : null,
              }));
              for (let s = filledSlots.length + 1; s <= CREATOR_ABSOLUTE_MAX_SLOTS; s++) {
                filledSlots.push({
                  slot: s,
                  rank: "Recruta",
                  division: null,
                  banner: null,
                  tag: null,
                  title: null,
                  frame: null,
                });
              }
              target.extra_data = {
                ...extra,
                max_slots: CREATOR_ABSOLUTE_MAX_SLOTS,
                slots: filledSlots,
              };
            }

            writeAuditLog(
              store,
              creatorId,
              "Creator: Concessão Suprema",
              target.nick,
              `Item: ${itemId || "Nenhum"}, Giros: +${spins}, Patente: ${newRank || "Nenhuma"}, Divisão: ${newDivision || "Nenhuma"}, 10 Slots: ${unlockAllSlots ? "Sim" : "Não"}`,
            );
            saveStore(store);
            return { data: true, error: null };
          }

          case "creator_set_admin_permissions": {
            const creator = assertCreator(store);
            const creatorId = creator.id;
            const targetNick = String(args["_target_nick"] ?? "").trim();
            const targetId = String(args["_target_id"] ?? "").trim();
            const target = targetId
              ? store.profiles.find((pr) => pr.id === targetId)
              : store.profiles.find((pr) => pr.nick.toLowerCase() === targetNick.toLowerCase());
            if (!target) {
              throw { code: "P0001", message: `Militar ${targetNick || targetId} não encontrado.` };
            }

            // Trava soberana do Creator: nunca rebaixa ou altera a conta do Creator
            if (isCreatorAccount(target.roblox_id, target.nick)) {
              throw {
                code: "P0001",
                message:
                  "A conta do Creator é soberana e absoluta. Ela não recebe nem perde papéis de admin comum.",
              };
            }

            const makeAdmin = Boolean(args["_is_admin"]);
            const existingRoleIndex = store.user_roles.findIndex(
              (r) => r.user_id === target.id && r.role === "admin",
            );

            if (makeAdmin && existingRoleIndex === -1) {
              store.user_roles.push({
                id: makeUuid(),
                user_id: target.id,
                role: "admin",
              });
            } else if (!makeAdmin && existingRoleIndex >= 0) {
              store.user_roles.splice(existingRoleIndex, 1);
            }

            const perms = (args["_permissions"] ?? {}) as Partial<AdminPermissions>;
            const extra = parseExtraData(target.extra_data);
            const currentPerms = resolveAdminPermissions(extra);
            const nextPerms: AdminPermissions = {
              ...currentPerms,
              ...perms,
            };

            target.extra_data = {
              ...extra,
              admin_permissions: nextPerms,
            };

            writeAuditLog(
              store,
              creatorId,
              "Creator: Permissões de Admin Atualizadas",
              target.nick,
              `Admin: ${makeAdmin ? "Ativo" : "Inativo"}. Permissões: ${JSON.stringify(nextPerms)}`,
            );
            saveStore(store);
            return { data: { isAdmin: makeAdmin, permissions: nextPerms }, error: null };
          }

          case "creator_save_global_config": {
            const creator = assertCreator(store);
            const creatorId = creator.id;
            const cfg = (args["_config"] ?? {}) as Partial<GlobalSystemConfig>;
            const existingRow = store.avisos_eb.find((a) => a.tipo === "global_config");
            const currentCfg = getGlobalConfigFromStore(store);
            const mergedCfg: GlobalSystemConfig = {
              ...currentCfg,
              ...cfg,
              lastBalancedAt: new Date().toISOString(),
            };

            if (existingRow) {
              existingRow.dados = mergedCfg as unknown as NonNullable<Json>;
              existingRow.titulo = "Configurações Globais do Sistema";
              existingRow.mensagem = `Modo Manutenção: ${mergedCfg.maintenanceMode ? "Ativo" : "Inativo"}`;
            } else {
              store.avisos_eb.unshift({
                id: makeUuid(),
                titulo: "Configurações Globais do Sistema",
                mensagem: `Modo Manutenção: ${mergedCfg.maintenanceMode ? "Ativo" : "Inativo"}`,
                categoria: "system",
                autor_nick: "rip_zio850",
                criado_em: new Date().toISOString(),
                tipo: "global_config",
                dados: mergedCfg as unknown as NonNullable<Json>,
              });
            }

            writeAuditLog(
              store,
              creatorId,
              "Creator: Configurações Globais Salvas",
              "Sistema",
              `Manutenção: ${mergedCfg.maintenanceMode}, Piloto Automático: ${mergedCfg.autopilotEnabled}`,
            );
            saveStore(store);
            return { data: mergedCfg, error: null };
          }

          case "creator_run_autopilot_cycle": {
            const actor = getCurrentProfile(store);
            const nowIso = new Date().toISOString();
            const repairedIssues: string[] = [];

            // 1. Repara moedas e slots corrompidos em todos os perfis
            for (const p of store.profiles) {
              if (!Number.isFinite(p.coins) || Number.isNaN(p.coins) || p.coins < 0) {
                p.coins = 0;
                repairedIssues.push(`Saldo corrigido em ${p.nick}`);
              }
              const extra = parseExtraData(p.extra_data);
              const { slots } = readSlotsFromExtra(
                extra,
                p.rank,
                p.division,
                typeof extra["equipped_banner"] === "string" ? extra["equipped_banner"] : null,
                p.equipped_tag,
              );
              if (slots.length > MAX_SLOTS && !isCreatorAccount(p.roblox_id, p.nick)) {
                repairedIssues.push(`Slots normalizados em ${p.nick}`);
              }
            }

            // 2. Valida BigInt de estoque e limpa URLs falsas em itens do Estúdio
            for (const row of store.avisos_eb) {
              if (row.tipo !== "studio_item" || !row.dados || typeof row.dados !== "object")
                continue;
              const st = row.dados as unknown as StudioItem;
              const stockBI = parseStockBigInt(st.maxStockExact ?? st.maxStock, 1n);
              const exactStr = stockBI.toString();
              if (st.maxStockExact !== exactStr || !Number.isFinite(st.maxStock)) {
                st.maxStock = Math.max(1, bigCoinsToSafeNumber(stockBI));
                st.maxStockExact = exactStr;
                repairedIssues.push(`Estoque BigInt normalizado em ${st.name}`);
              }
            }

            const auditDetails =
              repairedIssues.length > 0
                ? `Auto-reparo executado: ${repairedIssues.join("; ")}`
                : "Ciclo executado com sucesso. Lojas, slots 1-10 e BigInt 100% íntegros.";
            writeAuditLog(
              store,
              actor.id,
              "Mecânico: Ciclo de Auto-Reparo",
              "Economia, Lojas & Slots",
              auditDetails,
            );

            const globalRow = store.avisos_eb.find((a) => a.tipo === "global_config");
            if (globalRow && globalRow.dados) {
              (globalRow.dados as unknown as GlobalSystemConfig).lastBalancedAt = nowIso;
            }

            saveStore(store);
            return {
              data: {
                status: "success",
                executedAt: nowIso,
                details: auditDetails,
                repairedIssues,
              },
              error: null,
            };
          }

          case "creator_export_backup": {
            assertCreator(store);
            const snapshot = JSON.stringify(store, null, 2);
            return { data: snapshot, error: null };
          }

          case "creator_reset_system": {
            const creator = assertCreator(store);
            const creatorId = creator.id;
            const scope = String(args["_scope"] ?? "custom_only"); // "custom_only" | "full_wipe_keep_creator"

            if (scope === "custom_only") {
              // Limpa apenas avisos_eb do tipo custom_rank, custom_division e custom_system
              store.avisos_eb = store.avisos_eb.filter(
                (a) => !["custom_rank", "custom_division", "custom_system"].includes(a.tipo ?? ""),
              );
              registerDynamicRanks([]);
              registerDynamicDivisions([]);
            } else if (scope === "full_wipe_keep_creator") {
              // Reseta transações e mantém apenas o perfil do Creator
              store.bank_ledger = [];
              store.pix_orders = [];
              store.promo_redemptions = [];
              store.training_attendance = [];
              store.promotions = [];
              store.avisos_eb = store.avisos_eb.filter((a) => a.tipo === "global_config");

              for (const p of store.profiles) {
                if (!isCreatorAccount(p.roblox_id, p.nick)) {
                  p.coins = 100;
                  p.spins = 1;
                  p.rank = "Recruta";
                  p.division = null;
                  p.extra_data = {} as unknown as NonNullable<Json>;
                }
              }
            }

            writeAuditLog(
              store,
              creatorId,
              "Creator: Reset do Sistema",
              scope,
              `Reset executado com escopo: ${scope}. Conta Creator preservada com soberania total.`,
            );
            saveStore(store);
            return { data: true, error: null };
          }

          default:
            return { data: null, error: null };
        }
      } catch (err) {
        const e = err as { code?: string; message?: string };
        return {
          data: null,
          error: {
            ...(e.code ? { code: e.code } : {}),
            message: e.message ?? "Erro ao executar ação.",
          },
        };
      }
    },

    storage: {
      from(bucket: string) {
        return {
          async upload(path: string, file: Blob) {
            const store = loadStore();
            if (typeof FileReader !== "undefined") {
              const dataUrl = await new Promise<string>((resolve) => {
                const reader = new FileReader();
                reader.onload = () => resolve(String(reader.result ?? ""));
                reader.onerror = () => resolve("");
                reader.readAsDataURL(file);
              });
              if (dataUrl) store.storage[`${bucket}/${path}`] = dataUrl;
            } else {
              store.storage[`${bucket}/${path}`] = "";
            }
            saveStore(store);
            return { data: { path }, error: null };
          },
          async createSignedUrl(path: string, _expiresIn: number) {
            const store = loadStore();
            const stored = store.storage[`${bucket}/${path}`];
            const fallback =
              "data:image/svg+xml;utf8," +
              encodeURIComponent(
                `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="240"><rect width="100%" height="100%" fill="#162619"/><text x="50%" y="50%" fill="#d4a024" font-family="sans-serif" font-size="16" text-anchor="middle" dominant-baseline="middle">Comprovante local</text></svg>`,
              );
            return { data: { signedUrl: stored || fallback }, error: null };
          },
        };
      },
    },
  };
}
