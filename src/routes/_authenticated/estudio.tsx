import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { Suspense, lazy, useState, type ChangeEvent, type FormEvent } from "react";
import {
  CheckCircle2,
  CheckSquare,
  Coins,
  Crown,
  ExternalLink,
  Eye,
  Flame,
  ImagePlus,
  LayoutGrid,
  Lock,
  Palette,
  Pencil,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  UserCheck,
  Wand2,
  X,
  XCircle,
  Zap,
} from "lucide-react";
import { toast } from "sonner";

import { adminQuery, customSystemsQuery, meQuery, rpcCall, studioQuery } from "@/lib/queries";
import {
  parseExtraData,
  type CustomSystemDefinition,
  type PlayerSystemProgress,
} from "@/lib/app-types";
import {
  emptySystemProgress,
  parseCustomSystemPrompt,
  type CustomSystemBlueprint,
} from "@/lib/custom-systems";
import {
  bigCoinsToSafeNumber,
  formatCompactCoins,
  formatStockDisplay,
  parseStockBigInt,
} from "@/lib/format";
import { CREATOR_ROBLOX_ID } from "@/lib/ranks";
import { formatBRL, parseBRL, PIX_KEY } from "@/lib/shop";
import {
  compressImageFileToDataUrl,
  deriveAutoAnimations,
  detectProtectedStudioNames,
  parseStudioCommandAndGenerate,
  PRISM_PALETTE,
  sanitizeStudioImageUrl,
  sanitizeStudioVideoUrl,
  STUDIO_AUTO_ANIM_LABELS,
  STUDIO_COLORS,
  STUDIO_DESTINATION_LABELS,
  STUDIO_INTERNAL_EFFECTS,
  STUDIO_INTERNAL_ICONS,
  STUDIO_KIND_LABELS,
  STUDIO_NICK_STYLE_LABELS,
  type ProceduralCommandResult,
  type StudioAutoAnimEffect,
  type StudioColorId,
  type StudioDestination,
  type StudioDraftPayload,
  type StudioEffectConfig,
  type StudioInternalEffectId,
  type StudioInternalIconId,
  type StudioItem,
  type StudioItemKind,
  type StudioNickTextStyle,
} from "@/lib/studio";
import { useAction } from "@/hooks/use-action";
import { PageHeader } from "@/components/brand";
import { CustomSystemIcon, CustomSystemInteractiveView } from "@/components/custom-system-view";
import { DivisionBadge, StudioRankChip } from "@/components/division-badge";
import { MemberAvatar, NickDisplay, TagBadge } from "@/components/member-avatar";
import { ProfileBanner } from "@/components/profile-banner";
import type { AppliedStudioEffectsPayload } from "@/components/studio-ai-effects-chat";
import { StudioIconGlyph } from "@/components/studio-glyph";
import { RouteError, RouteNotFound, TabSkeleton } from "@/components/states";

