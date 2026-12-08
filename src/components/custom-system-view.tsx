import {
  Anchor,
  Award,
  BookOpen,
  CheckCircle2,
  Compass,
  Crosshair,
  Flag,
  Flame,
  Medal,
  Plane,
  Radar,
  Shield,
  Sparkles,
  Swords,
  Target,
  Trophy,
  Truck,
  Wind,
  Zap,
  type LucideIcon,
} from "lucide-react";
import type {
  CustomSystemDefinition,
  CustomSystemIconName,
  PlayerSystemProgress,
} from "@/lib/app-types";
import { resolveSystemLevel, type CustomSystemBlueprint } from "@/lib/custom-systems";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const CUSTOM_SYSTEM_ICONS: Record<CustomSystemIconName, LucideIcon> = {
  wind: Wind,
  compass: Compass,
  crosshair: Crosshair,
  shield: Shield,
  plane: Plane,
  truck: Truck,
  radar: Radar,
  swords: Swords,
  book_open: BookOpen,
  trophy: Trophy,
  flag: Flag,
  anchor: Anchor,
  flame: Flame,
  target: Target,
  award: Award,
  zap: Zap,
};

export function CustomSystemIcon({
  name,
  className,
}: {
  name: CustomSystemIconName;
  className?: string;
}) {
  const Icon = CUSTOM_SYSTEM_ICONS[name] ?? Flag;
  return <Icon className={className} />;
}

