import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import {
  CalendarDays,
  Coins,
  Handshake,
  MapPin,
  MessageSquare,
  Plus,
  Send,
  ShieldAlert,
  Trash2,
  Zap,
} from "lucide-react";

import {
  communityChatQuery,
  communityEventsQuery,
  mapEventQuery,
  meQuery,
  rpcCall,
  shopQuery,
  tradeOffersQuery,
} from "@/lib/queries";
import { formatDateTime } from "@/lib/format";
import { useAction } from "@/hooks/use-action";
import type { CustomNickPalette } from "@/lib/app-types";
import {
  getSimulatedChatMessages,
  recordChatMessageInHistory100,
  triggerBotInteractionsForMessage,
} from "@/lib/simulated-army";
import { pushLiveNotification } from "@/lib/notifications";
import {
  hasClaimedFlashEvent,
  markFlashEventClaimed,
  useActiveFlashEvent,
} from "@/lib/flash-events";
import { hasCreatorPrismaticAccess, isCreatorExclusiveCosmetic } from "@/lib/shop";
import { PageHeader } from "@/components/brand";
import {
  CreatorVerifiedBadge,
  MemberAvatar,
  NickDisplay,
  TagBadge,
  isCreatorIdentity,
} from "@/components/member-avatar";
import { EmptyState, RouteError, RouteNotFound } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";

export const Route = createFileRoute("/_authenticated/comunidade")({
  head: () => ({
    meta: [
      { title: "Comunidade — EB Perfil" },
      {
        name: "description",
        content: "Calendário de eventos, chat geral e trocas entre militares do EB Emperor.",
      },
      { property: "og:title", content: "Comunidade — EB Perfil" },
      { property: "og:type", content: "website" },
    ],
  }),
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(meQuery).catch(() => null),
      context.queryClient.ensureQueryData(communityEventsQuery).catch(() => []),
      context.queryClient.ensureQueryData(communityChatQuery).catch(() => []),
      context.queryClient.ensureQueryData(tradeOffersQuery).catch(() => []),
      context.queryClient.ensureQueryData(shopQuery).catch(() => null),
      context.queryClient.ensureQueryData(mapEventQuery).catch(() => null),
    ]),
  component: ComunidadePage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

const SELECT_CLASS =
  "h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring";

function ComunidadePage() {
  const { data: me } = useSuspenseQuery(meQuery);
  const { data: events } = useSuspenseQuery(communityEventsQuery);
  const { data: chat } = useSuspenseQuery(communityChatQuery);
  const { data: trades } = useSuspenseQuery(tradeOffersQuery);
  const { data: shop } = useSuspenseQuery(shopQuery);
  const { data: mapEvent } = useSuspenseQuery(mapEventQuery);
  const [simReplyNonce, setSimReplyNonce] = useState(0);

  const simEnabled = me.globalConfig?.simulatedOnlineEnabled !== false;
  const simChat = getSimulatedChatMessages({
    enabled: simEnabled,
    activeEventTheme: mapEvent.themeKey,
    activeEventTitle: mapEvent.eventTitle,
    viewerNick: me.profile.nick,
  });
  void simReplyNonce;
  const mergedChat = [...simChat, ...chat].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
  );

  return (
    <>
      <PageHeader
        title="💬 Comunidade"
        subtitle="Calendário de operações, chat da tropa e central de trocas."
      />

      <Tabs defaultValue="chat">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="chat">💬 Chat</TabsTrigger>
          <TabsTrigger value="eventos">📅 Eventos</TabsTrigger>
          <TabsTrigger value="trocas">🤝 Trocas</TabsTrigger>
        </TabsList>

        <TabsContent value="chat" className="mt-4">
          <CommunityChat
            messages={mergedChat}
            currentNick={me.profile.nick}
            currentRobloxId={me.profile.roblox_id}
            simEnabled={simEnabled}
            onBotReplied={() => setSimReplyNonce((n) => n + 1)}
          />
        </TabsContent>

        <TabsContent value="eventos" className="mt-4 space-y-4">
          <CommunityEvents me={me} events={events} />
        </TabsContent>

        <TabsContent value="trocas" className="mt-4 space-y-4">
          <TradeCenter me={me} trades={trades} shop={shop} />
        </TabsContent>
      </Tabs>
    </>
  );
}

