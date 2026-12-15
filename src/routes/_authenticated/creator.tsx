import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Suspense, lazy, useState } from "react";
import {
  Award,
  Bot,
  Brain,
  CheckCircle2,
  Coins,
  Crown,
  Download,
  Eye,
  Gamepad2,
  Globe,
  HelpCircle,
  ImagePlus,
  Layers,
  Lock,
  Megaphone,
  Palette,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  Users,
  Wrench,
  X,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
type CreatorRpcFn = (
  fn: string,
  args?: Record<string, unknown>,
) => Promise<{ data: unknown; error: { code?: string; message: string } | null }>;
import { generateCreatorStructure, generateUniversalPackage } from "@/lib/ai.functions";
import { syncRobloxMapEvent } from "@/lib/roblox.functions";
import {
  MAP_EVENT_THEMES,
  MAP_EXPERIENCE_NAME,
  MAP_UNIVERSE_ID,
  saveCachedMapEvent,
  type MapEventThemeKey,
} from "@/lib/map-events";
import { RANK_NAMES } from "@/lib/ranks";
import { DIVISION_CODES } from "@/lib/divisions";
import { pushLiveNotification } from "@/lib/notifications";
import { publishFlashEvent } from "@/lib/flash-events";
import { triggerBotInteractionsForMessage } from "@/lib/simulated-army";
import { DivisionBadge, StudioRankChip } from "@/components/division-badge";
import {
  CreatorVerifiedBadge,
  MemberAvatar,
  NickDisplay,
  TagBadge,
} from "@/components/member-avatar";
import { ProfileBanner } from "@/components/profile-banner";
import type { AppliedStudioEffectsPayload } from "@/components/studio-ai-effects-chat";
import { TabSkeleton } from "@/components/states";

const LazyMechanicPanelSection = lazy(() =>
  import("@/components/mechanic-panel-section").then((m) => ({
    default: m.MechanicPanelSection,
  })),
);
const LazyStudioAiEffectsChat = lazy(() =>
  import("@/components/studio-ai-effects-chat").then((m) => ({
    default: m.StudioAiEffectsChat,
  })),
);
import {
  creatorCommandQuery,
  mapEventQuery,
  meQuery,
  rpcCall,
  shopQuery,
  studioQuery,
} from "@/lib/queries";
import {
  bigCoinsToSafeNumber,
  formatBigCoinsFull,
  formatCompactCoins,
  formatStockDisplay,
  parseBigCoinInput,
  parseStockBigInt,
} from "@/lib/format";
import { actionError, LIMITED_SHOP_ITEMS } from "@/lib/shop";
import {
  compressImageFileToDataUrl,
  deriveAutoAnimations,
  parseEffectAiCommand,
  parseStudioCommandAndGenerate,
  sanitizeStudioImageUrl,
  sanitizeStudioVideoUrl,
  STUDIO_AUTO_ANIM_LABELS,
  STUDIO_DESTINATION_LABELS,
  STUDIO_KIND_LABELS,
  type StudioAutoAnimEffect,
  type StudioColorId,
  type StudioDraftPayload,
  type StudioEffectConfig,
  type StudioInternalEffectId,
  type StudioInternalIconId,
  type StudioItem,
  type StudioItemKind,
  type StudioNickTextStyle,
} from "@/lib/studio";
import { DEFAULT_LIST_PAGE_SIZE, useDebouncedValue } from "@/lib/performance";
import { useAction } from "@/hooks/use-action";
import { LoadMoreBar } from "@/components/load-more-bar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export const Route = createFileRoute("/_authenticated/creator")({
  ssr: false,
  loader: ({ context }) => {
    void context.queryClient.prefetchQuery(meQuery);
    void context.queryClient.prefetchQuery(creatorCommandQuery);
    void context.queryClient.prefetchQuery(mapEventQuery);
  },
  component: CreatorPanelPage,
});

