import { useState } from "react";
import { ArrowRight, Image as ImageIcon } from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import type { Promotion } from "@/lib/queries";
import { formatDate } from "@/lib/format";
import { DivisionBadge } from "@/components/division-badge";
import { CreatorVerifiedBadge, isCreatorIdentity } from "@/components/member-avatar";
import { LoadMoreBar } from "@/components/load-more-bar";
import { DEFAULT_LIST_PAGE_SIZE } from "@/lib/performance";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

// Ações entregues pela Loja VIP ou pela Roleta não têm foto de prova.
const STORE_PROOF = "loja";

export function PromotionList({ promotions }: { promotions: Promotion[] }) {
  const [proof, setProof] = useState<{ url: string; nick: string } | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(DEFAULT_LIST_PAGE_SIZE);
  const shownPromotions = promotions.slice(0, visibleCount);

  async function openProof(p: Promotion) {
    setLoadingId(p.id);
    const { data, error } = await supabase.storage
      .from("provas")
      .createSignedUrl(p.proof_path, 300);
    setLoadingId(null);
    if (error || !data) {
      toast.error("Não foi possível abrir a foto de prova.");
      return;
    }
    setProof({ url: data.signedUrl, nick: p.player_nick });
  }

  return (
    <>
      <ul className="space-y-3">
        {shownPromotions.map((p) => (
          <li key={p.id} className="rounded-xl border border-border bg-card p-4">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3">
              <p className="flex items-center gap-1.5 truncate font-display text-xl font-bold tracking-wide">
                <span className="truncate">{p.player_nick}</span>
                {isCreatorIdentity(null, p.player_nick) ? <CreatorVerifiedBadge compact /> : null}
              </p>
              <time className="shrink-0 text-xs text-muted-foreground" dateTime={p.created_at}>
                {formatDate(p.created_at)}
              </time>
            </div>
            {p.kind === "division" ? (
              <p className="mt-1 flex flex-wrap items-center gap-1.5 text-sm">
                <span className="text-muted-foreground">Divisão:</span>
                {p.player_id ? (
                  <>
                    <DivisionBadge code={p.old_division} />
                    <ArrowRight className="size-3.5 text-muted-foreground" />
                  </>
                ) : null}
                <DivisionBadge code={p.new_division} />
              </p>
            ) : (
              <p className="mt-1 flex flex-wrap items-center gap-1.5 text-sm">
                {p.old_rank ? (
                  <>
                    <span className="text-muted-foreground">{p.old_rank}</span>
                    <ArrowRight className="size-3.5 text-muted-foreground" />
                  </>
                ) : null}
                <span className="font-semibold text-primary">{p.new_rank}</span>
              </p>
            )}
            <p className="mt-2 text-sm text-muted-foreground">{p.reason}</p>
            <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
              <p className="flex items-center gap-1 truncate text-xs text-muted-foreground">
                <span className="truncate">Registrado por {p.instructor?.nick ?? "instrutor"}</span>
                {isCreatorIdentity(null, p.instructor?.nick) ? (
                  <CreatorVerifiedBadge compact />
                ) : null}
              </p>
              {p.proof_path === STORE_PROOF ? (
                <span className="shrink-0 text-xs font-semibold text-primary">Loja</span>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={loadingId === p.id}
                  onClick={() => void openProof(p)}
                >
                  <ImageIcon /> Ver prova
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
      <LoadMoreBar
        shownCount={shownPromotions.length}
        totalCount={promotions.length}
        itemLabel="registros"
        onLoadMore={() => setVisibleCount((c) => c + DEFAULT_LIST_PAGE_SIZE)}
      />

      <Dialog open={proof !== null} onOpenChange={(o) => !o && setProof(null)}>
        <DialogContent className="max-w-[calc(100vw-2rem)] rounded-xl sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl uppercase tracking-wide">
              Foto de prova
            </DialogTitle>
            <DialogDescription>Registro de {proof?.nick}</DialogDescription>
          </DialogHeader>
          {proof ? (
            <img
              src={proof.url}
              alt={`Print que comprova o registro de ${proof.nick}`}
              loading="lazy"
              decoding="async"
              className="max-h-[70dvh] w-full rounded-lg object-contain"
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
