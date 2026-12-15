import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { memo, useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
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
import { toast } from "sonner";

import {
  communityChatQuery,
  communityEventsQuery,
  mapEventQuery,
  meQuery,
  rpcCall,
  shopQuery,
  tradeOffersQuery,
  type CommunityChatMessage,
  type CommunityEvent,
  type TradeOffer,
} from "@/lib/queries";
import { formatDateTime } from "@/lib/format";
import { parseExtraData, type CustomNickPalette } from "@/lib/app-types";
import {
  getSimulatedChatMessages,
  readDynamicBotMessages,
  recordChatMessageInHistory50,
} from "@/lib/simulated-army";
import { handleCommunityChatAutomation } from "@/lib/eb-autonomous-engine";
import { safeReadJson, safeWriteJson } from "@/lib/safe-storage";
import {
  hasClaimedFlashEvent,
  markFlashEventClaimed,
  useActiveFlashEvent,
} from "@/lib/flash-events";
import { isCreatorExclusiveCosmetic } from "@/lib/shop";
import { PageHeader } from "@/components/brand";
import { LoadMoreBar } from "@/components/load-more-bar";
import { DEFAULT_LIST_PAGE_SIZE } from "@/lib/performance";
import { ErrorBoundary } from "@/components/error-boundary";
import {
  ClickableRobloxNick,
  CreatorVerifiedBadge,
  MemberAvatar,
  NickDisplay,
  TagBadge,
  isCreatorIdentity,
} from "@/components/member-avatar";
import { EmptyState, RouteNotFound } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";

export const Route = createFileRoute("/_authenticated/comunidade")({
  head: () => ({
    meta: [
      { title: "EB EMPEROR • ID 739314350 - COMUNIDADE" },
      {
        name: "description",
        content:
          "Calendário de operações, chat geral e trocas entre militares do EB Emperor ID 739314350.",
      },
      { property: "og:title", content: "EB EMPEROR • ID 739314350 - COMUNIDADE" },
      { property: "og:type", content: "website" },
    ],
  }),
  // Loader ultra-rápido que nunca bloqueia ou falha com exceção
  loader: () => ({ ok: true }),
  component: ComunidadeRouteShell,
  notFoundComponent: RouteNotFound,
});

function ComunidadeRouteShell() {
  return (
    <ErrorBoundary moduleName="Comunidade">
      <ComunidadePage />
    </ErrorBoundary>
  );
}

const SELECT_CLASS =
  "h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring";

const CHAT_STORAGE_KEY = "eb_comunidade_chat_msgs_v3";
const EVENTS_STORAGE_KEY = "eb_comunidade_events_v3";
const TRADES_STORAGE_KEY = "eb_comunidade_trades_v3";
const BANNED_USERS_STORAGE_KEY = "eb_community_banned_users_v3";

const DEFAULT_COMMUNITY_EVENTS: CommunityEvent[] = [
  {
    id: "ev_1",
    title: "Operação Fronteira de Aço",
    description: "Treinamento tático e patrulha integrada de infantaria e cavalaria.",
    location: "Campo de Provas Militar",
    category: "Operação Tática",
    startsAt: "2026-12-15T18:00:00.000Z",
    authorNick: "rip_zio850",
    createdAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "ev_2",
    title: "TAF Oficial & Avaliação Física",
    description: "Teste de Aptidão Física obrigatório para promoção de patentes.",
    location: "Pista de Obstáculos EB",
    category: "TAF",
    startsAt: "2026-12-18T19:00:00.000Z",
    authorNick: "ComandoEB",
    createdAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "ev_3",
    title: "Reunião de Oficiais e Estratégia",
    description: "Briefing semanal do Alto Comando e planejamento de operações do grupo 739314350.",
    location: "Quartel General",
    category: "Reunião",
    startsAt: "2026-12-20T20:00:00.000Z",
    authorNick: "rip_zio850",
    createdAt: "2026-01-01T00:00:00.000Z",
  },
];

const DEFAULT_COMMUNITY_TRADES: TradeOffer[] = [
  {
    id: "tr_1",
    fromUserId: "user_tactical_1",
    fromNick: "CapMoraes",
    offerCoins: 1500,
    offerItemId: "tag_tatico",
    requestCoins: 1200,
    requestItemId: "frame_bronze",
    note: "Troco Tag Tática por Moldura Bronze ou Emperor Coins.",
    status: "open",
    acceptedByNick: null,
    createdAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "tr_2",
    fromUserId: "user_tactical_2",
    fromNick: "SgtFalcão",
    offerCoins: 800,
    offerItemId: null,
    requestCoins: 500,
    requestItemId: null,
    note: "Compro insígnias e molduras por Emperor Coins.",
    status: "open",
    acceptedByNick: null,
    createdAt: "2026-01-01T00:00:00.000Z",
  },
];

function readBannedUsers(): Set<string> {
  const parsed = safeReadJson<unknown>(BANNED_USERS_STORAGE_KEY, []);
  return Array.isArray(parsed) ? new Set(parsed as string[]) : new Set();
}

function saveBannedUser(userId: string, nick?: string): void {
  const set = readBannedUsers();
  if (userId) set.add(userId);
  if (nick) set.add(nick.trim().toLowerCase());
  safeWriteJson(BANNED_USERS_STORAGE_KEY, Array.from(set));
}

function readLocalChatMessages(): CommunityChatMessage[] {
  const parsed = safeReadJson<unknown>(CHAT_STORAGE_KEY, []);
  return Array.isArray(parsed) ? (parsed as CommunityChatMessage[]) : [];
}

function saveLocalChatMessages(msgs: CommunityChatMessage[]): void {
  safeWriteJson(CHAT_STORAGE_KEY, msgs.slice(-150));
}

function readLocalEvents(): CommunityEvent[] {
  const parsed = safeReadJson<unknown>(EVENTS_STORAGE_KEY, []);
  if (!Array.isArray(parsed) || parsed.length === 0) {
    safeWriteJson(EVENTS_STORAGE_KEY, DEFAULT_COMMUNITY_EVENTS);
    return [...DEFAULT_COMMUNITY_EVENTS];
  }
  return parsed as CommunityEvent[];
}

function saveLocalEvents(events: CommunityEvent[]): void {
  safeWriteJson(EVENTS_STORAGE_KEY, events);
}

function readLocalTrades(): TradeOffer[] {
  const parsed = safeReadJson<unknown>(TRADES_STORAGE_KEY, []);
  if (!Array.isArray(parsed) || parsed.length === 0) {
    safeWriteJson(TRADES_STORAGE_KEY, DEFAULT_COMMUNITY_TRADES);
    return [...DEFAULT_COMMUNITY_TRADES];
  }
  return parsed as TradeOffer[];
}

function saveLocalTrades(trades: TradeOffer[]): void {
  safeWriteJson(TRADES_STORAGE_KEY, trades);
}

function ComunidadePage() {
  // Estados sempre iniciados com isLoading = false e error = null para abertura instantânea em 0ms
  const isLoading = false;
  const error = null;
  void isLoading;
  void error;

  // Consultas em segundo plano com dados padrão imediatos (sem travar nem suspender a tela)
  const { data: meData } = useQuery(meQuery);
  const { data: serverEvents } = useQuery(communityEventsQuery);
  const { data: serverChat } = useQuery(communityChatQuery);
  const { data: serverTrades } = useQuery(tradeOffersQuery);
  const { data: shopData } = useQuery(shopQuery);
  const { data: mapEventData } = useQuery(mapEventQuery);

  const [simReplyNonce, setSimReplyNonce] = useState(0);

  // Estados locais alimentados do localStorage imediatamente
  const [localChat, setLocalChat] = useState<CommunityChatMessage[]>(() => readLocalChatMessages());
  const [localEvents, setLocalEvents] = useState<CommunityEvent[]>(() => readLocalEvents());
  const [localTrades, setLocalTrades] = useState<TradeOffer[]>(() => readLocalTrades());

  // Sincroniza em segundo plano quando chegam novos dados do servidor sem piscar ou apagar nada
  useEffect(() => {
    if (serverEvents && serverEvents.length > 0) {
      setLocalEvents((prev) => {
        const idMap = new Map(prev.map((e) => [e.id, e]));
        for (const ev of serverEvents) {
          if (!idMap.has(ev.id)) idMap.set(ev.id, ev);
        }
        const merged = Array.from(idMap.values());
        saveLocalEvents(merged);
        return merged;
      });
    }
  }, [serverEvents]);

  useEffect(() => {
    if (serverChat && serverChat.length > 0) {
      setLocalChat((prev) => {
        const idMap = new Map(prev.map((m) => [m.id, m]));
        for (const msg of serverChat) {
          // Remove mensagens antigas falsas usando nick do creator
          const isFakeCreator =
            msg.nick.toLowerCase() === "rip_zio850" &&
            msg.userId !== "creator_5858801016" &&
            (msg.message.includes("Mantenham a disciplina") ||
              msg.message === "Opa" ||
              msg.message === "Oi gente");
          if (!isFakeCreator && !idMap.has(msg.id)) {
            idMap.set(msg.id, msg);
          }
        }
        const merged = Array.from(idMap.values()).sort(
          (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
        );
        saveLocalChatMessages(merged);
        return merged;
      });
    }
  }, [serverChat]);

  useEffect(() => {
    if (serverTrades && serverTrades.length > 0) {
      setLocalTrades((prev) => {
        const idMap = new Map(prev.map((t) => [t.id, t]));
        for (const tr of serverTrades) {
          if (!idMap.has(tr.id)) idMap.set(tr.id, tr);
        }
        const merged = Array.from(idMap.values());
        saveLocalTrades(merged);
        return merged;
      });
    }
  }, [serverTrades]);

  // Perfil seguro com fallback para nunca dar undefined
  const me = meData ?? {
    id: "user_local",
    email: "soldado@ebperfil.local",
    profile: {
      id: "user_local",
      nick: "Militar",
      war_name: "Militar",
      display_name: "Militar",
      rank: "Soldado",
      coins: 500,
      division: "INF",
      equipped_tag: null,
      equipped_frame: null,
      roblox_id: null,
      extra_data: null,
    },
    exactCoins: "500",
    isCreator: false,
    isInstructor: false,
    isOwner: false,
    isAdmin: false,
    canRegister: true,
    globalConfig: null,
  };

  const shop = shopData ?? {
    items: [],
    owned: [],
  };

  const mapEvent = mapEventData ?? {
    themeKey: "padrao",
    eventTitle: "Operação Militar",
  };

  const [activeTab, setActiveTab] = useState<"chat" | "eventos" | "trocas">("chat");
  const simEnabled = me.globalConfig?.simulatedOnlineEnabled !== false;
  const mergedChat = useMemo(() => {
    if (activeTab !== "chat") return [];
    const simChat = getSimulatedChatMessages({
      enabled: simEnabled,
      activeEventTheme: mapEvent.themeKey,
      activeEventTitle: mapEvent.eventTitle,
      viewerNick: me.profile.nick,
    });
    const dynamicBotMsgs = simEnabled ? readDynamicBotMessages() : [];
    const bannedUsers = readBannedUsers();

    const activeChat = localChat.filter(
      (m) => !bannedUsers.has(m.userId) && !bannedUsers.has(m.nick.trim().toLowerCase()),
    );

    const dedupMap = new Map<
      string,
      CommunityChatMessage & { avatarDataUrl?: string; robloxId?: number | null }
    >();
    for (const m of [...simChat, ...dynamicBotMsgs, ...activeChat]) {
      if (!bannedUsers.has(m.userId) && !bannedUsers.has(m.nick.trim().toLowerCase())) {
        dedupMap.set(m.id, m);
      }
    }
    return Array.from(dedupMap.values()).sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
    );
  }, [
    activeTab,
    simEnabled,
    mapEvent.themeKey,
    mapEvent.eventTitle,
    me.profile.nick,
    localChat,
    simReplyNonce,
  ]);

  return (
    <>
      <PageHeader
        title="💬 EB EMPEROR • ID 739314350 - COMUNIDADE"
        subtitle="Calendário de operações, chat da tropa e central de trocas."
      />

      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as "chat" | "eventos" | "trocas")}
        className="w-full"
      >
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="chat">💬 Chat</TabsTrigger>
          <TabsTrigger value="eventos">📅 Eventos</TabsTrigger>
          <TabsTrigger value="trocas">🤝 Trocas</TabsTrigger>
        </TabsList>

        <TabsContent value="chat" className="mt-4">
          {activeTab === "chat" ? (
            <CommunityChat
              messages={mergedChat}
              currentNick={me.profile.nick}
              currentRank={me.profile.rank}
              currentRobloxId={me.profile.roblox_id}
              currentUserId={me.id}
              currentFrame={me.profile.equipped_frame}
              currentTag={me.profile.equipped_tag}
              currentExtraData={me.profile.extra_data}
              viewerIsCreator={Boolean(
                me.isCreator ||
                me.profile.roblox_id === 5858801016 ||
                me.profile.nick.trim().toLowerCase() === "rip_zio850",
              )}
              viewerIsAdmin={Boolean(me.isAdmin || me.isOwner || me.isCreator)}
              simEnabled={simEnabled}
              onBotReplied={() => setSimReplyNonce((n) => n + 1)}
              onNewMessage={(msg) => {
                setLocalChat((prev) => {
                  const next = [...prev, msg];
                  saveLocalChatMessages(next);
                  return next;
                });
              }}
              onDeleteMessage={(msgId) => {
                setLocalChat((prev) => {
                  const next = prev.filter((m) => m.id !== msgId);
                  saveLocalChatMessages(next);
                  return next;
                });
              }}
              onBanUser={(userId, nick) => {
                saveBannedUser(userId, nick);
                setLocalChat((prev) => {
                  const next = prev.filter(
                    (m) =>
                      m.userId !== userId &&
                      m.nick.trim().toLowerCase() !== nick.trim().toLowerCase(),
                  );
                  saveLocalChatMessages(next);
                  return next;
                });
              }}
            />
          ) : null}
        </TabsContent>

        <TabsContent value="eventos" className="mt-4 space-y-4">
          {activeTab === "eventos" ? (
            <CommunityEvents
              me={me}
              events={localEvents}
              onCreateEvent={(ev) => {
                setLocalEvents((prev) => {
                  const next = [ev, ...prev];
                  saveLocalEvents(next);
                  return next;
                });
              }}
              onDeleteEvent={(evId) => {
                setLocalEvents((prev) => {
                  const next = prev.filter((e) => e.id !== evId);
                  saveLocalEvents(next);
                  return next;
                });
              }}
            />
          ) : null}
        </TabsContent>

        <TabsContent value="trocas" className="mt-4 space-y-4">
          {activeTab === "trocas" ? (
            <TradeCenter
              me={me}
              trades={localTrades}
              shop={shop}
              onCreateTrade={(tr) => {
                setLocalTrades((prev) => {
                  const next = [tr, ...prev];
                  saveLocalTrades(next);
                  return next;
                });
              }}
              onAcceptTrade={(id) => {
                setLocalTrades((prev) => {
                  const next = prev.map((t) =>
                    t.id === id
                      ? {
                          ...t,
                          status: "accepted" as const,
                          acceptedByNick: me.profile.nick,
                        }
                      : t,
                  );
                  saveLocalTrades(next);
                  return next;
                });
              }}
              onCancelTrade={(id) => {
                setLocalTrades((prev) => {
                  const next = prev.map((t) =>
                    t.id === id ? { ...t, status: "cancelled" as const } : t,
                  );
                  saveLocalTrades(next);
                  return next;
                });
              }}
            />
          ) : null}
        </TabsContent>
      </Tabs>
    </>
  );
}