function CommunityChat({
  messages,
  currentNick,
  currentRobloxId,
  simEnabled,
  onBotReplied,
}: {
  messages: Array<{
    id: string;
    userId: string;
    nick: string;
    rank: string;
    equippedTag: string | null;
    equippedFrame: string | null;
    equippedNickEffect?: string | null;
    nickPalette?: CustomNickPalette | null;
    isCreatorSender?: boolean;
    message: string;
    createdAt: string;
    avatarDataUrl?: string;
  }>;
  currentNick: string;
  currentRobloxId: number | null;
  simEnabled: boolean;
  onBotReplied: () => void;
}) {
  const [text, setText] = useState("");
  const viewerIsCreator = isCreatorIdentity(currentRobloxId, currentNick);

  const deleteMessageAction = useAction(
    (msgId: string) =>
      rpcCall("delete_community_chat_message", { _message_id: msgId }, "Erro ao excluir mensagem."),
    { refresh: ["community-chat"], success: () => "🗑️ Mensagem excluída pelo Creator!" },
  );

  const banAccountAction = useAction(
    (userId: string) => rpcCall("ban_app_account", { _user_id: userId }, "Erro ao banir conta."),
    { refresh: ["community-chat", "directory"], success: () => "🛡️ Conta banida do aplicativo!" },
  );

  const claimFlashAction = useAction(
    async (answer?: string) => {
      if (!flashEvent) throw new Error("Nenhum evento relâmpago ativo.");
      if (hasClaimedFlashEvent(flashEvent.id)) {
        throw new Error("Você já resgatou este prêmio!");
      }
      if (
        flashEvent.kind === "military_quiz" &&
        flashEvent.correctOption &&
        answer !== flashEvent.correctOption
      ) {
        throw new Error("Resposta incorreta! Tente outra opção.");
      }
      await rpcCall(
        "post_community_chat",
        {
          _message:
            flashEvent.kind === "coin_rain"
              ? `🪙 Peguei +${flashEvent.rewardCoins} Emperor Coins na Chuva de Moedas!`
              : `🎯 Acertei o Quiz Militar (${answer ?? ""}) e ganhei +${flashEvent.rewardCoins} Emperor Coins!`,
        },
        "Erro ao registrar prêmio.",
      );
      markFlashEventClaimed(flashEvent.id);
      pushLiveNotification({
        kind: "event",
        title: "Prêmio de Evento Relâmpago!",
        message: `Você recebeu +${flashEvent.rewardCoins} Emperor Coins em "${flashEvent.title}".`,
        showToast: true,
      });
      setClaimedTick((t) => t + 1);
      return flashEvent.rewardCoins;
    },
    {
      refresh: ["community-chat", "me"],
      success: (coins) => `⚡ +${coins} Emperor Coins resgatados no evento relâmpago!`,
    },
  );

  const post = useAction(
    async () => {
      const cleanMsg = text.trim();
      await rpcCall(
        "post_community_chat",
        { _message: cleanMsg },
        "Não foi possível enviar a mensagem.",
      );
      recordChatMessageInHistory100(cleanMsg);
      return cleanMsg;
    },
    {
      refresh: ["community-chat"],
      success: (sentMessage) => {
        setText("");
        if (simEnabled && sentMessage) {
          const isCreatorSender =
            currentRobloxId === 5858801016 || currentNick.trim().toLowerCase() === "rip_zio850";
          const replies = triggerBotInteractionsForMessage({
            senderNick: currentNick,
            messageText: sentMessage,
            replyCount: isCreatorSender ? 3 : 2,
          });
          if (replies.length > 0) {
            pushLiveNotification({
              kind: "mention",
              title: `${replies.length} militares responderam @${currentNick}`,
              message: `${replies[0]!.nick}: ${replies[0]!.message.slice(0, 90)}`,
              showToast: true,
            });
            onBotReplied();
          }
        }
        return "Mensagem enviada!";
      },
    },
  );

  function submit(e: FormEvent) {
    e.preventDefault();
    if (text.trim()) post.mutate(undefined);
  }

  return (
    <div className="space-y-3">
      {flashEvent ? (
        <section className="rounded-xl border-2 border-amber-400/70 bg-gradient-to-r from-amber-500/20 via-primary/15 to-amber-500/10 p-4 shadow-lg">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="flex items-center gap-1.5 font-display text-base font-bold uppercase tracking-wide text-amber-300">
                <Zap className="size-4 text-amber-400" />
                {flashEvent.title}
              </p>
              <p className="mt-0.5 text-xs text-foreground">{flashEvent.prompt}</p>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/50 bg-amber-400/20 px-2.5 py-1 text-xs font-bold text-amber-200">
              <Coins className="size-3.5" /> +{flashEvent.rewardCoins} Coins
            </span>
          </div>

          {hasClaimedFlashEvent(flashEvent.id) ? (
            <p className="mt-2.5 text-xs font-bold text-emerald-300">
              ✅ Recompensa já resgatada por você neste evento relâmpago!
            </p>
          ) : flashEvent.kind === "military_quiz" && flashEvent.options?.length ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {flashEvent.options.map((opt) => (
                <Button
                  key={opt}
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={claimFlashAction.isPending}
                  onClick={() => claimFlashAction.mutate(opt)}
                  className="border-amber-400/50 bg-background/70 text-xs font-bold hover:bg-amber-400/20"
                >
                  {opt}
                </Button>
              ))}
            </div>
          ) : (
            <Button
              type="button"
              size="sm"
              disabled={claimFlashAction.isPending}
              onClick={() => claimFlashAction.mutate(undefined)}
              className="btn-glow mt-3 font-bold"
            >
              <Coins className="size-4 mr-1.5" /> Resgatar Chuva de Moedas Agora
            </Button>
          )}
        </section>
      ) : null}

      <section className="rounded-xl border border-border bg-card">
        <div className="max-h-[52dvh] min-h-[260px] space-y-3 overflow-y-auto p-4">
          {messages.length === 0 ? (
            <EmptyState>Nenhuma mensagem ainda. Seja o primeiro a falar!</EmptyState>
          ) : (
            messages.map((m) => {
              const senderIsCreator = hasCreatorPrismaticAccess(null, m.rank, m.nick);
              const safeFrame =
                m.equippedFrame && isCreatorExclusiveCosmetic(m.equippedFrame) && !senderIsCreator
                  ? null
                  : m.equippedFrame;
              const safeTag =
                m.equippedTag && isCreatorExclusiveCosmetic(m.equippedTag) && !senderIsCreator
                  ? null
                  : m.equippedTag;
              const safeNickEffect =
                m.equippedNickEffect &&
                isCreatorExclusiveCosmetic(m.equippedNickEffect) &&
                !senderIsCreator
                  ? null
                  : m.equippedNickEffect;
              return (
                <div
                  key={m.id}
                  className="relative group grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 rounded-lg border border-border/60 bg-background/60 p-3 pr-20"
                >
                  <MemberAvatar
                    robloxId={null}
                    avatarDataUrl={m.avatarDataUrl ?? null}
                    frame={safeFrame}
                    className="size-10"
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-sm">
                        <NickDisplay
                          name={`@${m.nick}`}
                          effectId={safeNickEffect}
                          customPalette={m.nickPalette ?? null}
                          allowCreatorPrismatic={Boolean(m.isCreatorSender || senderIsCreator)}
                          showCreatorBadge={
                            isCreatorIdentity(null, m.nick, m.rank) ||
                            Boolean(m.isCreatorSender || senderIsCreator)
                          }
                        />
                      </span>
                      <span className="text-xs font-medium text-primary">{m.rank}</span>
                      <TagBadge tag={safeTag} />
                      <span className="ml-auto text-[0.68rem] text-muted-foreground">
                        {formatDateTime(m.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-foreground break-words">{m.message}</p>
                  </div>
                  {viewerIsCreator ? (
                    <div className="absolute top-2 right-2 flex items-center gap-1 opacity-80 group-hover:opacity-100">
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="size-7 text-destructive hover:bg-destructive/10"
                        title="Excluir Comentário (Creator)"
                        disabled={deleteMessageAction.isPending}
                        onClick={() => deleteMessageAction.mutate(m.id)}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                      {!m.id.startsWith("sim_") && m.userId ? (
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="size-7 text-amber-500 hover:bg-amber-500/10"
                          title="Banir Conta do App (Creator)"
                          disabled={banAccountAction.isPending}
                          onClick={() => banAccountAction.mutate(m.userId)}
                        >
                          <ShieldAlert className="size-3.5" />
                        </Button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              );
            })
          )}
        </div>

        <form
          onSubmit={submit}
          className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 border-t border-border p-3"
        >
          <Input
            placeholder="Escreva no chat da comunidade EB Emperor..."
            maxLength={400}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <Button type="submit" disabled={post.isPending || !text.trim()} className="btn-glow">
            <Send /> Enviar
          </Button>
        </form>
      </section>
    </div>
  );
}

function CommunityEvents({
  me,
  events,
}: {
  me: { canRegister: boolean };
  events: Array<{
    id: string;
    title: string;
    description: string;
    location: string;
    category: string;
    startsAt: string;
    authorNick: string;
  }>;
}) {
  const [title, setTitle] = useState("");
  const [location, setLocation] = useState("");
  const [category, setCategory] = useState("Operação Tática");
  const [startsAt, setStartsAt] = useState("");
  const [description, setDescription] = useState("");

  const create = useAction(
    () =>
      rpcCall(
        "create_community_event",
        {
          _title: title,
          _description: description,
          _location: location,
          _category: category,
          _starts_at: startsAt || new Date(Date.now() + 86_400_000).toISOString(),
        },
        "Não foi possível criar o evento.",
      ),
    {
      refresh: ["community-events"],
      success: () => {
        setTitle("");
        setLocation("");
        setDescription("");
        setStartsAt("");
        return "Evento adicionado ao calendário!";
      },
    },
  );

  return (
    <>
      {me.canRegister ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            create.mutate(undefined);
          }}
          className="space-y-3 rounded-xl border border-border bg-card p-4"
        >
          <h2 className="flex items-center gap-2 font-display text-lg font-bold uppercase tracking-wide">
            <Plus className="size-4 text-primary" /> Agendar Evento / Operação
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="ev-title">Título</Label>
              <Input
                id="ev-title"
                placeholder="Ex.: Operação Trovão"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="ev-loc">Local</Label>
              <Input
                id="ev-loc"
                placeholder="Quartel General / Selva"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                required
              />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="ev-cat">Tipo</Label>
              <Input id="ev-cat" value={category} onChange={(e) => setCategory(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="ev-date">Data e Hora</Label>
              <Input
                id="ev-date"
                type="datetime-local"
                value={startsAt}
                onChange={(e) => setStartsAt(e.target.value)}
              />
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor="ev-desc">Detalhes</Label>
            <Textarea
              id="ev-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <Button type="submit" disabled={create.isPending} className="w-full font-semibold">
            Publicar no Calendário
          </Button>
        </form>
      ) : null}

      {events.length === 0 ? (
        <EmptyState>Nenhum evento agendado no calendário.</EmptyState>
      ) : (
        <ul className="space-y-3">
          {events.map((ev) => (
            <li key={ev.id} className="rounded-xl border border-border bg-card p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="rounded-md bg-primary/15 px-2 py-0.5 text-[0.7rem] font-semibold text-primary">
                  {ev.category}
                </span>
                <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                  Por @{ev.authorNick}
                  {isCreatorIdentity(null, ev.authorNick) ? <CreatorVerifiedBadge compact /> : null}
                </span>
              </div>
              <h3 className="mt-2 font-display text-xl font-bold uppercase tracking-wide">
                {ev.title}
              </h3>
              <p className="mt-1 text-sm text-muted-foreground">{ev.description}</p>
              <div className="mt-3 flex flex-wrap gap-4 text-xs text-muted-foreground">
                <span className="flex items-center gap-1">
                  <CalendarDays className="size-3.5 text-primary" />
                  {formatDateTime(ev.startsAt)}
                </span>
                <span className="flex items-center gap-1">
                  <MapPin className="size-3.5 text-primary" />
                  {ev.location}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function TradeCenter({
  me,
  trades,
  shop,
}: {
  me: { id: string; profile: { coins: number }; isAdmin: boolean };
  trades: Array<{
    id: string;
    fromUserId: string;
    fromNick: string;
    offerCoins: number;
    offerItemId: string | null;
    requestCoins: number;
    requestItemId: string | null;
    note: string;
    status: "open" | "accepted" | "cancelled";
    acceptedByNick: string | null;
    createdAt: string;
  }>;
  shop: {
    items: Array<{ id: string; name: string }>;
    owned: string[];
  };
}) {
  const [offerCoins, setOfferCoins] = useState("0");
  const [offerItem, setOfferItem] = useState("");
  const [requestCoins, setRequestCoins] = useState("200");
  const [requestItem, setRequestItem] = useState("");
  const [note, setNote] = useState("");

  const itemName = (id: string | null) =>
    id ? (shop.items.find((i) => i.id === id)?.name ?? id) : null;

  const createTrade = useAction(
    () =>
      rpcCall(
        "create_trade_offer",
        {
          _offer_coins: Number(offerCoins) || 0,
          _offer_item: offerItem || null,
          _request_coins: Number(requestCoins) || 0,
          _request_item: requestItem || null,
          _note: note,
        },
        "Não foi possível publicar a troca.",
      ),
    {
      refresh: ["trade-offers", "me", "shop"],
      success: () => {
        setNote("");
        setOfferItem("");
        return "Oferta de troca publicada!";
      },
    },
  );

  const acceptTrade = useAction(
    (id: string) =>
      rpcCall("accept_trade_offer", { _id: id }, "Não foi possível concluir a troca."),
    { refresh: ["trade-offers", "me", "shop"], success: () => "🤝 Troca concluída com sucesso!" },
  );

  const cancelTrade = useAction(
    (id: string) => rpcCall("cancel_trade_offer", { _id: id }, "Não foi possível cancelar."),
    { refresh: ["trade-offers"], success: () => "Oferta cancelada." },
  );

  return (
    <>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          createTrade.mutate(undefined);
        }}
        className="space-y-3 rounded-xl border border-border bg-card p-4"
      >
        <h2 className="flex items-center gap-2 font-display text-lg font-bold uppercase tracking-wide">
          <Handshake className="size-4 text-primary" /> Criar Oferta de Troca
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="tr-off-coins">Você oferece (Coins)</Label>
            <Input
              id="tr-off-coins"
              inputMode="numeric"
              value={offerCoins}
              onChange={(e) => setOfferCoins(e.target.value.replace(/\D/g, ""))}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="tr-off-item">Você oferece (Item seu)</Label>
            <select
              id="tr-off-item"
              className={SELECT_CLASS}
              value={offerItem}
              onChange={(e) => setOfferItem(e.target.value)}
            >
              <option value="" className="bg-card">
                Nenhum item
              </option>
              {shop.owned
                .filter((id) => !isCreatorExclusiveCosmetic(id))
                .map((id) => (
                  <option key={id} value={id} className="bg-card">
                    {itemName(id)}
                  </option>
                ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="tr-req-coins">Você pede (Coins)</Label>
            <Input
              id="tr-req-coins"
              inputMode="numeric"
              value={requestCoins}
              onChange={(e) => setRequestCoins(e.target.value.replace(/\D/g, ""))}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="tr-req-item">Você pede (Item)</Label>
            <select
              id="tr-req-item"
              className={SELECT_CLASS}
              value={requestItem}
              onChange={(e) => setRequestItem(e.target.value)}
            >
              <option value="" className="bg-card">
                Nenhum item
              </option>
              {shop.items
                .filter((item) => !isCreatorExclusiveCosmetic(item.id))
                .map((item) => (
                  <option key={item.id} value={item.id} className="bg-card">
                    {item.name}
                  </option>
                ))}
            </select>
          </div>
        </div>
        <Input
          placeholder="Observação opcional (ex.: negociável)"
          maxLength={140}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        <Button type="submit" disabled={createTrade.isPending} className="w-full font-semibold">
          Publicar Oferta de Troca
        </Button>
      </form>

      {trades.length === 0 ? (
        <EmptyState>Nenhuma oferta de troca aberta no momento.</EmptyState>
      ) : (
        <ul className="space-y-3">
          {trades.map((tr) => (
            <li key={tr.id} className="rounded-xl border border-border bg-card p-4 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  @{tr.fromNick}
                  {isCreatorIdentity(null, tr.fromNick) ? <CreatorVerifiedBadge compact /> : null}
                </span>
                <span className="text-xs text-muted-foreground">
                  {tr.status === "open"
                    ? "🟢 Aberta"
                    : tr.status === "accepted"
                      ? `✅ Aceita por @${tr.acceptedByNick ?? ""}`
                      : "❌ Cancelada"}
                </span>
              </div>
              <div className="mt-2 grid gap-2 rounded-lg border border-border/60 bg-background/60 p-3 text-xs sm:grid-cols-2">
                <div>
                  <p className="text-muted-foreground">Oferece:</p>
                  <p className="font-semibold text-primary">
                    {[tr.offerCoins > 0 ? `${tr.offerCoins} Coins` : null, itemName(tr.offerItemId)]
                      .filter(Boolean)
                      .join(" + ") || "—"}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">Em troca de:</p>
                  <p className="font-semibold">
                    {[
                      tr.requestCoins > 0 ? `${tr.requestCoins} Coins` : null,
                      itemName(tr.requestItemId),
                    ]
                      .filter(Boolean)
                      .join(" + ") || "Presente"}
                  </p>
                </div>
              </div>
              {tr.note ? <p className="mt-2 text-xs text-muted-foreground">{tr.note}</p> : null}
              {tr.status === "open" ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  {tr.fromUserId !== me.id ? (
                    <Button
                      size="sm"
                      className="btn-glow"
                      disabled={acceptTrade.isPending}
                      onClick={() => acceptTrade.mutate(tr.id)}
                    >
                      <MessageSquare className="size-3.5" /> Aceitar Troca
                    </Button>
                  ) : null}
                  {tr.fromUserId === me.id || me.isAdmin ? (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={cancelTrade.isPending}
                      onClick={() => cancelTrade.mutate(tr.id)}
                    >
                      Cancelar
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
