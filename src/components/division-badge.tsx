import type { CSSProperties } from "react";

import { divisionInfo } from "@/lib/divisions";
import { cn } from "@/lib/utils";

/** Etiqueta colorida da divisão do militar; suporta divisões normais, especiais da loja e limitadas. */
export function DivisionBadge({
  code,
  showFullName = false,
  className,
}: {
  code: string | null;
  showFullName?: boolean;
  className?: string;
}) {
  const division = divisionInfo(code);
  const glowClass = "glowClass" in division ? division.glowClass : undefined;
  const isLimited = "limited" in division ? Boolean(division.limited) : false;
  const isRare = "rare" in division ? Boolean(division.rare) : false;
  const icon = "icon" in division ? division.icon : undefined;
  const hasGlow = Boolean(glowClass || isLimited || isRare);
  return (
    <span
      title={division.name}
      style={{ "--badge": `var(${division.colorVar})` } as CSSProperties}
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full border border-(color:--badge)/50 bg-(--badge)/18 px-2.5 py-0.5 text-xs font-semibold text-(color:--badge)",
        hasGlow ? "badge-shimmer tag-glow" : "",
        glowClass,
        className,
      )}
    >
      {icon ? <span aria-hidden="true">{icon}</span> : null}
      <span>{showFullName ? division.name : division.short}</span>
    </span>
  );
}
