import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { memo, useCallback, useState } from "react";
import {
  ArrowRight,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  Coins,
  Flame,
  Lock,
  Sparkles,
  Target,
} from "lucide-react";

import { formatCompactCoins } from "@/lib/format";
import {
  evaluateMissions,
  getNextDailyResetInfo,
  getUtcDateKey,
  type EvaluatedMission,
} from "@/lib/missions";
import { meQuery, rpcCall } from "@/lib/queries";
import { pushLiveNotification } from "@/lib/notifications";
import { useAction } from "@/hooks/use-action";
import { PageHeader } from "@/components/brand";
import { LiveCountdownText } from "@/components/countdown-clock";
import { RouteError, RouteNotFound } from "@/components/states";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/missoes")({
  head: () => ({
    meta: [
      { title: "Missões — EB Perfil" },
      {
        name: "description",
        content:
          "Missões imediatas e missões diárias renovadas a cada 24 horas para ganhar Emperor Coins.",
      },
      { property: "og:title", content: "Missões — EB Perfil" },
      { property: "og:type", content: "website" },
    ],
  }),
  loader: ({ context }) => {
    void context.queryClient.prefetchQuery(meQuery);
  },
  component: MissoesPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function DifficultyTag({ difficulty }: { difficulty: EvaluatedMission["difficulty"] }) {
  const tone =
    difficulty === "Difícil"
      ? "text-amber-300"
      : difficulty === "Média"
        ? "text-sky-300"
        : "text-emerald-300";
  return <span className={cn("font-semibold", tone)}>{difficulty}</span>;
}

const MissionCard = memo(function MissionCard({
  mission,
  claimingId,
  checkinBusy,
  onClaim,
  onDailyCheckin,
}: {
  mission: EvaluatedMission;
  claimingId: string | null;
  checkinBusy: boolean;
  onClaim: (id: string) => void;
  onDailyCheckin: () => void;
}) {
  const pct = Math.min(100, Math.round((mission.current / Math.max(1, mission.target)) * 100));
  const isClaiming = claimingId === mission.id;

  return (
    <li
      className={cn(
        "flex flex-col justify-between gap-3 rounded-xl border bg-card p-4 transition-colors",
        mission.claimed
          ? "border-border/60 opacity-85"
          : mission.canClaim
            ? "border-primary/65 bg-primary/5"
            : "border-border",
      )}
    >
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="font-display text-lg font-bold uppercase tracking-wide text-foreground">
              {mission.title}
            </h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              <DifficultyTag difficulty={mission.difficulty} />
              {" · "}
              <span className="font-bold tabular-nums text-primary">
                +{mission.rewardCoins} coins
              </span>
              {mission.category === "daily" ? " · Renova em 24h" : " · Única"}
            </p>
          </div>
          <span
            className={cn(
              "inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 text-[0.68rem] font-bold uppercase tabular-nums",
              mission.claimed
                ? "border-border bg-background/60 text-muted-foreground"
                : mission.completed
                  ? "border-primary/50 bg-primary/15 text-primary"
                  : "border-border bg-background/60 text-muted-foreground",
            )}
          >
            {mission.claimed ? (
              <>
                <Lock className="size-3" /> Resgatada
              </>
            ) : mission.completed ? (
              <>
                <CheckCircle2 className="size-3" /> Concluída
              </>
            ) : (
              `${mission.current}/${mission.target}`
            )}
          </span>
        </div>

        <p className="text-xs leading-relaxed text-muted-foreground">{mission.description}</p>

        {/* Barra de Progresso */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[0.7rem] text-muted-foreground">
            <span>Progresso</span>
            <span className="font-semibold tabular-nums text-foreground">
              {mission.current}/{mission.target} ({pct}%)
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
            <div
              className={cn(
                "h-full rounded-full transition-all duration-300",
                mission.claimed ? "bg-muted-foreground/50" : "bg-primary",
              )}
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Ações / Resgate com Trava Anti-Trapaça */}
      <div className="flex flex-wrap items-center gap-2 border-t border-border/70 pt-3">
        {mission.claimed ? (
          <Button type="button" size="sm" variant="outline" disabled className="min-h-11 w-full">
            <CheckCircle2 className="size-4 text-primary" /> Recompensa Já Resgatada
          </Button>
        ) : mission.canClaim ? (
          <Button
            type="button"
            size="sm"
            disabled={isClaiming}
            onClick={() => onClaim(mission.id)}
            className="btn-glow min-h-11 w-full font-bold"
          >
            <Coins className="size-4" />
            {isClaiming ? "Validando e Resgatando..." : `Resgatar +${mission.rewardCoins} Coins`}
          </Button>
        ) : mission.actionTo === "checkin" ? (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={checkinBusy}
            onClick={onDailyCheckin}
            className="min-h-11 w-full font-semibold"
          >
            <CalendarCheck2 className="size-4 text-primary" />
            {checkinBusy ? "Registrando Check-in..." : mission.actionLabel}
          </Button>
        ) : mission.actionTo ? (
          <Button asChild size="sm" variant="outline" className="min-h-11 w-full font-semibold">
            <Link to={mission.actionTo}>
              {mission.actionLabel} <ArrowRight className="size-3.5" />
            </Link>
          </Button>
        ) : (
          <Button type="button" size="sm" variant="outline" disabled className="min-h-11 w-full">
            Complete os objetivos acima para liberar
          </Button>
        )}
      </div>
    </li>
  );
});

