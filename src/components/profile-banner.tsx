import { Cpu, Crown, Flame, Shield, Sparkles, Stars, Waves, Zap } from "lucide-react";

import { bannerInfo, SECRET_BANNER_ID, SUPREME_CREATOR_BANNER_ID } from "@/lib/shop";
import { cn } from "@/lib/utils";
import { BrandMark } from "@/components/brand";

function BannerEmblem({ id }: { id: string }) {
  if (id === SUPREME_CREATOR_BANNER_ID) return <Crown className="size-4 text-primary" />;
  if (id === SECRET_BANNER_ID) return <Crown className="size-4 text-primary" />;
  if (id === "banner_fogo_combate") return <Flame className="size-4 text-orange-300" />;
  if (id === "banner_relampago_elite") return <Zap className="size-4 text-sky-300" />;
  if (id === "banner_ondas_neon") return <Waves className="size-4 text-cyan-300" />;
  if (id === "banner_matrix_digital") return <Cpu className="size-4 text-emerald-300" />;
  if (id === "banner_galaxia_cosmica") return <Stars className="size-4 text-fuchsia-300" />;
  if (id === "banner_alto_comando") return <Crown className="size-4 text-primary" />;
  if (id === "banner_ouro_imperial") return <Sparkles className="size-4 text-primary" />;
  return <Shield className="size-4 text-emerald-300" />;
}

const PARTICLE_SEEDS = [
  { left: "10%", top: "74%", delay: "0s", size: 5 },
  { left: "24%", top: "64%", delay: "0.7s", size: 4 },
  { left: "40%", top: "78%", delay: "1.3s", size: 6 },
  { left: "58%", top: "68%", delay: "0.4s", size: 4 },
  { left: "73%", top: "76%", delay: "1.1s", size: 5 },
  { left: "88%", top: "62%", delay: "1.7s", size: 6 },
] as const;

const PARTICLE_BANNERS = new Set([
  SUPREME_CREATOR_BANNER_ID,
  SECRET_BANNER_ID,
  "banner_fogo_combate",
  "banner_galaxia_cosmica",
  "banner_ondas_neon",
  "banner_alto_comando",
]);

/**
 * Banner animado leve por CSS/GPU exibido na pré-visualização da loja, nos slots e no topo do perfil.
 */
export function ProfileBanner({
  bannerId,
  previewLabel,
  slotTitle,
  compact = false,
  className,
}: {
  bannerId: string | null | undefined;
  previewLabel?: string;
  slotTitle?: string | null;
  compact?: boolean;
  className?: string;
}) {
  const meta = bannerInfo(bannerId);
  if (!meta) return null;
  const showParticles = PARTICLE_BANNERS.has(meta.id);
  const isSupreme = meta.id === SUPREME_CREATOR_BANNER_ID;

  return (
    <div
      className={cn(
        "profile-banner-base rounded-xl border border-primary/40 shadow-inner",
        meta.className,
        compact ? "h-16 px-3 py-2" : "h-24 px-4 py-3 sm:h-28",
        className,
      )}
    >
      <BrandMark className="pointer-events-none absolute -right-4 -bottom-5 size-28 opacity-15" />

      {showParticles ? (
        <div className="banner-particles" aria-hidden="true">
          {PARTICLE_SEEDS.map((p, idx) => (
            <span
              key={idx}
              style={{
                left: p.left,
                top: p.top,
                width: `${p.size}px`,
                height: `${p.size}px`,
                animationDelay: p.delay,
                background: isSupreme
                  ? "oklch(0.95 0.14 88)"
                  : meta.id === "banner_fogo_combate"
                    ? "oklch(0.8 0.2 50)"
                    : meta.id === "banner_ondas_neon"
                      ? "oklch(0.85 0.18 195)"
                      : "oklch(0.9 0.12 85)",
                boxShadow: isSupreme ? "0 0 10px oklch(0.92 0.16 86)" : undefined,
              }}
              className="banner-particle-dot"
            />
          ))}
        </div>
      ) : null}

      <div className="relative z-10 flex h-full flex-col justify-between">
        <div className="flex items-center justify-between gap-2">
          <span className="badge-shimmer inline-flex items-center gap-1 rounded-md border border-primary/50 bg-background/70 px-2 py-0.5 text-[0.65rem] font-bold uppercase tracking-wider text-primary backdrop-blur-xs">
            <BannerEmblem id={meta.id} />
            {meta.creatorOnly
              ? "👑 Exclusivo Creator"
              : meta.secret
                ? "🔒 Secreto · Zio Company"
                : meta.tierLabel}
          </span>
          {slotTitle ? (
            <span className="truncate rounded-md border border-primary/40 bg-background/75 px-2 py-0.5 text-[0.65rem] font-bold text-primary">
              {slotTitle}
            </span>
          ) : previewLabel ? (
            <span className="truncate rounded-md bg-background/55 px-2 py-0.5 text-[0.65rem] font-semibold text-foreground/90">
              {previewLabel}
            </span>
          ) : null}
        </div>

        <div className="flex items-baseline justify-between gap-2">
          <p
            className={cn(
              "truncate font-display font-bold uppercase tracking-wider text-foreground drop-shadow-xs",
              compact ? "text-sm" : "text-lg sm:text-xl",
              isSupreme || meta.secret || meta.id === "banner_alto_comando" ? "rank-shimmer" : "",
            )}
          >
            {meta.name}
          </p>
          {!compact ? (
            <span className="hidden truncate text-[0.7rem] font-medium text-foreground/80 sm:inline">
              {meta.subtitle}
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}