function CreatorPanelPage() {
  const { data: me } = useSuspenseQuery(meQuery);
  const { data: cmdData } = useQuery(creatorCommandQuery);
  const { data: studioData } = useQuery(studioQuery);
  const { data: shopData } = useQuery(shopQuery);
  const { data: mapEvent } = useSuspenseQuery(mapEventQuery);
  const runUniversalAi = useServerFn(generateUniversalPackage);
  const runStructureAi = useServerFn(generateCreatorStructure);
  const runMapEventSync = useServerFn(syncRobloxMapEvent);

  const [activeTab, setActiveTab] = useState("geral");
  const [aiReasoningMode, setAiReasoningMode] = useState<"fast" | "balanced">("fast");
  const [manualEventTheme, setManualEventTheme] = useState<MapEventThemeKey>(mapEvent.themeKey);

  // State: Coin Manager
  const [targetQuery, setTargetQuery] = useState("");
  const [selectedProfileId, setSelectedProfileId] = useState("");
  const [coinMode, setCoinMode] = useState<"add" | "set" | "remove">("add");
  const [coinAmountInput, setCoinAmountInput] = useState("100000000000000000000000000OQ");

  // State: AI Structure Generator
  const [aiStructurePrompt, setAiStructurePrompt] = useState(
    "Criar hierarquia militar avançada de Elite para o Grupo 739314350",
  );

  // State: Universal Search Generator (Estúdio - Prévia ao Vivo em 2 Etapas)
  const [universalPrompt, setUniversalPrompt] = useState(
    "Pacote cósmico de limitados do Sandevistan com tema Cyberpunk",
  );
  const [universalDest, setUniversalDest] = useState<
    "coin_shop" | "limited_shop" | "real_money" | "all_shops" | "inventory_creator"
  >("limited_shop");
  const [universalMaxStock, setUniversalMaxStock] = useState("50");
  const [universalPreview, setUniversalPreview] = useState<{
    themeLabel: string;
    summary: string;
    modelUsed: string;
    searchSources: Array<{ title?: string; uri?: string }>;
    drafts: StudioDraftPayload[];
  } | null>(null);
  const [publishedBannerMsg, setPublishedBannerMsg] = useState<string | null>(null);

  const queryClient = useQueryClient();

  // State: Caixa de Prévia ao Vivo Completa no Creator (espelho do Construtor com mídia independente por categoria)
  const [liveKind, setLiveKind] = useState<StudioItemKind>("banner");
  const [liveMediaByKind, setLiveMediaByKind] = useState<
    Record<StudioItemKind, { imageUrl: string; videoUrl: string }>
  >({
    banner: { imageUrl: "", videoUrl: "" },
    frame: { imageUrl: "", videoUrl: "" },
    tag: { imageUrl: "", videoUrl: "" },
    nick_effect: { imageUrl: "", videoUrl: "" },
    rank: { imageUrl: "", videoUrl: "" },
    division: { imageUrl: "", videoUrl: "" },
  });
  const liveImageUrl = liveMediaByKind[liveKind]?.imageUrl ?? "";
  const liveVideoUrl = liveMediaByKind[liveKind]?.videoUrl ?? "";
  const setLiveImageUrl = (url: string, targetKind: StudioItemKind = liveKind) =>
    setLiveMediaByKind((prev) => ({
      ...prev,
      [targetKind]: { ...(prev[targetKind] ?? { imageUrl: "", videoUrl: "" }), imageUrl: url },
    }));
  const setLiveVideoUrl = (url: string, targetKind: StudioItemKind = liveKind) =>
    setLiveMediaByKind((prev) => ({
      ...prev,
      [targetKind]: { ...(prev[targetKind] ?? { imageUrl: "", videoUrl: "" }), videoUrl: url },
    }));

  const [liveCustomAnims, setLiveCustomAnims] = useState<StudioAutoAnimEffect[]>([
    "pulse_glow",
    "gradient_flow",
    "floating_particles",
  ]);
  const [liveEffectConfig, setLiveEffectConfig] = useState<StudioEffectConfig | null>(null);
  const [liveInnerColor, setLiveInnerColor] = useState<StudioColorId>("dourado");
  const [liveBorderColor, setLiveBorderColor] = useState<StudioColorId>("ciano");
  const [liveInternalIcon, setLiveInternalIcon] = useState<StudioInternalIconId>("sparkles");
  const [liveInternalEffect, setLiveInternalEffect] = useState<StudioInternalEffectId>("rays");
  const [liveNickTextStyle, setLiveNickTextStyle] = useState<StudioNickTextStyle>("gold");
  const [liveUploadingImage, setLiveUploadingImage] = useState(false);

  // State: Slot Inspector & Mass Edit
  const [slotInspectNick, setSlotInspectNick] = useState("");
  const debouncedSlotInspectNick = useDebouncedValue(slotInspectNick, 400);
  const [studioItemsLimit, setStudioItemsLimit] = useState(DEFAULT_LIST_PAGE_SIZE);
  const [massFilterType, setMassFilterType] = useState<"all" | "division" | "rank">("all");
  const [massFilterValue, setMassFilterValue] = useState("");
  const [massSlotNum, setMassSlotNum] = useState(1);
  const [massBanner, setMassBanner] = useState("");
  const [massTag, setMassTag] = useState("");

  // State: Configs & Backup
  const [backupJson, setBackupJson] = useState("");
  const [backupOpen, setBackupOpen] = useState(false);

  // Actions
  const manageCoinsAction = useAction(
    async () => {
      const { data, error } = await (supabase.rpc as unknown as CreatorRpcFn)(
        "creator_manage_coins",
        {
          _target_id: selectedProfileId || null,
          _target_nick: !selectedProfileId ? targetQuery : null,
          _mode: coinMode,
          _amount: coinAmountInput,
        },
      );
      if (error) throw actionError(error, "Falha na gestão de moedas.");
      return (data ?? {}) as Record<string, unknown>;
    },
    {
      refresh: ["me", "creator-command", "militares"],
      success: (res: Record<string, unknown>) =>
        `Sucesso! Saldo de ${String(res?.["targetNick"] ?? "")}: ${String(res?.["newBalanceFormatted"] ?? "")}`,
    },
  );

  const generateStructureAction = useAction(
    async () => {
      const existingRanks = [...RANK_NAMES, ...(cmdData?.customRanks?.map((r) => r.name) ?? [])];
      const existingDivisions = [
        ...DIVISION_CODES,
        ...(cmdData?.customDivisions?.map((d) => d.code) ?? []),
      ];
      return runStructureAi({
        data: {
          theme: aiStructurePrompt,
          groupId: 739314350,
          existingRanks,
          existingDivisions,
          reasoningMode: aiReasoningMode,
          callerRobloxId: me.profile.roblox_id,
          callerNick: me.profile.nick,
        },
      });
    },
    {
      refresh: ["creator-command"],
      timeoutMs: 12_000,
      success: (res) =>
        `IA gerou ${res.ranks.length} patentes e ${res.divisions.length} divisões (${res.modelUsed})!`,
    },
  );

  const applyAiStructureAction = useAction(
    async (struct: {
      ranks: Array<Record<string, unknown>>;
      divisions: Array<Record<string, unknown>>;
    }) => {
      const { data, error } = await (supabase.rpc as unknown as CreatorRpcFn)(
        "creator_apply_ai_structure",
        {
          _ranks: struct.ranks,
          _divisions: struct.divisions,
        },
      );
      if (error) throw actionError(error, "Falha ao aplicar estrutura no banco global.");
      return data;
    },
    { refresh: ["creator-command"], success: () => "Estrutura aplicada globalmente com sucesso!" },
  );

  const deleteRankAction = useAction(
    async (idOrName: string) => {
      const { error } = await (supabase.rpc as unknown as CreatorRpcFn)("creator_delete_rank", {
        _id_or_name: idOrName,
      });
      if (error) throw actionError(error, "Falha ao excluir patente.");
    },
    {
      refresh: ["creator-command", "me", "studio", "shop"],
      success: () => "Patente excluída do banco global!",
    },
  );

  const deleteDivisionAction = useAction(
    async (idOrCode: string) => {
      const { error } = await (supabase.rpc as unknown as CreatorRpcFn)("creator_delete_division", {
        _id_or_code: idOrCode,
      });
      if (error) throw actionError(error, "Falha ao excluir divisão.");
    },
    {
      refresh: ["creator-command", "me", "studio", "shop"],
      success: () => "Divisão excluída do banco global!",
    },
  );

  const generateUniversalAction = useAction(
    async () => {
      const cleanPrompt = universalPrompt.trim();
      if (!cleanPrompt) throw new Error("Digite um tema ou pedido para gerar a prévia.");
      const stockBI = parseStockBigInt(universalMaxStock, 50n);
      const stockExact = stockBI.toString();
      const stockSafe = Math.max(1, bigCoinsToSafeNumber(stockBI));

      try {
        const res = await runUniversalAi({
          data: {
            prompt: cleanPrompt,
            defaultDestination: universalDest,
            defaultMaxStock: stockExact,
            reasoningMode: aiReasoningMode,
          },
        });
        const wantsFxCue =
          /\b(sandevistan|oscil|balanc|pendul|para l[aá] e para c[aá]|afterimage)\b/i.test(
            cleanPrompt,
          );
        const drafts: StudioDraftPayload[] = res.items.map((item) => {
          const itemStockBI =
            stockBI > 50n
              ? stockBI
              : parseStockBigInt(item.maxStockExact ?? item.maxStock ?? stockExact, stockBI);
          const fxCue = wantsFxCue ? parseEffectAiCommand(cleanPrompt, item.kind) : null;
          return {
            kind: item.kind,
            name: item.name,
            shortText: item.shortText,
            subtitle: item.subtitle,
            innerColor: item.innerColor,
            innerCustomHex: item.innerCustomHex ?? null,
            borderColor: item.borderColor,
            borderCustomHex: item.borderCustomHex ?? null,
            imageUrl: item.imageUrl ?? null,
            videoUrl: item.videoUrl ?? null,
            internalIcon: item.internalIcon,
            internalEffect:
              fxCue && fxCue.internalEffect !== "none" ? fxCue.internalEffect : item.internalEffect,
            ...(fxCue
              ? { autoAnimations: fxCue.autoAnimations, effectConfig: fxCue.effectConfig }
              : {}),
            themeName: res.themeLabel,
            nickTextStyle: item.nickTextStyle,
            nickLetterColors: item.nickLetterColors ?? [],
            destination: universalDest,
            priceCoins:
              universalDest === "real_money" || universalDest === "inventory_creator"
                ? 0
                : item.priceCoins,
            maxStock: Math.max(1, bigCoinsToSafeNumber(itemStockBI)),
            maxStockExact: itemStockBI.toString(),
            priceCents:
              universalDest === "real_money" || universalDest === "all_shops" ? item.priceCents : 0,
            paymentUrl: null,
          };
        });
        return {
          themeLabel: res.themeLabel,
          summary: res.summary,
          modelUsed: res.modelUsed,
          searchSources: (res.searchSources ?? []) as Array<{ title?: string; uri?: string }>,
          drafts,
        };
      } catch {
        const localRes = parseStudioCommandAndGenerate(cleanPrompt, { isCreator: true });
        const drafts = localRes.drafts.map((d) => ({
          ...d,
          destination: universalDest,
          maxStock: stockSafe,
          maxStockExact: stockExact,
          themeName: localRes.themeName ?? localRes.themeLabel,
        }));
        return {
          themeLabel: localRes.themeLabel,
          summary: `${localRes.summary} (Engine local de contingência ativada)`,
          modelUsed: "eb-local-engine",
          searchSources: [],
          drafts,
        };
      }
    },
    {
      refresh: [],
      timeoutMs: 12_000,
      success: (res) => {
        setPublishedBannerMsg(null);
        setUniversalPreview(res);
        if (res.drafts[0]) {
          const firstKind = res.drafts[0].kind;
          setLiveKind(firstKind);
          if (res.drafts[0].imageUrl) setLiveImageUrl(res.drafts[0].imageUrl, firstKind);
          if (res.drafts[0].videoUrl) setLiveVideoUrl(res.drafts[0].videoUrl, firstKind);
        }
        return `Prévia ao vivo gerada (${res.drafts.length} itens)! Edite links ou clique em "2. PUBLICAR AGORA NA LOJA".`;
      },
    },
  );

  const publishUniversalBatchAction = useAction(
    async (drafts: StudioDraftPayload[]) => {
      if (drafts.length === 0) throw new Error("Nenhum item na prévia para publicar.");
      const { data, error } = await (supabase.rpc as unknown as CreatorRpcFn)(
        "studio_create_batch",
        { _drafts: drafts },
      );
      if (error) throw actionError(error, "Falha ao publicar pacote na loja.");
      return data as { publishedCount?: number };
    },
    {
      refresh: ["creator-command", "studio", "shop", "me", "admin"],
      success: (res) => {
        const count = res?.publishedCount ?? universalPreview?.drafts.length ?? 0;
        setPublishedBannerMsg(
          `✅ ${count} item(ns) do tema "${universalPreview?.themeLabel ?? ""}" publicados nas lojas!`,
        );
        setUniversalPreview(null);
        return `🚀 ${count} item(ns) publicados agora na loja!`;
      },
    },
  );

  const publishSingleLiveItemAction = useAction(
    async (item: StudioItem) => {
      const draft: StudioDraftPayload = {
        kind: item.kind,
        name: item.name,
        shortText: item.shortText,
        subtitle: item.subtitle,
        innerColor: item.innerColor,
        innerCustomHex: item.innerCustomHex ?? null,
        borderColor: item.borderColor,
        borderCustomHex: item.borderCustomHex ?? null,
        imageUrl: item.imageUrl ?? null,
        videoUrl: item.videoUrl ?? null,
        internalIcon: item.internalIcon ?? null,
        internalEffect: item.internalEffect ?? null,
        autoAnimations: item.autoAnimations,
        effectConfig: item.effectConfig ?? null,
        themeName: item.themeName ?? null,
        nickTextStyle: item.nickTextStyle,
        nickLetterColors: item.nickLetterColors,
        destination: item.destination,
        priceCoins: item.priceCoins,
        maxStock: item.maxStock,
        maxStockExact: item.maxStockExact,
        priceCents: item.priceCents,
        paymentUrl: item.paymentUrl ?? null,
      };
      const { data, error } = await (supabase.rpc as unknown as CreatorRpcFn)(
        "studio_create_batch",
        { _drafts: [draft] },
      );
      if (error) throw actionError(error, "Falha ao publicar item na loja.");
      return data as { publishedCount?: number };
    },
    {
      refresh: ["creator-command", "studio", "shop", "me", "admin"],
      success: () => {
        setPublishedBannerMsg(
          `✅ Item "${creatorLivePreviewItem.name}" publicado com sucesso nas lojas!`,
        );
        return `🚀 Item "${creatorLivePreviewItem.name}" publicado agora na loja!`;
      },
    },
  );

  const deleteThemePackageAction = useAction(
    async (themeName: string) => {
      const { data, error } = await (supabase.rpc as unknown as CreatorRpcFn)(
        "studio_delete_batch",
        {
          _theme_name: themeName,
        },
      );
      if (error) throw actionError(error, "Não foi possível excluir o pacote inteiro.");
      return data as { deletedCount?: number };
    },
    {
      refresh: ["creator-command", "studio", "shop", "me", "admin"],
      success: (res) => `🗑️ Pacote inteiro excluído (${res?.deletedCount ?? 0} itens removidos)!`,
    },
  );

  const deleteShopItemAction = useAction(
    async (itemId: string) => {
      const { error } = await (supabase.rpc as unknown as CreatorRpcFn)(
        "creator_delete_shop_item",
        { _id: itemId },
      );
      if (error) throw actionError(error, "Não foi possível excluir o item da loja.");
    },
    {
      refresh: ["creator-command", "studio", "shop", "me", "admin"],
      success: () => "🗑️ Item excluído permanentemente da loja e do banco!",
    },
  );

  const massUpdateSlotsAction = useAction(
    async () => {
      const { data, error } = await (supabase.rpc as unknown as CreatorRpcFn)(
        "creator_mass_update_slots",
        {
          _filter_type: massFilterType,
          _filter_value: massFilterValue,
          _slot_num: massSlotNum,
          _banner: massBanner || null,
          _tag: massTag || null,
        },
      );
      if (error) throw actionError(error, "Falha na aplicação em massa.");
      return (data ?? {}) as Record<string, unknown>;
    },
    {
      refresh: ["creator-command", "militares"],
      success: (res: Record<string, unknown>) =>
        `${Number(res?.["updatedCount"] ?? 0)} militares atualizados com sucesso!`,
    },
  );

  const saveGlobalConfigAction = useAction(
    async (cfg: Record<string, unknown>) => {
      const { data, error } = await (supabase.rpc as unknown as CreatorRpcFn)(
        "creator_save_global_config",
        {
          _config: cfg,
        },
      );
      if (error) throw actionError(error, "Falha ao salvar configurações globais.");
      return data;
    },
    {
      refresh: ["me", "creator-command", "directory", "community-chat"],
      success: () => "Configurações globais salvas com sucesso!",
    },
  );

  const syncMapEventNowAction = useAction(
    async () => {
      const snapshot = await runMapEventSync({ data: { syncedByNick: me.profile.nick } });
      saveCachedMapEvent(snapshot);
      setManualEventTheme(snapshot.themeKey);
      try {
        await rpcCall("creator_save_map_event", { _snapshot: snapshot });
      } catch {
        // fallback já salvo no cache local
      }
      return snapshot;
    },
    {
      refresh: ["map-event", "creator-command", "militares", "community-chat"],
      success: (snap) =>
        `Mapa sincronizado: ${MAP_EVENT_THEMES[snap.themeKey].badgeEmoji} ${snap.eventTitle}`,
    },
  );

  const applyManualEventThemeAction = useAction(
    async (themeKey: MapEventThemeKey) => {
      const meta = MAP_EVENT_THEMES[themeKey];
      const snapshot = {
        ...mapEvent,
        themeKey,
        eventTitle: meta.eventTitle,
        eventSubtitle: meta.description,
        manualOverride: true,
        source: "manual" as const,
        syncedAt: new Date().toISOString(),
        syncedByNick: me.profile.nick,
      };
      saveCachedMapEvent(snapshot);
      try {
        await rpcCall("creator_save_map_event", { _snapshot: snapshot });
      } catch {
        // fallback já salvo no cache local
      }
      return snapshot;
    },
    {
      refresh: ["map-event", "creator-command", "militares", "community-chat"],
      success: (snap) =>
        `Tema do evento alterado para ${MAP_EVENT_THEMES[snap.themeKey].badgeEmoji} ${MAP_EVENT_THEMES[snap.themeKey].label}!`,
    },
  );

  async function handleDraftGalleryUpload(idx: number, file: File | undefined) {
    if (!file) return;
    try {
      const dataUrl = await compressImageFileToDataUrl(file);
      setUniversalPreview((prev) =>
        prev
          ? {
              ...prev,
              drafts: prev.drafts.map((d, i) => (i === idx ? { ...d, imageUrl: dataUrl } : d)),
            }
          : null,
      );
      toast.success(
        file.type === "image/gif"
          ? "GIF animado carregado na prévia!"
          : "Foto da galeria carregada na prévia!",
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao carregar imagem da galeria.");
    }
  }

  async function handleLiveGalleryUpload(file: File | undefined) {
    if (!file) return;
    setLiveUploadingImage(true);
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 640);
      setLiveImageUrl(dataUrl);
      toast.success(
        file.type === "image/gif"
          ? "GIF animado carregado na Prévia ao Vivo!"
          : "Foto carregada na Prévia ao Vivo com sucesso!",
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao carregar imagem.");
    } finally {
      setLiveUploadingImage(false);
    }
  }

  const runAutopilotAction = useAction(
    async () => {
      const { data, error } = await (supabase.rpc as unknown as CreatorRpcFn)(
        "creator_run_autopilot_cycle",
        {},
      );
      if (error) throw actionError(error, "Falha ao executar ciclo do piloto automático.");
      return data;
    },
    {
      refresh: ["creator-command"],
      success: () => "Ciclo do Piloto Automático executado com sucesso!",
    },
  );

  const exportBackupAction = useAction(
    async () => {
      const { data, error } = await (supabase.rpc as unknown as CreatorRpcFn)(
        "creator_export_backup",
        {},
      );
      if (error) throw actionError(error, "Falha ao exportar backup.");
      return data as string;
    },
    {
      refresh: [],
      success: (snapshot: string) => {
        setBackupJson(snapshot);
        setBackupOpen(true);
        return "Backup gerado com sucesso!";
      },
    },
  );

  const resetSystemAction = useAction(
    async (scope: "custom_only" | "full_wipe_keep_creator") => {
      const { data, error } = await (supabase.rpc as unknown as CreatorRpcFn)(
        "creator_reset_system",
        { _scope: scope },
      );
      if (error) throw actionError(error, "Falha no reset do sistema.");
      return data;
    },
    {
      refresh: ["me", "creator-command", "militares", "loja"],
      success: () => "Sistema resetado conforme escopo solicitado.",
    },
  );

  if (!me.isCreator) {
    return (
      <div className="mx-auto grid min-h-[70vh] w-full max-w-md place-items-center px-4">
        <div className="w-full rounded-2xl border border-destructive/50 bg-card p-8 text-center">
          <Lock className="mx-auto size-16 text-destructive" />
          <h1 className="mt-4 font-display text-3xl font-bold uppercase tracking-wide text-destructive">
            Acesso Restrito ao Creator
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Esta área e a Chave Mestra de Acesso Total são exclusivas para a conta do Creator (
            <strong className="text-primary">rip_zio850</strong> / ID{" "}
            <strong className="text-primary">5858801016</strong>).
          </p>
          <div className="mt-6 rounded-xl border border-border bg-background/50 p-4 text-left text-xs space-y-1">
            <p className="font-bold text-foreground">Sua Conta Atual:</p>
            <p className="text-muted-foreground">Nick: @{me.profile.nick}</p>
            <p className="text-muted-foreground">ID Roblox: {me.profile.roblox_id}</p>
            <p className="text-muted-foreground">Patente: {me.profile.rank}</p>
          </div>
          <Button
            className="mt-6 w-full font-bold"
            onClick={() => (window.location.href = "/painel")}
          >
            Retornar ao Painel Geral
          </Button>
        </div>
      </div>
    );
  }

  const profiles = cmdData?.fullProfiles ?? [];
  const customRanks = cmdData?.customRanks ?? [];
  const customDivisions = cmdData?.customDivisions ?? [];
  const globalCfg = cmdData?.globalConfig;
  const studioItems = studioData?.items ?? [];
  const deletedShopIds = new Set(shopData?.deletedShopIds ?? []);
  const activeLimitedBuiltins = LIMITED_SHOP_ITEMS.filter((it) => !deletedShopIds.has(it.id));
  const themePackages = Array.from(
    studioItems.reduce((acc, st) => {
      if (st.themeName) {
        const list = acc.get(st.themeName) ?? [];
        list.push(st);
        acc.set(st.themeName, list);
      }
      return acc;
    }, new Map<string, StudioItem[]>()),
  );

  const baseAutoAnimations = deriveAutoAnimations({
    kind: liveKind,
    innerColor: liveInnerColor,
    borderColor: liveBorderColor,
    hasImage: Boolean(sanitizeStudioImageUrl(liveImageUrl)),
    nickTextStyle: liveNickTextStyle,
  });
  const liveAutoAnimations = Array.from(new Set([...baseAutoAnimations, ...liveCustomAnims]));

  const liveStockBI = parseStockBigInt(universalMaxStock, 50n);
  const creatorLivePreviewItem: StudioItem = {
    id: "creator_studio_live_preview",
    kind: liveKind,
    name: universalPrompt.trim() || "Item Exclusivo Creator",
    shortText: universalPrompt.trim().slice(0, 16) || "EXCLUSIVO",
    subtitle: "Prévia Ao Vivo · Exclusivo Creator",
    innerColor: liveInnerColor,
    innerCustomHex: null,
    borderColor: liveBorderColor,
    borderCustomHex: null,
    imageUrl: sanitizeStudioImageUrl(liveImageUrl),
    videoUrl: sanitizeStudioVideoUrl(liveVideoUrl),
    internalIcon: liveInternalIcon,
    internalEffect: liveInternalEffect,
    themeName: universalPrompt.trim() || "Creator Exclusivo",
    nickTextStyle: liveNickTextStyle,
    nickLetterColors: ["#facc15", "#38bdf8", "#ef4444"],
    autoAnimations: liveAutoAnimations,
    effectConfig: liveEffectConfig ?? undefined,
    destination: universalDest,
    priceCoins: universalDest === "real_money" || universalDest === "inventory_creator" ? 0 : 500,
    maxStock: Math.max(1, bigCoinsToSafeNumber(liveStockBI)),
    maxStockExact: liveStockBI.toString(),
    priceCents: universalDest === "real_money" ? 1490 : 0,
    paymentUrl: null,
    vipProductId: null,
    rewardValue: universalPrompt.trim() || "creator_reward",
    protectedApproved: true,
    createdById: me.id,
    createdByNick: me.profile.nick,
    createdAt: new Date().toISOString(),
  };

  function toggleLiveAnim(anim: StudioAutoAnimEffect) {
    setLiveCustomAnims((prev) => {
      const next = prev.includes(anim) ? prev.filter((a) => a !== anim) : [...prev, anim];
      if (anim === "swing_oscillate") {
        setLiveEffectConfig((cfg) => ({
          ...(cfg ?? {}),
          swingEnabled: next.includes("swing_oscillate"),
        }));
      }
      if (anim === "sandevistan_trail") {
        setLiveEffectConfig((cfg) => ({
          ...(cfg ?? {}),
          sandevistanEnabled: next.includes("sandevistan_trail"),
        }));
      }
      return next;
    });
  }

  function handleApplyCreatorAiEffects(payload: AppliedStudioEffectsPayload) {
    setLiveCustomAnims(payload.autoAnimations);
    setLiveInternalEffect(payload.internalEffect);
    setLiveEffectConfig(payload.effectConfig);
    if (payload.innerColor) setLiveInnerColor(payload.innerColor);
    if (payload.borderColor) setLiveBorderColor(payload.borderColor);
    if (payload.nickTextStyle) setLiveNickTextStyle(payload.nickTextStyle);
    if (payload.internalIcon) setLiveInternalIcon(payload.internalIcon);
    toast.success(`✨ ${payload.label ?? "Efeitos em camadas"} aplicados na Prévia ao Vivo!`);
  }

  function handleApplyCreatorAiEffectsToPackage(payload: AppliedStudioEffectsPayload) {
    handleApplyCreatorAiEffects(payload);
    setUniversalPreview((prev) =>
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

  function triggerCoinRain() {
    const reward = 250 + Math.floor(Math.random() * 500);
    const evId = `coin_rain_${Date.now()}`;
    publishFlashEvent({
      id: evId,
      kind: "coin_rain",
      title: "Chuva de Emperor Coins do Creator!",
      prompt: `@${me.profile.nick} liberou uma chuva relâmpago de +${reward} Emperor Coins no chat da comunidade!`,
      rewardCoins: reward,
      createdByNick: me.profile.nick,
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
    });
    triggerBotInteractionsForMessage({
      senderNick: me.profile.nick,
      messageText: `CHUVA DE MOEDAS (+${reward} Emperor Coins)`,
      replyCount: 4,
      isMegaphone: true,
    });
    void queryClient.invalidateQueries({ queryKey: ["community-chat"] });
    pushLiveNotification({
      kind: "event",
      title: "🪙 Chuva de Moedas Ativada!",
      message: `Evento relâmpago (+${reward} coins) publicado na aba Comunidade.`,
      showToast: true,
    });
  }

  function triggerMilitaryQuiz() {
    const questions = [
      {
        prompt: "Qual é o ID oficial do grupo EB Exército Do Emperador no Roblox?",
        options: ["739314350", "5950655344", "17388495447"],
        correctOption: "739314350",
        reward: 450,
      },
      {
        prompt: "Qual é a patente máxima que um militar simulado pode alcançar?",
        options: ["Major", "Marechal", "Creator"],
        correctOption: "Major",
        reward: 400,
      },
      {
        prompt: "Qual é o Universe ID oficial do mapa EB Exército Do Emperador [s10]?",
        options: ["5950655344", "5858801016", "739314350"],
        correctOption: "5950655344",
        reward: 500,
      },
    ];
    const q = questions[Math.floor(Math.random() * questions.length)]!;
    publishFlashEvent({
      id: `quiz_${Date.now()}`,
      kind: "military_quiz",
      title: "Quiz Militar Relâmpago!",
      prompt: q.prompt,
      options: q.options,
      correctOption: q.correctOption,
      rewardCoins: q.reward,
      createdByNick: me.profile.nick,
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
    });
    triggerBotInteractionsForMessage({
      senderNick: me.profile.nick,
      messageText: `QUIZ MILITAR (+${q.reward} Coins): ${q.prompt}`,
      replyCount: 4,
      isMegaphone: true,
    });
    void queryClient.invalidateQueries({ queryKey: ["community-chat"] });
    pushLiveNotification({
      kind: "event",
      title: "🎯 Quiz Militar Automático Ativo!",
      message: `Pergunta premiada (+${q.reward} coins) enviada para a aba Comunidade.`,
      showToast: true,
    });
  }

  return (
    <div className="space-y-6 pb-12">
      {/* Top Header Banner */}
      <div className="relative overflow-hidden rounded-2xl border border-primary/60 bg-gradient-to-r from-primary/20 via-background to-amber-500/15 p-6">
        <div className="absolute top-0 right-0 p-8 opacity-15 pointer-events-none">
          <Crown className="size-48 text-primary" />
        </div>
        <div className="relative z-10 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/40 bg-primary/20 px-3 py-1 text-xs font-bold uppercase tracking-wider text-primary">
              <Crown className="size-4 text-amber-400" /> Painel Supremo do Creator · Acesso
              Absoluto
            </div>
            <h1 className="mt-2 font-display text-3xl md:text-4xl font-extrabold uppercase tracking-wide text-foreground">
              Central de Comando do Creator
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Controle soberano, gerador de moedas infinitas, construtor de IA e gerenciamento
              global em tempo real.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <Button
              variant="outline"
              size="sm"
              onClick={() => exportBackupAction.mutate(undefined)}
              className="border-primary/40"
            >
              <Download className="size-4 mr-1.5 text-primary" /> Exportar Backup JSON
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={() => {
                if (
                  window.confirm("Deseja realmente limpar todos os itens customizados do sistema?")
                ) {
                  resetSystemAction.mutate("custom_only");
                }
              }}
            >
              <RotateCcw className="size-4 mr-1.5" /> Reset Customizado
            </Button>
          </div>
        </div>
      </div>

      {/* Tabs Navigation */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <TabsList className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 h-auto gap-2 bg-transparent p-0">
          <TabsTrigger
            value="geral"
            className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground border border-border bg-card py-2.5 text-xs font-bold uppercase"
          >
            <Zap className="size-3.5 mr-1.5" /> Geral &amp; Deus
          </TabsTrigger>
          <TabsTrigger
            value="moedas"
            className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground border border-border bg-card py-2.5 text-xs font-bold uppercase"
          >
            <Coins className="size-3.5 mr-1.5" /> Moedas ∞
          </TabsTrigger>
          <TabsTrigger
            value="patentes"
            className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground border border-border bg-card py-2.5 text-xs font-bold uppercase"
          >
            <Award className="size-3.5 mr-1.5" /> Patentes &amp; Div
          </TabsTrigger>
          <TabsTrigger
            value="estudio"
            className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground border border-border bg-card py-2.5 text-xs font-bold uppercase"
          >
            <Bot className="size-3.5 mr-1.5" /> Estúdio &amp; IA
          </TabsTrigger>
          <TabsTrigger
            value="slots"
            className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground border border-border bg-card py-2.5 text-xs font-bold uppercase"
          >
            <Layers className="size-3.5 mr-1.5" /> Slots Globais
          </TabsTrigger>
          <TabsTrigger
            value="admin"
            className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground border border-border bg-card py-2.5 text-xs font-bold uppercase"
          >
            <ShieldAlert className="size-3.5 mr-1.5" /> Admin Completo
          </TabsTrigger>
          <TabsTrigger
            value="configs"
            className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground border border-border bg-card py-2.5 text-xs font-bold uppercase"
          >
            <Globe className="size-3.5 mr-1.5" /> Configurações
          </TabsTrigger>
          <TabsTrigger
            value="mecanico"
            className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground border border-border bg-card py-2.5 text-xs font-bold uppercase"
          >
            <Wrench className="size-3.5 mr-1.5" /> Mecânico
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: COMANDO GERAL */}
        <TabsContent value="geral" className="space-y-6">
          {activeTab === "geral" ? (
            <>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                <div className="rounded-2xl border border-primary/40 bg-card p-6 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      Status do God Mode
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-green-500/20 px-2.5 py-0.5 text-xs font-bold text-green-400">
                      <CheckCircle2 className="size-3.5" /> Ativo &amp; Imune
                    </span>
                  </div>
                  <h2 className="font-display text-xl font-bold">Bypass Universal</h2>
                  <p className="text-xs text-muted-foreground">
                    Zero custos em lojas, compras gratuitas de limitados, giros infinitos na roleta,
                    acesso ilimitado a todos os slots (1..10) e equipamentos exclusivos prismáticos
                    ativados.
                  </p>
                </div>

                <div className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      Identificação Mestra
                    </span>
                    <Crown className="size-5 text-amber-400" />
                  </div>
                  <h2 className="flex items-center gap-2 font-display text-xl font-bold">
                    <span>rip_zio850</span>
                    <CreatorVerifiedBadge />
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    UID Roblox: <strong className="text-foreground">5858801016</strong>
                    <br />
                    Grupo Principal: <strong className="text-foreground">739314350</strong>
                    <br />
                    Privilégio: <span className="text-amber-400 font-bold">Creator Absoluto</span>
                  </p>
                </div>

                <div className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      Atalhos Rápidos
                    </span>
                    <Zap className="size-5 text-primary" />
                  </div>
                  <h2 className="font-display text-xl font-bold">Ações Instantâneas</h2>
                  <div className="flex flex-col gap-2">
                    <Button
                      size="sm"
                      className="w-full justify-start font-bold"
                      onClick={() => setActiveTab("moedas")}
                    >
                      <Coins className="size-4 mr-2 text-amber-400" /> Injetar Moedas em Qualquer
                      Jogador
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="w-full justify-start font-bold"
                      onClick={() => setActiveTab("estudio")}
                    >
                      <Bot className="size-4 mr-2 text-primary" /> Gerar Conteúdo com IA Universal
                    </Button>
                  </div>
                </div>
              </div>

              {/* Eventos Relâmpago: Chuva de Moedas & Quiz Militar */}
              <div className="rounded-2xl border border-amber-500/45 bg-gradient-to-r from-amber-500/15 via-card to-primary/10 p-6 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-xl font-bold flex items-center gap-2 text-amber-300">
                      <Zap className="size-5 text-amber-400" /> Eventos Relâmpago do Creator (Chat
                      ao Vivo)
                    </h2>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Dispare uma Chuva de Moedas ou Quiz Militar instantâneo no Chat da Comunidade
                      com reação automática da tropa.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      onClick={triggerCoinRain}
                      className="btn-glow gap-1.5 font-bold"
                    >
                      <Coins className="size-4 text-amber-300" /> Chuva de Moedas
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={triggerMilitaryQuiz}
                      className="gap-1.5 font-bold"
                    >
                      <HelpCircle className="size-4 text-primary" /> Quiz Militar Automático
                    </Button>
                  </div>
                </div>
              </div>

              {/* Megafone do Creator / Anúncio Global em Tempo Real */}
              <div className="rounded-2xl border border-primary/50 bg-card p-6 shadow-sm space-y-4">
                <h2 className="font-display text-xl font-bold flex items-center gap-2">
                  <Megaphone className="size-5 text-primary" /> Megafone do Creator · Anúncio Global
                  em Tempo Real
                </h2>
                <p className="text-xs text-muted-foreground">
                  Dispara um alerta dourado no topo da tela para todos os militares e gera 4
                  respostas imediatas da tropa no Chat.
                </p>
                <BroadcastAnnouncementForm senderNick={me.profile.nick} />
              </div>
            </>
          ) : null}
        </TabsContent>

        {/* TAB 2: MOEDAS INFINITAS */}
        <TabsContent value="moedas" className="space-y-6">
          {activeTab === "moedas" ? (
            <div className="rounded-2xl border border-amber-500/40 bg-card p-6 space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-display text-2xl font-bold flex items-center gap-2">
                    <Coins className="size-6 text-amber-400" /> Gerenciador Supremo de Moedas
                    (BigInt / Valores Infinitos)
                  </h2>
                  <p className="text-xs text-muted-foreground mt-1">
                    Adicione, defina ou remova Emperor Coins para qualquer militar sem limite
                    numérico nem erro de estouro (suporta valores gigantes como{" "}
                    <code className="text-amber-300">100000000000000000000000000OQ</code>).
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Selecionar Militar por Nick
                  </label>
                  <div className="flex gap-2">
                    <Input
                      placeholder="Digite o nick exato (ex: CmdSilva)"
                      value={targetQuery}
                      onChange={(e) => {
                        setTargetQuery(e.target.value);
                        const found = profiles.find(
                          (p) => p.nick.toLowerCase() === e.target.value.toLowerCase(),
                        );
                        if (found) setSelectedProfileId(found.id);
                      }}
                    />
                    <select
                      className="rounded-lg border border-border bg-background px-3 py-2 text-xs font-semibold"
                      value={selectedProfileId}
                      onChange={(e) => {
                        setSelectedProfileId(e.target.value);
                        const found = profiles.find((p) => p.id === e.target.value);
                        if (found) setTargetQuery(found.nick);
                      }}
                    >
                      <option value="">-- Ou escolha na lista --</option>
                      {profiles.map((p) => (
                        <option key={p.id} value={p.id}>
                          @{p.nick} ({p.rank})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-2">
                    <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      Modo de Operação
                    </label>
                    <select
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs font-bold"
                      value={coinMode}
                      onChange={(e) => setCoinMode(e.target.value as "add" | "set" | "remove")}
                    >
                      <option value="add">Adicionar (+)</option>
                      <option value="set">Definir Saldo (=)</option>
                      <option value="remove">Remover (-)</option>
                    </select>
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      Predefinições Rápidas
                    </label>
                    <select
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs font-bold"
                      onChange={(e) => {
                        if (e.target.value) setCoinAmountInput(e.target.value);
                      }}
                    >
                      <option value="">Escolher atalho...</option>
                      <option value="1000000">+1M Coins</option>
                      <option value="1000000000">+1B Coins</option>
                      <option value="1000000000000">+1T Coins</option>
                      <option value="100000000000000000000000000000">+100OQ Infinito</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Valor Exato em Emperor Coins (BigInt / String)
                </label>
                <Input
                  placeholder="Ex: 500000000000000000000000000OQ ou 1000000"
                  value={coinAmountInput}
                  onChange={(e) => setCoinAmountInput(e.target.value)}
                  className="font-mono text-sm font-bold text-amber-400"
                />
                <p className="text-[0.7rem] text-muted-foreground">
                  Visualização formatada:{" "}
                  <span className="font-bold text-foreground">
                    {formatBigCoinsFull(parseBigCoinInput(coinAmountInput) ?? 0n)}
                  </span>
                </p>
              </div>

              <Button
                className="btn-glow w-full font-bold uppercase tracking-wider"
                disabled={manageCoinsAction.isPending || (!selectedProfileId && !targetQuery)}
                onClick={() => manageCoinsAction.mutate(undefined)}
              >
                <Coins className="size-4 mr-2" />{" "}
                {manageCoinsAction.isPending
                  ? "Processando..."
                  : "Executar Transação Suprema de Moedas"}
              </Button>
            </div>
          ) : null}
        </TabsContent>

        {/* TAB 3: PATENTES E DIVISÕES */}
        <TabsContent value="patentes" className="space-y-6">
          {activeTab === "patentes" ? (
            <>
              <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                  <div>
                    <h2 className="font-display text-2xl font-bold flex items-center gap-2">
                      <Award className="size-6 text-primary" /> Gerador Automático de Patentes e
                      Divisões (IA)
                    </h2>
                    <p className="text-xs text-muted-foreground mt-1">
                      Analise o Grupo Roblox <strong className="text-foreground">739314350</strong>{" "}
                      ou crie uma nova estrutura tática em segundos.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex items-center gap-1 rounded-lg border border-border bg-background p-0.5">
                      <Button
                        type="button"
                        size="sm"
                        variant={aiReasoningMode === "fast" ? "default" : "ghost"}
                        className="h-7 px-2 text-xs"
                        onClick={() => setAiReasoningMode("fast")}
                      >
                        <Zap className="size-3.5" /> Rápido
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={aiReasoningMode === "balanced" ? "default" : "ghost"}
                        className="h-7 px-2 text-xs"
                        onClick={() => setAiReasoningMode("balanced")}
                      >
                        <Brain className="size-3.5" /> Balanceado
                      </Button>
                    </div>
                    <Button
                      className="btn-glow font-bold"
                      disabled={generateStructureAction.isPending}
                      onClick={() => {
                        generateStructureAction.mutate(undefined, {
                          onSuccess: (res) => {
                            if (res.ranks && res.divisions) {
                              applyAiStructureAction.mutate({
                                ranks: res.ranks as unknown as Array<Record<string, unknown>>,
                                divisions: res.divisions as unknown as Array<
                                  Record<string, unknown>
                                >,
                              });
                            }
                          },
                        });
                      }}
                    >
                      <Sparkles className="size-4 mr-2" />{" "}
                      {generateStructureAction.isPending
                        ? "Gerando..."
                        : "Gerar e Aplicar no Automático"}
                    </Button>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Diretriz ou Prompt para a IA
                  </label>
                  <Input
                    value={aiStructurePrompt}
                    onChange={(e) => setAiStructurePrompt(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4">
                  <h3 className="font-display text-lg font-bold flex items-center gap-2">
                    <Award className="size-5 text-primary" /> Patentes Cadastradas (
                    {customRanks.length})
                  </h3>
                  <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                    {customRanks.map((r: Record<string, unknown>) => (
                      <div
                        key={String(r["id"])}
                        className="flex items-center justify-between rounded-xl border border-border bg-background p-3 text-xs"
                      >
                        <div>
                          <p
                            className="font-bold text-foreground"
                            style={{ color: String(r["colorHex"] ?? "") }}
                          >
                            {String(r["name"] ?? "")}{" "}
                            <span className="text-muted-foreground">
                              ({String(r["short"] ?? "")})
                            </span>
                          </p>
                          <p className="text-[0.7rem] text-muted-foreground">
                            Nível {Number(r["level"] ?? 1)} · {String(r["group"] ?? "")}
                          </p>
                        </div>
                        <Button
                          variant="destructive"
                          size="sm"
                          disabled={deleteRankAction.isPending}
                          onClick={() => {
                            if (window.confirm(`Excluir patente ${String(r["name"])}?`)) {
                              deleteRankAction.mutate(String(r["id"]));
                            }
                          }}
                        >
                          <Trash2 className="size-3.5 mr-1" /> Excluir
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4">
                  <h3 className="font-display text-lg font-bold flex items-center gap-2">
                    <Palette className="size-5 text-primary" /> Divisões Cadastradas (
                    {customDivisions.length})
                  </h3>
                  <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                    {customDivisions.map((d: Record<string, unknown>) => (
                      <div
                        key={String(d["id"])}
                        className="flex items-center justify-between rounded-xl border border-border bg-background p-3 text-xs"
                      >
                        <div>
                          <p
                            className="font-bold text-foreground"
                            style={{ color: String(d["colorHex"] ?? "") }}
                          >
                            {String(d["name"] ?? "")}{" "}
                            <span className="text-muted-foreground">
                              [{String(d["code"] ?? "")}]
                            </span>
                          </p>
                          <p className="text-[0.7rem] text-muted-foreground">
                            {String(d["description"] ?? "")}
                          </p>
                        </div>
                        <Button
                          variant="destructive"
                          size="sm"
                          disabled={deleteDivisionAction.isPending}
                          onClick={() => {
                            if (window.confirm(`Excluir divisão ${String(d["code"])}?`)) {
                              deleteDivisionAction.mutate(String(d["id"]));
                            }
                          }}
                        >
                          <Trash2 className="size-3.5 mr-1" /> Excluir
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </>
          ) : null}
        </TabsContent>

        {/* TAB 4: ESTÚDIO & IA UNIVERSAL (PRÉVIA AO VIVO EM 2 ETAPAS + GESTÃO DE EXCLUSÃO) */}
        <TabsContent value="estudio" className="space-y-6">
          {activeTab === "estudio" ? (
            <>
              <div className="rounded-2xl border border-primary/50 bg-card p-6 space-y-5">
                <div className="flex items-center gap-3">
                  <div className="rounded-xl bg-primary/20 p-3 text-primary">
                    <Globe className="size-6" />
                  </div>
                  <div>
                    <h2 className="font-display text-2xl font-bold">
                      Estúdio IA Universal · Pesquisa Real &amp; Prévia ao Vivo
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      A IA busca imagens reais no Google/Pinterest e vídeos no YouTube para montar
                      uma Prévia ao Vivo editável antes de publicar nas lojas (estoque até
                      100000000000000000+).
                    </p>
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="space-y-2">
                    <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      O que você quer criar? (Qualquer tema)
                    </label>
                    <Input
                      placeholder="Ex: David Martinez Sandevistan, Capivara de Lava, Galáxia Quântica..."
                      value={universalPrompt}
                      onChange={(e) => setUniversalPrompt(e.target.value)}
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                        Destino de Publicação
                      </label>
                      <select
                        className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs font-bold"
                        value={universalDest}
                        onChange={(e) =>
                          setUniversalDest(
                            e.target.value as
                              | "coin_shop"
                              | "limited_shop"
                              | "real_money"
                              | "all_shops"
                              | "inventory_creator",
                          )
                        }
                      >
                        <option value="limited_shop">
                          Loja de Limitados (Estoque Ilimitado 1 a 100000000000000000+)
                        </option>
                        <option value="coin_shop">Loja de Moedas</option>
                        <option value="real_money">Loja de Eventos / Pix</option>
                        <option value="all_shops">Todas as Lojas</option>
                        <option value="inventory_creator">Inventário Exclusivo do Creator</option>
                      </select>
                    </div>
                    <div className="space-y-2">
                      <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                        Estoque Máximo (BigInt Sem Limite)
                      </label>
                      <Input
                        inputMode="numeric"
                        placeholder="Ex: 50 ou 100000000000000000"
                        value={universalMaxStock}
                        onChange={(e) => setUniversalMaxStock(e.target.value.replace(/[^\d]/g, ""))}
                      />
                      <p className="text-[0.68rem] text-muted-foreground">
                        Exibição na loja:{" "}
                        <strong className="text-primary">
                          {formatStockDisplay(parseStockBigInt(universalMaxStock, 50n))} un.
                        </strong>
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      Modo de Raciocínio da IA
                    </span>
                    <div className="inline-flex items-center gap-1 rounded-lg border border-border bg-background p-0.5">
                      <Button
                        type="button"
                        size="sm"
                        variant={aiReasoningMode === "fast" ? "default" : "ghost"}
                        className="h-7 px-2.5 text-xs font-semibold"
                        onClick={() => setAiReasoningMode("fast")}
                      >
                        <Zap className="size-3.5" /> Raciocínio Rápido (Baixa Latência)
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={aiReasoningMode === "balanced" ? "default" : "ghost"}
                        className="h-7 px-2.5 text-xs font-semibold"
                        onClick={() => setAiReasoningMode("balanced")}
                      >
                        <Brain className="size-3.5" /> Balanceado
                      </Button>
                    </div>
                  </div>

                  <Button
                    className="btn-glow w-full font-bold uppercase tracking-wider py-6"
                    disabled={generateUniversalAction.isPending}
                    onClick={() => generateUniversalAction.mutate(undefined)}
                  >
                    <Eye className="size-5 mr-2" />
                    {generateUniversalAction.isPending
                      ? "Buscando Referências Reais e Montando Prévia..."
                      : "1. GERAR PRÉVIA AO VIVO"}
                  </Button>
                </div>

                {publishedBannerMsg && (
                  <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-xs font-bold text-emerald-300 flex items-center gap-2">
                    <CheckCircle2 className="size-4 shrink-0" />
                    <span>{publishedBannerMsg}</span>
                  </div>
                )}

                {/* CAIXA GRANDE DE PRÉVIA AO VIVO COMPLETA (ESPELHADA DO CONSTRUTOR) */}
                <section className="space-y-4 rounded-2xl border-2 border-primary/65 bg-card p-5 shadow-xl">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 pb-3">
                    <h3 className="flex items-center gap-2 font-display text-lg font-bold uppercase tracking-wide text-primary">
                      <Sparkles className="size-5" /> Prévia ao Vivo + Animações Automáticas
                    </h3>
                    <div className="flex flex-wrap gap-1.5">
                      {(Object.keys(STUDIO_AUTO_ANIM_LABELS) as StudioAutoAnimEffect[]).map(
                        (anim) => {
                          const active = liveAutoAnimations.includes(anim);
                          return (
                            <button
                              key={anim}
                              type="button"
                              onClick={() => toggleLiveAnim(anim)}
                              className={`rounded border px-2 py-0.5 text-[0.68rem] font-semibold transition-colors ${
                                active
                                  ? "border-primary/70 bg-primary/20 text-primary"
                                  : "border-border bg-background/60 text-muted-foreground hover:text-foreground"
                              }`}
                            >
                              ✦ {STUDIO_AUTO_ANIM_LABELS[anim]}
                            </button>
                          );
                        },
                      )}
                    </div>
                  </div>

                  {liveKind === "banner" ? (
                    <ProfileBanner
                      bannerId={null}
                      studioOverride={creatorLivePreviewItem}
                      previewLabel="EXCLUSIVO CREATOR / Prévia Ao Vivo"
                    />
                  ) : liveKind === "frame" ? (
                    <div className="flex items-center gap-4 rounded-xl border border-border/80 bg-background/70 p-4">
                      <MemberAvatar
                        robloxId={me.profile.roblox_id}
                        frame={null}
                        studioFrameOverride={creatorLivePreviewItem}
                        className="size-24"
                      />
                      <div className="min-w-0">
                        <p className="font-display text-lg font-bold uppercase tracking-wide text-foreground">
                          {creatorLivePreviewItem.name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Moldura animada exclusiva do Creator com mídia independente e efeito de
                          borda.
                        </p>
                      </div>
                    </div>
                  ) : liveKind === "tag" ? (
                    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border/80 bg-background/70 p-4">
                      <TagBadge tag={null} studioTagOverride={creatorLivePreviewItem} />
                      <span className="inline-flex items-center gap-1 text-sm font-bold text-foreground">
                        @rip_zio850 <CreatorVerifiedBadge compact />
                      </span>
                    </div>
                  ) : liveKind === "division" ? (
                    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border/80 bg-background/70 p-4">
                      <DivisionBadge
                        code={null}
                        studioOverride={creatorLivePreviewItem}
                        showFullName
                      />
                      <DivisionBadge code={null} studioOverride={creatorLivePreviewItem} />
                    </div>
                  ) : liveKind === "rank" ? (
                    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border/80 bg-background/70 p-4">
                      <StudioRankChip
                        rank={creatorLivePreviewItem.name}
                        studioOverride={creatorLivePreviewItem}
                      />
                      <span className="text-xs text-muted-foreground">
                        Patente personalizada com mídia e brilho independentes.
                      </span>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-border/80 bg-background/70 p-4">
                      <p className="text-[0.68rem] uppercase tracking-wider text-muted-foreground">
                        Prévia do Nick Animado
                      </p>
                      <p className="mt-1 font-display text-2xl font-bold tracking-wide">
                        <NickDisplay
                          name="rip_zio850"
                          studioEffectOverride={creatorLivePreviewItem}
                          showCreatorBadge
                        />
                      </p>
                    </div>
                  )}

                  <div className="grid gap-3 pt-2 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label htmlFor="creator-live-img-url" className="text-xs font-semibold">
                        Imagem / GIF de {STUDIO_KIND_LABELS[liveKind]} (Galeria ou Link)
                      </Label>
                      <div className="flex items-center gap-1.5">
                        <Input
                          id="creator-live-img-url"
                          value={liveImageUrl}
                          onChange={(e) => setLiveImageUrl(e.target.value)}
                          placeholder="https://... (.jpg, .png, .gif, pinimg)"
                          className="min-h-10 flex-1 text-xs"
                        />
                        <label className="inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-md border border-primary/50 bg-primary/15 px-3 text-xs font-bold text-primary hover:bg-primary/25">
                          <ImagePlus className="size-3.5" />
                          {liveUploadingImage ? "..." : "Galeria / GIF"}
                          <input
                            type="file"
                            accept="image/*"
                            className="sr-only"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              e.target.value = "";
                              void handleLiveGalleryUpload(f);
                            }}
                          />
                        </label>
                      </div>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="creator-live-vid-url" className="text-xs font-semibold">
                        Vídeo de {STUDIO_KIND_LABELS[liveKind]} (YouTube / Shorts / MP4)
                      </Label>
                      <Input
                        id="creator-live-vid-url"
                        value={liveVideoUrl}
                        onChange={(e) => setLiveVideoUrl(e.target.value)}
                        placeholder="https://youtube.com/watch?v=... ou /shorts/... ou .mp4"
                        className="min-h-10 text-xs"
                      />
                    </div>
                  </div>

                  <Suspense fallback={<TabSkeleton rows={1} />}>
                    <LazyStudioAiEffectsChat
                      targetKind={liveKind}
                      currentAutoAnimations={liveAutoAnimations}
                      currentInternalEffect={liveInternalEffect}
                      currentEffectConfig={liveEffectConfig}
                      onApplyEffect={handleApplyCreatorAiEffects}
                      packageDraftCount={universalPreview?.drafts.length ?? 0}
                      onApplyToWholePackage={handleApplyCreatorAiEffectsToPackage}
                    />
                  </Suspense>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border/70">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(["banner", "frame", "nick_effect", "rank", "division", "tag"] as const).map(
                        (k) => (
                          <Button
                            key={k}
                            type="button"
                            size="sm"
                            variant={liveKind === k ? "default" : "outline"}
                            className="h-8 text-xs font-bold"
                            onClick={() => setLiveKind(k)}
                          >
                            {STUDIO_KIND_LABELS[k]}
                          </Button>
                        ),
                      )}
                    </div>
                    <Button
                      type="button"
                      className="btn-glow min-h-11 font-bold uppercase tracking-wide"
                      disabled={publishSingleLiveItemAction.isPending}
                      onClick={() => publishSingleLiveItemAction.mutate(creatorLivePreviewItem)}
                    >
                      <CheckCircle2 className="size-4 mr-1.5" />
                      {publishSingleLiveItemAction.isPending
                        ? "Publicando..."
                        : "2. PUBLICAR AGORA NA LOJA"}
                    </Button>
                  </div>
                </section>

                {/* PACOTE GERADO PELA IA / PESQUISA UNIVERSAL */}
                {universalPreview && (
                  <div className="mt-6 rounded-2xl border-2 border-primary/70 bg-background/90 p-5 space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
                      <div>
                        <p className="font-display text-xl font-bold uppercase tracking-wide text-primary flex items-center gap-2">
                          <Sparkles className="size-5" /> Prévia ao Vivo ·{" "}
                          {universalPreview.themeLabel}
                        </p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {universalPreview.summary} · Modelo: {universalPreview.modelUsed}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setUniversalPreview(null)}
                        >
                          <X className="size-3.5 mr-1" /> Descartar Prévia
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          className="btn-glow font-bold"
                          disabled={
                            publishUniversalBatchAction.isPending ||
                            universalPreview.drafts.length === 0
                          }
                          onClick={() =>
                            publishUniversalBatchAction.mutate(universalPreview.drafts)
                          }
                        >
                          <CheckCircle2 className="size-4 mr-1.5" />
                          {publishUniversalBatchAction.isPending
                            ? "Publicando na Loja..."
                            : "2. PUBLICAR AGORA NA LOJA"}
                        </Button>
                      </div>
                    </div>

                    <div className="grid gap-4 md:grid-cols-2">
                      {universalPreview.drafts.map((draft, idx) => {
                        const previewItem: StudioItem = {
                          id: `creator_prev_${idx}`,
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
                          protectedApproved: true,
                          createdById: me.id,
                          createdByNick: me.profile.nick,
                          createdAt: new Date().toISOString(),
                        };

                        return (
                          <div
                            key={`${draft.name}-${idx}`}
                            className="rounded-xl border border-border bg-card p-4 space-y-3"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="truncate font-display text-base font-bold uppercase text-foreground">
                                  {draft.name}
                                </p>
                                <p className="text-[0.7rem] text-muted-foreground">
                                  {STUDIO_KIND_LABELS[draft.kind]} ·{" "}
                                  {STUDIO_DESTINATION_LABELS[draft.destination]} ·{" "}
                                  {draft.destination === "limited_shop"
                                    ? `Estoque: ${formatStockDisplay(draft.maxStockExact ?? draft.maxStock)} un.`
                                    : `${formatCompactCoins(draft.priceCoins)} coins`}
                                </p>
                              </div>
                              <Button
                                type="button"
                                size="sm"
                                variant="destructive"
                                onClick={() =>
                                  setUniversalPreview((prev) =>
                                    prev
                                      ? {
                                          ...prev,
                                          drafts: prev.drafts.filter((_, i) => i !== idx),
                                        }
                                      : null,
                                  )
                                }
                              >
                                <Trash2 className="size-3.5 mr-1" /> Excluir
                              </Button>
                            </div>

                            {draft.kind === "banner" ? (
                              <ProfileBanner
                                bannerId={null}
                                studioOverride={previewItem}
                                previewLabel="Prévia Ao Vivo"
                              />
                            ) : draft.kind === "frame" ? (
                              <div className="flex items-center gap-3 rounded-lg border border-border bg-background/60 p-3">
                                <MemberAvatar
                                  robloxId={me.profile.roblox_id}
                                  frame={null}
                                  studioFrameOverride={previewItem}
                                  className="size-22"
                                />
                                <span className="text-xs text-muted-foreground">
                                  {draft.subtitle}
                                </span>
                              </div>
                            ) : draft.kind === "tag" ? (
                              <div className="flex items-center gap-2 rounded-lg border border-border bg-background/60 p-3">
                                <TagBadge tag={null} studioTagOverride={previewItem} />
                                <span className="inline-flex items-center gap-1 text-xs font-bold">
                                  @rip_zio850 <CreatorVerifiedBadge compact />
                                </span>
                              </div>
                            ) : draft.kind === "nick_effect" ? (
                              <div className="rounded-lg border border-border bg-background/60 p-3 font-display text-xl font-bold">
                                <NickDisplay
                                  name="rip_zio850"
                                  studioEffectOverride={previewItem}
                                  showCreatorBadge
                                />
                              </div>
                            ) : draft.kind === "division" ? (
                              <div className="rounded-lg border border-border bg-background/60 p-3">
                                <DivisionBadge
                                  code={null}
                                  studioOverride={previewItem}
                                  showFullName
                                />
                              </div>
                            ) : (
                              <div className="rounded-lg border border-border bg-background/60 p-3">
                                <StudioRankChip rank={draft.name} studioOverride={previewItem} />
                              </div>
                            )}

                            <div className="grid gap-2 pt-1">
                              <div className="flex items-center gap-2">
                                <Input
                                  value={draft.imageUrl ?? ""}
                                  onChange={(e) =>
                                    setUniversalPreview((prev) =>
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
                                  placeholder="Colar URL de Imagem/GIF Real ou usar Galeria"
                                  className="h-9 flex-1 text-xs"
                                />
                                <label className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1 rounded-md border border-primary/40 bg-primary/15 px-2.5 text-xs font-bold text-primary hover:bg-primary/25">
                                  <ImagePlus className="size-3.5" /> Galeria / GIF
                                  <input
                                    type="file"
                                    accept="image/*"
                                    className="sr-only"
                                    onChange={(e) => {
                                      const f = e.target.files?.[0];
                                      e.target.value = "";
                                      void handleDraftGalleryUpload(idx, f);
                                    }}
                                  />
                                </label>
                              </div>
                              <Input
                                value={draft.videoUrl ?? ""}
                                onChange={(e) =>
                                  setUniversalPreview((prev) =>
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
                                placeholder="Link YouTube / Shorts (https://youtube.com/shorts/...)"
                                className="h-9 text-xs"
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {universalPreview.searchSources.some((s) =>
                      /^https?:\/\//i.test(s?.uri ?? ""),
                    ) && (
                      <div className="text-[0.7rem] text-muted-foreground space-y-1 pt-2 border-t border-border">
                        <p className="font-bold text-primary">Fontes Reais da Pesquisa Google:</p>
                        {universalPreview.searchSources
                          .filter((s) => /^https?:\/\//i.test(s?.uri ?? ""))
                          .map((s, i) => (
                            <a
                              key={i}
                              href={s.uri}
                              target="_blank"
                              rel="noreferrer"
                              className="block truncate text-primary hover:underline"
                            >
                              🔗 {s.title || s.uri}
                            </a>
                          ))}
                      </div>
                    )}

                    <Button
                      type="button"
                      className="btn-glow w-full font-bold uppercase tracking-wider py-5"
                      disabled={
                        publishUniversalBatchAction.isPending ||
                        universalPreview.drafts.length === 0
                      }
                      onClick={() => publishUniversalBatchAction.mutate(universalPreview.drafts)}
                    >
                      <CheckCircle2 className="size-5 mr-2" />
                      {publishUniversalBatchAction.isPending
                        ? "Publicando Tudo na Loja..."
                        : "2. PUBLICAR AGORA NA LOJA"}
                    </Button>
                  </div>
                )}
              </div>

              {/* GESTÃO DE PACOTES E ITENS PUBLICADOS (BOTÕES VERMELHOS EXCLUIR) */}
              <div className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-5">
                <h3 className="font-display text-xl font-bold uppercase tracking-wide flex items-center gap-2">
                  <Trash2 className="size-5 text-destructive" /> Gerenciar Pacotes &amp; Itens das
                  Lojas
                </h3>

                {themePackages.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      Pacotes &amp; Lojas Temáticas Ativas ({themePackages.length})
                    </p>
                    <div className="grid gap-2 md:grid-cols-2">
                      {themePackages.map(([themeTitle, items]) => (
                        <div
                          key={themeTitle}
                          className="flex items-center justify-between gap-2 rounded-xl border border-border bg-background p-3 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-bold text-foreground">{themeTitle}</p>
                            <p className="text-muted-foreground">
                              {items.length} item(ns) no pacote
                            </p>
                          </div>
                          <Button
                            size="sm"
                            variant="destructive"
                            disabled={deleteThemePackageAction.isPending}
                            onClick={() => {
                              if (
                                window.confirm(
                                  `Excluir pacote inteiro "${themeTitle}" (${items.length} itens)?`,
                                )
                              ) {
                                deleteThemePackageAction.mutate(themeTitle);
                              }
                            }}
                          >
                            <Trash2 className="size-3.5 mr-1" /> Excluir Pacote Inteiro
                          </Button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Itens Publicados no Estúdio &amp; Limitados (
                    {studioItems.length + activeLimitedBuiltins.length})
                  </p>
                  <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                    {studioItems.slice(0, studioItemsLimit).map((st) => (
                      <div
                        key={st.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-border bg-background p-3 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-bold text-foreground">{st.name}</p>
                          <p className="text-muted-foreground">
                            {STUDIO_KIND_LABELS[st.kind]} ·{" "}
                            {STUDIO_DESTINATION_LABELS[st.destination]}
                            {st.destination === "limited_shop"
                              ? ` · Estoque: ${formatStockDisplay(st.maxStockExact ?? st.maxStock)}`
                              : ""}
                          </p>
                        </div>
                        <Button
                          size="sm"
                          variant="destructive"
                          disabled={deleteShopItemAction.isPending}
                          onClick={() => deleteShopItemAction.mutate(st.id)}
                        >
                          <Trash2 className="size-3.5 mr-1" /> Excluir
                        </Button>
                      </div>
                    ))}
                    <LoadMoreBar
                      shownCount={Math.min(studioItemsLimit, studioItems.length)}
                      totalCount={studioItems.length}
                      step={DEFAULT_LIST_PAGE_SIZE}
                      onLoadMore={() => setStudioItemsLimit((c) => c + DEFAULT_LIST_PAGE_SIZE)}
                      itemLabel="itens do estúdio"
                    />
                    {activeLimitedBuiltins.map((lim) => (
                      <div
                        key={lim.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-background p-3 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-bold text-foreground">{lim.name}</p>
                          <p className="text-muted-foreground">
                            {lim.tierLabel} · Estoque: {lim.maxStock}
                          </p>
                        </div>
                        <Button
                          size="sm"
                          variant="destructive"
                          disabled={deleteShopItemAction.isPending}
                          onClick={() => deleteShopItemAction.mutate(lim.id)}
                        >
                          <Trash2 className="size-3.5 mr-1" /> Excluir
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </>
          ) : null}
        </TabsContent>

        {/* TAB 5: SLOTS GLOBAIS */}
        <TabsContent value="slots" className="space-y-6">
          {activeTab === "slots" ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Inspector */}
              <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
                <h3 className="font-display text-lg font-bold flex items-center gap-2">
                  <Search className="size-5 text-primary" /> Inspecionar Slots de Militar (1..10)
                </h3>
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Buscar Militar por Nick
                  </label>
                  <Input
                    placeholder="Ex: SdOliveira"
                    value={slotInspectNick}
                    onChange={(e) => setSlotInspectNick(e.target.value)}
                  />
                </div>
                {debouncedSlotInspectNick.trim() && (
                  <div className="space-y-2 pt-2">
                    {profiles
                      .filter((p: Record<string, unknown>) =>
                        String(p["nick"] ?? "")
                          .toLowerCase()
                          .includes(debouncedSlotInspectNick.trim().toLowerCase()),
                      )
                      .slice(0, 3)
                      .map((p: Record<string, unknown>) => {
                        const extra = (p["extra_data"] as Record<string, unknown> | null) ?? {};
                        const maxSlots = Number(extra["max_slots"] ?? 1);
                        const activeSlot = Number(extra["active_slot"] ?? 1);
                        return (
                          <div
                            key={String(p["id"])}
                            className="rounded-xl border border-border bg-background p-3 text-xs space-y-1"
                          >
                            <p className="font-bold text-foreground">
                              @{String(p["nick"] ?? "")}{" "}
                              <span className="text-muted-foreground">
                                ({String(p["rank"] ?? "")})
                              </span>
                            </p>
                            <p className="text-muted-foreground">
                              Max Slots: {maxSlots} · Slot Ativo: {activeSlot}
                            </p>
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>

              {/* Mass Application */}
              <div className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4">
                <h3 className="font-display text-lg font-bold flex items-center gap-2">
                  <Layers className="size-5 text-primary" /> Aplicação em Massa de Slots (1 Click)
                </h3>
                <p className="text-xs text-muted-foreground">
                  Atualize o banner, moldura ou tag de todos os militares de uma divisão ou patente
                  instantaneamente.
                </p>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-muted-foreground">Filtro</label>
                    <select
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs font-bold"
                      value={massFilterType}
                      onChange={(e) =>
                        setMassFilterType(e.target.value as "all" | "division" | "rank")
                      }
                    >
                      <option value="all">Todos os Militares</option>
                      <option value="division">Por Divisão (Ex: FE)</option>
                      <option value="rank">Por Patente</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-muted-foreground">
                      Valor do Filtro
                    </label>
                    <Input
                      placeholder="Ex: FE"
                      value={massFilterValue}
                      onChange={(e) => setMassFilterValue(e.target.value)}
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-muted-foreground">
                    Número do Slot (1 a 10)
                  </label>
                  <Input
                    type="number"
                    min={1}
                    max={10}
                    value={massSlotNum}
                    onChange={(e) => setMassSlotNum(Number(e.target.value) || 1)}
                  />
                </div>

                <Button
                  className="w-full font-bold"
                  disabled={massUpdateSlotsAction.isPending}
                  onClick={() => massUpdateSlotsAction.mutate(undefined)}
                >
                  {massUpdateSlotsAction.isPending ? "Aplicando..." : "Aplicar em Massa Agora"}
                </Button>
              </div>
            </div>
          ) : null}
        </TabsContent>

        {/* TAB 6: ADMIN COMPLETO */}
        <TabsContent value="admin" className="space-y-6">
          {activeTab === "admin" ? (
            <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
              <h2 className="font-display text-2xl font-bold flex items-center gap-2">
                <ShieldAlert className="size-5 text-primary" /> Painel Administrativo Geral
                (Espelho)
              </h2>
              <p className="text-xs text-muted-foreground">
                Acesse todas as ferramentas de moderação, aprovação Pix e gerenciamento de eventos
                do EB Perfil diretamente por aqui.
              </p>
              <Button className="font-bold" onClick={() => (window.location.href = "/admin")}>
                Abrir Painel Admin Completo
              </Button>
            </div>
          ) : null}
        </TabsContent>

        {/* TAB 7: CONFIGURAÇÕES SUPREMAS */}
        <TabsContent value="configs" className="space-y-6">
          {activeTab === "configs" ? (
            <>
              <div className="rounded-2xl border border-border bg-card p-6 space-y-5">
                <h2 className="font-display text-2xl font-bold flex items-center gap-2">
                  <Globe className="size-6 text-primary" /> Configurações Globais &amp; Modo
                  Manutenção
                </h2>
                <p className="text-xs text-muted-foreground">
                  Ative o modo manutenção para bloquear novos acessos (mantendo apenas o Creator
                  imune) ou execute o piloto automático.
                </p>

                <div className="flex items-center justify-between rounded-xl border border-border bg-background p-4">
                  <div>
                    <p className="font-bold text-sm">Modo Manutenção Global</p>
                    <p className="text-xs text-muted-foreground">
                      Bloqueia o acesso de jogadores comuns com aviso personalizado.
                    </p>
                  </div>
                  <Button
                    variant={globalCfg?.maintenanceMode ? "destructive" : "outline"}
                    className="font-bold"
                    onClick={() => {
                      saveGlobalConfigAction.mutate({
                        ...globalCfg,
                        maintenanceMode: !globalCfg?.maintenanceMode,
                      });
                    }}
                  >
                    {globalCfg?.maintenanceMode ? "Desativar Manutenção" : "Ativar Manutenção"}
                  </Button>
                </div>

                <div className="flex items-center justify-between rounded-xl border border-border bg-background p-4">
                  <div>
                    <p className="font-bold text-sm">Piloto Automático de Economia</p>
                    <p className="text-xs text-muted-foreground">
                      Rebalanceia cotas, lojas e eventos periodicamente.
                    </p>
                  </div>
                  <Button
                    className="btn-glow font-bold"
                    disabled={runAutopilotAction.isPending}
                    onClick={() => runAutopilotAction.mutate(undefined)}
                  >
                    <RefreshCw className="size-4 mr-1.5" /> Executar Ciclo Agora
                  </Button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/40 bg-emerald-500/5 p-4">
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 font-bold text-sm text-emerald-300">
                      <Users className="size-4" /> 200 Contas Online 24/7 (Simulação Realista)
                    </p>
                    <p className="text-xs text-muted-foreground">
                      200 militares ativos 24/7 com skins únicas, patentes 3º Sargento–Marechal
                      (máx. 2 Marechais), divisões básicas/médias, rotina diária e auto-reparo
                      individual.
                    </p>
                  </div>
                  <Button
                    variant={globalCfg?.simulatedOnlineEnabled !== false ? "default" : "outline"}
                    className="font-bold"
                    disabled={saveGlobalConfigAction.isPending}
                    onClick={() => {
                      saveGlobalConfigAction.mutate({
                        ...globalCfg,
                        simulatedOnlineEnabled: globalCfg?.simulatedOnlineEnabled === false,
                      });
                    }}
                  >
                    {globalCfg?.simulatedOnlineEnabled !== false
                      ? "🟢 Ativo (Desativar 200 Contas)"
                      : "⚪ Desativado (Ativar 200 Contas)"}
                  </Button>
                </div>
              </div>

              {/* Detecção Automática de Eventos do Mapa Roblox */}
              <div className="rounded-2xl border border-primary/50 bg-card p-6 shadow-sm space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="flex items-center gap-2 font-display text-xl font-bold uppercase tracking-wide">
                      <Gamepad2 className="size-5 text-primary" /> Evento Automático do Mapa Roblox
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Jogo vinculado:{" "}
                      <strong className="text-foreground">{MAP_EXPERIENCE_NAME}</strong> · Universe
                      ID <strong className="text-primary">{MAP_UNIVERSE_ID}</strong>
                    </p>
                  </div>
                  <Button
                    className="btn-glow font-bold"
                    disabled={syncMapEventNowAction.isPending}
                    onClick={() => syncMapEventNowAction.mutate(undefined)}
                  >
                    <RefreshCw
                      className={`size-4 mr-1.5 ${syncMapEventNowAction.isPending ? "animate-spin" : ""}`}
                    />
                    Sincronizar Evento do Mapa Agora
                  </Button>
                </div>

                <div className="rounded-xl border border-border bg-background/80 p-4 text-xs space-y-1">
                  <p className="font-bold text-sm text-foreground">
                    {MAP_EVENT_THEMES[mapEvent.themeKey].badgeEmoji} {mapEvent.eventTitle}
                  </p>
                  <p className="text-muted-foreground">{mapEvent.eventSubtitle}</p>
                  <p className="text-[11px] text-primary">
                    Tema ativo na aba Updates: {MAP_EVENT_THEMES[mapEvent.themeKey].label} · Fonte:{" "}
                    {mapEvent.source}
                  </p>
                </div>

                <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] items-end">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      Forçar Tema de Evento Manualmente
                    </label>
                    <select
                      className="h-10 w-full rounded-lg border border-border bg-background px-3 text-xs font-bold"
                      value={manualEventTheme}
                      onChange={(e) => setManualEventTheme(e.target.value as MapEventThemeKey)}
                    >
                      {(Object.keys(MAP_EVENT_THEMES) as MapEventThemeKey[]).map((k) => (
                        <option key={k} value={k}>
                          {MAP_EVENT_THEMES[k].badgeEmoji} {MAP_EVENT_THEMES[k].label} —{" "}
                          {MAP_EVENT_THEMES[k].eventTitle}
                        </option>
                      ))}
                    </select>
                  </div>
                  <Button
                    variant="secondary"
                    className="font-bold"
                    disabled={applyManualEventThemeAction.isPending}
                    onClick={() => applyManualEventThemeAction.mutate(manualEventTheme)}
                  >
                    Aplicar Tema na Aba Updates
                  </Button>
                </div>
              </div>
            </>
          ) : null}
        </TabsContent>

        <TabsContent value="mecanico" className="space-y-6">
          {activeTab === "mecanico" ? (
            <Suspense fallback={<TabSkeleton />}>
              <LazyMechanicPanelSection />
            </Suspense>
          ) : null}
        </TabsContent>
      </Tabs>

      {/* Backup JSON Dialog */}
      <Dialog open={backupOpen} onOpenChange={setBackupOpen}>
        <DialogContent className="max-w-[calc(100vw-2rem)] rounded-xl sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl uppercase tracking-wide">
              💾 Backup Global do Banco de Dados
            </DialogTitle>
            <DialogDescription>
              Snapshot JSON completo de todo o armazenamento persistente do EB Perfil.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <textarea
              readOnly
              className="h-64 w-full rounded-lg border border-border bg-background p-3 font-mono text-xs text-foreground focus:outline-none"
              value={backupJson}
            />
            <Button
              className="w-full font-bold"
              onClick={() => {
                const blob = new Blob([backupJson], { type: "application/json" });
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = url;
                a.download = `eb_perfil_backup_${new Date().toISOString().slice(0, 10)}.json`;
                a.click();
              }}
            >
              <Save className="size-4 mr-2" /> Baixar Arquivo .JSON
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function BroadcastAnnouncementForm({ senderNick }: { senderNick: string }) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [priority, setPriority] = useState<"normal" | "urgent" | "zio">("zio");

  const broadcastAction = useAction(
    async () => {
      const cleanTitle = title.trim();
      const cleanMsg = message.trim();
      if (!cleanTitle || !cleanMsg) throw new Error("Preencha o título e a mensagem.");
      const { data, error } = await (supabase.rpc as unknown as CreatorRpcFn)(
        "create_global_announcement",
        {
          _title: cleanTitle,
          _message: cleanMsg,
          _priority: priority,
        },
      );
      if (error) throw actionError(error, "Falha ao enviar anúncio.");
      return { data, cleanTitle, cleanMsg };
    },
    {
      refresh: ["global-announcements", "community-chat"],
      success: ({ cleanTitle, cleanMsg }) => {
        triggerBotInteractionsForMessage({
          senderNick,
          messageText: `${cleanTitle} — ${cleanMsg}`,
          replyCount: 4,
          isMegaphone: true,
        });
        void queryClient.invalidateQueries({ queryKey: ["community-chat"] });
        pushLiveNotification({
          kind: "event",
          title: `📢 Megafone do Creator: ${cleanTitle}`,
          message: cleanMsg,
          showToast: true,
        });
        setTitle("");
        setMessage("");
        return "Megafone disparado! Alerta global enviado e tropa reagiu no Chat.";
      },
    },
  );

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        broadcastAction.mutate(undefined);
      }}
      className="space-y-3"
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <Input
          placeholder="Título do Comunicado (Ex: 🚨 ORDEM GERAL DO CREATOR)"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <select
          className="rounded-lg border border-border bg-background px-3 py-2 text-xs font-bold"
          value={priority}
          onChange={(e) => setPriority(e.target.value as "normal" | "urgent" | "zio")}
        >
          <option value="zio">Prioridade Zio (Dourado/Vermelho)</option>
          <option value="urgent">Urgente</option>
          <option value="normal">Normal</option>
        </select>
      </div>
      <textarea
        placeholder="Escreva a mensagem oficial para o Megafone do Creator..."
        className="h-24 w-full rounded-lg border border-border bg-background p-3 text-xs text-foreground focus:outline-none"
        value={message}
        onChange={(e) => setMessage(e.target.value)}
      />
      <Button type="submit" className="btn-glow font-bold" disabled={broadcastAction.isPending}>
        <Megaphone className="size-4 mr-2" />{" "}
        {broadcastAction.isPending
          ? "Disparando Megafone..."
          : "Disparar Megafone Global (+4 Respostas)"}
      </Button>
    </form>
  );
}
