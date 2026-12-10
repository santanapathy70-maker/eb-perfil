import type { CSSProperties } from "react";

import { divisionInfo } from "@/lib/divisions";
import { rankInfo } from "@/lib/ranks";
import {
  buildStudioVisualVars,
  hasSandevistanLayer,
  hasSwingOscillate,
  resolveStudioColor,
  studioInnerBackground,
  type StudioItem,
} from "@/lib/studio";
import { cn } from "@/lib/utils";
import {
  StudioIconGlyph,
  StudioInternalEffectOverlay,
  StudioMediaBackdrop,
} from "@/components/studio-glyph";

/** Etiqueta colorida da divisão do militar; suporta divisões normais, especiais da loja, limitadas e do Estúdio. */
export function DivisionBadge({
  code,
  studioOverride,
  showFullName = false,
  className,
}: {
  code: string | null;
  studioOverride?: StudioItem | null | undefined;
  showFullName?: boolean | undefined;
  className?: string | undefined;
}) {
  const division = divisionInfo(code);
  const st = studioOverride ?? ("studioItem" in division ? division.studioItem : undefined) ?? null;

  if (st) {
    const border = resolveStudioColor(st.borderColor, st.borderCustomHex);
    const inner = resolveStudioColor(st.innerColor, st.innerCustomHex);
    const swingActive = hasSwingOscillate(st);
    const sandevistanActive = hasSandevistanLayer(st);
    const badgeNode = (
      <span
        title={st.name}
        data-sandevistan={sandevistanActive ? "active" : undefined}
        style={{
          ...buildStudioVisualVars(st),
          background: studioInnerBackground(st),
          borderColor: border.hex,
          color: inner.id === "branco" ? "#0f172a" : border.brightHex,
        }}
        className={cn(
          "studio-badge-anim badge-shimmer relative inline-flex shrink-0 items-center gap-1.5 rounded-full border-2 px-3 py-1 text-xs font-bold",
          st.effectConfig?.effectDirection === "outward"
            ? "overflow-visible studio-fx-outward"
            : "overflow-hidden",
          className,
        )}
      >
        <StudioMediaBackdrop
          imageUrl={st.imageUrl}
          videoUrl={st.videoUrl}
          title={st.name}
          className="rounded-full"
        />
        <StudioInternalEffectOverlay
          effect={st.internalEffect}
          effectConfig={st.effectConfig}
          sandevistanActive={sandevistanActive}
          particlesActive={st.autoAnimations?.includes("floating_particles")}
          className="rounded-full"
        />
        <StudioIconGlyph
          icon={st.internalIcon}
          color={border.brightHex}
          className="relative z-10 size-3.5"
        />
        <span className="relative z-10 drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]">
          {showFullName ? st.name : st.shortText || st.name}
        </span>
      </span>
    );
    return swingActive ? (
      <span
        style={buildStudioVisualVars(st)}
        className="studio-swing-shell inline-flex shrink-0"
        data-swing="active"
      >
        {badgeNode}
      </span>
    ) : (
      badgeNode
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

/** Selo visual para patentes personalizadas criadas no Estúdio (com cores, bordas e mídia em tela cheia). */
export function StudioRankChip({
  rank,
  studioOverride,
  className,
}: {
  rank: string;
  studioOverride?: StudioItem | null | undefined;
  className?: string | undefined;
}) {
  const info = rankInfo(rank);
  const st = studioOverride ?? info.studioItem ?? null;
  if (!st) return null;
  const border = resolveStudioColor(st.borderColor, st.borderCustomHex);
  const inner = resolveStudioColor(st.innerColor, st.innerCustomHex);
  const swingActive = hasSwingOscillate(st);
  const sandevistanActive = hasSandevistanLayer(st);
  const chipNode = (
    <span
      data-sandevistan={sandevistanActive ? "active" : undefined}
      style={{
        ...buildStudioVisualVars(st),
        background: studioInnerBackground(st),
        borderColor: border.hex,
        color: inner.id === "branco" ? "#0f172a" : border.brightHex,
      }}
      className={cn(
        "studio-badge-anim badge-shimmer relative inline-flex shrink-0 items-center gap-1.5 rounded-md border-2 px-3 py-1 text-xs font-bold uppercase tracking-wider",
        st.effectConfig?.effectDirection === "outward"
          ? "overflow-visible studio-fx-outward"
          : "overflow-hidden",
        className,
      )}
    >
      <StudioMediaBackdrop
        imageUrl={st.imageUrl}
        videoUrl={st.videoUrl}
        title={st.name}
        className="rounded-md"
      />
      <StudioInternalEffectOverlay
        effect={st.internalEffect}
        effectConfig={st.effectConfig}
        sandevistanActive={sandevistanActive}
        particlesActive={st.autoAnimations?.includes("floating_particles")}
        className="rounded-md"
      />
      <StudioIconGlyph
        icon={st.internalIcon}
        color={border.brightHex}
        className="relative z-10 size-3.5"
      />
      <span className="relative z-10 drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]">{st.name}</span>
    </span>
  );
  return swingActive ? (
    <span
      style={buildStudioVisualVars(st)}
      className="studio-swing-shell inline-flex shrink-0"
      data-swing="active"
    >
      {chipNode}
    </span>
  ) : (
    chipNode
  );
}
