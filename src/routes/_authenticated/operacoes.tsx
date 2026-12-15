import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { memo, useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import {
  Award,
  CalendarClock,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Dumbbell,
  ImagePlus,
  MapPin,
  Plus,
  Trash2,
  Users,
  X,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import {
  avisosQuery,
  membersQuery,
  meQuery,
  rpcCall,
  tafEvaluationsQuery,
  tafSchedulesQuery,
  trainingsQuery,
} from "@/lib/queries";
import { avisoPhoto, canPostAvisos, compressPhoto, TAF_DEFAULT_SCHEDULE } from "@/lib/avisos";
import { parseExtraData, type TafEvaluationResult } from "@/lib/app-types";
import { formatDateTime } from "@/lib/format";
import { DEFAULT_LIST_PAGE_SIZE } from "@/lib/performance";
import { useAction } from "@/hooks/use-action";
import { useToggleAttendance } from "@/hooks/use-attendance";
import { PageHeader } from "@/components/brand";
import { LoadMoreBar } from "@/components/load-more-bar";
import { EmptyState, RouteError, RouteNotFound } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

type OperacoesTab = "treinos" | "cronograma" | "taf" | "avaliacoes";

function isOperacoesTab(v: unknown): v is OperacoesTab {
  return v === "treinos" || v === "cronograma" || v === "taf" || v === "avaliacoes";
}

export const Route = createFileRoute("/_authenticated/operacoes")({
  validateSearch: (search: Record<string, unknown>): { tab?: OperacoesTab } =>
    isOperacoesTab(search["tab"]) ? { tab: search["tab"] } : {},
  head: () => ({
    meta: [
      { title: "Treinos & TAF — EB Perfil" },
      {
        name: "description",
        content: "Treinos agendados, cronogramas, avisos TAF com fotos e avaliações do EB Emperor.",
      },
      { property: "og:title", content: "Treinos & TAF — EB Perfil" },
      {
        property: "og:description",
        content: "Treinos agendados, cronogramas, avisos TAF com fotos e avaliações do EB Emperor.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context }) => {
    void context.queryClient.prefetchQuery(meQuery);
    void context.queryClient.prefetchQuery(trainingsQuery);
    void context.queryClient.prefetchQuery(avisosQuery);
    void context.queryClient.prefetchQuery(tafSchedulesQuery);
    void context.queryClient.prefetchQuery(tafEvaluationsQuery);
    void context.queryClient.prefetchQuery(membersQuery);
  },
  component: TreinosTafPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function TreinosTafPage() {
  const { data: me } = useSuspenseQuery(meQuery);
  const { data: trainings } = useSuspenseQuery(trainingsQuery);
  const { data: avisos } = useSuspenseQuery(avisosQuery);
  const { data: schedules } = useSuspenseQuery(tafSchedulesQuery);
  const { data: evaluations } = useSuspenseQuery(tafEvaluationsQuery);
  const { data: members } = useSuspenseQuery(membersQuery);
  const { tab = "treinos" } = Route.useSearch();
  const [activeTab, setActiveTab] = useState<OperacoesTab>(tab);
  const navigate = Route.useNavigate();

  useEffect(() => {
    setActiveTab(tab);
  }, [tab]);

  const queryClient = useQueryClient();
  const toggle = useToggleAttendance(me.id);
  const canManage = me.isInstructor || me.isAdmin || me.canRegister;
  const canPostTaf = canPostAvisos({ isAdmin: me.isAdmin, robloxId: me.profile.roblox_id });

  const visitedTafAlready = Boolean(parseExtraData(me.profile.extra_data).missions?.visitedTaf);
  useEffect(() => {
    if (visitedTafAlready) return;
    void rpcCall("track_mission_event", { _event: "visit_taf" }).then(() =>
      queryClient.invalidateQueries({ queryKey: ["me"] }),
    );
  }, [visitedTafAlready, queryClient]);

  const removeTraining = useMutation({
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

  const removeTafAviso = useAction(
    async (id: string) => {
      const { error } = await supabase.from("avisos_eb").delete().eq("id", id);
      if (error) throw new Error("Não foi possível excluir o aviso TAF.");
    },
    { refresh: ["avisos"], success: () => "Aviso TAF excluído" },
  );

  const removeSchedule = useAction(
    (id: string) => rpcCall("delete_taf_schedule", { _id: id }, "Erro ao remover cronograma."),
    { refresh: ["taf-schedules"], success: () => "Horário do cronograma removido" },
  );

  const tafAvisos = avisos.filter((a) => a.categoria === "taf");
  const [trainingsLimit, setTrainingsLimit] = useState(DEFAULT_LIST_PAGE_SIZE);
  const [tafLimit, setTafLimit] = useState(DEFAULT_LIST_PAGE_SIZE);
  const [evalsLimit, setEvalsLimit] = useState(DEFAULT_LIST_PAGE_SIZE);
  const visibleTrainings = trainings.slice(0, trainingsLimit);
  const visibleTafAvisos = tafAvisos.slice(0, tafLimit);
  const visibleEvaluations = evaluations.slice(0, evalsLimit);

  const handleRemoveTraining = useCallback(
    (id: string) => {
      removeTraining.mutate(id);
    },
    [removeTraining],
  );
  const handleToggleAttendance = useCallback(
    (trainingId: string, confirmed: boolean) => {
      toggle.mutate({ trainingId, confirmed });
    },
    [toggle],
  );
  const handleRemoveTafAviso = useCallback(
    (id: string) => {
      removeTafAviso.mutate(id);
    },
    [removeTafAviso],
  );

  return (
    <>
      <PageHeader
        title="🪖 Treinos & TAF"
        subtitle="Treinos agendados, cronograma oficial, regras de TAF e avaliações."
      />

      <Tabs
        value={activeTab}
        onValueChange={(next) => {
          if (isOperacoesTab(next)) {
            setActiveTab(next);
            void navigate({ to: ".", search: { tab: next }, replace: true });
          }
        }}
        className="space-y-4"
      >
        <TabsList className="grid w-full grid-cols-4 h-auto gap-1 p-1">
          <TabsTrigger value="treinos" className="text-xs px-1.5 py-2">
            Treinos ({trainings.length})
          </TabsTrigger>
          <TabsTrigger value="cronograma" className="text-xs px-1.5 py-2">
            Cronograma
          </TabsTrigger>
          <TabsTrigger value="taf" className="text-xs px-1.5 py-2">
            TAF ({tafAvisos.length})
          </TabsTrigger>
          <TabsTrigger value="avaliacoes" className="text-xs px-1.5 py-2">
            Avaliações
          </TabsTrigger>
        </TabsList>

        <TabsContent value="treinos" className="space-y-4">
          {activeTab === "treinos" ? (
            <>
              {me.isInstructor || me.isAdmin ? <NewTrainingDialog userId={me.id} /> : null}
              {trainings.length === 0 ? (
                <EmptyState>
                  Nenhum treino agendado no momento.
                  {me.isInstructor || me.isAdmin
                    ? " Crie o primeiro horário acima."
                    : " Volte mais tarde."}
                </EmptyState>
              ) : (
                <>
                  <ul className="space-y-3">
                    {visibleTrainings.map((t) => (
                      <TrainingCard
                        key={t.id}
                        training={t}
                        meId={me.id}
                        canManage={me.isInstructor || me.isAdmin}
                        removePending={removeTraining.isPending}
                        togglePending={toggle.isPending}
                        onRemove={handleRemoveTraining}
                        onToggle={handleToggleAttendance}
                      />
                    ))}
                  </ul>
                  <LoadMoreBar
                    shownCount={visibleTrainings.length}
                    totalCount={trainings.length}
                    step={DEFAULT_LIST_PAGE_SIZE}
                    onLoadMore={() => setTrainingsLimit((c) => c + DEFAULT_LIST_PAGE_SIZE)}
                    itemLabel="treinos"
                  />
                </>
              )}
            </>
          ) : null}
        </TabsContent>

        <TabsContent value="cronograma" className="space-y-4">
          {activeTab === "cronograma" ? (
            <>
              {canManage ? <NewScheduleForm /> : null}
              <section className="space-y-2.5">
                <h2 className="flex items-center gap-2 font-display text-lg font-bold uppercase tracking-wide text-primary">
                  <Clock className="size-4" /> Cronograma & Requisitos do EB
                </h2>
                {schedules.map((s) => (
                  <div
                    key={s.id}
                    className="rounded-xl border border-primary/40 bg-card p-3.5 space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="inline-block rounded bg-primary/15 px-2 py-0.5 text-[0.68rem] font-bold uppercase tracking-wider text-primary">
                          {s.day}
                        </span>
                        <h3 className="mt-1 font-display text-lg font-bold uppercase">{s.title}</h3>
                      </div>
                      {canManage ? (
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label={`Remover ${s.title}`}
                          onClick={() => removeSchedule.mutate(s.id)}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      ) : null}
                    </div>
                    <p className="text-xs text-muted-foreground">{s.requirements}</p>
                    <p className="text-[0.7rem] text-muted-foreground">
                      Responsável: {s.instructor}
                    </p>
                  </div>
                ))}
                {TAF_DEFAULT_SCHEDULE.map((s) => (
                  <div
                    key={s.id}
                    className="rounded-xl border border-border bg-card p-3.5 space-y-1"
                  >
                    <span className="inline-block rounded bg-secondary px-2 py-0.5 text-[0.68rem] font-bold uppercase tracking-wider text-primary">
                      {s.day}
                    </span>
                    <h3 className="font-display text-lg font-bold uppercase">{s.title}</h3>
                    <p className="text-xs text-muted-foreground">{s.requirements}</p>
                    <p className="text-[0.7rem] text-muted-foreground">
                      Responsável: {s.instructor}
                    </p>
                  </div>
                ))}
              </section>
            </>
          ) : null}
        </TabsContent>

        <TabsContent value="taf" className="space-y-4">
          {activeTab === "taf" ? (
            <>
              {canPostTaf ? <NewTafNoticeForm authorNick={me.profile.nick} /> : null}
              {tafAvisos.length === 0 ? (
                <EmptyState>Nenhum aviso específico de TAF publicado ainda.</EmptyState>
              ) : (
                <>
                  <ul className="space-y-3">
                    {visibleTafAvisos.map((a) => (
                      <TafNoticeCard
                        key={a.id}
                        aviso={a}
                        canPostTaf={canPostTaf}
                        removePending={removeTafAviso.isPending}
                        onRemove={handleRemoveTafAviso}
                      />
                    ))}
                  </ul>
                  <LoadMoreBar
                    shownCount={visibleTafAvisos.length}
                    totalCount={tafAvisos.length}
                    step={DEFAULT_LIST_PAGE_SIZE}
                    onLoadMore={() => setTafLimit((c) => c + DEFAULT_LIST_PAGE_SIZE)}
                    itemLabel="avisos TAF"
                  />
                </>
              )}
            </>
          ) : null}
        </TabsContent>

        <TabsContent value="avaliacoes" className="space-y-4">
          {activeTab === "avaliacoes" ? (
            <>
              {canManage ? <NewTafEvaluationForm members={members} /> : null}
              {evaluations.length === 0 ? (
                <EmptyState>
                  Nenhuma avaliação de TAF registrada ainda.
                  {canManage ? " Use o formulário acima para avaliar um militar." : ""}
                </EmptyState>
              ) : (
                <>
                  <ul className="space-y-2.5">
                    {visibleEvaluations.map((ev) => (
                      <TafEvaluationCard key={ev.id} evaluation={ev} />
                    ))}
                  </ul>
                  <LoadMoreBar
                    shownCount={visibleEvaluations.length}
                    totalCount={evaluations.length}
                    step={DEFAULT_LIST_PAGE_SIZE}
                    onLoadMore={() => setEvalsLimit((c) => c + DEFAULT_LIST_PAGE_SIZE)}
                    itemLabel="avaliações"
                  />
                </>
              )}
            </>
          ) : null}
        </TabsContent>
      </Tabs>
    </>
  );
}

const TrainingCard = memo(function TrainingCard({
  training: t,
  meId,
  canManage,
  removePending,
  togglePending,
  onRemove,
  onToggle,
}: {
  training: {
    id: string;
    title: string;
    starts_at: string;
    location: string | null;
    profiles: { nick: string } | null;
    training_attendance: Array<{ user_id: string }>;
  };
  meId: string;
  canManage: boolean;
  removePending: boolean;
  togglePending: boolean;
  onRemove: (id: string) => void;
  onToggle: (trainingId: string, confirmed: boolean) => void;
}) {
  const confirmed = t.training_attendance.some((a) => a.user_id === meId);
  const count = t.training_attendance.length;
  return (
    <li className="rounded-xl border border-border bg-card p-4">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <h2 className="truncate font-display text-xl font-bold uppercase tracking-wide">
          {t.title}
        </h2>
        {canManage ? (
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Remover treino ${t.title}`}
            disabled={removePending}
            onClick={() => onRemove(t.id)}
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
        className="btn-glow mt-4 w-full font-semibold"
        variant={confirmed ? "secondary" : "default"}
        disabled={togglePending}
        onClick={() => onToggle(t.id, confirmed)}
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
});

const TafNoticeCard = memo(function TafNoticeCard({
  aviso: a,
  canPostTaf,
  removePending,
  onRemove,
}: {
  aviso: {
    id: string;
    titulo: string;
    mensagem: string;
    criado_em: string;
    autor_nick: string;
    dados: unknown;
  };
  canPostTaf: boolean;
  removePending: boolean;
  onRemove: (id: string) => void;
}) {
  const photo = avisoPhoto(a.dados);
  return (
    <li className="rounded-xl border border-border bg-card p-4">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
        <h2 className="font-display text-xl font-bold leading-tight tracking-wide break-words">
          {a.titulo}
        </h2>
        {canPostTaf ? (
          <Button
            size="icon"
            variant="ghost"
            aria-label={`Excluir o aviso TAF ${a.titulo}`}
            disabled={removePending}
            onClick={() => onRemove(a.id)}
          >
            <Trash2 />
          </Button>
        ) : null}
      </div>
      {photo ? (
        <img
          src={photo}
          alt={`Imagem TAF ${a.titulo}`}
          loading="lazy"
          decoding="async"
          className="mt-3 max-h-72 w-full rounded-lg border border-border object-cover"
        />
      ) : null}
      <p className="mt-2 text-sm whitespace-pre-wrap break-words">{a.mensagem}</p>
      <p className="mt-3 truncate text-xs text-muted-foreground">
        {formatDateTime(a.criado_em)} · por @{a.autor_nick}
      </p>
    </li>
  );
});

const TafEvaluationCard = memo(function TafEvaluationCard({
  evaluation: ev,
}: {
  evaluation: {
    id: string;
    memberNick: string;
    evaluatorNick: string;
    createdAt: string;
    result: TafEvaluationResult;
    score?: string | null;
    note?: string | null;
  };
}) {
  return (
    <li className="rounded-xl border border-border bg-card p-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-display text-lg font-bold">@{ev.memberNick}</p>
          <p className="text-xs text-muted-foreground">
            Avaliado por @{ev.evaluatorNick} · {formatDateTime(ev.createdAt)}
          </p>
        </div>
        <span
          className={cn(
            "inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold uppercase",
            ev.result === "aprovado"
              ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
              : ev.result === "reprovado"
                ? "border-destructive/50 bg-destructive/15 text-destructive"
                : "border-primary/50 bg-primary/15 text-primary",
          )}
        >
          {ev.result === "aprovado" ? (
            <CheckCircle2 className="size-3.5" />
          ) : ev.result === "reprovado" ? (
            <XCircle className="size-3.5" />
          ) : (
            <ClipboardCheck className="size-3.5" />
          )}
          {ev.result}
        </span>
      </div>
      {ev.score ? (
        <p className="mt-1.5 text-xs font-semibold text-primary">Nota / Desempenho: {ev.score}</p>
      ) : null}
      {ev.note ? <p className="mt-1 text-xs text-muted-foreground">{ev.note}</p> : null}
    </li>
  );
});

function NewScheduleForm() {
  const [open, setOpen] = useState(false);
  const [day, setDay] = useState("");
  const [title, setTitle] = useState("");
  const [requirements, setRequirements] = useState("");

  const save = useAction(
    () =>
      rpcCall(
        "save_taf_schedule",
        {
          _day: day.trim(),
          _title: title.trim(),
          _requirements: requirements.trim(),
        },
        "Não foi possível salvar no cronograma.",
      ),
    {
      refresh: ["taf-schedules"],
      success: () => {
        setOpen(false);
        setDay("");
        setTitle("");
        setRequirements("");
        return "Horário adicionado ao cronograma!";
      },
    },
  );

  if (!open) {
    return (
      <Button className="w-full font-semibold" variant="outline" onClick={() => setOpen(true)}>
        <Plus className="size-4" /> Adicionar Horário ao Cronograma
      </Button>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate(undefined);
      }}
      className="space-y-3 rounded-xl border border-primary/40 bg-card p-4"
    >
      <div className="flex items-center justify-between">
        <p className="font-display text-base font-bold uppercase text-primary">Novo Cronograma</p>
        <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>
          <X className="size-4" />
        </Button>
      </div>
      <Input
        placeholder="Dia e Hora (ex.: Sexta · 19:30)"
        value={day}
        onChange={(e) => setDay(e.target.value)}
        maxLength={60}
        required
      />
      <Input
        placeholder="Título do Treino / TAF"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        maxLength={80}
        required
      />
      <Textarea
        placeholder="Requisitos e instruções aos soldados"
        value={requirements}
        onChange={(e) => setRequirements(e.target.value)}
        maxLength={400}
        required
      />
      <Button type="submit" className="btn-glow w-full font-semibold" disabled={save.isPending}>
        {save.isPending ? "Salvando…" : "Salvar no Cronograma"}
      </Button>
    </form>
  );
}

function NewTafNoticeForm({ authorNick }: { authorNick: string }) {
  const [open, setOpen] = useState(false);
  const [titulo, setTitulo] = useState("");
  const [mensagem, setMensagem] = useState("");
  const [foto, setFoto] = useState<string | null>(null);
  const [readingPhoto, setReadingPhoto] = useState(false);

  const publish = useAction(
    async () => {
      const { error } = await supabase.from("avisos_eb").insert({
        titulo: titulo.trim(),
        mensagem: mensagem.trim(),
        categoria: "taf",
        autor_nick: authorNick,
        dados: foto ? { foto } : {},
      });
      if (error) throw new Error("Não foi possível publicar aviso TAF.");
      setOpen(false);
      setTitulo("");
      setMensagem("");
      setFoto(null);
    },
    { refresh: ["avisos"], success: () => "Aviso TAF publicado!" },
  );

  async function onPickPhoto(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setReadingPhoto(true);
    try {
      setFoto(await compressPhoto(file));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao processar a foto.");
    } finally {
      setReadingPhoto(false);
    }
  }

  if (!open) {
    return (
      <Button className="w-full font-semibold" onClick={() => setOpen(true)}>
        <Dumbbell className="size-4" /> Publicar Aviso / Regra TAF (com Foto)
      </Button>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        publish.mutate(undefined);
      }}
      className="space-y-3 rounded-xl border border-primary/40 bg-card p-4"
    >
      <div className="flex items-center justify-between">
        <p className="font-display text-base font-bold uppercase text-primary">Novo Aviso TAF</p>
        <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>
          <X className="size-4" />
        </Button>
      </div>
      <Input
        placeholder="Título do TAF / Divisão"
        value={titulo}
        onChange={(e) => setTitulo(e.target.value)}
        maxLength={80}
        required
      />
      <Textarea
        placeholder="Regras, requisitos e orientações do TAF"
        value={mensagem}
        onChange={(e) => setMensagem(e.target.value)}
        maxLength={2000}
        required
      />
      <div className="flex flex-wrap items-center gap-2">
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-secondary px-3 py-2 text-xs font-semibold hover:border-primary/60">
          <ImagePlus className="size-4 text-primary" />
          <span>{readingPhoto ? "Processando…" : foto ? "Trocar foto" : "Anexar foto TAF"}</span>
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
          alt="Prévia TAF"
          loading="lazy"
          decoding="async"
          className="max-h-44 w-full rounded-lg border border-border object-cover"
        />
      ) : null}
      <Button
        type="submit"
        className="btn-glow w-full font-semibold"
        disabled={publish.isPending || readingPhoto || !titulo.trim() || !mensagem.trim()}
      >
        Publicar em Treinos & TAF
      </Button>
    </form>
  );
}

function NewTafEvaluationForm({
  members,
}: {
  members: Array<{ id: string; nick: string; rank: string }>;
}) {
  const [open, setOpen] = useState(false);
  const [memberId, setMemberId] = useState(members[0]?.id ?? "");
  const [result, setResult] = useState<TafEvaluationResult>("aprovado");
  const [score, setScore] = useState("");
  const [note, setNote] = useState("");

  const save = useAction(
    () =>
      rpcCall(
        "save_taf_evaluation",
        {
          _member_id: memberId,
          _result: result,
          _score: score.trim(),
          _note: note.trim(),
        },
        "Não foi possível registrar a avaliação TAF.",
      ),
    {
      refresh: ["taf-evaluations"],
      success: () => {
        setOpen(false);
        setScore("");
        setNote("");
        return "Avaliação TAF registrada!";
      },
    },
  );

  if (!open) {
    return (
      <Button className="w-full font-semibold" onClick={() => setOpen(true)}>
        <Award className="size-4" /> Registrar Avaliação de TAF
      </Button>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate(undefined);
      }}
      className="space-y-3 rounded-xl border border-primary/40 bg-card p-4"
    >
      <div className="flex items-center justify-between">
        <p className="font-display text-base font-bold uppercase text-primary">
          Nova Avaliação TAF
        </p>
        <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>
          <X className="size-4" />
        </Button>
      </div>
      <div className="space-y-1">
        <Label>Militar avaliado</Label>
        <Select value={memberId} onValueChange={setMemberId}>
          <SelectTrigger>
            <SelectValue placeholder="Escolha o militar" />
          </SelectTrigger>
          <SelectContent>
            {members.map((m) => (
              <SelectItem key={m.id} value={m.id}>
                @{m.nick} · {m.rank}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <Label>Resultado</Label>
          <Select value={result} onValueChange={(v) => setResult(v as TafEvaluationResult)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="aprovado">Aprovado</SelectItem>
              <SelectItem value="reprovado">Reprovado</SelectItem>
              <SelectItem value="pendente">Em Observação</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label>Nota / Pontuação</Label>
          <Input
            placeholder="Ex.: 9.5 / 10"
            value={score}
            onChange={(e) => setScore(e.target.value)}
            maxLength={32}
          />
        </div>
      </div>
      <Textarea
        placeholder="Observações do instrutor (flexões, corrida, ordem unida)"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        maxLength={300}
      />
      <Button
        type="submit"
        className="btn-glow w-full font-semibold"
        disabled={save.isPending || !memberId}
      >
        {save.isPending ? "Salvando…" : "Salvar Avaliação TAF"}
      </Button>
    </form>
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
        <Button className="w-full font-semibold" size="lg">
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
