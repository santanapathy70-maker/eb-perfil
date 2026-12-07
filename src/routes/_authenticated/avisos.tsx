import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useState, type ChangeEvent, type FormEvent } from "react";
import { ArrowRight, Crosshair, ImagePlus, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { avisosQuery, meQuery } from "@/lib/queries";
import { avisoPhoto, canPostAvisos, compressPhoto } from "@/lib/avisos";
import { formatDateTime } from "@/lib/format";
import { useAction } from "@/hooks/use-action";
import { PageHeader } from "@/components/brand";
import { EmptyState, RouteError, RouteNotFound } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export const Route = createFileRoute("/_authenticated/avisos")({
  head: () => ({
    meta: [
      { title: "Updates — EB Perfil" },
      {
        name: "description",
        content: "Novidades, atualizações e comunicados oficiais do EB Emperor.",
      },
      { property: "og:title", content: "Updates — EB Perfil" },
      {
        property: "og:description",
        content: "Novidades, atualizações e comunicados oficiais do EB Emperor.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(avisosQuery),
  component: UpdatesPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function UpdatesPage() {
  const { data: me } = useSuspenseQuery(meQuery);
  const { data: avisos } = useSuspenseQuery(avisosQuery);
  const [creating, setCreating] = useState(false);
  const canPost = canPostAvisos({ isAdmin: me.isAdmin, robloxId: me.profile.roblox_id });

  const remove = useAction(
    async (id: string) => {
      const { error } = await supabase.from("avisos_eb").delete().eq("id", id);
      if (error) throw new Error("Não foi possível excluir o update.");
    },
    { refresh: ["avisos"], success: () => "Update excluído" },
  );

  // Updates ficam 100% separados da aba Treinos & TAF.
  const updates = avisos.filter((a) => a.categoria === "updates");

  return (
    <>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <PageHeader
          title="📢 Updates"
          subtitle="Novidades, comunicados oficiais e galeria do EB Emperor."
        />
        {canPost ? (
          <Button
            size="sm"
            variant={creating ? "outline" : "default"}
            onClick={() => setCreating((open) => !open)}
          >
            {creating ? <X /> : <Plus />} {creating ? "Fechar" : "Novo Update"}
          </Button>
        ) : null}
      </div>

      <Link
        to="/operacoes"
        className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-primary/35 bg-primary/10 px-3.5 py-2.5 text-xs font-semibold text-primary transition-colors hover:bg-primary/15"
      >
        <span className="flex items-center gap-2">
          <Crosshair className="size-4 shrink-0" />
          Procurando Cronogramas, Treinos ou TAF? Acesse a aba dedicada Treinos & TAF.
        </span>
        <ArrowRight className="size-4 shrink-0" />
      </Link>

      {canPost && creating ? (
        <NewUpdateForm authorNick={me.profile.nick} onDone={() => setCreating(false)} />
      ) : null}

      {updates.length === 0 ? (
        <div className="mt-4">
          <EmptyState>Nenhum update publicado ainda.</EmptyState>
        </div>
      ) : (
        <ul className="mt-4 space-y-3 animate-cascade">
          {updates.map((a) => {
            const photo = avisoPhoto(a.dados);
            return (
              <li key={a.id} className="rounded-xl border border-border bg-card p-4">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
                  <h2 className="font-display text-xl font-bold leading-tight tracking-wide break-words">
                    {a.titulo}
                  </h2>
                  {canPost ? (
                    <Button
                      size="icon"
                      variant="ghost"
                      className="-mt-1 -mr-2"
                      aria-label={`Excluir o update ${a.titulo}`}
                      disabled={remove.isPending}
                      onClick={() => {
                        if (window.confirm(`Excluir o update "${a.titulo}"?`)) remove.mutate(a.id);
                      }}
                    >
                      <Trash2 />
                    </Button>
                  ) : null}
                </div>
                {photo ? (
                  <img
                    src={photo}
                    alt={`Imagem do update ${a.titulo}`}
                    className="mt-3 max-h-72 w-full rounded-lg border border-border object-cover"
                  />
                ) : null}
                <p className="mt-2.5 text-sm whitespace-pre-wrap break-words">{a.mensagem}</p>
                <p className="mt-3 truncate text-xs text-muted-foreground">
                  {formatDateTime(a.criado_em)} · por @{a.autor_nick}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

function NewUpdateForm({ authorNick, onDone }: { authorNick: string; onDone: () => void }) {
  const [titulo, setTitulo] = useState("");
  const [mensagem, setMensagem] = useState("");
  const [foto, setFoto] = useState<string | null>(null);
  const [readingPhoto, setReadingPhoto] = useState(false);

  const publish = useAction(
    async () => {
      const { error } = await supabase.from("avisos_eb").insert({
        titulo: titulo.trim(),
        mensagem: mensagem.trim(),
        categoria: "updates",
        autor_nick: authorNick,
        dados: foto ? { foto } : {},
      });
      if (error) throw new Error("Não foi possível publicar o update.");
      onDone();
    },
    { refresh: ["avisos"], success: () => "Update publicado com sucesso!" },
  );

  async function onPickPhoto(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setReadingPhoto(true);
    try {
      const compressed = await compressPhoto(file);
      setFoto(compressed);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao processar a foto.");
    } finally {
      setReadingPhoto(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    publish.mutate(undefined);
  }

  return (
    <form
      onSubmit={submit}
      className="mb-4 space-y-3 rounded-xl border border-primary/40 bg-card p-4"
    >
      <div>
        <label htmlFor="update-titulo" className="text-sm text-muted-foreground">
          Título do Update
        </label>
        <Input
          id="update-titulo"
          className="mt-1.5"
          placeholder="Ex.: Nova atualização de fardas e sistema de patentes"
          maxLength={80}
          required
          value={titulo}
          onChange={(e) => setTitulo(e.target.value)}
        />
      </div>
      <div>
        <label htmlFor="update-mensagem" className="text-sm text-muted-foreground">
          Novidades & Detalhes
        </label>
        <Textarea
          id="update-mensagem"
          className="mt-1.5 min-h-28"
          maxLength={2000}
          required
          value={mensagem}
          onChange={(e) => setMensagem(e.target.value)}
        />
      </div>
      <div>
        <span className="text-sm text-muted-foreground">Foto / Captura de tela (opcional)</span>
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-secondary px-3 py-2 text-xs font-semibold text-foreground hover:border-primary/60">
            <ImagePlus className="size-4 text-primary" />
            <span>{readingPhoto ? "Processando…" : foto ? "Trocar foto" : "Anexar foto"}</span>
            <input type="file" accept="image/*" className="sr-only" onChange={onPickPhoto} />
          </label>
          {foto ? (
            <Button type="button" size="sm" variant="ghost" onClick={() => setFoto(null)}>
              <X className="size-4" /> Remover foto
            </Button>
          ) : null}
        </div>
        {foto ? (
          <img
            src={foto}
            alt="Prévia da foto do update"
            className="mt-2 max-h-48 w-full rounded-lg border border-border object-cover"
          />
        ) : null}
      </div>
      <Button
        type="submit"
        className="btn-glow w-full font-semibold"
        disabled={publish.isPending || readingPhoto || !titulo.trim() || !mensagem.trim()}
      >
        {publish.isPending ? "Publicando…" : "Publicar Update"}
      </Button>
    </form>
  );
}
