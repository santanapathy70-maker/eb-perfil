import type { CSSProperties } from "react";
import { useQuery } from "@tanstack/react-query";
import { BadgeCheck } from "lucide-react";

import { avatarQuery } from "@/lib/queries";
import {
  CREATOR_PRISMATIC_FRAME_ID,
  CREATOR_PRISMATIC_NICK_ID,
  CREATOR_PRISMATIC_TAG_ID,
  frameClass,
  nickEffectClass,
  tagInfo,
} from "@/lib/shop";
import { cn } from "@/lib/utils";
import { BrandMark } from "@/components/brand";

/** Coroa prismática SVG brilhante exibida ao lado do Nick Prismático exclusivo do Creator. */
function PrismaticCrownIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 24" aria-hidden="true" className={cn("size-[0.95em] shrink-0", className)}>
      <defs>
        <linearGradient id="eb-prism-crown-grad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ff6b6b" />
          <stop offset="25%" stopColor="#ffd93d" />
          <stop offset="50%" stopColor="#6bcb77" />
          <stop offset="75%" stopColor="#4d96ff" />
          <stop offset="100%" stopColor="#d66efd" />
        </linearGradient>
      </defs>
      <path
        d="M3 18.5L1.5 6.5L8.2 12L14 3.5L19.8 12L26.5 6.5L25 18.5H3Z"
        fill="url(#eb-prism-crown-grad)"
        stroke="#fff6cc"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <rect x="3" y="19.5" width="22" height="2.6" rx="1.2" fill="url(#eb-prism-crown-grad)" />
      <circle cx="14" cy="2.6" r="1.7" fill="#fff6cc" />
    </svg>
  );
}

/** Foto do boneco do Roblox com a moldura animada equipada (incluindo anéis prismáticos giratórios). */
export function MemberAvatar({
  robloxId,
  frame,
  className,
}: {
  robloxId: number | null;
  frame: string | null;
  className?: string;
}) {
  const { data: url } = useQuery(avatarQuery(robloxId));
  const isPrismatic = frame === CREATOR_PRISMATIC_FRAME_ID;

  return (
    <div className={cn("avatar-frame relative size-18 shrink-0", frameClass(frame), className)}>
      {isPrismatic ? (
        <>
          <span aria-hidden="true" className="avatar-frame-creator-prismatico-ring-outer" />
          <span aria-hidden="true" className="avatar-frame-creator-prismatico-ring-inner" />
        </>
      ) : null}
      <div className="relative z-10 grid size-full place-items-center overflow-hidden rounded-xl bg-background">
        {url ? (
          <img src={url} alt="" className="size-full object-cover" referrerPolicy="no-referrer" />
        ) : (
          <BrandMark className="size-2/3" />
        )}
      </div>
    </div>
  );
}

/** Nome/Nick do militar com suporte aos efeitos animados da Loja e Nick Prismático do Creator. */
export function NickDisplay({
  name,
  effectId,
  className,
}: {
  name: string;
  effectId?: string | null | undefined;
  className?: string | undefined;
}) {
  if (effectId === CREATOR_PRISMATIC_NICK_ID) {
    const chars = Array.from(name);
    return (
      <span className={cn("nick-creator-prismatic-wrap max-w-full flex-wrap", className)}>
        <span aria-hidden="true" className="nick-prism-sparkle">
          ✦
        </span>
        <span className="inline-flex flex-wrap items-baseline">
          {chars.map((ch, idx) => (
            <span
              key={`${idx}-${ch}`}
              className="nick-prism-char"
              style={{ "--char-i": idx } as CSSProperties}
            >
              {ch === " " ? "\u00A0" : ch}
            </span>
          ))}
        </span>
        <span className="nick-prism-crown" title="Creator Supremo EB Emperor">
          <PrismaticCrownIcon />
        </span>
        <span aria-hidden="true" className="nick-prism-sparkle" style={{ animationDelay: "0.75s" }}>
          ✦
        </span>
      </span>
    );
  }

  const effect = nickEffectClass(effectId);
  return <span className={cn(effect, className)}>{name}</span>;
}

/** Tag especial equipada, ao lado do nome, com cor distinta, brilho intenso e animação contínua. */
export function TagBadge({ tag, className }: { tag: string | null; className?: string }) {
  const info = tagInfo(tag);
  if (!info) return null;
  const isPrismatic = info.id === CREATOR_PRISMATIC_TAG_ID;
  return (
    <span
      style={{ "--badge": `var(${info.colorVar})` } as CSSProperties}
      className={cn(
        "tag-glow badge-shimmer inline-flex shrink-0 items-center gap-1 rounded-md border border-(color:--badge)/65 bg-(--badge)/20 px-2 py-0.5 text-[0.7rem] font-bold uppercase tracking-wider text-(color:--badge)",
        info.animClass,
        className,
      )}
    >
      {isPrismatic ? (
        <>
          <span
            aria-hidden="true"
            className="tag-prism-sparkle size-1.5"
            style={{ top: "2px", left: "4px", animationDelay: "0s" }}
          />
          <span
            aria-hidden="true"
            className="tag-prism-sparkle size-1"
            style={{ bottom: "2px", right: "6px", animationDelay: "0.8s" }}
          />
          <PrismaticCrownIcon className="size-3.5" />
          <span className="relative z-10 tracking-[0.14em]">{info.name}</span>
        </>
      ) : (
        info.name
      )}
    </span>
  );
}

/** Selo mostrado ao lado do nick de quem vinculou o Discord, com cargo sincronizado. */
export function DiscordBadge({ rank, className }: { rank?: string | null; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-md border border-discord/50 bg-discord/15 px-2 py-0.5 text-[0.7rem] font-bold text-discord",
        className,
      )}
    >
      <BadgeCheck className="size-3.5" />
      {rank ? `Discord · ${rank}` : "Discord Vinculado"}
    </span>
  );
}
