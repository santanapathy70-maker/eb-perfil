import { createFileRoute, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { clearVerifiedSession } from "@/lib/auth-storage";

// "/" encaminha direto para o Painel se a sessão estiver ativa, ou para o login em /auth.
export const Route = createFileRoute("/")({
  ssr: false,
  beforeLoad: async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    if (sessionData.session?.user) {
      throw redirect({ to: "/painel", replace: true });
    }
    const { data } = await supabase.auth.getUser();
    if (data.user) {
      throw redirect({ to: "/painel", replace: true });
    }
    clearVerifiedSession();
    throw redirect({ to: "/auth", replace: true });
  },
});
