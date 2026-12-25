import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Suspense, lazy, useState, type FormEvent } from "react";
import {
  Award,
  Bot,
  Coins,
  Crown,
  Download,
  Image as ImageIcon,
  Lock,
  Palette,
  Paperclip,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  Wrench,
} from "lucide-react";
import { toast } from "sonner";

const LazyMechanicPanelSection = lazy(() =>
  import("@/components/mechanic-panel-section").then((m) => ({
    default: m.MechanicPanelSection,
  })),
);

const LazyCreatorLiveAdminPanel = lazy(() =>
  import("@/components/creator-live-admin").then((m) => ({
    default: m.CreatorLiveAdminPanel,
  })),
);

import { supabase } from "@/integrations/supabase/client";
import { askAdminAi } from "@/lib/ai.functions";
import type { AdminAttachment } from "@/lib/ai.server";
import { parseExtraData, type EventShopRewardType, type TicketStatus } from "@/lib/app-types";
import { DIVISIONS, divisionInfo } from "@/lib/divisions";
import { CREATOR_ROBLOX_ID, TRAINING_STATUS_LABEL, grantableRanks } from "@/lib/ranks";
import { adminQuery, meQuery, rpcCall, studioQuery, type AdminData, type Me } from "@/lib/queries";
import { formatCompactCoins, formatDate, formatDateTime } from "@/lib/format";
import {
  ALL_BANNERS_LIST,
  SECRET_BANNER_ID,
  SUPREME_CREATOR_BANNER_ID,
  actionError,
  formatBRL,
  parseBRL,
  PIX_KEY,
} from "@/lib/shop";
import { DEFAULT_LIST_PAGE_SIZE, useDebouncedValue } from "@/lib/performance";
import { useAction } from "@/hooks/use-action";
import {
  fetchMemberDiscordTarget,
  useProfileDiscordWebhook,
} from "@/hooks/use-profile-discord-webhook";
import {
  clampProposalCoins,
  clampProposalDiscountPct,
  createTeamProposal,
  readPatrolLogs,
  readTeamProposals,
  reviewTeamProposal,
  runAdminSuportePatrol,
  useAutonomousSnapshot,
} from "@/lib/eb-autonomous-engine";
import { PageHeader } from "@/components/brand";
import { ErrorBoundary } from "@/components/error-boundary";
import { LoadMoreBar } from "@/components/load-more-bar";
import { EmptyState, RouteError, RouteNotFound, TabSkeleton } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({
    meta: [
      { title: "Admin & Banco — EB Perfil" },
      { name: "description", content: "Área restrita do comando do EB Emperor." },
      { name: "robots", content: "noindex" },
    ],
  }),
  loader: ({ context }) => {
    void context.queryClient.prefetchQuery(meQuery);
  },
  component: AdminRouteShell,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function AdminRouteShell() {
  return (
    <ErrorBoundary moduleName="Painel Admin">
      <AdminPage />
    </ErrorBoundary>
  );
}

const CARD = "rounded-xl border border-border bg-card p-5";
const SECTION_TITLE = "font-display text-lg font-bold uppercase tracking-wide";
const SELECT_CLASS =
  "h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring";

function AdminPage() {
  const { data: me } = useSuspenseQuery(meQuery);
  const [activeTab, setActiveTab] = useState("cofre");
  const { data, isPending, isError } = useQuery({ ...adminQuery, enabled: me.isAdmin });
  const { data: studioData } = useQuery({ ...studioQuery, enabled: me.isCreator });
  const autoSnap = useAutonomousSnapshot();
  const pendingStudioApprovals =
    studioData?.approvals.filter((a) => a.status === "pending").length ?? 0;

  if (!me.isAdmin) {
    return (
      <>
        <PageHeader title="Admin & Banco" />
        <EmptyState>
          Esta área é exclusiva do Creator e Admins reais autorizados. Contas de setor como Admin
          Suporte atuam somente na patrulha de moderação e não possuem acesso ao Painel Admin.
        </EmptyState>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="🏦 Painel Admin & Cofre"
        subtitle="Cofre Pix, Loja de Eventos, Suporte, Membros, Auditoria Anti-Admin Abuser e IA Admin."
      />
      {me.isCreator && pendingStudioApprovals > 0 ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/50 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
          <span className="font-semibold">
            👑 Existem {pendingStudioApprovals}{" "}
            {pendingStudioApprovals === 1
              ? "criação com nome protegido aguardando sua aprovação"
              : "criações com nome protegido aguardando sua aprovação"}{" "}
            no Estúdio.
          </span>
          <Button asChild size="sm" variant="secondary">
            <Link to="/estudio">
              <Palette className="size-3.5" /> Abrir Estúdio
            </Link>
          </Button>
        </div>
      ) : null}
      {isPending && !data ? (
        <TabSkeleton />
      ) : isError || !data ? (
        <EmptyState>Não foi possível carregar. Verifique sua conexão e tente de novo.</EmptyState>
      ) : (
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="flex w-full justify-start overflow-x-auto [scrollbar-width:none]">
            <TabsTrigger value="cofre" className="gap-1.5">
              🏦 Cofre
              {data.orders.length > 0 ? (
                <span className="inline-flex size-4 items-center justify-center rounded-full bg-primary text-[0.65rem] font-bold text-primary-foreground">
                  {data.orders.length}
                </span>
              ) : null}
            </TabsTrigger>
            <TabsTrigger value="eventos">🎪 Eventos</TabsTrigger>
            <TabsTrigger value="live">📺 Live</TabsTrigger>
            <TabsTrigger value="suporte" className="gap-1.5">
              🎫 Suporte
              {data.tickets.filter((t) => t.status !== "resolvido").length > 0 ? (
                <span className="inline-flex size-4 items-center justify-center rounded-full bg-primary text-[0.65rem] font-bold text-primary-foreground">
                  {data.tickets.filter((t) => t.status !== "resolvido").length}
                </span>
              ) : null}
            </TabsTrigger>
            <TabsTrigger value="membros">👥 Membros</TabsTrigger>
            <TabsTrigger value="assinantes">👑 Assinantes da Loja</TabsTrigger>
            <TabsTrigger value="auditoria">🛡️ Auditoria</TabsTrigger>
            <TabsTrigger value="equipe_eb" className="gap-1.5">
              ⚡ Equipe EB
              {autoSnap.pendingProposalsCount > 0 ? (
                <span className="inline-flex size-4 items-center justify-center rounded-full bg-amber-500 text-[0.65rem] font-bold text-black">
                  {autoSnap.pendingProposalsCount}
                </span>
              ) : null}
            </TabsTrigger>
            <TabsTrigger value="ia_admin">🤖 IA Admin</TabsTrigger>
            <TabsTrigger value="config">⚙️ Config</TabsTrigger>
            <TabsTrigger value="mecanico" className="gap-1.5">
              <Wrench className="size-3.5" /> Mecânico
            </TabsTrigger>
          </TabsList>

          <TabsContent value="cofre" className="mt-4 space-y-4">
            {activeTab === "cofre" ? <Bank data={data} /> : null}
          </TabsContent>

          <TabsContent value="eventos" className="mt-4 space-y-4">
            {activeTab === "eventos" ? <EventShopManager me={me} data={data} /> : null}
          </TabsContent>

          <TabsContent value="live" className="mt-4 space-y-4">
            {activeTab === "live" ? (
              <Suspense fallback={<TabSkeleton />}>
                <LazyCreatorLiveAdminPanel userId={me.id} nick={me.profile.nick} />
              </Suspense>
            ) : null}
          </TabsContent>

          <TabsContent value="suporte" className="mt-4 space-y-4">
            {activeTab === "suporte" ? <SupportQueue data={data} /> : null}
          </TabsContent>

          <TabsContent value="membros" className="mt-4">
            {activeTab === "membros" ? <Members me={me} data={data} /> : null}
          </TabsContent>

          <TabsContent value="assinantes" className="mt-4 space-y-4">
            {activeTab === "assinantes" ? <SubscribersPanel me={me} data={data} /> : null}
          </TabsContent>

          <TabsContent value="auditoria" className="mt-4">
            {activeTab === "auditoria" ? <AuditLogViewer data={data} /> : null}
          </TabsContent>

          <TabsContent value="equipe_eb" className="mt-4 space-y-4">
            {activeTab === "equipe_eb" ? <TeamOperationsPanel me={me} data={data} /> : null}
          </TabsContent>

          <TabsContent value="ia_admin" className="mt-4">
            {activeTab === "ia_admin" ? <AdminAiPanel me={me} /> : null}
          </TabsContent>

          <TabsContent value="config" className="mt-4 space-y-4">
            {activeTab === "config" ? (
              <>
                <Discounts data={data} />
                <Codes me={me} data={data} />
              </>
            ) : null}
          </TabsContent>

          <TabsContent value="mecanico" className="mt-4 space-y-4">
            {activeTab === "mecanico" ? (
              <Suspense fallback={<TabSkeleton />}>
                <LazyMechanicPanelSection />
              </Suspense>
            ) : null}
          </TabsContent>
        </Tabs>
      )}
    </>
  );
}

