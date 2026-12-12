import { Cpu, Crown, Flame, Shield, Sparkles, Stars, Waves, Zap } from "lucide-react";

import { bannerInfo, SUPREME_CREATOR_BANNER_ID, type BannerMeta } from "@/lib/shop";
import {
  buildStudioVisualVars,
  hasSandevistanLayer,
  hasSwingOscillate,
  resolveStudioColor,
  sanitizeStudioImageUrl,
  sanitizeStudioVideoUrl,
  studioInnerBackground,
  type StudioItem,
} from "@/lib/studio";
import { reportHealError } from "@/lib/self-healing";
import { cn } from "@/lib/utils";
import { BrandMark } from "@/components/brand";
import { StudioIconGlyph, StudioInternalEffectOverlay } from "@/components/studio-glyph";

function BannerEmblem({ emblem }: { emblem: BannerMeta["emblem"] }) {
  if (emblem === "crown") return <Crown className="size-4 text-primary" />;
  if (emblem === "flame") return <Flame className="size-4 text-orange-300" />;
  if (emblem === "zap") return <Zap className="size-4 text-sky-300" />;
  if (emblem === "waves") return <Waves className="size-4 text-cyan-300" />;
  if (emblem === "cpu") return <Cpu className="size-4 text-emerald-300" />;
  if (emblem === "stars") return <Stars className="size-4 text-fuchsia-300" />;
  if (emblem === "sparkles") return <Sparkles className="size-4 text-amber-200" />;
  return <Shield className="size-4 text-emerald-300" />;
}

/**
 * Ilustração estilizada em SVG de um soldado do Roblox com coroa dourada brilhante no centro
 * (exclusiva para o Banner Supremo do Creator).
 */
function CreatorCrownedSoldierSvg({ compact }: { compact: boolean }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute inset-0 z-[2] flex items-center justify-center overflow-hidden",
        compact ? "opacity-90" : "opacity-95",
      )}
    >
      <svg
        viewBox="0 0 120 110"
        className={cn(
          "drop-shadow-[0_0_14px_rgba(250,204,21,0.75)]",
          compact ? "h-14 w-14" : "h-24 w-24 sm:h-28 sm:w-28",
        )}
      >
        <defs>
          <radialGradient id="creatorHalo" cx="50%" cy="46%" r="50%">
            <stop offset="0%" stopColor="#fde047" stopOpacity="0.58" />
            <stop offset="55%" stopColor="#f59e0b" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="crownGold" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#fef08a" />
            <stop offset="50%" stopColor="#facc15" />
            <stop offset="100%" stopColor="#d97706" />
          </linearGradient>
          <linearGradient id="soldierUniform" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#2f3e28" />
            <stop offset="100%" stopColor="#141c11" />
          </linearGradient>
        </defs>

        <circle cx="60" cy="52" r="46" fill="url(#creatorHalo)" />

        <path
          d="M36 28 L41 11 L52 21 L60 7 L68 21 L79 11 L84 28 Z"
          fill="url(#crownGold)"
          stroke="#fef9c3"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <rect
          x="35"
          y="27"
          width="50"
          height="6"
          rx="2"
          fill="url(#crownGold)"
          stroke="#fef08a"
          strokeWidth="1.2"
        />
        <circle cx="60" cy="7" r="2.6" fill="#fef9c3" />
        <circle cx="41" cy="11" r="2" fill="#fef08a" />
        <circle cx="79" cy="11" r="2" fill="#fef08a" />
        <circle cx="60" cy="30" r="1.8" fill="#dc2626" />

        <rect
          x="42"
          y="33"
          width="36"
          height="32"
          rx="7"
          fill="#f3c694"
          stroke="#b45309"
          strokeWidth="1.5"
        />
        <rect
          x="44"
          y="42"
          width="32"
          height="9"
          rx="2.5"
          fill="#0f172a"
          stroke="#facc15"
          strokeWidth="1.2"
        />
        <line
          x1="48"
          y1="45"
          x2="56"
          y2="45"
          stroke="#fef08a"
          strokeWidth="1.3"
          strokeLinecap="round"
        />
        <line
          x1="64"
          y1="45"
          x2="72"
          y2="45"
          stroke="#fef08a"
          strokeWidth="1.3"
          strokeLinecap="round"
        />
        <line
          x1="53"
          y1="57"
          x2="67"
          y2="57"
          stroke="#78350f"
          strokeWidth="2"
          strokeLinecap="round"
        />

        <rect
          x="22"
          y="67"
          width="17"
          height="32"
          rx="4"
          fill="url(#soldierUniform)"
          stroke="#eab308"
          strokeWidth="1.3"
        />
        <rect
          x="81"
          y="67"
          width="17"
          height="32"
          rx="4"
          fill="url(#soldierUniform)"
          stroke="#eab308"
          strokeWidth="1.3"
        />
        <rect
          x="39"
          y="65"
          width="42"
          height="38"
          rx="5"
          fill="url(#soldierUniform)"
          stroke="#facc15"
          strokeWidth="1.6"
        />
        <rect x="24" y="67" width="13" height="4" rx="1.5" fill="#facc15" />
        <rect x="83" y="67" width="13" height="4" rx="1.5" fill="#facc15" />
        <polygon
          points="60,73 66,81 60,91 54,81"
          fill="url(#crownGold)"
          stroke="#fef9c3"
          strokeWidth="1"
        />
      </svg>
    </div>
  );
}

