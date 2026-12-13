import { useSyncExternalStore } from "react";
import type { TicketCategory, TicketReply } from "./app-types";
import { pushLiveNotification } from "./notifications";
import { isCreatorAccount } from "./ranks";
import { isBannedAvatarUrl } from "./roblox-avatar-filter";
import { safeReadJson, safeWriteJson } from "./safe-storage";
import { isAllowedSimulatedItemRarity } from "./shop";
import {
  SIMULATED_ALLOWED_RANKS,
  appendDynamicBotMessage,
  findSimulatedOrTeamByNick,
  getOnlineSimulatedSummary,
  getSimulatedArmySnapshot,
  getTeamAccountsSnapshot,
  invalidateSimulatedRamCache,
  selfHealAccount,
  triggerBotInteractionsForMessage,
  type SimulatedMemberRecord,
  type TeamSector,
} from "./simulated-army";

const TICKET_MEMORY_KEY = "eb_shared_ticket_memory_v1";
const STORE_DELIVERIES_KEY = "eb_store_deliveries_v1";
const PATROL_LOGS_KEY = "eb_patrol_logs_v1";
const TEAM_PROPOSALS_KEY = "eb_team_proposals_v1";
const PENDING_MENTIONS_KEY = "eb_pending_mentions_v1";

export type SharedTicketMemoryEntry = {
  ticketId: string;
  userNick: string;
  category: TicketCategory;
  subject: string;
  greeted: boolean;
  askedQuestions: string[];
  lastUserMessage: string;
  lastStaffMessage: string;
  lastAttendantNick: string;
  resolvedSteps: string[];
  updatedAt: string;
};

export type StoreDeliveryLog = {
  id: string;
  attendantId: string;
  attendantNick: string;
  attendantRole: "Suporte Loja";
  buyerNick: string;
  itemName: string;
  category: "coins" | "limited" | "event" | "vip";
  delayMs: 0;
  deliveredAt: string;
};

export type PatrolLogEntry = {
  id: string;
  guardianId: string;
  guardianNick: string;
  guardianRole: "Admin Suporte";
  checkedCount: number;
  violationsFixed: number;
  summary: string;
  createdAt: string;
};

export type TeamProposalKind = "promo_code" | "store_discount";
export type TeamProposalStatus = "pending" | "approved" | "rejected";

export type TeamProposal = {
  id: string;
  kind: TeamProposalKind;
  proposedById: string;
  proposedByNick: string;
  proposedByRole: string;
  title: string;
  code?: string | undefined;
  coinsAmount?: number | undefined; // Estritamente 300..400
  maxUses?: number | undefined;
  discountTarget?: "coin_discount" | "vip_discount" | "both" | undefined;
  discountPct?: number | undefined; // Estritamente 10..25
  rationale: string;
  status: TeamProposalStatus;
  reviewedByNick: string | null;
  reviewedAt: string | null;
  createdAt: string;
};

type PendingMentionReply = {
  id: string;
  targetNick: string;
  targetId: string;
  senderNick: string;
  originalMessage: string;
  createdAt: string;
};

export type AutonomousEngineSnapshot = {
  tick: number;
  lastUpdatedAt: string;
  totalMilitary: number;
  onlineMilitary: number;
  playingMilitary: number;
  restingMilitary: number;
  onlineTicketsStaff: number;
  onlineStoreStaff: number;
  onlineGuardStaff: number;
  pendingProposalsCount: number;
  patrolLogsCount: number;
  storeDeliveriesCount: number;
};

const listeners = new Set<() => void>();
let deferredStartTimer: ReturnType<typeof setTimeout> | null = null;
let visibilityBound = false;
let lastCycleAt = 0;
let engineTick = 0;

