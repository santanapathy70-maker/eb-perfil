import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  ChevronDown,
  ChevronUp,
  Coins,
  Crown,
  ExternalLink,
  Gift,
  Radio,
  Send,
  Ticket,
  Users,
} from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { formatCompactCoins } from "@/lib/format";
import {
  GIFT_REWARD_TIERS,
  LIVE_VIRTUAL_GIFTS,
  addLocalCoinDelta,
  appendLiveChatMessage,
  readLocalCoinDelta,
  sendLiveCoinsToViewer,
  subscribeLiveHub,
  touchActiveLiveViewer,
  tryRedeemLiveGiftCode,
  useLiveChatData,
  useLiveGiftAnnouncements,
  useLiveState,
  type LiveGiftDef,
} from "@/lib/live-hub";
import { isDocumentVisible } from "@/lib/performance";
import { meQuery } from "@/lib/queries";
import { PageHeader } from "@/components/brand";
import { CreatorVerifiedBadge, isCreatorIdentity } from "@/components/member-avatar";
import { RouteError, RouteNotFound } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authenticated/live")({
  head: () => ({
    meta: [
      { title: "Live ao Vivo — EB Perfil" },
      {
        name: "description",
        content:
          "Central de Lives do EB Emperor: chat exclusivo do app, presentes virtuais, recompensas e envio de EB Coins.",
      },
    ],
  }),
  loader: ({ context }) => {
    void context.queryClient.prefetchQuery(meQuery);
  },
  component: LivePage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

type FloatingBurst = {
  id: number;
  emoji: string;
  leftPct: number;
};

