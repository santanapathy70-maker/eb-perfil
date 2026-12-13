import { createFileRoute, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { readVerifiedSession } from "@/lib/auth-storage";

// "/" encaminha direto para o Painel se já verificado, ou para o login em /auth.
export const Route = createFileRoute("/")({
  ssr: false,
  beforeLoad: async () => {
    if (readVerifiedSession()) {
      throw redirect({ to: "/painel", replace: true });
    }
    const { data } = await supabase.auth.getUser();
    if (data.user) {
      throw redirect({ to: "/painel", replace: true });
    }
    throw redirect({ to: "/auth", replace: true });
  },
});
