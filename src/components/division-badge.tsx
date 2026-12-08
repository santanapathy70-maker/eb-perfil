import type { CSSProperties } from "react";

import { divisionInfo } from "@/lib/divisions";
import { rankInfo } from "@/lib/ranks";
import {
  buildStudioVisualVars,
  resolveStudioColor,
  sanitizeStudioImageUrl,
  studioInnerBackground,
  type StudioItem,
} from "@/lib/studio";
import { cn } from "@/lib/utils";

/** Etiqueta colorida da divisão do militar; suporta divisões normais, especiais da loja, limitadas e do Estúdio. */
export function DivisionBadge({
  code,
  studioOverride,
  showFullName = false,
  className,
}: {
  code: string | null;
  studioOverride?: StudioItem | null;
  showFullName?: boolean;
  className?: string;
}) {
  const division = divisionInfo(code);
  const st = studioOverride ?? ("studioItem" in division ? division.studioItem : undefined) ?? null;

  if (st) {
    const border = resolveStudioColor(st.borderColor, st.borderCustomHex);
    const inner = resolveStudioColor(st.innerColor, st.innerCustomHex);
    const safeImg = sanitizeStudioImageUrl(st.imageUrl);
    return (
      <span
        title={st.name}
        style={{
          ...buildStudioVisualVars(st),
          background: studioInnerBackground(st),
          borderColor: border.hex,
          color: inner.id === "branco" ? "#0f172a" : border.brightHex,
        }}
        className={cn(
          "studio-badge-anim badge-shimmer inline-flex shrink-0 items-center gap-1.5 rounded-full border-2 px-2.5 py-0.5 text-xs font-bold",
          className,
        )}
      >
        {safeImg ? (
          <img
            src={safeImg}
            alt=""
            referrerPolicy="no-referrer"
            className="size-4 shrink-0 rounded-full object-cover"
          />
        ) : null}
        <span>{showFullName ? st.name : st.shortText || st.name}</span>
      </span>
    );
  }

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

/** Selo visual para patentes personalizadas criadas no Estúdio (com cores, bordas e insígnia). */
export function StudioRankChip({
  rank,
  studioOverride,
  className,
}: {
  rank: string;
  studioOverride?: StudioItem | null;
  className?: string;
}) {
  const info = rankInfo(rank);
  const st = studioOverride ?? info.studioItem ?? null;
  if (!st) return null;
  const border = resolveStudioColor(st.borderColor, st.borderCustomHex);
  const inner = resolveStudioColor(st.innerColor, st.innerCustomHex);
  const safeImg = sanitizeStudioImageUrl(st.imageUrl);
  return (
    <span
      style={{
        ...buildStudioVisualVars(st),
        background: studioInnerBackground(st),
        borderColor: border.hex,
        color: inner.id === "branco" ? "#0f172a" : border.brightHex,
      }}
      className={cn(
        "studio-badge-anim badge-shimmer inline-flex shrink-0 items-center gap-1.5 rounded-md border-2 px-2 py-0.5 text-xs font-bold uppercase tracking-wider",
        className,
      )}
    >
      {safeImg ? (
        <img
          src={safeImg}
          alt=""
          referrerPolicy="no-referrer"
          className="size-4 shrink-0 rounded-sm object-cover"
        />
      ) : null}
      <span>{st.name}</span>
    </span>
  );
}