let cachedSnapshot: AutonomousEngineSnapshot = {
  tick: 0,
  lastUpdatedAt: new Date(0).toISOString(),
  totalMilitary: 6000,
  onlineMilitary: 760,
  playingMilitary: 300,
  restingMilitary: 5240,
  onlineTicketsStaff: 2,
  onlineStoreStaff: 4,
  onlineGuardStaff: 7,
  pendingProposalsCount: 0,
  patrolLogsCount: 0,
  storeDeliveriesCount: 0,
};

function computeSnapshot(): AutonomousEngineSnapshot {
  const summary = getOnlineSimulatedSummary();
  const proposals = readTeamProposals();
  const patrols = readPatrolLogs();
  const deliveries = readStoreDeliveries();
  return {
    tick: engineTick,
    lastUpdatedAt: new Date().toISOString(),
    ...summary,
    pendingProposalsCount: proposals.filter((p) => p.status === "pending").length,
    patrolLogsCount: patrols.length,
    storeDeliveriesCount: deliveries.length,
  };
}

function emitSnapshot(force = false) {
  const next = computeSnapshot();
  const changed =
    force ||
    next.onlineMilitary !== cachedSnapshot.onlineMilitary ||
    next.playingMilitary !== cachedSnapshot.playingMilitary ||
    next.restingMilitary !== cachedSnapshot.restingMilitary ||
    next.onlineTicketsStaff !== cachedSnapshot.onlineTicketsStaff ||
    next.onlineStoreStaff !== cachedSnapshot.onlineStoreStaff ||
    next.onlineGuardStaff !== cachedSnapshot.onlineGuardStaff ||
    next.pendingProposalsCount !== cachedSnapshot.pendingProposalsCount ||
    next.patrolLogsCount !== cachedSnapshot.patrolLogsCount ||
    next.storeDeliveriesCount !== cachedSnapshot.storeDeliveriesCount;

  cachedSnapshot = next;
  if (!changed) return;

  for (const l of listeners) {
    try {
      l();
    } catch {
      // Ignore subscriber error
    }
  }
}