export function CustomSystemInteractiveView({
  system,
  progress,
  busy = false,
  isPreview = false,
  onPrimaryAction,
  onSecondaryAction,
}: {
  system: CustomSystemBlueprint | CustomSystemDefinition;
  progress: PlayerSystemProgress;
  busy?: boolean;
  isPreview?: boolean;
  onPrimaryAction: () => void;
  onSecondaryAction: () => void;
}) {
  const { current: currentLevel, next: nextLevel } = resolveSystemLevel(system, progress.count);
  const badgeUnlocked = progress.unlockedBadge || progress.count >= system.badgeAwardAtCount;
  const levelDenominator = nextLevel ? Math.max(1, nextLevel.minCount - currentLevel.minCount) : 1;
  const levelNumerator = nextLevel ? Math.max(0, progress.count - currentLevel.minCount) : 1;
  const levelPct = nextLevel
    ? Math.min(100, Math.round((levelNumerator / levelDenominator) * 100))
    : 100;

  return (
    <div className="space-y-4">
      {/* Cabeçalho Principal do Sistema */}
      <section
        className="rounded-xl border border-border bg-card p-4 sm:p-5"
        style={{
          boxShadow: `inset 0 1px 0 ${system.accentHex}33`,
        }}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className="grid size-12 shrink-0 place-items-center rounded-xl border bg-background/80"
              style={{
                borderColor: `${system.accentHex}75`,
                color: system.accentHex,
              }}
            >
              <CustomSystemIcon name={system.iconName} className="size-6" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-xl font-bold uppercase tracking-wide text-foreground">
                  {system.title}
                </h2>
                {isPreview ? (
                  <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[0.68rem] font-bold uppercase tracking-wider text-amber-300">
                    Simulação Ao Vivo
                  </span>
                ) : null}
              </div>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                {system.description}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-background/70 px-3.5 py-2 text-right">
            <p className="text-[0.68rem] font-semibold uppercase tracking-wider text-muted-foreground">
              {system.counterLabel}
            </p>
            <p
              className="font-display text-2xl font-bold tabular-nums"
              style={{ color: system.accentHex }}
            >
              {progress.count}{" "}
              <span className="text-xs font-medium text-muted-foreground">
                {system.counterUnit}
              </span>
            </p>
          </div>
        </div>

        {/* Barra de Nível Atual e Progresso */}
        <div className="mt-4 rounded-xl border border-border/80 bg-background/60 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <p className="font-semibold text-foreground">
              Nível {currentLevel.level} ·{" "}
              <span style={{ color: system.accentHex }}>{currentLevel.title}</span>
            </p>
            <p className="tabular-nums text-muted-foreground">
              {nextLevel
                ? `Próximo: ${nextLevel.title} (${progress.count}/${nextLevel.minCount})`
                : "Nível Máximo Alcançado"}
            </p>
          </div>
          <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-secondary">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${levelPct}%`,
                backgroundColor: system.accentHex,
              }}
            />
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Benefício atual: <strong className="text-foreground">{currentLevel.perk}</strong>
          </p>
        </div>

        {/* Botões Reais de Ação */}
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <Button
            type="button"
            disabled={busy}
            onClick={onPrimaryAction}
            className="btn-glow min-h-11 font-bold"
            style={{
              backgroundColor: system.accentHex,
              color: "#09090b",
            }}
          >
            <Zap className="size-4" />
            {busy ? "Registrando..." : system.actionLabel}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={onSecondaryAction}
            className="min-h-11 font-semibold"
          >
            <Sparkles className="size-4" />
            {system.secondaryActionLabel} ({progress.secondaryCount})
          </Button>
        </div>
      </section>

      {/* Brevê / Condecoração Desbloqueável */}
      <section className="rounded-xl border border-border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Medal
              className={cn(
                "size-7 shrink-0",
                badgeUnlocked ? "text-primary" : "text-muted-foreground",
              )}
            />
            <div>
              <p className="font-display text-base font-bold uppercase tracking-wide text-foreground">
                Condecoração: {system.badgeName}
              </p>
              <p className="text-xs text-muted-foreground">
                {badgeUnlocked
                  ? "Desbloqueado e exibido automaticamente nas suas Medalhas do Perfil."
                  : `Alcance ${system.badgeAwardAtCount} ${system.counterUnit} para conquistar esta insígnia (${Math.min(progress.count, system.badgeAwardAtCount)}/${system.badgeAwardAtCount}).`}
              </p>
            </div>
          </div>
          <span
            className={cn(
              "inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-bold uppercase",
              badgeUnlocked
                ? "border-primary/50 bg-primary/15 text-primary"
                : "border-border bg-background/60 text-muted-foreground",
            )}
          >
            {badgeUnlocked ? (
              <>
                <CheckCircle2 className="size-3.5" /> Conquistado
              </>
            ) : (
              `${Math.min(progress.count, system.badgeAwardAtCount)}/${system.badgeAwardAtCount}`
            )}
          </span>
        </div>
      </section>

      {/* Metas do Sistema + Níveis + Regras */}
      <div className="grid gap-4 md:grid-cols-2">
        <section className="rounded-xl border border-border bg-card p-4">
          <h3 className="font-display text-sm font-bold uppercase tracking-wider text-primary">
            Metas Internas ({system.missions.length})
          </h3>
          <ul className="mt-3 space-y-2.5">
            {system.missions.map((m) => {
              const done = progress.count >= m.targetCount;
              const pct = Math.min(
                100,
                Math.round((progress.count / Math.max(1, m.targetCount)) * 100),
              );
              return (
                <li
                  key={m.id}
                  className={cn(
                    "rounded-lg border p-3 text-xs",
                    done ? "border-primary/50 bg-primary/10" : "border-border/80 bg-background/60",
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-foreground">{m.title}</span>
                    <span className="tabular-nums font-bold text-primary">
                      {Math.min(progress.count, m.targetCount)}/{m.targetCount}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                    <div
                      className="h-full rounded-full bg-primary transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <p className="mt-1 text-[0.7rem] text-muted-foreground">{m.rewardLabel}</p>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="rounded-xl border border-border bg-card p-4">
          <h3 className="font-display text-sm font-bold uppercase tracking-wider text-primary">
            Hierarquia &amp; Diretrizes
          </h3>
          <ul className="mt-3 space-y-1.5">
            {system.levels.map((lvl) => {
              const reached = progress.count >= lvl.minCount;
              return (
                <li
                  key={lvl.level}
                  className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-background/50 px-3 py-2 text-xs"
                >
                  <span
                    className={reached ? "font-semibold text-foreground" : "text-muted-foreground"}
                  >
                    Nv. {lvl.level} · {lvl.title}
                  </span>
                  <span className="tabular-nums text-[0.7rem] font-semibold text-primary">
                    {lvl.minCount}+ {system.counterUnit}
                  </span>
                </li>
              );
            })}
          </ul>
          <ul className="mt-3 space-y-1.5 border-t border-border/70 pt-3 text-xs text-muted-foreground">
            {system.rules.map((rule, idx) => (
              <li key={idx}>• {rule}</li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
