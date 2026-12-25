import {
  createFileRoute,
  Link,
  Outlet,
  redirect,
  useNavigate,
  useRouterState,
} from "@tanstack/react-router";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Suspense, useEffect, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  Backpack,
  Ban,
  Bot,
  ChevronsUp,
  Coins,
  Crown,
  Crosshair,
  Flame,
  Landmark,
  Layers,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Megaphone,
  MessageSquare,
  Palette,
  PanelLeft,
  Radio,
  ShieldAlert,
  Store,
  Target,
  Ticket,
  Trophy,
  User,
  Users,
  X,
} from "lucide-react";
import { z } from "zod";

import { supabase } from "@/integrations/supabase/client";
import { parseExtraData, type CustomSystemDefinition } from "@/lib/app-types";
import { clearVerifiedSession, readVerifiedSession } from "@/lib/auth-storage";
import { formatCompactCoins } from "@/lib/format";
import { customSystemsQuery, globalAnnouncementsQuery, meQuery } from "@/lib/queries";
import { startEbAutonomousEngine, useAutonomousSnapshot } from "@/lib/eb-autonomous-engine";
import { isDocumentVisible } from "@/lib/performance";
import { actionError } from "@/lib/shop";
import { tryRedeemLiveGiftCode, useLiveState } from "@/lib/live-hub";
import { useAction } from "@/hooks/use-action";
import { BrandMark } from "@/components/brand";
import { DiscordVerificationGate } from "@/components/discord-verification-gate";
import { ErrorBoundary } from "@/components/error-boundary";
import { LiveGiftBanner } from "@/components/live-gift-banner";
import { CUSTOM_SYSTEM_ICONS } from "@/components/custom-system-view";
import { CreatorVerifiedBadge, isCreatorIdentity } from "@/components/member-avatar";
import { NotificationsBellButton } from "@/components/notifications-bell";
import { RouteError } from "@/components/states";
import { TabSkeleton } from "@/components/tab-skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    if (sessionData.session?.user) return;
    const { data } = await supabase.auth.getUser();
    if (!data.user) {
      clearVerifiedSession();
      throw redirect({ to: "/auth", replace: true });
    }
  },
  loader: ({ context }) => {
    void context.queryClient.prefetchQuery(meQuery);
  },
  component: AppLayoutShell,
  errorComponent: RouteError,
});

function AppLayoutShell() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto min-h-dvh w-full max-w-lg px-4 pt-4 md:max-w-5xl lg:max-w-6xl">
          <TabSkeleton />
        </div>
      }
    >
      <AppLayout />
    </Suspense>
  );
}

const TABS = [
  { to: "/painel", label: "Painel", icon: LayoutDashboard },
  { to: "/live", label: "Live ao Vivo", icon: Radio },
  { to: "/ranking", label: "Ranking", icon: Trophy },
  { to: "/missoes", label: "Missões", icon: Target },
  { to: "/operacoes", label: "Treinos & TAF", icon: Crosshair },
  { to: "/patentes", label: "Patentes", icon: ChevronsUp },
  { to: "/militares", label: "Militares", icon: Users },
  { to: "/avisos", label: "Updates", icon: Megaphone },
  { to: "/loja", label: "Loja", icon: Store },
  { to: "/inventario", label: "Inventário", icon: Backpack },
  { to: "/ia", label: "IA EB", icon: Bot },
  { to: "/comunidade", label: "Comunidade", icon: MessageSquare },
  { to: "/suporte", label: "Suporte", icon: LifeBuoy },
  { to: "/perfil", label: "Perfil", icon: User },
] as const;

const ADMIN_TAB = { to: "/admin", label: "Admin", icon: Landmark } as const;
const ZIO_TAB = { to: "/zio", label: "Zio", icon: ShieldAlert } as const;
const STUDIO_TAB = { to: "/estudio", label: "Construtor", icon: Palette } as const;
const CREATOR_TAB = { to: "/creator", label: "Creator", icon: Crown } as const;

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

function LiveOnlineDrawerBadge() {
  const autoSnap = useAutonomousSnapshot();
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
      <span className="size-1.5 rounded-full bg-emerald-400" />
      {autoSnap.onlineMilitary.toLocaleString("pt-BR")} Online
    </span>
  );
}

