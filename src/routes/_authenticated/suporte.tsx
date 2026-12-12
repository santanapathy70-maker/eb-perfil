import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { ExternalLink, Headphones, LifeBuoy, Send } from "lucide-react";

import { meQuery, rpcCall, supportTicketsQuery } from "@/lib/queries";
import type { TicketCategory, TicketStatus } from "@/lib/app-types";
import {
  generateTeamTicketReply,
  getTicketMemory,
  pickActiveSectorMembers,
  useAutonomousSnapshot,
} from "@/lib/eb-autonomous-engine";
import { formatDateTime } from "@/lib/format";
import { DEFAULT_LIST_PAGE_SIZE } from "@/lib/performance";
import { useAction } from "@/hooks/use-action";
import { PageHeader } from "@/components/brand";
import { ErrorBoundary } from "@/components/error-boundary";
import { LoadMoreBar } from "@/components/load-more-bar";
import { EmptyState, RouteError, RouteNotFound } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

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
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(meQuery),
      context.queryClient.ensureQueryData(supportTicketsQuery),
    ]),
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

  const [category, setCategory] = useState<TicketCategory>("Dúvidas");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [proofUrl, setProofUrl] = useState("");
  const [replyText, setReplyText] = useState<Record<string, string>>({});
  const [ticketsLimit, setTicketsLimit] = useState(DEFAULT_LIST_PAGE_SIZE);

  const activeSupportStaff = pickActiveSectorMembers("tickets");

  const createTicket = useAction(
    async () => {
      const capturedCategory = category;
      const capturedSubject = subject.trim();
      const capturedMessage = message.trim();

      const ticketId = await rpcCall<string>(
        "create_support_ticket",
        {
          _category: capturedCategory,
          _subject: capturedSubject,
          _message: capturedMessage,
          _proof_url: proofUrl,
        },
        "Não foi possível abrir o ticket.",
      );

      // Resposta imediata do Setor A (Suporte EB) com Memória Compartilhada
      try {
        const auto = generateTeamTicketReply({
          ticketId: String(ticketId),
          userNick: me.profile.nick,
          category: capturedCategory,
          subject: capturedSubject,
          userMessage: capturedMessage,
          existingReplies: [],
        });
        await rpcCall(
          "reply_support_ticket",
          {
            _ticket_id: String(ticketId),
            _message: auto.replyMessage,
            _team_attendant_id: auto.attendant.id,
            _team_attendant_nick: auto.attendant.nick,
          },
          "",
        );
      } catch {
        // Silencioso: ticket já foi salvo mesmo se resposta automática falhar
      }

      return ticketId;
    },
    {
      refresh: ["support-tickets", "admin"],
      success: () => {
        setSubject("");
        setMessage("");
        setProofUrl("");
        return "🎫 Chamado aberto! O Suporte EB já registrou a triagem inicial.";
      },
    },
  );

  const reply = useAction(
    async ({ ticketId, text }: { ticketId: string; text: string }) => {
      await rpcCall(
        "reply_support_ticket",
        { _ticket_id: ticketId, _message: text },
        "Não foi possível enviar a resposta.",
      );

      // Troca de turno silenciosa com memória compartilhada (sem repetir saudação ou pergunta)
      const targetTicket = tickets.find((t) => t.id === ticketId);
      if (targetTicket && !me.isAdmin) {
        try {
          const auto = generateTeamTicketReply({
            ticketId,
            userNick: me.profile.nick,
            category: targetTicket.category,
            subject: targetTicket.subject,
            userMessage: text,
            existingReplies: targetTicket.replies,
          });
          await rpcCall(
            "reply_support_ticket",
            {
              _ticket_id: ticketId,
              _message: auto.replyMessage,
              _team_attendant_id: auto.attendant.id,
              _team_attendant_nick: auto.attendant.nick,
            },
            "",
          );
          await queryClient.invalidateQueries({ queryKey: ["support-tickets"] });
        } catch {
          // Silencioso
        }
      }
    },
    {
      refresh: ["support-tickets", "admin"],
      success: () => "Resposta enviada ao chamado!",
    },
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
            Setor A · {autoSnap.onlineTicketsStaff} Especialistas Suporte EB Online (Memória
            Compartilhada Contínua)
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {activeSupportStaff.slice(0, 3).map((staff) => (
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
            {shownTickets.map((t) => {
              const draft = replyText[t.id] ?? "";
              const memory = getTicketMemory(t.id);
              return (
                <li key={t.id} className="rounded-xl border border-border bg-card p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded-md border border-border px-2 py-0.5 text-xs font-semibold">
                      {t.category}
                    </span>
                    <span className="text-xs font-bold">{STATUS_DISPLAY[t.status]}</span>
                  </div>
                  <h3 className="mt-2 font-display text-xl font-bold uppercase tracking-wide">
                    {t.subject}
                  </h3>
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

                  {t.replies.length > 0 ? (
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
                            <span className="text-muted-foreground">
                              {formatDateTime(r.createdAt)}
                            </span>
                          </p>
                          <p className="mt-1 text-sm">{r.message}</p>
                        </div>
                      ))}
                    </div>
                  ) : null}

                  {t.status !== "resolvido" ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!draft.trim()) return;
                        reply.mutate(
                          { ticketId: t.id, text: draft },
                          {
                            onSuccess: () => setReplyText((prev) => ({ ...prev, [t.id]: "" })),
                          },
                        );
                      }}
                      className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] gap-2"
                    >
                      <Input
                        placeholder="Escrever resposta neste chamado..."
                        value={draft}
                        onChange={(e) =>
                          setReplyText((prev) => ({ ...prev, [t.id]: e.target.value }))
                        }
                      />
                      <Button type="submit" size="sm" disabled={reply.isPending || !draft.trim()}>
                        <Send className="size-3.5" /> Responder
                      </Button>
                    </form>
                  ) : null}
                </li>
              );
            })}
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
