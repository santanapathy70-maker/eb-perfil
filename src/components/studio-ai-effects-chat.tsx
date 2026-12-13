import { useEffect, useState } from "react";
import {
  BookmarkPlus,
  Compass,
  Layers,
  Loader2,
  Palette,
  Send,
  Sliders,
  Sparkles,
  Trash2,
  Wand2,
  Zap,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { generatePackageEffectsAi } from "@/lib/ai.functions";
import {
  deleteSavedEffectPreset,
  getSavedEffectsLibrary,
  saveEffectPreset,
  subscribeEffectsLibrary,
  type SavedEffectCategory,
  type SavedEffectPreset,
} from "@/lib/effects-library";
import {
  DEFAULT_SANDEVISTAN_COLORS,
  normalizeHex,
  parseEffectAiCommand,
  resolveStudioColor,
  sanitizeAutoAnimations,
  sanitizeStudioEffectConfig,
  STUDIO_AUTO_ANIM_LABELS,
  STUDIO_COLORS,
  STUDIO_INTERNAL_EFFECTS,
  STUDIO_KIND_LABELS,
  type StudioAutoAnimEffect,
  type StudioColorId,
  type StudioEffectConfig,
  type StudioInternalEffectId,
  type StudioInternalIconId,
  type StudioItemKind,
  type StudioNickTextStyle,
} from "@/lib/studio";
import { cn } from "@/lib/utils";

export interface AppliedStudioEffectsPayload {
  autoAnimations: StudioAutoAnimEffect[];
  internalEffect: StudioInternalEffectId;
  effectConfig: StudioEffectConfig;
  innerColor?: StudioColorId | undefined;
  borderColor?: StudioColorId | undefined;
  nickTextStyle?: StudioNickTextStyle | undefined;
  internalIcon?: StudioInternalIconId | undefined;
  label?: string | undefined;
}

type ChatBubble = {
  id: string;
  role: "user" | "assistant";
  text: string;
  presetName?: string;
};

const QUICK_EFFECT_PROMPTS = [
  "Super Saiyajin: aura dourada com raios azuis transbordando para fora",
  "Sandevistan ciano, verde e roxo com balanço pendular para lá e para cá",
  "Domínio Infinito: vórtice cósmico violeta com partículas infinitas",
  "Alerta Vermelho tático com tremor de impacto e luz estroboscópica",
] as const;

export type StudioManualEffectType =
  | "aura"
  | "particles"
  | "embers"
  | "lightning"
  | "neon"
  | "sandevistan"
  | "glitch"
  | "nebula"
  | "frost"
  | "matrix";

const MANUAL_EFFECT_TYPES: ReadonlyArray<{
  id: StudioManualEffectType;
  label: string;
  icon: string;
  desc: string;
  internalEffect: StudioInternalEffectId;
  autoAnimations: StudioAutoAnimEffect[];
}> = [
  {
    id: "aura",
    label: "Aura Cósmica",
    icon: "☀️",
    desc: "Aura envolvente com raios imperiais",
    internalEffect: "rays",
    autoAnimations: ["pulse_glow", "gradient_flow"],
  },
  {
    id: "particles",
    label: "Partículas Flutuantes",
    icon: "✨",
    desc: "Centelhas e partículas em movimento contínuo",
    internalEffect: "none",
    autoAnimations: ["floating_particles", "float_gentle"],
  },
  {
    id: "embers",
    label: "Chamas & Brasas",
    icon: "🔥",
    desc: "Fogo incandescente e brasas subindo",
    internalEffect: "embers",
    autoAnimations: ["pulse_glow", "floating_particles"],
  },
  {
    id: "lightning",
    label: "Raios Elétricos",
    icon: "⚡",
    desc: "Descargas de alta voltagem cortantes",
    internalEffect: "lightning",
    autoAnimations: ["neon_sweep", "pulse_glow"],
  },
  {
    id: "neon",
    label: "Brilho Neon",
    icon: "🔦",
    desc: "Varredura contínua e brilho vibrante",
    internalEffect: "waves",
    autoAnimations: ["neon_sweep", "pulse_glow"],
  },
  {
    id: "sandevistan",
    label: "Distorção Sandevistan",
    icon: "⚡",
    desc: "Afterimages multicoloridas cyberpunk",
    internalEffect: "sandevistan",
    autoAnimations: ["sandevistan_trail", "neon_sweep"],
  },
  {
    id: "glitch",
    label: "Tremor & Glitch",
    icon: "💥",
    desc: "Micro vibração tática de impacto",
    internalEffect: "lightning",
    autoAnimations: ["tremor_shake", "pulse_glow"],
  },
  {
    id: "nebula",
    label: "Névoa / Nebulosa",
    icon: "🌌",
    desc: "Névoa espacial profunda e fluida",
    internalEffect: "nebula",
    autoAnimations: ["gradient_flow", "floating_particles"],
  },
  {
    id: "frost",
    label: "Cristais de Gelo",
    icon: "❄️",
    desc: "Gelo ártico translúcido e cristais",
    internalEffect: "frost",
    autoAnimations: ["float_gentle", "pulse_glow"],
  },
  {
    id: "matrix",
    label: "Chuva Digital Matrix",
    icon: "💻",
    desc: "Código hacker verde tático militar",
    internalEffect: "matrix",
    autoAnimations: ["neon_sweep", "gradient_flow"],
  },
];

export function StudioAiEffectsChat({
  targetKind,
  currentAutoAnimations,
  currentInternalEffect,
  currentEffectConfig,
  onApplyEffect,
  packageDraftCount = 0,
  onApplyToWholePackage,
  compact = false,
}: {
  targetKind: StudioItemKind;
  currentAutoAnimations: StudioAutoAnimEffect[];
  currentInternalEffect: StudioInternalEffectId;
  currentEffectConfig: StudioEffectConfig | null | undefined;
  onApplyEffect: (payload: AppliedStudioEffectsPayload) => void;
  packageDraftCount?: number;
  onApplyToWholePackage?: (payload: AppliedStudioEffectsPayload) => void;
  compact?: boolean;
}) {
  const [activeTab, setActiveTab] = useState<"ai_chat" | "manual_builder" | "library">("ai_chat");
  const [prompt, setPrompt] = useState("");
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatBubble[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "Descreva qualquer efeito visual ou escolha uma das Animações Prontas e Ideias por Temática. Aplico direto na prévia ao vivo!",
    },
  ]);
  const [savedList, setSavedList] = useState<SavedEffectPreset[]>(() => getSavedEffectsLibrary());
  const [saveName, setSaveName] = useState("Efeito Customizado");
  const [lastPrompt, setLastPrompt] = useState("");
  const [saveStatus, setSaveStatus] = useState<string | null>(null);

  // Filtro da Biblioteca
  const [libraryFilter, setLibraryFilter] = useState<SavedEffectCategory | "todas">("todas");

  // Estado do Construtor Manual
  const [manualType, setManualType] = useState<StudioManualEffectType>("aura");
  const [manualDirection, setManualDirection] = useState<"outward" | "inward">("outward");
  const [manualColorPreset, setManualColorPreset] = useState<StudioColorId>("ciano");
  const [manualCustomHex, setManualCustomHex] = useState("#06b6d4");
  const [manualSpeed, setManualSpeed] = useState(1.4);
  const [manualScale, setManualScale] = useState(2);
  const [manualIntensity, setManualIntensity] = useState(7);
  const [manualSwingActive, setManualSwingActive] = useState(false);
  const [manualSandevistanActive, setManualSandevistanActive] = useState(false);
  const [manualSaveTitle, setManualSaveTitle] = useState("Meu Efeito Manual");

  useEffect(() => {
    return subscribeEffectsLibrary(setSavedList);
  }, []);

  const normalizedConfig: StudioEffectConfig = sanitizeStudioEffectConfig(currentEffectConfig) ?? {
    swingEnabled: currentAutoAnimations.includes("swing_oscillate"),
    swingAngleDeg: 7,
    swingSpeedSec: 2.2,
    sandevistanEnabled:
      currentAutoAnimations.includes("sandevistan_trail") ||
      currentInternalEffect === "sandevistan",
    sandevistanColors: [...DEFAULT_SANDEVISTAN_COLORS],
    sandevistanSpeedSec: 1.4,
    layeredEffects: currentInternalEffect !== "none" ? [currentInternalEffect] : [],
    particlesEnabled: currentAutoAnimations.includes("floating_particles"),
    effectDirection: "outward",
  };

  async function handleGenerateFromPrompt(rawInput?: string) {
    const text = (rawInput ?? prompt).trim();
    if (!text || loading) return;

    setLoading(true);
    setSaveStatus(null);
    setLastPrompt(text);
    const userMsg: ChatBubble = {
      id: `u_${Date.now()}`,
      role: "user",
      text,
    };
    setMessages((prev) => [...prev.slice(-6), userMsg]);
    if (!rawInput) setPrompt("");

    try {
      let result: Awaited<ReturnType<typeof generatePackageEffectsAi>>;
      try {
        result = await generatePackageEffectsAi({
          data: {
            prompt: text,
            targetKind,
            currentAutoAnimations,
            currentInternalEffect,
            reasoningMode: "fast",
          },
        });
      } catch {
        const local = parseEffectAiCommand(text, targetKind);
        result = {
          ...local,
          modelUsed: "motor-local",
        };
      }

      const appliedPayload: AppliedStudioEffectsPayload = {
        autoAnimations: result.autoAnimations,
        internalEffect: result.internalEffect,
        effectConfig: result.effectConfig,
        innerColor: result.innerColor,
        borderColor: result.borderColor,
        nickTextStyle: result.nickTextStyle,
        internalIcon: result.internalIcon,
        label: result.presetName,
      };

      onApplyEffect(appliedPayload);
      setSaveName(result.presetName);

      setMessages((prev) => [
        ...prev.slice(-6),
        {
          id: `a_${Date.now()}`,
          role: "assistant",
          text: result.assistantReply,
          presetName: result.presetName,
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  function updateConfigPatch(
    patch: Partial<StudioEffectConfig>,
    extraAnim?: StudioAutoAnimEffect,
    removeAnim?: StudioAutoAnimEffect,
  ) {
    const nextAnims = sanitizeAutoAnimations([
      ...currentAutoAnimations.filter((a) => a !== removeAnim),
      ...(extraAnim ? [extraAnim] : []),
    ]);
    const nextConfig: StudioEffectConfig = {
      ...normalizedConfig,
      ...patch,
    };
    onApplyEffect({
      autoAnimations: nextAnims,
      internalEffect:
        patch.sandevistanEnabled && currentInternalEffect === "none"
          ? "sandevistan"
          : currentInternalEffect,
      effectConfig: nextConfig,
    });
  }

  function handleSaveCurrentEffect() {
    const name = saveName.trim() || "Efeito Customizado";
    const description =
      normalizedConfig.summary ||
      currentAutoAnimations.map((a) => STUDIO_AUTO_ANIM_LABELS[a]).join(" + ") ||
      "Combinação personalizada de efeitos";
    const next = saveEffectPreset({
      name,
      description,
      prompt: lastPrompt || description,
      targetKind,
      category: "personalizado",
      autoAnimations: currentAutoAnimations,
      internalEffect: currentInternalEffect,
      effectConfig: normalizedConfig,
    });
    setSavedList(next);
    setSaveStatus(`"${name}" salvo na sua biblioteca com sucesso!`);
  }

  function applyPreset(preset: SavedEffectPreset, toPackage = false) {
    const payload: AppliedStudioEffectsPayload = {
      autoAnimations: sanitizeAutoAnimations(preset.autoAnimations),
      internalEffect: preset.internalEffect,
      effectConfig: preset.effectConfig,
      innerColor: preset.innerColor,
      borderColor: preset.borderColor,
      nickTextStyle: preset.nickTextStyle,
      internalIcon: preset.internalIcon,
      label: preset.name,
    };
    if (toPackage && onApplyToWholePackage) {
      onApplyToWholePackage(payload);
      setSaveStatus(
        `Efeito "${preset.name}" aplicado em todos os ${packageDraftCount} itens do pacote!`,
      );
    } else {
      onApplyEffect(payload);
      setSaveStatus(`Efeito "${preset.name}" aplicado na prévia ao vivo!`);
    }
  }

  // Aplicação das configurações do Construtor Manual
  function handleApplyManualBuilder(saveToLibrary = false) {
    const selectedTypeDef = MANUAL_EFFECT_TYPES.find((t) => t.id === manualType);
    const chosenColor = resolveStudioColor(manualColorPreset, manualCustomHex);

    const autoAnims = new Set<StudioAutoAnimEffect>(selectedTypeDef?.autoAnimations ?? []);
    if (manualSwingActive) autoAnims.add("swing_oscillate");
    if (manualSandevistanActive) autoAnims.add("sandevistan_trail");

    const layeredEffects: StudioInternalEffectId[] = [];
    if (selectedTypeDef && selectedTypeDef.internalEffect !== "none") {
      layeredEffects.push(selectedTypeDef.internalEffect);
    }
    if (manualSandevistanActive && !layeredEffects.includes("sandevistan")) {
      layeredEffects.push("sandevistan");
    }

    const primaryEffect = selectedTypeDef?.internalEffect ?? "none";
    const title = manualSaveTitle.trim() || `${selectedTypeDef?.label ?? "Efeito"} Manual`;

    const summary = `${selectedTypeDef?.label ?? "Efeito"} (${manualDirection === "outward" ? "Para Fora" : "Para Dentro"}) · ${chosenColor.label}`;

    const effectConfig: StudioEffectConfig = {
      swingEnabled: manualSwingActive,
      swingAngleDeg: 8,
      swingSpeedSec: Math.max(0.6, 2.5 / manualSpeed),
      sandevistanEnabled: manualSandevistanActive,
      sandevistanColors: [chosenColor.hex, "#06b6d4", "#a855f7", "#facc15"],
      sandevistanSpeedSec: Math.max(0.6, 1.8 / manualSpeed),
      layeredEffects,
      particlesEnabled: manualType === "particles" || manualType === "embers",
      particleColor: chosenColor.hex,
      glowEnabled: true,
      glowColor: chosenColor.hex,
      effectDirection: manualDirection,
      effectType: manualType,
      effectIntensity: manualIntensity,
      effectSpeed: manualSpeed,
      summary,
    };

    const payload: AppliedStudioEffectsPayload = {
      autoAnimations: Array.from(autoAnims),
      internalEffect: primaryEffect,
      effectConfig,
      innerColor: manualColorPreset,
      borderColor: manualColorPreset,
      label: title,
    };

    onApplyEffect(payload);

    if (saveToLibrary) {
      const next = saveEffectPreset({
        name: title,
        description: summary,
        prompt: `Efeito manual: ${title}`,
        category: "personalizado",
        targetKind,
        autoAnimations: Array.from(autoAnims),
        internalEffect: primaryEffect,
        effectConfig,
        innerColor: manualColorPreset,
        borderColor: manualColorPreset,
      });
      setSavedList(next);
      setSaveStatus(`"${title}" salvo na biblioteca e aplicado na prévia!`);
    } else {
      setSaveStatus(`"${title}" aplicado com sucesso na prévia ao vivo!`);
    }
  }

  const filteredPresets = savedList.filter((p) => {
    if (libraryFilter === "todas") return true;
    if (libraryFilter === "personalizado") return !p.isBuiltin;
    return p.category === libraryFilter;
  });

  return (
    <div className="space-y-3 rounded-xl border border-cyan-500/40 bg-gradient-to-br from-cyan-500/8 via-card to-purple-500/8 p-3.5 shadow-md">
      {/* Cabeçalho com Abas Principais */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 pb-2.5">
        <div className="flex items-center gap-2">
          <div className="grid size-8 place-items-center rounded-lg bg-cyan-500/20 text-cyan-300 shadow-xs">
            <Wand2 className="size-4" />
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-cyan-300">
              Estúdio de Efeitos &amp; Animações
            </p>
            <p className="text-[0.68rem] text-muted-foreground">
              Personalize para{" "}
              <span className="font-semibold text-foreground">
                {STUDIO_KIND_LABELS[targetKind]}
              </span>{" "}
              com direção interna/externa
            </p>
          </div>
        </div>

        {/* Seletor de Modo: IA / Construtor Manual / Biblioteca */}
        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-border/80 bg-background/80 p-0.5">
          <button
            type="button"
            onClick={() => setActiveTab("ai_chat")}
            className={cn(
              "flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-bold transition",
              activeTab === "ai_chat"
                ? "bg-cyan-500/20 text-cyan-200 shadow-xs"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Wand2 className="size-3.5" />
            IA &amp; Chat
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("manual_builder")}
            className={cn(
              "flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-bold transition",
              activeTab === "manual_builder"
                ? "bg-primary/20 text-primary shadow-xs"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Sliders className="size-3.5" />
            Criar Meu Próprio Efeito
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("library")}
            className={cn(
              "flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-bold transition",
              activeTab === "library"
                ? "bg-amber-500/20 text-amber-300 shadow-xs"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Compass className="size-3.5" />
            Biblioteca &amp; Temáticas
            <span className="rounded-full bg-amber-500/30 px-1.5 py-0.2 text-[0.6rem] font-extrabold">
              {savedList.length}
            </span>
          </button>
        </div>
      </div>

      {/* FEEDBACK STATUS */}
      {saveStatus ? (
        <div className="flex items-center justify-between rounded-lg bg-emerald-500/15 border border-emerald-500/40 px-3 py-1.5 text-[0.72rem] font-semibold text-emerald-200">
          <span>{saveStatus}</span>
          <button
            type="button"
            onClick={() => setSaveStatus(null)}
            className="text-emerald-400 hover:text-emerald-100"
          >
            ✕
          </button>
        </div>
      ) : null}

      {/* ABA 1: CHAT & IA DE EFEITOS */}
      {activeTab === "ai_chat" ? (
        <div className="space-y-3">
          {/* Chat Conversacional */}
          <div className="max-h-36 space-y-1.5 overflow-y-auto rounded-lg border border-border/70 bg-background/70 p-2.5">
            {messages.map((m) => (
              <div
                key={m.id}
                className={
                  m.role === "user"
                    ? "ml-auto max-w-[90%] rounded-lg bg-cyan-500/20 px-2.5 py-1.5 text-right text-[0.72rem] text-cyan-100"
                    : "mr-auto max-w-[95%] rounded-lg border border-border/60 bg-secondary/40 px-2.5 py-1.5 text-[0.72rem] text-foreground/95"
                }
              >
                {m.presetName ? (
                  <p className="mb-0.5 flex items-center gap-1 text-[0.65rem] font-bold uppercase tracking-wider text-cyan-300">
                    <Sparkles className="size-3" />
                    {m.presetName}
                  </p>
                ) : null}
                <p>{m.text}</p>
              </div>
            ))}
          </div>

          {/* Chips de Sugestões Prontas */}
          <div className="flex flex-wrap gap-1.5">
            {QUICK_EFFECT_PROMPTS.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                disabled={loading}
                onClick={() => void handleGenerateFromPrompt(suggestion)}
                className="rounded-md border border-cyan-500/30 bg-background/75 px-2 py-1 text-left text-[0.66rem] text-cyan-100/90 transition hover:border-cyan-400 hover:bg-cyan-500/15 disabled:opacity-50"
              >
                ✨ {suggestion}
              </button>
            ))}
          </div>

          {/* Input de Prompt */}
          <div className="flex gap-2">
            <Input
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void handleGenerateFromPrompt();
                }
              }}
              placeholder="Ex: Super Saiyajin aura dourada com raios azuis transbordando para fora..."
              className="h-9 text-xs"
            />
            <Button
              type="button"
              size="sm"
              disabled={loading || !prompt.trim()}
              onClick={() => void handleGenerateFromPrompt()}
              className="h-9 shrink-0 bg-cyan-600 text-white hover:bg-cyan-500"
            >
              {loading ? (
                <Loader2 className="mr-1.5 size-3.5 animate-spin" />
              ) : (
                <Send className="mr-1.5 size-3.5" />
              )}
              Aplicar IA
            </Button>
          </div>

          {/* Seletor Rápido de Direção: Para Fora vs Para Dentro */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/70 bg-background/55 p-2">
            <span className="text-[0.7rem] font-semibold text-foreground">
              Direção do Efeito Visual:
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => updateConfigPatch({ effectDirection: "outward" })}
                className={cn(
                  "rounded-md px-2.5 py-1 text-xs font-bold transition",
                  (normalizedConfig.effectDirection ?? "outward") === "outward"
                    ? "border border-cyan-400 bg-cyan-500/25 text-cyan-200 shadow-xs"
                    : "border border-border bg-secondary/50 text-muted-foreground hover:text-foreground",
                )}
              >
                ✨ Para Fora (Outward)
              </button>
              <button
                type="button"
                onClick={() => updateConfigPatch({ effectDirection: "inward" })}
                className={cn(
                  "rounded-md px-2.5 py-1 text-xs font-bold transition",
                  normalizedConfig.effectDirection === "inward"
                    ? "border border-primary bg-primary/25 text-primary shadow-xs"
                    : "border border-border bg-secondary/50 text-muted-foreground hover:text-foreground",
                )}
              >
                🛡️ Para Dentro (Inward)
              </button>
            </div>
          </div>

          {/* Controles de Camadas: Balanço + Sandevistan */}
          <div className="grid gap-2 rounded-lg border border-border/70 bg-background/55 p-2.5 sm:grid-cols-2">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[0.7rem] font-semibold text-foreground">
                  ↔️ Balanço Pendular (sem 360°)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const enable = !normalizedConfig.swingEnabled;
                    updateConfigPatch(
                      { swingEnabled: enable },
                      enable ? "swing_oscillate" : undefined,
                      enable ? undefined : "swing_oscillate",
                    );
                  }}
                  className={`rounded px-2 py-0.5 text-[0.65rem] font-bold transition ${
                    normalizedConfig.swingEnabled
                      ? "bg-emerald-500/25 text-emerald-300 border border-emerald-500/50"
                      : "bg-secondary text-muted-foreground border border-border"
                  }`}
                >
                  {normalizedConfig.swingEnabled ? "ATIVO" : "DESLIGADO"}
                </button>
              </div>
              {normalizedConfig.swingEnabled ? (
                <div className="flex items-center gap-2 text-[0.65rem] text-muted-foreground">
                  <span>Ângulo: {normalizedConfig.swingAngleDeg ?? 7}°</span>
                  <input
                    type="range"
                    min={3}
                    max={15}
                    step={1}
                    value={normalizedConfig.swingAngleDeg ?? 7}
                    onChange={(e) =>
                      updateConfigPatch(
                        { swingAngleDeg: Number(e.target.value) },
                        "swing_oscillate",
                      )
                    }
                    className="h-1.5 flex-1 accent-cyan-400"
                  />
                </div>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1 text-[0.7rem] font-semibold text-foreground">
                  <Zap className="size-3.5 text-yellow-400" />
                  Sandevistan Trail
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const enable = !normalizedConfig.sandevistanEnabled;
                    const currentLayers = normalizedConfig.layeredEffects ?? [];
                    const nextLayers = enable
                      ? Array.from(
                          new Set<StudioInternalEffectId>(["sandevistan", ...currentLayers]),
                        )
                      : currentLayers.filter((l) => l !== "sandevistan");
                    updateConfigPatch(
                      { sandevistanEnabled: enable, layeredEffects: nextLayers },
                      enable ? "sandevistan_trail" : undefined,
                      enable ? undefined : "sandevistan_trail",
                    );
                  }}
                  className={`rounded px-2 py-0.5 text-[0.65rem] font-bold transition ${
                    normalizedConfig.sandevistanEnabled
                      ? "bg-cyan-500/25 text-cyan-200 border border-cyan-500/50"
                      : "bg-secondary text-muted-foreground border border-border"
                  }`}
                >
                  {normalizedConfig.sandevistanEnabled ? "ATIVO" : "DESLIGADO"}
                </button>
              </div>
              {normalizedConfig.sandevistanEnabled ? (
                <div className="flex items-center gap-1.5 text-[0.65rem] text-muted-foreground">
                  <span>Cores:</span>
                  {(normalizedConfig.sandevistanColors ?? DEFAULT_SANDEVISTAN_COLORS)
                    .slice(0, 4)
                    .map((c, idx) => (
                      <span
                        key={`${c}-${idx}`}
                        style={{ backgroundColor: c }}
                        className="inline-block size-3 rounded-full border border-white/40"
                        title={c}
                      />
                    ))}
                  <span className="ml-auto">
                    {Number(normalizedConfig.sandevistanSpeedSec ?? 1.4).toFixed(1)}s
                  </span>
                </div>
              ) : null}
            </div>
          </div>

          {/* Salvar na Biblioteca */}
          <div className="flex flex-wrap items-center gap-2 border-t border-border/60 pt-2">
            <Input
              value={saveName}
              onChange={(e) => setSaveName(e.target.value)}
              placeholder="Nome para salvar este efeito..."
              className="h-8 min-w-44 flex-1 text-xs"
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleSaveCurrentEffect}
              className="h-8 shrink-0 border-amber-500/40 text-amber-200 hover:bg-amber-500/15"
            >
              <BookmarkPlus className="mr-1.5 size-3.5" />
              Salvar na Minha Biblioteca
            </Button>
          </div>

          {/* Meus Efeitos e Animações Salvos */}
          <div className="space-y-2 border-t border-border/60 pt-2.5">
            <div className="flex items-center justify-between">
              <p className="text-[0.7rem] font-bold uppercase tracking-wider text-amber-300">
                Meus Efeitos e Animações Salvos ({savedList.length})
              </p>
              <span className="text-[0.65rem] text-muted-foreground">
                Clique para aplicar 1-clique
              </span>
            </div>

            <div className="grid max-h-52 gap-2 overflow-y-auto sm:grid-cols-2">
              {savedList.slice(0, 8).map((preset) => (
                <div
                  key={preset.id}
                  className="flex flex-col justify-between gap-2 rounded-lg border border-border/80 bg-background/80 p-2.5"
                >
                  <div className="space-y-1">
                    <div className="flex items-start justify-between gap-1.5">
                      <p className="text-xs font-bold text-foreground">{preset.name}</p>
                      {!preset.isBuiltin ? (
                        <button
                          type="button"
                          onClick={() => setSavedList(deleteSavedEffectPreset(preset.id))}
                          className="rounded p-0.5 text-muted-foreground hover:bg-destructive/15 hover:text-destructive"
                          title="Remover efeito salvo"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      ) : null}
                    </div>
                    <p className="line-clamp-2 text-[0.66rem] text-muted-foreground">
                      {preset.description}
                    </p>
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {preset.autoAnimations.slice(0, 3).map((anim) => (
                        <span
                          key={anim}
                          className="rounded bg-secondary/80 px-1.5 py-0.5 text-[0.6rem] font-medium text-foreground/90"
                        >
                          {STUDIO_AUTO_ANIM_LABELS[anim]}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => applyPreset(preset, false)}
                      className="h-7 flex-1 bg-primary/90 text-[0.68rem] text-primary-foreground hover:bg-primary"
                    >
                      Aplicar na Prévia
                    </Button>
                    {packageDraftCount > 0 && onApplyToWholePackage ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => applyPreset(preset, true)}
                        className="h-7 text-[0.66rem]"
                      >
                        No Pacote ({packageDraftCount})
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {/* ABA 2: CONSTRUTOR MANUAL DE EFEITOS ("CRIAR MEU PRÓPRIO EFEITO") */}
      {activeTab === "manual_builder" ? (
        <div className="space-y-4 rounded-xl border border-primary/30 bg-background/60 p-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-primary">
                🛠️ Construtor Manual de Efeitos
              </h3>
              <p className="text-[0.68rem] text-muted-foreground">
                Monte visualmente o tipo de efeito, direção, cores e velocidade sem precisar digitar
              </p>
            </div>
          </div>

          {/* 1. Escolha do Tipo de Efeito */}
          <div className="space-y-1.5">
            <label className="text-[0.72rem] font-bold uppercase tracking-wider text-foreground">
              1. Tipo de Efeito
            </label>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
              {MANUAL_EFFECT_TYPES.map((t) => {
                const active = manualType === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setManualType(t.id)}
                    className={cn(
                      "flex flex-col items-start rounded-lg border p-2 text-left transition",
                      active
                        ? "border-primary bg-primary/20 text-foreground ring-2 ring-primary/40 shadow-xs"
                        : "border-border/80 bg-card/60 text-muted-foreground hover:border-primary/40 hover:text-foreground",
                    )}
                  >
                    <span className="text-base">{t.icon}</span>
                    <span className="mt-1 text-xs font-bold leading-tight">{t.label}</span>
                    <span className="line-clamp-1 text-[0.62rem] text-muted-foreground">
                      {t.desc}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Seletor de Direção: Para Fora vs Para Dentro */}
          <div className="space-y-1.5">
            <label className="text-[0.72rem] font-bold uppercase tracking-wider text-foreground">
              2. Direção do Efeito
            </label>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setManualDirection("outward")}
                className={cn(
                  "flex flex-col rounded-xl border p-2.5 text-left transition",
                  manualDirection === "outward"
                    ? "border-cyan-400 bg-cyan-500/20 text-cyan-200 ring-2 ring-cyan-400/50 shadow-xs"
                    : "border-border bg-card/60 text-muted-foreground hover:border-primary/40",
                )}
              >
                <div className="flex items-center gap-1.5 font-bold text-xs">
                  <span>✨ Para Fora (Externo / Outward)</span>
                </div>
                <p className="mt-1 text-[0.65rem] text-muted-foreground">
                  Transborda com <code className="text-cyan-300">overflow: visible</code>, espalha
                  partículas, auras e chamas além da borda do item.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setManualDirection("inward")}
                className={cn(
                  "flex flex-col rounded-xl border p-2.5 text-left transition",
                  manualDirection === "inward"
                    ? "border-primary bg-primary/20 text-primary ring-2 ring-primary/50 shadow-xs"
                    : "border-border bg-card/60 text-muted-foreground hover:border-primary/40",
                )}
              >
                <div className="flex items-center gap-1.5 font-bold text-xs">
                  <span>🛡️ Para Dentro (Interno / Inward)</span>
                </div>
                <p className="mt-1 text-[0.65rem] text-muted-foreground">
                  Fica contido com <code className="text-primary">overflow: hidden</code>,
                  preenchendo o fundo interno ou textura do item.
                </p>
              </button>
            </div>
          </div>

          {/* 3. Seletor de Cores & Color Picker */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-[0.72rem] font-bold uppercase tracking-wider text-foreground">
                3. Cor do Efeito
              </label>
              <span className="text-[0.68rem] text-muted-foreground">
                Hex atual:{" "}
                {manualColorPreset === "custom"
                  ? manualCustomHex
                  : resolveStudioColor(manualColorPreset).hex}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-7">
              {STUDIO_COLORS.map((c) => {
                const active = manualColorPreset === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setManualColorPreset(c.id)}
                    className={cn(
                      "flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-[0.68rem] font-semibold transition",
                      active
                        ? "border-primary bg-primary/20 text-foreground ring-2 ring-primary/50"
                        : "border-border bg-card/60 text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <span
                      className="size-3.5 shrink-0 rounded-full border border-white/40"
                      style={{
                        background: c.isPrismatic
                          ? "linear-gradient(135deg,#ef4444,#eab308,#22c55e,#38bdf8,#a855f7)"
                          : c.hex,
                      }}
                    />
                    <span className="truncate">{c.label.split(" ")[0]}</span>
                  </button>
                );
              })}
              <div className="flex items-center gap-1.5 rounded-lg border border-border bg-card/60 px-2 py-1">
                <input
                  type="color"
                  value={normalizeHex(manualCustomHex, "#06b6d4")}
                  onChange={(e) => {
                    setManualColorPreset("custom");
                    setManualCustomHex(e.target.value);
                  }}
                  className="size-5 cursor-pointer rounded border-0 bg-transparent"
                  title="Color Picker Hexadecimal"
                />
                <span className="text-[0.65rem] font-medium text-muted-foreground">Custom</span>
              </div>
            </div>
          </div>

          {/* 4. Sliders de Ajuste: Velocidade, Escala, Brilho */}
          <div className="grid gap-3 rounded-lg border border-border/70 bg-card/40 p-2.5 sm:grid-cols-3">
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[0.68rem]">
                <span className="font-semibold text-foreground">Velocidade da Animação</span>
                <span className="font-bold text-cyan-300">{manualSpeed.toFixed(1)}x</span>
              </div>
              <input
                type="range"
                min={0.5}
                max={2.8}
                step={0.1}
                value={manualSpeed}
                onChange={(e) => setManualSpeed(Number(e.target.value))}
                className="h-2 w-full accent-cyan-400"
              />
              <div className="flex justify-between text-[0.6rem] text-muted-foreground">
                <span>0.5x Lento</span>
                <span>1.4x Normal</span>
                <span>2.8x Rápido</span>
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[0.68rem]">
                <span className="font-semibold text-foreground">Tamanho / Escala</span>
                <span className="font-bold text-cyan-300">{manualScale}</span>
              </div>
              <input
                type="range"
                min={1}
                max={4}
                step={1}
                value={manualScale}
                onChange={(e) => setManualScale(Number(e.target.value))}
                className="h-2 w-full accent-cyan-400"
              />
              <div className="flex justify-between text-[0.6rem] text-muted-foreground">
                <span>Pequeno</span>
                <span>Médio</span>
                <span>Grande</span>
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[0.68rem]">
                <span className="font-semibold text-foreground">Intensidade do Brilho</span>
                <span className="font-bold text-cyan-300">{manualIntensity}/10</span>
              </div>
              <input
                type="range"
                min={1}
                max={10}
                step={1}
                value={manualIntensity}
                onChange={(e) => setManualIntensity(Number(e.target.value))}
                className="h-2 w-full accent-cyan-400"
              />
              <div className="flex justify-between text-[0.6rem] text-muted-foreground">
                <span>Suave</span>
                <span>Médio</span>
                <span>Extremo</span>
              </div>
            </div>
          </div>

          {/* 5. Toggles Adicionais: Movimento Pendular e Sandevistan */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setManualSwingActive((v) => !v)}
              className={cn(
                "flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition",
                manualSwingActive
                  ? "border-emerald-500/60 bg-emerald-500/20 text-emerald-200"
                  : "border-border bg-card/60 text-muted-foreground hover:text-foreground",
              )}
            >
              ↔️ Balanço de Pêndulo: {manualSwingActive ? "ATIVADO" : "DESATIVADO"}
            </button>

            <button
              type="button"
              onClick={() => setManualSandevistanActive((v) => !v)}
              className={cn(
                "flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition",
                manualSandevistanActive
                  ? "border-cyan-500/60 bg-cyan-500/20 text-cyan-200"
                  : "border-border bg-card/60 text-muted-foreground hover:text-foreground",
              )}
            >
              ⚡ Trilha Sandevistan: {manualSandevistanActive ? "ATIVADO" : "DESATIVADO"}
            </button>
          </div>

          {/* Nome e Botões de Ação */}
          <div className="flex flex-wrap items-center gap-2 border-t border-border/60 pt-3">
            <Input
              value={manualSaveTitle}
              onChange={(e) => setManualSaveTitle(e.target.value)}
              placeholder="Nome do efeito manual..."
              className="h-9 min-w-44 flex-1 text-xs"
            />

            <Button
              type="button"
              onClick={() => handleApplyManualBuilder(false)}
              className="btn-glow h-9 font-bold text-xs"
            >
              <Sparkles className="mr-1.5 size-3.5" />
              Equipar Agora / Aplicar na Prévia
            </Button>

            <Button
              type="button"
              variant="outline"
              onClick={() => handleApplyManualBuilder(true)}
              className="h-9 border-amber-500/50 text-amber-200 hover:bg-amber-500/15 text-xs font-semibold"
            >
              <BookmarkPlus className="mr-1.5 size-3.5" />
              Salvar na Minha Biblioteca
            </Button>
          </div>
        </div>
      ) : null}

      {/* ABA 3: BIBLIOTECA DE IDEIAS & ANIMAÇÕES PRONTAS */}
      {activeTab === "library" ? (
        <div className="space-y-3">
          {/* Filtros por Categoria */}
          <div className="flex flex-wrap items-center gap-1.5 border-b border-border/70 pb-2">
            {[
              { id: "todas", label: "Todas" },
              { id: "prontas", label: "🌀 Animações Prontas" },
              { id: "anime", label: "⚡ Anime & Shonen" },
              { id: "desenhos", label: "🎨 Desenhos & Nostalgia" },
              { id: "militar", label: "🎖️ Militar & Tático" },
              { id: "cosmico", label: "🌌 Cósmico & Mítico" },
              { id: "personalizado", label: "⭐ Meus Efeitos" },
            ].map((f) => {
              const active = libraryFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setLibraryFilter(f.id as SavedEffectCategory | "todas")}
                  className={cn(
                    "rounded-md border px-2.5 py-1 text-[0.68rem] font-bold transition",
                    active
                      ? "border-amber-400 bg-amber-500/20 text-amber-200 shadow-xs"
                      : "border-border bg-background/60 text-muted-foreground hover:border-amber-400/40 hover:text-foreground",
                  )}
                >
                  {f.label}
                </button>
              );
            })}
          </div>

          {/* Grid de Cards da Biblioteca */}
          <div
            className={`grid gap-2 ${
              compact
                ? "max-h-56 overflow-y-auto sm:grid-cols-1"
                : "max-h-72 overflow-y-auto sm:grid-cols-2"
            }`}
          >
            {filteredPresets.map((preset) => (
              <div
                key={preset.id}
                className="flex flex-col justify-between gap-2 rounded-lg border border-border/80 bg-background/80 p-2.5 shadow-xs transition hover:border-primary/50"
              >
                <div className="space-y-1">
                  <div className="flex items-start justify-between gap-1.5">
                    <p className="text-xs font-bold text-foreground">{preset.name}</p>
                    <div className="flex items-center gap-1">
                      <span className="rounded bg-secondary/80 px-1.5 py-0.2 text-[0.58rem] font-bold text-muted-foreground">
                        {preset.effectConfig?.effectDirection === "outward"
                          ? "Para Fora"
                          : "Para Dentro"}
                      </span>
                      {!preset.isBuiltin ? (
                        <button
                          type="button"
                          onClick={() => setSavedList(deleteSavedEffectPreset(preset.id))}
                          className="rounded p-0.5 text-muted-foreground hover:bg-destructive/15 hover:text-destructive"
                          title="Remover efeito da minha biblioteca"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      ) : null}
                    </div>
                  </div>
                  <p className="line-clamp-2 text-[0.66rem] text-muted-foreground">
                    {preset.description}
                  </p>
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {preset.autoAnimations.slice(0, 3).map((anim) => (
                      <span
                        key={anim}
                        className="rounded bg-secondary/80 px-1.5 py-0.5 text-[0.6rem] font-medium text-foreground/90"
                      >
                        {STUDIO_AUTO_ANIM_LABELS[anim]}
                      </span>
                    ))}
                    {preset.internalEffect !== "none" ? (
                      <span className="rounded bg-cyan-500/15 border border-cyan-500/30 px-1.5 py-0.5 text-[0.6rem] font-bold text-cyan-200">
                        {STUDIO_INTERNAL_EFFECTS.find((e) => e.id === preset.internalEffect)
                          ?.label ?? preset.internalEffect}
                      </span>
                    ) : null}
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5 pt-1">
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => applyPreset(preset, false)}
                    className="h-7 flex-1 bg-primary text-[0.68rem] text-primary-foreground hover:bg-primary/90 font-bold"
                  >
                    Equipar / Aplicar
                  </Button>
                  {packageDraftCount > 0 && onApplyToWholePackage ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => applyPreset(preset, true)}
                      className="h-7 text-[0.66rem]"
                    >
                      No Pacote ({packageDraftCount})
                    </Button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