function CommunityChat({
  messages,
  currentNick,
  currentRank,
  currentRobloxId,
  currentUserId,
  currentFrame,
  currentTag,
  currentExtraData,
  viewerIsCreator,
  viewerIsAdmin,
  simEnabled,
  onBotReplied,
  onNewMessage,
  onDeleteMessage,
  onBanUser,
}: {
  messages: Array<CommunityChatMessage & { avatarDataUrl?: string; robloxId?: number | null }>;
  currentNick: string;
  currentRank: string;
  currentRobloxId: number | null;
  currentUserId: string;
  currentFrame: string | null;
  currentTag: string | null;
  currentExtraData: unknown;
  viewerIsCreator: boolean;
  viewerIsAdmin: boolean;
  simEnabled: boolean;
  onBotReplied: () => void;
  onNewMessage: (msg: CommunityChatMessage) => void;
  onDeleteMessage: (id: string) => void;
  onBanUser: (userId: string, nick: string) => void;
}) {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [visibleCount, setVisibleCount] = useState(DEFAULT_LIST_PAGE_SIZE);
  const lastSendAtRef = useRef(0);
  const botTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flashEvent = useActiveFlashEvent();
  const [, setClaimedTick] = useState(0);

  useEffect(() => {
    return () => {
      if (botTimerRef.current) {
        clearTimeout(botTimerRef.current);
        botTimerRef.current = null;
      }
    };
  }, []);

  const visibleMessages = messages.slice(-visibleCount);
  const hiddenOlderCount = Math.max(0, messages.length - visibleMessages.length);

  function handleSendMessage(e: FormEvent) {
    e.preventDefault();
    const cleanMsg = text.trim();
    const now = Date.now();
    if (!cleanMsg || sending || now - lastSendAtRef.current < 300) return;
    lastSendAtRef.current = now;

    setSending(true);
    const extraParsed = parseExtraData(currentExtraData);
    const isSenderCreator =
      viewerIsCreator ||
      currentRobloxId === 5858801016 ||
      currentNick.trim().toLowerCase() === "rip_zio850";

    const newChatMsg: CommunityChatMessage = {
      id: `chat_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      userId: currentUserId || (isSenderCreator ? "creator_5858801016" : "user_local"),
      nick: currentNick || "Militar",
      rank: currentRank || (isSenderCreator ? "Creator" : "Soldado"),
      equippedTag: currentTag,
      equippedFrame: currentFrame,
      equippedNickEffect: extraParsed?.equipped_nick_effect ?? null,
      nickPalette: extraParsed?.nick_palette ?? null,
      isCreatorSender: isSenderCreator,
      message: cleanMsg,
      createdAt: new Date().toISOString(),
    };

    onNewMessage(newChatMsg);
    setText("");
    recordChatMessageInHistory50(cleanMsg);
    toast.success("Mensagem publicada no chat da comunidade!");

    // Automação: @Nick descansando avisa + agenda retorno; Creator recebe respostas imediatas
    if (simEnabled) {
      if (botTimerRef.current) clearTimeout(botTimerRef.current);
      botTimerRef.current = setTimeout(() => {
        botTimerRef.current = null;
        try {
          handleCommunityChatAutomation({
            senderNick: currentNick || "Militar",
            messageText: cleanMsg,
            isCreatorSender: isSenderCreator,
          });
          onBotReplied();
        } catch {
          // Silencioso
        }
      }, 450);
    }

    // Gravação assíncrona em segundo plano sem travar o app
    void rpcCall("post_community_chat", { _message: cleanMsg }, "").catch(() => {});
    setSending(false);
  }

  const handleDeleteComment = useCallback(
    (msgId: string) => {
      onDeleteMessage(msgId);
      toast.success("🗑️ Comentário excluído com sucesso!");
      void rpcCall("delete_community_chat_message", { _message_id: msgId }, "").catch(() => {});
    },
    [onDeleteMessage],
  );

  const handleBanAccount = useCallback(
    (userId: string, nick: string) => {
      onBanUser(userId, nick);
      toast.success(`🛡️ Conta de @${nick} banida do aplicativo com sucesso!`);
      void rpcCall("ban_app_account", { _user_id: userId }, "").catch(() => {});
    },
    [onBanUser],
  );

  return (
    <div className="space-y-3">
      {flashEvent ? (
        <section className="rounded-xl border-2 border-amber-400/70 bg-gradient-to-r from-amber-500/20 via-primary/15 to-amber-500/10 p-4">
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
          ) : (
            <Button
              type="button"
              size="sm"
              onClick={() => {
                markFlashEventClaimed(flashEvent.id);
                setClaimedTick((t) => t + 1);
                toast.success(`⚡ +${flashEvent.rewardCoins} Emperor Coins resgatados!`);
              }}
              className="btn-glow mt-3 font-bold"
            >
              <Coins className="size-4 mr-1.5" /> Resgatar Chuva de Moedas Agora
            </Button>
          )}
        </section>
      ) : null}

      <section className="rounded-xl border border-border bg-card">
        <div className="max-h-[55dvh] min-h-[280px] space-y-3 overflow-y-auto p-4">
          {hiddenOlderCount > 0 ? (
            <div className="flex justify-center">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setVisibleCount((c) => c + DEFAULT_LIST_PAGE_SIZE)}
                className="h-8 text-xs font-semibold"
              >
                Carregar mais {Math.min(DEFAULT_LIST_PAGE_SIZE, hiddenOlderCount)} mensagens antigas
                ({hiddenOlderCount} restantes)
              </Button>
            </div>
          ) : null}
          {visibleMessages.length === 0 ? (
            <EmptyState>Nenhuma mensagem ainda. Seja o primeiro a falar!</EmptyState>
          ) : (
            visibleMessages.map((m) => (
              <ChatMessageItem
                key={m.id}
                message={m}
                viewerIsCreator={viewerIsCreator}
                viewerIsAdmin={viewerIsAdmin}
                onDeleteComment={handleDeleteComment}
                onBanAccount={handleBanAccount}
              />
            ))
          )}
        </div>

        <form
          onSubmit={handleSendMessage}
          className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 border-t border-border p-3"
        >
          <Input
            placeholder="Escreva no chat da comunidade..."
            maxLength={400}
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="min-h-10 text-xs"
          />
          <Button
            type="submit"
            disabled={sending || !text.trim()}
            className="btn-glow min-h-10 font-bold"
          >
            <Send className="size-3.5 mr-1" /> Enviar
          </Button>
        </form>
      </section>
    </div>
  );
}

const ChatMessageItem = memo(function ChatMessageItem({
  message: m,
  viewerIsCreator,
  viewerIsAdmin,
  onDeleteComment,
  onBanAccount,
}: {
  message: CommunityChatMessage & { avatarDataUrl?: string; robloxId?: number | null };
  viewerIsCreator: boolean;
  viewerIsAdmin: boolean;
  onDeleteComment: (id: string) => void;
  onBanAccount: (userId: string, nick: string) => void;
}) {
  const senderIsCreator =
    m.isCreatorSender ||
    m.userId === "creator_5858801016" ||
    m.nick.trim().toLowerCase() === "rip_zio850" ||
    m.rank.trim().toLowerCase() === "creator";

  const safeFrame =
    m.equippedFrame && isCreatorExclusiveCosmetic(m.equippedFrame) && !senderIsCreator
      ? null
      : m.equippedFrame;
  const safeTag =
    m.equippedTag && isCreatorExclusiveCosmetic(m.equippedTag) && !senderIsCreator
      ? null
      : m.equippedTag;
  const safeNickEffect =
    m.equippedNickEffect && isCreatorExclusiveCosmetic(m.equippedNickEffect) && !senderIsCreator
      ? null
      : m.equippedNickEffect;

  const canModerateThisMessage =
    (viewerIsCreator && !senderIsCreator) || (viewerIsAdmin && !senderIsCreator);

  const creatorCanDeleteOwnMessage = viewerIsCreator && senderIsCreator;

  return (
    <div className="relative group grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 rounded-lg border border-border/60 bg-background/60 p-3 pr-20">
      <MemberAvatar
        robloxId={m.robloxId ?? (senderIsCreator ? 5858801016 : null)}
        avatarDataUrl={m.avatarDataUrl ?? null}
        frame={safeFrame}
        className="size-10"
      />
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-semibold text-sm">
            {safeNickEffect || m.nickPalette || senderIsCreator ? (
              <NickDisplay
                name={`@${m.nick}`}
                effectId={safeNickEffect}
                customPalette={m.nickPalette ?? null}
                allowCreatorPrismatic={Boolean(senderIsCreator)}
                showCreatorBadge={senderIsCreator}
              />
            ) : (
              <ClickableRobloxNick nick={m.nick} robloxId={m.robloxId ?? null} />
            )}
          </span>
          <span className="text-xs font-medium text-primary">{m.rank || "Recruta"}</span>
          <TagBadge tag={safeTag} />
          <span className="ml-auto text-[0.68rem] text-muted-foreground">
            {formatDateTime(m.createdAt)}
          </span>
        </div>
        <p className="mt-1 text-sm text-foreground break-words">{m.message}</p>
      </div>

      {canModerateThisMessage ? (
        <div className="absolute top-2 right-2 flex items-center gap-1 opacity-90 group-hover:opacity-100">
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="size-7 text-destructive hover:bg-destructive/15"
            title="Excluir Comentário (Moderação)"
            onClick={() => onDeleteComment(m.id)}
          >
            <Trash2 className="size-3.5" />
          </Button>
          {!m.id.startsWith("sim_") && m.userId ? (
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="size-7 text-amber-500 hover:bg-amber-500/15"
              title="Banir Conta do App (Moderação)"
              onClick={() => onBanAccount(m.userId, m.nick)}
            >
              <ShieldAlert className="size-3.5" />
            </Button>
          ) : null}
        </div>
      ) : creatorCanDeleteOwnMessage ? (
        <div className="absolute top-2 right-2 flex items-center gap-1 opacity-90 group-hover:opacity-100">
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="size-7 text-destructive hover:bg-destructive/15"
            title="Excluir Meu Comentário (Creator)"
            onClick={() => onDeleteComment(m.id)}
          >
            <Trash2 className="size-3.5" />
          </Button>
        </div>
      ) : null}
    </div>
  );
});

function CommunityEvents({
  me,
  events,
  onCreateEvent,
  onDeleteEvent,
}: {
  me: { profile: { nick: string }; canRegister: boolean; isAdmin: boolean; isCreator: boolean };
  events: CommunityEvent[];
  onCreateEvent: (ev: CommunityEvent) => void;
  onDeleteEvent: (id: string) => void;
}) {
  const [title, setTitle] = useState("");
  const [location, setLocation] = useState("");
  const [category, setCategory] = useState("Operação Tática");
  const [startsAt, setStartsAt] = useState("");
  const [description, setDescription] = useState("");
  const [visibleEventsCount, setVisibleEventsCount] = useState(DEFAULT_LIST_PAGE_SIZE);
  const visibleEvents = events.slice(0, visibleEventsCount);

  const canPublish = Boolean(me.canRegister || me.isAdmin || me.isCreator);

  function handleCreateEvent(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;

    const newEv: CommunityEvent = {
      id: `ev_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: title.trim(),
      description: description.trim() || "Operação militar agendada no EB Emperor.",
      location: location.trim() || "Quartel General",
      category: category.trim() || "Operação Tática",
      startsAt: startsAt || new Date().toISOString(),
      authorNick: me.profile.nick || "rip_zio850",
      createdAt: new Date().toISOString(),
    };

    onCreateEvent(newEv);
    setTitle("");
    setLocation("");
    setDescription("");
    toast.success("📅 Evento agendado no calendário com sucesso!");
    void rpcCall(
      "create_community_event",
      {
        _title: newEv.title,
        _description: newEv.description,
        _location: newEv.location,
        _category: newEv.category,
        _starts_at: newEv.startsAt,
      },
      "",
    ).catch(() => {});
  }

  return (
    <>
      {canPublish ? (
        <form
          onSubmit={handleCreateEvent}
          className="space-y-3 rounded-xl border border-border bg-card p-4"
        >
          <h2 className="flex items-center gap-2 font-display text-lg font-bold uppercase tracking-wide">
            <Plus className="size-4 text-primary" /> Agendar Novo Evento / Operação
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="ev-title">Título do Evento</Label>
              <Input
                id="ev-title"
                required
                maxLength={80}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex.: Treinamento de Tiro e Tático"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="ev-loc">Local no Roblox</Label>
              <Input
                id="ev-loc"
                required
                maxLength={80}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Ex.: Base Principal / Estande de Tiro"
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
              placeholder="Instruções para o fardamento e requisitos"
            />
          </div>
          <Button type="submit" className="btn-glow w-full font-semibold">
            Publicar no Calendário
          </Button>
        </form>
      ) : null}

      {visibleEvents.length === 0 ? (
        <EmptyState>Nenhum evento agendado no calendário.</EmptyState>
      ) : (
        <>
          <ul className="space-y-3">
            {visibleEvents.map((ev) => (
              <li key={ev.id} className="relative rounded-xl border border-border bg-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="rounded-md bg-primary/15 px-2 py-0.5 text-[0.7rem] font-semibold text-primary">
                    {ev.category}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                      Por @{ev.authorNick}
                      {isCreatorIdentity(null, ev.authorNick) ? (
                        <CreatorVerifiedBadge compact />
                      ) : null}
                    </span>
                    {me.isAdmin || me.isCreator ? (
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="size-7 text-muted-foreground hover:text-destructive"
                        title="Excluir Evento"
                        onClick={() => onDeleteEvent(ev.id)}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    ) : null}
                  </div>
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
          <LoadMoreBar
            shownCount={visibleEvents.length}
            totalCount={events.length}
            itemLabel="eventos"
            onLoadMore={() => setVisibleEventsCount((c) => c + DEFAULT_LIST_PAGE_SIZE)}
          />
        </>
      )}
    </>
  );
}

function TradeCenter({
  me,
  trades,
  shop,
  onCreateTrade,
  onAcceptTrade,
  onCancelTrade,
}: {
  me: { id: string; profile: { nick: string; coins: number }; isAdmin: boolean };
  trades: TradeOffer[];
  shop: {
    items: Array<{ id: string; name: string }>;
    owned: string[];
  };
  onCreateTrade: (tr: TradeOffer) => void;
  onAcceptTrade: (id: string) => void;
  onCancelTrade: (id: string) => void;
}) {
  const [offerCoins, setOfferCoins] = useState("0");
  const [offerItem, setOfferItem] = useState("");
  const [requestCoins, setRequestCoins] = useState("200");
  const [requestItem, setRequestItem] = useState("");
  const [note, setNote] = useState("");
  const [visibleTradesCount, setVisibleTradesCount] = useState(DEFAULT_LIST_PAGE_SIZE);
  const visibleTrades = trades.slice(0, visibleTradesCount);

  const itemName = (id: string | null) =>
    id ? (shop.items.find((i) => i.id === id)?.name ?? id) : null;

  function handleCreateTrade(e: FormEvent) {
    e.preventDefault();
    const newTrade: TradeOffer = {
      id: `tr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      fromUserId: me.id || "user_local",
      fromNick: me.profile.nick || "Militar",
      offerCoins: Number(offerCoins) || 0,
      offerItemId: offerItem || null,
      requestCoins: Number(requestCoins) || 0,
      requestItemId: requestItem || null,
      note: note.trim() || "Proposta de troca direta entre militares.",
      status: "open",
      acceptedByNick: null,
      createdAt: new Date().toISOString(),
    };

    onCreateTrade(newTrade);
    setNote("");
    setOfferItem("");
    setRequestItem("");
    toast.success("🤝 Oferta de troca publicada com sucesso!");
    void rpcCall(
      "create_trade_offer",
      {
        _offer_coins: newTrade.offerCoins,
        _offer_item: newTrade.offerItemId,
        _request_coins: newTrade.requestCoins,
        _request_item: newTrade.requestItemId,
        _note: newTrade.note,
      },
      "",
    ).catch(() => {});
  }

  return (
    <>
      <form
        onSubmit={handleCreateTrade}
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
        <Button type="submit" className="btn-glow w-full font-semibold">
          Publicar Oferta de Troca
        </Button>
      </form>

      {visibleTrades.length === 0 ? (
        <EmptyState>Nenhuma oferta de troca aberta no momento.</EmptyState>
      ) : (
        <>
          <ul className="space-y-3">
            {visibleTrades.map((tr) => (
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
                      {[
                        tr.offerCoins > 0 ? `${tr.offerCoins} Coins` : null,
                        itemName(tr.offerItemId),
                      ]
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
                      <Button size="sm" className="btn-glow" onClick={() => onAcceptTrade(tr.id)}>
                        <MessageSquare className="size-3.5 mr-1" /> Aceitar Troca
                      </Button>
                    ) : null}
                    {tr.fromUserId === me.id || me.isAdmin ? (
                      <Button size="sm" variant="outline" onClick={() => onCancelTrade(tr.id)}>
                        Cancelar
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
          <LoadMoreBar
            shownCount={visibleTrades.length}
            totalCount={trades.length}
            itemLabel="ofertas"
            onLoadMore={() => setVisibleTradesCount((c) => c + DEFAULT_LIST_PAGE_SIZE)}
          />
        </>
      )}
    </>
  );
}
