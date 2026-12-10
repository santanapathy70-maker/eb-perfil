import {
  Cpu,
  Crown,
  Flame,
  Moon,
  Shield,
  Snowflake,
  Sparkles,
  Star,
  Sword,
  Target,
  Trophy,
  Zap,
} from "lucide-react";

import type {
  StudioEffectConfig,
  StudioInternalEffectId,
  StudioInternalIconId,
} from "@/lib/studio";
import { StudioEffectsCanvas } from "@/components/studio-effects-canvas";
import { cn } from "@/lib/utils";

/** Ícone SVG interno seguro renderizado dentro de criações do Estúdio (sem HTML injetado). */
export function StudioIconGlyph({
  icon,
  color,
  className,
}: {
  icon: StudioInternalIconId | null | undefined;
  color?: string | undefined;
  className?: string | undefined;
}) {
  if (!icon || icon === "none") return null;
  const props = {
    className: cn("size-4 shrink-0", className),
    style: color ? { color, filter: `drop-shadow(0 0 6px ${color})` } : undefined,
    "aria-hidden": true as const,
  };
  switch (icon) {
    case "crown":
      return <Crown {...props} />;
    case "flame":
      return <Flame {...props} />;
    case "snowflake":
      return <Snowflake {...props} />;
    case "sparkles":
      return <Sparkles {...props} />;
    case "zap":
      return <Zap {...props} />;
    case "shield":
      return <Shield {...props} />;
    case "sword":
      return <Sword {...props} />;
    case "trophy":
      return <Trophy {...props} />;
    case "cpu":
      return <Cpu {...props} />;
    case "moon":
      return <Moon {...props} />;
    case "star":
      return <Star {...props} />;
    case "target":
      return <Target {...props} />;
    default:
      return null;
  }
}

const FX_CLASS: Record<Exclude<StudioInternalEffectId, "none">, string> = {
  embers: "studio-fx-embers",
  frost: "studio-fx-frost",
  matrix: "studio-fx-matrix",
  nebula: "studio-fx-nebula",
  lightning: "studio-fx-lightning",
  rays: "studio-fx-rays",
  waves: "studio-fx-waves",
  sandevistan: "studio-fx-sandevistan",
};

/**
 * Camada visual animada interna com suporte a múltiplas camadas combinadas simultaneamente
 * (ex: Sandevistan + Brasas / Nebulosa / Partículas em Canvas) para banners, molduras, tags, patentes e divisões.
 */
export function StudioInternalEffectOverlay({
  effect,
  extraEffects,
  effectConfig,
  sandevistanActive,
  particlesActive,
  className,
}: {
  effect?: StudioInternalEffectId | null | undefined;
  extraEffects?: readonly StudioInternalEffectId[] | undefined;
  effectConfig?: StudioEffectConfig | null | undefined;
  sandevistanActive?: boolean | undefined;
  particlesActive?: boolean | undefined;
  className?: string | undefined;
}) {
  const layerSet = new Set<Exclude<StudioInternalEffectId, "none">>();
  if (effect && effect !== "none" && FX_CLASS[effect]) {
    layerSet.add(effect);
  }
  for (const fx of extraEffects ?? []) {
    if (fx && fx !== "none" && FX_CLASS[fx]) {
      layerSet.add(fx);
    }
  }
  for (const fx of effectConfig?.layeredEffects ?? []) {
    if (fx && fx !== "none" && FX_CLASS[fx]) {
      layerSet.add(fx);
    }
  }
  if (sandevistanActive || effectConfig?.sandevistanEnabled) {
    layerSet.add("sandevistan");
  }

  const layers = Array.from(layerSet);
  const hasSandevistan = layerSet.has("sandevistan");
  const hasCanvasParticles = Boolean(particlesActive || effectConfig?.particlesEnabled);

  if (layers.length === 0 && !hasCanvasParticles) return null;

  return (
    <>
      {layers.map((layer) => {
        const cls = FX_CLASS[layer];
        return (
          <span
            key={layer}
            data-fx-layer={layer}
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute inset-0 z-[2] overflow-hidden",
              cls,
              className,
            )}
          >
            {layer === "sandevistan" ? (
              <>
                <span className="sandevistan-ghost-1" />
                <span className="sandevistan-ghost-2" />
                <span className="sandevistan-ghost-3" />
                <span className="sandevistan-ghost-4" />
              </>
            ) : null}
          </span>
        );
      })}
      {hasSandevistan || hasCanvasParticles ? (
        <StudioEffectsCanvas
          sandevistan={hasSandevistan}
          particles={hasCanvasParticles}
          effectConfig={effectConfig}
          className={className}
        />
      ) : null}
    </>
  );
}
