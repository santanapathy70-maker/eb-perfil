import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowLeft, Palette } from "lucide-react";

import { parseExtraData, type PlayerSystemProgress } from "@/lib/app-types";
import { emptySystemProgress } from "@/lib/custom-systems";
import { customSystemsQuery, meQuery, rpcCall } from "@/lib/queries";
import { useAction } from "@/hooks/use-action";
import { PageHeader } from "@/components/brand";
import { CustomSystemInteractiveView } from "@/components/custom-system-view";
import { RouteError, RouteNotFound } from "@/components/states";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/sistema/$slug")({
  head: () => ({
    meta: [
      { title: "Sistema Tático — EB Perfil" },
      {
        name: "description",
        content: "Módulo operacional dinâmico criado no Construtor do EB Perfil.",
      },
      { property: "og:title", content: "Sistema Tático — EB Perfil" },
      { property: "og:type", content: "website" },
    ],
  }),
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(meQuery),
      context.queryClient.ensureQueryData(customSystemsQuery),
    ]),
  component: DynamicSystemPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function DynamicSystemPage() {
  const { slug } = Route.useParams();
  const { data: me } = useSuspenseQuery(meQuery);
  const { data: systems } = useSuspenseQuery(customSystemsQuery);

  const system = systems.find((s) => s.slug === slug) ?? null;

  const extra = parseExtraData(me.profile.extra_data);
  const currentProgress: PlayerSystemProgress = {
    ...emptySystemProgress(),
    ...(system ? extra.system_progress?.[system.slug] : undefined),
  };

  const interact = useAction(
    async (action: "primary" | "secondary") => {
      if (!system) throw new Error("Sistema não encontrado.");
      const prevBadge = currentProgress.unlockedBadge;
      const next = await rpcCall<PlayerSystemProgress>(
        "interact_custom_system",
        { _slug: system.slug, _action: action },
        "Não foi possível registrar a atividade.",
      );
      return {
        action,
        unlockedNow: !prevBadge && next.unlockedBadge,
        badgeName: system.badgeName,
        count: next.count,
      };
    },
    {
      refresh: ["me"],
      success: (res) =>
        res.unlockedNow
          ? `🏅 ${res.badgeName} desbloqueado e adicionado ao seu Perfil!`
          : res.action === "primary"
            ? `✅ Registro salvo! Total atual: ${res.count}.`
            : "✅ Checklist / atividade complementar registrada!",
    },
  );

  if (!system) {
    return (
      <div className="space-y-4">
        <PageHeader title="Sistema não encontrado" />
        <div className="rounded-xl border border-border bg-card p-6 text-center">
          <p className="text-sm text-muted-foreground">
            Esta aba foi removida ou ainda não está publicada globalmente.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Button asChild variant="outline">
              <Link to="/painel">
                <ArrowLeft className="size-4" /> Voltar ao Painel
              </Link>
            </Button>
            {me.hasStudioAccess ? (
              <Button asChild>
                <Link to="/estudio">
                  <Palette className="size-4" /> Abrir Construtor
                </Link>
              </Button>
            ) : null}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <PageHeader
          title={system.title}
          subtitle={`Criado por @${system.createdByNick} · Sincronizado globalmente`}
        />
        {me.hasStudioAccess ? (
          <Button asChild size="sm" variant="outline" className="min-h-10 shrink-0">
            <Link to="/estudio">
              <Palette className="size-4" /> Gerenciar no Construtor
            </Link>
          </Button>
        ) : null}
      </div>

      <CustomSystemInteractiveView
        system={system}
        progress={currentProgress}
        busy={interact.isPending}
        onPrimaryAction={() => interact.mutate("primary")}
        onSecondaryAction={() => interact.mutate("secondary")}
      />
    </div>
  );
}