function MissoesPage() {
  const { data: me } = useSuspenseQuery(meQuery);
  const [todayKey] = useState(() => getUtcDateKey());
  const [claimingId, setClaimingId] = useState<string | null>(null);

  const missions = evaluateMissions({
    roblox_id: me.profile.roblox_id,
    rank: me.profile.rank,
    division: me.profile.division,
    equipped_frame: me.profile.equipped_frame,
    equipped_tag: me.profile.equipped_tag,
    extra_data: me.profile.extra_data,
    attendanceToday: me.attendanceToday,
    todayKey,
  });

  const nowMissions = missions.filter((m) => m.category === "now");
  const dailyMissions = missions.filter((m) => m.category === "daily");

  const claimReward = useAction(
    async (missionId: string) => {
      setClaimingId(missionId);
      try {
        return await rpcCall<{ missionId: string; rewardCoins: number; totalCoins: number }>(
          "claim_mission_reward",
          { _mission_id: missionId },
          "Não foi possível resgatar esta missão.",
        );
      } finally {
        setClaimingId(null);
      }
    },
    {
      refresh: ["me", "admin"],
      success: (res) => {
        pushLiveNotification({
          kind: "event",
          title: "🎯 Missão Concluída!",
          message: `Você recebeu +${res.rewardCoins} Emperor Coins pela missão ${res.missionId}.`,
        });
        return `🎯 +${res.rewardCoins} Emperor Coins creditadas! Saldo: ${formatCompactCoins(res.totalCoins)}.`;
      },
    },
  );

  const dailyCheckin = useAction(
    () =>
      rpcCall(
        "track_mission_event",
        { _event: "daily_checkin" },
        "Não foi possível registrar o check-in.",
      ),
    {
      refresh: ["me"],
      success: () => "✅ Check-in diário registrado! Agora resgate sua recompensa.",
    },
  );

  const handleClaim = useCallback(
    (id: string) => {
      claimReward.mutate(id);
    },
    [claimReward],
  );
  const handleDailyCheckin = useCallback(() => {
    dailyCheckin.mutate(undefined);
  }, [dailyCheckin]);

  const nowDoneCount = nowMissions.filter((m) => m.claimed).length;
  const dailyDoneCount = dailyMissions.filter((m) => m.claimed).length;
  const readyToClaimCount = missions.filter((m) => m.canClaim).length;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <PageHeader
          title="Missões"
          subtitle="Conclua objetivos imediatos e desafios diários para ganhar Emperor Coins."
        />
        <div
          aria-label={`${me.profile.coins.toLocaleString("pt-BR")} Emperor Coins`}
          className="inline-flex items-center gap-1.5 rounded-lg border border-primary/40 bg-primary/10 px-3 py-1.5 text-sm font-bold tabular-nums text-primary"
        >
          <Coins className="size-4" /> {formatCompactCoins(me.profile.coins)}
        </div>
      </div>

      {/* Painel Resumo + Timer de Renovação 24h */}
      <section className="grid gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-3">
        <div>
          <p className="text-[0.68rem] font-semibold uppercase tracking-wider text-muted-foreground">
            Missões de Agora
          </p>
          <p className="mt-0.5 font-display text-xl font-bold tabular-nums text-foreground">
            {nowDoneCount}/{nowMissions.length}{" "}
            <span className="text-xs font-normal text-muted-foreground">resgatadas</span>
          </p>
        </div>
        <div>
          <p className="text-[0.68rem] font-semibold uppercase tracking-wider text-muted-foreground">
            Diárias de Hoje
          </p>
          <p className="mt-0.5 font-display text-xl font-bold tabular-nums text-foreground">
            {dailyDoneCount}/{dailyMissions.length}{" "}
            <span className="text-xs font-normal text-muted-foreground">concluídas</span>
          </p>
        </div>
        <div>
          <p className="flex items-center gap-1 text-[0.68rem] font-semibold uppercase tracking-wider text-muted-foreground">
            <Clock className="size-3.5 text-primary" /> Renovação Diária (24h)
          </p>
          <p className="mt-0.5 font-display text-xl font-bold tabular-nums text-primary">
            <LiveCountdownText render={(now) => getNextDailyResetInfo(now).formatted} />
          </p>
        </div>
      </section>

      {readyToClaimCount > 0 ? (
        <div className="flex items-center gap-2 rounded-xl border border-primary/50 bg-primary/12 px-4 py-2.5 text-xs font-semibold text-primary">
          <Sparkles className="size-4 shrink-0" />
          <span>
            Você tem {readyToClaimCount}{" "}
            {readyToClaimCount === 1 ? "recompensa pronta" : "recompensas prontas"} para resgatar
            abaixo.
          </span>
        </div>
      ) : null}

      {/* Seção 1: Missões de Agora (Imediatas) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="flex items-center gap-2 font-display text-lg font-bold uppercase tracking-wide text-foreground">
            <Target className="size-5 text-primary" /> Missões de Agora (Imediatas)
          </h2>
          <span className="text-xs text-muted-foreground">
            Recompensas únicas · Verificação automática
          </span>
        </div>
        <ul className="grid gap-3 md:grid-cols-2">
          {nowMissions.map((m) => (
            <MissionCard
              key={m.id}
              mission={m}
              claimingId={claimingId}
              checkinBusy={dailyCheckin.isPending}
              onClaim={handleClaim}
              onDailyCheckin={handleDailyCheckin}
            />
          ))}
        </ul>
      </section>

      {/* Seção 2: Missões Diárias (Renovam a cada 24h) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="flex items-center gap-2 font-display text-lg font-bold uppercase tracking-wide text-foreground">
            <Flame className="size-5 text-primary" /> Missões Diárias (24h)
          </h2>
          <span className="text-xs tabular-nums text-muted-foreground">
            Ciclo {todayKey} · Renova em{" "}
            <LiveCountdownText render={(now) => getNextDailyResetInfo(now).formatted} />
          </span>
        </div>
        <ul className="grid gap-3 md:grid-cols-2">
          {dailyMissions.map((m) => (
            <MissionCard
              key={m.id}
              mission={m}
              claimingId={claimingId}
              checkinBusy={dailyCheckin.isPending}
              onClaim={handleClaim}
              onDailyCheckin={handleDailyCheckin}
            />
          ))}
        </ul>
      </section>
    </div>
  );
}
