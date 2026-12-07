import { createFileRoute, Link, Outlet, redirect, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  Ban,
  Bot,
  ChevronsUp,
  Crosshair,
  Landmark,
  Layers,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Megaphone,
  MessageSquare,
  ShieldAlert,
  Store,
  Ticket,
  User,
  Users,
  X,
} from "lucide-react";
import { z } from "zod";

import { supabase } from "@/integrations/supabase/client";
import { parseExtraData } from "@/lib/app-types";
import { clearVerifiedSession } from "@/lib/auth-storage";
import { formatCompactCoins } from "@/lib/format";
import { globalAnnouncementsQuery, meQuery } from "@/lib/queries";
import { actionError } from "@/lib/shop";
import { useAction } from "@/hooks/use-action";
import { RouteError } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) {
      clearVerifiedSession();
      throw redirect({ to: "/auth", replace: true });
    }
  },
  loader: ({ context }) => context.queryClient.ensureQueryData(meQuery),
  component: AppLayout,
  errorComponent: RouteError,
});

const TABS = [
  { to: "/painel", label: "Painel", icon: LayoutDashboard },
  { to: "/operacoes", label: "Operações", icon: Crosshair },
  { to: "/patentes", label: "Patentes", icon: ChevronsUp },
  { to: "/militares", label: "Militares", icon: Users },
  { to: "/avisos", label: "Updates & TAF", icon: Megaphone },
  { to: "/loja", label: "Loja", icon: Store },
  { to: "/ia", label: "IA EB", icon: Bot },
  { to: "/comunidade", label: "Comunidade", icon: MessageSquare },
  { to: "/suporte", label: "Suporte", icon: LifeBuoy },
  { to: "/perfil", label: "Perfil", icon: User },
] as const;

const ADMIN_TAB = { to: "/admin", label: "Admin", icon: Landmark } as const;
const ZIO_TAB = { to: "/zio", label: "Zio", icon: ShieldAlert } as const;

const DISMISSED_ANNOUNCE_KEY = "eb_dismissed_global_announcements_v1";
const DISMISSED_WARNINGS_KEY = "eb_dismissed_warnings_v1";

