import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState, type FormEvent } from "react";
import { Bot, Brain, Send, Sparkles, Zap } from "lucide-react";
import { toast } from "sonner";

import { askMemberAi } from "@/lib/ai.functions";
import { meQuery, rpcCall } from "@/lib/queries";
import { PageHeader } from "@/components/brand";
import { RouteError, RouteNotFound } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authenticated/ia")({
  head: () => ({
    meta: [
      { title: "IA EB — EB Perfil" },
      {
        name: "description",
        content: "Assistente de texto do Exército Brasileiro e do grupo EB Emperor.",
      },
      { property: "og:title", content: "IA EB — EB Perfil" },
      { property: "og:type", content: "website" },
    ],
  }),
  loader: ({ context }) => {
    void context.queryClient.prefetchQuery(meQuery);
  },
  component: MemberAiPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

type Msg = {
  id: string;
  role: "user" | "model";
  text: string;
};

const QUICK_PROMPTS = [
  "Como subir de patente no EB Emperor?",
  "Quais são as divisões de elite e comandos?",
  "Como funcionam os slots múltiplos e o CDP?",
  "Como ganhar Emperor Coins e usar a roleta?",
];

function MemberAiPage() {
  const { data: me } = useSuspenseQuery(meQuery);
  const queryClient = useQueryClient();
  const ask = useServerFn(askMemberAi);
  const [messages, setMessages] = useState<Msg[]>([
    {
      id: "welcome",
      role: "model",
      text: `Olá, ${me.profile.war_name ?? me.profile.nick}! Sou a IA de orientação dos membros do EB Emperor (Grupo 739314350). Pergunte sobre patentes, divisões, treinos, CDP, slots ou regras do Exército.`,
    },
  ]);
  const [input, setInput] = useState("");
  const [reasoningMode, setReasoningMode] = useState<"fast" | "balanced">("fast");
  const [sending, setSending] = useState(false);

  async function sendText(raw: string) {
    const text = raw.trim();
    if (!text || sending) return;

    const userMsg: Msg = { id: crypto.randomUUID(), role: "user", text };
    const history = messages
      .filter((m) => m.id !== "welcome")
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setSending(true);
    try {
      const res = await ask({ data: { message: text, history, reasoningMode } });
      setMessages((prev) => [...prev, { id: crypto.randomUUID(), role: "model", text: res.reply }]);
      void rpcCall("track_mission_event", { _event: "consult_ai" }).then(() =>
        queryClient.invalidateQueries({ queryKey: ["me"] }),
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erro ao consultar a IA.";
      toast.error(msg);
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "model",
          text: `⚠️ ${msg}`,
        },
      ]);
    } finally {
      setSending(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void sendText(input);
  }

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <PageHeader
          title="🤖 IA do EB"
          subtitle="Atendimento de texto sobre o Exército Brasileiro, patentes, treinos e dicas."
        />
        <div
          role="group"
          aria-label="Modo de raciocínio da IA"
          className="inline-flex items-center gap-1 rounded-lg border border-border bg-card p-1"
        >
          <Button
            type="button"
            size="sm"
            variant={reasoningMode === "fast" ? "default" : "ghost"}
            className="h-7 px-2.5 text-xs font-semibold"
            onClick={() => setReasoningMode("fast")}
          >
            <Zap className="size-3.5" /> Raciocínio Rápido
          </Button>
          <Button
            type="button"
            size="sm"
            variant={reasoningMode === "balanced" ? "default" : "ghost"}
            className="h-7 px-2.5 text-xs font-semibold"
            onClick={() => setReasoningMode("balanced")}
          >
            <Brain className="size-3.5" /> Balanceado
          </Button>
        </div>
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        {QUICK_PROMPTS.map((q) => (
          <Button
            key={q}
            type="button"
            size="sm"
            variant="outline"
            disabled={sending}
            onClick={() => void sendText(q)}
          >
            <Sparkles className="size-3.5 text-primary" /> {q}
          </Button>
        ))}
      </div>

      <section className="flex flex-col rounded-xl border border-border bg-card">
        <div className="max-h-[55dvh] min-h-[300px] space-y-3 overflow-y-auto p-4">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[85%] rounded-xl px-4 py-2.5 text-sm whitespace-pre-wrap ${
                  m.role === "user"
                    ? "bg-primary text-primary-foreground"
                    : "border border-border bg-background text-foreground"
                }`}
              >
                {m.role === "model" ? (
                  <p className="mb-1 flex items-center gap-1 text-[0.68rem] font-bold uppercase tracking-wider text-primary">
                    <Bot className="size-3.5" /> IA EB Emperor
                  </p>
                ) : null}
                {m.text}
              </div>
            </div>
          ))}
          {sending ? <p className="text-xs text-muted-foreground">🤖 Redigindo resposta…</p> : null}
        </div>

        <form
          onSubmit={handleSubmit}
          className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 border-t border-border p-3"
        >
          <Input
            placeholder="Pergunte sobre patentes, divisões, treinos..."
            value={input}
            maxLength={2000}
            onChange={(e) => setInput(e.target.value)}
          />
          <Button type="submit" disabled={sending || !input.trim()} className="btn-glow">
            <Send /> Enviar
          </Button>
        </form>
      </section>

      <p className="mt-3 text-center text-xs text-muted-foreground">
        Chat exclusivo de texto para orientações gerais do EB Emperor (sem anexos ou geração de
        imagens).
      </p>
    </>
  );
}