const LazyStudioAiEffectsChat = lazy(() =>
  import("@/components/studio-ai-effects-chat").then((m) => ({
    default: m.StudioAiEffectsChat,
  })),
);
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/estudio")({
  head: () => ({
    meta: [
      { title: "Construtor de Novas Opções e Sistemas — EB Perfil" },
      {
        name: "description",
        content:
          "Construtor interno 100% TypeScript: crie novas abas e sistemas funcionais ou itens visuais com prévia ao vivo.",
      },
    ],
  }),
  loader: ({ context }) => {
    void context.queryClient.prefetchQuery(meQuery);
    void context.queryClient.prefetchQuery(studioQuery);
    void context.queryClient.prefetchQuery(customSystemsQuery);
  },
  component: EstudioPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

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
          <MemberAvatar
            robloxId={robloxId}
            frame={null}
            studioFrameOverride={item}
            className="size-24"
          />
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
  const { data: customSystems } = useSuspenseQuery(customSystemsQuery);
  const { data: adminData } = useQuery({ ...adminQuery, enabled: me.isCreator });

  const [tab, setTab] = useState<StudioTab>("criar");
  const [creationType, setCreationType] = useState<"system" | "visual">("visual");

  // Construtor Inteligente de Sistemas Completos (Opção A — 100% TypeScript interno)
  const [systemPrompt, setSystemPrompt] = useState("");
  const [systemDraft, setSystemDraft] = useState<CustomSystemBlueprint | null>(null);
  const [editingSystemId, setEditingSystemId] = useState<string | null>(null);
  const [systemPreviewOpen, setSystemPreviewOpen] = useState(false);
  const [systemSimProgress, setSystemSimProgress] = useState<PlayerSystemProgress>(() =>
    emptySystemProgress(),
  );

  // Auto-generator bar (0s, zero external API)
  const [commandPrompt, setCommandPrompt] = useState("");
  const [generatedPreview, setGeneratedPreview] = useState<ProceduralCommandResult | null>(null);
  const [visualPreviewOpen, setVisualPreviewOpen] = useState(false);

  // Manual Creation / Edit form state
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [kind, setKind] = useState<StudioItemKind>("banner");
  const [name, setName] = useState("");
  const [shortText, setShortText] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [themeName, setThemeName] = useState("");
  const [nickSample, setNickSample] = useState(me.profile.nick || "rip_zio850");
  const [innerColor, setInnerColor] = useState<StudioColorId>("dourado");
  const [innerCustomHex, setInnerCustomHex] = useState("#eab308");
  const [borderColor, setBorderColor] = useState<StudioColorId>("ciano");
  const [borderCustomHex, setBorderCustomHex] = useState("#06b6d4");
  const [mediaByKind, setMediaByKind] = useState<
    Record<StudioItemKind, { imageUrl: string; videoUrl: string }>
  >({
    banner: { imageUrl: "", videoUrl: "" },
    frame: { imageUrl: "", videoUrl: "" },
    tag: { imageUrl: "", videoUrl: "" },
    nick_effect: { imageUrl: "", videoUrl: "" },
    rank: { imageUrl: "", videoUrl: "" },
    division: { imageUrl: "", videoUrl: "" },
  });
  const imageUrl = mediaByKind[kind]?.imageUrl ?? "";
  const videoUrl = mediaByKind[kind]?.videoUrl ?? "";
  const setImageUrl = (url: string, targetKind: StudioItemKind = kind) =>
    setMediaByKind((prev) => ({
      ...prev,
      [targetKind]: { ...(prev[targetKind] ?? { imageUrl: "", videoUrl: "" }), imageUrl: url },
    }));
  const setVideoUrl = (url: string, targetKind: StudioItemKind = kind) =>
    setMediaByKind((prev) => ({
      ...prev,
      [targetKind]: { ...(prev[targetKind] ?? { imageUrl: "", videoUrl: "" }), videoUrl: url },
    }));
  const [customAutoAnims, setCustomAutoAnims] = useState<StudioAutoAnimEffect[]>([]);
  const [effectConfig, setEffectConfig] = useState<StudioEffectConfig | null>(null);
  const [internalIcon, setInternalIcon] = useState<StudioInternalIconId>("none");
  const [internalEffect, setInternalEffect] = useState<StudioInternalEffectId>("none");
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

  // Catalog filter & batch delete state
  const [catalogSearch, setCatalogSearch] = useState("");
  const [catalogThemeFilter, setCatalogThemeFilter] = useState<string>("all");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const [decisionNoteById, setDecisionNoteById] = useState<Record<string, string>>({});

  function resetManualForm() {
    setEditingItemId(null);
    setName("");
    setShortText("");
    setSubtitle("");
    setThemeName("");
    setImageUrl("", kind);
    setVideoUrl("", kind);
    setCustomAutoAnims([]);
    setEffectConfig(null);
    setInternalIcon("none");
    setInternalEffect("none");
  }

  function loadDraftIntoEditor(draft: StudioDraftPayload | StudioItem, editId: string | null) {
    setEditingItemId(editId);
    setKind(draft.kind);
    setName(draft.name);
    setShortText(draft.shortText ?? "");
    setSubtitle(draft.subtitle ?? "");
    setThemeName(draft.themeName ?? "");
    setInnerColor(draft.innerColor);
    setInnerCustomHex(draft.innerCustomHex ?? "#eab308");
    setBorderColor(draft.borderColor);
    setBorderCustomHex(draft.borderCustomHex ?? "#06b6d4");
    setImageUrl(draft.imageUrl ?? "", draft.kind);
    setVideoUrl(draft.videoUrl ?? "", draft.kind);
    setCustomAutoAnims(draft.autoAnimations ?? []);
    setEffectConfig(draft.effectConfig ?? null);
    setInternalIcon(draft.internalIcon ?? "none");
    setInternalEffect(draft.internalEffect ?? "none");
    setNickTextStyle(draft.nickTextStyle);
    setSplitPalette(
      draft.nickLetterColors.length > 0 ? draft.nickLetterColors : [...PRISM_PALETTE].slice(0, 4),
    );
    setDestination(draft.destination);
    setPriceCoins(String(draft.priceCoins || 25000));
    setMaxStock(draft.maxStockExact ?? String(draft.maxStock || 10));
    setPriceBRL((Math.max(100, draft.priceCents || 1990) / 100).toFixed(2).replace(".", ","));
    setPaymentUrl(draft.paymentUrl ?? "");
    setTab("criar");
  }

  const saveManualItem = useAction(
    async () => {
      const cleanName = name.trim();
      if (cleanName.length < 2) throw new Error("Informe o nome/texto do item.");
      const parsedCoins = Math.max(0, Math.floor(Number(priceCoins.replace(/[^\d]/g, "") || 0)));
      const stockBI = parseStockBigInt(maxStock, 1n);
      const parsedStock = Math.max(1, bigCoinsToSafeNumber(stockBI));
      const parsedCents = parseBRL(priceBRL) ?? 0;

      if (
        (destination === "coin_shop" ||
          destination === "limited_shop" ||
          destination === "all_shops") &&
        parsedCoins <= 0
      ) {
        throw new Error("Defina um preço válido em moedas.");
      }
      if ((destination === "real_money" || destination === "all_shops") && parsedCents < 100) {
        throw new Error("Defina um preço em reais (mínimo R$ 1,00).");
      }

      const payload = {
        _kind: kind,
        _name: cleanName,
        _short_text: shortText.trim() || cleanName.slice(0, 16),
        _subtitle: subtitle.trim(),
        _theme_name: themeName.trim() || null,
        _inner_color: innerColor,
        _inner_custom_hex: innerColor === "custom" ? innerCustomHex : null,
        _border_color: borderColor,
        _border_custom_hex: borderColor === "custom" ? borderCustomHex : null,
        _image_url: imageUrl.trim() || null,
        _video_url: videoUrl.trim() || null,
        _internal_icon: internalIcon,
        _internal_effect: internalEffect,
        _nick_text_style: nickTextStyle,
        _nick_letter_colors: nickTextStyle === "split_letters" ? splitPalette : [],
        _auto_animations: autoAnimations,
        _effect_config: effectConfig,
        _destination: destination,
        _price_coins: parsedCoins,
        _max_stock: parsedStock,
        _max_stock_exact: stockBI.toString(),
        _price_cents: parsedCents,
        _payment_url:
          destination === "real_money" || destination === "all_shops"
            ? paymentUrl.trim() || null
            : null,
      };

      if (editingItemId) {
        await rpcCall(
          "studio_update_item",
          { _id: editingItemId, ...payload },
          "Não foi possível atualizar o item.",
        );
        return { mode: "updated" as const };
      }

      const res = await rpcCall<{ status: string; matchedTerms?: string[] }>(
        "studio_create_item",
        payload,
        "Não foi possível publicar a criação.",
      );
      return { mode: "created" as const, ...res };
    },
    {
      refresh: ["studio", "shop", "me", "admin"],
      success: (res) => {
        setVisualPreviewOpen(false);
        resetManualForm();
        if (res.mode === "updated") {
          return "Item atualizado e sincronizado com todas as lojas!";
        }
        if (res.status === "pending_approval") {
          return `Nome protegido detectado (${res.matchedTerms?.join(", ") ?? ""}). Solicitação enviada para aprovação do Creator!`;
        }
        return "Item criado no Construtor e sincronizado globalmente!";
      },
    },
  );

  const saveCustomSystem = useAction(
    async () => {
      if (!systemDraft) throw new Error("Gere a prévia do sistema antes de publicar.");
      if (editingSystemId) {
        return await rpcCall<CustomSystemDefinition>(
          "studio_update_system",
          {
            _id: editingSystemId,
            _title: systemDraft.title,
            _short_title: systemDraft.shortTitle,
            _description: systemDraft.description,
            _counter_label: systemDraft.counterLabel,
            _action_label: systemDraft.actionLabel,
            _badge_name: systemDraft.badgeName,
            _accent_hex: systemDraft.accentHex,
            _icon_name: systemDraft.iconName,
          },
          "Não foi possível atualizar o sistema.",
        );
      }
      return await rpcCall<CustomSystemDefinition>(
        "studio_create_system",
        {
          _prompt: systemPrompt.trim() || systemDraft.sourcePrompt,
          _title: systemDraft.title,
          _short_title: systemDraft.shortTitle,
          _description: systemDraft.description,
          _counter_label: systemDraft.counterLabel,
          _action_label: systemDraft.actionLabel,
          _badge_name: systemDraft.badgeName,
          _accent_hex: systemDraft.accentHex,
          _icon_name: systemDraft.iconName,
        },
        "Não foi possível publicar a nova aba no app.",
      );
    },
    {
      refresh: ["custom-systems", "admin", "me"],
      success: (sys) => {
        setSystemPreviewOpen(false);
        setSystemDraft(null);
        setEditingSystemId(null);
        setSystemPrompt("");
        return `🚀 Aba "${sys.shortTitle}" publicada e sincronizada no app para todos os militares!`;
      },
    },
  );

  const deleteCustomSystem = useAction(
    (id: string) =>
      rpcCall("studio_delete_system", { _id: id }, "Não foi possível remover este sistema."),
    {
      refresh: ["custom-systems", "admin"],
      success: () => "Sistema removido do aplicativo.",
    },
  );

  const publishGeneratedBatch = useAction(
    async (drafts: StudioDraftPayload[]) => {
      if (drafts.length === 0) throw new Error("Gere os itens antes de publicar.");
      return await rpcCall<{
        publishedCount: number;
        pendingCount: number;
      }>("studio_create_batch", { _drafts: drafts }, "Não foi possível publicar o pacote gerado.");
    },
    {
      refresh: ["studio", "shop", "me", "admin"],
      success: (res) => {
        setGeneratedPreview(null);
        setCommandPrompt("");
        if (res.pendingCount > 0) {
          return `${res.publishedCount} item(ns) publicado(s) e ${res.pendingCount} enviado(s) para aprovação do Creator!`;
        }
        return `🚀 ${res.publishedCount} item(ns) publicado(s) instantaneamente em todas as lojas!`;
      },
    },
  );

  const deleteItem = useAction(
    async (id: string) => {
      await rpcCall("studio_delete_item", { _id: id }, "Não foi possível remover o item.");
      setSelectedIds((prev) => prev.filter((x) => x !== id));
    },
    {
      refresh: ["studio", "shop", "me"],
      success: () => "Item removido do Estúdio e da Loja.",
    },
  );

  const deleteBatch = useAction(
    async ({ ids, theme }: { ids?: string[]; theme?: string }) => {
      return await rpcCall<{ deletedCount: number }>(
        "studio_delete_batch",
        {
          ...(ids && ids.length > 0 ? { _ids: ids } : {}),
          ...(theme ? { _theme_name: theme } : {}),
        },
        "Não foi possível excluir em lote.",
      );
    },
    {
      refresh: ["studio", "shop", "me", "admin"],
      success: (res) => {
        setSelectedIds([]);
        return `🗑️ ${res.deletedCount} item(ns) excluído(s) do Estúdio, Lojas e Banco Global.`;
      },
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
        granted ? "Acesso ao Estúdio Gerador concedido ao admin!" : "Acesso ao Estúdio revogado.",
    },
  );

  if (!me.hasStudioAccess) {
    return (
      <div className="space-y-4">
        <PageHeader
          title="Estúdio Gerador"
          subtitle="Área restrita ao Creator e administradores autorizados."
        />
        <div className="rounded-xl border border-destructive/40 bg-card p-6 text-center">
          <Lock className="mx-auto size-11 text-destructive" />
          <h2 className="mt-3 font-display text-2xl font-bold uppercase tracking-wide">
            Acesso Restrito ao Estúdio
          </h2>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Somente o Creator (@rip_zio850) ou administradores expressamente autorizados por ele
            podem acessar o Estúdio Gerador.
          </p>
        </div>
      </div>
    );
  }

  const protectedMatch = detectProtectedStudioNames([name, shortText, subtitle, themeName]);
  const pendingApprovals = studio.approvals.filter((a) => a.status === "pending");
  const baseAutoAnimations = deriveAutoAnimations({
    kind,
    innerColor,
    borderColor,
    hasImage: Boolean(sanitizeStudioImageUrl(imageUrl)),
    nickTextStyle,
  });
  const autoAnimations = Array.from(new Set([...baseAutoAnimations, ...customAutoAnims]));

  function toggleAutoAnim(anim: StudioAutoAnimEffect) {
    setCustomAutoAnims((prev) => {
      const next = prev.includes(anim) ? prev.filter((a) => a !== anim) : [...prev, anim];
      if (anim === "swing_oscillate") {
        setEffectConfig((cfg) => ({
          ...(cfg ?? {}),
          swingEnabled: next.includes("swing_oscillate"),
        }));
      }
      if (anim === "sandevistan_trail") {
        setEffectConfig((cfg) => ({
          ...(cfg ?? {}),
          sandevistanEnabled: next.includes("sandevistan_trail"),
        }));
      }
      return next;
    });
  }

  function handleApplyAiEffects(payload: AppliedStudioEffectsPayload) {
    setCustomAutoAnims(payload.autoAnimations);
    setInternalEffect(payload.internalEffect);
    setEffectConfig(payload.effectConfig);
    if (payload.innerColor) setInnerColor(payload.innerColor);
    if (payload.borderColor) setBorderColor(payload.borderColor);
    if (payload.nickTextStyle) setNickTextStyle(payload.nickTextStyle);
    if (payload.internalIcon) setInternalIcon(payload.internalIcon);
    toast.success(`✨ ${payload.label ?? "Efeitos em camadas"} aplicados na Prévia ao Vivo!`);
  }

  function handleApplyAiEffectsToPackage(payload: AppliedStudioEffectsPayload) {
    handleApplyAiEffects(payload);
    setGeneratedPreview((prev) =>
      prev
        ? {
            ...prev,
            drafts: prev.drafts.map((d) => ({
              ...d,
              internalEffect: payload.internalEffect,
              autoAnimations: payload.autoAnimations,
              effectConfig: payload.effectConfig,
            })),
          }
        : null,
    );
  }

  const liveStockBI = parseStockBigInt(maxStock, 5n);
  const livePreviewItem: StudioItem = {
    id: editingItemId ?? "studio_preview",
    kind,
    name: name.trim() || `Novo ${STUDIO_KIND_LABELS[kind]}`,
    shortText: shortText.trim() || name.trim().slice(0, 16) || STUDIO_KIND_LABELS[kind],
    subtitle: subtitle.trim(),
    innerColor,
    innerCustomHex: innerColor === "custom" ? innerCustomHex : null,
    borderColor,
    borderCustomHex: borderColor === "custom" ? borderCustomHex : null,
    imageUrl: sanitizeStudioImageUrl(imageUrl),
    videoUrl: sanitizeStudioVideoUrl(videoUrl),
    internalIcon,
    internalEffect,
    themeName: themeName.trim() || null,
    nickTextStyle,
    nickLetterColors: splitPalette,
    autoAnimations,
    effectConfig: effectConfig ?? undefined,
    destination,
    priceCoins: Number(priceCoins || 0),
    maxStock: Math.max(1, bigCoinsToSafeNumber(liveStockBI)),
    maxStockExact: liveStockBI.toString(),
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
      const dataUrl = await compressImageFileToDataUrl(file, 640);
      setImageUrl(dataUrl);
      toast.success(
        file.type === "image/gif"
          ? "GIF animado carregado da galeria sem alterações!"
          : "Imagem carregada da galeria com sucesso!",
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Falha ao processar imagem.");
    } finally {
      setUploadingImage(false);
      e.target.value = "";
    }
  }

  async function handleDraftFileUpload(idx: number, e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 640);
      setGeneratedPreview((prev) =>
        prev
          ? {
              ...prev,
              drafts: prev.drafts.map((d, i) => (i === idx ? { ...d, imageUrl: dataUrl } : d)),
            }
          : null,
      );
      toast.success(
        file.type === "image/gif"
          ? "GIF animado aplicado na prévia!"
          : "Foto da galeria aplicada na prévia!",
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Falha ao ler arquivo.");
    } finally {
      setUploadingImage(false);
      e.target.value = "";
    }
  }

  function handleRunGenerator(promptOverride?: string) {
    const text = (promptOverride ?? commandPrompt).trim();
    if (!text) {
      toast.error("Digite um comando ou clique em um tema rápido.");
      return;
    }
    if (promptOverride) setCommandPrompt(promptOverride);
    const result = parseStudioCommandAndGenerate(text, { isCreator: me.isCreator });
    setGeneratedPreview(result);
    toast.success(
      `⚡ Gerado em 0s (${result.themeLabel}): ${result.drafts.length} ${result.drafts.length === 1 ? "item pronto" : "itens prontos"}!`,
    );
  }

  function handleBuildSystemPreview(promptOverride?: string) {
    const text = (promptOverride ?? systemPrompt).trim();
    if (text.length < 3) {
      toast.error("Descreva como você quer que essa nova opção seja e como ela deve funcionar.");
      return;
    }
    if (promptOverride) setSystemPrompt(promptOverride);
    const blueprint = parseCustomSystemPrompt(text);
    setEditingSystemId(null);
    setSystemDraft(blueprint);
    setSystemSimProgress(emptySystemProgress());
    setSystemPreviewOpen(true);
  }

  function handleOpenSystemEditPreview(sys: CustomSystemDefinition) {
    setEditingSystemId(sys.id);
    setSystemPrompt(sys.sourcePrompt);
    setSystemDraft({
      slug: sys.slug,
      title: sys.title,
      shortTitle: sys.shortTitle,
      themeKey: sys.themeKey,
      description: sys.description,
      sourcePrompt: sys.sourcePrompt,
      iconName: sys.iconName,
      accentHex: sys.accentHex,
      counterLabel: sys.counterLabel,
      counterUnit: sys.counterUnit,
      actionLabel: sys.actionLabel,
      secondaryActionLabel: sys.secondaryActionLabel,
      badgeName: sys.badgeName,
      badgeAwardAtCount: sys.badgeAwardAtCount,
      levels: sys.levels,
      missions: sys.missions,
      rules: sys.rules,
    });
    setSystemSimProgress(emptySystemProgress());
    setSystemPreviewOpen(true);
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const cleanName = name.trim();
    if (cleanName.length < 2) {
      toast.error("Informe o nome ou título do item antes de publicar.");
      return;
    }
    if (editingItemId) {
      saveManualItem.mutate(undefined);
      return;
    }
    setVisualPreviewOpen(true);
  }

  const eligibleAdmins = (adminData?.members ?? []).filter(
    (m) =>
      m.roblox_id !== CREATOR_ROBLOX_ID &&
      (m.adminRole === "admin" ||
        m.rank === "HeadAdmin" ||
        m.rank === "Sub-Creator" ||
        m.rank === "Zio Company"),
  );

  // Agrupamento de Pacotes / Lojas Temáticas existentes
  const themeGroups = Array.from(
    studio.items.reduce((acc, item) => {
      if (item.themeName) {
        const list = acc.get(item.themeName) ?? [];
        list.push(item);
        acc.set(item.themeName, list);
      }
      return acc;
    }, new Map<string, StudioItem[]>()),
  );

  const canUserModifyItem = (item: StudioItem): boolean => {
    const prot = detectProtectedStudioNames([item.name, item.shortText, item.subtitle]);
    return (
      me.isCreator ||
      (!item.protectedApproved &&
        !prot.isProtected &&
        item.destination !== "inventory_creator" &&
        item.createdById === me.id)
    );
  };

  const filteredCatalog = studio.items.filter((item) => {
    if (catalogThemeFilter !== "all" && item.themeName !== catalogThemeFilter) return false;
    if (catalogSearch.trim()) {
      const q = catalogSearch.trim().toLowerCase();
      return (
        item.name.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        (item.themeName ?? "").toLowerCase().includes(q)
      );
    }
    return true;
  });

  const deletableFilteredIds = filteredCatalog.filter(canUserModifyItem).map((i) => i.id);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <PageHeader
          title="Construtor de Novas Opções e Sistemas"
          subtitle="Crie novas abas e sistemas funcionais em TypeScript ou itens visuais exclusivos sem gastar créditos de IA."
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
          <Zap className="size-4" /> Gerar / Editar
        </Button>
        <Button
          type="button"
          variant={tab === "catalogo" ? "default" : "outline"}
          className="min-h-11 gap-1.5"
          onClick={() => setTab("catalogo")}
        >
          <Sparkles className="size-4" /> Gerenciar ({studio.items.length})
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
        <div className="space-y-4">
          {/* Seletor Principal de Tipo de Criação */}
          {!editingItemId ? (
            <section className="rounded-xl border border-primary/45 bg-card p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-primary">
                Seletor Principal de Tipo de Criação
              </p>
              <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setCreationType("system")}
                  aria-pressed={creationType === "system"}
                  className={cn(
                    "flex min-h-14 items-start gap-3 rounded-xl border p-3.5 text-left transition-all",
                    creationType === "system"
                      ? "border-primary bg-primary/15 text-foreground ring-1 ring-primary/60"
                      : "border-border bg-background/60 text-muted-foreground hover:border-primary/40 hover:text-foreground",
                  )}
                >
                  <LayoutGrid className="mt-0.5 size-5 shrink-0 text-primary" />
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wide text-foreground">
                      (A) Criar Nova Aba / Sistema Completo
                    </p>
                    <p className="mt-0.5 text-[0.7rem] text-muted-foreground">
                      Monta uma aba real na barra lateral/menu com botões, níveis, metas e brevê.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setCreationType("visual")}
                  aria-pressed={creationType === "visual"}
                  className={cn(
                    "flex min-h-14 items-start gap-3 rounded-xl border p-3.5 text-left transition-all",
                    creationType === "visual"
                      ? "border-primary bg-primary/15 text-foreground ring-1 ring-primary/60"
                      : "border-border bg-background/60 text-muted-foreground hover:border-primary/40 hover:text-foreground",
                  )}
                >
                  <Palette className="mt-0.5 size-5 shrink-0 text-primary" />
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wide text-foreground">
                      (B) Criar Itens Visuais &amp; Lojas
                    </p>
                    <p className="mt-0.5 text-[0.7rem] text-muted-foreground">
                      Banners, Molduras, Tags, Patentes, Divisões ou Estilos de Nick para as lojas.
                    </p>
                  </div>
                </button>
              </div>
            </section>
          ) : null}

          {creationType === "system" && !editingItemId ? (
            <div className="space-y-4">
              {/* Construtor Inteligente de Sistemas Completos (Sem API Externa) */}
              <section className="space-y-3 rounded-xl border border-primary/45 bg-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="flex items-center gap-1.5 font-display text-lg font-bold uppercase tracking-wide text-primary">
                      <LayoutGrid className="size-4" /> Construtor de Nova Aba / Sistema Completo
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      Motor 100% interno em TypeScript (0s · sem API externa): interpreta palavras
                      militares e gera a nova aba real com botões, contadores e condecoração.
                    </p>
                  </div>
                  <span className="rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[0.68rem] font-bold uppercase text-emerald-300">
                    TypeScript Local
                  </span>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="system-prompt-input" className="text-sm font-semibold">
                    Descreva como você quer que essa nova opção seja e como ela deve funcionar
                  </Label>
                  <Textarea
                    id="system-prompt-input"
                    value={systemPrompt}
                    onChange={(e) => setSystemPrompt(e.target.value)}
                    rows={3}
                    maxLength={300}
                    placeholder="Ex.: quero um sistema de paraquedistas com registro de saltos, níveis aeroterrestres e brevê no perfil"
                  />
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {[
                    "Quero um sistema de paraquedistas",
                    "Sistema de Guerra na Selva (CIGS)",
                    "Sistema de Operações Comandos",
                    "Sistema de Blindados & Cavalaria",
                    "Sistema de Aviação Militar",
                    "Sistema Polícia do Exército (PE)",
                    "Sistema de Cursos & Formação",
                    "Sistema de Esportes & Competições",
                  ].map((example) => (
                    <button
                      key={example}
                      type="button"
                      onClick={() => handleBuildSystemPreview(example)}
                      className="min-h-9 rounded-lg border border-border bg-background/70 px-2.5 py-1 text-xs font-medium text-muted-foreground transition hover:border-primary/60 hover:text-foreground"
                    >
                      ⚡ {example}
                    </button>
                  ))}
                </div>

                <Button
                  type="button"
                  onClick={() => handleBuildSystemPreview()}
                  className="btn-glow min-h-11 w-full font-bold uppercase tracking-wide"
                >
                  <Eye className="size-4" /> Gerar Prévia Real Ao Vivo
                </Button>
              </section>

              {/* Sistemas / Abas já publicados no App */}
              <section className="space-y-3 rounded-xl border border-border bg-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-base font-bold uppercase tracking-wide text-foreground">
                    Abas e Sistemas Publicados no App ({customSystems.length})
                  </h3>
                  <span className="text-xs text-muted-foreground">
                    Visíveis no menu para todos os militares
                  </span>
                </div>

                {customSystems.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-border bg-background/50 p-4 text-xs text-muted-foreground">
                    Nenhum sistema customizado publicado ainda. Descreva um acima (ex.: &quot;quero
                    um sistema de paraquedistas&quot;) e teste a Prévia Real Ao Vivo!
                  </p>
                ) : (
                  <ul className="space-y-2.5">
                    {customSystems.map((sys) => {
                      const canModifySys = me.isCreator || sys.createdById === me.id;
                      return (
                        <li
                          key={sys.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/80 bg-background/60 p-3.5"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <div
                              className="grid size-10 shrink-0 place-items-center rounded-lg border bg-card"
                              style={{ borderColor: `${sys.accentHex}70`, color: sys.accentHex }}
                            >
                              <CustomSystemIcon name={sys.iconName} className="size-5" />
                            </div>
                            <div className="min-w-0">
                              <p className="truncate font-display text-base font-bold uppercase tracking-wide text-foreground">
                                {sys.title}
                              </p>
                              <p className="truncate text-xs text-muted-foreground">
                                Aba: {sys.shortTitle} · {sys.counterLabel} · {sys.badgeName} · por @
                                {sys.createdByNick}
                              </p>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Button asChild size="sm" variant="secondary" className="min-h-10">
                              <Link to="/sistema/$slug" params={{ slug: sys.slug }}>
                                Abrir Aba <ExternalLink className="size-3.5" />
                              </Link>
                            </Button>
                            {canModifySys ? (
                              <>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  className="min-h-10"
                                  onClick={() => handleOpenSystemEditPreview(sys)}
                                >
                                  <Pencil className="size-3.5" />
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  className="min-h-10 text-destructive hover:bg-destructive/15"
                                  disabled={deleteCustomSystem.isPending}
                                  onClick={() => deleteCustomSystem.mutate(sys.id)}
                                >
                                  <Trash2 className="size-3.5" />
                                </Button>
                              </>
                            ) : null}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Barra de Comando Automática Sem IA (0 segundos / zero 503) */}
              {!editingItemId ? (
                <section className="space-y-3 rounded-xl border border-amber-400/50 bg-card p-4 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="flex items-center gap-1.5 font-display text-lg font-bold uppercase tracking-wide text-amber-300">
                        <Zap className="size-4 text-amber-400" /> Barra de Comando Automática (Sem
                        IA · 0s)
                      </h2>
                      <p className="text-xs text-muted-foreground">
                        Digite o pedido em português e gere pacotes, itens limitados ou uma Nova
                        Loja Temática na hora sem gastar cota nem depender de API externa.
                      </p>
                    </div>
                    <span className="rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[0.68rem] font-bold uppercase text-emerald-300">
                      Engine Local Instantânea
                    </span>
                  </div>

                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Input
                      value={commandPrompt}
                      onChange={(e) => setCommandPrompt(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleRunGenerator();
                        }
                      }}
                      placeholder="Ex.: criar pacote de Esportes, criar 5 banners limitados de Fogo, criar loja temática Galáxia..."
                      className="min-h-11 flex-1 text-sm"
                    />
                    <Button
                      type="button"
                      onClick={() => handleRunGenerator()}
                      className="btn-glow min-h-11 shrink-0 gap-1.5 font-bold"
                    >
                      <Zap className="size-4" /> 1. GERAR PRÉVIA AO VIVO
                    </Button>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {[
                      "Criar pacote de Esportes",
                      "Criar 5 banners limitados de Fogo",
                      "Criar loja temática Galáxia",
                      "Criar patentes de Ouro Imperial",
                      "Criar pacote Cyber Neon",
                      "Criar loja temática Sombra",
                    ].map((sample) => (
                      <button
                        key={sample}
                        type="button"
                        onClick={() => handleRunGenerator(sample)}
                        className="min-h-9 rounded-lg border border-border bg-background/70 px-2.5 py-1 text-xs font-medium text-muted-foreground transition hover:border-amber-400/60 hover:text-foreground"
                      >
                        ⚡ {sample}
                      </button>
                    ))}
                  </div>

                  {generatedPreview ? (
                    <div className="space-y-3 rounded-xl border border-primary/40 bg-background/80 p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="font-display text-base font-bold uppercase tracking-wide text-primary">
                            {generatedPreview.isThemedStore
                              ? `🎨 Nova Loja Temática: ${generatedPreview.themeName}`
                              : `📦 Prévia Gerada: ${generatedPreview.themeLabel}`}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {generatedPreview.summary} · {generatedPreview.drafts.length} item(ns)
                            prontos em 0ms
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setGeneratedPreview(null)}
                          >
                            <X className="size-3.5" /> Limpar
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            disabled={publishGeneratedBatch.isPending}
                            onClick={() => publishGeneratedBatch.mutate(generatedPreview.drafts)}
                            className="btn-glow font-bold"
                          >
                            <Sparkles className="size-3.5 mr-1" />
                            {publishGeneratedBatch.isPending
                              ? "Publicando..."
                              : "2. PUBLICAR AGORA NA LOJA"}
                          </Button>
                        </div>
                      </div>

                      <div className="grid gap-3 md:grid-cols-2">
                        {generatedPreview.drafts.map((draft, idx) => {
                          const previewRow: StudioItem = {
                            id: `gen_prev_${idx}`,
                            ...draft,
                            innerCustomHex: draft.innerCustomHex ?? null,
                            borderCustomHex: draft.borderCustomHex ?? null,
                            imageUrl: sanitizeStudioImageUrl(draft.imageUrl),
                            videoUrl: sanitizeStudioVideoUrl(draft.videoUrl),
                            autoAnimations: Array.from(
                              new Set([
                                ...deriveAutoAnimations({
                                  kind: draft.kind,
                                  innerColor: draft.innerColor,
                                  borderColor: draft.borderColor,
                                  hasImage: Boolean(sanitizeStudioImageUrl(draft.imageUrl)),
                                  nickTextStyle: draft.nickTextStyle,
                                }),
                                ...(draft.autoAnimations ?? []),
                              ]),
                            ),
                            effectConfig: draft.effectConfig ?? null,
                            paymentUrl: draft.paymentUrl ?? null,
                            vipProductId: null,
                            rewardValue: draft.name,
                            protectedApproved: me.isCreator,
                            createdById: me.id,
                            createdByNick: me.profile.nick,
                            createdAt: new Date().toISOString(),
                          };
                          return (
                            <div
                              key={`${draft.name}-${idx}`}
                              className="space-y-2.5 rounded-xl border border-border/80 bg-card/80 p-3"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="truncate text-sm font-bold text-foreground">
                                    {draft.name}
                                  </p>
                                  <p className="text-[0.7rem] text-muted-foreground">
                                    {STUDIO_KIND_LABELS[draft.kind]} ·{" "}
                                    {STUDIO_DESTINATION_LABELS[draft.destination]} ·{" "}
                                    {draft.destination === "real_money"
                                      ? formatBRL(draft.priceCents)
                                      : draft.destination === "inventory_creator"
                                        ? "Creator"
                                        : `${formatCompactCoins(draft.priceCoins)} coins`}
                                  </p>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() => loadDraftIntoEditor(draft, null)}
                                  >
                                    <Pencil className="size-3.5" /> Ajustar
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="destructive"
                                    onClick={() =>
                                      setGeneratedPreview((prev) =>
                                        prev
                                          ? {
                                              ...prev,
                                              drafts: prev.drafts.filter((_, i) => i !== idx),
                                            }
                                          : null,
                                      )
                                    }
                                  >
                                    <Trash2 className="size-3.5" /> Excluir
                                  </Button>
                                </div>
                              </div>
                              <StudioItemPreviewCard
                                item={previewRow}
                                nickPreview={nickSample}
                                robloxId={me.profile.roblox_id}
                              />
                              <div className="grid gap-1.5 pt-1">
                                <div className="flex items-center gap-1.5">
                                  <Input
                                    value={draft.imageUrl ?? ""}
                                    onChange={(e) =>
                                      setGeneratedPreview((prev) =>
                                        prev
                                          ? {
                                              ...prev,
                                              drafts: prev.drafts.map((d, i) =>
                                                i === idx ? { ...d, imageUrl: e.target.value } : d,
                                              ),
                                            }
                                          : null,
                                      )
                                    }
                                    placeholder="Colar link de Imagem/GIF Real"
                                    className="h-8 flex-1 text-xs"
                                  />
                                  <label className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-md border border-primary/50 bg-primary/15 px-2.5 text-[11px] font-bold text-primary hover:bg-primary/25">
                                    <ImagePlus className="size-3.5" />
                                    Galeria
                                    <input
                                      type="file"
                                      accept="image/*"
                                      onChange={(e) => void handleDraftFileUpload(idx, e)}
                                      className="hidden"
                                    />
                                  </label>
                                </div>
                                <Input
                                  value={draft.videoUrl ?? ""}
                                  onChange={(e) =>
                                    setGeneratedPreview((prev) =>
                                      prev
                                        ? {
                                            ...prev,
                                            drafts: prev.drafts.map((d, i) =>
                                              i === idx ? { ...d, videoUrl: e.target.value } : d,
                                            ),
                                          }
                                        : null,
                                    )
                                  }
                                  placeholder="Colar link de Vídeo do YouTube / Shorts / MP4"
                                  className="h-8 text-xs"
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}
                </section>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/60 bg-amber-500/12 px-4 py-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-amber-300">
                      ✏️ Editando Item Existente
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Altere texto, cores, imagem, vídeo, ícone ou efeito interno e salve para
                      atualizar na loja imediatamente.
                    </p>
                  </div>
                  <Button type="button" size="sm" variant="outline" onClick={resetManualForm}>
                    <X className="size-3.5" /> Cancelar Edição
                  </Button>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                {/* Caixa Grande de Prévia ao Vivo */}
                <section className="space-y-3 rounded-xl border-2 border-primary/55 bg-card p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="flex items-center gap-1.5 font-display text-lg font-bold uppercase tracking-wide text-primary">
                      <Sparkles className="size-4" /> Prévia ao Vivo + Animações Automáticas
                    </h2>
                    <div className="flex flex-wrap gap-1">
                      {(Object.keys(STUDIO_AUTO_ANIM_LABELS) as StudioAutoAnimEffect[]).map(
                        (anim) => {
                          const active = autoAnimations.includes(anim);
                          return (
                            <button
                              key={anim}
                              type="button"
                              onClick={() => toggleAutoAnim(anim)}
                              className={cn(
                                "rounded border px-1.5 py-0.5 text-[0.65rem] font-semibold transition-colors",
                                active
                                  ? "border-primary/65 bg-primary/20 text-primary"
                                  : "border-border bg-background/60 text-muted-foreground hover:text-foreground",
                              )}
                            >
                              ✦ {STUDIO_AUTO_ANIM_LABELS[anim]}
                            </button>
                          );
                        },
                      )}
                    </div>
                  </div>

                  <StudioItemPreviewCard
                    item={livePreviewItem}
                    nickPreview={nickSample}
                    robloxId={me.profile.roblox_id}
                  />

                  <div className="grid gap-2.5 pt-2 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label htmlFor="live-img-url" className="text-xs font-semibold">
                        Imagem / GIF de {STUDIO_KIND_LABELS[kind]} (Galeria ou Link)
                      </Label>
                      <div className="flex items-center gap-1.5">
                        <Input
                          id="live-img-url"
                          value={imageUrl}
                          onChange={(e) => setImageUrl(e.target.value)}
                          placeholder="https://... (.jpg, .png, .gif, pinimg)"
                          className="min-h-10 flex-1 text-xs"
                        />
                        <label className="inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-md border border-primary/50 bg-primary/15 px-3 text-xs font-bold text-primary hover:bg-primary/25">
                          <ImagePlus className="size-3.5" />
                          {uploadingImage ? "..." : "Galeria / GIF"}
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => void handleFileUpload(e)}
                            className="hidden"
                          />
                        </label>
                      </div>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="live-vid-url" className="text-xs font-semibold">
                        Colar link de Vídeo do YouTube / Shorts / MP4
                      </Label>
                      <Input
                        id="live-vid-url"
                        value={videoUrl}
                        onChange={(e) => setVideoUrl(e.target.value)}
                        placeholder="https://youtube.com/watch?v=... ou /shorts/... ou .mp4"
                        className="min-h-10 text-xs"
                      />
                    </div>
                  </div>

                  <Suspense fallback={<TabSkeleton rows={1} />}>
                    <LazyStudioAiEffectsChat
                      targetKind={kind}
                      currentAutoAnimations={autoAnimations}
                      currentInternalEffect={internalEffect}
                      currentEffectConfig={effectConfig}
                      onApplyEffect={handleApplyAiEffects}
                      packageDraftCount={generatedPreview?.drafts.length ?? 0}
                      onApplyToWholePackage={handleApplyAiEffectsToPackage}
                    />
                  </Suspense>

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    <Button
                      type="submit"
                      className="btn-glow min-h-11 font-bold uppercase tracking-wide"
                      disabled={saveManualItem.isPending}
                    >
                      <CheckCircle2 className="size-4 mr-1.5" />
                      {saveManualItem.isPending
                        ? "Publicando..."
                        : editingItemId
                          ? "Salvar Alterações na Loja"
                          : "2. PUBLICAR AGORA NA LOJA"}
                    </Button>
                  </div>
                </section>

                {/* 1. O que criar */}
                <section className="space-y-3 rounded-xl border border-border bg-card p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-base font-bold uppercase tracking-wide text-foreground">
                      1. Categoria da Criação
                    </h2>
                    {editingItemId ? (
                      <span className="text-xs text-muted-foreground">
                        Categoria bloqueada durante edição
                      </span>
                    ) : null}
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {(Object.keys(STUDIO_KIND_LABELS) as StudioItemKind[]).map((k) => {
                      const active = kind === k;
                      return (
                        <button
                          key={k}
                          type="button"
                          disabled={Boolean(editingItemId)}
                          onClick={() => setKind(k)}
                          className={cn(
                            "min-h-11 rounded-xl border px-3 py-2 text-left text-xs font-bold transition-all disabled:cursor-not-allowed disabled:opacity-60",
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
                    2. Texto Livre, Loja Temática e Estilo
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
                        placeholder={
                          kind === "division" ? "Ex.: ELITE-X" : "Texto curto exibido na tag"
                        }
                        className="min-h-11"
                      />
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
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

                    <div className="space-y-1.5">
                      <Label htmlFor="studio-theme-name">Loja Temática / Pacote (opcional)</Label>
                      <Input
                        id="studio-theme-name"
                        value={themeName}
                        onChange={(e) => setThemeName(e.target.value)}
                        maxLength={40}
                        placeholder="Ex.: Esportes, Galáxia, Fogo Supremo"
                        className="min-h-11"
                      />
                    </div>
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
                        {(Object.keys(STUDIO_NICK_STYLE_LABELS) as StudioNickTextStyle[]).map(
                          (style) => (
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
                          ),
                        )}
                      </div>

                      {kind === "nick_effect" ? (
                        <div className="space-y-1.5">
                          <Label htmlFor="studio-nick-sample">
                            Texto para testar na prévia do Nick
                          </Label>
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

                {/* 4. Upload/Link de Imagem + Ícone & Efeito Visual Interno */}
                <section className="space-y-4 rounded-xl border border-border bg-card p-4">
                  <h2 className="font-display text-base font-bold uppercase tracking-wide text-foreground">
                    4. Imagem, Ícone Vetorial e Efeito Interno
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Envie uma foto do celular/PC ou cole um link https://, e escolha um ícone SVG +
                    efeito visual animado para rodar dentro do item.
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

                  <div className="space-y-2">
                    <Label className="text-xs font-bold uppercase tracking-wider text-primary">
                      Ícone Vetorial Interno
                    </Label>
                    <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-7">
                      {STUDIO_INTERNAL_ICONS.map((ic) => {
                        const active = internalIcon === ic.id;
                        return (
                          <button
                            key={ic.id}
                            type="button"
                            onClick={() => setInternalIcon(ic.id)}
                            className={cn(
                              "flex min-h-11 flex-col items-center justify-center gap-1 rounded-lg border px-1.5 py-1.5 text-[0.65rem] font-semibold transition",
                              active
                                ? "border-primary bg-primary/18 text-primary"
                                : "border-border bg-background/60 text-muted-foreground hover:border-primary/45 hover:text-foreground",
                            )}
                          >
                            {ic.id === "none" ? (
                              <span className="text-xs">—</span>
                            ) : (
                              <StudioIconGlyph icon={ic.id} className="size-4" />
                            )}
                            <span className="max-w-full truncate">{ic.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label className="text-xs font-bold uppercase tracking-wider text-primary">
                      Efeito Visual Animado Interno
                    </Label>
                    <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                      {STUDIO_INTERNAL_EFFECTS.map((fx) => {
                        const active = internalEffect === fx.id;
                        return (
                          <button
                            key={fx.id}
                            type="button"
                            onClick={() => setInternalEffect(fx.id)}
                            className={cn(
                              "min-h-11 rounded-lg border px-3 py-2 text-left text-xs font-semibold transition",
                              active
                                ? "border-primary bg-primary/18 text-primary"
                                : "border-border bg-background/60 text-muted-foreground hover:border-primary/45 hover:text-foreground",
                            )}
                          >
                            {fx.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2 border-t border-border/60 pt-3">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs font-bold uppercase tracking-wider text-primary">
                        Direção do Efeito Visual ({STUDIO_KIND_LABELS[kind]})
                      </Label>
                      <span className="text-[0.68rem] text-muted-foreground">
                        {(effectConfig?.effectDirection ?? "inward") === "outward"
                          ? "Vazando para fora (overflow: visible)"
                          : "Contido no interior (overflow: hidden)"}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEffectConfig((prev) => ({
                            ...(prev ?? {
                              swingEnabled: autoAnimations.includes("swing_oscillate"),
                              swingAngleDeg: 7,
                              swingSpeedSec: 2.2,
                              sandevistanEnabled:
                                autoAnimations.includes("sandevistan_trail") ||
                                internalEffect === "sandevistan",
                              sandevistanColors: ["#06b6d4", "#22c55e", "#a855f7", "#facc15"],
                              sandevistanSpeedSec: 1.4,
                              layeredEffects: internalEffect !== "none" ? [internalEffect] : [],
                              particlesEnabled: autoAnimations.includes("floating_particles"),
                            }),
                            effectDirection: "outward",
                          }));
                        }}
                        className={cn(
                          "flex min-h-12 flex-col justify-center rounded-xl border p-2.5 text-left transition-all",
                          (effectConfig?.effectDirection ?? "inward") === "outward"
                            ? "border-cyan-400 bg-cyan-500/20 text-cyan-200 ring-2 ring-cyan-400/50"
                            : "border-border bg-background/60 text-muted-foreground hover:border-primary/45",
                        )}
                      >
                        <span className="text-xs font-bold">✨ Para Fora (Externo / Outward)</span>
                        <span className="text-[0.65rem] text-muted-foreground">
                          Vaza os limites com overflow: visible, espalha partículas e auras além da
                          borda
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setEffectConfig((prev) => ({
                            ...(prev ?? {
                              swingEnabled: autoAnimations.includes("swing_oscillate"),
                              swingAngleDeg: 7,
                              swingSpeedSec: 2.2,
                              sandevistanEnabled:
                                autoAnimations.includes("sandevistan_trail") ||
                                internalEffect === "sandevistan",
                              sandevistanColors: ["#06b6d4", "#22c55e", "#a855f7", "#facc15"],
                              sandevistanSpeedSec: 1.4,
                              layeredEffects: internalEffect !== "none" ? [internalEffect] : [],
                              particlesEnabled: autoAnimations.includes("floating_particles"),
                            }),
                            effectDirection: "inward",
                          }));
                        }}
                        className={cn(
                          "flex min-h-12 flex-col justify-center rounded-xl border p-2.5 text-left transition-all",
                          (effectConfig?.effectDirection ?? "inward") === "inward"
                            ? "border-primary bg-primary/20 text-primary ring-2 ring-primary/50"
                            : "border-border bg-background/60 text-muted-foreground hover:border-primary/45",
                        )}
                      >
                        <span className="text-xs font-bold">🛡️ Para Dentro (Interno / Inward)</span>
                        <span className="text-[0.65rem] text-muted-foreground">
                          Fica contido com overflow: hidden, preenchendo a textura e interior do
                          item
                        </span>
                      </button>
                    </div>
                  </div>
                </section>

                {/* 5. Seletor de Loja de Destino */}
                <section className="space-y-3 rounded-xl border border-border bg-card p-4">
                  <h2 className="font-display text-base font-bold uppercase tracking-wide text-foreground">
                    5. Em qual loja você quer colocar?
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

                  {destination === "coin_shop" || destination === "all_shops" ? (
                    <div className="space-y-2 rounded-xl border border-border/80 bg-background/50 p-3">
                      <Label htmlFor="studio-price-coins">
                        Preço na Loja de Moedas (Emperor Coins)
                      </Label>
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

                  {destination === "limited_shop" || destination === "all_shops" ? (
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
                        <Label htmlFor="studio-max-stock">
                          Quantidade Máxima (Estoque Sem Limite: 1 a 100000000000000000+)
                        </Label>
                        <Input
                          id="studio-max-stock"
                          inputMode="numeric"
                          placeholder="Ex: 50 ou 100000000000000000"
                          value={maxStock}
                          onChange={(e) => setMaxStock(e.target.value.replace(/[^\d]/g, ""))}
                          className="min-h-11 font-mono"
                        />
                        <p className="text-[0.68rem] text-muted-foreground">
                          Exibição na loja:{" "}
                          <strong className="text-primary">
                            {formatStockDisplay(liveStockBI)} un.
                          </strong>
                        </p>
                      </div>
                    </div>
                  ) : null}

                  {destination === "real_money" || destination === "all_shops" ? (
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
                    disabled={saveManualItem.isPending}
                  >
                    <Eye className="size-4" />
                    {saveManualItem.isPending
                      ? "Publicando no Construtor…"
                      : editingItemId
                        ? "Salvar Alterações no Item"
                        : "2. PUBLICAR AGORA NA LOJA"}
                  </Button>
                </section>
              </form>
            </div>
          )}
        </div>
      ) : null}

      {tab === "catalogo" ? (
        <section className="space-y-4">
          {/* Lojas Temáticas & Pacotes com exclusão em 1 clique */}
          {themeGroups.length > 0 ? (
            <div className="space-y-2 rounded-xl border border-primary/35 bg-card p-4">
              <h2 className="font-display text-base font-bold uppercase tracking-wide text-primary">
                🎨 Lojas Temáticas e Pacotes Ativos ({themeGroups.length})
              </h2>
              <div className="grid gap-2 sm:grid-cols-2">
                {themeGroups.map(([tName, tItems]) => {
                  const canDeleteTheme = tItems.every(canUserModifyItem);
                  return (
                    <div
                      key={tName}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/80 bg-background/60 px-3 py-2.5"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setCatalogThemeFilter((prev) => (prev === tName ? "all" : tName))
                        }
                        className="min-w-0 text-left"
                      >
                        <p className="truncate text-sm font-bold text-foreground">{tName}</p>
                        <p className="text-xs text-muted-foreground">
                          {tItems.length} item(ns) · Clique para filtrar
                        </p>
                      </button>
                      {canDeleteTheme ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive"
                          disabled={deleteBatch.isPending}
                          onClick={() => deleteBatch.mutate({ theme: tName })}
                          className="min-h-10 font-bold"
                        >
                          <Trash2 className="size-3.5 mr-1" /> Excluir Pacote Inteiro
                        </Button>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}

          {/* Busca + Ações em lote */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card p-3">
            <Input
              value={catalogSearch}
              onChange={(e) => setCatalogSearch(e.target.value)}
              placeholder="Filtrar itens criados por nome, tema ou descrição..."
              className="min-h-10 flex-1 sm:max-w-xs"
            />
            <div className="flex flex-wrap items-center gap-2">
              {catalogThemeFilter !== "all" ? (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => setCatalogThemeFilter("all")}
                >
                  Tema: {catalogThemeFilter} ×
                </Button>
              ) : null}
              {deletableFilteredIds.length > 0 ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setSelectedIds((prev) =>
                      prev.length === deletableFilteredIds.length ? [] : deletableFilteredIds,
                    )
                  }
                >
                  {selectedIds.length === deletableFilteredIds.length
                    ? "Desmarcar Todos"
                    : "Selecionar Todos"}
                </Button>
              ) : null}
              {selectedIds.length > 0 ? (
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  disabled={deleteBatch.isPending}
                  onClick={() => deleteBatch.mutate({ ids: selectedIds })}
                >
                  <Trash2 className="size-3.5" /> Excluir Selecionados ({selectedIds.length})
                </Button>
              ) : null}
            </div>
          </div>

          {filteredCatalog.length === 0 ? (
            <div className="rounded-xl border border-border bg-card p-6 text-center text-sm text-muted-foreground">
              Nenhum item encontrado com os filtros atuais.
            </div>
          ) : (
            filteredCatalog.map((item) => {
              const canModify = canUserModifyItem(item);
              const isSelected = selectedIds.includes(item.id);
              return (
                <div
                  key={item.id}
                  className={cn(
                    "space-y-3 rounded-xl border bg-card p-4 transition",
                    isSelected ? "border-destructive/60" : "border-border",
                  )}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5">
                      {canModify ? (
                        <button
                          type="button"
                          aria-label={`Selecionar ${item.name}`}
                          onClick={() =>
                            setSelectedIds((prev) =>
                              prev.includes(item.id)
                                ? prev.filter((x) => x !== item.id)
                                : [...prev, item.id],
                            )
                          }
                          className="mt-1 text-muted-foreground hover:text-primary"
                        >
                          {isSelected ? (
                            <CheckSquare className="size-5 text-primary" />
                          ) : (
                            <Square className="size-5" />
                          )}
                        </button>
                      ) : null}
                      <div>
                        <p className="font-display text-lg font-bold uppercase tracking-wide">
                          {item.name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {STUDIO_KIND_LABELS[item.kind]} ·{" "}
                          {STUDIO_DESTINATION_LABELS[item.destination]}
                          {item.themeName ? ` · Tema: ${item.themeName}` : ""} · por @
                          {item.createdByNick}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {item.destination === "coin_shop" || item.destination === "limited_shop" ? (
                        <span className="inline-flex items-center gap-1 rounded-md border border-primary/40 bg-primary/10 px-2 py-1 text-xs font-bold text-primary">
                          <Coins className="size-3.5" /> {formatCompactCoins(item.priceCoins)}
                          {item.destination === "limited_shop"
                            ? ` (${formatStockDisplay(item.maxStockExact ?? item.maxStock)} un.)`
                            : ""}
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
                      {canModify ? (
                        <>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => loadDraftIntoEditor(item, item.id)}
                          >
                            <Pencil className="size-4" />
                          </Button>
                          <Button
                            type="button"
                            variant="destructive"
                            size="sm"
                            disabled={deleteItem.isPending}
                            onClick={() => deleteItem.mutate(item.id)}
                          >
                            <Trash2 className="size-3.5 mr-1" /> Excluir
                          </Button>
                        </>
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
                innerCustomHex: req.draft.innerCustomHex ?? null,
                borderCustomHex: req.draft.borderCustomHex ?? null,
                autoAnimations: Array.from(
                  new Set([
                    ...deriveAutoAnimations({
                      kind: req.draft.kind,
                      innerColor: req.draft.innerColor,
                      borderColor: req.draft.borderColor,
                      hasImage: Boolean(req.draft.imageUrl),
                      nickTextStyle: req.draft.nickTextStyle,
                    }),
                    ...(req.draft.autoAnimations ?? []),
                  ]),
                ),
                imageUrl: req.draft.imageUrl ?? null,
                effectConfig: req.draft.effectConfig ?? null,
                paymentUrl: req.draft.paymentUrl ?? null,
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

      {/* Modal: Prévia Real Ao Vivo para Sistema / Nova Aba (Opção A) */}
      <Dialog open={systemPreviewOpen && systemDraft !== null} onOpenChange={setSystemPreviewOpen}>
        <DialogContent className="max-h-[90dvh] max-w-[calc(100vw-1.5rem)] overflow-y-auto rounded-xl sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl uppercase tracking-wide text-primary">
              Prévia Real Ao Vivo · {systemDraft?.title}
            </DialogTitle>
            <DialogDescription>
              Teste os botões reais, contador e níveis da nova aba antes de publicar no aplicativo.
            </DialogDescription>
          </DialogHeader>

          {systemDraft ? (
            <div className="space-y-4">
              <div className="grid gap-2.5 rounded-xl border border-border bg-background/60 p-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="sys-prev-title" className="text-xs">
                    Título da Aba / Sistema
                  </Label>
                  <Input
                    id="sys-prev-title"
                    value={systemDraft.title}
                    onChange={(e) =>
                      setSystemDraft((prev) => (prev ? { ...prev, title: e.target.value } : prev))
                    }
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="sys-prev-short" className="text-xs">
                    Nome Curto no Menu
                  </Label>
                  <Input
                    id="sys-prev-short"
                    value={systemDraft.shortTitle}
                    onChange={(e) =>
                      setSystemDraft((prev) =>
                        prev ? { ...prev, shortTitle: e.target.value } : prev,
                      )
                    }
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="sys-prev-action" className="text-xs">
                    Texto do Botão Principal
                  </Label>
                  <Input
                    id="sys-prev-action"
                    value={systemDraft.actionLabel}
                    onChange={(e) =>
                      setSystemDraft((prev) =>
                        prev ? { ...prev, actionLabel: e.target.value } : prev,
                      )
                    }
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="sys-prev-badge" className="text-xs">
                    Nome do Brevê / Condecoração
                  </Label>
                  <Input
                    id="sys-prev-badge"
                    value={systemDraft.badgeName}
                    onChange={(e) =>
                      setSystemDraft((prev) =>
                        prev ? { ...prev, badgeName: e.target.value } : prev,
                      )
                    }
                    className="h-9 text-xs"
                  />
                </div>
              </div>

              <CustomSystemInteractiveView
                system={systemDraft}
                progress={systemSimProgress}
                isPreview
                onPrimaryAction={() =>
                  setSystemSimProgress((prev) => {
                    const count = prev.count + 1;
                    return {
                      ...prev,
                      count,
                      unlockedBadge: prev.unlockedBadge || count >= systemDraft.badgeAwardAtCount,
                    };
                  })
                }
                onSecondaryAction={() =>
                  setSystemSimProgress((prev) => ({
                    ...prev,
                    secondaryCount: prev.secondaryCount + 1,
                  }))
                }
              />

              <div className="grid gap-2 border-t border-border pt-3 sm:grid-cols-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setSystemPreviewOpen(false)}
                  className="min-h-11 font-semibold"
                >
                  Ajustar Descrição
                </Button>
                <Button
                  type="button"
                  disabled={saveCustomSystem.isPending}
                  onClick={() => saveCustomSystem.mutate(undefined)}
                  className="btn-glow min-h-11 font-bold"
                >
                  <CheckCircle2 className="size-4" />
                  {saveCustomSystem.isPending
                    ? "Publicando no App..."
                    : editingSystemId
                      ? "Salvar Alterações na Aba"
                      : "Confirmar e Publicar no App"}
                </Button>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Modal: Prévia Real Ao Vivo para Item Visual (Opção B) */}
      <Dialog open={visualPreviewOpen} onOpenChange={setVisualPreviewOpen}>
        <DialogContent className="max-h-[90dvh] max-w-[calc(100vw-1.5rem)] overflow-y-auto rounded-xl sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl uppercase tracking-wide text-primary">
              Prévia Real Ao Vivo do Item
            </DialogTitle>
            <DialogDescription>
              Confira o visual final e a loja selecionada antes de publicar no EB Perfil.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <StudioItemPreviewCard
              item={livePreviewItem}
              nickPreview={nickSample}
              robloxId={me.profile.roblox_id}
            />

            <div className="rounded-lg border border-border bg-background/60 p-3 text-xs space-y-1">
              <p>
                <strong>Categoria:</strong> {STUDIO_KIND_LABELS[kind]}
              </p>
              <p>
                <strong>Loja de Destino:</strong> {STUDIO_DESTINATION_LABELS[destination]}
              </p>
              {destination === "coin_shop" ||
              destination === "limited_shop" ||
              destination === "all_shops" ? (
                <p>
                  <strong>Preço em Moedas:</strong> {formatCompactCoins(Number(priceCoins || 0))}{" "}
                  coins
                  {destination === "limited_shop" || destination === "all_shops"
                    ? ` · Estoque: ${formatStockDisplay(liveStockBI)} un.`
                    : ""}
                </p>
              ) : null}
              {destination === "real_money" || destination === "all_shops" ? (
                <p>
                  <strong>Valor em R$:</strong> R$ {priceBRL}
                </p>
              ) : null}
              {protectedMatch.isProtected && !me.isCreator ? (
                <p className="font-semibold text-amber-300">
                  ⚠️ Nome protegido detectado: será enviado para aprovação do Creator.
                </p>
              ) : null}
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setVisualPreviewOpen(false)}
                className="min-h-11 font-semibold"
              >
                Ajustar Item
              </Button>
              <Button
                type="button"
                disabled={saveManualItem.isPending}
                onClick={() => saveManualItem.mutate(undefined)}
                className="btn-glow min-h-11 font-bold"
              >
                <CheckCircle2 className="size-4" />
                {saveManualItem.isPending
                  ? "Publicando..."
                  : protectedMatch.isProtected && !me.isCreator
                    ? "Enviar para Aprovação"
                    : "Confirmar e Publicar no App"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
