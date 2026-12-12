import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  SIMULATED_ARMY_COUNT,
  TEAM_ACCOUNTS_COUNT,
  MIN_ONLINE_MILITARY,
  MAX_ONLINE_MILITARY,
  SIMULATED_ALLOWED_RANKS,
  getSimulatedArmySnapshot,
  getTeamAccountsSnapshot,
  getOnlineSimulatedSummary,
  selfHealAccount,
  readDynamicBotMessages,
  readRecentChatHistory50,
  recordChatMessageInHistory50,
  invalidateSimulatedRamCache,
} from "@/lib/simulated-army";
import {
  canAccessAdminPanel,
  clampProposalCoins,
  clampProposalDiscountPct,
  createTeamProposal,
  generateTeamTicketReply,
  handleCommunityChatAutomation,
  readPatrolLogs,
  readStoreDeliveries,
  readTeamProposals,
  reviewTeamProposal,
  runAdminSuportePatrol,
  triggerInstantStoreDelivery,
} from "@/lib/eb-autonomous-engine";
import {
  MIN_ACCOUNT_AGE_DAYS,
  evaluateRobloxAvatarQuality,
  isAccountOlderThanMinDays,
  isBannedAvatarUrl,
} from "@/lib/roblox-avatar-filter";
import { isAllowedSimulatedItemRarity } from "@/lib/shop";
import { safeReadJson, safeWriteJson } from "@/lib/safe-storage";
import { runWithRateLimit } from "@/lib/roblox-rate-queue";
import { CREATOR_NICK, CREATOR_ROBLOX_ID } from "@/lib/ranks";
import { VERIFIED_STYLISH_ROBLOX_IDS } from "@/lib/roblox-avatars-seed";

