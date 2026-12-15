import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Suspense,
  lazy,
  memo,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Crosshair,
  ExternalLink,
  Gamepad2,
  Gift,
  ImagePlus,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import {
  avisosQuery,
  communityChatQuery,
  mapEventQuery,
  meQuery,
  rpcCall,
  shopQuery,
} from "@/lib/queries";
import { avisoPhoto, canPostAvisos, compressPhoto } from "@/lib/avisos";
import { parseExtraData } from "@/lib/app-types";
import { formatDateTime } from "@/lib/format";
import { getUtcDateKey } from "@/lib/missions";
import { readMedalsFromExtra } from "@/lib/ranks";
import {
  MAP_EVENT_THEMES,
  MAP_EXPERIENCE_NAME,
  MAP_PLACE_ID,
  MAP_SHARE_URL,
  MAP_UNIVERSE_ID,
  evaluateEventMissions,
  saveCachedMapEvent,
} from "@/lib/map-events";
import { syncRobloxMapEvent } from "@/lib/roblox.functions";
import { useAction } from "@/hooks/use-action";
import { PageHeader } from "@/components/brand";
import { LoadMoreBar } from "@/components/load-more-bar";
import {
  DEFAULT_LIST_PAGE_SIZE,
  DEFAULT_NETWORK_TIMEOUT_MS,
  withAbortTimeout,
} from "@/lib/performance";
import { CreatorVerifiedBadge, isCreatorIdentity } from "@/components/member-avatar";
import { EmptyState, RouteError, RouteNotFound } from "@/components/states";

const LazyConfettiBurst = lazy(() =>
  import("@/components/confetti").then((m) => ({ default: m.ConfettiBurst })),
);
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

const AUTO_SYNC_STORAGE_KEY = "eb_last_map_event_autosync_ms_v1";
const AUTO_SYNC_INTERVAL_MS = 15 * 60 * 1000;

