import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { memo, useCallback, useState, type FormEvent } from "react";
import { AlertCircle, ExternalLink, Headphones, LifeBuoy, RefreshCw, Send } from "lucide-react";
import { toast } from "sonner";

import { askSupportBotReply } from "@/lib/ai.functions";
import { meQuery, rpcCall, supportTicketsQuery } from "@/lib/queries";
import type { SupportTicket, TicketCategory, TicketReply, TicketStatus } from "@/lib/app-types";
import {
  getTicketMemory,
  pickActiveSectorMembers,
  useAutonomousSnapshot,
} from "@/lib/eb-autonomous-engine";
import { formatDateTime } from "@/lib/format";
import {
  DEFAULT_CACHE_TTL_MS,
  DEFAULT_LIST_PAGE_SIZE,
  ttlCacheInvalidate,
  ttlCacheSet,
} from "@/lib/performance";
import { useAction } from "@/hooks/use-action";
import { PageHeader } from "@/components/brand";
import { ErrorBoundary } from "@/components/error-boundary";
import { LoadMoreBar } from "@/components/load-more-bar";
import { EmptyState, RouteError, RouteNotFound } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const SUPPORT_BOT_ATTENDANT_ID = "team_tickets_lucas_andrade_eb";
const SUPPORT_BOT_NICK = "Lucas_AndradeEB";

