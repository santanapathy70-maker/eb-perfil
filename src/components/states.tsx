import { useEffect, useRef, useState } from "react";
import { useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { clearVerifiedSession } from "@/lib/auth-storage";

function isSessionExpiredError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? "");
  return /sess[aã]o expirada|not authenticated|jwt|refresh_token/i.test(msg);
}

/**
 * Componente resiliente de recuperação de rota: tenta auto-recuperar 1x, redireciona se a sessão expirou
 * e nunca entra em loop infinito ou tela branca permanente.
 */
export function RouteError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  const attemptedAutoResetRef = useRef(false);
  const [showFallback, setShowFallback] = useState(false);

  useEffect(() => {
    if (isSessionExpiredError(error)) {
      clearVerifiedSession();
      void router.navigate({ to: "/auth", replace: true });
      return;
    }

    if (!attemptedAutoResetRef.current) {
      attemptedAutoResetRef.current = true;
      try {
        void router.invalidate();
        reset();
      } catch {
        setShowFallback(true);
      }
      const timer = window.setTimeout(() => setShowFallback(true), 450);
      return () => window.clearTimeout(timer);
    }

    setShowFallback(true);
    return undefined;
  }, [error, router, reset]);

  if (!showFallback) return null;

  return (
    <div className="mx-auto my-8 max-w-md rounded-xl border border-border bg-card p-6 text-center">
      <h2 className="font-display text-xl font-bold uppercase tracking-wide text-foreground">
        Não foi possível abrir esta tela
      </h2>
      <p className="mt-2 text-xs text-muted-foreground">
        {error instanceof Error && error.message
          ? error.message
          : "Ocorreu uma falha temporária ao carregar os dados."}
      </p>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        <button
          type="button"
          onClick={() => {
            void router.invalidate();
            reset();
          }}
          className="inline-flex min-h-10 items-center justify-center rounded-md bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
        >
          Tentar de novo
        </button>
        <button
          type="button"
          onClick={() => {
            void router.navigate({ to: "/painel", replace: true });
          }}
          className="inline-flex min-h-10 items-center justify-center rounded-md border border-border bg-background px-4 py-2 text-xs font-semibold text-foreground hover:bg-accent"
        >
          Voltar ao Painel
        </button>
      </div>
    </div>
  );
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

/**
 * Esqueleto leve em CSS puro (zero backdrop-filter, zero re-renderização, zero bloqueio).
 */
export function TabSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3 py-2" aria-busy="true" aria-label="Carregando conteúdo">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="rounded-xl border border-border/60 bg-card/70 p-4 space-y-2.5">
          <div className="h-4 w-2/5 rounded bg-muted/50" />
          <div className="h-3 w-4/5 rounded bg-muted/35" />
          <div className="h-3 w-1/3 rounded bg-muted/30" />
        </div>
      ))}
    </div>
  );
}
