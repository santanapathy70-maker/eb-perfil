import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Gift, Radio, X } from "lucide-react";

import {
  dismissGiftAnnouncement,
  readDismissedGiftIds,
  useLiveGiftAnnouncements,
  useLiveState,
} from "@/lib/live-hub";

/** Selo vermelho pulsante exibido no topo da tela inicial quando o criador está AO VIVO. */
export function LiveNowBadge({ compact = false }: { compact?: boolean }) {
  const live = useLiveState();
  if (!live.isLive) return null;
  return (
    <Link
      to="/live"
      aria-label="Criador está AO VIVO agora. Abrir Central de Lives."
      className={`live-pulse-badge inline-flex shrink-0 items-center gap-1.5 rounded-full border border-destructive/70 bg-destructive px-2.5 font-display font-bold uppercase tracking-wider text-destructive-foreground ${
        compact ? "py-0.5 text-[0.65rem]" : "py-1 text-xs"
      }`}
    >
      <span className="live-pulse-dot size-2 rounded-full bg-destructive-foreground" />
      <Radio className={compact ? "size-3" : "size-3.5"} />
      AO VIVO
    </Link>
  );
}

/** Banner animado exibido no topo do app quando o criador registra um novo presente recebido na live. */
export function LiveGiftBanner() {
  const { announcements } = useLiveGiftAnnouncements();
  const [dismissed, setDismissed] = useState<string[]>(() => readDismissedGiftIds());

  const active = announcements.find((a) => !dismissed.includes(a.id)) ?? null;
  if (!active) return null;

  return (
    <div
      role="status"
      className="gift-banner-slide mx-4 mt-3 flex items-start justify-between gap-3 rounded-xl border border-primary/70 bg-primary/15 px-4 py-3 text-sm md:mx-0 md:mt-0 md:mb-3"
    >
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-1.5 font-display text-sm font-bold uppercase tracking-wider text-primary">
          <Gift className="size-4 shrink-0" />
          NOVO PRESENTE RECEBIDO!
          <span className="rounded bg-background/70 px-1.5 py-0.5 text-[0.68rem] text-foreground">
            {active.giftEmoji} {active.giftLabel}
          </span>
        </p>
        <p className="mt-1 text-xs text-foreground/95">
          <strong>@{active.viewerHandle}</strong> enviou {active.giftEmoji}{" "}
          <strong>{active.giftLabel}</strong> na Live! Código:{" "}
          <span className="rounded bg-background/80 px-1.5 py-0.5 font-mono font-bold text-primary">
            {active.code}
          </span>
        </p>
        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[0.7rem] text-muted-foreground">
          <span>{active.rewardsSummary}</span>
          <Link
            to="/live"
            className="font-semibold text-primary underline-offset-2 hover:underline"
          >
            Abrir Live →
          </Link>
        </div>
      </div>
      <button
        type="button"
        aria-label="Fechar banner de presente"
        onClick={() => setDismissed(dismissGiftAnnouncement(active.id))}
        className="rounded-md p-1 text-muted-foreground hover:bg-background/40 hover:text-foreground"
      >
        <X className="size-4" />
      </button>
    </div>
  );
}