export function subscribeAutonomousEngine(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getAutonomousSnapshot(): AutonomousEngineSnapshot {
  return cachedSnapshot;
}

export function useAutonomousSnapshot(): AutonomousEngineSnapshot {
  return useSyncExternalStore(
    subscribeAutonomousEngine,
    getAutonomousSnapshot,
    getAutonomousSnapshot,
  );
}

/**
 * Trava Rígida de Permissão do Setor C ("Admin Suporte"):
 * "Admin Suporte" NUNCA tem acesso ao painel /admin nem às ações de Admin real.
 */
export function canAccessAdminPanel(params: {
  isCreator?: boolean;
  isOwner?: boolean;
  hasStaffRank?: boolean;
  roles?: readonly string[];
  teamRole?: string | null;
  userId?: string | null;
}): boolean {
  if (
    params.teamRole === "Admin Suporte" ||
    params.teamRole === "Suporte EB" ||
    params.teamRole === "Suporte Loja"
  ) {
    return false;
  }
  if (params.userId && (params.userId.startsWith("team_") || params.userId.startsWith("sim_eb_"))) {
    return false;
  }
  if (params.isCreator || params.isOwner || params.hasStaffRank) return true;
  if (Array.isArray(params.roles) && params.roles.some((r) => r === "admin" || r === "owner")) {
    return true;
  }
  return false;
}

export function pickActiveSectorMembers(sector: TeamSector): SimulatedMemberRecord[] {
  const team = getTeamAccountsSnapshot({ enabled: true });
  return team.filter((t) => t.teamSector === sector && t.statusState !== "resting");
}

function pickActiveSectorMember(sector: TeamSector, offset = 0): SimulatedMemberRecord {
  const active = pickActiveSectorMembers(sector);
  if (active.length > 0) {
    return active[(engineTick + offset) % active.length]!;
  }
  const allSector = getTeamAccountsSnapshot({ enabled: true }).filter(
    (t) => t.teamSector === sector,
  );
  return allSector[offset % Math.max(1, allSector.length)]!;
}

// ====================================================================
// SETOR A — MEMÓRIA COMPARTILHADA DE TICKETS (SUPORTE EB)
// ====================================================================
export function readSharedTicketMemoryMap(): Record<string, SharedTicketMemoryEntry> {
  const raw = safeReadJson<unknown>(TICKET_MEMORY_KEY, {});
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  return raw as Record<string, SharedTicketMemoryEntry>;
}

function saveSharedTicketMemoryMap(map: Record<string, SharedTicketMemoryEntry>) {
  // Mantém no máximo os 60 tickets mais recentes para proteger a quota
  const entries = Object.entries(map)
    .sort((a, b) => b[1].updatedAt.localeCompare(a[1].updatedAt))
    .slice(0, 60);
  safeWriteJson(TICKET_MEMORY_KEY, Object.fromEntries(entries));
}

export function getTicketMemory(ticketId: string): SharedTicketMemoryEntry | null {
  const map = readSharedTicketMemoryMap();
  return map[ticketId] ?? null;
}

export function generateTeamTicketReply(params: {
  ticketId: string;
  userNick: string;
  category: TicketCategory;
  subject: string;
  userMessage: string;
  existingReplies: TicketReply[];
  attendantOverride?: SimulatedMemberRecord;
}): {
  attendant: SimulatedMemberRecord;
  replyMessage: string;
  memory: SharedTicketMemoryEntry;
} {
  const attendant =
    params.attendantOverride ?? pickActiveSectorMember("tickets", params.existingReplies.length);
  const map = readSharedTicketMemoryMap();
  const prev = map[params.ticketId];
  const hasPreviousStaffReply =
    Boolean(prev?.greeted) || params.existingReplies.some((r) => r.isStaff);

  const normalizedUserMsg = params.userMessage.trim();
  const isUserRepeatingQuestion =
    Boolean(prev?.lastUserMessage) &&
    prev!.lastUserMessage.trim().toLowerCase() === normalizedUserMsg.toLowerCase();

  const isCreatorUser = params.userNick.trim().toLowerCase() === "rip_zio850";
  const prefix = isCreatorUser ? "Comandante @rip_zio850, " : `@${params.userNick}, `;

  let replyMessage = "";
  const askedQuestions = new Set<string>(prev?.askedQuestions ?? []);
  const resolvedSteps = new Set<string>(prev?.resolvedSteps ?? []);

  if (!hasPreviousStaffReply) {
    // Primeira resposta da equipe no ticket: acolhe uma única vez e solicita apenas o dado essencial
    const categoryAsk =
      params.category === "Erro de Patente/Treino"
        ? "Conferimos seu histórico inicial no QG. Caso tenha print ou data da promoção, envie por aqui."
        : params.category === "Pagamento VIP/Pix"
          ? "Já encaminhamos a checagem do comprovante VIP/Pix para liberação imediata."
          : params.category === "Denúncia de Admin Abuser"
            ? "Protocolo disciplinar aberto em sigilo para análise imediata."
            : "Recebemos sua solicitação no atendimento contínuo do Suporte EB.";

    const firstQuestion =
      params.category === "Erro de Patente/Treino"
        ? "Qual era a patente anterior e o instrutor responsável?"
        : params.category === "Pagamento VIP/Pix"
          ? "Qual o horário aproximado do pagamento?"
          : "Deseja acrescentar mais algum detalhe sobre o caso?";

    askedQuestions.add(firstQuestion);
    resolvedSteps.add("triagem_inicial");
    replyMessage = `Olá ${prefix}sou ${attendant.nick} (Suporte EB). ${categoryAsk} ${firstQuestion}`;
  } else {
    // Continuidade de turno por memória compartilhada: NÃO repete saudação nem perguntas já feitas!
    if (isUserRepeatingQuestion) {
      replyMessage = `${prefix}aqui é ${attendant.nick} (turno atual). Reforçando o registro anterior do protocolo "${params.subject}": seguimos validando "${normalizedUserMsg.slice(0, 60)}" sem pendências adicionais.`;
    } else {
      resolvedSteps.add(`analise_${params.existingReplies.length + 1}`);
      const low = normalizedUserMsg.toLowerCase();
      if (
        low.includes("print") ||
        low.includes("comprovante") ||
        low.includes("sim") ||
        low.includes("ok")
      ) {
        replyMessage = `${prefix}dando sequência ao seu atendimento (assumido por ${attendant.nick} a partir do histórico de ${prev?.lastAttendantNick ?? "equipe anterior"}): recebemos sua confirmação sobre "${params.subject}" e já atualizamos o protocolo para conclusão.`;
      } else {
        replyMessage = `${prefix}continuando seu atendimento sobre "${params.subject}" (assumido por ${attendant.nick} a partir do histórico de ${prev?.lastAttendantNick ?? "equipe anterior"}): registrei sua atualização "${normalizedUserMsg.slice(0, 80)}" e já estamos avançando para a solução definitiva.`;
      }
    }
  }

  const nextMem: SharedTicketMemoryEntry = {
    ticketId: params.ticketId,
    userNick: params.userNick,
    category: params.category,
    subject: params.subject,
    greeted: true,
    askedQuestions: Array.from(askedQuestions),
    lastUserMessage: normalizedUserMsg,
    lastStaffMessage: replyMessage,
    lastAttendantNick: attendant.nick,
    resolvedSteps: Array.from(resolvedSteps),
    updatedAt: new Date().toISOString(),
  };

  map[params.ticketId] = nextMem;
  saveSharedTicketMemoryMap(map);

  return { attendant, replyMessage, memory: nextMem };
}

// ====================================================================
// SETOR B — ENTREGA INSTANTÂNEA DA LOJA (SUPORTE LOJA — 0ms DELAY)
// ====================================================================
export function readStoreDeliveries(): StoreDeliveryLog[] {
  const parsed = safeReadJson<unknown>(STORE_DELIVERIES_KEY, []);
  return Array.isArray(parsed) ? (parsed as StoreDeliveryLog[]).slice(0, 40) : [];
}

export function triggerInstantStoreDelivery(params: {
  buyerNick: string;
  itemName: string;
  category: "coins" | "limited" | "event" | "vip";
}): StoreDeliveryLog {
  const attendant = pickActiveSectorMember("loja", Date.now() % 10);
  const entry: StoreDeliveryLog = {
    id: `deliv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    attendantId: attendant.id,
    attendantNick: attendant.nick,
    attendantRole: "Suporte Loja",
    buyerNick: params.buyerNick,
    itemName: params.itemName,
    category: params.category,
    delayMs: 0,
    deliveredAt: new Date().toISOString(),
  };

  const prev = readStoreDeliveries();
  safeWriteJson(STORE_DELIVERIES_KEY, [entry, ...prev].slice(0, 40));

  pushLiveNotification({
    kind: "shop",
    title: `Entrega Instantânea · ${attendant.nick}`,
    message: `${attendant.nick} (Suporte Loja) entregou "${params.itemName}" para ${params.buyerNick} imediatamente.`,
    showToast: true,
  });

  emitSnapshot();
  return entry;
}

// ====================================================================
// SETOR C — PATRULHA E AUTO-REPARO (ADMIN SUPORTE — SEM ACESSO AO /admin)
// ====================================================================
export function readPatrolLogs(): PatrolLogEntry[] {
  const parsed = safeReadJson<unknown>(PATROL_LOGS_KEY, []);
  return Array.isArray(parsed) ? (parsed as PatrolLogEntry[]).slice(0, 40) : [];
}

export function runAdminSuportePatrol(options?: {
  sampleSize?: number;
  forceLog?: boolean;
}): PatrolLogEntry {
  const guardian = pickActiveSectorMember("patrol", engineTick);
  const army = getSimulatedArmySnapshot({ enabled: true });
  const team = getTeamAccountsSnapshot({ enabled: true });
  const allAccounts = [...team, ...army];
  const allowedRankSet = new Set<string>(SIMULATED_ALLOWED_RANKS);
  const sampleSize = Math.min(allAccounts.length, options?.sampleSize ?? 300);
  const offset = (engineTick * 97) % Math.max(1, allAccounts.length);

  let violationsFixed = 0;
  for (let i = 0; i < sampleSize; i++) {
    const acc = allAccounts[(offset + i) % allAccounts.length]!;
    const banner =
      typeof acc.extra_data["equipped_banner"] === "string"
        ? acc.extra_data["equipped_banner"]
        : null;
    const hasViolation =
      !allowedRankSet.has(acc.rank) ||
      !isAllowedSimulatedItemRarity(banner) ||
      !isAllowedSimulatedItemRarity(acc.equipped_frame) ||
      !isAllowedSimulatedItemRarity(acc.equipped_tag) ||
      isBannedAvatarUrl(acc.avatarDataUrl) ||
      acc.nick.trim().toLowerCase() === "rip_zio850" ||
      acc.roblox_id === 5858801016;

    if (hasViolation) {
      selfHealAccount(acc);
      violationsFixed++;
    }
  }

  if (violationsFixed > 0) {
    invalidateSimulatedRamCache();
  }

  const entry: PatrolLogEntry = {
    id: `patrol_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    guardianId: guardian.id,
    guardianNick: guardian.nick,
    guardianRole: "Admin Suporte",
    checkedCount: sampleSize,
    violationsFixed,
    summary:
      violationsFixed > 0
        ? `${guardian.nick} auditou ${sampleSize} contas e corrigiu ${violationsFixed} irregularidade(s) automaticamente.`
        : `${guardian.nick} auditou ${sampleSize} contas — 0 irregularidades encontradas (teto Major e Comum-Lendário íntegros).`,
    createdAt: new Date().toISOString(),
  };

  if (options?.forceLog || violationsFixed > 0 || engineTick % 4 === 0) {
    const prev = readPatrolLogs();
    safeWriteJson(PATROL_LOGS_KEY, [entry, ...prev].slice(0, 40));
  }

  emitSnapshot();
  return entry;
}

// ====================================================================
// PROPOSTAS DA EQUIPE COM TRAVA OBRIGATÓRIA DE APROVAÇÃO
// ====================================================================
export function clampProposalCoins(raw: number): number {
  if (!Number.isFinite(raw)) return 300;
  return Math.max(300, Math.min(400, Math.round(raw)));
}

export function clampProposalDiscountPct(raw: number): number {
  if (!Number.isFinite(raw)) return 15;
  return Math.max(10, Math.min(25, Math.round(raw)));
}

export function readTeamProposals(): TeamProposal[] {
  const parsed = safeReadJson<unknown>(TEAM_PROPOSALS_KEY, []);
  return Array.isArray(parsed) ? (parsed as TeamProposal[]).slice(0, 30) : [];
}

function saveTeamProposals(items: TeamProposal[]) {
  safeWriteJson(TEAM_PROPOSALS_KEY, items.slice(0, 30));
  emitSnapshot();
}

export function createTeamProposal(input: {
  kind: TeamProposalKind;
  code?: string | undefined;
  coinsAmount?: number | undefined;
  maxUses?: number | undefined;
  discountTarget?: "coin_discount" | "vip_discount" | "both" | undefined;
  discountPct?: number | undefined;
  rationale?: string | undefined;
  proposer?: SimulatedMemberRecord | undefined;
}): TeamProposal {
  const proposer =
    input.proposer ??
    pickActiveSectorMember(input.kind === "store_discount" ? "loja" : "tickets", engineTick);

  const now = new Date().toISOString();
  const safeCoins =
    input.kind === "promo_code" ? clampProposalCoins(input.coinsAmount ?? 350) : undefined;
  const safePct =
    input.kind === "store_discount" ? clampProposalDiscountPct(input.discountPct ?? 15) : undefined;
  const cleanCode =
    input.kind === "promo_code"
      ? input.code
          ?.trim()
          .toUpperCase()
          .replace(/[^A-Z0-9_-]/g, "") || `EB-${Math.floor(100 + Math.random() * 899)}`
      : undefined;

  const proposal: TeamProposal = {
    id: `prop_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    kind: input.kind,
    proposedById: proposer.id,
    proposedByNick: proposer.nick,
    proposedByRole: proposer.teamRole ?? "Equipe EB",
    title:
      input.kind === "promo_code"
        ? `Código ${cleanCode} (${safeCoins} coins)`
        : `Desconto ${safePct}% na Loja`,
    code: cleanCode,
    coinsAmount: safeCoins,
    maxUses:
      input.kind === "promo_code" ? Math.max(10, Math.min(500, input.maxUses ?? 100)) : undefined,
    discountTarget:
      input.kind === "store_discount" ? (input.discountTarget ?? "coin_discount") : undefined,
    discountPct: safePct,
    rationale:
      input.rationale?.trim() ||
      (input.kind === "promo_code"
        ? "Sugestão da equipe de atendimento para incentivar atividade da tropa."
        : "Sugestão da equipe da loja para promoção temporária controlada."),
    status: "pending", // SEMPRE pendente até aprovação explícita do Creator ou Admin real
    reviewedByNick: null,
    reviewedAt: null,
    createdAt: now,
  };

  const prev = readTeamProposals();
  saveTeamProposals([proposal, ...prev]);
  return proposal;
}

export function reviewTeamProposal(params: {
  proposalId: string;
  decision: "approved" | "rejected";
  reviewerNick: string;
  reviewerRobloxId?: number | null;
  canApprove: boolean;
}): TeamProposal {
  if (!params.canApprove && !isCreatorAccount(params.reviewerRobloxId, params.reviewerNick)) {
    throw new Error("Apenas o Creator ou um Admin autorizado pode aprovar propostas da equipe.");
  }
  const all = readTeamProposals();
  const idx = all.findIndex((p) => p.id === params.proposalId);
  if (idx < 0) throw new Error("Proposta não encontrada.");
  const target = all[idx]!;
  if (target.status !== "pending") {
    throw new Error("Esta proposta já foi avaliada.");
  }

  const updated: TeamProposal = {
    ...target,
    coinsAmount:
      target.kind === "promo_code" ? clampProposalCoins(target.coinsAmount ?? 350) : undefined,
    discountPct:
      target.kind === "store_discount"
        ? clampProposalDiscountPct(target.discountPct ?? 15)
        : undefined,
    status: params.decision,
    reviewedByNick: params.reviewerNick,
    reviewedAt: new Date().toISOString(),
  };

  const next = [...all];
  next[idx] = updated;
  saveTeamProposals(next);

  if (params.decision === "approved") {
    const announcer = pickActiveSectorMember(
      updated.kind === "store_discount" ? "loja" : "tickets",
      1,
    );
    const announcement =
      updated.kind === "promo_code"
        ? `Atenção tropa! O código oficial ${updated.code} (${updated.coinsAmount} Emperor Coins) foi aprovado por @${params.reviewerNick} e já pode ser resgatado na Loja!`
        : `Promoção aprovada por @${params.reviewerNick}! Desconto de ${updated.discountPct}% liberado na Loja agora!`;

    appendDynamicBotMessage({
      id: `team_announce_${Date.now()}_${updated.id}`,
      userId: announcer.id,
      nick: announcer.nick,
      rank: announcer.rank,
      equippedTag: announcer.equipped_tag,
      equippedFrame: announcer.equipped_frame,
      equippedNickEffect: null,
      nickPalette: null,
      isCreatorSender: false,
      message: announcement,
      createdAt: new Date().toISOString(),
      avatarDataUrl: announcer.avatarDataUrl,
    });
  }

  return updated;
}

// ====================================================================
// MENÇÕES @NICK (INCLUINDO DESCANSO) & RESPOSTA IMEDIATA AO CREATOR
// ====================================================================
function readPendingMentions(): PendingMentionReply[] {
  const parsed = safeReadJson<unknown>(PENDING_MENTIONS_KEY, []);
  return Array.isArray(parsed) ? (parsed as PendingMentionReply[]).slice(-20) : [];
}

function savePendingMentions(items: PendingMentionReply[]) {
  safeWriteJson(PENDING_MENTIONS_KEY, items.slice(-20));
}

export function handleCommunityChatAutomation(params: {
  senderNick: string;
  messageText: string;
  isCreatorSender: boolean;
}): {
  restingNoticePosted: string[];
  queuedReturnReplies: string[];
  immediateRepliesCount: number;
} {
  const restingNoticePosted: string[] = [];
  const queuedReturnReplies: string[] = [];
  let immediateRepliesCount = 0;

  const mentionMatches = params.messageText.match(/@([A-Za-z0-9_.-]{2,32})/g) ?? [];
  const uniqueMentioned = Array.from(new Set(mentionMatches.map((m) => m.slice(1).trim())));

  const pendingQueue = readPendingMentions();
  const activeSectorHelper = pickActiveSectorMember("tickets", 0);

  for (const mentionedNick of uniqueMentioned) {
    if (mentionedNick.toLowerCase() === params.senderNick.trim().toLowerCase()) continue;
    const target = findSimulatedOrTeamByNick(mentionedNick, { enabled: true });
    if (!target) continue;

    if (target.statusState === "resting") {
      // Avisa no chat que está descansando e agenda resposta para quando retornar
      const noticeText = `@${params.senderNick} ${target.nick} está em período de descanso (Offline (Descansando)) no momento. Sua menção foi registrada e ele responderá assim que retornar ao turno!`;
      appendDynamicBotMessage({
        id: `rest_notice_${Date.now()}_${target.id}`,
        userId: activeSectorHelper.id,
        nick: activeSectorHelper.nick,
        rank: activeSectorHelper.rank,
        equippedTag: activeSectorHelper.equipped_tag,
        equippedFrame: activeSectorHelper.equipped_frame,
        equippedNickEffect: null,
        nickPalette: null,
        isCreatorSender: false,
        message: noticeText,
        createdAt: new Date(Date.now() + 700).toISOString(),
        avatarDataUrl: activeSectorHelper.avatarDataUrl,
      });
      restingNoticePosted.push(target.nick);

      pendingQueue.push({
        id: `pm_${Date.now()}_${target.id}`,
        targetNick: target.nick,
        targetId: target.id,
        senderNick: params.senderNick,
        originalMessage: params.messageText.slice(0, 80),
        createdAt: new Date().toISOString(),
      });
      queuedReturnReplies.push(target.nick);
    } else {
      // Conta mencionada está online -> responde diretamente
      const replyText = params.isCreatorSender
        ? `@${params.senderNick} Presente e à disposição, Comandante! Recebi sua chamada sobre "${params.messageText.slice(0, 50)}".`
        : `@${params.senderNick} Opa, tô online no QG agora! Vi sua mensagem: "${params.messageText.slice(0, 50)}".`;
      appendDynamicBotMessage({
        id: `mention_reply_${Date.now()}_${target.id}`,
        userId: target.id,
        nick: target.nick,
        rank: target.rank,
        equippedTag: target.equipped_tag,
        equippedFrame: target.equipped_frame,
        equippedNickEffect: null,
        nickPalette: null,
        isCreatorSender: false,
        message: replyText,
        createdAt: new Date(Date.now() + 1100).toISOString(),
        avatarDataUrl: target.avatarDataUrl,
      });
      immediateRepliesCount++;
    }
  }

  if (queuedReturnReplies.length > 0) {
    savePendingMentions(pendingQueue);
  }

  const creatorWasMentioned = uniqueMentioned.some((n) => n.toLowerCase() === "rip_zio850");
  if (params.isCreatorSender || creatorWasMentioned) {
    const replies = triggerBotInteractionsForMessage({
      senderNick: params.senderNick,
      messageText: params.messageText,
      replyCount: params.isCreatorSender ? 3 : 2,
    });
    immediateRepliesCount += replies.length;
  }

  return { restingNoticePosted, queuedReturnReplies, immediateRepliesCount };
}

function flushReturnedMentionReplies() {
  const pending = readPendingMentions();
  if (pending.length === 0) return;

  const stillWaiting: PendingMentionReply[] = [];
  for (const item of pending) {
    const target = findSimulatedOrTeamByNick(item.targetNick, { enabled: true });
    const ageMs = Date.now() - new Date(item.createdAt).getTime();
    if (target && (target.statusState !== "resting" || ageMs > 90_000)) {
      appendDynamicBotMessage({
        id: `return_reply_${Date.now()}_${item.id}`,
        userId: target.id,
        nick: target.nick,
        rank: target.rank,
        equippedTag: target.equipped_tag,
        equippedFrame: target.equipped_frame,
        equippedNickEffect: null,
        nickPalette: null,
        isCreatorSender: false,
        message: `@${item.senderNick} Voltei do descanso agora! Sobre sua mensagem "${item.originalMessage}", já estou ativo no QG para responder.`,
        createdAt: new Date().toISOString(),
        avatarDataUrl: target.avatarDataUrl,
      });
    } else if (target) {
      stillWaiting.push(item);
    }
  }
  savePendingMentions(stillWaiting);
}

// ====================================================================
// CONTROLADOR CENTRAL ÚNICO (SETINTERVAL COM LIMPEZA)
// ====================================================================
export function runAutonomousCycleTick(force = false): void {
  try {
    if (!force && typeof document !== "undefined" && document.visibilityState === "hidden") {
      return;
    }
    engineTick++;
    flushReturnedMentionReplies();

    // A cada 3 ciclos (~60s), Setor C (Admin Suporte) realiza patrulha de auditoria
    if (engineTick % 3 === 1) {
      runAdminSuportePatrol({ sampleSize: 300, forceLog: engineTick === 1 });
    }

    // Semeia 1 proposta pendente inicial da equipe se não houver nenhuma pendente ainda
    const proposals = readTeamProposals();
    if (proposals.length === 0) {
      createTeamProposal({
        kind: "promo_code",
        code: "EB-TROPA350",
        coinsAmount: 350,
        maxUses: 100,
        rationale: "Sugestão inicial do Suporte EB para recompensar militares ativos hoje.",
      });
    }

    emitSnapshot(engineTick === 1);
  } catch {
    // Recuperação silenciosa em ciclos autônomos
  }
}

function onEngineVisibility() {
  if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
  const now = Date.now();
  if (now - lastCycleAt < 20_000) return;
  lastCycleAt = now;
  runAutonomousCycleTick(false);
}

export function startEbAutonomousEngine(_intervalMs = 20_000): () => void {
  if (typeof window === "undefined") return () => {};
  if (deferredStartTimer || visibilityBound) {
    return stopEbAutonomousEngine;
  }
  deferredStartTimer = setTimeout(() => {
    deferredStartTimer = null;
    lastCycleAt = Date.now();
    runAutonomousCycleTick(true);
  }, 1_500);
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", onEngineVisibility);
    visibilityBound = true;
  }
  return stopEbAutonomousEngine;
}

export function stopEbAutonomousEngine(): void {
  if (deferredStartTimer) {
    clearTimeout(deferredStartTimer);
    deferredStartTimer = null;
  }
  if (visibilityBound && typeof document !== "undefined") {
    document.removeEventListener("visibilitychange", onEngineVisibility);
    visibilityBound = false;
  }
}
