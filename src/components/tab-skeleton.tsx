/** Esqueleto cinza ultra-leve exibido imediatamente (0ms) enquanto os dados carregam em segundo plano. */
export function TabSkeleton({ cards = 4 }: { cards?: number }) {
  return (
    <div aria-busy="true" aria-label="Carregando conteúdo" className="space-y-4">
      <div className="space-y-2">
        <div className="h-7 w-44 rounded-lg bg-muted/70" />
        <div className="h-4 w-72 max-w-full rounded bg-muted/50" />
      </div>
      <div className="rounded-xl border border-border bg-card p-4 space-y-3">
        <div className="flex items-center gap-3">
          <div className="size-14 shrink-0 rounded-xl bg-muted/70" />
          <div className="flex-1 space-y-2">
            <div className="h-4 w-40 rounded bg-muted/70" />
            <div className="h-3 w-28 rounded bg-muted/50" />
          </div>
        </div>
        <div className="h-3 w-full rounded bg-muted/45" />
      </div>
      <div className="grid gap-2.5 sm:grid-cols-2">
        {Array.from({ length: cards }).map((_, idx) => (
          <div key={idx} className="rounded-xl border border-border bg-card p-3.5 space-y-2.5">
            <div className="flex items-center gap-3">
              <div className="size-11 shrink-0 rounded-lg bg-muted/70" />
              <div className="flex-1 space-y-1.5">
                <div className="h-3.5 w-32 rounded bg-muted/70" />
                <div className="h-3 w-20 rounded bg-muted/50" />
              </div>
            </div>
            <div className="h-2.5 w-4/5 rounded bg-muted/45" />
          </div>
        ))}
      </div>
    </div>
  );
}
