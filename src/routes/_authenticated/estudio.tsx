import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useState, type ChangeEvent, type FormEvent } from "react";
import {
  CheckCircle2,
  Coins,
  Crown,
  Flame,
  ImagePlus,
  Lock,
  Palette,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  Wand2,
  X,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";

import { adminQuery, meQuery, rpcCall, studioQuery } from "@/lib/queries";
import { parseExtraData } from "@/lib/app-types";
import { formatCompactCoins } from "@/lib/format";
import { CREATOR_ROBLOX_ID } from "@/lib/ranks";
import { formatBRL, parseBRL, PIX_KEY } from "@/lib/shop";
import {
  compressImageFileToDataUrl,
  deriveAutoAnimations,
  detectProtectedStudioNames,
  PRISM_PALETTE,
  sanitizeStudioImageUrl,
  STUDIO_COLORS,
  STUDIO_DESTINATION_LABELS,
  STUDIO_KIND_LABELS,
  STUDIO_NICK_STYLE_LABELS,
  type StudioAutoAnimEffect,
  type StudioColorId,
  type StudioDestination,
  type StudioItem,
  type StudioItemKind,
  type StudioNickTextStyle,
} from "@/lib/studio";
import { useAction } from "@/hooks/use-action";
import { PageHeader } from "@/components/brand";
import { DivisionBadge, StudioRankChip } from "@/components/division-badge";
import { MemberAvatar, NickDisplay, TagBadge } from "@/components/member-avatar";
import { ProfileBanner } from "@/components/profile-banner";
import { RouteError, RouteNotFound } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/estudio")({
  head: () => ({
    meta: [
      { title: "Estúdio de Criação — EB Perfil" },
      {
        name: "description",
        content:
          "Estúdio exclusivo para criar patentes, divisões, molduras, banners, tags e estilos de nick animados.",
      },
    ],
  }),
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(meQuery),
      context.queryClient.ensureQueryData(studioQuery),
    ]),
  component: EstudioPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

const ANIM_LABELS: Record<StudioAutoAnimEffect, string> = {
  pulse_glow: "Brilho Pulsante",
  floating_particles: "Partículas Flutuantes",
  gradient_flow: "Gradiente Animado",
  orbit_spin: "Órbita Giratória",
  prismatic_letters: "Letras Prismáticas",
  neon_sweep: "Varredura Neon",
};

type StudioTab = "criar" | "catalogo" | "aprovacoes" | "permissoes";