function LiveOnlineSidebarText() {
  const autoSnap = useAutonomousSnapshot();
  return (
    <p className="mt-1.5 inline-flex items-center gap-1.5 text-[0.68rem] font-bold text-emerald-300">
      <span className="size-2 rounded-full bg-emerald-400" />
      {autoSnap.onlineMilitary.toLocaleString("pt-BR")} Militares Online
    </p>
  );
}

function RouteTransitionBar() {
  const isNavigating = useRouterState({
    select: (s) => s.status === "pending" || s.isLoading,
  });
  if (!isNavigating) return null;
  return (
    <div
      aria-hidden="true"
      className="fixed inset-x-0 top-0 z-50 h-0.5 overflow-hidden bg-primary/30 pointer-events-none"
    >
      <div className="route-progress-bar h-full w-2/3 bg-primary" />
    </div>
  );
}

function SideShortcutLinks({
  activeTab,
  isAdmin,
  isZioAccess,
  hasStudioAccess,
  customSystems,
  onSelectTab,
  onOpenCode,
  onNavigate,
}: {
  activeTab: string;
  isAdmin: boolean;
  isZioAccess: boolean;
  hasStudioAccess: boolean;
  customSystems: CustomSystemDefinition[];
  onSelectTab: (tab: string) => void;
  onOpenCode: () => void;
  onNavigate?: () => void;
}) {
  const linkClass = (path: string) =>
    activeTab === path || (path !== "/painel" && activeTab.startsWith(`${path}/`))
      ? "flex min-h-11 items-center gap-2.5 rounded-lg border border-primary/60 bg-primary/15 px-3 py-2 text-xs font-semibold text-primary"
      : "flex min-h-11 items-center gap-2.5 rounded-lg border border-transparent px-3 py-2 text-xs font-semibold text-foreground hover:border-border hover:bg-secondary/70";
  const handleNav = (path: string) => {
    onSelectTab(path);
    onNavigate?.();
  };
  return (
    <div className="space-y-1">
      <Link to="/painel" onClick={() => handleNav("/painel")} className={linkClass("/painel")}>
        <LayoutDashboard className="size-4 shrink-0 text-primary" />
        <span>Painel Geral</span>
      </Link>
      <Link to="/live" onClick={() => handleNav("/live")} className={linkClass("/live")}>
        <Radio className="size-4 shrink-0 text-destructive" />
        <span>Live ao Vivo</span>
      </Link>
      <Link to="/perfil" onClick={() => handleNav("/perfil")} className={linkClass("/perfil")}>
        <User className="size-4 shrink-0 text-primary" />
        <span>Meu Perfil</span>
      </Link>
      <Link
        to="/militares"
        search={{ q: "" }}
        onClick={() => handleNav("/militares")}
        className={linkClass("/militares")}
      >
        <Users className="size-4 shrink-0 text-primary" />
        <span>Militares</span>
      </Link>
      <Link to="/ranking" onClick={() => handleNav("/ranking")} className={linkClass("/ranking")}>
        <Trophy className="size-4 shrink-0 text-amber-400" />
        <span>Ranking &amp; Pódio</span>
      </Link>
      <Link
        to="/perfil"
        hash="slots"
        onClick={() => handleNav("/perfil")}
        className="flex min-h-11 items-center gap-2.5 rounded-lg border border-transparent px-3 py-2 text-xs font-semibold text-foreground hover:border-border hover:bg-secondary/70"
      >
        <Layers className="size-4 shrink-0 text-primary" />
        <span>Meus Slots</span>
      </Link>
      <Link to="/missoes" onClick={() => handleNav("/missoes")} className={linkClass("/missoes")}>
        <Target className="size-4 shrink-0 text-primary" />
        <span>Missões</span>
      </Link>
      <Link
        to="/operacoes"
        search={{ tab: "treinos" }}
        onClick={() => handleNav("/operacoes")}
        className={linkClass("/operacoes")}
      >
        <Crosshair className="size-4 shrink-0 text-primary" />
        <span>Treinos &amp; TAF</span>
      </Link>
      <Link to="/avisos" onClick={() => handleNav("/avisos")} className={linkClass("/avisos")}>
        <Megaphone className="size-4 shrink-0 text-primary" />
        <span>Updates</span>
      </Link>
      <Link
        to="/loja"
        search={{ tab: "moedas" }}
        onClick={() => handleNav("/loja")}
        className={linkClass("/loja")}
      >
        <Store className="size-4 shrink-0 text-primary" />
        <span>Loja de Moedas</span>
      </Link>
      <Link
        to="/loja"
        search={{ tab: "limitada" }}
        onClick={() => handleNav("/loja")}
        className="flex min-h-11 items-center gap-2.5 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs font-bold text-amber-300 hover:bg-amber-500/20"
      >
        <Flame className="size-4 shrink-0 text-amber-400" />
        <span>Loja Limitada</span>
      </Link>
      <Link
        to="/inventario"
        onClick={() => handleNav("/inventario")}
        className={linkClass("/inventario")}
      >
        <Backpack className="size-4 shrink-0 text-primary" />
        <span>Inventário</span>
      </Link>
      <Link
        to="/patentes"
        onClick={() => handleNav("/patentes")}
        className={linkClass("/patentes")}
      >
        <ChevronsUp className="size-4 shrink-0 text-primary" />
        <span>Patentes</span>
      </Link>
      {isAdmin ? (
        <Link to="/admin" onClick={() => handleNav("/admin")} className={linkClass("/admin")}>
          <Landmark className="size-4 shrink-0 text-primary" />
          <span>Painel Admin</span>
        </Link>
      ) : null}
      {customSystems.length > 0 ? (
        <div className="mt-2 space-y-1 border-t border-border/70 pt-2">
          <p className="px-3 py-0.5 text-[0.62rem] font-bold uppercase tracking-wider text-muted-foreground">
            Sistemas do App
          </p>
          {customSystems.map((sys) => {
            const SysIcon = CUSTOM_SYSTEM_ICONS[sys.iconName] ?? Flame;
            const sysPath = `/sistema/${sys.slug}`;
            return (
              <Link
                key={sys.id}
                to="/sistema/$slug"
                params={{ slug: sys.slug }}
                onClick={() => handleNav(sysPath)}
                className={linkClass(sysPath)}
              >
                <SysIcon className="size-4 shrink-0 text-primary" />
                <span className="truncate">{sys.shortTitle}</span>
              </Link>
            );
          })}
        </div>
      ) : null}
      {hasStudioAccess ? (
        <Link
          to="/estudio"
          onClick={() => handleNav("/estudio")}
          className={
            activeTab === "/estudio"
              ? "flex min-h-11 items-center gap-2.5 rounded-lg border border-amber-400 bg-primary px-3 py-2 text-xs font-bold text-primary-foreground"
              : "flex min-h-11 items-center gap-2.5 rounded-lg border border-amber-400/45 bg-amber-400/10 px-3 py-2 text-xs font-bold text-amber-300 hover:bg-amber-400/20"
          }
        >
          <Palette className="size-4 shrink-0" />
          <span>Construtor &amp; Estúdio</span>
        </Link>
      ) : null}
      {isZioAccess ? (
        <Link
          to="/zio"
          onClick={() => handleNav("/zio")}
          className={
            activeTab === "/zio"
              ? "flex min-h-11 items-center gap-2.5 rounded-lg border border-primary bg-primary px-3 py-2 text-xs font-bold text-primary-foreground"
              : "flex min-h-11 items-center gap-2.5 rounded-lg border border-primary/45 bg-primary/10 px-3 py-2 text-xs font-bold text-primary hover:bg-primary/20"
          }
        >
          <ShieldAlert className="size-4 shrink-0" />
          <span>Comandos Zio</span>
        </Link>
      ) : null}
      <button
        type="button"
        onClick={() => {
          onNavigate?.();
          onOpenCode();
        }}
        className="flex min-h-11 w-full items-center gap-2.5 rounded-lg border border-primary/45 bg-primary/12 px-3 py-2 text-left text-xs font-bold text-primary hover:bg-primary/20"
      >
        <Ticket className="size-4 shrink-0" />
        <span>Resgatar Códigos</span>
      </button>
    </div>
  );
}

