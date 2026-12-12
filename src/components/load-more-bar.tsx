import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DEFAULT_LIST_PAGE_SIZE } from "@/lib/performance";

export function LoadMoreBar({
  shownCount,
  totalCount,
  step = DEFAULT_LIST_PAGE_SIZE,
  onLoadMore,
  itemLabel = "itens",
}: {
  shownCount: number;
  totalCount: number;
  step?: number;
  onLoadMore: () => void;
  itemLabel?: string;
}) {
  if (totalCount <= shownCount) return null;
  const remaining = totalCount - shownCount;
  const nextBatch = Math.min(step, remaining);

  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card px-3.5 py-2.5 text-xs">
      <span className="text-muted-foreground">
        Exibindo <strong className="text-foreground">{shownCount}</strong> de{" "}
        <strong className="text-foreground">{totalCount}</strong> {itemLabel}
      </span>
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={onLoadMore}
        className="h-8 gap-1 border-primary/40 text-xs font-bold text-primary hover:bg-primary/10"
      >
        <ChevronDown className="size-3.5" />
        Carregar mais {nextBatch}
      </Button>
    </div>
  );
}
