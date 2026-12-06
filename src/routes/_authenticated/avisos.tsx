import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Plus, Trash2, X } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { avisosQuery, meQuery } from "@/lib/queries";
import { AVISO_CATEGORIES, canPostAvisos, isAvisoCategory, type AvisoCategory } from "@/lib/avisos";
import { formatDateTime } from "@/lib/format";
import { useAction } from "@/hooks/use-action";
import { PageHeader } from "@/components/brand";
import { EmptyState, RouteError, RouteNotFound } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/avisos")({
  validateSearch: (search: Record<string, unknown>): { cat: AvisoCategory } => ({
    cat: isAvisoCategory(search["cat"]) ? search["cat"] : "updates",
  }),
  head: () => ({
    meta: [
      { title: "Updates & TAF — EB Perfil" },
      { name: "description", content: "Avisos, novidades e treinos TAF do EB Emperor." },
      { property: "og:title", content: "Updates & TAF — EB Perfil" },
      { property: "og:description", content: "Avisos, novidades e treinos TAF do EB Emperor." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(avisosQuery),
  component: AvisosPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function AvisosPage() {
  const { data: me } = useSuspenseQuery(meQuery);
  const { data: avisos } = useSuspenseQuery(avisosQuery);
  const { cat } = Route.useSearch();
  const [creating, setCreating] = useState(false);
  const canPost = canPostAvisos({ isAdmin: me.isAdmin, robloxId: me.profile.roblox_id });

  const remove = useAction(
    async (id: string) => {
      const { error } = await supabase.from("avisos_eb").delete().eq("id", id);
      if (error) throw new Error("Não foi possível excluir o aviso.");
    },
    { refresh: ["avisos"], success: () => "Aviso excluído" },
  );

  const shown = avisos.filter((a) => a.categoria === cat);

  return (
    <>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <PageHeader title="Updates & TAF" />
        {canPost ? (
          <Button
            size="sm"
            variant={creating ? "outline" : "default"}
            onClick={() => setCreating((open) => !open)}
          >
            {creating ? <X /> : <Plus />} {creating ? "Fechar" : "Novo Aviso"}
          </Button>
        ) : null}
      </div>

      {canPost && creating ? (
        <NewAvisoForm
          key={cat}
          category={cat}
          authorNick={me.profile.nick}
          onDone={() => setCreating(false)}
        />
      ) : null}

      <nav aria-label="Categoria dos avisos" className="grid grid-cols-2 gap-2">
        {AVISO_CATEGORIES.map((c) => (
          <Link
            key={c.id}
            to="/avisos"
            search={{ cat: c.id }}
            replace
            aria-current={c.id === cat ? "page" : undefined}
            className={cn(
              "rounded-lg border px-3 py-2.5 text-center text-sm font-semibold transition-colors",
              c.id === cat
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-muted-foreground",
            )}
          >
            {c.label}
          </Link>
        ))}
      </nav>

      {shown.length === 0 ? (
        <div className="mt-4">
          <EmptyState>Nenhum aviso publicado aqui ainda.</EmptyState>
        </div>
      ) : (
        <ul className="mt-4 space-y-3">
          {shown.map((a) => (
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
                    aria-label={`Excluir o aviso ${a.titulo}`}
                    disabled={remove.isPending}
                    onClick={() => {
                      if (window.confirm(`Excluir o aviso "${a.titulo}"?`)) remove.mutate(a.id);
                    }}
                  >
                    <Trash2 />
                  </Button>
                ) : null}
              </div>
              <p className="mt-2 text-sm whitespace-pre-wrap break-words">{a.mensagem}</p>
              <p className="mt-3 truncate text-xs text-muted-foreground">
                {formatDateTime(a.criado_em)} · por @{a.autor_nick}
              </p>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function NewAvisoForm({
  category,
  authorNick,
  onDone,
}: {
  category: AvisoCategory;
  authorNick: string;
  onDone: () => void;
}) {
  const navigate = Route.useNavigate();
  const [categoria, setCategoria] = useState<AvisoCategory>(category);
  const [titulo, setTitulo] = useState("");
  const [mensagem, setMensagem] = useState("");

  const publish = useAction(
    async () => {
      const { error } = await supabase.from("avisos_eb").insert({
        titulo: titulo.trim(),
        mensagem: mensagem.trim(),
        categoria,
        autor_nick: authorNick,
      });
      if (error) throw new Error("Não foi possível publicar o aviso.");
      await navigate({ to: ".", search: { cat: categoria }, replace: true });
      onDone();
    },
    { refresh: ["avisos"], success: () => "Aviso publicado" },
  );

  function submit(event: FormEvent) {
    event.preventDefault();
    publish.mutate(undefined);
  }

  return (
    <form onSubmit={submit} className="mb-4 space-y-3 rounded-xl border border-border bg-card p-4">
      <fieldset>
        <legend className="text-sm text-muted-foreground">Publicar em</legend>
        <div className="mt-1.5 grid grid-cols-2 gap-2">
          {AVISO_CATEGORIES.map((c) => (
            <Button
              key={c.id}
              type="button"
              size="sm"
              variant={c.id === categoria ? "default" : "outline"}
              aria-pressed={c.id === categoria}
              onClick={() => setCategoria(c.id)}
            >
              {c.label}
            </Button>
          ))}
        </div>
      </fieldset>
      <div>
        <label htmlFor="aviso-titulo" className="text-sm text-muted-foreground">
          Título
        </label>
        <Input
          id="aviso-titulo"
          className="mt-1.5"
          maxLength={80}
          required
          value={titulo}
          onChange={(e) => setTitulo(e.target.value)}
        />
      </div>
      <div>
        <label htmlFor="aviso-mensagem" className="text-sm text-muted-foreground">
          Mensagem
        </label>
        <Textarea
          id="aviso-mensagem"
          className="mt-1.5 min-h-28"
          maxLength={2000}
          required
          value={mensagem}
          onChange={(e) => setMensagem(e.target.value)}
        />
      </div>
      <Button
        type="submit"
        className="w-full"
        disabled={publish.isPending || !titulo.trim() || !mensagem.trim()}
      >
        Publicar
      </Button>
    </form>
  );
}
