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

import {
  sanitizeStudioImageUrl,
  sanitizeStudioVideoUrl,
  type StudioEffectConfig,
  type StudioInternalEffectId,
  type StudioInternalIconId,
} from "@/lib/studio";
import { StudioEffectsCanvas } from "@/components/studio-effects-canvas";
import { cn } from "@/lib/utils";

export function parseStudioVideoEmbed(
  rawUrl: string | null | undefined,
): { type: "youtube" | "mp4" | "image"; src: string } | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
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

/**
 * Fundo de mídia em tela cheia (imagem, GIF, MP4 ou YouTube Shorts) ocupando 100% da área
 * de qualquer categoria do Estúdio (Banner, Moldura, Nick, Patente, Divisão ou Tag),
 * sem nunca renderizar miniatura/bolinha no canto.
 */
export function StudioMediaBackdrop({
  imageUrl,
  videoUrl,
  title = "Estúdio",
  className,
}: {
  imageUrl?: string | null | undefined;
  videoUrl?: string | null | undefined;
  title?: string | undefined;
  className?: string | undefined;
}) {
  const safeImage = sanitizeStudioImageUrl(imageUrl);
  const safeVideo = sanitizeStudioVideoUrl(videoUrl);
  const mediaEmbed = parseStudioVideoEmbed(safeVideo ?? safeImage);

  if (!safeImage && !mediaEmbed) return null;

  return (
    <span
      data-studio-media-backdrop="full"
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute inset-0 z-[0] size-full overflow-hidden",
        className,
      )}
    >
      {safeImage && mediaEmbed?.type !== "image" ? (
        <img
          src={safeImage}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).style.display = "none";
          }}
          className="pointer-events-none absolute inset-0 size-full w-full object-cover opacity-95"
        />
      ) : null}

      {mediaEmbed ? (
        mediaEmbed.type === "youtube" ? (
          <iframe
            src={mediaEmbed.src}
            title={`Mídia ${title}`}
            className="pointer-events-none absolute -inset-[20%] size-[140%] object-cover"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          />
        ) : mediaEmbed.type === "mp4" ? (
          <video
            src={mediaEmbed.src}
            autoPlay
            muted
            loop
            playsInline
            onError={(e) => {
              (e.currentTarget as HTMLVideoElement).style.display = "none";
            }}
            className="pointer-events-none absolute inset-0 size-full w-full object-cover opacity-95"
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
            }}
            className="pointer-events-none absolute inset-0 size-full w-full object-cover opacity-95"
          />
        )
      ) : null}

      <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-black/20 to-black/20" />
    </span>
  );
}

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
              "pointer-events-none absolute z-[2]",
              effectConfig?.effectDirection === "outward"
                ? "overflow-visible -inset-4 scale-110"
                : "overflow-hidden inset-0",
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
