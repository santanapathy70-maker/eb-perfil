import { parseExtraData, type ExtraProfileData, type PlayerMissionsState } from "./app-types";
import { readSlotsFromExtra } from "./ranks";

export type MissionCategory = "now" | "daily";
export type MissionDifficulty = "Fácil" | "Média" | "Difícil";

export type MissionId =
  | "verify_roblox"
  | "equip_banner_or_frame"
  | "customize_nick_color"
  | "visit_treinos_taf"
  | "configure_rank_slot"
  | "daily_checkin"
  | "daily_consult_ai"
  | "daily_complete_training"
  | "daily_complete_all"
  | "daily_elite_challenge";

export type MissionDefinition = {
  id: MissionId;
  category: MissionCategory;
  title: string;
  description: string;
  rewardCoins: number;
  difficulty: MissionDifficulty;
  actionLabel: string | null;
  actionTo: "/perfil" | "/inventario" | "/operacoes" | "/ia" | "checkin" | null;
};

export const MISSION_CATALOG: readonly MissionDefinition[] = [
  // Missões de Agora (Imediatas - One-time)
  {
    id: "verify_roblox",
    category: "now",
    title: "Verificar conta no Roblox",
    description:
      "Vincule e conclua sua verificação oficial com uma conta Roblox do grupo EB Emperor.",
    rewardCoins: 100,
    difficulty: "Fácil",
    actionLabel: "Ver Perfil",
    actionTo: "/perfil",
  },
  {
    id: "equip_banner_or_frame",
    category: "now",
    title: "Equipar um Banner ou Moldura",
    description: "Ative qualquer Banner animado ou Moldura de avatar no seu Inventário ou Perfil.",
    rewardCoins: 80,
    difficulty: "Fácil",
    actionLabel: "Ir ao Inventário",
    actionTo: "/inventario",
  },
  {
    id: "customize_nick_color",
    category: "now",
    title: "Personalizar a cor do Nick",
    description:
      "Escolha sua paleta de cores individual ou equipe um efeito animado para o seu Nick.",
    rewardCoins: 70,
    difficulty: "Fácil",
    actionLabel: "Personalizar Nick",
    actionTo: "/perfil",
  },
  {
    id: "visit_treinos_taf",
    category: "now",
    title: "Visitar a aba Treinos & TAF",
    description:
      "Acesse a aba de Treinos & TAF para conferir os horários de instrução e requisitos.",
    rewardCoins: 60,
    difficulty: "Fácil",
    actionLabel: "Abrir Treinos & TAF",
    actionTo: "/operacoes",
  },
  {
    id: "configure_rank_slot",
    category: "now",
    title: "Configurar um Slot de patente",
    description: "Personalize título, banner ou tag de um slot (ou desbloqueie um slot adicional).",
    rewardCoins: 120,
    difficulty: "Média",
    actionLabel: "Configurar Slots",
    actionTo: "/perfil",
  },

  // Missões Diárias (Renovam a cada 24h UTC - Máximo 300–400 moedas)
  {
    id: "daily_checkin",
    category: "daily",
    title: "Check-in diário no quartel",
    description: "Apresente-se em serviço hoje clicando em Fazer Check-in Diário.",
    rewardCoins: 80,
    difficulty: "Fácil",
    actionLabel: "Fazer Check-in Hoje",
    actionTo: "checkin",
  },
  {
    id: "daily_consult_ai",
    category: "daily",
    title: "Consultar a IA do EB",
    description: "Envie uma pergunta sobre patentes, divisões ou regras na aba IA EB hoje.",
    rewardCoins: 150,
    difficulty: "Média",
    actionLabel: "Ir para IA EB",
    actionTo: "/ia",
  },
  {
    id: "daily_complete_training",
    category: "daily",
    title: "Completar um treino ou TAF",
    description: "Confirme presença em um treino agendado ou receba avaliação de TAF hoje.",
    rewardCoins: 200,
    difficulty: "Média",
    actionLabel: "Ir para Treinos & TAF",
    actionTo: "/operacoes",
  },
  {
    id: "daily_complete_all",
    category: "daily",
    title: "Completar todas as tarefas do dia",
    description:
      "Finalize as 3 tarefas diárias principais (Check-in + IA EB + Treino/TAF) no mesmo dia.",
    rewardCoins: 350,
    difficulty: "Difícil",
    actionLabel: null,
    actionTo: null,
  },
  {
    id: "daily_elite_challenge",
    category: "daily",
    title: "Desafio de Elite Diário",
    description:
      "Cumpra o protocolo completo de elite hoje: Check-in + IA EB + Treino/TAF + Banner ou Moldura equipado.",
    rewardCoins: 400,
    difficulty: "Difícil",
    actionLabel: null,
    actionTo: null,
  },
];

export function getUtcDateKey(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function getNextDailyResetInfo(now = new Date()): {
  hours: number;
  minutes: number;
  seconds: number;
  formatted: string;
} {
  const nextMidnightUtc = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1,
    0,
    0,
    0,
    0,
  );
  const diffSec = Math.max(0, Math.floor((nextMidnightUtc - now.getTime()) / 1000));
  const hours = Math.floor(diffSec / 3600);
  const minutes = Math.floor((diffSec % 3600) / 60);
  const seconds = diffSec % 60;
  const formatted = `${String(hours).padStart(2, "0")}h ${String(minutes).padStart(2, "0")}m ${String(seconds).padStart(2, "0")}s`;
  return { hours, minutes, seconds, formatted };
}