function Bank({ data }: { data: AdminData }) {
  const income = data.ledger
    .filter((l) => l.kind === "income")
    .reduce((sum, l) => sum + l.amount_cents, 0);
  const withdrawn = data.ledger
    .filter((l) => l.kind === "withdrawal")
    .reduce((sum, l) => sum + l.amount_cents, 0);
  const [proof, setProof] = useState<{ url: string; nick: string } | null>(null);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [ledgerLimit, setLedgerLimit] = useState(DEFAULT_LIST_PAGE_SIZE);

  const notifyDiscordProfile = useProfileDiscordWebhook();

  const decide = useAction(
    async ({ id, approve }: { id: string; approve: boolean }) => {
      const targetOrder = data.orders.find((o) => o.id === id);
      const { error } = approve
        ? await supabase.rpc("approve_pix_order", { _order: id })
        : await supabase.rpc("reject_pix_order", { _order: id });
      if (error) throw actionError(error, "Não foi possível atualizar o pedido.");
      return {
        approve,
        buyerNick: targetOrder?.buyer?.nick ?? null,
        division: targetOrder?.division ?? null,
      };
    },
    {
      refresh: ["admin", "promotions", "me", "members"],
      success: (res) => {
        if (res.approve && res.buyerNick) {
          void fetchMemberDiscordTarget(res.buyerNick)
            .then((target) => {
              if (target?.discord_username) {
                notifyDiscordProfile({
                  discordId: target.discord_username,
                  rank: target.rank,
                  division: res.division ?? target.division,
                });
              }
            })
            .catch(() => {});
        }
        return res.approve ? "Pedido aprovado: valor somado e item entregue" : "Pedido recusado";
      },
    },
  );
  const withdraw = useAction(
    async () => {
      const cents = parseBRL(amount);
      if (cents === null) throw new Error("Informe um valor em reais, como 25,00.");
      const { error } = await supabase.rpc("register_withdrawal", {
        _amount_cents: cents,
        _note: note,
      });
      if (error) throw actionError(error, "Não foi possível registrar a transferência.");
    },
    { refresh: ["admin"], success: () => "Transferência registrada" },
  );

  async function openProof(path: string, nick: string) {
    const { data: signed, error } = await supabase.storage
      .from("comprovantes")
      .createSignedUrl(path, 300);
    if (error || !signed) {
      toast.error("Não foi possível abrir o comprovante.");
      return;
    }
    setProof({ url: signed.signedUrl, nick });
  }
  function submitWithdraw(event: FormEvent) {
    event.preventDefault();
    withdraw.mutate(undefined, {
      onSuccess: () => {
        setAmount("");
        setNote("");
      },
    });
  }

  return (
    <>
      <section className={CARD}>
        <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
          Saldo Total Arrecadado (Pix)
        </p>
        <p className="mt-1 font-display text-4xl font-bold tabular-nums text-primary">
          {formatBRL(income)}
        </p>
        <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
          <div>
            <dt className="text-muted-foreground">Já transferido</dt>
            <dd className="font-semibold tabular-nums">{formatBRL(withdrawn)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Disponível no cofre</dt>
            <dd className="font-semibold tabular-nums">{formatBRL(income - withdrawn)}</dd>
          </div>
        </dl>
        <p className="mt-4 text-xs uppercase tracking-wider text-muted-foreground">
          Chave Pix fixa
        </p>
        <p className="mt-1 flex items-center gap-2 font-semibold">
          <Lock className="size-4 shrink-0 text-primary" />
          <span className="truncate">{PIX_KEY}</span>
        </p>
      </section>

      <section>
        <h2 className={`${SECTION_TITLE} mb-3`}>Pedidos Pendentes</h2>
        {data.orders.length === 0 ? (
          <EmptyState>Nenhum pedido aguardando aprovação.</EmptyState>
        ) : (
          <ul className="space-y-3">
            {data.orders.map((order) => {
              const nick = order.buyer?.nick ?? "militar";
              return (
                <li key={order.id} className="rounded-xl border border-border bg-card p-4">
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3">
                    <p className="truncate font-display text-xl font-bold tracking-wide">@{nick}</p>
                    <p className="font-bold text-primary">{formatBRL(order.amount_cents)}</p>
                  </div>
                  <p className="mt-1 text-sm">
                    {order.product_name}
                    {order.division ? ` · ${divisionInfo(order.division).short}` : ""}
                    {order.discount_pct > 0 ? ` · ${order.discount_pct}% de desconto` : ""}
                  </p>
                  <p className="text-xs text-muted-foreground">{formatDate(order.created_at)}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void openProof(order.proof_path, nick)}
                    >
                      <ImageIcon /> Ver comprovante
                    </Button>
                    <Button
                      size="sm"
                      disabled={decide.isPending}
                      onClick={() => decide.mutate({ id: order.id, approve: true })}
                    >
                      Aprovar
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={decide.isPending}
                      onClick={() => decide.mutate({ id: order.id, approve: false })}
                    >
                      Recusar
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className={CARD}>
        <h2 className={SECTION_TITLE}>Registrar Transferência / Saque</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Dê baixa no cofre quando transferir o valor para o Nubank.
        </p>
        <form onSubmit={submitWithdraw} className="mt-3 space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="withdraw-amount">Valor (R$)</Label>
            <Input
              id="withdraw-amount"
              inputMode="decimal"
              placeholder="25,00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="withdraw-note">Observação (opcional)</Label>
            <Input
              id="withdraw-note"
              placeholder="Transferência para o Nubank"
              maxLength={200}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
          <Button type="submit" className="w-full font-semibold" disabled={withdraw.isPending}>
            Registrar transferência
          </Button>
        </form>
      </section>

      {data.ledger.length > 0 ? (
        <section>
          <h2 className={`${SECTION_TITLE} mb-3`}>Movimentações ({data.ledger.length})</h2>
          <ul className="divide-y divide-border rounded-xl border border-border bg-card px-4">
            {data.ledger.slice(0, ledgerLimit).map((entry) => (
              <li
                key={entry.id}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-3 text-sm"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold">
                    {entry.note || (entry.kind === "income" ? "Entrada" : "Transferência / Saque")}
                  </p>
                  <p className="text-xs text-muted-foreground">{formatDate(entry.created_at)}</p>
                </div>
                <span
                  className={
                    entry.kind === "income"
                      ? "font-bold tabular-nums text-primary"
                      : "font-bold tabular-nums text-destructive"
                  }
                >
                  {entry.kind === "income" ? "+" : "−"}
                  {formatBRL(entry.amount_cents)}
                </span>
              </li>
            ))}
          </ul>
          <LoadMoreBar
            shownCount={Math.min(ledgerLimit, data.ledger.length)}
            totalCount={data.ledger.length}
            step={DEFAULT_LIST_PAGE_SIZE}
            onLoadMore={() => setLedgerLimit((c) => c + DEFAULT_LIST_PAGE_SIZE)}
            itemLabel="movimentações"
          />
        </section>
      ) : null}

      <Dialog open={proof !== null} onOpenChange={(open) => !open && setProof(null)}>
        <DialogContent className="max-w-[calc(100vw-2rem)] rounded-xl sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl uppercase tracking-wide">
              Comprovante
            </DialogTitle>
            <DialogDescription>Enviado por @{proof?.nick}</DialogDescription>
          </DialogHeader>
          {proof ? (
            <img
              src={proof.url}
              alt={`Comprovante do Pix enviado por ${proof.nick}`}
              loading="lazy"
              decoding="async"
              className="max-h-[70dvh] w-full rounded-lg object-contain"
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

function EventShopManager({ me, data }: { me: Me; data: AdminData }) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priceCoins, setPriceCoins] = useState("20000");
  const [rewardType, setRewardType] = useState<EventShopRewardType>("division");
  const [rewardValue, setRewardValue] = useState("COPESP");

  const allowedRanks = grantableRanks(me.profile.roblox_id);

  const addItem = useAction(
    () =>
      rpcCall(
        "admin_add_event_item",
        {
          _title: title,
          _description: description,
          _price_coins: Number(priceCoins) || 20000,
          _reward_type: rewardType,
          _reward_value: rewardValue,
        },
        "Não foi possível publicar o item na Loja de Eventos.",
      ),
    {
      refresh: ["admin", "shop"],
      success: () => {
        setTitle("");
        setDescription("");
        return "🎪 Item adicionado à Loja de Eventos!";
      },
    },
  );

  const removeItem = useAction(
    (id: string) =>
      rpcCall("admin_remove_event_item", { _id: id }, "Não foi possível remover o item."),
    { refresh: ["admin", "shop"], success: () => "Item encerrado da Loja de Eventos." },
  );

  return (
    <>
      <section className={CARD}>
        <h2 className={SECTION_TITLE}>🎪 Gerenciar Loja de Eventos (Coins)</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Enquanto não houver itens aqui, a Loja de Eventos fica inativa para os membros. Todos os
          itens de evento são comprados com Emperor Coins.
        </p>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            addItem.mutate(undefined);
          }}
          className="mt-4 space-y-3"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="ev-name">Nome do Item</Label>
              <Input
                id="ev-name"
                placeholder="Ex.: Ingresso Especial COpEsp"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="ev-price">Preço em Coins</Label>
              <Input
                id="ev-price"
                inputMode="numeric"
                value={priceCoins}
                onChange={(e) => setPriceCoins(e.target.value.replace(/\D/g, ""))}
                required
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="ev-type">Tipo de Recompensa</Label>
              <select
                id="ev-type"
                className={SELECT_CLASS}
                value={rewardType}
                onChange={(e) => {
                  const next = e.target.value as EventShopRewardType;
                  setRewardType(next);
                  if (next === "rank") setRewardValue(allowedRanks[2] ?? "Soldado");
                  else if (next === "division") setRewardValue("COPESP");
                  else if (next === "frame") setRewardValue("frame_vip_dourada");
                  else if (next === "tag") setRewardValue("tag_elite");
                  else if (next === "banner") setRewardValue("banner_ouro_imperial");
                  else if (next === "spins") setRewardValue("3");
                  else setRewardValue("1");
                }}
              >
                <option value="division" className="bg-card">
                  Divisão Rara / Especial
                </option>
                <option value="rank" className="bg-card">
                  Patente Especial
                </option>
                <option value="banner" className="bg-card">
                  Banner Animado
                </option>
                <option value="frame" className="bg-card">
                  Moldura Exclusiva
                </option>
                <option value="tag" className="bg-card">
                  Tag Exclusiva
                </option>
                <option value="skip_cdp" className="bg-card">
                  Pular CDP
                </option>
                <option value="extra_slot" className="bg-card">
                  Slot Extra
                </option>
                <option value="spins" className="bg-card">
                  Giros na Roleta
                </option>
              </select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="ev-val">Valor / Prêmio</Label>
              {rewardType === "rank" ? (
                <select
                  id="ev-val"
                  className={SELECT_CLASS}
                  value={rewardValue}
                  onChange={(e) => setRewardValue(e.target.value)}
                >
                  {allowedRanks.map((r) => (
                    <option key={r} value={r} className="bg-card">
                      {r}
                    </option>
                  ))}
                </select>
              ) : rewardType === "division" ? (
                <select
                  id="ev-val"
                  className={SELECT_CLASS}
                  value={rewardValue}
                  onChange={(e) => setRewardValue(e.target.value)}
                >
                  {DIVISIONS.map((d) => (
                    <option key={d.code} value={d.code} className="bg-card">
                      {d.code} — {d.short}
                    </option>
                  ))}
                </select>
              ) : rewardType === "banner" ? (
                <select
                  id="ev-val"
                  className={SELECT_CLASS}
                  value={rewardValue}
                  onChange={(e) => setRewardValue(e.target.value)}
                >
                  {ALL_BANNERS_LIST.filter(
                    (b) => b.id !== SUPREME_CREATOR_BANNER_ID && b.id !== SECRET_BANNER_ID,
                  ).map((b) => (
                    <option key={b.id} value={b.id} className="bg-card">
                      {b.name}
                    </option>
                  ))}
                </select>
              ) : (
                <Input
                  id="ev-val"
                  value={rewardValue}
                  onChange={(e) => setRewardValue(e.target.value)}
                />
              )}
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="ev-desc">Descrição</Label>
            <Input
              id="ev-desc"
              placeholder="Descrição curta para os membros"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <Button
            type="submit"
            className="btn-glow w-full font-semibold"
            disabled={addItem.isPending}
          >
            Publicar Item de Evento
          </Button>
        </form>
      </section>

      <section>
        <h2 className={`${SECTION_TITLE} mb-3`}>Itens Ativos ({data.eventItems.length})</h2>
        {data.eventItems.length === 0 ? (
          <EmptyState>Loja de Eventos inativa (nenhum item adicionado).</EmptyState>
        ) : (
          <ul className="space-y-2">
            {data.eventItems.map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card p-3"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold">{item.title}</p>
                  <p
                    title={`${item.priceCoins.toLocaleString("pt-BR")} coins`}
                    className="text-xs text-muted-foreground"
                  >
                    🪙 {formatCompactCoins(item.priceCoins)} coins · {item.rewardType}:{" "}
                    {item.rewardValue}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="destructive"
                  disabled={removeItem.isPending}
                  onClick={() => removeItem.mutate(item.id)}
                >
                  <Trash2 className="size-4" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

function SupportQueue({ data }: { data: AdminData }) {
  const [replies, setReplies] = useState<Record<string, string>>({});
  const [visibleLimit, setVisibleLimit] = useState(DEFAULT_LIST_PAGE_SIZE);

  const setStatus = useAction(
    ({ id, status }: { id: string; status: TicketStatus }) =>
      rpcCall(
        "update_ticket_status",
        { _ticket_id: id, _status: status },
        "Não foi possível atualizar o status.",
      ),
    { refresh: ["admin", "support-tickets"], success: () => "Status do ticket atualizado!" },
  );

  const reply = useAction(
    ({ id, message }: { id: string; message: string }) =>
      rpcCall(
        "reply_support_ticket",
        { _ticket_id: id, _message: message },
        "Não foi possível responder.",
      ),
    { refresh: ["admin", "support-tickets"], success: () => "Resposta enviada ao militar!" },
  );

  if (data.tickets.length === 0) {
    return <EmptyState>Nenhum chamado de suporte aberto.</EmptyState>;
  }

  const shownTickets = data.tickets.slice(0, visibleLimit);

  return (
    <>
      <ul className="space-y-3">
        {shownTickets.map((t) => (
          <li key={t.id} className="rounded-xl border border-border bg-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="rounded-md bg-primary/15 px-2 py-0.5 text-xs font-semibold text-primary">
                  {t.category}
                </span>
                <span className="ml-2 text-xs text-muted-foreground">@{t.userNick}</span>
              </div>
              <select
                aria-label={`Status do ticket ${t.subject}`}
                className="h-8 rounded-md border border-input bg-background px-2 text-xs font-semibold"
                value={t.status}
                onChange={(e) =>
                  setStatus.mutate({ id: t.id, status: e.target.value as TicketStatus })
                }
              >
                <option value="aberto">🟡 Aberto</option>
                <option value="em_atendimento">🔵 Em Atendimento</option>
                <option value="resolvido">🟢 Resolvido</option>
              </select>
            </div>
            <h3 className="mt-2 font-display text-lg font-bold uppercase tracking-wide">
              {t.subject}
            </h3>
            <p className="mt-1 text-sm whitespace-pre-wrap">{t.message}</p>
            {t.replies.length > 0 ? (
              <div className="mt-3 space-y-1.5 border-t border-border pt-2">
                {t.replies.map((r) => (
                  <p key={r.id} className="text-xs">
                    <strong className={r.isStaff ? "text-primary" : ""}>@{r.authorNick}:</strong>{" "}
                    {r.message}
                  </p>
                ))}
              </div>
            ) : null}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const msg = replies[t.id]?.trim();
                if (!msg) return;
                reply.mutate(
                  { id: t.id, message: msg },
                  { onSuccess: () => setReplies((prev) => ({ ...prev, [t.id]: "" })) },
                );
              }}
              className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] gap-2"
            >
              <Input
                placeholder="Responder chamado..."
                value={replies[t.id] ?? ""}
                onChange={(e) => setReplies((prev) => ({ ...prev, [t.id]: e.target.value }))}
              />
              <Button type="submit" size="sm" disabled={reply.isPending}>
                <Send className="size-3.5" />
              </Button>
            </form>
          </li>
        ))}
      </ul>
      <LoadMoreBar
        shownCount={shownTickets.length}
        totalCount={data.tickets.length}
        step={DEFAULT_LIST_PAGE_SIZE}
        onLoadMore={() => setVisibleLimit((c) => c + DEFAULT_LIST_PAGE_SIZE)}
        itemLabel="chamados"
      />
    </>
  );
}

function Members({ me, data }: { me: Me; data: AdminData }) {
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, 400);
  const [visibleLimit, setVisibleLimit] = useState(DEFAULT_LIST_PAGE_SIZE);
  const [coinTarget, setCoinTarget] = useState<string | null>(null);
  const [coinDelta, setCoinDelta] = useState("500");
  const [medalTarget, setMedalTarget] = useState<string | null>(null);
  const [medalName, setMedalName] = useState("");

  const clearCdp = useAction(
    async (user: string) => {
      const { error } = await supabase.rpc("admin_clear_cdp", { _user: user });
      if (error) throw actionError(error, "Não foi possível zerar o CDP.");
    },
    { refresh: ["admin", "me"], success: () => "CDP zerado: promoção liberada" },
  );
  const setBan = useAction(
    async ({ user, banned }: { user: string; banned: boolean }) => {
      const { error } = await supabase.rpc("admin_set_ban", { _user: user, _banned: banned });
      if (error) throw actionError(error, "Não foi possível alterar o banimento.");
      return banned;
    },
    { refresh: ["admin"], success: (banned) => (banned ? "Militar banido" : "Militar desbanido") },
  );
  const setAdmin = useAction(
    async ({ user, admin }: { user: string; admin: boolean }) => {
      const { error } = admin
        ? await supabase.from("user_roles").insert({ user_id: user, role: "admin" })
        : await supabase.from("user_roles").delete().eq("user_id", user).eq("role", "admin");
      if (error) throw actionError(error, "Apenas o Creator pode gerenciar Admins.");
      return admin;
    },
    {
      refresh: ["admin"],
      success: (admin) => (admin ? "Adicionado aos admins" : "Removido dos admins"),
    },
  );
  const giveCoins = useAction(
    ({ user, amount }: { user: string; amount: number }) =>
      rpcCall("admin_give_coins", { _user: user, _amount: amount }, "Erro ao ajustar coins."),
    {
      refresh: ["admin", "me"],
      success: () => {
        setCoinTarget(null);
        return "🪙 Saldo de Emperor Coins atualizado!";
      },
    },
  );
  const giveMedal = useAction(
    ({ user, medal }: { user: string; medal: string }) =>
      rpcCall("admin_give_medal", { _user: user, _medal: medal }, "Erro ao conceder medalha."),
    {
      refresh: ["admin", "me", "members"],
      success: () => {
        setMedalTarget(null);
        setMedalName("");
        return "🏅 Medalha concedida ao militar!";
      },
    },
  );
  const setTraining = useAction(
    ({ user, status }: { user: string; status: string }) =>
      rpcCall(
        "admin_set_training_status",
        { _user: user, _status: status },
        "Erro ao atualizar status.",
      ),
    { refresh: ["admin", "me", "members"], success: () => "Status de treino atualizado!" },
  );
  const toggleStudioAccess = useAction(
    async ({ user, allow }: { user: string; allow: boolean }) => {
      await rpcCall(
        "studio_grant_access",
        { _user: user, _granted: allow },
        "Não foi possível alterar a permissão do Estúdio.",
      );
      return allow;
    },
    {
      refresh: ["admin", "me", "members"],
      success: (allowed) =>
        allowed
          ? "🎨 Acesso ao Estúdio de Criação concedido!"
          : "Acesso ao Estúdio de Criação revogado.",
    },
  );

  const busy =
    clearCdp.isPending ||
    setBan.isPending ||
    setAdmin.isPending ||
    giveCoins.isPending ||
    giveMedal.isPending ||
    setTraining.isPending ||
    toggleStudioAccess.isPending;

  const term = debouncedSearch.trim().toLowerCase();
  const matching = term
    ? data.members.filter((m) => m.nick.toLowerCase().includes(term))
    : data.members;
  const shown = matching.slice(0, visibleLimit);

  return (
    <section className={CARD}>
      <h2 className={SECTION_TITLE}>Gestão de Membros &amp; Permissões ({matching.length})</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Todas as ações aqui são gravadas no Log Anti-Admin Abuser.{" "}
        {me.isCreator
          ? "👑 Trava Creator ativa: apenas você gerencia Admins e cargos exclusivos."
          : ""}
      </p>
      <Input
        className="mt-3"
        placeholder="Buscar por nick"
        aria-label="Buscar militar por nick"
        value={search}
        onChange={(e) => {
          setSearch(e.target.value);
          setVisibleLimit(DEFAULT_LIST_PAGE_SIZE);
        }}
      />
      {shown.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">Nenhum militar encontrado.</p>
      ) : (
        <>
          <ul className="mt-3 divide-y divide-border">
            {shown.map((m) => {
              const isCreatorTarget = m.roblox_id === CREATOR_ROBLOX_ID || m.adminRole === "owner";
              return (
                <li key={m.id} className="py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="truncate font-semibold">@{m.nick}</p>
                      <p
                        title={`🪙 ${m.coins.toLocaleString("pt-BR")} coins`}
                        className="truncate text-xs text-muted-foreground"
                      >
                        {[
                          m.rank,
                          isCreatorTarget ? "👑 Creator" : m.adminRole === "admin" ? "Admin" : null,
                          `🪙 ${formatCompactCoins(m.coins)}`,
                          m.cdp_cleared ? "CDP zerado" : null,
                          m.banned ? "Banido" : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>

                    <select
                      aria-label={`Status de treino de ${m.nick}`}
                      className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                      defaultValue=""
                      onChange={(e) => {
                        if (e.target.value) {
                          setTraining.mutate({ user: m.id, status: e.target.value });
                        }
                      }}
                    >
                      <option value="">Status Treino…</option>
                      {Object.entries(TRAINING_STATUS_LABEL).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v.emoji} {v.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="mt-2 flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={busy || m.cdp_cleared}
                      onClick={() => clearCdp.mutate(m.id)}
                    >
                      Zerar CDP
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => setCoinTarget(coinTarget === m.id ? null : m.id)}
                    >
                      <Coins className="size-3.5" /> Coins
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => setMedalTarget(medalTarget === m.id ? null : m.id)}
                    >
                      <Award className="size-3.5" /> Medalha
                    </Button>
                    {m.id !== me.id && !isCreatorTarget && m.adminRole === null ? (
                      <Button
                        size="sm"
                        variant={m.banned ? "outline" : "destructive"}
                        disabled={busy}
                        onClick={() => setBan.mutate({ user: m.id, banned: !m.banned })}
                      >
                        {m.banned ? "Desbanir" : "Banir"}
                      </Button>
                    ) : null}
                    {me.isCreator && !isCreatorTarget && !m.banned ? (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() =>
                            setAdmin.mutate({ user: m.id, admin: m.adminRole === null })
                          }
                        >
                          {m.adminRole === "admin" ? "Remover admin" : "Tornar admin"}
                        </Button>
                        {m.adminRole === "admin" ? (
                          <Button
                            size="sm"
                            variant={
                              parseExtraData(m.extra_data).studio_access ? "default" : "outline"
                            }
                            disabled={busy}
                            onClick={() =>
                              toggleStudioAccess.mutate({
                                user: m.id,
                                allow: !parseExtraData(m.extra_data).studio_access,
                              })
                            }
                          >
                            <Palette className="size-3.5" />
                            {parseExtraData(m.extra_data).studio_access
                              ? "Revogar Estúdio"
                              : "Liberar Estúdio"}
                          </Button>
                        ) : null}
                      </>
                    ) : null}
                  </div>

                  {coinTarget === m.id ? (
                    <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-border bg-background/60 p-2">
                      <Input
                        className="w-32"
                        inputMode="numeric"
                        value={coinDelta}
                        onChange={(e) => setCoinDelta(e.target.value.replace(/[^\d-]/g, ""))}
                      />
                      <Button
                        size="sm"
                        onClick={() => giveCoins.mutate({ user: m.id, amount: Number(coinDelta) })}
                      >
                        Aplicar Coins
                      </Button>
                    </div>
                  ) : null}

                  {medalTarget === m.id ? (
                    <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-border bg-background/60 p-2">
                      <Input
                        className="min-w-44 flex-1"
                        placeholder="Ex.: Cruz de Bravura EB"
                        value={medalName}
                        onChange={(e) => setMedalName(e.target.value)}
                      />
                      <Button
                        size="sm"
                        onClick={() => giveMedal.mutate({ user: m.id, medal: medalName })}
                      >
                        Conceder Medalha
                      </Button>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
          <LoadMoreBar
            shownCount={shown.length}
            totalCount={matching.length}
            step={DEFAULT_LIST_PAGE_SIZE}
            onLoadMore={() => setVisibleLimit((c) => c + DEFAULT_LIST_PAGE_SIZE)}
            itemLabel="militares"
          />
        </>
      )}
    </section>
  );
}

function AuditLogViewer({ data }: { data: AdminData }) {
  const [visibleLimit, setVisibleLimit] = useState(DEFAULT_LIST_PAGE_SIZE);
  const shownLogs = data.auditLogs.slice(0, visibleLimit);

  return (
    <section className={CARD}>
      <h2 className="flex items-center gap-2 font-display text-lg font-bold uppercase tracking-wide">
        <ShieldAlert className="size-5 text-primary" /> Auditoria Anti-Admin Abuser (
        {data.auditLogs.length})
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Registro imutável de promoções, alterações de coins, pedidos Pix, eventos e banimentos.
      </p>
      {data.auditLogs.length === 0 ? (
        <div className="mt-4">
          <EmptyState>Nenhuma ação administrativa registrada ainda.</EmptyState>
        </div>
      ) : (
        <>
          <ul className="mt-4 divide-y divide-border">
            {shownLogs.map((log) => (
              <li key={log.id} className="py-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-primary">{log.action}</span>
                  <span className="text-xs text-muted-foreground">
                    {formatDateTime(log.createdAt)}
                  </span>
                </div>
                <p className="mt-0.5 text-xs">
                  Autor: <strong>@{log.actorNick}</strong> · Alvo: <strong>{log.target}</strong>
                </p>
                <p className="mt-1 text-xs text-muted-foreground">{log.details}</p>
              </li>
            ))}
          </ul>
          <LoadMoreBar
            shownCount={shownLogs.length}
            totalCount={data.auditLogs.length}
            step={DEFAULT_LIST_PAGE_SIZE}
            onLoadMore={() => setVisibleLimit((c) => c + DEFAULT_LIST_PAGE_SIZE)}
            itemLabel="registros de auditoria"
          />
        </>
      )}
    </section>
  );
}

type AdminAiMsg = {
  id: string;
  role: "user" | "model";
  text: string;
  svgArtwork?: string | null;
  artworkTitle?: string | null;
};

function AdminAiPanel({ me }: { me: Me }) {
  const ask = useServerFn(askAdminAi);
  const [messages, setMessages] = useState<AdminAiMsg[]>([
    {
      id: "admin-welcome",
      role: "model",
      text: `Comando, ${me.profile.war_name ?? me.profile.nick}! Sou a IA Estratégica Administrativa do EB Emperor. Posso analisar imagens/vídeos, links, planejar eventos, ajudar na gestão Anti-Admin Abuser e criar artes/brasões militares em SVG sob comando.`,
    },
  ]);
  const [input, setInput] = useState("");
  const [attachments, setAttachments] = useState<AdminAttachment[]>([]);
  const [generateArt, setGenerateArt] = useState(false);
  const [reasoningMode, setReasoningMode] = useState<"fast" | "balanced">("fast");
  const [busy, setBusy] = useState(false);

  async function onFilesSelected(files: FileList | null) {
    if (!files) return;
    const next: AdminAttachment[] = [];
    for (const file of Array.from(files).slice(0, 3)) {
      if (!file.type.startsWith("image/") && !file.type.startsWith("video/")) {
        toast.error(`Arquivo ignorado (${file.name}): envie apenas imagem ou vídeo.`);
        continue;
      }
      if (file.size > 5 * 1024 * 1024) {
        toast.error(`Arquivo ${file.name} excede 5 MB.`);
        continue;
      }
      const dataUrl = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ""));
        reader.onerror = () => resolve("");
        reader.readAsDataURL(file);
      });
      const base64 = dataUrl.split(",")[1];
      if (base64) {
        next.push({ name: file.name, mimeType: file.type, dataBase64: base64 });
      }
    }
    setAttachments((prev) => [...prev, ...next].slice(0, 3));
  }

  function downloadSvg(svg: string, title: string) {
    const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "eb-arte"}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const text = input.trim();
    if (!text || busy) return;

    const history = messages
      .filter((m) => m.id !== "admin-welcome")
      .map((m) => ({ role: m.role, text: m.text }));
    setMessages((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        role: "user",
        text:
          attachments.length > 0
            ? `${text}\n📎 ${attachments.map((a) => a.name).join(", ")}`
            : text,
      },
    ]);
    setInput("");
    setBusy(true);
    try {
      const res = await ask({
        data: {
          message: text,
          history,
          attachments,
          generateArt,
          reasoningMode,
          callerUserId: me.id,
          callerRobloxId: me.profile.roblox_id,
          callerRank: me.profile.rank,
        },
      });
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "model",
          text: res.reply,
          svgArtwork: res.svgArtwork,
          artworkTitle: res.artworkTitle,
        },
      ]);
      setAttachments([]);
      setGenerateArt(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erro ao consultar IA Administrativa.";
      toast.error(msg);
      setMessages((prev) => [
        ...prev,
        { id: crypto.randomUUID(), role: "model", text: `⚠️ ${msg}` },
      ]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={CARD}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 font-display text-lg font-bold uppercase tracking-wide">
            <Bot className="size-5 text-primary" /> IA Administrativa do Alto Comando
          </h2>
          <p className="text-xs text-muted-foreground">
            Aceita imagens, vídeos, links no texto e gera brasões/artes militares sob comando.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 rounded-lg border border-border bg-background p-0.5">
            <Button
              type="button"
              size="sm"
              variant={reasoningMode === "fast" ? "default" : "ghost"}
              className="h-7 px-2 text-xs"
              onClick={() => setReasoningMode("fast")}
            >
              ⚡ Rápido
            </Button>
            <Button
              type="button"
              size="sm"
              variant={reasoningMode === "balanced" ? "default" : "ghost"}
              className="h-7 px-2 text-xs"
              onClick={() => setReasoningMode("balanced")}
            >
              🧠 Balanceado
            </Button>
          </div>
          <Button
            type="button"
            size="sm"
            variant={generateArt ? "default" : "outline"}
            onClick={() => setGenerateArt((v) => !v)}
          >
            <Sparkles className="size-3.5" /> {generateArt ? "Modo Arte Ativo" : "Gerar Arte SVG"}
          </Button>
        </div>
      </div>

      <div className="max-h-[48dvh] min-h-[260px] space-y-3 overflow-y-auto rounded-lg border border-border bg-background p-3">
        {messages.map((m) => (
          <div key={m.id} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
            <div
              className={`max-w-[90%] rounded-xl px-4 py-2.5 text-sm whitespace-pre-wrap ${
                m.role === "user"
                  ? "bg-primary text-primary-foreground"
                  : "border border-border bg-card text-foreground"
              }`}
            >
              {m.text}
              {m.svgArtwork ? (
                <div className="mt-3 rounded-lg border border-primary/40 bg-background p-3">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-primary">
                      🎨 {m.artworkTitle ?? "Arte Militar"}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        downloadSvg(m.svgArtwork!, m.artworkTitle ?? "arte-eb-emperor")
                      }
                    >
                      <Download className="size-3.5" /> Baixar SVG
                    </Button>
                  </div>
                  <div
                    className="overflow-hidden rounded-md border border-border"
                    dangerouslySetInnerHTML={{ __html: m.svgArtwork }}
                  />
                </div>
              ) : null}
            </div>
          </div>
        ))}
        {busy ? <p className="text-xs text-muted-foreground">🤖 Processando comando…</p> : null}
      </div>

      {attachments.length > 0 ? (
        <div className="mt-2 flex flex-wrap gap-2">
          {attachments.map((att, i) => (
            <span
              key={`${att.name}-${i}`}
              className="inline-flex items-center gap-1 rounded-md border border-primary/40 bg-primary/10 px-2 py-1 text-xs"
            >
              📎 {att.name}
              <button
                type="button"
                className="ml-1 text-destructive"
                onClick={() => setAttachments((prev) => prev.filter((_, idx) => idx !== i))}
              >
                ×
              </button>
            </span>
          ))}
        </div>
      ) : null}

      <form onSubmit={(e) => void submit(e)} className="mt-3 space-y-2">
        <Textarea
          rows={2}
          placeholder="Pergunte ideias de eventos, cole um link, envie mídia ou peça: 'Crie um emblema dourado para a COpEsp'..."
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-input bg-secondary px-3 py-1.5 text-xs font-semibold hover:bg-secondary/80">
            <Paperclip className="size-3.5" /> Anexar Foto/Vídeo
            <input
              type="file"
              accept="image/*,video/*"
              multiple
              className="hidden"
              onChange={(e) => void onFilesSelected(e.target.files)}
            />
          </label>
          <Button type="submit" disabled={busy || !input.trim()} className="btn-glow">
            <Send className="size-3.5" /> Enviar Comando
          </Button>
        </div>
      </form>
    </section>
  );
}

const DISCOUNT_OPTIONS = [0, 10, 20, 30, 50];

function Discounts({ data }: { data: AdminData }) {
  const [coin, setCoin] = useState(String(data.settings.coin_discount));
  const [vip, setVip] = useState(String(data.settings.vip_discount));
  const save = useAction(
    async () => {
      const values = [Number(coin), Number(vip)];
      if (values.some((v) => !Number.isInteger(v) || v < 0 || v > 90)) {
        throw new Error("O desconto deve ficar entre 0 e 90 por cento.");
      }
      const { error } = await supabase.rpc("set_discounts", {
        _coin: values[0]!,
        _vip: values[1]!,
      });
      if (error) throw actionError(error, "Não foi possível salvar os descontos.");
    },
    { refresh: ["admin", "shop"], success: () => "Descontos atualizados para todos" },
  );
  const fields = [
    { id: "discount-coin", label: "Loja de Moedas", value: coin, set: setCoin },
    { id: "discount-vip", label: "Loja VIP & Pix", value: vip, set: setVip },
  ];

  return (
    <section className={CARD}>
      <h2 className={SECTION_TITLE}>Descontos nas Lojas</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        A porcentagem vale para todos na hora. Use 0 para desligar.
      </p>
      <form
        className="mt-3 space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate(undefined);
        }}
      >
        {fields.map((field) => (
          <div key={field.id} className="space-y-1.5">
            <Label htmlFor={field.id}>{field.label} (%)</Label>
            <Input
              id={field.id}
              inputMode="numeric"
              value={field.value}
              onChange={(e) => field.set(e.target.value.replace(/\D/g, "").slice(0, 2))}
            />
            <div className="flex flex-wrap gap-2">
              {DISCOUNT_OPTIONS.map((pct) => (
                <Button
                  key={pct}
                  type="button"
                  size="sm"
                  variant={field.value === String(pct) ? "default" : "outline"}
                  onClick={() => field.set(String(pct))}
                >
                  {pct === 0 ? "Sem desconto" : `${pct}%`}
                </Button>
              ))}
            </div>
          </div>
        ))}
        <Button type="submit" className="w-full font-semibold" disabled={save.isPending}>
          Salvar descontos
        </Button>
      </form>
    </section>
  );
}

const COIN_PRESETS = [
  { label: "500", value: "500" },
  { label: "50K", value: "50000" },
  { label: "1M", value: "1000000" },
  { label: "1B", value: "1000000000" },
  { label: "1T", value: "1000000000000" },
] as const;

function Codes({ me, data }: { me: Me; data: AdminData }) {
  const [code, setCode] = useState("");
  const [reward, setReward] = useState<"coins" | "cdp">("coins");
  const [coins, setCoins] = useState("500");
  const [maxUses, setMaxUses] = useState("10");
  const [codesLimit, setCodesLimit] = useState(DEFAULT_LIST_PAGE_SIZE);

  const create = useAction(
    async () => {
      const text = code.trim().toUpperCase();
      const uses = Number(maxUses);
      const amount = reward === "coins" ? Number(coins) : 0;
      if (text.length < 3 || text.length > 24)
        throw new Error("O código deve ter de 3 a 24 letras.");
      if (!Number.isInteger(uses) || uses < 1) throw new Error("Informe o limite de usos.");
      if (reward === "coins" && (!Number.isSafeInteger(amount) || amount < 1)) {
        throw new Error("Informe uma quantidade válida de moedas (mínimo 1).");
      }
      const { error } = await supabase.from("promo_codes").insert({
        code: text,
        reward_kind: reward,
        coins: amount,
        max_uses: uses,
        created_by: me.id,
      });
      if (error) {
        throw new Error(
          error.code === "23505"
            ? "Já existe um código com este texto."
            : "Não foi possível criar o código.",
        );
      }
    },
    { refresh: ["admin"], success: () => "Código criado" },
  );
  const remove = useAction(
    async (id: string) => {
      const { error } = await supabase.from("promo_codes").delete().eq("id", id);
      if (error) throw new Error("Não foi possível excluir o código.");
    },
    { refresh: ["admin"], success: () => "Código excluído" },
  );

  const parsedAmount = Number(coins) || 0;

  return (
    <>
      <section className={CARD}>
        <h2 className={SECTION_TITLE}>Gerador de Códigos Promocionais</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Digite qualquer valor ilimitado de Emperor Coins ou use os atalhos de 1M, 1B e 1T.
        </p>
        <form
          className="mt-3 space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            create.mutate(undefined, { onSuccess: () => setCode("") });
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="code-text">Texto do código</Label>
            <Input
              id="code-text"
              placeholder="EMPEROR2026"
              maxLength={24}
              autoComplete="off"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="code-reward">Recompensa</Label>
            <select
              id="code-reward"
              className={SELECT_CLASS}
              value={reward}
              onChange={(e) => setReward(e.target.value === "cdp" ? "cdp" : "coins")}
            >
              <option value="coins">Emperor Coins (Ilimitado)</option>
              <option value="cdp">Zerar CDP</option>
            </select>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {reward === "coins" ? (
              <div className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-2">
                  <Label htmlFor="code-coins">Moedas (ilimitado)</Label>
                  {parsedAmount > 0 ? (
                    <span className="text-xs font-bold tabular-nums text-primary">
                      {formatCompactCoins(parsedAmount)}
                    </span>
                  ) : null}
                </div>
                <Input
                  id="code-coins"
                  inputMode="numeric"
                  placeholder="Ex.: 1000000000"
                  value={coins}
                  onChange={(e) => setCoins(e.target.value.replace(/\D/g, "").slice(0, 15))}
                />
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {COIN_PRESETS.map((preset) => (
                    <Button
                      key={preset.label}
                      type="button"
                      size="sm"
                      variant={coins === preset.value ? "default" : "outline"}
                      className="h-7 px-2.5 text-xs font-bold"
                      onClick={() => setCoins(preset.value)}
                    >
                      +{preset.label}
                    </Button>
                  ))}
                </div>
              </div>
            ) : null}
            <div className="space-y-1.5">
              <Label htmlFor="code-uses">Limite de usos</Label>
              <Input
                id="code-uses"
                inputMode="numeric"
                value={maxUses}
                onChange={(e) => setMaxUses(e.target.value.replace(/\D/g, "").slice(0, 8))}
              />
            </div>
          </div>
          <Button
            type="submit"
            className="btn-glow w-full font-semibold"
            disabled={create.isPending}
          >
            Criar código
          </Button>
        </form>
      </section>

      <section>
        <h2 className={`${SECTION_TITLE} mb-3`}>Códigos criados ({data.codes.length})</h2>
        {data.codes.length === 0 ? (
          <EmptyState>Nenhum código criado ainda.</EmptyState>
        ) : (
          <>
            <ul className="divide-y divide-border rounded-xl border border-border bg-card px-4">
              {data.codes.slice(0, codesLimit).map((c) => (
                <li
                  key={c.id}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate font-mono font-bold">{c.code}</p>
                    <p
                      title={
                        c.reward_kind === "coins" ? `${c.coins.toLocaleString("pt-BR")} moedas` : ""
                      }
                      className="text-xs text-muted-foreground"
                    >
                      {c.reward_kind === "coins"
                        ? `${formatCompactCoins(c.coins)} moedas`
                        : "Zerar CDP"}{" "}
                      · {c.uses}/{c.max_uses} usos
                    </p>
                  </div>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={`Excluir o código ${c.code}`}
                    disabled={remove.isPending}
                    onClick={() => remove.mutate(c.id)}
                  >
                    <Trash2 />
                  </Button>
                </li>
              ))}
            </ul>
            <LoadMoreBar
              shownCount={Math.min(codesLimit, data.codes.length)}
              totalCount={data.codes.length}
              step={DEFAULT_LIST_PAGE_SIZE}
              onLoadMore={() => setCodesLimit((c) => c + DEFAULT_LIST_PAGE_SIZE)}
              itemLabel="códigos"
            />
          </>
        )}
      </section>
    </>
  );
}

const VIP_BENEFITS_BY_TIER: Record<"vip_14" | "vip_19", { label: string; benefits: string[] }> = {
  vip_14: {
    label: "VIP Mensal (R$ 14,90)",
    benefits: [
      "+100 coins bônus diário (16h)",
      "1x Reset CDP gratuito",
      "Moldura Dourada + Tag VIP",
      "45% chance divisão rara",
    ],
  },
  vip_19: {
    label: "VIP Supremo (R$ 19,90)",
    benefits: [
      "+100 coins bônus diário (16h)",
      "1x Reset CDP gratuito",
      "Moldura Dourada + Tag VIP",
      "70% chance divisão rara",
      "2 Giros Extras na Roleta",
    ],
  },
};

function SubscribersPanel({ me, data }: { me: Me; data: AdminData }) {
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, 400);
  const [visibleLimit, setVisibleLimit] = useState(DEFAULT_LIST_PAGE_SIZE);
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "expired">("all");
  const [grantUserId, setGrantUserId] = useState(data.members[0]?.id ?? "");
  const [grantTier, setGrantTier] = useState<"vip_14" | "vip_19">("vip_14");
  const [grantDays, setGrantDays] = useState("30");

  const manageSub = useAction(
    async (vars: {
      userId: string;
      action: "grant" | "renew" | "cancel";
      tier?: "vip_14" | "vip_19";
      days?: number;
    }) => {
      await rpcCall(
        "creator_manage_vip_subscription",
        {
          _user: vars.userId,
          _action: vars.action,
          ...(vars.tier ? { _tier: vars.tier } : {}),
          ...(vars.days ? { _days: vars.days } : {}),
        },
        "Não foi possível atualizar a assinatura VIP.",
      );
      return vars.action;
    },
    {
      refresh: ["admin", "me", "directory"],
      success: (action) =>
        action === "grant"
          ? "👑 Assinatura VIP concedida!"
          : action === "renew"
            ? "Assinatura renovada por +30 dias!"
            : "Assinatura VIP cancelada.",
    },
  );

  const nowMs = Date.now();
  const subscribers = data.members
    .map((m) => {
      const extra = parseExtraData(m.extra_data);
      if (!extra.vip_tier && !extra.vip_expires_at && !extra.vip_activated_at) return null;
      const tier: "vip_14" | "vip_19" = extra.vip_tier === "vip_19" ? "vip_19" : "vip_14";
      const expiresMs = extra.vip_expires_at ? new Date(extra.vip_expires_at).getTime() : Infinity;
      const isActive = Boolean(extra.vip_tier) && expiresMs > nowMs;
      const activatedAtIso =
        extra.vip_activated_at ??
        (extra.vip_expires_at && Number.isFinite(expiresMs)
          ? new Date(expiresMs - 30 * 86_400_000).toISOString()
          : null);
      return {
        member: m,
        tier,
        isActive,
        activatedAtIso,
        expiresAtIso: extra.vip_expires_at ?? null,
      };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null)
    .sort((a, b) => Number(b.isActive) - Number(a.isActive));

  const activeCount = subscribers.filter((s) => s.isActive).length;
  const expiredCount = subscribers.length - activeCount;

  const filtered = subscribers.filter((s) => {
    if (statusFilter === "active" && !s.isActive) return false;
    if (statusFilter === "expired" && s.isActive) return false;
    if (debouncedSearch.trim()) {
      const q = debouncedSearch.trim().toLowerCase();
      return (
        s.member.nick.toLowerCase().includes(q) || String(s.member.roblox_id ?? "").includes(q)
      );
    }
    return true;
  });
  const shownSubscribers = filtered.slice(0, visibleLimit);

  return (
    <>
      <section className={CARD}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 font-display text-lg font-bold uppercase tracking-wide text-primary">
              <Crown className="size-5" /> Assinantes da Loja (VIP Mensal)
            </h2>
            <p className="text-xs text-muted-foreground">
              Controle de assinaturas ativas e expiradas com Nick, UserID, ativação, vencimento e
              benefícios.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-xs font-bold">
            <span className="rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-emerald-300">
              Ativas: {activeCount}
            </span>
            <span className="rounded-md border border-destructive/40 bg-destructive/15 px-2.5 py-1 text-destructive">
              Expiradas: {expiredCount}
            </span>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setVisibleLimit(DEFAULT_LIST_PAGE_SIZE);
            }}
            placeholder="Buscar por Nick ou UserID Roblox..."
            className="min-h-10 flex-1 sm:max-w-xs"
          />
          {(["all", "active", "expired"] as const).map((f) => (
            <Button
              key={f}
              type="button"
              size="sm"
              variant={statusFilter === f ? "default" : "outline"}
              onClick={() => {
                setStatusFilter(f);
                setVisibleLimit(DEFAULT_LIST_PAGE_SIZE);
              }}
              className="min-h-10"
            >
              {f === "all" ? "Todos" : f === "active" ? "Ativas" : "Expiradas"}
            </Button>
          ))}
        </div>
      </section>

      {me.isCreator ? (
        <section className={CARD}>
          <h3 className={SECTION_TITLE}>👑 Conceder Assinatura VIP (Creator)</h3>
          <form
            className="mt-3 grid gap-3 sm:grid-cols-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!grantUserId) return;
              manageSub.mutate({
                userId: grantUserId,
                action: "grant",
                tier: grantTier,
                days: Math.max(1, Number(grantDays) || 30),
              });
            }}
          >
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="sub-member">Militar</Label>
              <select
                id="sub-member"
                className={SELECT_CLASS}
                value={grantUserId}
                onChange={(e) => setGrantUserId(e.target.value)}
              >
                {data.members.map((m) => (
                  <option key={m.id} value={m.id} className="bg-card">
                    @{m.nick} {m.roblox_id ? `(ID ${m.roblox_id})` : ""}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="sub-tier">Plano</Label>
              <select
                id="sub-tier"
                className={SELECT_CLASS}
                value={grantTier}
                onChange={(e) => setGrantTier(e.target.value === "vip_19" ? "vip_19" : "vip_14")}
              >
                <option value="vip_14" className="bg-card">
                  VIP R$ 14,90
                </option>
                <option value="vip_19" className="bg-card">
                  VIP Supremo R$ 19,90
                </option>
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="sub-days">Dias</Label>
              <div className="flex gap-2">
                <Input
                  id="sub-days"
                  inputMode="numeric"
                  value={grantDays}
                  onChange={(e) => setGrantDays(e.target.value.replace(/\D/g, "").slice(0, 3))}
                />
                <Button type="submit" disabled={manageSub.isPending}>
                  Conceder
                </Button>
              </div>
            </div>
          </form>
        </section>
      ) : null}

      <section className="space-y-3">
        {filtered.length === 0 ? (
          <EmptyState>Nenhum assinante VIP encontrado com este filtro.</EmptyState>
        ) : (
          <>
            {shownSubscribers.map((item) => {
              const plan = VIP_BENEFITS_BY_TIER[item.tier];
              return (
                <div
                  key={item.member.id}
                  className="space-y-3 rounded-xl border border-border bg-card p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-display text-lg font-bold uppercase tracking-wide">
                        @{item.member.nick}{" "}
                        <span className="font-mono text-xs font-normal text-muted-foreground">
                          (UserID: {item.member.roblox_id ?? "—"})
                        </span>
                      </p>
                      <p className="text-xs font-semibold text-primary">{plan.label}</p>
                    </div>
                    <span
                      className={`rounded-md border px-2.5 py-0.5 text-xs font-bold uppercase ${
                        item.isActive
                          ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                          : "border-destructive/50 bg-destructive/15 text-destructive"
                      }`}
                    >
                      {item.isActive ? "Ativa" : "Expirada"}
                    </span>
                  </div>

                  <div className="grid gap-2 text-xs text-muted-foreground sm:grid-cols-2">
                    <p>
                      <strong className="text-foreground">Data de Ativação:</strong>{" "}
                      {item.activatedAtIso ? formatDateTime(item.activatedAtIso) : "—"}
                    </p>
                    <p>
                      <strong className="text-foreground">Vencimento:</strong>{" "}
                      {item.expiresAtIso ? formatDateTime(item.expiresAtIso) : "Permanente"}
                    </p>
                  </div>

                  <ul className="flex flex-wrap gap-1.5 text-[0.7rem] text-muted-foreground">
                    {plan.benefits.map((b) => (
                      <li
                        key={b}
                        className="rounded border border-border/80 bg-background/60 px-2 py-0.5"
                      >
                        • {b}
                      </li>
                    ))}
                  </ul>

                  {me.isCreator ? (
                    <div className="flex flex-wrap gap-2 border-t border-border/70 pt-2.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        disabled={manageSub.isPending}
                        onClick={() =>
                          manageSub.mutate({
                            userId: item.member.id,
                            action: "renew",
                            tier: item.tier,
                            days: 30,
                          })
                        }
                      >
                        Renovar +30 dias
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={manageSub.isPending}
                        onClick={() =>
                          manageSub.mutate({ userId: item.member.id, action: "cancel" })
                        }
                        className="text-destructive hover:bg-destructive/15"
                      >
                        Cancelar Assinatura
                      </Button>
                    </div>
                  ) : null}
                </div>
              );
            })}
            <LoadMoreBar
              shownCount={shownSubscribers.length}
              totalCount={filtered.length}
              step={DEFAULT_LIST_PAGE_SIZE}
              onLoadMore={() => setVisibleLimit((c) => c + DEFAULT_LIST_PAGE_SIZE)}
              itemLabel="assinantes"
            />
          </>
        )}
      </section>
    </>
  );
}

function TeamOperationsPanel({ me, data }: { me: Me; data: AdminData }) {
  const autoSnap = useAutonomousSnapshot();
  const [refreshNonce, setRefreshNonce] = useState(0);
  const [proposalsLimit, setProposalsLimit] = useState(DEFAULT_LIST_PAGE_SIZE);
  const [patrolsLimit, setPatrolsLimit] = useState(DEFAULT_LIST_PAGE_SIZE);
  const [proposalKind, setProposalKind] = useState<"promo_code" | "store_discount">("promo_code");
  const [proposalCode, setProposalCode] = useState("EB-APOIO350");
  const [proposalCoins, setProposalCoins] = useState("350");
  const [proposalDiscountPct, setProposalDiscountPct] = useState("15");
  const [proposalReason, setProposalReason] = useState("");

  void refreshNonce;
  const proposals = readTeamProposals();
  const patrols = readPatrolLogs();
  const shownProposals = proposals.slice(0, proposalsLimit);
  const shownPatrols = patrols.slice(0, patrolsLimit);

  const decideProposal = useAction(
    async ({ proposalId, decision }: { proposalId: string; decision: "approved" | "rejected" }) => {
      const reviewed = reviewTeamProposal({
        proposalId,
        decision,
        reviewerNick: me.profile.nick,
        reviewerRobloxId: me.profile.roblox_id,
        canApprove: Boolean(me.isCreator || me.isAdmin),
      });

      if (decision === "approved") {
        if (reviewed.kind === "promo_code" && reviewed.code) {
          const { error } = await supabase.from("promo_codes").insert({
            code: reviewed.code,
            reward_kind: "coins",
            coins: clampProposalCoins(reviewed.coinsAmount ?? 350),
            max_uses: reviewed.maxUses ?? 100,
            created_by: me.id,
          });
          if (error && error.code !== "23505") {
            throw new Error("Aprovada na fila, mas não foi possível gravar o código no cofre.");
          }
        } else if (reviewed.kind === "store_discount") {
          const safePct = clampProposalDiscountPct(reviewed.discountPct ?? 15);
          const { error } = await supabase.rpc("set_discounts", {
            _coin:
              reviewed.discountTarget === "vip_discount" ? data.settings.coin_discount : safePct,
            _vip:
              reviewed.discountTarget === "coin_discount" ? data.settings.vip_discount : safePct,
          });
          if (error) {
            throw actionError(error, "Não foi possível aplicar o desconto aprovado.");
          }
        }
      }

      setRefreshNonce((n) => n + 1);
      return decision;
    },
    {
      refresh: ["admin", "shop"],
      success: (decision) =>
        decision === "approved"
          ? "✅ Proposta aprovada e ativada com anúncio oficial no chat!"
          : "❌ Proposta recusada.",
    },
  );

  function handleCreateProposal(e: FormEvent) {
    e.preventDefault();
    try {
      createTeamProposal({
        kind: proposalKind,
        code: proposalKind === "promo_code" ? proposalCode : undefined,
        coinsAmount:
          proposalKind === "promo_code"
            ? clampProposalCoins(Number(proposalCoins) || 350)
            : undefined,
        discountPct:
          proposalKind === "store_discount"
            ? clampProposalDiscountPct(Number(proposalDiscountPct) || 15)
            : undefined,
        discountTarget: proposalKind === "store_discount" ? "coin_discount" : undefined,
        rationale: proposalReason,
      });
      setProposalReason("");
      setRefreshNonce((n) => n + 1);
      toast.success("Proposta enviada para a fila pendente (aguardando aprovação do comando).");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível registrar a proposta.");
    }
  }

  return (
    <div className="space-y-4">
      <section className={CARD}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className={SECTION_TITLE}>⚡ Equipe Autônoma EB (30 Integrantes)</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Setor A (Suporte EB: {autoSnap.onlineTicketsStaff}/10), Setor B (Suporte Loja:{" "}
              {autoSnap.onlineStoreStaff}/10) e Setor C (Admin Suporte: {autoSnap.onlineGuardStaff}
              /10 — sem acesso ao /admin).
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => {
              const res = runAdminSuportePatrol({ sampleSize: 500, forceLog: true });
              setRefreshNonce((n) => n + 1);
              toast.success(res.summary);
            }}
          >
            <ShieldAlert className="size-3.5 mr-1.5" /> Executar Varredura Setor C
          </Button>
        </div>
      </section>

      <section className={CARD}>
        <h3 className={SECTION_TITLE}>📋 Nova Proposta da Equipe (Aprovação Obrigatória)</h3>
        <p className="mt-1 text-xs text-muted-foreground">
          Trava rígida: códigos entre <strong>300 e 400 coins</strong> e descontos entre{" "}
          <strong>10% e 25%</strong>. Nada é ativado antes da sua aprovação explícita.
        </p>

        <form onSubmit={handleCreateProposal} className="mt-3 grid gap-3 sm:grid-cols-3">
          <div className="space-y-1">
            <Label htmlFor="prop-kind">Tipo de Proposta</Label>
            <select
              id="prop-kind"
              className={SELECT_CLASS}
              value={proposalKind}
              onChange={(e) =>
                setProposalKind(
                  e.target.value === "store_discount" ? "store_discount" : "promo_code",
                )
              }
            >
              <option value="promo_code" className="bg-card">
                Código Promocional (300–400 coins)
              </option>
              <option value="store_discount" className="bg-card">
                Desconto na Loja (10%–25%)
              </option>
            </select>
          </div>

          {proposalKind === "promo_code" ? (
            <>
              <div className="space-y-1">
                <Label htmlFor="prop-code">Código Sugerido</Label>
                <Input
                  id="prop-code"
                  value={proposalCode}
                  onChange={(e) => setProposalCode(e.target.value.toUpperCase())}
                  maxLength={20}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="prop-coins">Coins (300 a 400)</Label>
                <Input
                  id="prop-coins"
                  inputMode="numeric"
                  value={proposalCoins}
                  onChange={(e) => setProposalCoins(e.target.value.replace(/\D/g, "").slice(0, 3))}
                />
              </div>
            </>
          ) : (
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="prop-pct">Desconto % (10% a 25%)</Label>
              <Input
                id="prop-pct"
                inputMode="numeric"
                value={proposalDiscountPct}
                onChange={(e) =>
                  setProposalDiscountPct(e.target.value.replace(/\D/g, "").slice(0, 2))
                }
              />
            </div>
          )}

          <div className="space-y-1 sm:col-span-2">
            <Label htmlFor="prop-reason">Justificativa da Equipe</Label>
            <Input
              id="prop-reason"
              placeholder="Motivo operacional da sugestão..."
              value={proposalReason}
              onChange={(e) => setProposalReason(e.target.value)}
            />
          </div>

          <div className="flex items-end">
            <Button type="submit" variant="outline" className="w-full font-semibold">
              Registrar Pendente
            </Button>
          </div>
        </form>
      </section>

      <section className="space-y-3">
        <h3 className={SECTION_TITLE}>Fila de Propostas da Equipe ({proposals.length})</h3>
        {proposals.length === 0 ? (
          <EmptyState>Nenhuma proposta registrada pela equipe ainda.</EmptyState>
        ) : (
          <>
            <ul className="space-y-2.5">
              {shownProposals.map((prop) => (
                <li
                  key={prop.id}
                  className="flex flex-col justify-between gap-2 rounded-xl border border-border bg-card p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-display text-lg font-bold uppercase tracking-wide">
                        {prop.title}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Sugerido por <strong>{prop.proposedByNick}</strong> ({prop.proposedByRole})
                        · {formatDateTime(prop.createdAt)}
                      </p>
                    </div>
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[0.7rem] font-bold uppercase ${
                        prop.status === "approved"
                          ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                          : prop.status === "rejected"
                            ? "border-destructive/40 bg-destructive/15 text-destructive"
                            : "border-amber-500/40 bg-amber-500/15 text-amber-300"
                      }`}
                    >
                      {prop.status === "pending"
                        ? "Aguardando Aprovação"
                        : prop.status === "approved"
                          ? `Aprovada por @${prop.reviewedByNick ?? "Comando"}`
                          : `Recusada por @${prop.reviewedByNick ?? "Comando"}`}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">{prop.rationale}</p>
                  {prop.status === "pending" ? (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <Button
                        size="sm"
                        disabled={decideProposal.isPending}
                        onClick={() =>
                          decideProposal.mutate({ proposalId: prop.id, decision: "approved" })
                        }
                      >
                        ✅ Aprovar e Ativar
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={decideProposal.isPending}
                        onClick={() =>
                          decideProposal.mutate({ proposalId: prop.id, decision: "rejected" })
                        }
                      >
                        Recusar
                      </Button>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
            <LoadMoreBar
              shownCount={shownProposals.length}
              totalCount={proposals.length}
              step={DEFAULT_LIST_PAGE_SIZE}
              onLoadMore={() => setProposalsLimit((c) => c + DEFAULT_LIST_PAGE_SIZE)}
              itemLabel="propostas"
            />
          </>
        )}
      </section>

      <section className="space-y-3">
        <h3 className={SECTION_TITLE}>🛡️ Patrulha Setor C (Admin Suporte · Auto-Reparo)</h3>
        {patrols.length === 0 ? (
          <EmptyState>Nenhuma varredura registrada ainda neste navegador.</EmptyState>
        ) : (
          <>
            <ul className="divide-y divide-border rounded-xl border border-border bg-card px-4">
              {shownPatrols.map((log) => (
                <li key={log.id} className="py-3 text-xs">
                  <p className="font-semibold text-foreground">{log.summary}</p>
                  <p className="mt-0.5 text-muted-foreground">
                    Guardião: {log.guardianNick} ({log.guardianRole}) ·{" "}
                    {formatDateTime(log.createdAt)}
                  </p>
                </li>
              ))}
            </ul>
            <LoadMoreBar
              shownCount={shownPatrols.length}
              totalCount={patrols.length}
              step={DEFAULT_LIST_PAGE_SIZE}
              onLoadMore={() => setPatrolsLimit((c) => c + DEFAULT_LIST_PAGE_SIZE)}
              itemLabel="varreduras"
            />
          </>
        )}
      </section>
    </div>
  );
}
