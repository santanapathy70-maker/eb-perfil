import { Cpu, Crown, Flame, Shield, Sparkles, Stars, Waves, Zap } from "lucide-react";

import { bannerInfo, SUPREME_CREATOR_BANNER_ID, type BannerMeta } from "@/lib/shop";
import { cn } from "@/lib/utils";
import { BrandMark } from "@/components/brand";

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

        {/* Aura dourada */}
        <circle cx="60" cy="52" r="46" fill="url(#creatorHalo)" />

        {/* Coroa Dourada Imperial */}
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

        {/* Cabeça quadrada estilo Roblox */}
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
        {/* Óculos táticos dourados */}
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
        {/* Expressão firme */}
        <line
          x1="53"
          y1="57"
          x2="67"
          y2="57"
          stroke="#78350f"
          strokeWidth="2"
          strokeLinecap="round"
        />

        {/* Ombros e colete militar do soldado Roblox */}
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
        {/* Dragonas e emblema dourado no peito */}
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
  if (meta.id === SUPREME_CREATOR_BANNER_ID || meta.limited) return "oklch(0.95 0.14 88)";
  if (meta.emblem === "flame") return "oklch(0.8 0.2 48)";
  if (meta.emblem === "waves" || meta.emblem === "zap") return "oklch(0.85 0.18 198)";
  if (meta.emblem === "stars") return "oklch(0.86 0.17 305)";
  if (meta.emblem === "cpu") return "oklch(0.82 0.2 148)";
  return "oklch(0.9 0.12 85)";
}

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
  const isSupreme = meta.id === SUPREME_CREATOR_BANNER_ID;
  const showParticles = Boolean(meta.particles || isSupreme || meta.limited || meta.secret);

  return (
    <div
      className={cn(
        "profile-banner-base rounded-xl border border-primary/40 shadow-inner",
        meta.className,
        compact ? "h-16 px-3 py-2" : "h-26 px-4 py-3 sm:h-30",
        className,
      )}
    >
      {isSupreme ? (
        <>
          <div className="supreme-rays" aria-hidden="true" />
          <CreatorCrownedSoldierSvg compact={compact} />
        </>
      ) : (
        <BrandMark className="pointer-events-none absolute -right-4 -bottom-5 size-28 opacity-15" />
      )}

      {showParticles ? (
        <div className="banner-particles" aria-hidden="true">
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
                boxShadow: isSupreme || meta.limited ? "0 0 10px oklch(0.92 0.16 86)" : undefined,
              }}
              className="banner-particle-dot"
            />
          ))}
        </div>
      ) : null}

      <div className="relative z-10 flex h-full flex-col justify-between">
        <div className="flex items-center justify-between gap-2">
          <span className="badge-shimmer inline-flex items-center gap-1 rounded-md border border-primary/50 bg-background/75 px-2 py-0.5 text-[0.65rem] font-bold uppercase tracking-wider text-primary backdrop-blur-xs">
            <BannerEmblem emblem={meta.emblem} />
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
              isSupreme || meta.secret || meta.limited || meta.id === "banner_alto_comando"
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
}
