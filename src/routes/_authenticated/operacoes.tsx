import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { CalendarClock, Check, MapPin, Plus, Trash2, Users } from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { meQuery, trainingsQuery } from "@/lib/queries";
import { formatDateTime } from "@/lib/format";
import { useToggleAttendance } from "@/hooks/use-attendance";
import { PageHeader } from "@/components/brand";
import { EmptyState, RouteError, RouteNotFound } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

export const Route = createFileRoute("/_authenticated/operacoes")({
  head: () => ({
    meta: [
      { title: "Operações — EB Perfil" },
      {
        name: "description",
        content: "Treinos agendados do EB Emperor e confirmação de presença.",
      },
      { property: "og:title", content: "Operações — EB Perfil" },
      {
        property: "og:description",
        content: "Treinos agendados do EB Emperor e confirmação de presença.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(meQuery),
      context.queryClient.ensureQueryData(trainingsQuery),
    ]),
  component: OperacoesPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function OperacoesPage() {
  const { data: me } = useSuspenseQuery(meQuery);
  const { data: trainings } = useSuspenseQuery(trainingsQuery);
  const queryClient = useQueryClient();
  const toggle = useToggleAttendance(me.id);

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("trainings").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["trainings"] });
      toast.success("Treino removido");
    },
    onError: () => toast.error("Não foi possível remover o treino."),
  });

  return (
    <>
      <PageHeader title="Operações" subtitle="Treinos agendados. Confirme sua presença." />

      {me.isInstructor ? <NewTrainingDialog userId={me.id} /> : null}

      {trainings.length === 0 ? (
        <EmptyState>
          Nenhum treino agendado.
          {me.isInstructor ? " Crie o primeiro horário acima." : " Volte mais tarde."}
        </EmptyState>
      ) : (
        <ul className="space-y-3">
          {trainings.map((t) => {
            const confirmed = t.training_attendance.some((a) => a.user_id === me.id);
            const count = t.training_attendance.length;
            return (
              <li key={t.id} className="rounded-xl border border-border bg-card p-4">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                  <h2 className="truncate font-display text-xl font-bold uppercase tracking-wide">
                    {t.title}
                  </h2>
                  {me.isInstructor ? (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Remover treino ${t.title}`}
                      disabled={remove.isPending}
                      onClick={() => remove.mutate(t.id)}
                    >
                      <Trash2 />
                    </Button>
                  ) : null}
                </div>
                <dl className="mt-2 space-y-1 text-sm text-muted-foreground">
                  <div className="flex items-center gap-2">
                    <CalendarClock className="size-4 shrink-0 text-primary" />
                    <dd className="truncate capitalize">{formatDateTime(t.starts_at)}</dd>
                  </div>
                  {t.location ? (
                    <div className="flex items-center gap-2">
                      <MapPin className="size-4 shrink-0 text-primary" />
                      <dd className="truncate">{t.location}</dd>
                    </div>
                  ) : null}
                  <div className="flex items-center gap-2">
                    <Users className="size-4 shrink-0 text-primary" />
                    <dd className="truncate">
                      {count} {count === 1 ? "confirmado" : "confirmados"}
                      {t.profiles ? ` · Instrutor ${t.profiles.nick}` : ""}
                    </dd>
                  </div>
                </dl>
                <Button
                  className="mt-4 w-full font-semibold"
                  variant={confirmed ? "secondary" : "default"}
                  disabled={toggle.isPending}
                  onClick={() => toggle.mutate({ trainingId: t.id, confirmed })}
                >
                  {confirmed ? (
                    <>
                      <Check /> Presença confirmada
                    </>
                  ) : (
                    "Confirmar Presença"
                  )}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

function NewTrainingDialog({ userId }: { userId: string }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [location, setLocation] = useState("");
  const [when, setWhen] = useState("");

  const create = useMutation({
    mutationFn: async () => {
      const startsAt = new Date(when);
      if (title.trim().length < 3) throw new Error("Dê um nome ao treino (mínimo 3 letras).");
      if (Number.isNaN(startsAt.getTime())) throw new Error("Escolha a data e a hora.");
      if (startsAt.getTime() < Date.now()) throw new Error("Escolha um horário no futuro.");
      const { error } = await supabase.from("trainings").insert({
        title: title.trim().slice(0, 80),
        location: location.trim().slice(0, 120),
        starts_at: startsAt.toISOString(),
        created_by: userId,
      });
      if (error) throw new Error("Não foi possível criar o treino.");
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["trainings"] });
      toast.success("Treino agendado");
      setOpen(false);
      setTitle("");
      setLocation("");
      setWhen("");
    },
    onError: (err) => toast.error(err.message),
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    create.mutate();
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="mb-4 w-full font-semibold" size="lg">
          <Plus /> Novo horário de treino
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-[calc(100vw-2rem)] rounded-xl sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl uppercase tracking-wide">
            Novo treino
          </DialogTitle>
          <DialogDescription>Os soldados poderão confirmar presença.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="t-title">Nome do treino</Label>
            <Input
              id="t-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={80}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="t-when">Data e hora</Label>
            <Input
              id="t-when"
              type="datetime-local"
              value={when}
              onChange={(e) => setWhen(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="t-location">Local (opcional)</Label>
            <Input
              id="t-location"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              maxLength={120}
            />
          </div>
          <Button type="submit" className="w-full font-semibold" disabled={create.isPending}>
            {create.isPending ? "Salvando…" : "Agendar treino"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
