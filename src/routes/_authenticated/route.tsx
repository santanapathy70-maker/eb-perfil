import { createFileRoute, Link, Outlet, redirect, useNavigate } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import {
  Ban,
  Bot,
  ChevronsUp,
  Crosshair,
  Landmark,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Megaphone,
  MessageSquare,
  Store,
  User,
  Users,
} from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { clearVerifiedSession } from "@/lib/auth-storage";
import { meQuery } from "@/lib/queries";
import { RouteError } from "@/components/states";
import { Button } from "@/components/ui/button";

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

function AppLayout() {
  const { data: me } = useSuspenseQuery(meQuery);
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  if (me.profile.banned) {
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
            Conta banida
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            @{me.profile.nick}, seu acesso ao EB Perfil foi bloqueado pelo comando. Procure um admin
            do grupo EB Emperor se achar que foi um engano.
          </p>
          <Button variant="outline" className="mt-5 w-full" onClick={() => void signOut()}>
            <LogOut /> Sair da conta
          </Button>
        </div>
      </main>
    );
  }

  const tabs = me.isAdmin ? [...TABS, ADMIN_TAB] : TABS;
  return (
    <div className="mx-auto min-h-dvh w-full max-w-lg md:max-w-3xl lg:max-w-5xl">
      <main className="px-4 pt-6 pb-[calc(6rem+env(safe-area-inset-bottom))] animate-fade-in">
        <Outlet />
      </main>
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