function readDismissed(key: string): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(key);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function addDismissed(key: string, id: string): string[] {
  const next = Array.from(new Set([...readDismissed(key), id])).slice(-40);
  try {
    window.localStorage.setItem(key, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors.
  }
  return next;
}

const redeemResult = z.object({ kind: z.enum(["coins", "cdp"]), coins: z.number() });

function AppLayout() {
  const { data: me } = useSuspenseQuery(meQuery);
  const { data: announcements = [] } = useQuery(globalAnnouncementsQuery);
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const [dismissedAnnounce, setDismissedAnnounce] = useState<string[]>(() =>
    readDismissed(DISMISSED_ANNOUNCE_KEY),
  );
  const [dismissedWarnings, setDismissedWarnings] = useState<string[]>(() =>
    readDismissed(DISMISSED_WARNINGS_KEY),
  );
  const [quickCodeOpen, setQuickCodeOpen] = useState(false);

  useEffect(() => {
    void supabase.rpc("touch_presence");
    const timer = window.setInterval(() => {
      void supabase.rpc("touch_presence");
    }, 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const extra = parseExtraData(me.profile.extra_data);
  const tempBannedUntil =
    extra.banned_until && new Date(extra.banned_until).getTime() > Date.now()
      ? new Date(extra.banned_until)
      : null;

  if (me.profile.banned || tempBannedUntil) {
    const signOut = async () => {
      clearVerifiedSession();
      await queryClient.cancelQueries();
      queryClient.clear();
      await supabase.auth.signOut();
      await navigate({ to: "/auth", replace: true });
    };
    return (
      <main className="mx-auto grid min-h-dvh w-full max-w-lg place-items-center px-4">
        <div className="w-full rounded-xl border border-destructive/50 bg-card p-6 text-center">
          <Ban className="mx-auto size-12 text-destructive" />
          <h1 className="mt-3 font-display text-3xl font-bold uppercase tracking-wide">
            {tempBannedUntil ? "Bloqueio Temporário" : "Conta banida"}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            @{me.profile.nick}, seu acesso ao EB Perfil foi suspenso
            {tempBannedUntil ? ` até ${tempBannedUntil.toLocaleString("pt-BR")}` : " pelo comando"}.
            {extra.ban_reason ? ` Motivo: ${extra.ban_reason}` : ""}
          </p>
          <Button variant="outline" className="mt-5 w-full" onClick={() => void signOut()}>
            <LogOut /> Sair da conta
          </Button>
        </div>
      </main>
    );
  }

  const activeAnnouncement = announcements.find((a) => !dismissedAnnounce.includes(a.id)) ?? null;
  const activeWarning =
    (extra.warnings ?? []).find((w) => !dismissedWarnings.includes(w.id)) ?? null;

  const tabs = [...TABS, ...(me.isAdmin ? [ADMIN_TAB] : []), ...(me.isZioAccess ? [ZIO_TAB] : [])];

  return (
    <div className="mx-auto min-h-dvh w-full max-w-lg md:max-w-3xl lg:max-w-5xl">
      {/* Barra de Atalhos Rápidos Fixa (1 clique para Perfil, Militares, Slots, Loja, Patentes/Admin e Códigos) */}
      <header className="sticky top-0 z-30 border-b border-border/80 bg-background/95 px-3 py-2 backdrop-blur-md">
        <div
          aria-label="Atalhos rápidos"
          className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none]"
        >
          <Link
            to="/perfil"
            className="btn-glow inline-flex shrink-0 items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-semibold text-foreground hover:border-primary/60"
            activeProps={{ className: "border-primary/70 bg-primary/15 text-primary" }}
          >
            <User className="size-3.5 text-primary" /> Perfil
          </Link>
          <Link
            to="/militares"
            search={{ q: "" }}
            className="btn-glow inline-flex shrink-0 items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-semibold text-foreground hover:border-primary/60"
            activeProps={{ className: "border-primary/70 bg-primary/15 text-primary" }}
          >
            <Users className="size-3.5 text-primary" /> Militares
          </Link>
          <Link
            to="/perfil"
            hash="slots"
            className="btn-glow inline-flex shrink-0 items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-semibold text-foreground hover:border-primary/60"
          >
            <Layers className="size-3.5 text-primary" /> Slots
          </Link>
          <Link
            to="/loja"
            className="btn-glow inline-flex shrink-0 items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-semibold text-foreground hover:border-primary/60"
            activeProps={{ className: "border-primary/70 bg-primary/15 text-primary" }}
          >
            <Store className="size-3.5 text-primary" /> Loja
          </Link>
          <Link
            to="/patentes"
            className="btn-glow inline-flex shrink-0 items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-semibold text-foreground hover:border-primary/60"
            activeProps={{ className: "border-primary/70 bg-primary/15 text-primary" }}
          >
            <ChevronsUp className="size-3.5 text-primary" /> Patentes
          </Link>
          {me.isAdmin ? (
            <Link
              to="/admin"
              className="btn-glow inline-flex shrink-0 items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-semibold text-foreground hover:border-primary/60"
              activeProps={{ className: "border-primary/70 bg-primary/15 text-primary" }}
            >
              <Landmark className="size-3.5 text-primary" /> Admin
            </Link>
          ) : null}
          {me.isZioAccess ? (
            <Link
              to="/zio"
              className="btn-glow inline-flex shrink-0 items-center gap-1 rounded-lg border border-primary/50 bg-primary/15 px-2.5 py-1.5 text-xs font-bold text-primary hover:bg-primary/25"
              activeProps={{ className: "bg-primary text-primary-foreground" }}
            >
              <ShieldAlert className="size-3.5" /> Zio
            </Link>
          ) : null}
          <button
            type="button"
            onClick={() => setQuickCodeOpen(true)}
            className="btn-glow inline-flex shrink-0 items-center gap-1 rounded-lg border border-primary/45 bg-primary/10 px-2.5 py-1.5 text-xs font-semibold text-primary hover:bg-primary/20"
          >
            <Ticket className="size-3.5" /> Códigos
          </button>
        </div>
      </header>

      {/* Anúncio Global em Tempo Real enviado por Zio Company / Sub-Creator / Creator */}
      {activeAnnouncement ? (
        <div
          role="status"
          className="mx-4 mt-3 flex items-start justify-between gap-3 rounded-xl border border-primary/60 bg-primary/15 px-4 py-3 text-sm shadow-sm animate-fade-in"
        >
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 font-display text-sm font-bold uppercase tracking-wider text-primary">
              <Megaphone className="size-4 shrink-0 icon-pulse" />
              {activeAnnouncement.title}
              <span className="rounded bg-primary/20 px-1.5 py-0.5 text-[0.62rem]">
                @{activeAnnouncement.authorNick}
              </span>
            </p>
            <p className="mt-1 text-xs text-foreground/95">{activeAnnouncement.message}</p>
          </div>
          <button
            type="button"
            aria-label="Fechar anúncio global"
            onClick={() =>
              setDismissedAnnounce(addDismissed(DISMISSED_ANNOUNCE_KEY, activeAnnouncement.id))
            }
            className="rounded-md p-1 text-muted-foreground hover:bg-background/40 hover:text-foreground"
          >
            <X className="size-4" />
          </button>
        </div>
      ) : null}

      {/* Aviso disciplinar recebido pelo militar */}
      {activeWarning ? (
        <div
          role="alert"
          className="mx-4 mt-2 flex items-start justify-between gap-3 rounded-xl border border-destructive/60 bg-destructive/15 px-4 py-2.5 text-xs"
        >
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-destructive">
              <AlertTriangle className="size-4 shrink-0" /> Aviso Disciplinar (@
              {activeWarning.authorNick})
            </p>
            <p className="mt-0.5 text-foreground/90">{activeWarning.reason}</p>
          </div>
          <button
            type="button"
            aria-label="Dispensar aviso"
            onClick={() =>
              setDismissedWarnings(addDismissed(DISMISSED_WARNINGS_KEY, activeWarning.id))
            }
            className="rounded-md p-1 text-muted-foreground hover:text-foreground"
          >
            <X className="size-4" />
          </button>
        </div>
      ) : null}

      <main className="px-4 pt-4 pb-[calc(6rem+env(safe-area-inset-bottom))] animate-fade-in">
        <Outlet />
      </main>

      <QuickCodeModal open={quickCodeOpen} onOpenChange={setQuickCodeOpen} />

      <nav
        aria-label="Navegação principal"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md"
      >
        <ul className="mx-auto flex max-w-lg overflow-x-auto [scrollbar-width:none] md:max-w-3xl lg:max-w-5xl">
          {tabs.map(({ to, label, icon: Icon }) => (
            <li key={to} className="min-w-17 flex-1 shrink-0">
              <Link
                to={to}
                className="flex h-16 flex-col items-center justify-center gap-1 px-2 text-[0.65rem] font-medium whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground"
                activeProps={{ className: "text-primary" }}
              >
                <Icon className="size-5" />
                <span>{label}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}

function QuickCodeModal({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [code, setCode] = useState("");
  const redeem = useAction(
    async () => {
      if (code.trim().length < 3) throw new Error("Digite o código promocional.");
      const { data, error } = await supabase.rpc("redeem_code", { _code: code });
      if (error) throw actionError(error, "Não foi possível resgatar o código.");
      return redeemResult.parse(data);
    },
    {
      refresh: ["me", "admin"],
      success: (reward) =>
        reward.kind === "coins"
          ? `Código resgatado: +${formatCompactCoins(reward.coins)} Emperor Coins!`
          : "Código resgatado: seu CDP foi zerado!",
    },
  );

  function submit(e: FormEvent) {
    e.preventDefault();
    redeem.mutate(undefined, {
      onSuccess: () => {
        setCode("");
        onOpenChange(false);
      },
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[calc(100vw-2rem)] rounded-xl sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl uppercase tracking-wide">
            🎟️ Resgatar Código
          </DialogTitle>
          <DialogDescription>
            Digite seu código promocional para receber Emperor Coins ou zerar seu CDP.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          <Input
            aria-label="Código promocional"
            placeholder="Ex.: EMPEROR2026"
            autoCapitalize="characters"
            autoComplete="off"
            maxLength={24}
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
          />
          <Button
            type="submit"
            className="btn-glow w-full font-semibold"
            disabled={redeem.isPending}
          >
            {redeem.isPending ? "Validando…" : "Resgatar Agora"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