export const Route = createFileRoute("/_authenticated/suporte")({
  head: () => ({
    meta: [
      { title: "Suporte — EB Perfil" },
      {
        name: "description",
        content: "Abra tickets de suporte, dúvidas, pagamentos Pix ou denúncias de Admin Abuser.",
      },
      { property: "og:title", content: "Suporte — EB Perfil" },
      { property: "og:type", content: "website" },
    ],
  }),
  loader: ({ context }) => {
    void context.queryClient.prefetchQuery(meQuery);
    void context.queryClient.prefetchQuery(supportTicketsQuery);
  },
  component: SuporteRouteShell,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function SuporteRouteShell() {
  return (
    <ErrorBoundary moduleName="Suporte">
      <SuportePage />
    </ErrorBoundary>
  );
}

const CATEGORIES: TicketCategory[] = [
  "Dúvidas",
  "Erro de Patente/Treino",
  "Pagamento VIP/Pix",
  "Denúncia de Admin Abuser",
];

const STATUS_DISPLAY: Record<TicketStatus, string> = {
  aberto: "🟡 Aberto",
  em_atendimento: "🔵 Em Atendimento",
  resolvido: "🟢 Resolvido",
};

const SELECT_CLASS =
  "h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring";

function SuportePage() {
  const queryClient = useQueryClient();
  const { data: me } = useSuspenseQuery(meQuery);
  const { data: tickets } = useSuspenseQuery(supportTicketsQuery);
  const autoSnap = useAutonomousSnapshot();
  const askBot = useServerFn(askSupportBotReply);

  const [category, setCategory] = useState<TicketCategory>("Dúvidas");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [proofUrl, setProofUrl] = useState("");
  const [ticketsLimit, setTicketsLimit] = useState(DEFAULT_LIST_PAGE_SIZE);
  const [typingTickets, setTypingTickets] = useState<Record<string, boolean>>({});
  const [sendingTickets, setSendingTickets] = useState<Record<string, boolean>>({});
  const [botErrors, setBotErrors] = useState<Record<string, string>>({});

  const activeSupportStaff = pickActiveSectorMembers("tickets");

  const setTicketTyping = useCallback((ticketId: string, isTyping: boolean) => {
    setTypingTickets((prev) => {
      if (Boolean(prev[ticketId]) === isTyping) return prev;
      if (!isTyping) {
        const next = { ...prev };
        delete next[ticketId];
        return next;
      }
      return { ...prev, [ticketId]: true };
    });
  }, []);

  const setTicketSending = useCallback((ticketId: string, isSending: boolean) => {
    setSendingTickets((prev) => {
      if (Boolean(prev[ticketId]) === isSending) return prev;
      if (!isSending) {
        const next = { ...prev };
        delete next[ticketId];
        return next;
      }
      return { ...prev, [ticketId]: true };
    });
  }, []);

  const setTicketError = useCallback((ticketId: string, errorMessage: string | null) => {
    setBotErrors((prev) => {
      if (!errorMessage) {
        if (!(ticketId in prev)) return prev;
        const next = { ...prev };
        delete next[ticketId];
        return next;
      }
      return { ...prev, [ticketId]: errorMessage };
    });
  }, []);

  const prependTicketInCache = useCallback(
    (newTicket: SupportTicket) => {
      queryClient.setQueryData<SupportTicket[]>(["support-tickets"], (prev = []) => {
        const next = prev.some((item) => item.id === newTicket.id)
          ? prev.map((item) => (item.id === newTicket.id ? newTicket : item))
          : [newTicket, ...prev];
        ttlCacheSet("support-tickets", next, DEFAULT_CACHE_TTL_MS);
        return next;
      });
    },
    [queryClient],
  );

  const appendReplyInCache = useCallback(
    (ticketId: string, newReply: TicketReply) => {
      queryClient.setQueryData<SupportTicket[]>(["support-tickets"], (prev = []) => {
        const next = prev.map((item) => {
          if (item.id !== ticketId) return item;
          if (item.replies.some((r) => r.id === newReply.id)) return item;
          const nextStatus: TicketStatus =
            newReply.isStaff && item.status === "aberto" ? "em_atendimento" : item.status;
          return {
            ...item,
            status: nextStatus,
            replies: [...item.replies, newReply],
            updatedAt: newReply.createdAt,
          };
        });
        ttlCacheSet("support-tickets", next, DEFAULT_CACHE_TTL_MS);
        return next;
      });
    },
    [queryClient],
  );

  const syncTicketsFromBackend = useCallback(async () => {
    ttlCacheInvalidate("support-tickets");
    await queryClient.invalidateQueries({ queryKey: ["support-tickets"] });
  }, [queryClient]);

  const triggerBotReply = useCallback(
    async (params: {
      ticketId: string;
      ticketCategory: string;
      ticketSubject: string;
      ticketOriginalMessage: string;
      userNick: string;
      history: Array<{
        authorNick: string;
        isStaff: boolean;
        message: string;
        createdAt?: string | undefined;
      }>;
      hasBotSpokenBefore: boolean;
    }) => {
      setTicketTyping(params.ticketId, true);
      setTicketError(params.ticketId, null);
      try {
        const bot = await askBot({
          data: {
            ticketCategory: params.ticketCategory,
            ticketSubject: params.ticketSubject,
            ticketOriginalMessage: params.ticketOriginalMessage,
            userNick: params.userNick,
            history: params.history,
            hasBotSpokenBefore: params.hasBotSpokenBefore,
          },
        });
        const cleanReply = typeof bot?.reply === "string" ? bot.reply.trim() : "";
        if (!cleanReply) {
          throw new Error("A API do Gemini retornou uma resposta vazia para o suporte.");
        }
        const attendantId = bot.attendantId || SUPPORT_BOT_ATTENDANT_ID;
        const attendantNick = bot.attendantNick || SUPPORT_BOT_NICK;
        await rpcCall(
          "reply_support_ticket",
          {
            _ticket_id: params.ticketId,
            _message: cleanReply,
            _team_attendant_id: attendantId,
            _team_attendant_nick: attendantNick,
          },
          "Não foi possível registrar a resposta do atendimento.",
        );
        appendReplyInCache(params.ticketId, {
          id: `bot-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          authorId: attendantId,
          authorNick: attendantNick,
          isStaff: true,
          message: cleanReply,
          createdAt: new Date().toISOString(),
        });
        await syncTicketsFromBackend();
      } catch (err) {
        const msg =
          err instanceof Error && err.message.trim()
            ? err.message.trim()
            : "Não foi possível obter resposta automática do atendimento agora.";
        setTicketError(params.ticketId, msg);
        toast.error(msg);
      } finally {
        setTicketTyping(params.ticketId, false);
      }
    },
    [appendReplyInCache, askBot, setTicketError, setTicketTyping, syncTicketsFromBackend],
  );

  const createTicket = useAction(
    async () => {
      const capturedCategory = category;
      const capturedSubject = subject.trim();
      const capturedMessage = message.trim();
      const capturedProofUrl = proofUrl.trim();
      const nowIso = new Date().toISOString();

      const ticketId = String(
        await rpcCall<string>(
          "create_support_ticket",
          {
            _category: capturedCategory,
            _subject: capturedSubject,
            _message: capturedMessage,
            _proof_url: capturedProofUrl,
          },
          "Não foi possível abrir o ticket.",
        ),
      );

      prependTicketInCache({
        id: ticketId,
        userId: me.id,
        userNick: me.profile.nick,
        category: capturedCategory,
        subject: capturedSubject,
        message: capturedMessage,
        proofUrl: capturedProofUrl || null,
        status: "aberto",
        replies: [],
        createdAt: nowIso,
        updatedAt: nowIso,
      });

      // Aciona Lucas_AndradeEB via Gemini em segundo plano para não travar a abertura do ticket
      void triggerBotReply({
        ticketId,
        ticketCategory: capturedCategory,
        ticketSubject: capturedSubject,
        ticketOriginalMessage: capturedMessage,
        userNick: me.profile.nick,
        history: [],
        hasBotSpokenBefore: false,
      });

      return ticketId;
    },
    {
      refresh: ["support-tickets", "admin"],
      success: () => {
        setSubject("");
        setMessage("");
        setProofUrl("");
        return "🎫 Chamado aberto! Lucas_AndradeEB já está analisando sua mensagem.";
      },
    },
  );

  const handleReplySubmit = useCallback(
    async (ticket: SupportTicket, rawText: string, onDone: () => void) => {
      const text = rawText.trim();
      if (!text || sendingTickets[ticket.id] || typingTickets[ticket.id]) return;

      const userReplyAt = new Date().toISOString();
      setTicketSending(ticket.id, true);
      setTicketError(ticket.id, null);
      try {
        await rpcCall(
          "reply_support_ticket",
          { _ticket_id: ticket.id, _message: text },
          "Não foi possível enviar a resposta.",
        );
        appendReplyInCache(ticket.id, {
          id: `usr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          authorId: me.id,
          authorNick: me.profile.nick,
          isStaff: me.isAdmin,
          message: text,
          createdAt: userReplyAt,
        });
        onDone();
        await syncTicketsFromBackend();
        toast.success("Resposta enviada ao chamado!");
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Não foi possível enviar a resposta.";
        toast.error(msg);
        return;
      } finally {
        setTicketSending(ticket.id, false);
      }

      const hasBotSpokenBefore = ticket.replies.some(
        (r) => r.isStaff || r.authorNick.toLowerCase() === SUPPORT_BOT_NICK.toLowerCase(),
      );
      const fullHistory = [
        ...ticket.replies.map((r) => ({
          authorNick: r.authorNick,
          isStaff: Boolean(r.isStaff),
          message: r.message,
          createdAt: r.createdAt,
        })),
        {
          authorNick: me.profile.nick,
          isStaff: false,
          message: text,
          createdAt: userReplyAt,
        },
      ];

      await triggerBotReply({
        ticketId: ticket.id,
        ticketCategory: ticket.category,
        ticketSubject: ticket.subject,
        ticketOriginalMessage: ticket.message,
        userNick: me.profile.nick,
        history: fullHistory,
        hasBotSpokenBefore,
      });
    },
    [
      appendReplyInCache,
      me.id,
      me.isAdmin,
      me.profile.nick,
      sendingTickets,
      setTicketError,
      setTicketSending,
      syncTicketsFromBackend,
      triggerBotReply,
      typingTickets,
    ],
  );

  const handleRetryBot = useCallback(
    (ticket: SupportTicket) => {
      if (typingTickets[ticket.id]) return;
      const hasBotSpokenBefore = ticket.replies.some(
        (r) => r.isStaff || r.authorNick.toLowerCase() === SUPPORT_BOT_NICK.toLowerCase(),
      );
      void triggerBotReply({
        ticketId: ticket.id,
        ticketCategory: ticket.category,
        ticketSubject: ticket.subject,
        ticketOriginalMessage: ticket.message,
        userNick: ticket.userNick,
        history: ticket.replies.map((r) => ({
          authorNick: r.authorNick,
          isStaff: Boolean(r.isStaff),
          message: r.message,
          createdAt: r.createdAt,
        })),
        hasBotSpokenBefore,
      });
    },
    [triggerBotReply, typingTickets],
  );

  const visibleTickets = me.isAdmin ? tickets : tickets.filter((t) => t.userId === me.id);
  const shownTickets = visibleTickets.slice(0, ticketsLimit);

  function submitTicket(e: FormEvent) {
    e.preventDefault();
    createTicket.mutate(undefined);
  }

  return (
    <>
      <PageHeader
        title="🎫 Suporte & Tickets"
        subtitle="Abra chamados de atendimento, envio de comprovantes ou denúncias de Admin Abuser."
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-cyan-500/35 bg-cyan-500/10 px-4 py-2.5 text-xs">
        <div className="flex items-center gap-2 font-semibold text-cyan-200">
          <Headphones className="size-4 text-cyan-400" />
          <span>
            Setor A · {autoSnap.onlineTicketsStaff} Especialistas Suporte EB Online (Atendimento
            Automático {SUPPORT_BOT_NICK})
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <span className="rounded-md border border-cyan-400/50 bg-background/80 px-2 py-0.5 text-[0.68rem] font-bold text-cyan-200">
            🟢 {SUPPORT_BOT_NICK}
          </span>
          {activeSupportStaff
            .filter((staff) => staff.nick !== SUPPORT_BOT_NICK)
            .slice(0, 2)
            .map((staff) => (
              <span
                key={staff.id}
                className="rounded-md border border-cyan-400/40 bg-background/70 px-2 py-0.5 text-[0.68rem] font-bold text-cyan-200"
              >
                🟢 {staff.nick}
              </span>
            ))}
        </div>
      </div>

      <form
        onSubmit={submitTicket}
        className="mb-6 space-y-3 rounded-xl border border-border bg-card p-5"
      >
        <h2 className="flex items-center gap-2 font-display text-lg font-bold uppercase tracking-wide">
          <LifeBuoy className="size-5 text-primary" /> Abrir Novo Ticket
        </h2>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="tk-cat">Categoria</Label>
            <select
              id="tk-cat"
              className={SELECT_CLASS}
              value={category}
              onChange={(e) => setCategory(e.target.value as TicketCategory)}
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c} className="bg-card">
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="tk-sub">Assunto</Label>
            <Input
              id="tk-sub"
              placeholder="Resumo do problema"
              maxLength={100}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              required
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="tk-msg">Descrição detalhada</Label>
          <Textarea
            id="tk-msg"
            rows={3}
            placeholder="Explique o ocorrido com detalhes (nick envolvido, horário, pedido Pix...)"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            required
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="tk-proof">Link de Print / Prova (opcional)</Label>
          <Input
            id="tk-proof"
            type="url"
            placeholder="https://..."
            value={proofUrl}
            onChange={(e) => setProofUrl(e.target.value)}
          />
        </div>

        <Button
          type="submit"
          className="btn-glow w-full font-semibold"
          disabled={createTicket.isPending}
        >
          {createTicket.isPending ? "Abrindo chamado…" : "Enviar Ticket"}
        </Button>
      </form>

      <h2 className="mb-3 font-display text-lg font-bold uppercase tracking-wide">
        {me.isAdmin ? "Todos os Chamados" : "Meus Chamados"}
      </h2>
      {visibleTickets.length === 0 ? (
        <EmptyState>Você ainda não abriu nenhum ticket de suporte.</EmptyState>
      ) : (
        <>
          <ul className="space-y-4">
            {shownTickets.map((t) => (
              <SupportTicketCard
                key={t.id}
                ticket={t}
                replyPending={Boolean(sendingTickets[t.id])}
                botTyping={Boolean(typingTickets[t.id])}
                botError={botErrors[t.id] ?? null}
                onReply={handleReplySubmit}
                onRetryBot={handleRetryBot}
              />
            ))}
          </ul>
          <LoadMoreBar
            shownCount={shownTickets.length}
            totalCount={visibleTickets.length}
            step={DEFAULT_LIST_PAGE_SIZE}
            onLoadMore={() => setTicketsLimit((c) => c + DEFAULT_LIST_PAGE_SIZE)}
            itemLabel="tickets"
          />
        </>
      )}
    </>
  );
}

const SupportTicketCard = memo(function SupportTicketCard({
  ticket: t,
  replyPending,
  botTyping,
  botError,
  onReply,
  onRetryBot,
}: {
  ticket: SupportTicket;
  replyPending: boolean;
  botTyping: boolean;
  botError: string | null;
  onReply: (ticket: SupportTicket, text: string, onDone: () => void) => void;
  onRetryBot: (ticket: SupportTicket) => void;
}) {
  const [draft, setDraft] = useState("");
  const memory = getTicketMemory(t.id);

  return (
    <li className="rounded-xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="rounded-md border border-border px-2 py-0.5 text-xs font-semibold">
          {t.category}
        </span>
        <span className="text-xs font-bold">{STATUS_DISPLAY[t.status]}</span>
      </div>
      <h3 className="mt-2 font-display text-xl font-bold uppercase tracking-wide">{t.subject}</h3>
      <p className="text-xs text-muted-foreground">
        Aberto por @{t.userNick} em {formatDateTime(t.createdAt)}
      </p>
      {memory ? (
        <p className="mt-1 text-[0.7rem] font-semibold text-cyan-300">
          🔄 Histórico sincronizado · Último atendente: {memory.lastAttendantNick}
        </p>
      ) : null}
      <p className="mt-2 text-sm whitespace-pre-wrap">{t.message}</p>
      {t.proofUrl ? (
        <a
          href={t.proofUrl}
          target="_blank"
          rel="noreferrer"
          className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
        >
          Ver print anexado <ExternalLink className="size-3" />
        </a>
      ) : null}

      {t.replies.length > 0 || botTyping || botError ? (
        <div className="mt-3 space-y-2 border-t border-border pt-3">
          {t.replies.map((r) => (
            <div
              key={r.id}
              className={`rounded-lg p-2.5 text-xs ${
                r.isStaff
                  ? "border border-primary/40 bg-primary/10"
                  : "border border-border bg-background/60"
              }`}
            >
              <p className="font-semibold">
                @{r.authorNick} {r.isStaff ? "· Staff EB" : ""} ·{" "}
                <span className="text-muted-foreground">{formatDateTime(r.createdAt)}</span>
              </p>
              <p className="mt-1 text-sm whitespace-pre-wrap">{r.message}</p>
            </div>
          ))}
          {botTyping ? (
            <div
              role="status"
              aria-live="polite"
              className="flex items-center gap-2 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 py-2 text-xs font-semibold text-cyan-200"
            >
              <span className="inline-flex items-center gap-1" aria-hidden="true">
                <span className="size-1.5 rounded-full bg-cyan-300 animate-bounce" />
                <span className="size-1.5 rounded-full bg-cyan-300 animate-bounce [animation-delay:0.15s]" />
                <span className="size-1.5 rounded-full bg-cyan-300 animate-bounce [animation-delay:0.3s]" />
              </span>
              <span>{SUPPORT_BOT_NICK} está digitando...</span>
            </div>
          ) : null}
          {!botTyping && botError ? (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/50 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              <div className="flex min-w-0 flex-1 items-start gap-2">
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <div className="min-w-0">
                  <p className="font-semibold">Falha na resposta automática ({SUPPORT_BOT_NICK})</p>
                  <p className="mt-0.5 break-words text-foreground/90">{botError}</p>
                </div>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="shrink-0"
                onClick={() => onRetryBot(t)}
              >
                <RefreshCw className="size-3.5" /> Tentar novamente
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}

      {t.status !== "resolvido" ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!draft.trim() || replyPending || botTyping) return;
            onReply(t, draft, () => setDraft(""));
          }}
          className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] gap-2"
        >
          <Input
            placeholder="Escrever resposta neste chamado..."
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            disabled={replyPending}
          />
          <Button type="submit" size="sm" disabled={replyPending || botTyping || !draft.trim()}>
            <Send className="size-3.5" /> {replyPending ? "Enviando..." : "Responder"}
          </Button>
        </form>
      ) : null}
    </li>
  );
});
