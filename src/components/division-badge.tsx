import type { CSSProperties } from "react";

import { divisionInfo } from "@/lib/divisions";
import { cn } from "@/lib/utils";

/** Etiqueta colorida da divisão do militar; sem divisão mostra Infantaria Geral. */
export function DivisionBadge({ code, className }: { code: string | null; className?: string }) {
  const division = divisionInfo(code);
  return (
    <span
      title={division.name}
      style={{ "--badge": `var(${division.colorVar})` } as CSSProperties}
      className={cn(
        "inline-flex shrink-0 items-center rounded-full border border-(color:--badge)/40 bg-(--badge)/15 px-2.5 py-0.5 text-xs font-semibold text-(color:--badge)",
        className,
      )}
    >
      {division.short}
    </span>
  );
}