function AppLayout() {
  const { data: me } = useSuspenseQuery(meQuery);
  const { data: announcements = [] } = useQuery(globalAnnouncementsQuery);
  const { data: customSystems = [] } = useQuery(customSystemsQuery);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const currentPath = useRouterState({ select: (s) => s.location.pathname });
  const liveState = useLiveState();
  const [activeTab, setActiveTab] = useState(currentPath);

  useEffect(() => {
    setActiveTab(currentPath);
  }, [currentPath]);

  const [dismissedAnnounce, setDismissedAnnounce] = useState<string[]>(() =>
    readDismissed(DISMISSED_ANNOUNCE_KEY),
  );
  const [dismissedWarnings, setDismissedWarnings] = useState<string[]>(() =>
    readDismissed(DISMISSED_WARNINGS_KEY),
  );
  const [quickCodeOpen, setQuickCodeOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    let lastTouchAt = 0;
    const touch = () => {
      if (!isDocumentVisible()) return;
      const now = Date.now();
      if (now - lastTouchAt < 45_000) return;
      lastTouchAt = now;
      void supabase.rpc("touch_presence");
    };
    const initialTouchTimer = window.setTimeout(touch, 1_200);
    const onVisibility = () => {
      if (isDocumentVisible()) touch();
    };
    document.addEventListener("visibilitychange", onVisibility);
    const stopEngine = startEbAutonomousEngine(25_000);
    return () => {
      window.clearTimeout(initialTouchTimer);
      document.removeEventListener("visibilitychange", onVisibility);
      stopEngine();
    };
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

  const tabs = [
    ...TABS,
    ...(me.hasStudioAccess ? [STUDIO_TAB] : []),
    ...(me.isAdmin ? [ADMIN_TAB] : []),
    ...(me.isZioAccess ? [ZIO_TAB] : []),
    ...(me.isCreator ? [CREATOR_TAB] : []),
  ];

  const maintenanceActive = Boolean(me.globalConfig?.maintenanceMode && !me.isCreator);

  return (
    <div className="mx-auto min-h-dvh w-full max-w-lg md:max-w-5xl lg:max-w-6xl">
      <DiscordVerificationGate userId={me.id} nick={me.profile.nick} />
      <RouteTransitionBar />
      {maintenanceActive ? (
        <div
          role="alert"
          className="bg-amber-500/20 border-b border-amber-500/50 px-4 py-3 text-center text-xs font-bold text-amber-300"
        >
          ⚠️{" "}
          {me.globalConfig?.maintenanceMessage ||
            "Sistema em manutenção temporária pelo Creator. Algumas funções estão restritas."}
        </div>
      ) : null}
      {/* Barra mobile superior com acesso à Barra Lateral de Atalhos (Drawer) + atalhos de 1 clique */}
      <header className="sticky top-0 z-30 flex items-center gap-1.5 border-b border-border/80 bg-background/98 px-2.5 py-1.5 md:hidden">
        <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
          <SheetTrigger asChild>
            <button
              type="button"
              aria-label="Abrir barra lateral de atalhos"
              className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg border border-primary/50 bg-primary/15 text-primary hover:bg-primary/25"
            >
              <PanelLeft className="size-4.5" />
            </button>
          </SheetTrigger>
          <SheetContent side="left" className="w-72 overflow-y-auto bg-card p-4">
            <SheetHeader className="pb-3 border-b border-border text-left">
              <SheetTitle className="flex items-center gap-2 font-display text-lg uppercase tracking-wide text-primary">
                <BrandMark className="size-6" />
                Atalhos EB Perfil
              </SheetTitle>
              <SheetDescription className="flex flex-wrap items-center gap-1 text-xs">
                <span>@{me.profile.nick}</span>
                {isCreatorIdentity(me.profile.roblox_id, me.profile.nick, me.profile.rank) ? (
                  <CreatorVerifiedBadge compact />
                ) : null}
                <span>· {formatCompactCoins(me.profile.coins)} coins</span>
                {me.globalConfig?.simulatedOnlineEnabled !== false ? (
                  <LiveOnlineDrawerBadge />
                ) : null}
              </SheetDescription>
            </SheetHeader>
            <div className="mt-3">
              <SideShortcutLinks
                activeTab={activeTab}
                isAdmin={me.isAdmin}
                isZioAccess={me.isZioAccess}
                hasStudioAccess={me.hasStudioAccess}
                customSystems={customSystems}
                onSelectTab={setActiveTab}
                onOpenCode={() => setQuickCodeOpen(true)}
                onNavigate={() => setDrawerOpen(false)}
              />
            </div>
          </SheetContent>
        </Sheet>

        <div
          aria-label="Atalhos rápidos"
          className="flex flex-1 items-center gap-1.5 overflow-x-auto [scrollbar-width:none] px-1 pr-6 whitespace-nowrap"
        >
          <Link
            to="/live"
            onClick={() => setActiveTab("/live")}
            className={
              liveState.isLive
                ? "live-pulse-badge inline-flex shrink-0 items-center gap-1 rounded-lg border border-destructive/70 bg-destructive px-2.5 py-1.5 text-xs font-bold text-destructive-foreground"
                : activeTab === "/live"
                  ? "inline-flex shrink-0 items-center gap-1 rounded-lg border border-primary/70 bg-primary/15 px-2.5 py-1.5 text-xs font-semibold text-primary"
                  : "inline-flex shrink-0 items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-semibold text-foreground"
            }
          >
            <Radio className="size-3.5" /> {liveState.isLive ? "AO VIVO" : "Live"}
          </Link>
          <Link
            to="/perfil"
            onClick={() => setActiveTab("/perfil")}
            className={
              activeTab === "/perfil"
                ? "inline-flex shrink-0 items-center gap-1 rounded-lg border border-primary/70 bg-primary/15 px-2.5 py-1.5 text-xs font-semibold text-primary"
                : "inline-flex shrink-0 items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-semibold text-foreground"
            }
          >
            <User className="size-3.5 text-primary" /> Perfil
          </Link>
          <Link
            to="/militares"
            search={{ q: "" }}
            onClick={() => setActiveTab("/militares")}
            className={
              activeTab.startsWith("/militares")
                ? "inline-flex shrink-0 items-center gap-1 rounded-lg border border-primary/70 bg-primary/15 px-2.5 py-1.5 text-xs font-semibold text-primary"
                : "inline-flex shrink-0 items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-semibold text-foreground"
            }
          >
            <Users className="size-3.5 text-primary" /> Militares
          </Link>
          <Link
            to="/missoes"
            onClick={() => setActiveTab("/missoes")}
            className={
              activeTab === "/missoes"
                ? "inline-flex shrink-0 items-center gap-1 rounded-lg border border-primary/70 bg-primary/15 px-2.5 py-1.5 text-xs font-semibold text-primary"
                : "inline-flex shrink-0 items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-semibold text-foreground"
            }
          >
            <Target className="size-3.5 text-primary" /> Missões
          </Link>
          <Link
            to="/operacoes"
            search={{ tab: "treinos" }}
            onClick={() => setActiveTab("/operacoes")}
            className={
              activeTab === "/operacoes"
                ? "inline-flex shrink-0 items-center gap-1 rounded-lg border border-primary/70 bg-primary/15 px-2.5 py-1.5 text-xs font-semibold text-primary"
                : "inline-flex shrink-0 items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-semibold text-foreground"
            }
          >
            <Crosshair className="size-3.5 text-primary" /> Treinos
          </Link>
          <Link
            to="/loja"
            search={{ tab: "limitada" }}
            onClick={() => setActiveTab("/loja")}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-500/45 bg-amber-500/10 px-2.5 py-1.5 text-xs font-bold text-amber-300"
          >
            <Flame className="size-3.5 text-amber-400" /> Limitada
          </Link>
          <Link
            to="/inventario"
            onClick={() => setActiveTab("/inventario")}
            className={
              activeTab === "/inventario"
                ? "inline-flex shrink-0 items-center gap-1 rounded-lg border border-primary/70 bg-primary/15 px-2.5 py-1.5 text-xs font-semibold text-primary"
                : "inline-flex shrink-0 items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-semibold text-foreground"
            }
          >
            <Backpack className="size-3.5 text-primary" /> Inventário
          </Link>
          {customSystems.map((sys) => {
            const SysIcon = CUSTOM_SYSTEM_ICONS[sys.iconName] ?? Flame;
            const sysPath = `/sistema/${sys.slug}`;
            return (
              <Link
                key={sys.id}
                to="/sistema/$slug"
                params={{ slug: sys.slug }}
                onClick={() => setActiveTab(sysPath)}
                className={
                  activeTab === sysPath
                    ? "inline-flex shrink-0 items-center gap-1 rounded-lg border border-primary/70 bg-primary/15 px-2.5 py-1.5 text-xs font-semibold text-primary"
                    : "inline-flex shrink-0 items-center gap-1 rounded-lg border border-primary/35 bg-card px-2.5 py-1.5 text-xs font-semibold text-foreground"
                }
              >
                <SysIcon className="size-3.5 text-primary" /> {sys.shortTitle}
              </Link>
            );
          })}
          {me.hasStudioAccess ? (
            <Link
              to="/estudio"
              onClick={() => setActiveTab("/estudio")}
              className={
                activeTab === "/estudio"
                  ? "inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-400 bg-primary px-2.5 py-1.5 text-xs font-bold text-primary-foreground"
                  : "inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-400/50 bg-amber-400/12 px-2.5 py-1.5 text-xs font-bold text-amber-300"
              }
            >
              <Palette className="size-3.5" /> Construtor
            </Link>
          ) : null}
          <Link
            to="/ranking"
            onClick={() => setActiveTab("/ranking")}
            className={
              activeTab === "/ranking"
                ? "inline-flex shrink-0 items-center gap-1 rounded-lg border border-primary/70 bg-primary/15 px-2.5 py-1.5 text-xs font-bold text-primary"
                : "inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-400/45 bg-amber-400/10 px-2.5 py-1.5 text-xs font-bold text-amber-300"
            }
          >
            <Trophy className="size-3.5 text-amber-400" /> Ranking
          </Link>
          <button
            type="button"
            onClick={() => setQuickCodeOpen(true)}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-primary/45 bg-primary/10 px-2.5 py-1.5 text-xs font-semibold text-primary"
          >
            <Ticket className="size-3.5" /> Códigos
          </button>
        </div>
        <NotificationsBellButton />
      </header>

      <div className="md:grid md:grid-cols-[224px_minmax(0,1fr)] md:items-start md:gap-5 md:px-4 md:pt-4">
        {/* Barra Lateral de Atalhos Rápidos no Painel Principal (Desktop/Tablet) */}
        <aside
          aria-label="Barra lateral de atalhos rápidos"
          className="hidden md:sticky md:top-4 md:block rounded-xl border border-border bg-card/95 p-3"
        >
          <div className="mb-3 flex items-center justify-between gap-2 border-b border-border pb-3">
            <div className="flex min-w-0 items-center gap-2">
              <BrandMark className="size-8 shrink-0" />
              <div className="min-w-0">
                <p className="truncate font-display text-sm font-bold uppercase tracking-wider text-primary">
                  EB Perfil
                </p>
                <p className="flex items-center gap-1 truncate text-[0.7rem] text-muted-foreground">
                  <span className="truncate">@{me.profile.nick}</span>
                  {isCreatorIdentity(me.profile.roblox_id, me.profile.nick, me.profile.rank) ? (
                    <CreatorVerifiedBadge compact />
                  ) : null}
                </p>
              </div>
            </div>
            <NotificationsBellButton className="size-9" />
          </div>

          <SideShortcutLinks
            activeTab={activeTab}
            isAdmin={me.isAdmin}
            isZioAccess={me.isZioAccess}
            hasStudioAccess={me.hasStudioAccess}
            customSystems={customSystems}
            onSelectTab={setActiveTab}
            onOpenCode={() => setQuickCodeOpen(true)}
          />

          <div className="mt-3 rounded-lg border border-primary/30 bg-background/70 px-3 py-2 text-xs">
            <p className="text-[0.65rem] uppercase tracking-wider text-muted-foreground">
              Saldo Emperor
            </p>
            <p className="mt-0.5 flex items-center gap-1.5 font-display text-base font-bold text-primary">
              <Coins className="size-4" />
              {formatCompactCoins(me.profile.coins)}
            </p>
            {me.globalConfig?.simulatedOnlineEnabled !== false ? <LiveOnlineSidebarText /> : null}
          </div>
        </aside>

        <div className="min-w-0">
          {/* Banner animado de NOVO PRESENTE RECEBIDO! */}
          <LiveGiftBanner />
          {/* Anúncio Global enviado por Zio Company / Sub-Creator / Creator */}
          {activeAnnouncement ? (
            <div
              role="status"
              className="mx-4 mt-3 flex items-start justify-between gap-3 rounded-xl border border-primary/60 bg-primary/15 px-4 py-3 text-sm md:mx-0 md:mt-0 md:mb-3"
            >
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 font-display text-sm font-bold uppercase tracking-wider text-primary">
                  <Megaphone className="size-4 shrink-0" />
                  {activeAnnouncement.title}
                  <span className="inline-flex items-center gap-1 rounded bg-primary/20 px-1.5 py-0.5 text-[0.62rem]">
                    @{activeAnnouncement.authorNick}
                    {isCreatorIdentity(null, activeAnnouncement.authorNick) ? (
                      <CreatorVerifiedBadge compact />
                    ) : null}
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
              className="mx-4 mt-2 flex items-start justify-between gap-3 rounded-xl border border-destructive/60 bg-destructive/15 px-4 py-2.5 text-xs md:mx-0 md:mt-0 md:mb-3"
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

          <main className="px-4 pt-4 pb-[calc(6rem+env(safe-area-inset-bottom))] md:px-0 md:pt-0">
            <ErrorBoundary moduleName="Painel Principal / Abas">
              <Suspense fallback={<TabSkeleton />}>
                <div key={currentPath} className="tab-enter-anim">
                  <Outlet />
                </div>
              </Suspense>
            </ErrorBoundary>
          </main>
        </div>
      </div>

      <QuickCodeModal open={quickCodeOpen} onOpenChange={setQuickCodeOpen} userId={me.id} />

      <nav
        aria-label="Navegação principal"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card pb-[env(safe-area-inset-bottom)]"
      >
        <ul className="mx-auto flex max-w-lg overflow-x-auto [scrollbar-width:none] px-2 pr-6 whitespace-nowrap md:max-w-5xl lg:max-w-6xl">
          {tabs.map(({ to, label, icon: Icon }) => {
            const isTabActive =
              activeTab === to || (to !== "/painel" && activeTab.startsWith(`${to}/`));
            return (
              <li key={to} className="min-w-17 flex-1 shrink-0">
                <Link
                  to={to}
                  onClick={() => setActiveTab(to)}
                  className={
                    isTabActive
                      ? "flex h-16 flex-col items-center justify-center gap-1 px-2 text-[0.65rem] font-semibold whitespace-nowrap text-primary"
                      : "flex h-16 flex-col items-center justify-center gap-1 px-2 text-[0.65rem] font-medium whitespace-nowrap text-muted-foreground hover:text-foreground"
                  }
                >
                  <Icon className="size-5" />
                  <span>{label}</span>
                </Link>
              </li>
            );
          })}
          {customSystems.map((sys) => {
            const SysIcon = CUSTOM_SYSTEM_ICONS[sys.iconName] ?? Flame;
            const sysPath = `/sistema/${sys.slug}`;
            const isTabActive = activeTab === sysPath;
            return (
              <li key={sys.id} className="min-w-17 flex-1 shrink-0">
                <Link
                  to="/sistema/$slug"
                  params={{ slug: sys.slug }}
                  onClick={() => setActiveTab(sysPath)}
                  className={
                    isTabActive
                      ? "flex h-16 flex-col items-center justify-center gap-1 px-2 text-[0.65rem] font-semibold whitespace-nowrap text-primary"
                      : "flex h-16 flex-col items-center justify-center gap-1 px-2 text-[0.65rem] font-medium whitespace-nowrap text-muted-foreground hover:text-foreground"
                  }
                >
                  <SysIcon className="size-5" />
                  <span>{sys.shortTitle}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}

function QuickCodeModal({
  open,
  onOpenChange,
  userId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: string;
}) {
  const [code, setCode] = useState("");
  const redeem = useAction(
    async () => {
      if (code.trim().length < 3) throw new Error("Digite o código promocional.");
      const liveReward = await tryRedeemLiveGiftCode(code, userId);
      if (liveReward) {
        return { kind: "live_gift" as const, liveReward };
      }
      const { data, error } = await supabase.rpc("redeem_code", { _code: code });
      if (error) throw actionError(error, "Não foi possível resgatar o código.");
      return { kind: "promo" as const, promo: redeemResult.parse(data) };
    },
    {
      refresh: ["me", "admin"],
      success: (res) => {
        if (res.kind === "live_gift") {
          return `${res.liveReward.giftEmoji} Código ${res.liveReward.code} resgatado! +${formatCompactCoins(res.liveReward.coins)} coins e itens entregues!`;
        }
        return res.promo.kind === "coins"
          ? `Código resgatado: +${formatCompactCoins(res.promo.coins)} Emperor Coins!`
          : "Código resgatado: seu CDP foi zerado!";
      },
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