export function normalizePlayerMissions(extraRaw: unknown): PlayerMissionsState {
  const extra: ExtraProfileData = parseExtraData(extraRaw);
  const m = extra.missions;
  return {
    oneTimeClaimed: Array.isArray(m?.oneTimeClaimed)
      ? m.oneTimeClaimed.filter((x): x is string => typeof x === "string")
      : [],
    dailyClaimed:
      m?.dailyClaimed && typeof m.dailyClaimed === "object" && !Array.isArray(m.dailyClaimed)
        ? Object.fromEntries(
            Object.entries(m.dailyClaimed).map(([day, list]) => [
              day,
              Array.isArray(list) ? list.filter((x): x is string => typeof x === "string") : [],
            ]),
          )
        : {},
    dailyCheckinDates: Array.isArray(m?.dailyCheckinDates)
      ? m.dailyCheckinDates.filter((x): x is string => typeof x === "string")
      : [],
    visitedTaf: Boolean(m?.visitedTaf),
    consultedAiDates: Array.isArray(m?.consultedAiDates)
      ? m.consultedAiDates.filter((x): x is string => typeof x === "string")
      : [],
    attendedTrainingDates: Array.isArray(m?.attendedTrainingDates)
      ? m.attendedTrainingDates.filter((x): x is string => typeof x === "string")
      : [],
    configuredSlot: Boolean(m?.configuredSlot),
  };
}

export type MissionEvaluationInput = {
  roblox_id: number | null;
  rank: string;
  division: string | null;
  equipped_frame: string | null;
  equipped_tag: string | null;
  extra_data: unknown;
  /** Quantidade de presenças totais em treinos (fallback caso o usuário já tenha confirmado antes). */
  attendanceToday?: boolean;
  /** Data-chave UTC YYYY-MM-DD */
  todayKey?: string;
};

export type EvaluatedMission = MissionDefinition & {
  current: number;
  target: number;
  completed: boolean;
  claimed: boolean;
  canClaim: boolean;
};

export function evaluateMissions(input: MissionEvaluationInput): EvaluatedMission[] {
  const todayKey = input.todayKey ?? getUtcDateKey();
  const extra = parseExtraData(input.extra_data);
  const missions = normalizePlayerMissions(extra);
  const { maxSlots, slots } = readSlotsFromExtra(
    extra,
    input.rank,
    input.division,
    extra.equipped_banner,
    input.equipped_tag,
  );

  const hasVisualBannerOrFrame = Boolean(extra.equipped_banner || input.equipped_frame);
  const hasNickCustomization = Boolean(extra.nick_palette || extra.equipped_nick_effect);
  const hasSlotConfigured =
    Boolean(missions.configuredSlot) ||
    maxSlots > 1 ||
    slots.length > 1 ||
    slots.some((s) => Boolean(s.title || s.banner || s.tag));

  const checkedInToday = missions.dailyCheckinDates.includes(todayKey);
  const consultedAiToday = missions.consultedAiDates.includes(todayKey);
  const completedTrainingToday =
    Boolean(input.attendanceToday) || missions.attendedTrainingDates.includes(todayKey);

  const coreDailyDoneCount =
    (checkedInToday ? 1 : 0) + (consultedAiToday ? 1 : 0) + (completedTrainingToday ? 1 : 0);
  const eliteStepsDone = coreDailyDoneCount + (hasVisualBannerOrFrame ? 1 : 0);

  const dailyClaimedToday = missions.dailyClaimed[todayKey] ?? [];

  return MISSION_CATALOG.map((def) => {
    let current = 0;
    let target = 1;

    switch (def.id) {
      case "verify_roblox":
        current = input.roblox_id ? 1 : 0;
        break;
      case "equip_banner_or_frame":
        current = hasVisualBannerOrFrame ? 1 : 0;
        break;
      case "customize_nick_color":
        current = hasNickCustomization ? 1 : 0;
        break;
      case "visit_treinos_taf":
        current = missions.visitedTaf ? 1 : 0;
        break;
      case "configure_rank_slot":
        current = hasSlotConfigured ? 1 : 0;
        break;
      case "daily_checkin":
        current = checkedInToday ? 1 : 0;
        break;
      case "daily_consult_ai":
        current = consultedAiToday ? 1 : 0;
        break;
      case "daily_complete_training":
        current = completedTrainingToday ? 1 : 0;
        break;
      case "daily_complete_all":
        target = 3;
        current = coreDailyDoneCount;
        break;
      case "daily_elite_challenge":
        target = 4;
        current = eliteStepsDone;
        break;
    }

    const completed = current >= target;
    const claimed =
      def.category === "now"
        ? missions.oneTimeClaimed.includes(def.id)
        : dailyClaimedToday.includes(def.id);

    return {
      ...def,
      current: Math.min(current, target),
      target,
      completed,
      claimed,
      canClaim: completed && !claimed,
    };
  });
}
