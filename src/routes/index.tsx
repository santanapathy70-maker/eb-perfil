import { createFileRoute, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";

// "/" encaminha direto para o Painel se já verificado, ou para o login em /auth.
export const Route = createFileRoute("/")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (data.user) {
      throw redirect({ to: "/painel", replace: true });
    }
    throw redirect({ to: "/auth", replace: true });
  },
});