function LivePage() {
  const { data: me } = useSuspenseQuery(meQuery);
  const queryClient = useQueryClient();
  const liveState = useLiveState();
  const { messages, viewers } = useLiveChatData();
  const { rewardCodes } = useLiveGiftAnnouncements();

  const [tableOpen, setTableOpen] = useState(true);
  const [chatText, setChatText] = useState("");
  const [coinTargetId, setCoinTargetId] = useState("");
  const [coinAmount, setCoinAmount] = useState("250");
  const [sendingCoins, setSendingCoins] = useState(false);
  const [redeemInput, setRedeemInput] = useState("");
  const [redeeming, setRedeeming] = useState(false);
  const [bursts, setBursts] = useState<FloatingBurst[]>([]);
  const [localDelta, setLocalDelta] = useState(() => readLocalCoinDelta(me.id));
  const burstSeq = useRef(0);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const canSendCreatorCoins = me.isCreator || me.isOwner;
  const effectiveCoins = Math.max(0, me.profile.coins + localDelta);

  useEffect(() => {
    setLocalDelta(readLocalCoinDelta(me.id));
    return subscribeLiveHub(() => {
      setLocalDelta(readLocalCoinDelta(me.id));
    });
  }, [me.id]);

  // Registra presença do usuário ativo no chat da Live dentro do app (sem loop pesado).
  useEffect(() => {
    const pingPresence = () => {
      if (!isDocumentVisible()) return;
      touchActiveLiveViewer({
        userId: me.id,
        nick: me.profile.nick,
        displayName: me.profile.war_name ?? me.profile.nick,
        rank: me.profile.rank,
      });
    };
    pingPresence();
    const timer = window.setInterval(pingPresence, 60_000);
    return () => window.clearInterval(timer);
  }, [me.id, me.profile.nick, me.profile.war_name, me.profile.rank]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length]);

  function spawnGiftBurst(emoji: string) {
    const batch: FloatingBurst[] = [0, 1, 2].map((i) => ({
      id: ++burstSeq.current,
      emoji,
      leftPct: 20 + i * 26 + Math.floor(Math.random() * 10),
    }));
    setBursts((prev) => [...prev.slice(-9), ...batch]);
    window.setTimeout(() => {
      const ids = new Set(batch.map((b) => b.id));
      setBursts((prev) => prev.filter((b) => !ids.has(b.id)));
    }, 2000);
  }

  function handleSendChat(event: FormEvent) {
    event.preventDefault();
    const clean = chatText.trim();
    if (!clean) return;
    touchActiveLiveViewer({
      userId: me.id,
      nick: me.profile.nick,
      displayName: me.profile.war_name ?? me.profile.nick,
      rank: me.profile.rank,
    });
    appendLiveChatMessage({
      userId: me.id,
      nick: me.profile.nick,
      displayName: me.profile.war_name ?? me.profile.nick,
      rank: me.profile.rank,
      isCreator: isCreatorIdentity(me.profile.roblox_id, me.profile.nick, me.profile.rank),
      kind: "chat",
      text: clean,
    });
    setChatText("");
  }

  function handleSendVirtualGift(gift: LiveGiftDef) {
    if (effectiveCoins < gift.costCoins) {
      toast.error(`Saldo insuficiente! Você precisa de ${gift.costCoins} EB Coins.`);
      return;
    }
    addLocalCoinDelta(me.id, -gift.costCoins);
    appendLiveChatMessage({
      userId: me.id,
      nick: me.profile.nick,
      displayName: me.profile.war_name ?? me.profile.nick,
      rank: me.profile.rank,
      isCreator: isCreatorIdentity(me.profile.roblox_id, me.profile.nick, me.profile.rank),
      kind: "gift",
      text: `enviou um presente virtual: ${gift.emoji} ${gift.name} (-${gift.costCoins} EB Coins)!`,
      giftId: gift.id,
      giftName: gift.name,
      giftEmoji: gift.emoji,
      coinsAmount: gift.costCoins,
    });
    spawnGiftBurst(gift.emoji);
    toast.success(`${gift.emoji} ${gift.name} enviado na Live!`);
  }

  async function handleCreatorSendCoins(event: FormEvent) {
    event.preventDefault();
    const target = viewers.find((v) => v.userId === coinTargetId) ?? viewers[0];
    if (!target) {
      toast.error("Nenhum usuário ativo no chat da live no momento.");
      return;
    }
    const parsedAmount = Math.floor(Number(coinAmount));
    if (!Number.isSafeInteger(parsedAmount) || parsedAmount < 1) {
      toast.error("Informe uma quantidade válida de EB Coins.");
      return;
    }
    setSendingCoins(true);
    try {
      await sendLiveCoinsToViewer({
        senderId: me.id,
        senderNick: me.profile.nick,
        senderDisplayName: me.profile.war_name ?? me.profile.nick,
        senderRank: me.profile.rank,
        targetUserId: target.userId,
        targetNick: target.nick,
        amount: parsedAmount,
      });
      spawnGiftBurst("🪙");
      toast.success(
        `+${parsedAmount.toLocaleString("pt-BR")} EB Coins enviados para @${target.nick}!`,
      );
      await queryClient.invalidateQueries({ queryKey: ["me"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível enviar EB Coins.");
    } finally {
      setSendingCoins(false);
    }
  }

  async function handleRedeemCode(event: FormEvent) {
    event.preventDefault();
    const clean = redeemInput.trim().toUpperCase();
    if (clean.length < 3) {
      toast.error("Digite o código de prêmio.");
      return;
    }
    setRedeeming(true);
    try {
      const liveReward = await tryRedeemLiveGiftCode(clean, me.id);
      if (liveReward) {
        const parts = [
          liveReward.coins > 0 ? `+${formatCompactCoins(liveReward.coins)} EB Coins` : null,
          liveReward.deliveredItems.length > 0 ? "Kit (Banner + Moldura)" : null,
          liveReward.rank ? `Patente: ${liveReward.rank}` : null,
          liveReward.division ? `Divisão: ${liveReward.division}` : null,
        ].filter(Boolean);
        toast.success(
          `${liveReward.giftEmoji} Código ${liveReward.code} resgatado! ${parts.join(" · ")}`,
        );
        setRedeemInput("");
        spawnGiftBurst(liveReward.giftEmoji);
        await queryClient.invalidateQueries({ queryKey: ["me"] });
        return;
      }

      const { data, error } = await supabase.rpc("redeem_code", { _code: clean });
      if (error) throw new Error(error.message || "Código inválido ou já usado.");
      const parsed = data as { kind?: string; coins?: number } | null;
      toast.success(
        parsed?.kind === "cdp"
          ? "Código resgatado: seu CDP foi zerado!"
          : `Código resgatado: +${formatCompactCoins(Number(parsed?.coins ?? 0))} EB Coins!`,
      );
      setRedeemInput("");
      await queryClient.invalidateQueries({ queryKey: ["me"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível resgatar o código.");
    } finally {
      setRedeeming(false);
    }
  }

  return (
    <div className="relative space-y-4">
      {/* Efeitos visuais leves de presentes na tela */}
      {bursts.length > 0 ? (
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
          {bursts.map((b) => (
            <span
              key={b.id}
              style={{ left: `${b.leftPct}%`, bottom: "18%" }}
              className="live-gift-burst absolute text-4xl select-none"
            >
              {b.emoji}
            </span>
          ))}
        </div>
      ) : null}

      <div className="flex flex-wrap items-start justify-between gap-3">
        <PageHeader
          title="Live ao Vivo"
          subtitle="Central de Lives, Chat Exclusivo do App, Presentes Virtuais e Recompensas."
        />
        <div className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 px-3 py-1.5 text-sm font-bold tabular-nums text-primary">
          <Coins className="size-4" /> {formatCompactCoins(effectiveCoins)}
        </div>
      </div>

      {/* Mini Tabela de Recompensas recolhível fixada no topo */}
      <section className="rounded-xl border border-primary/45 bg-card overflow-hidden">
        <button
          type="button"
          onClick={() => setTableOpen((prev) => !prev)}
          aria-expanded={tableOpen}
          className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-secondary/40"
        >
          <span className="flex items-center gap-2 font-display text-base font-bold uppercase tracking-wide text-primary">
            <Gift className="size-4" /> Mini Tabela de Recompensas
          </span>
          {tableOpen ? (
            <ChevronUp className="size-4 text-muted-foreground" />
          ) : (
            <ChevronDown className="size-4 text-muted-foreground" />
          )}
        </button>

        {tableOpen ? (
          <div className="grid gap-2.5 border-t border-border p-3 sm:grid-cols-3">
            {GIFT_REWARD_TIERS.map((tier) => (
              <div
                key={tier.tier}
                className="rounded-lg border border-border bg-background/70 p-3 text-xs"
              >
                <p className="font-display text-base font-bold uppercase tracking-wide text-foreground">
                  {tier.emoji} {tier.label}
                </p>
                <p className="mt-1 leading-relaxed text-muted-foreground">{tier.summary}</p>
              </div>
            ))}
          </div>
        ) : null}
      </section>

      {/* Status da Transmissão */}
      <section
        className={`rounded-xl border p-4 ${
          liveState.isLive ? "border-destructive/60 bg-destructive/10" : "border-border bg-card"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              {liveState.isLive ? (
                <span className="live-pulse-badge inline-flex items-center gap-1.5 rounded-full bg-destructive px-2.5 py-0.5 font-display text-xs font-bold uppercase tracking-wider text-destructive-foreground">
                  <span className="live-pulse-dot size-2 rounded-full bg-destructive-foreground" />
                  AO VIVO AGORA
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background/70 px-2.5 py-0.5 font-display text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  <Radio className="size-3.5" /> OFFLINE
                </span>
              )}
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground">
                <Users className="size-3.5 text-primary" /> {viewers.length}{" "}
                {viewers.length === 1 ? "ativo no chat" : "ativos no chat"}
              </span>
            </div>
            <h2 className="mt-2 font-display text-xl font-bold uppercase tracking-wide">
              {liveState.isLive ? liveState.title : "Nenhuma transmissão ativa no momento"}
            </h2>
            {liveState.notice ? (
              <p className="mt-1 text-sm text-foreground/90">{liveState.notice}</p>
            ) : !liveState.isLive ? (
              <p className="mt-1 text-xs text-muted-foreground">
                Fique de olho no selo vermelho pulsante no topo do app! Quando a live começar, o
                link do TikTok/YouTube aparecerá aqui.
              </p>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {liveState.streamUrl ? (
              <Button asChild className="btn-glow font-bold">
                <a href={liveState.streamUrl} target="_blank" rel="noopener noreferrer">
                  Assistir Transmissão <ExternalLink className="size-4" />
                </a>
              </Button>
            ) : null}
            {me.isAdmin ? (
              <Button asChild variant="outline" size="sm">
                <Link to="/admin">Controlar Live</Link>
              </Button>
            ) : null}
          </div>
        </div>
      </section>

      {/* Painel exclusivo do Criador para enviar EB Coins a quem está ativo no chat do app */}
      {canSendCreatorCoins ? (
        <section className="rounded-xl border border-primary/50 bg-card p-4">
          <h2 className="flex items-center gap-2 font-display text-base font-bold uppercase tracking-wide text-primary">
            <Crown className="size-4" /> Enviar EB Coins (Ativos no Chat do App)
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Somente militares ativos dentro do chat da Live no app aparecem nesta lista.
          </p>
          <form
            onSubmit={(e) => void handleCreatorSendCoins(e)}
            className="mt-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_120px_auto]"
          >
            <select
              aria-label="Selecionar militar ativo no chat"
              className="h-10 rounded-md border border-input bg-background px-3 text-sm text-foreground"
              value={coinTargetId || viewers[0]?.userId || ""}
              onChange={(e) => setCoinTargetId(e.target.value)}
            >
              {viewers.length === 0 ? (
                <option value="">Nenhum usuário ativo</option>
              ) : (
                viewers.map((v) => (
                  <option key={v.userId} value={v.userId}>
                    @{v.nick} ({v.rank})
                  </option>
                ))
              )}
            </select>
            <Input
              aria-label="Quantidade de EB Coins"
              type="number"
              min={1}
              step={1}
              value={coinAmount}
              onChange={(e) => setCoinAmount(e.target.value)}
            />
            <Button
              type="submit"
              disabled={sendingCoins || viewers.length === 0}
              className="font-bold"
            >
              <Coins className="size-4" /> Enviar
            </Button>
          </form>
        </section>
      ) : null}

      {/* Chat Exclusivo do App + Presentes Virtuais */}
      <section className="rounded-xl border border-border bg-card p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold uppercase tracking-wide">
            Chat Exclusivo da Live
          </h2>
          <span className="text-[0.7rem] text-muted-foreground">
            Últimas {messages.length} mensagens
          </span>
        </div>

        <div className="max-h-80 space-y-2 overflow-y-auto rounded-lg border border-border bg-background/60 p-3">
          {messages.length === 0 ? (
            <p className="py-8 text-center text-xs text-muted-foreground">
              Seja o primeiro a mandar mensagem ou presente no chat da Live!
            </p>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                className={`rounded-lg px-3 py-2 text-xs ${
                  m.kind === "system"
                    ? "border border-primary/50 bg-primary/15 text-foreground"
                    : m.kind === "coins"
                      ? "border border-online/45 bg-online/10 text-foreground"
                      : m.kind === "gift"
                        ? "border border-primary/40 bg-secondary/70 text-foreground"
                        : "bg-card/80 text-foreground"
                }`}
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-bold text-primary">@{m.nick}</span>
                  {m.isCreator ? <CreatorVerifiedBadge compact /> : null}
                  <span className="text-[0.65rem] text-muted-foreground">{m.rank}</span>
                </div>
                <p className="mt-0.5 leading-relaxed">{m.text}</p>
              </div>
            ))
          )}
          <div ref={chatEndRef} />
        </div>

        {/* Barra de Presentes Virtuais (EB Coins) */}
        <div className="mt-3">
          <p className="mb-1.5 text-[0.68rem] font-semibold uppercase tracking-wider text-muted-foreground">
            Enviar Presente Virtual com EB Coins:
          </p>
          <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
            {LIVE_VIRTUAL_GIFTS.map((gift) => (
              <button
                key={gift.id}
                type="button"
                onClick={() => handleSendVirtualGift(gift)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-transform active:scale-95 ${gift.accentClass}`}
              >
                <span>{gift.emoji}</span>
                <span>{gift.name}</span>
                <span className="rounded bg-background/60 px-1 py-0.5 text-[0.65rem] tabular-nums">
                  {gift.costCoins}
                </span>
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleSendChat} className="mt-3 flex gap-2">
          <Input
            aria-label="Mensagem no chat da live"
            placeholder="Mande sua mensagem na Live…"
            maxLength={320}
            value={chatText}
            onChange={(e) => setChatText(e.target.value)}
          />
          <Button type="submit" disabled={!chatText.trim()} className="shrink-0 font-semibold">
            <Send className="size-4" />
            <span className="hidden sm:inline">Enviar</span>
          </Button>
        </form>
      </section>

      {/* Resgatar Código de Prêmio */}
      <section className="rounded-xl border border-border bg-card p-4">
        <h2 className="flex items-center gap-2 font-display text-base font-bold uppercase tracking-wide">
          <Ticket className="size-4 text-primary" /> Resgatar Código de Prêmio
        </h2>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Resgate códigos gerados na Live (Rosquinha, 100 Moedas, Galáxia) ou códigos promocionais.
        </p>
        <form onSubmit={(e) => void handleRedeemCode(e)} className="mt-3 flex gap-2">
          <Input
            aria-label="Código de prêmio da Live"
            placeholder="Ex.: GALAXIA-VIP2026"
            autoCapitalize="characters"
            autoComplete="off"
            maxLength={24}
            value={redeemInput}
            onChange={(e) => setRedeemInput(e.target.value.toUpperCase())}
          />
          <Button type="submit" disabled={redeeming} className="shrink-0 font-semibold">
            {redeeming ? "Validando…" : "Resgatar"}
          </Button>
        </form>

        {rewardCodes.some((c) => c.isGlobal) ? (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
            <span className="text-muted-foreground">Códigos Globais recentes:</span>
            {rewardCodes
              .filter((c) => c.isGlobal)
              .slice(0, 4)
              .map((c) => (
                <button
                  key={c.code}
                  type="button"
                  onClick={() => setRedeemInput(c.code)}
                  className="rounded-md border border-primary/45 bg-primary/10 px-2 py-0.5 font-mono font-bold text-primary hover:bg-primary/20"
                >
                  {c.giftEmoji} {c.code}
                </button>
              ))}
          </div>
        ) : null}
      </section>
    </div>
  );
}
