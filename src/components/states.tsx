import { useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";

export function RouteError({ reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <div className="rounded-xl border border-border/80 bg-card p-6 text-center shadow-lg">
      <h2 className="font-display text-xl font-bold uppercase text-primary">
        ⚡ Conexão Sincronizando
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Carregando dados em cache local instantâneo do EB Emperor...
      </p>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        <Button
          className="btn-glow font-bold"
          onClick={() => {
            void router.invalidate();
            reset();
          }}
        >
          Recarregar Conexão
        </Button>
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
