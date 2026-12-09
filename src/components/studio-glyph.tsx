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

import type { StudioInternalEffectId, StudioInternalIconId } from "@/lib/studio";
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

/** Camada visual animada interna aplicada a banners, molduras, tags, patentes e divisões do Estúdio. */
export function StudioInternalEffectOverlay({
  effect,
  className,
}: {
  effect: StudioInternalEffectId | null | undefined;
  className?: string | undefined;
}) {
  if (!effect || effect === "none") return null;
  const cls = FX_CLASS[effect];
  if (!cls) return null;
  return (
    <span
      aria-hidden="true"
      className={cn("pointer-events-none absolute inset-0 z-[2] overflow-hidden", cls, className)}
    >
      {effect === "sandevistan" ? (
        <>
          <span className="sandevistan-ghost-1" />
          <span className="sandevistan-ghost-2" />
          <span className="sandevistan-ghost-3" />
        </>
      ) : null}
    </span>
  );
}
