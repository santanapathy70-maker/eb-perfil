import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import {
  AlertTriangle,
  ChevronsUp,
  Coins,
  Layers,
  Lock,
  Megaphone,
  ShieldAlert,
  Sparkles,
} from "lucide-react";

import { parseExtraData, type GlobalAnnouncement } from "@/lib/app-types";
import { DIVISIONS } from "@/lib/divisions";
import { formatCompactCoins } from "@/lib/format";
import {
  adminQuery,
  globalAnnouncementsQuery,
  meQuery,
  rpcCall,
  type AdminData,
  type Me,
} from "@/lib/queries";
import {
  CREATOR_ROBLOX_ID,
  MAX_SLOTS,
  canZioActOnTarget,
  readSlotsFromExtra,
  zioGrantableRanks,
} from "@/lib/ranks";
import { ALL_TAGS_LIST } from "@/lib/shop";
import { useAction } from "@/hooks/use-action";
import { PageHeader } from "@/components/brand";
import { TagBadge } from "@/components/member-avatar";
import { EmptyState, RouteError, RouteNotFound, TabSkeleton } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";

export const Route = createFileRoute("/_authenticated/zio")({
  head: () => ({
    meta: [
      { title: "Comandos Especiais Zio — EB Perfil" },
      {
        name: "description",
        content: "Painel exclusivo de comandos táticos da Zio Company, Sub-Creator e Creator.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  loader: ({ context }) => {
    void context.queryClient.prefetchQuery(meQuery);
  },
  component: ZioCommandsPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

const CARD = "rounded-xl border border-border bg-card p-5";
const SECTION_TITLE = "font-display text-lg font-bold uppercase tracking-wide";
const SELECT_CLASS =
  "h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring";

function ZioCommandsPage() {
  const { data: me } = useSuspenseQuery(meQuery);
  const [activeTab, setActiveTab] = useState("anuncio");
  const { data: adminData, isPending } = useQuery({
    ...adminQuery,
    enabled: me.isZioAccess,
  });
  const { data: announcements = [] } = useQuery({
    ...globalAnnouncementsQuery,
    enabled: me.isZioAccess,
  });

  if (!me.isZioAccess) {
    return (
      <>
        <PageHeader title="Comandos Especiais Zio" />
        <EmptyState>
          Acesso restrito exclusivamente às patentes Zio Company, Sub-Creator e Creator.
        </EmptyState>
      </>
    );
  }

  const members = adminData?.members ?? [];

  return (
    <>
      <PageHeader
        title="🛡️ Comandos Especiais Zio"
        subtitle="Poderes acima de HeadAdmin e Admin (hierarquia estritamente abaixo de Creator e Sub-Creator)."
      />

      {isPending && !adminData ? (
        <TabSkeleton />
      ) : (
        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
          <TabsList className="flex w-full justify-start overflow-x-auto [scrollbar-width:none]">
            <TabsTrigger value="anuncio" className="gap-1.5">
              <Megaphone className="size-3.5" /> Anúncio Global
            </TabsTrigger>
            <TabsTrigger value="coins" className="gap-1.5">
              <Coins className="size-3.5" /> Coins
            </TabsTrigger>
            <TabsTrigger value="patentes" className="gap-1.5">
              <ChevronsUp className="size-3.5" /> Patentes &amp; Divisões
            </TabsTrigger>
            <TabsTrigger value="slots" className="gap-1.5">
              <Layers className="size-3.5" /> Slots &amp; Tags
            </TabsTrigger>
            <TabsTrigger value="disciplina" className="gap-1.5">
              <AlertTriangle className="size-3.5" /> Disciplina
            </TabsTrigger>
          </TabsList>

          <TabsContent value="anuncio">
            {activeTab === "anuncio" ? (
              <GlobalAnnouncementTab announcements={announcements} />
            ) : null}
          </TabsContent>

          <TabsContent value="coins">
            {activeTab === "coins" ? <ZioCoinsTab me={me} members={members} /> : null}
          </TabsContent>

          <TabsContent value="patentes">
            {activeTab === "patentes" ? <ZioRankDivisionTab me={me} members={members} /> : null}
          </TabsContent>

          <TabsContent value="slots">
            {activeTab === "slots" ? <ZioSlotsTagsTab me={me} members={members} /> : null}
          </TabsContent>

          <TabsContent value="disciplina">
            {activeTab === "disciplina" ? <ZioDisciplineTab me={me} members={members} /> : null}
          </TabsContent>
        </Tabs>
      )}
    </>
  );
}

type ZioMember = AdminData["members"][number];
type ZioMe = Me;

function useMemberPicker(members: ZioMember[]) {
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string>("");
  const filtered = members.filter((m) =>
    m.nick.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const selected = members.find((m) => m.id === selectedId) ?? filtered[0] ?? members[0] ?? null;

  return { search, setSearch, selected, setSelectedId, filtered };
}

function MemberSelector({
  id,
  label,
  picker,
  me,
}: {
  id: string;
  label: string;
  picker: ReturnType<typeof useMemberPicker>;
  me: ZioMe;
}) {
  const target = picker.selected;
  const protectedTarget =
    target !== null &&
    target.id !== me.id &&
    !canZioActOnTarget(
      me.profile.rank,
      me.profile.roblox_id,
      me.profile.extra_data,
      target.rank,
      target.roblox_id,
      target.extra_data,
    );

  return (
    <div className="space-y-2 rounded-lg border border-border bg-background/50 p-3">
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor={`${id}-search`}>Filtrar por Nick</Label>
          <Input
            id={`${id}-search`}
            placeholder="Digite o nick do militar..."
            value={picker.search}
            onChange={(e) => picker.setSearch(e.target.value)}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor={id}>{label}</Label>
          <select
            id={id}
            className={SELECT_CLASS}
            value={target?.id ?? ""}
            onChange={(e) => picker.setSelectedId(e.target.value)}
          >
            {picker.filtered.map((m) => (
              <option key={m.id} value={m.id} className="bg-card">
                @{m.nick} · {m.rank} ({formatCompactCoins(m.coins)})
              </option>
            ))}
          </select>
        </div>
      </div>

      {protectedTarget ? (
        <p className="flex items-center gap-1.5 rounded-md border border-destructive/50 bg-destructive/10 px-2.5 py-1.5 text-xs font-semibold text-destructive">
          <Lock className="size-3.5 shrink-0" />
          Hierarquia Protegida: este militar possui patente superior (Creator ou Sub-Creator) e não
          pode ser alterado por Zio Company.
        </p>
      ) : null}
    </div>
  );
}

function GlobalAnnouncementTab({ announcements }: { announcements: GlobalAnnouncement[] }) {
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [priority, setPriority] = useState<"zio" | "urgent" | "normal">("zio");

  const send = useAction(
    () =>
      rpcCall(
        "zio_send_global_announcement",
        { _title: title, _message: message, _priority: priority },
        "Não foi possível transmitir o anúncio global.",
      ),
    {
      refresh: ["global-announcements", "admin"],
      success: () => {
        setTitle("");
        setMessage("");
        return "📢 Anúncio Global enviado para a tela de todos os militares!";
      },
    },
  );

  function submit(e: FormEvent) {
    e.preventDefault();
    send.mutate(undefined);
  }

  return (
    <div className="space-y-4">
      <section className={CARD}>
        <h2 className="flex items-center gap-2 font-display text-lg font-bold uppercase tracking-wide">
          <Megaphone className="size-5 text-primary" /> Transmitir Anúncio Global Online
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Aparece no topo da tela de todos os militares sincronizados no banco global em até 5
          segundos.
        </p>
        <form onSubmit={submit} className="mt-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="zio-ann-title">Título do Comunicado</Label>
              <Input
                id="zio-ann-title"
                placeholder="Ex.: Convocação Geral no Quartel"
                maxLength={90}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="zio-ann-prio">Prioridade</Label>
              <select
                id="zio-ann-prio"
                className={SELECT_CLASS}
                value={priority}
                onChange={(e) => setPriority(e.target.value as "zio" | "urgent" | "normal")}
              >
                <option value="zio" className="bg-card">
                  🛡️ Comunicado Zio Company
                </option>
                <option value="urgent" className="bg-card">
                  🚨 Alerta Urgente
                </option>
                <option value="normal" className="bg-card">
                  📢 Informativo Geral
                </option>
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="zio-ann-msg">Mensagem</Label>
            <Textarea
              id="zio-ann-msg"
              rows={3}
              maxLength={420}
              placeholder="Escreva as instruções exibidas na tela de todos os militares online..."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              required
            />
          </div>

          <Button type="submit" className="btn-glow w-full font-semibold" disabled={send.isPending}>
            {send.isPending ? "Transmitindo…" : "📢 Enviar Anúncio Global"}
          </Button>
        </form>
      </section>

      {announcements.length > 0 ? (
        <section className={CARD}>
          <h3 className={SECTION_TITLE}>Últimos Anúncios Globais</h3>
          <ul className="mt-3 divide-y divide-border">
            {announcements.slice(0, 8).map((a) => (
              <li key={a.id} className="py-2.5 text-sm">
                <p className="font-semibold text-primary">
                  {a.title} · <span className="text-xs text-muted-foreground">@{a.authorNick}</span>
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">{a.message}</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

const COIN_PRESETS = [
  { label: "+1.000", amount: 1000 },
  { label: "+100K", amount: 100_000 },
  { label: "+1M", amount: 1_000_000 },
  { label: "+1B", amount: 1_000_000_000 },
  { label: "+1T", amount: 1_000_000_000_000 },
  { label: "-1.000", amount: -1000 },
  { label: "-100K", amount: -100_000 },
] as const;

function ZioCoinsTab({ me, members }: { me: ZioMe; members: ZioMember[] }) {
  const picker = useMemberPicker(members);
  const [amountInput, setAmountInput] = useState("10000");

  const adjust = useAction(
    (delta: number) =>
      rpcCall(
        "zio_adjust_coins",
        { _user: picker.selected?.id ?? "", _amount: delta },
        "Não foi possível ajustar as moedas.",
      ),
    {
      refresh: ["admin", "me", "members"],
      success: () => "🪙 Moedas atualizadas no banco global!",
    },
  );

  return (
    <section className={CARD}>
      <h2 className="flex items-center gap-2 font-display text-lg font-bold uppercase tracking-wide">
        <Coins className="size-5 text-primary" /> Conceder ou Remover Moedas
      </h2>
      <p className="mt-1 text-xs text-muted-foreground">
        Adicione moedas em qualquer quantidade (1M, 1B, 1T+) ou remova de membros abaixo na
        hierarquia.
      </p>

      <div className="mt-4 space-y-4">
        <MemberSelector id="zio-coins-member" label="Militar Alvo" picker={picker} me={me} />

        {picker.selected ? (
          <p className="text-xs text-muted-foreground">
            Saldo atual de <strong>@{picker.selected.nick}</strong>:{" "}
            <strong className="text-primary">🪙 {formatCompactCoins(picker.selected.coins)}</strong>{" "}
            ({picker.selected.coins.toLocaleString("pt-BR")} coins)
          </p>
        ) : null}

        <div className="flex flex-wrap gap-1.5">
          {COIN_PRESETS.map((p) => (
            <Button
              key={p.label}
              type="button"
              size="sm"
              variant={p.amount < 0 ? "outline" : "secondary"}
              disabled={adjust.isPending || !picker.selected}
              onClick={() => adjust.mutate(p.amount)}
            >
              {p.label}
            </Button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            const val = Number(amountInput);
            if (!Number.isFinite(val) || val === 0) return;
            adjust.mutate(val);
          }}
          className="grid grid-cols-[minmax(0,1fr)_auto] gap-2"
        >
          <Input
            inputMode="numeric"
            placeholder="Ex.: 50000 ou -5000"
            value={amountInput}
            onChange={(e) => setAmountInput(e.target.value.replace(/[^\d-]/g, ""))}
          />
          <Button
            type="submit"
            className="btn-glow"
            disabled={adjust.isPending || !picker.selected}
          >
            Aplicar Coins
          </Button>
        </form>
      </div>
    </section>
  );
}

function ZioRankDivisionTab({ me, members }: { me: ZioMe; members: ZioMember[] }) {
  const picker = useMemberPicker(members);
  const allowedRanks = zioGrantableRanks(me.profile.rank, me.profile.roblox_id);

  const [slot, setSlot] = useState(1);
  const [rank, setRank] = useState("Soldado");
  const [division, setDivision] = useState<string>("__KEEP__");
  const [reason, setReason] = useState("Comando Especial Zio");

  const targetSlots = picker.selected
    ? readSlotsFromExtra(picker.selected.extra_data, picker.selected.rank, null).maxSlots
    : 1;

  const apply = useAction(
    () =>
      rpcCall(
        "zio_set_rank_division",
        {
          _user: picker.selected?.id ?? "",
          _slot: slot,
          _rank: rank,
          _division: division === "__KEEP__" ? null : division,
          _reason: reason,
        },
        "Não foi possível alterar patente ou divisão.",
      ),
    {
      refresh: ["admin", "me", "members", "promotions"],
      success: () => "🎖️ Patente e divisão atualizadas no slot!",
    },
  );

  return (
    <section className={CARD}>
      <h2 className="flex items-center gap-2 font-display text-lg font-bold uppercase tracking-wide">
        <ChevronsUp className="size-5 text-primary" /> Promover / Rebaixar Patentes &amp; Divisões
      </h2>
      <p className="mt-1 text-xs text-muted-foreground">
        Zio Company pode promover/rebaixar até HeadAdmin. Cargos Creator, Sub-Creator e Zio Company
        permanecem exclusivos do Creator.
      </p>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          apply.mutate(undefined);
        }}
        className="mt-4 space-y-3"
      >
        <MemberSelector id="zio-rank-member" label="Militar Alvo" picker={picker} me={me} />

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1">
            <Label htmlFor="zio-rank-slot">Slot (1 a {targetSlots})</Label>
            <select
              id="zio-rank-slot"
              className={SELECT_CLASS}
              value={slot}
              onChange={(e) => setSlot(Number(e.target.value))}
            >
              {Array.from({ length: targetSlots }, (_, idx) => idx + 1).map((n) => (
                <option key={n} value={n} className="bg-card">
                  Slot {n}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <Label htmlFor="zio-rank-select">Nova Patente</Label>
            <select
              id="zio-rank-select"
              className={SELECT_CLASS}
              value={rank}
              onChange={(e) => setRank(e.target.value)}
            >
              {allowedRanks.map((r) => (
                <option key={r} value={r} className="bg-card">
                  {r}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <Label htmlFor="zio-div-select">Divisão do Slot</Label>
            <select
              id="zio-div-select"
              className={SELECT_CLASS}
              value={division}
              onChange={(e) => setDivision(e.target.value)}
            >
              <option value="__KEEP__" className="bg-card">
                Manter divisão atual
              </option>
              {DIVISIONS.map((d) => (
                <option key={d.code} value={d.code} className="bg-card">
                  {d.code} — {d.short}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-1">
          <Label htmlFor="zio-rank-reason">Motivo registrado</Label>
          <Input
            id="zio-rank-reason"
            maxLength={120}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>

        <Button
          type="submit"
          className="btn-glow w-full font-semibold"
          disabled={apply.isPending || !picker.selected}
        >
          Aplicar Patente &amp; Divisão
        </Button>
      </form>
    </section>
  );
}

function ZioSlotsTagsTab({ me, members }: { me: ZioMe; members: ZioMember[] }) {
  const picker = useMemberPicker(members);
  const currentMax = picker.selected
    ? readSlotsFromExtra(picker.selected.extra_data, picker.selected.rank, null).maxSlots
    : 1;
  const [maxSlots, setMaxSlots] = useState<number>(currentMax);
  const [tagId, setTagId] = useState<string>("tag_vip");
  const [tagAction, setTagAction] = useState<"equip" | "grant" | "revoke">("equip");

  const grantableTags = ALL_TAGS_LIST.filter(
    (t) =>
      me.profile.roblox_id === CREATOR_ROBLOX_ID ||
      (t.id !== "tag_creator" && t.id !== "tag_subcreator"),
  );

  const applySlots = useAction(
    () =>
      rpcCall(
        "zio_manage_slots_tags",
        {
          _user: picker.selected?.id ?? "",
          _max_slots: maxSlots,
        },
        "Não foi possível alterar os slots.",
      ),
    {
      refresh: ["admin", "me", "members"],
      success: () => "📦 Quantidade de slots atualizada!",
    },
  );

  const applyTag = useAction(
    () =>
      rpcCall(
        "zio_manage_slots_tags",
        {
          _user: picker.selected?.id ?? "",
          _tag: tagId,
          _action: tagAction,
        },
        "Não foi possível atualizar a tag.",
      ),
    {
      refresh: ["admin", "me", "members"],
      success: () => "🏷️ Tag especial atualizada para o militar!",
    },
  );

  return (
    <div className="space-y-4">
      <section className={CARD}>
        <h2 className="flex items-center gap-2 font-display text-lg font-bold uppercase tracking-wide">
          <Layers className="size-5 text-primary" /> Desbloquear / Bloquear Slots (1 a {MAX_SLOTS})
        </h2>
        <div className="mt-4 space-y-3">
          <MemberSelector id="zio-slots-member" label="Militar Alvo" picker={picker} me={me} />
          <p className="text-xs text-muted-foreground">
            Slots atuais do militar:{" "}
            <strong>
              {currentMax}/{MAX_SLOTS}
            </strong>
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {[1, 2, 3, 4, 5].map((n) => (
              <Button
                key={n}
                type="button"
                size="sm"
                variant={maxSlots === n ? "default" : "outline"}
                onClick={() => setMaxSlots(n)}
              >
                {n} {n === 1 ? "Slot" : "Slots"}
              </Button>
            ))}
            <Button
              type="button"
              size="sm"
              className="btn-glow"
              disabled={applySlots.isPending || !picker.selected}
              onClick={() => applySlots.mutate(undefined)}
            >
              Salvar Slots ({maxSlots})
            </Button>
          </div>
        </div>
      </section>

      <section className={CARD}>
        <h2 className="flex items-center gap-2 font-display text-lg font-bold uppercase tracking-wide">
          <Sparkles className="size-5 text-primary" /> Conceder / Remover Tags Especiais (VIP,
          Elite…)
        </h2>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted-foreground">Prévia:</span>
          <TagBadge tag={tagId} />
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="zio-tag-select">Tag Colorida &amp; Animada</Label>
            <select
              id="zio-tag-select"
              className={SELECT_CLASS}
              value={tagId}
              onChange={(e) => setTagId(e.target.value)}
            >
              {grantableTags.map((t) => (
                <option key={t.id} value={t.id} className="bg-card">
                  {t.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="zio-tag-action">Ação</Label>
            <select
              id="zio-tag-action"
              className={SELECT_CLASS}
              value={tagAction}
              onChange={(e) => setTagAction(e.target.value as "equip" | "grant" | "revoke")}
            >
              <option value="equip" className="bg-card">
                Conceder e Equipar Agora
              </option>
              <option value="grant" className="bg-card">
                Apenas Conceder Tag
              </option>
              <option value="revoke" className="bg-card">
                Remover Tag do Militar
              </option>
            </select>
          </div>
        </div>
        <Button
          type="button"
          className="btn-glow mt-3 w-full font-semibold"
          disabled={applyTag.isPending || !picker.selected}
          onClick={() => applyTag.mutate(undefined)}
        >
          Executar Tag no Militar
        </Button>
      </section>
    </div>
  );
}

const DURATION_PRESETS = [
  { label: "15 min", minutes: 15 },
  { label: "1 hora", minutes: 60 },
  { label: "24 horas", minutes: 1440 },
  { label: "7 dias", minutes: 10080 },
] as const;

function ZioDisciplineTab({ me, members }: { me: ZioMe; members: ZioMember[] }) {
  const picker = useMemberPicker(members);
  const [action, setAction] = useState<"warn" | "mute" | "unmute" | "temp_ban" | "unban">("warn");
  const [minutes, setMinutes] = useState(60);
  const [reason, setReason] = useState("");

  const selectedExtra = picker.selected ? parseExtraData(picker.selected.extra_data) : null;

  const punish = useAction(
    () =>
      rpcCall(
        "zio_punish_member",
        {
          _user: picker.selected?.id ?? "",
          _action: action,
          _minutes: minutes,
          _reason: reason,
        },
        "Não foi possível aplicar a punição disciplinar.",
      ),
    {
      refresh: ["admin", "me", "members"],
      success: () => {
        setReason("");
        return "⚖️ Medida disciplinar aplicada e registrada na auditoria!";
      },
    },
  );

  return (
    <section className={CARD}>
      <h2 className="flex items-center gap-2 font-display text-lg font-bold uppercase tracking-wide">
        <ShieldAlert className="size-5 text-primary" /> Avisos, Mute no Chat &amp; Ban Temporário
      </h2>
      <p className="mt-1 text-xs text-muted-foreground">
        Atua contra membros comuns, oficiais e Admins. Nunca funciona contra Creator ou Sub-Creator.
      </p>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          punish.mutate(undefined);
        }}
        className="mt-4 space-y-3"
      >
        <MemberSelector id="zio-disc-member" label="Militar Alvo" picker={picker} me={me} />

        {selectedExtra ? (
          <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
            <span>Avisos acumulados: {selectedExtra.warnings?.length ?? 0}</span>
            {selectedExtra.muted_until &&
            new Date(selectedExtra.muted_until).getTime() > Date.now() ? (
              <span className="font-semibold text-primary">
                🔇 Mutado até {new Date(selectedExtra.muted_until).toLocaleString("pt-BR")}
              </span>
            ) : null}
            {selectedExtra.banned_until &&
            new Date(selectedExtra.banned_until).getTime() > Date.now() ? (
              <span className="font-semibold text-destructive">
                🚫 Banido até {new Date(selectedExtra.banned_until).toLocaleString("pt-BR")}
              </span>
            ) : null}
          </div>
        ) : null}

        <div className="space-y-1">
          <Label htmlFor="zio-disc-action">Medida Disciplinar</Label>
          <select
            id="zio-disc-action"
            className={SELECT_CLASS}
            value={action}
            onChange={(e) =>
              setAction(e.target.value as "warn" | "mute" | "unmute" | "temp_ban" | "unban")
            }
          >
            <option value="warn" className="bg-card">
              ⚠️ Enviar Aviso Disciplinar na Tela
            </option>
            <option value="mute" className="bg-card">
              🔇 Silenciar (Mute) no Chat da Comunidade
            </option>
            <option value="unmute" className="bg-card">
              🔊 Remover Mute do Chat
            </option>
            <option value="temp_ban" className="bg-card">
              🚫 Banimento Temporário do App
            </option>
            <option value="unban" className="bg-card">
              ✅ Remover Banimento
            </option>
          </select>
        </div>

        {action === "mute" || action === "temp_ban" ? (
          <div className="space-y-1.5">
            <Label>Duração ({minutes} minutos)</Label>
            <div className="flex flex-wrap gap-1.5">
              {DURATION_PRESETS.map((d) => (
                <Button
                  key={d.label}
                  type="button"
                  size="sm"
                  variant={minutes === d.minutes ? "default" : "outline"}
                  onClick={() => setMinutes(d.minutes)}
                >
                  {d.label}
                </Button>
              ))}
            </div>
          </div>
        ) : null}

        <div className="space-y-1">
          <Label htmlFor="zio-disc-reason">Motivo / Justificativa</Label>
          <Input
            id="zio-disc-reason"
            placeholder="Descreva o motivo para registro na Auditoria..."
            maxLength={180}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>

        <Button
          type="submit"
          variant={action === "temp_ban" ? "destructive" : "default"}
          className="w-full font-semibold"
          disabled={punish.isPending || !picker.selected}
        >
          Aplicar Comando Disciplinar
        </Button>
      </form>
    </section>
  );
}
