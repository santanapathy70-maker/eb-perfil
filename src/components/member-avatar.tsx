import type { CSSProperties } from "react";
import { useQuery } from "@tanstack/react-query";
import { BadgeCheck } from "lucide-react";

import { avatarQuery } from "@/lib/queries";
import { frameClass, nickEffectClass, tagInfo } from "@/lib/shop";
import { cn } from "@/lib/utils";
import { BrandMark } from "@/components/brand";

/** Foto do boneco do Roblox com a moldura animada equipada em volta. */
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
  return (
    <div className={cn("avatar-frame size-18 shrink-0", frameClass(frame), className)}>
      <div className="grid size-full place-items-center overflow-hidden rounded-xl bg-background">
        {url ? (
          <img src={url} alt="" className="size-full object-cover" referrerPolicy="no-referrer" />
        ) : (
          <BrandMark className="size-2/3" />
        )}
      </div>
    </div>
  );
}

/** Nome/Nick do militar com suporte opcional aos efeitos animados equipados da Loja. */
export function NickDisplay({
  name,
  effectId,
  className,
}: {
  name: string;
  effectId?: string | null | undefined;
  className?: string | undefined;
}) {
  const effect = nickEffectClass(effectId);
  return <span className={cn(effect, className)}>{name}</span>;
}

/** Tag especial equipada, ao lado do nome, com cor distinta, brilho intenso e animação contínua. */
export function TagBadge({ tag, className }: { tag: string | null; className?: string }) {
  const info = tagInfo(tag);
  if (!info) return null;
  return (
    <span
      style={{ "--badge": `var(${info.colorVar})` } as CSSProperties}
      className={cn(
        "tag-glow badge-shimmer inline-flex shrink-0 items-center rounded-md border border-(color:--badge)/65 bg-(--badge)/20 px-2 py-0.5 text-[0.7rem] font-bold uppercase tracking-wider text-(color:--badge)",
        info.animClass,
        className,
      )}
    >
      {info.name}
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