describe("Pacote 6.000 Contas + 30 Equipe EB + Cérebro Autônomo + Blindagem", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    invalidateSimulatedRamCache();
  });

  it("gera 6.000 contas militares + 30 contas de equipe (Setor A/B/C) com teto estrito de patente (Recruta..Major) e raridade Comum..Lendário", () => {
    const army = getSimulatedArmySnapshot({ enabled: true, dateKey: "2026-12-12" });
    const team = getTeamAccountsSnapshot({ enabled: true, dateKey: "2026-12-12" });

    expect(army).toHaveLength(SIMULATED_ARMY_COUNT);
    expect(team).toHaveLength(TEAM_ACCOUNTS_COUNT);

    const allowedSet = new Set<string>(SIMULATED_ALLOWED_RANKS);
    expect(allowedSet.has("Recruta")).toBe(true);
    expect(allowedSet.has("Major")).toBe(true);
    expect(allowedSet.has("Marechal")).toBe(false);
    expect(allowedSet.has("Creator")).toBe(false);
    expect(allowedSet.has("Admin")).toBe(false);

    for (const acc of [...army, ...team]) {
      expect(allowedSet.has(acc.rank)).toBe(true);
      expect(acc.nick.toLowerCase()).not.toBe("rip_zio850");
      expect(acc.roblox_id).not.toBe(CREATOR_ROBLOX_ID);
      expect((acc.war_name ?? "").toLowerCase()).not.toContain("atendente");
      expect(acc.nick.toLowerCase()).not.toContain("atendente");
      expect(acc.nick.toLowerCase()).not.toContain("supeb_");
      expect(isBannedAvatarUrl(acc.avatarDataUrl)).toBe(false);
      const banner =
        typeof acc.extra_data["equipped_banner"] === "string"
          ? acc.extra_data["equipped_banner"]
          : null;
      expect(isAllowedSimulatedItemRarity(banner)).toBe(true);
      expect(isAllowedSimulatedItemRarity(acc.equipped_frame)).toBe(true);
      expect(isAllowedSimulatedItemRarity(acc.equipped_tag)).toBe(true);
    }

    expect(VERIFIED_STYLISH_ROBLOX_IDS).not.toContain(CREATOR_ROBLOX_ID);
    expect(VERIFIED_STYLISH_ROBLOX_IDS.length).toBeGreaterThanOrEqual(25);

    const ticketsSector = team.filter((t) => t.teamRole === "Suporte EB");
    const storeSector = team.filter((t) => t.teamRole === "Suporte Loja");
    const guardSector = team.filter((t) => t.teamRole === "Admin Suporte");
    expect(ticketsSector).toHaveLength(10);
    expect(storeSector).toHaveLength(10);
    expect(guardSector).toHaveLength(10);
    expect(ticketsSector[0]!.war_name).toBe("Lucas Andrade");
    expect(ticketsSector[0]!.nick).toBe("Lucas_AndradeEB");
  }, 15000);

  it("mantém o balanceador entre 400 e 1.200 online e turnos exatos nos 3 setores", () => {
    const summary = getOnlineSimulatedSummary({ enabled: true });
    expect(summary.totalMilitary).toBe(6000);
    expect(summary.onlineMilitary).toBeGreaterThanOrEqual(MIN_ONLINE_MILITARY);
    expect(summary.onlineMilitary).toBeLessThanOrEqual(MAX_ONLINE_MILITARY);
    expect(summary.restingMilitary).toBe(6000 - summary.onlineMilitary);

    expect(summary.onlineTicketsStaff).toBe(2);
    expect(summary.onlineStoreStaff).toBeGreaterThanOrEqual(3);
    expect(summary.onlineStoreStaff).toBeLessThanOrEqual(5);
    expect(summary.onlineGuardStaff).toBeGreaterThanOrEqual(6);
    expect(summary.onlineGuardStaff).toBeLessThanOrEqual(8);
  });

  it("bloqueia avatares padrão (382538059) e contas com menos de 90 dias de criação", () => {
    expect(MIN_ACCOUNT_AGE_DAYS).toBe(90);
    expect(
      isBannedAvatarUrl("https://tr.rbxcdn.com/30DAY-AvatarHeadshot-382538059-Png/150/150"),
    ).toBe(true);
    expect(
      evaluateRobloxAvatarQuality({
        assets: [{ id: 382538059, name: "Starter Jeans" }],
      }).approved,
    ).toBe(false);

    const nowMs = Date.now();
    const youngIso = new Date(nowMs - 45 * 86_400_000).toISOString();
    const veteranIso = new Date(nowMs - 180 * 86_400_000).toISOString();
    expect(isAccountOlderThanMinDays(youngIso, MIN_ACCOUNT_AGE_DAYS)).toBe(false);
    expect(isAccountOlderThanMinDays(veteranIso, MIN_ACCOUNT_AGE_DAYS)).toBe(true);
  });

  it("aplica trava rígida bloqueando Admin Suporte de acessar o Painel /admin", () => {
    expect(
      canAccessAdminPanel({ teamRole: "Admin Suporte", hasStaffRank: true, isOwner: true }),
    ).toBe(false);
    expect(canAccessAdminPanel({ teamRole: "Suporte EB" })).toBe(false);
    expect(canAccessAdminPanel({ teamRole: "Suporte Loja" })).toBe(false);
    expect(canAccessAdminPanel({ userId: "team_guard_01", roles: ["admin"] })).toBe(false);
    expect(canAccessAdminPanel({ isCreator: true, userId: "creator_5858801016" })).toBe(true);
    expect(canAccessAdminPanel({ roles: ["admin"], userId: "real_admin_1" })).toBe(true);
  });

  it("mantém Memória Compartilhada contínua no Setor A sem repetir saudação ou pergunta na troca de turno", () => {
    const team = getTeamAccountsSnapshot({ enabled: true }).filter(
      (t) => t.teamSector === "tickets",
    );
    const firstAttendant = team[0]!;
    const secondAttendant = team[1]!;

    const turn1 = generateTeamTicketReply({
      ticketId: "tk_shared_1",
      userNick: "SoldadoTeste",
      category: "Erro de Patente/Treino",
      subject: "Falta promoção",
      userMessage: "Fui aprovado ontem no treino.",
      existingReplies: [],
      attendantOverride: firstAttendant,
    });
    expect(turn1.replyMessage).toContain("Olá");
    expect(turn1.replyMessage).toContain(firstAttendant.nick);

    const turn2 = generateTeamTicketReply({
      ticketId: "tk_shared_1",
      userNick: "SoldadoTeste",
      category: "Erro de Patente/Treino",
      subject: "Falta promoção",
      userMessage: "Era Soldado e o instrutor foi @CapSilva.",
      existingReplies: [
        {
          id: "r1",
          authorId: firstAttendant.id,
          authorNick: firstAttendant.nick,
          isStaff: true,
          message: turn1.replyMessage,
          createdAt: new Date().toISOString(),
        },
      ],
      attendantOverride: secondAttendant,
    });
    expect(turn2.replyMessage).not.toContain("Olá ");
    expect(turn2.replyMessage).toContain(secondAttendant.nick);
    expect(turn2.replyMessage).toContain(firstAttendant.nick);
  });

  it("executa entrega instantânea 0ms no Setor B e patrulha corretiva no Setor C", () => {
    const delivery = triggerInstantStoreDelivery({
      buyerNick: "SoldadoVIP",
      itemName: "banner_ouro_imperial",
      category: "coins",
    });
    expect(delivery.delayMs).toBe(0);
    expect(delivery.attendantRole).toBe("Suporte Loja");
    expect(readStoreDeliveries().length).toBeGreaterThanOrEqual(1);

    const army = getSimulatedArmySnapshot({ enabled: true });
    const bad = selfHealAccount({
      ...army[0]!,
      rank: "Marechal",
      equipped_frame: "frame_mitico_proibido",
      extra_data: { equipped_banner: "banner_supremo_creator" },
    });
    expect(SIMULATED_ALLOWED_RANKS as readonly string[]).toContain(bad.rank);
    expect(isAllowedSimulatedItemRarity(bad.equipped_frame)).toBe(true);
    expect(isAllowedSimulatedItemRarity(bad.extra_data["equipped_banner"] as string | null)).toBe(
      true,
    );

    const patrol = runAdminSuportePatrol({ sampleSize: 120, forceLog: true });
    expect(patrol.guardianRole).toBe("Admin Suporte");
    expect(readPatrolLogs().length).toBeGreaterThanOrEqual(1);
  });

  it("exige aprovação do Creator/Admin para propostas da equipe e limita 300-400 coins / 10%-25%", () => {
    expect(clampProposalCoins(9999)).toBe(400);
    expect(clampProposalCoins(50)).toBe(300);
    expect(clampProposalDiscountPct(90)).toBe(25);
    expect(clampProposalDiscountPct(2)).toBe(10);

    const prop = createTeamProposal({
      kind: "promo_code",
      code: "EB-TESTE",
      coinsAmount: 900,
    });
    expect(prop.status).toBe("pending");
    expect(prop.coinsAmount).toBe(400);

    expect(() =>
      reviewTeamProposal({
        proposalId: prop.id,
        decision: "approved",
        reviewerNick: "Fernando_CamposEB",
        canApprove: false,
      }),
    ).toThrow();

    const approved = reviewTeamProposal({
      proposalId: prop.id,
      decision: "approved",
      reviewerNick: CREATOR_NICK,
      reviewerRobloxId: CREATOR_ROBLOX_ID,
      canApprove: true,
    });
    expect(approved.status).toBe("approved");
    expect(readTeamProposals().find((p) => p.id === prop.id)?.status).toBe("approved");
  });

  it("anuncia descanso quando @Nick em repouso é mencionado, responde imediato ao Creator e aplica anti-repetição de 50 mensagens", () => {
    const army = getSimulatedArmySnapshot({ enabled: true });
    const restingMember = army.find((m) => m.statusState === "resting");
    expect(restingMember).toBeTruthy();

    const res = handleCommunityChatAutomation({
      senderNick: CREATOR_NICK,
      messageText: `Olá @${restingMember!.nick}, reporte no QG!`,
      isCreatorSender: true,
    });
    expect(res.restingNoticePosted).toContain(restingMember!.nick);
    expect(res.queuedReturnReplies).toContain(restingMember!.nick);
    expect(res.immediateRepliesCount).toBeGreaterThanOrEqual(1);

    const bots = readDynamicBotMessages();
    expect(bots.some((m) => m.message.includes("Offline (Descansando)"))).toBe(true);

    recordChatMessageInHistory50("Mensagem tática exclusiva 50");
    expect(readRecentChatHistory50()).toContain("Mensagem tática exclusiva 50");
  });

  it("protege localStorage contra QuotaExceededError e processa fila com limite de taxa silencioso", async () => {
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Quota exceeded", "QuotaExceededError");
    });
    expect(safeWriteJson("eb_test_quota", { ok: true })).toBe(false);
    spy.mockRestore();

    expect(safeWriteJson("eb_test_ok", { ok: 123 })).toBe(true);
    expect(safeReadJson("eb_test_ok", { ok: 0 })).toEqual({ ok: 123 });

    const out = await Promise.all([1, 2, 3].map((x) => runWithRateLimit(async () => x * 10)));
    expect(out).toEqual([10, 20, 30]);
  });
});
