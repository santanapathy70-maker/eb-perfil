import type { CSSProperties } from "react";
import { useQuery } from "@tanstack/react-query";
import { BadgeCheck } from "lucide-react";

import { avatarQuery } from "@/lib/queries";
import { frameClass, tagInfo } from "@/lib/shop";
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

const SHIMMER_TAGS = new Set([
  "tag_creator",
  "tag_subcreator",
  "tag_ziocompany",
  "tag_headadmin",
  "tag_vip",
  "tag_elite",
  "tag_lenda",
]);

/** Tag especial equipada, ao lado do nome. */
export function TagBadge({ tag, className }: { tag: string | null; className?: string }) {
  const info = tagInfo(tag);
  if (!info) return null;
  const shimmer = tag ? SHIMMER_TAGS.has(tag) : false;
  return (
    <span
      style={{ "--badge": `var(${info.colorVar})` } as CSSProperties}
      className={cn(
        "inline-flex shrink-0 items-center rounded-md border border-(color:--badge)/50 bg-(--badge)/15 px-2 py-0.5 text-[0.7rem] font-bold uppercase tracking-wider text-(color:--badge)",
        shimmer && "badge-shimmer",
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