const PARTICLE_SEEDS = [
  { left: "8%", top: "76%", delay: "0s", size: 5 },
  { left: "19%", top: "66%", delay: "0.7s", size: 4 },
  { left: "34%", top: "78%", delay: "1.3s", size: 6 },
  { left: "51%", top: "70%", delay: "0.4s", size: 4 },
  { left: "66%", top: "77%", delay: "1.1s", size: 5 },
  { left: "80%", top: "64%", delay: "1.7s", size: 6 },
  { left: "92%", top: "74%", delay: "0.9s", size: 4 },
] as const;

function particleColor(meta: BannerMeta): string {
  if (meta.studioItem) {
    return resolveStudioColor(meta.studioItem.borderColor, meta.studioItem.borderCustomHex)
      .brightHex;
  }
  if (meta.id === SUPREME_CREATOR_BANNER_ID || meta.limited) return "oklch(0.95 0.14 88)";
  if (meta.emblem === "flame") return "oklch(0.8 0.2 48)";
  if (meta.emblem === "waves" || meta.emblem === "zap") return "oklch(0.85 0.18 198)";
  if (meta.emblem === "stars") return "oklch(0.86 0.17 305)";
  if (meta.emblem === "cpu") return "oklch(0.82 0.2 148)";
  return "oklch(0.9 0.12 85)";
}

/**
 * Banner animado leve por CSS/GPU exibido na pré-visualização da loja, nos slots, no Estúdio e no topo do perfil.
 */
