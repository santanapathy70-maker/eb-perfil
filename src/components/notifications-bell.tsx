import { useState } from "react";
import {
  Award,
  Bell,
  CheckCheck,
  MessageSquare,
  ShieldAlert,
  ShoppingBag,
  Swords,
  Trash2,
  Wrench,
  Zap,
} from "lucide-react";

import { useLiveNotifications, type NotificationKind } from "@/lib/notifications";
import { formatDateTime } from "@/lib/format";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

function NotificationIcon({ kind }: { kind: NotificationKind }) {
  switch (kind) {
    case "mention":
      return <MessageSquare className="size-4 text-sky-400" />;
    case "promotion":
      return <Award className="size-4 text-amber-400" />;
    case "shop":
      return <ShoppingBag className="size-4 text-emerald-400" />;
    case "mechanic":
      return <Wrench className="size-4 text-cyan-400" />;
    case "anticopy":
      return <ShieldAlert className="size-4 text-rose-400" />;
    case "duel":
      return <Swords className="size-4 text-orange-400" />;
    case "event":
      return <Zap className="size-4 text-yellow-400" />;
  }
}

export function NotificationsBellButton({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const { items, unreadCount, markAllRead, clearAll } = useLiveNotifications();

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <button
          type="button"
          aria-label={`Notificações (${unreadCount} não lidas)`}
          className={`relative inline-flex size-10 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-foreground transition-colors hover:border-primary/60 hover:text-primary ${className ?? ""}`}
        >
          <Bell className="size-4.5" />
          {unreadCount > 0 ? (
            <span className="absolute -top-1 -right-1 inline-flex min-w-4.5 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-extrabold leading-4 text-white shadow">
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          ) : null}
        </button>
      </SheetTrigger>

      <SheetContent side="right" className="w-[min(92vw,380px)] overflow-y-auto bg-card p-4">
        <SheetHeader className="border-b border-border pb-3 text-left">
          <SheetTitle className="flex items-center gap-2 font-display text-lg uppercase tracking-wide text-primary">
            <Bell className="size-4" /> Central de Notificações
          </SheetTitle>
          <SheetDescription className="text-xs">
            Alertas em tempo real de chat, patentes, loja, anti-cópia e auto-reparo.
          </SheetDescription>
        </SheetHeader>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 flex-1 gap-1.5 text-xs"
            disabled={unreadCount === 0}
            onClick={markAllRead}
          >
            <CheckCheck className="size-3.5" /> Marcar todas como lidas
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-8 gap-1.5 text-xs text-muted-foreground hover:text-destructive"
            disabled={items.length === 0}
            onClick={clearAll}
          >
            <Trash2 className="size-3.5" /> Limpar notificações
          </Button>
        </div>

        <div className="mt-3 space-y-2">
          {items.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-background/50 p-6 text-center text-xs text-muted-foreground">
              Nenhuma notificação recente. Tudo monitorado em tempo real!
            </div>
          ) : (
            items.map((n) => (
              <div
                key={n.id}
                className={`rounded-xl border p-3 text-xs transition-colors ${
                  n.read
                    ? "border-border/60 bg-background/40 text-muted-foreground"
                    : "border-primary/50 bg-primary/10 text-foreground"
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <div className="mt-0.5 shrink-0">
                    <NotificationIcon kind={n.kind} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-bold text-foreground">{n.title}</p>
                      {!n.read ? (
                        <span className="size-2 shrink-0 rounded-full bg-amber-400" />
                      ) : null}
                    </div>
                    <p className="mt-0.5 leading-relaxed">{n.message}</p>
                    <p className="mt-1 text-[10px] text-muted-foreground">
                      {formatDateTime(n.createdAt)}
                    </p>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
