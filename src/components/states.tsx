import { useEffect } from "react";
import { useRouter, type ErrorComponentProps } from "@tanstack/react-router";

/**
 * Componente silencioso de auto-recuperação de rota.
 * Nunca renderiza tela de bloqueio, "Conexão sincronizando" ou "Não foi possível carregar".
 */
export function RouteError({ reset }: ErrorComponentProps) {
  const router = useRouter();
  useEffect(() => {
    try {
      void router.invalidate();
      reset();
    } catch {
      // auto-recuperação silenciosa
    }
  }, [router, reset]);
  return null;
}

export function RouteNotFound() {
  return <p className="text-sm text-muted-foreground">Nada encontrado aqui.</p>;
}

export function EmptyState({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
      {children}
    </p>
  );
}
