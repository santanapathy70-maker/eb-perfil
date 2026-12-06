import { Crown, Flame, Shield, Sparkles, Zap } from "lucide-react";

import { bannerInfo, SECRET_BANNER_ID } from "@/lib/shop";
import { cn } from "@/lib/utils";
import { BrandMark } from "@/components/brand";

function BannerEmblem({ id }: { id: string }) {
  if (id === SECRET_BANNER_ID) return <Crown className="size-4 text-primary" />;
  if (id === "banner_fogo_combate") return <Flame className="size-4 text-orange-300" />;
  if (id === "banner_relampago_elite") return <Zap className="size-4 text-sky-300" />;
  if (id === "banner_alto_comando") return <Crown className="size-4 text-primary" />;
  if (id === "banner_ouro_imperial") return <Sparkles className="size-4 text-primary" />;
  return <Shield className="size-4 text-emerald-300" />;
}

/**
 * Banner animado leve por CSS/GPU exibido na pré-visualização da loja e no topo do perfil.
 */
export function ProfileBanner({
  bannerId,
  previewLabel,
  compact = false,
  className,
}: {
  bannerId: string | null | undefined;
  previewLabel?: string;
  compact?: boolean;
  className?: string;
}) {
  const meta = bannerInfo(bannerId);
  if (!meta) return null;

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

      <div className="relative z-10 flex h-full flex-col justify-between">
        <div className="flex items-center justify-between gap-2">
          <span className="badge-shimmer inline-flex items-center gap-1 rounded-md border border-primary/50 bg-background/65 px-2 py-0.5 text-[0.65rem] font-bold uppercase tracking-wider text-primary backdrop-blur-xs">
            <BannerEmblem id={meta.id} />
            {meta.secret ? "🔒 Secreto · Zio Company" : meta.tierLabel}
          </span>
          {previewLabel ? (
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
              meta.secret || meta.id === "banner_alto_comando" ? "rank-shimmer" : "",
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