export const Route = createFileRoute("/_authenticated/avisos")({
  head: () => ({
    meta: [
      { title: "Updates — EB Perfil" },
      {
        name: "description",
        content: "Novidades, eventos automáticos do mapa Roblox e comunicados do EB Emperor.",
      },
      { property: "og:title", content: "Updates — EB Perfil" },
      {
        property: "og:description",
        content: "Novidades, eventos automáticos do mapa Roblox e comunicados do EB Emperor.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context }) => {
    void context.queryClient.prefetchQuery(avisosQuery);
    void context.queryClient.prefetchQuery(meQuery);
    void context.queryClient.prefetchQuery(mapEventQuery);
    void context.queryClient.prefetchQuery(shopQuery);
  },
  component: UpdatesPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function UpdatesPage() {
  const { data: me } = useSuspenseQuery(meQuery);
  const { data: avisos } = useSuspenseQuery(avisosQuery);
  const { data: mapEvent } = useSuspenseQuery(mapEventQuery);
  const { data: shop } = useSuspenseQuery(shopQuery);
  const { data: chatMessages = [] } = useQuery(communityChatQuery);
  const queryClient = useQueryClient();
  const runMapSync = useServerFn(syncRobloxMapEvent);

  const [creating, setCreating] = useState(false);
  const [burst, setBurst] = useState(false);
  const [visibleUpdatesCount, setVisibleUpdatesCount] = useState(DEFAULT_LIST_PAGE_SIZE);
  const autoSyncStarted = useRef(false);
  const canPost = canPostAvisos({ isAdmin: me.isAdmin, robloxId: me.profile.roblox_id });
  const theme = MAP_EVENT_THEMES[mapEvent.themeKey] ?? MAP_EVENT_THEMES.nova_temporada;

  // Sincronização silenciosa automática a cada 15 minutos ao abrir a aba Updates
  useEffect(() => {
    if (autoSyncStarted.current || typeof window === "undefined") return;
    autoSyncStarted.current = true;
    try {
      const last = Number(window.sessionStorage.getItem(AUTO_SYNC_STORAGE_KEY) ?? "0");
      if (Number.isFinite(last) && Date.now() - last < AUTO_SYNC_INTERVAL_MS) return;
      window.sessionStorage.setItem(AUTO_SYNC_STORAGE_KEY, String(Date.now()));
    } catch {
      // ignore storage failure
    }
    void withAbortTimeout(
      () => runMapSync({ data: { syncedByNick: me.profile.nick } }),
      DEFAULT_NETWORK_TIMEOUT_MS,
      "Sincronização do Mapa Roblox",
    )
      .then(async (snapshot) => {
        if (!snapshot) return;
        saveCachedMapEvent(snapshot);
        if (me.isAdmin || me.isCreator) {
          try {
            await rpcCall("creator_save_map_event", { _snapshot: snapshot });
          } catch {
            // cache local já atualizado para este dispositivo
          }
        }
        void queryClient.invalidateQueries({ queryKey: ["map-event"] });
      })
      .catch(() => {
        // Auto-sync nunca exibe erro intrusivo ao usuário
      });
  }, [me.isAdmin, me.isCreator, me.profile.nick, queryClient, runMapSync]);

  const syncMapNow = useAction(
    async () => {
      const snapshot = await withAbortTimeout(
        () => runMapSync({ data: { syncedByNick: me.profile.nick } }),
        DEFAULT_NETWORK_TIMEOUT_MS,
        "Sincronização do Mapa Roblox",
      );
      saveCachedMapEvent(snapshot);
      if (me.isAdmin || me.isCreator) {
        try {
          await rpcCall(
            "creator_save_map_event",
            { _snapshot: snapshot },
            "Não foi possível gravar evento no banco global.",
          );
        } catch {
          // Fallback silencioso para cache local caso RPC ainda não exista no Supabase remoto
        }
      }
      return snapshot;
    },
    {
      refresh: ["map-event", "creator-command"],
      success: (snap) =>
        `${MAP_EVENT_THEMES[snap.themeKey].badgeEmoji} Mapa sincronizado: ${snap.eventTitle}`,
    },
  );

  const claimEventMission = useAction(
    async (missionId: string) => {
      return rpcCall<{
        missionId: string;
        rewardCoins: number;
        rewardItemId: string | null;
        rewardMedalName: string | null;
      }>("claim_event_mission_reward", { _mission_id: missionId }, "Não foi possível resgatar.");
    },
    {
      refresh: ["me", "shop", "map-event"],
      success: (res) => {
        setBurst(false);
        setTimeout(() => setBurst(true), 20);
        return `🎁 Recompensa resgatada: +${res.rewardCoins} Emperor Coins e item exclusivo no Inventário!`;
      },
    },
  );

  const remove = useAction(
    async (id: string) => {
      const { error } = await supabase.from("avisos_eb").delete().eq("id", id);
      if (error) throw new Error("Não foi possível excluir o update.");
    },
    { refresh: ["avisos"], success: () => "Update excluído" },
  );

  const todayKey = getUtcDateKey();
  const extra = parseExtraData(me.profile.extra_data);
  const claimedIdsToday = extra.event_missions_claimed?.[todayKey] ?? [];
  const medals = readMedalsFromExtra(me.profile.extra_data);
  const sentChatToday = chatMessages.some(
    (m) => m.userId === me.id && String(m.createdAt ?? "").slice(0, 10) === todayKey,
  );
  const eventMissions = evaluateEventMissions({
    themeKey: mapEvent.themeKey,
    todayKey,
    claimedIdsToday,
    ownedItemIds: shop.owned,
    medals,
    visitedUpdates: true,
    attendedTraining: me.attendanceToday,
    sentChatToday,
  });

  const handleClaimMission = useCallback(
    (missionId: string) => {
      claimEventMission.mutate(missionId);
    },
    [claimEventMission],
  );
  const handleRemoveAviso = useCallback(
    (id: string) => {
      remove.mutate(id);
    },
    [remove],
  );

  // Updates ficam 100% separados da aba Treinos & TAF.
  const updates = avisos.filter((a) => a.categoria === "updates");
  const shownUpdates = updates.slice(0, visibleUpdatesCount);

  return (
    <>
      {burst ? (
        <Suspense fallback={null}>
          <LazyConfettiBurst active={burst} />
        </Suspense>
      ) : null}

      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <PageHeader
          title="📢 Updates & Eventos do Mapa"
          subtitle="Tema dinâmico conectado ao jogo oficial EB Exército Do Emperador [s10]."
        />
        <div className="flex flex-wrap items-center justify-end gap-2">
          {(me.isCreator || me.isAdmin) && (
            <Button
              size="sm"
              variant="outline"
              disabled={syncMapNow.isPending}
              onClick={() => syncMapNow.mutate(undefined)}
            >
              <RefreshCw className={`size-3.5 ${syncMapNow.isPending ? "animate-spin" : ""}`} />
              Sincronizar Mapa
            </Button>
          )}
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
      </div>

      {/* Painel Dinâmico do Evento Ativo no Mapa Roblox */}
      <section
        aria-label="Evento ativo do mapa Roblox"
        style={{
          backgroundImage: theme.gradientCss,
          borderColor: theme.borderHex,
        }}
        className="mb-5 rounded-2xl border-2 p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span
                style={{ borderColor: theme.accentHex, color: theme.accentHex }}
                className="inline-flex items-center gap-1 rounded-full border bg-background/75 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider"
              >
                {theme.badgeEmoji} {theme.label}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                <Gamepad2 className="size-3" /> {MAP_EXPERIENCE_NAME}
              </span>
            </div>
            <h2 className="font-display text-2xl font-extrabold uppercase tracking-wide text-foreground">
              {mapEvent.eventTitle}
            </h2>
            <p className="text-xs sm:text-sm text-foreground/90">{mapEvent.eventSubtitle}</p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-[11px] text-muted-foreground">
              <span>Universe ID: {MAP_UNIVERSE_ID}</span>
              <span>Place ID: {MAP_PLACE_ID}</span>
              {mapEvent.playingNow > 0 ? (
                <span className="font-semibold text-emerald-300">
                  🎮 {mapEvent.playingNow.toLocaleString("pt-BR")} jogando no mapa
                </span>
              ) : null}
              <span>Atualizado: {formatDateTime(mapEvent.syncedAt)}</span>
            </div>
          </div>

          <a
            href={MAP_SHARE_URL}
            target="_blank"
            rel="noreferrer"
            className="btn-glow inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-primary/60 bg-background/85 px-3.5 py-2 text-xs font-bold text-primary hover:bg-background"
          >
            <ExternalLink className="size-3.5" /> Entrar no Mapa Roblox
          </a>
        </div>

        {/* 4 Missões Diárias do Evento */}
        <div className="mt-4 border-t border-white/15 pt-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 font-display text-base font-bold uppercase tracking-wider text-foreground">
              <Gift className="size-4 text-primary" /> 4 Missões Diárias do Evento (Recompensas
              Exclusivas)
            </h3>
            <Link
              to="/inventario"
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              <Sparkles className="size-3.5" /> Equipar Recompensas no Inventário →
            </Link>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            {eventMissions.map((m) => (
              <EventMissionCard
                key={m.id}
                mission={m}
                claimPending={claimEventMission.isPending}
                onClaim={handleClaimMission}
              />
            ))}
          </div>
        </div>
      </section>

      <Link
        to="/operacoes"
        className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-primary/35 bg-primary/10 px-3.5 py-2.5 text-xs font-semibold text-primary transition-colors hover:bg-primary/15"
      >
        <span className="flex items-center gap-2">
          <Crosshair className="size-4 shrink-0" />
          Procurando Cronogramas, Treinos ou TAF? Acesse a aba dedicada Treinos &amp; TAF.
        </span>
        <ArrowRight className="size-4 shrink-0" />
      </Link>

      {canPost && creating ? (
        <NewUpdateForm authorNick={me.profile.nick} onDone={() => setCreating(false)} />
      ) : null}

      {shownUpdates.length === 0 ? (
        <div className="mt-4">
          <EmptyState>Nenhum update publicado ainda.</EmptyState>
        </div>
      ) : (
        <>
          <ul className="mt-4 space-y-3">
            {shownUpdates.map((a) => (
              <UpdateNoticeCard
                key={a.id}
                aviso={a}
                canPost={canPost}
                removePending={remove.isPending}
                onRemove={handleRemoveAviso}
              />
            ))}
          </ul>
          <LoadMoreBar
            shownCount={shownUpdates.length}
            totalCount={updates.length}
            itemLabel="updates"
            onLoadMore={() => setVisibleUpdatesCount((c) => c + DEFAULT_LIST_PAGE_SIZE)}
          />
        </>
      )}
    </>
  );
}

const EventMissionCard = memo(function EventMissionCard({
  mission: m,
  claimPending,
  onClaim,
}: {
  mission: {
    id: string;
    title: string;
    description: string;
    rewardLabel: string;
    claimed: boolean;
    completed: boolean;
    actionTo: string;
  };
  claimPending: boolean;
  onClaim: (id: string) => void;
}) {
  return (
    <div className="flex flex-col justify-between gap-2.5 rounded-xl border border-white/15 bg-background/95 p-3.5">
      <div className="space-y-1">
        <div className="flex items-start justify-between gap-2">
          <p className="font-display text-base font-bold leading-tight">{m.title}</p>
          {m.claimed ? (
            <span className="inline-flex shrink-0 items-center gap-1 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
              <CheckCircle2 className="size-3" /> Resgatado
            </span>
          ) : m.completed ? (
            <span className="shrink-0 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
              Pronto!
            </span>
          ) : (
            <span className="shrink-0 rounded bg-secondary px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">
              Pendente
            </span>
          )}
        </div>
        <p className="text-xs text-muted-foreground">{m.description}</p>
        <p className="inline-flex items-center gap-1 text-xs font-bold text-primary">
          <Award className="size-3.5 shrink-0" /> {m.rewardLabel}
        </p>
      </div>

      {m.claimed ? (
        <Button asChild size="sm" variant="outline" className="w-full text-xs">
          <Link to="/inventario">Ver Item no Inventário</Link>
        </Button>
      ) : m.completed ? (
        <Button
          size="sm"
          className="btn-glow w-full font-bold"
          disabled={claimPending}
          onClick={() => onClaim(m.id)}
        >
          <Gift className="size-3.5" /> Resgatar Moedas + Item
        </Button>
      ) : (
        <Button asChild size="sm" variant="secondary" className="w-full font-semibold">
          <Link to={m.actionTo}>
            Cumprir Objetivo <ArrowRight className="size-3.5" />
          </Link>
        </Button>
      )}
    </div>
  );
});

const UpdateNoticeCard = memo(function UpdateNoticeCard({
  aviso: a,
  canPost,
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
  canPost: boolean;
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
        {canPost ? (
          <Button
            size="icon"
            variant="ghost"
            className="-mt-1 -mr-2"
            aria-label={`Excluir o update ${a.titulo}`}
            disabled={removePending}
            onClick={() => {
              if (window.confirm(`Excluir o update "${a.titulo}"?`)) onRemove(a.id);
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
          loading="lazy"
          decoding="async"
          className="mt-3 max-h-72 w-full rounded-lg border border-border object-cover"
        />
      ) : null}
      <p className="mt-2.5 text-sm whitespace-pre-wrap break-words">{a.mensagem}</p>
      <p className="mt-3 flex items-center gap-1 truncate text-xs text-muted-foreground">
        <span>
          {formatDateTime(a.criado_em)} · por @{a.autor_nick}
        </span>
        {isCreatorIdentity(null, a.autor_nick) ? <CreatorVerifiedBadge compact /> : null}
      </p>
    </li>
  );
});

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
          Novidades &amp; Detalhes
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
            loading="lazy"
            decoding="async"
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