function ColorSwatchPicker({
  label,
  value,
  customHex,
  onChange,
  onCustomHexChange,
}: {
  label: string;
  value: StudioColorId;
  customHex: string;
  onChange: (c: StudioColorId) => void;
  onCustomHexChange: (hex: string) => void;
}) {
  return (
    <div className="space-y-2 rounded-xl border border-border/80 bg-background/50 p-3">
      <div className="flex items-center justify-between gap-2">
        <Label className="text-xs font-bold uppercase tracking-wider text-primary">{label}</Label>
        <span className="text-[0.7rem] text-muted-foreground">
          {value === "custom"
            ? `Hex ${customHex}`
            : (STUDIO_COLORS.find((c) => c.id === value)?.label ?? value)}
        </span>
      </div>
      <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6">
        {STUDIO_COLORS.map((c) => {
          const active = value === c.id;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => onChange(c.id)}
              aria-pressed={active}
              className={cn(
                "flex min-h-11 flex-col items-center justify-center gap-1 rounded-lg border px-1.5 py-1.5 text-[0.65rem] font-semibold transition-all",
                active
                  ? "border-primary bg-primary/15 text-foreground ring-2 ring-primary/60"
                  : "border-border bg-card/70 text-muted-foreground hover:border-primary/50 hover:text-foreground",
              )}
            >
              <span
                className="size-4 rounded-full border border-white/30 shadow-xs"
                style={{
                  background: c.isPrismatic
                    ? "linear-gradient(135deg,#ef4444,#eab308,#22c55e,#38bdf8,#a855f7)"
                    : c.hex,
                }}
              />
              <span className="max-w-full truncate">{c.label.split(" ")[0]}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => onChange("custom")}
          aria-pressed={value === "custom"}
          className={cn(
            "flex min-h-11 flex-col items-center justify-center gap-1 rounded-lg border px-1.5 py-1.5 text-[0.65rem] font-semibold transition-all",
            value === "custom"
              ? "border-primary bg-primary/15 text-foreground ring-2 ring-primary/60"
              : "border-border bg-card/70 text-muted-foreground hover:border-primary/50 hover:text-foreground",
          )}
        >
          <span
            className="size-4 rounded-full border border-white/30"
            style={{ background: customHex }}
          />
          <span>Livre</span>
        </button>
      </div>
      {value === "custom" ? (
        <div className="flex items-center gap-2 pt-1">
          <input
            type="color"
            aria-label={`${label} seletor hex`}
            value={customHex}
            onChange={(e) => onCustomHexChange(e.target.value)}
            className="h-10 w-14 cursor-pointer rounded-md border border-border bg-background p-1"
          />
          <Input
            value={customHex}
            onChange={(e) => onCustomHexChange(e.target.value)}
            placeholder="#eab308"
            maxLength={7}
            className="h-10 font-mono text-xs"
          />
        </div>
      ) : null}
    </div>
  );
}

function StudioItemPreviewCard({
  item,
  nickPreview,
  robloxId,
}: {
  item: StudioItem;
  nickPreview: string;
  robloxId: number | null;
}) {
  return (
    <div className="space-y-3">
      {item.kind === "banner" ? (
        <ProfileBanner bannerId={null} studioOverride={item} previewLabel="Prévia Ao Vivo" />
      ) : null}

      {item.kind === "frame" ? (
        <div className="flex items-center gap-4 rounded-xl border border-border/80 bg-background/70 p-4">
          <MemberAvatar robloxId={robloxId} frame={null} studioFrameOverride={item} />
          <div className="min-w-0">
            <p className="font-display text-lg font-bold uppercase tracking-wide text-foreground">
              {item.name || "Nova Moldura"}
            </p>
            <p className="text-xs text-muted-foreground">
              Anel giratório automático com interior e borda separados.
            </p>
          </div>
        </div>
      ) : null}

      {item.kind === "tag" ? (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border/80 bg-background/70 p-4">
          <TagBadge tag={null} studioTagOverride={item} />
          <span className="text-sm font-bold text-foreground">@{nickPreview}</span>
        </div>
      ) : null}

      {item.kind === "nick_effect" ? (
        <div className="rounded-xl border border-border/80 bg-background/70 p-4">
          <p className="text-[0.68rem] uppercase tracking-wider text-muted-foreground">
            Prévia do Nick Animado
          </p>
          <p className="mt-1 font-display text-2xl font-bold tracking-wide">
            <NickDisplay name={nickPreview || "rip_zio850"} studioEffectOverride={item} />
          </p>
        </div>
      ) : null}

      {item.kind === "division" ? (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border/80 bg-background/70 p-4">
          <DivisionBadge code={null} studioOverride={item} showFullName />
          <DivisionBadge code={null} studioOverride={item} />
        </div>
      ) : null}

      {item.kind === "rank" ? (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border/80 bg-background/70 p-4">
          <StudioRankChip rank={item.name} studioOverride={item} />
          <span className="text-xs text-muted-foreground">
            Equipável em Inventário e Slots de Patente.
          </span>
        </div>
      ) : null}
    </div>
  );
}

function EstudioPage() {
  const { data: me } = useSuspenseQuery(meQuery);
  const { data: studio } = useSuspenseQuery(studioQuery);
  const { data: adminData } = useQuery({ ...adminQuery, enabled: me.isCreator });

  const [tab, setTab] = useState<StudioTab>("criar");

  // Creation form state
  const [kind, setKind] = useState<StudioItemKind>("banner");
  const [name, setName] = useState("");
  const [shortText, setShortText] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [nickSample, setNickSample] = useState(me.profile.nick || "rip_zio850");
  const [innerColor, setInnerColor] = useState<StudioColorId>("dourado");
  const [innerCustomHex, setInnerCustomHex] = useState("#eab308");
  const [borderColor, setBorderColor] = useState<StudioColorId>("ciano");
  const [borderCustomHex, setBorderCustomHex] = useState("#06b6d4");
  const [imageUrl, setImageUrl] = useState("");
  const [nickTextStyle, setNickTextStyle] = useState<StudioNickTextStyle>("prismatic");
  const [splitPalette, setSplitPalette] = useState<string[]>([
    "#ef4444",
    "#eab308",
    "#22c55e",
    "#06b6d4",
  ]);
  const [destination, setDestination] = useState<StudioDestination>(
    me.isCreator ? "inventory_creator" : "coin_shop",
  );
  const [priceCoins, setPriceCoins] = useState("25000");
  const [maxStock, setMaxStock] = useState("10");
  const [priceBRL, setPriceBRL] = useState("19,90");
  const [paymentUrl, setPaymentUrl] = useState("");
  const [uploadingImage, setUploadingImage] = useState(false);

  const [decisionNoteById, setDecisionNoteById] = useState<Record<string, string>>({});

  const createItem = useAction(
    async () => {
      const cleanName = name.trim();
      if (cleanName.length < 2) throw new Error("Informe o nome/texto do item.");
      const parsedCoins = Math.max(0, Math.floor(Number(priceCoins.replace(/[^\d]/g, "") || 0)));
      const parsedStock = Math.max(1, Math.floor(Number(maxStock || 1)));
      const parsedCents = parseBRL(priceBRL) ?? 0;

      if ((destination === "coin_shop" || destination === "limited_shop") && parsedCoins <= 0) {
        throw new Error("Defina um preço válido em moedas.");
      }
      if (destination === "real_money" && parsedCents < 100) {
        throw new Error("Defina um preço em reais (mínimo R$ 1,00).");
      }

      return await rpcCall<{ status: string; matchedTerms?: string[] }>(
        "studio_create_item",
        {
          _kind: kind,
          _name: cleanName,
          _short_text: shortText.trim() || cleanName.slice(0, 16),
          _subtitle: subtitle.trim(),
          _inner_color: innerColor,
          _inner_custom_hex: innerColor === "custom" ? innerCustomHex : null,
          _border_color: borderColor,
          _border_custom_hex: borderColor === "custom" ? borderCustomHex : null,
          _image_url: imageUrl.trim() || null,
          _nick_text_style: nickTextStyle,
          _nick_letter_colors: nickTextStyle === "split_letters" ? splitPalette : [],
          _destination: destination,
          _price_coins: parsedCoins,
          _max_stock: parsedStock,
          _price_cents: parsedCents,
          _payment_url: destination === "real_money" ? paymentUrl.trim() || null : null,
        },
        "Não foi possível publicar a criação.",
      );
    },
    {
      refresh: ["studio", "shop", "me", "admin"],
      success: (res) => {
        setName("");
        setShortText("");
        setSubtitle("");
        setImageUrl("");
        if (res?.status === "pending_approval") {
          return `Nome protegido detectado (${res.matchedTerms?.join(", ") ?? ""}). Solicitação enviada para aprovação do Creator!`;
        }
        return "Item criado no Estúdio e sincronizado globalmente!";
      },
    },
  );

  const deleteItem = useAction(
    async (id: string) => {
      await rpcCall("studio_delete_item", { _id: id }, "Não foi possível remover o item.");
    },
    {
      refresh: ["studio", "shop", "me"],
      success: () => "Item removido do Estúdio e da Loja.",
    },
  );

  const decideApproval = useAction(
    async ({ id, approve }: { id: string; approve: boolean }) => {
      await rpcCall(
        "studio_decide_approval",
        { _id: id, _approve: approve, _note: decisionNoteById[id] ?? "" },
        "Não foi possível decidir a solicitação.",
      );
      return approve;
    },
    {
      refresh: ["studio", "shop", "me", "admin"],
      success: (approved) =>
        approved
          ? "Criação protegida aprovada e publicada globalmente!"
          : "Solicitação de nome protegido recusada.",
    },
  );

  const toggleAdminStudio = useAction(
    async ({ userId, granted }: { userId: string; granted: boolean }) => {
      await rpcCall(
        "studio_grant_access",
        { _user: userId, _granted: granted },
        "Não foi possível atualizar a permissão do Estúdio.",
      );
      return granted;
    },
    {
      refresh: ["admin", "me"],
      success: (granted) =>
        granted
          ? "Acesso ao Estúdio de Criação concedido ao admin!"
          : "Acesso ao Estúdio revogado.",
    },
  );

  if (!me.hasStudioAccess) {
    return (
      <div className="space-y-4">
        <PageHeader
          title="Estúdio de Criação"
          subtitle="Área restrita ao Creator e administradores autorizados."
        />
        <div className="rounded-xl border border-destructive/40 bg-card p-6 text-center">
          <Lock className="mx-auto size-11 text-destructive" />
          <h2 className="mt-3 font-display text-2xl font-bold uppercase tracking-wide">
            Acesso Restrito ao Estúdio
          </h2>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Somente o Creator (@rip_zio850) ou administradores expressamente autorizados por ele
            podem acessar o Estúdio de Criação.
          </p>
        </div>
      </div>
    );
  }

  const protectedMatch = detectProtectedStudioNames([name, shortText, subtitle]);
  const pendingApprovals = studio.approvals.filter((a) => a.status === "pending");
  const autoAnimations = deriveAutoAnimations({
    kind,
    innerColor,
    borderColor,
    hasImage: Boolean(sanitizeStudioImageUrl(imageUrl)),
    nickTextStyle,
  });

  const livePreviewItem: StudioItem = {
    id: "studio_preview",
    kind,
    name: name.trim() || `Novo ${STUDIO_KIND_LABELS[kind]}`,
    shortText: shortText.trim() || name.trim().slice(0, 16) || STUDIO_KIND_LABELS[kind],
    subtitle: subtitle.trim(),
    innerColor,
    innerCustomHex: innerColor === "custom" ? innerCustomHex : null,
    borderColor,
    borderCustomHex: borderColor === "custom" ? borderCustomHex : null,
    imageUrl: sanitizeStudioImageUrl(imageUrl),
    nickTextStyle,
    nickLetterColors: splitPalette,
    autoAnimations,
    destination,
    priceCoins: Number(priceCoins || 0),
    maxStock: Number(maxStock || 5),
    priceCents: parseBRL(priceBRL) ?? 0,
    paymentUrl: paymentUrl.trim() || null,
    vipProductId: null,
    rewardValue: name.trim() || "preview",
    protectedApproved: me.isCreator,
    createdById: me.id,
    createdByNick: me.profile.nick,
    createdAt: new Date().toISOString(),
  };

  async function handleFileUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 360);
      setImageUrl(dataUrl);
      toast.success("Imagem carregada e otimizada para o Estúdio!");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Falha ao processar imagem.");
    } finally {
      setUploadingImage(false);
      e.target.value = "";
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    createItem.mutate(undefined);
  }

  const eligibleAdmins = (adminData?.members ?? []).filter(
    (m) =>
      m.roblox_id !== CREATOR_ROBLOX_ID &&
      (m.adminRole === "admin" ||
        m.rank === "HeadAdmin" ||
        m.rank === "Sub-Creator" ||
        m.rank === "Zio Company"),
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <PageHeader
          title="Estúdio de Criação"
          subtitle="Crie Patentes, Divisões, Molduras, Banners, Tags e Nicks com animações automáticas."
        />
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-primary/50 bg-primary/15 px-2.5 py-1.5 text-xs font-bold text-primary">
          <Wand2 className="size-3.5" />
          {me.isCreator ? "Creator Supremo" : "Admin Autorizado"}
        </span>
      </div>

      {/* Navegação interna do Estúdio */}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant={tab === "criar" ? "default" : "outline"}
          className="min-h-11 gap-1.5"
          onClick={() => setTab("criar")}
        >
          <Palette className="size-4" /> Criar Item
        </Button>
        <Button
          type="button"
          variant={tab === "catalogo" ? "default" : "outline"}
          className="min-h-11 gap-1.5"
          onClick={() => setTab("catalogo")}
        >
          <Sparkles className="size-4" /> Criados ({studio.items.length})
        </Button>
        {me.isCreator ? (
          <>
            <Button
              type="button"
              variant={tab === "aprovacoes" ? "default" : "outline"}
              className={cn(
                "min-h-11 gap-1.5",
                pendingApprovals.length > 0 && tab !== "aprovacoes"
                  ? "border-amber-400/70 text-amber-300"
                  : "",
              )}
              onClick={() => setTab("aprovacoes")}
            >
              <ShieldAlert className="size-4" />
              Aprovações ({pendingApprovals.length})
            </Button>
            <Button
              type="button"
              variant={tab === "permissoes" ? "default" : "outline"}
              className="min-h-11 gap-1.5"
              onClick={() => setTab("permissoes")}
            >
              <UserCheck className="size-4" /> Permissões Admins
            </Button>
          </>
        ) : null}
      </div>

      {tab === "criar" ? (
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Prévia Ao Vivo */}
          <section className="rounded-xl border border-primary/40 bg-card p-4 shadow-sm">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-1.5 font-display text-lg font-bold uppercase tracking-wide text-primary">
                <Sparkles className="size-4" /> Prévia Ao Vivo + Animações Automáticas
              </h2>
              <div className="flex flex-wrap gap-1">
                {autoAnimations.map((anim) => (
                  <span
                    key={anim}
                    className="rounded border border-primary/35 bg-primary/10 px-1.5 py-0.5 text-[0.65rem] font-semibold text-primary"
                  >
                    ✦ {ANIM_LABELS[anim]}
                  </span>
                ))}
              </div>
            </div>

            <StudioItemPreviewCard
              item={livePreviewItem}
              nickPreview={nickSample}
              robloxId={me.profile.roblox_id}
            />
          </section>

          {/* 1. O que criar */}
          <section className="space-y-3 rounded-xl border border-border bg-card p-4">
            <h2 className="font-display text-base font-bold uppercase tracking-wide text-foreground">
              1. Categoria da Criação
            </h2>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {(Object.keys(STUDIO_KIND_LABELS) as StudioItemKind[]).map((k) => {
                const active = kind === k;
                return (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setKind(k)}
                    className={cn(
                      "min-h-11 rounded-xl border px-3 py-2 text-left text-xs font-bold transition-all",
                      active
                        ? "border-primary bg-primary/18 text-primary shadow-xs"
                        : "border-border bg-background/60 text-muted-foreground hover:border-primary/45 hover:text-foreground",
                    )}
                  >
                    {STUDIO_KIND_LABELS[k]}
                  </button>
                );
              })}
            </div>
          </section>

          {/* 2. Editor de Texto Livre & Estilo */}
          <section className="space-y-3 rounded-xl border border-border bg-card p-4">
            <h2 className="font-display text-base font-bold uppercase tracking-wide text-foreground">
              2. Texto Livre e Estilo
            </h2>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="studio-name">
                  {kind === "rank"
                    ? "Nome da Patente"
                    : kind === "division"
                      ? "Nome da Divisão"
                      : kind === "tag"
                        ? "Texto da Tag"
                        : kind === "nick_effect"
                          ? "Nome do Estilo de Nick"
                          : "Nome / Título"}
                </Label>
                <Input
                  id="studio-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={48}
                  placeholder={
                    kind === "tag"
                      ? "Ex.: ⚡ LENDA SUPREMA"
                      : kind === "rank"
                        ? "Ex.: General Estelar"
                        : "Digite o nome desejado"
                  }
                  className="min-h-11"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="studio-short">
                  {kind === "division"
                    ? "Sigla / Código Curto (ex: FEF, TACT)"
                    : "Texto Curto / Selo (opcional)"}
                </Label>
                <Input
                  id="studio-short"
                  value={shortText}
                  onChange={(e) => setShortText(e.target.value)}
                  maxLength={24}
                  placeholder={kind === "division" ? "Ex.: ELITE-X" : "Texto curto exibido na tag"}
                  className="min-h-11"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="studio-subtitle">Subtítulo / Descrição</Label>
              <Input
                id="studio-subtitle"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                maxLength={90}
                placeholder="Descrição exibida na loja, inventário ou banner"
                className="min-h-11"
              />
            </div>

            {/* Trava de Segurança de Nomes Protegidos */}
            {protectedMatch.isProtected ? (
              <div
                role="alert"
                className={cn(
                  "rounded-xl border px-3.5 py-2.5 text-xs",
                  me.isCreator
                    ? "border-emerald-500/50 bg-emerald-500/12 text-emerald-200"
                    : "border-amber-500/60 bg-amber-500/15 text-amber-200",
                )}
              >
                <p className="flex items-center gap-1.5 font-bold uppercase tracking-wide">
                  <ShieldAlert className="size-4 shrink-0" />
                  Nome Protegido Detectado: {protectedMatch.matchedTerms.join(", ")}
                </p>
                <p className="mt-1">
                  {me.isCreator
                    ? "Você é o Creator (@rip_zio850). Publicação liberada diretamente."
                    : "Trava de segurança ativa: admins autorizados não podem publicar itens usando 'Creator', 'Sub-Creator' ou 'Zio Company' sem aprovação. Ao enviar, o pedido irá para a fila do Creator aprovar ou recusar."}
                </p>
              </div>
            ) : null}

            {/* Estilo de Texto (Nick e Tag) */}
            {kind === "nick_effect" || kind === "tag" ? (
              <div className="space-y-2.5 pt-1">
                <Label className="text-xs font-bold uppercase tracking-wider text-primary">
                  Estilo Visual do Texto
                </Label>
                <div className="grid gap-2 sm:grid-cols-2">
                  {(Object.keys(STUDIO_NICK_STYLE_LABELS) as StudioNickTextStyle[]).map((style) => (
                    <button
                      key={style}
                      type="button"
                      onClick={() => setNickTextStyle(style)}
                      className={cn(
                        "min-h-11 rounded-lg border px-3 py-2 text-left text-xs font-semibold",
                        nickTextStyle === style
                          ? "border-primary bg-primary/15 text-primary"
                          : "border-border bg-background/60 text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {STUDIO_NICK_STYLE_LABELS[style]}
                    </button>
                  ))}
                </div>

                {kind === "nick_effect" ? (
                  <div className="space-y-1.5">
                    <Label htmlFor="studio-nick-sample">Texto para testar na prévia do Nick</Label>
                    <Input
                      id="studio-nick-sample"
                      value={nickSample}
                      onChange={(e) => setNickSample(e.target.value)}
                      maxLength={32}
                      placeholder="Escreva qualquer texto ou nick para visualizar"
                      className="min-h-11"
                    />
                  </div>
                ) : null}

                {nickTextStyle === "split_letters" ? (
                  <div className="space-y-1.5 rounded-lg border border-border/80 bg-background/50 p-3">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs font-semibold">
                        Cores Separadas por Letra (ciclo automático)
                      </Label>
                      <button
                        type="button"
                        onClick={() => setSplitPalette([...PRISM_PALETTE])}
                        className="text-[0.7rem] font-semibold text-primary underline"
                      >
                        Resetar Arco-Íris
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {splitPalette.map((hex, i) => (
                        <input
                          key={i}
                          type="color"
                          aria-label={`Cor letra ${i + 1}`}
                          value={hex}
                          onChange={(e) => {
                            const next = [...splitPalette];
                            next[i] = e.target.value;
                            setSplitPalette(next);
                          }}
                          className="h-10 w-12 cursor-pointer rounded border border-border bg-background p-0.5"
                        />
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}
          </section>

          {/* 3. Paleta de Cores Completa (Interna e Borda Separadas) */}
          <section className="space-y-3 rounded-xl border border-border bg-card p-4">
            <h2 className="font-display text-base font-bold uppercase tracking-wide text-foreground">
              3. Paleta de Cores (Interior e Borda Separados)
            </h2>
            <div className="grid gap-3 md:grid-cols-2">
              <ColorSwatchPicker
                label="Cor Interna / Fundo"
                value={innerColor}
                customHex={innerCustomHex}
                onChange={setInnerColor}
                onCustomHexChange={setInnerCustomHex}
              />
              <ColorSwatchPicker
                label="Cor da Borda"
                value={borderColor}
                customHex={borderCustomHex}
                onChange={setBorderColor}
                onCustomHexChange={setBorderCustomHex}
              />
            </div>
          </section>

          {/* 4. Upload ou Link de Imagem */}
          <section className="space-y-3 rounded-xl border border-border bg-card p-4">
            <h2 className="font-display text-base font-bold uppercase tracking-wide text-foreground">
              4. Imagem ou Insígnia (Opcional)
            </h2>
            <p className="text-xs text-muted-foreground">
              Envie uma foto do celular/PC ou cole um link https:// para aplicar no Banner, Moldura,
              Tag ou insígnia da Patente/Divisão.
            </p>
            <div className="grid gap-3 sm:grid-cols-[auto_1fr]">
              <label className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border border-primary/50 bg-primary/15 px-4 py-2 text-xs font-bold text-primary hover:bg-primary/25">
                <ImagePlus className="size-4" />
                {uploadingImage ? "Processando…" : "Enviar do Dispositivo"}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={(e) => void handleFileUpload(e)}
                  className="hidden"
                />
              </label>

              <div className="flex items-center gap-2">
                <Input
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="https://... ou envio automático acima"
                  className="min-h-11 text-xs"
                />
                {imageUrl ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="Remover imagem"
                    onClick={() => setImageUrl("")}
                    className="min-h-11 min-w-11 shrink-0"
                  >
                    <X className="size-4" />
                  </Button>
                ) : null}
              </div>
            </div>
          </section>

          {/* 5. Destino de Publicação */}
          <section className="space-y-3 rounded-xl border border-border bg-card p-4">
            <h2 className="font-display text-base font-bold uppercase tracking-wide text-foreground">
              5. Onde Publicar esta Criação
            </h2>
            <div className="grid gap-2 sm:grid-cols-2">
              {(Object.keys(STUDIO_DESTINATION_LABELS) as StudioDestination[]).map((dest) => {
                const active = destination === dest;
                return (
                  <button
                    key={dest}
                    type="button"
                    onClick={() => setDestination(dest)}
                    className={cn(
                      "min-h-11 rounded-xl border px-3 py-2 text-left text-xs font-bold transition-all",
                      active
                        ? "border-primary bg-primary/18 text-primary"
                        : "border-border bg-background/60 text-muted-foreground hover:border-primary/45 hover:text-foreground",
                    )}
                  >
                    {STUDIO_DESTINATION_LABELS[dest]}
                  </button>
                );
              })}
            </div>

            {destination === "coin_shop" ? (
              <div className="space-y-2 rounded-xl border border-border/80 bg-background/50 p-3">
                <Label htmlFor="studio-price-coins">Preço na Loja de Moedas (Emperor Coins)</Label>
                <div className="flex flex-wrap gap-2">
                  <Input
                    id="studio-price-coins"
                    type="number"
                    min={1}
                    value={priceCoins}
                    onChange={(e) => setPriceCoins(e.target.value)}
                    className="min-h-11 flex-1"
                  />
                  {[5000, 25000, 100000, 1000000].map((v) => (
                    <Button
                      key={v}
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setPriceCoins(String(v))}
                    >
                      {formatCompactCoins(v)}
                    </Button>
                  ))}
                </div>
              </div>
            ) : null}

            {destination === "limited_shop" ? (
              <div className="grid gap-3 rounded-xl border border-amber-500/40 bg-amber-500/8 p-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="studio-lim-coins">Preço em Moedas (Loja Limitada)</Label>
                  <Input
                    id="studio-lim-coins"
                    type="number"
                    min={1}
                    value={priceCoins}
                    onChange={(e) => setPriceCoins(e.target.value)}
                    className="min-h-11"
                  />
                  <div className="flex flex-wrap gap-1 pt-1">
                    {[
                      { label: "500B", v: 500_000_000_000 },
                      { label: "1T", v: 1_000_000_000_000 },
                      { label: "5T", v: 5_000_000_000_000 },
                    ].map((preset) => (
                      <Button
                        key={preset.label}
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setPriceCoins(String(preset.v))}
                      >
                        {preset.label}
                      </Button>
                    ))}
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="studio-max-stock">Quantidade Máxima (Estoque)</Label>
                  <Input
                    id="studio-max-stock"
                    type="number"
                    min={1}
                    max={10000}
                    value={maxStock}
                    onChange={(e) => setMaxStock(e.target.value)}
                    className="min-h-11"
                  />
                </div>
              </div>
            ) : null}

            {destination === "real_money" ? (
              <div className="grid gap-3 rounded-xl border border-emerald-500/40 bg-emerald-500/8 p-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="studio-price-brl">Valor em Dinheiro Real (R$)</Label>
                  <Input
                    id="studio-price-brl"
                    value={priceBRL}
                    onChange={(e) => setPriceBRL(e.target.value)}
                    placeholder="Ex.: 19,90"
                    className="min-h-11"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="studio-pay-url">
                    Link de Pagamento (opcional — vazio usa Pix {PIX_KEY})
                  </Label>
                  <Input
                    id="studio-pay-url"
                    value={paymentUrl}
                    onChange={(e) => setPaymentUrl(e.target.value)}
                    placeholder="https://... (deixe vazio para Pix oficial)"
                    className="min-h-11 text-xs"
                  />
                </div>
              </div>
            ) : null}

            <Button
              type="submit"
              className="btn-glow min-h-12 w-full text-sm font-bold uppercase tracking-wider"
              disabled={createItem.isPending}
            >
              <Wand2 className="size-4" />
              {createItem.isPending
                ? "Publicando no Estúdio…"
                : protectedMatch.isProtected && !me.isCreator
                  ? "Enviar Nome Protegido para Aprovação do Creator"
                  : `Criar e Enviar para ${STUDIO_DESTINATION_LABELS[destination]}`}
            </Button>
          </section>
        </form>
      ) : null}

      {tab === "catalogo" ? (
        <section className="space-y-3">
          {studio.items.length === 0 ? (
            <div className="rounded-xl border border-border bg-card p-6 text-center text-sm text-muted-foreground">
              Nenhum item criado no Estúdio ainda. Use a aba “Criar Item” para começar!
            </div>
          ) : (
            studio.items.map((item) => {
              const canDelete =
                me.isCreator ||
                (!item.protectedApproved &&
                  item.destination !== "inventory_creator" &&
                  item.createdById === me.id);
              return (
                <div
                  key={item.id}
                  className="space-y-3 rounded-xl border border-border bg-card p-4 shadow-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-display text-lg font-bold uppercase tracking-wide">
                        {item.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {STUDIO_KIND_LABELS[item.kind]} ·{" "}
                        {STUDIO_DESTINATION_LABELS[item.destination]} · por @{item.createdByNick}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {item.destination === "coin_shop" || item.destination === "limited_shop" ? (
                        <span className="inline-flex items-center gap-1 rounded-md border border-primary/40 bg-primary/10 px-2 py-1 text-xs font-bold text-primary">
                          <Coins className="size-3.5" /> {formatCompactCoins(item.priceCoins)}
                          {item.destination === "limited_shop" ? ` (${item.maxStock} un.)` : ""}
                        </span>
                      ) : item.destination === "real_money" ? (
                        <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2 py-1 text-xs font-bold text-emerald-300">
                          {formatBRL(item.priceCents)}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/50 bg-amber-400/10 px-2 py-1 text-xs font-bold text-amber-300">
                          <Crown className="size-3.5" /> Exclusivo Creator
                        </span>
                      )}
                      {canDelete ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={deleteItem.isPending}
                          onClick={() => deleteItem.mutate(item.id)}
                          className="text-destructive hover:bg-destructive/15"
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      ) : null}
                    </div>
                  </div>
                  <StudioItemPreviewCard
                    item={item}
                    nickPreview={me.profile.nick}
                    robloxId={me.profile.roblox_id}
                  />
                </div>
              );
            })
          )}
        </section>
      ) : null}

      {tab === "aprovacoes" && me.isCreator ? (
        <section className="space-y-3">
          {studio.approvals.length === 0 ? (
            <div className="rounded-xl border border-border bg-card p-6 text-center text-sm text-muted-foreground">
              Nenhuma solicitação de nome protegido pendente ou registrada.
            </div>
          ) : (
            studio.approvals.map((req) => {
              const previewReq: StudioItem = {
                id: req.id,
                ...req.draft,
                autoAnimations: deriveAutoAnimations({
                  kind: req.draft.kind,
                  innerColor: req.draft.innerColor,
                  borderColor: req.draft.borderColor,
                  hasImage: Boolean(req.draft.imageUrl),
                  nickTextStyle: req.draft.nickTextStyle,
                }),
                vipProductId: null,
                rewardValue: req.draft.name,
                protectedApproved: false,
                createdById: req.requesterId,
                createdByNick: req.requesterNick,
                createdAt: req.createdAt,
              };
              return (
                <div
                  key={req.id}
                  className={cn(
                    "space-y-3 rounded-xl border bg-card p-4",
                    req.status === "pending"
                      ? "border-amber-500/60"
                      : req.status === "approved"
                        ? "border-emerald-500/40"
                        : "border-destructive/40",
                  )}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="flex items-center gap-1.5 font-display text-lg font-bold uppercase tracking-wide">
                        <ShieldAlert className="size-4 text-amber-400" />
                        {req.draft.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Solicitado por @{req.requesterNick} · Termos:{" "}
                        <strong className="text-amber-300">{req.matchedTerms.join(", ")}</strong> ·{" "}
                        {STUDIO_KIND_LABELS[req.draft.kind]} →{" "}
                        {STUDIO_DESTINATION_LABELS[req.draft.destination]}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "rounded-md px-2 py-0.5 text-[0.7rem] font-bold uppercase",
                        req.status === "pending"
                          ? "bg-amber-500/20 text-amber-300"
                          : req.status === "approved"
                            ? "bg-emerald-500/20 text-emerald-300"
                            : "bg-destructive/20 text-destructive",
                      )}
                    >
                      {req.status === "pending"
                        ? "Aguardando Creator"
                        : req.status === "approved"
                          ? "Aprovado"
                          : "Recusado"}
                    </span>
                  </div>

                  <StudioItemPreviewCard
                    item={previewReq}
                    nickPreview={req.requesterNick}
                    robloxId={me.profile.roblox_id}
                  />

                  {req.status === "pending" ? (
                    <div className="space-y-2 border-t border-border/70 pt-3">
                      <Input
                        value={decisionNoteById[req.id] ?? ""}
                        onChange={(e) =>
                          setDecisionNoteById((prev) => ({ ...prev, [req.id]: e.target.value }))
                        }
                        placeholder="Observação opcional para a auditoria…"
                        className="min-h-10 text-xs"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <Button
                          type="button"
                          disabled={decideApproval.isPending}
                          onClick={() => decideApproval.mutate({ id: req.id, approve: true })}
                          className="min-h-11 gap-1.5"
                        >
                          <CheckCircle2 className="size-4" /> Aprovar e Publicar
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          disabled={decideApproval.isPending}
                          onClick={() => decideApproval.mutate({ id: req.id, approve: false })}
                          className="min-h-11 gap-1.5 text-destructive hover:bg-destructive/15"
                        >
                          <XCircle className="size-4" /> Recusar
                        </Button>
                      </div>
                    </div>
                  ) : req.decisionNote ? (
                    <p className="text-xs text-muted-foreground">
                      Nota do Creator: {req.decisionNote}
                    </p>
                  ) : null}
                </div>
              );
            })
          )}
        </section>
      ) : null}

      {tab === "permissoes" && me.isCreator ? (
        <section className="space-y-3 rounded-xl border border-border bg-card p-4">
          <div>
            <h2 className="flex items-center gap-1.5 font-display text-lg font-bold uppercase tracking-wide text-primary">
              <ShieldCheck className="size-4" /> Autorizar Admins no Estúdio de Criação
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Somente o Creator (@rip_zio850) pode liberar ou revogar o acesso de administradores ao
              Estúdio de Criação.
            </p>
          </div>
          {eligibleAdmins.length === 0 ? (
            <p className="rounded-lg border border-border/70 bg-background/60 p-4 text-xs text-muted-foreground">
              Nenhum administrador cadastrado além do Creator no momento. Promova alguém a Admin no
              Painel Admin para liberar o Estúdio aqui.
            </p>
          ) : (
            <div className="space-y-2">
              {eligibleAdmins.map((m) => {
                const extra = parseExtraData(m.extra_data);
                const granted = extra.studio_access === true;
                return (
                  <div
                    key={m.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/80 bg-background/60 px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-foreground">@{m.nick}</p>
                      <p className="text-xs text-muted-foreground">
                        {m.rank} · {granted ? "Estúdio Liberado" : "Sem acesso ao Estúdio"}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant={granted ? "outline" : "default"}
                      disabled={toggleAdminStudio.isPending}
                      onClick={() => toggleAdminStudio.mutate({ userId: m.id, granted: !granted })}
                      className="min-h-10 gap-1.5"
                    >
                      {granted ? (
                        <>
                          <Flame className="size-3.5 text-destructive" /> Revogar Estúdio
                        </>
                      ) : (
                        <>
                          <UserCheck className="size-3.5" /> Conceder Estúdio
                        </>
                      )}
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}