export function ProfileBanner({
  bannerId,
  studioOverride,
  previewLabel,
  slotTitle,
  compact = false,
  lite = false,
  className,
}: {
  bannerId: string | null | undefined;
  studioOverride?: StudioItem | null;
  previewLabel?: string;
  slotTitle?: string | null;
  compact?: boolean;
  lite?: boolean;
  className?: string;
}) {
  function parseVideoEmbedUrl(
    rawUrl: string | null | undefined,
  ): { type: "youtube" | "mp4" | "image"; src: string } | null {
    if (!rawUrl) return null;
    const trimmed = rawUrl.trim();
    if (trimmed.match(/\.(mp4|webm|mov)(\?.*)?$/i)) {
      return { type: "mp4", src: trimmed };
    }
    const ytMatch = trimmed.match(
      /(?:youtube\.com\/(?:shorts\/|embed\/|v\/|.*[?&]v=)|youtu\.be\/)([A-Za-z0-9_-]{11})/i,
    );
    if (ytMatch && ytMatch[1]) {
      const videoId = ytMatch[1];
      return {
        type: "youtube",
        src: `https://www.youtube.com/embed/${videoId}?autoplay=1&mute=1&loop=1&playlist=${videoId}&controls=0&modestbranding=1&playsinline=1&rel=0`,
      };
    }
    return { type: "image", src: trimmed };
  }

  const resolvedMeta: BannerMeta | null = studioOverride
    ? {
        id: studioOverride.id,
        name: studioOverride.name || "Novo Banner",
        subtitle:
          studioOverride.subtitle ||
          `Interior ${resolveStudioColor(studioOverride.innerColor, studioOverride.innerCustomHex).label}`,
        className: "studio-banner-anim",
        tierLabel:
          studioOverride.destination === "limited_shop"
            ? "Limitado · Estúdio"
            : studioOverride.destination === "inventory_creator"
              ? "Exclusivo Creator"
              : "Estúdio",
        emblem: "sparkles",
        creatorOnly: studioOverride.destination === "inventory_creator",
        limited: studioOverride.destination === "limited_shop",
        particles: studioOverride.autoAnimations.includes("floating_particles"),
        studioItem: studioOverride,
      }
    : bannerInfo(bannerId);

  if (!resolvedMeta) return null;
  const meta = resolvedMeta;
  const st = meta.studioItem ?? null;
  const isSupreme = meta.id === SUPREME_CREATOR_BANNER_ID;
  const showParticles = Boolean(
    !lite && (meta.particles || isSupreme || meta.limited || meta.secret || st),
  );
  const safeImageUrl = st ? sanitizeStudioImageUrl(st.imageUrl) : null;
  const safeVideoUrl = st ? sanitizeStudioVideoUrl(st.videoUrl) : null;
  const mediaEmbed = parseVideoEmbedUrl(safeVideoUrl ?? safeImageUrl);
  const hasVisualMedia = Boolean(safeVideoUrl || safeImageUrl);
  const borderColor = st ? resolveStudioColor(st.borderColor, st.borderCustomHex) : null;
  const swingActive = !lite && st ? hasSwingOscillate(st) : false;
  const sandevistanActive = !lite && st ? hasSandevistanLayer(st) : false;
  const studioVars = st ? buildStudioVisualVars(st) : undefined;
  const hasOverlayFx = Boolean(
    !lite &&
    st &&
    ((st.internalEffect && st.internalEffect !== "none") ||
      sandevistanActive ||
      (st.effectConfig?.layeredEffects?.length ?? 0) > 0),
  );

  const bannerNode = (
    <div
      data-sandevistan={sandevistanActive ? "active" : undefined}
      style={
        st
          ? {
              ...studioVars,
              background: studioInnerBackground(st),
              borderColor: borderColor?.hex ?? undefined,
              borderWidth: "2px",
            }
          : undefined
      }
      className={cn(
        "rounded-xl border border-primary/40 shadow-inner",
        lite ? "relative overflow-hidden !animate-none !shadow-none" : "profile-banner-base",
        !lite &&
          st?.effectConfig?.effectDirection === "outward" &&
          "overflow-visible studio-fx-outward",
        !lite ? meta.className : "",
        compact ? "h-20 min-h-20 px-3 py-2" : "h-28 min-h-28 px-4 py-3 sm:h-32 sm:min-h-32",
        className,
      )}
    >
      {safeImageUrl || mediaEmbed ? (
        <span
          data-studio-media-backdrop="full"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[0] size-full overflow-hidden rounded-xl"
        >
          {safeImageUrl && mediaEmbed?.type !== "image" ? (
            <img
              src={safeImageUrl}
              alt=""
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.display = "none";
                reportHealError("Media", `Imagem quebrada no banner: ${safeImageUrl}`, meta.name);
              }}
              className="pointer-events-none absolute inset-0 z-[0] size-full w-full object-cover opacity-95"
            />
          ) : null}

          {mediaEmbed ? (
            <>
              {mediaEmbed.type === "youtube" ? (
                <div className="pointer-events-none absolute inset-0 z-[1] size-full overflow-hidden">
                  <iframe
                    src={mediaEmbed.src}
                    title={`Vídeo do banner ${meta.name}`}
                    className="pointer-events-none absolute -inset-[20%] size-[140%] object-cover"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  />
                </div>
              ) : mediaEmbed.type === "mp4" ? (
                <video
                  src={mediaEmbed.src}
                  autoPlay
                  muted
                  loop
                  playsInline
                  onError={(e) => {
                    (e.currentTarget as HTMLVideoElement).style.display = "none";
                    reportHealError(
                      "Media",
                      `Vídeo quebrado no banner: ${mediaEmbed.src}`,
                      meta.name,
                    );
                  }}
                  className="pointer-events-none absolute inset-0 z-[1] size-full w-full object-cover opacity-95"
                />
              ) : (
                <img
                  src={mediaEmbed.src}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).style.display = "none";
                    reportHealError(
                      "Media",
                      `Imagem quebrada no banner: ${mediaEmbed.src}`,
                      meta.name,
                    );
                  }}
                  className="pointer-events-none absolute inset-0 z-[1] size-full w-full object-cover opacity-95"
                />
              )}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-[2] bg-gradient-to-t from-black/55 via-transparent to-black/15"
              />
            </>
          ) : null}
        </span>
      ) : null}

      {hasOverlayFx && st ? (
        <StudioInternalEffectOverlay
          effect={st.internalEffect}
          effectConfig={st.effectConfig}
          sandevistanActive={sandevistanActive}
          particlesActive={Boolean(
            showParticles &&
            (st.autoAnimations?.includes("floating_particles") ||
              st.effectConfig?.particlesEnabled),
          )}
          className="rounded-xl"
        />
      ) : null}

      {isSupreme ? (
        <>
          <div className="supreme-rays" aria-hidden="true" />
          <CreatorCrownedSoldierSvg compact={compact} />
        </>
      ) : !hasVisualMedia ? (
        st?.internalIcon && st.internalIcon !== "none" ? (
          <StudioIconGlyph
            icon={st.internalIcon}
            color={borderColor?.brightHex}
            className="pointer-events-none absolute -right-2 -bottom-2 z-[2] size-24 opacity-25"
          />
        ) : (
          <BrandMark className="pointer-events-none absolute -right-4 -bottom-5 size-28 opacity-15" />
        )
      ) : null}

      {showParticles ? (
        <div className="banner-particles z-[3]" aria-hidden="true">
          {PARTICLE_SEEDS.map((p, idx) => (
            <span
              key={idx}
              style={{
                left: p.left,
                top: p.top,
                width: `${isSupreme ? p.size + 1 : p.size}px`,
                height: `${isSupreme ? p.size + 1 : p.size}px`,
                animationDelay: p.delay,
                background: particleColor(meta),
                boxShadow:
                  isSupreme || meta.limited || st ? `0 0 10px ${particleColor(meta)}` : undefined,
              }}
              className="banner-particle-dot"
            />
          ))}
        </div>
      ) : null}

      <div className="relative z-10 flex h-full flex-col justify-between">
        <div className="flex items-center justify-between gap-2">
          <span
            style={
              borderColor
                ? { borderColor: borderColor.hex, color: borderColor.brightHex }
                : undefined
            }
            className="badge-shimmer inline-flex items-center gap-1 rounded-md border border-primary/50 bg-background/75 px-2 py-0.5 text-[0.65rem] font-bold uppercase tracking-wider text-primary backdrop-blur-xs"
          >
            {st?.internalIcon && st.internalIcon !== "none" ? (
              <StudioIconGlyph
                icon={st.internalIcon}
                color={borderColor?.brightHex}
                className="size-3.5"
              />
            ) : (
              <BannerEmblem emblem={meta.emblem} />
            )}
            {meta.creatorOnly
              ? "👑 Exclusivo Creator"
              : meta.limited
                ? "🔥 Limitado"
                : meta.secret
                  ? "🔒 Secreto · Zio Company"
                  : meta.tierLabel}
          </span>
          {slotTitle ? (
            <span className="truncate rounded-md border border-primary/40 bg-background/75 px-2 py-0.5 text-[0.65rem] font-bold text-primary">
              {slotTitle}
            </span>
          ) : previewLabel ? (
            <span className="truncate rounded-md bg-background/60 px-2 py-0.5 text-[0.65rem] font-semibold text-foreground/90">
              {previewLabel}
            </span>
          ) : null}
        </div>

        <div className="flex items-baseline justify-between gap-2">
          <p
            className={cn(
              "truncate font-display font-bold uppercase tracking-wider text-foreground drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]",
              compact ? "text-sm" : "text-lg sm:text-xl",
              !lite &&
                (isSupreme || meta.secret || meta.limited || meta.id === "banner_alto_comando")
                ? "rank-shimmer"
                : "",
            )}
          >
            {meta.name}
          </p>
          {!compact ? (
            <span className="hidden truncate rounded bg-background/55 px-1.5 py-0.5 text-[0.68rem] font-medium text-foreground/90 sm:inline">
              {meta.subtitle}
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );

  return swingActive ? (
    <div style={studioVars} data-swing="active" className="studio-swing-shell">
      {bannerNode}
    </div>
  ) : (
    bannerNode
  );
}
