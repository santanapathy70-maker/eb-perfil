import { useEffect, useState } from "react";
import { BookmarkPlus, Layers, Loader2, Send, Sparkles, Trash2, Wand2, Zap } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { generatePackageEffectsAi } from "@/lib/ai.functions";
import {
  deleteSavedEffectPreset,
  getSavedEffectsLibrary,
  saveEffectPreset,
  subscribeEffectsLibrary,
  type SavedEffectPreset,
} from "@/lib/effects-library";
import {
  DEFAULT_SANDEVISTAN_COLORS,
  parseEffectAiCommand,
  sanitizeAutoAnimations,
  sanitizeStudioEffectConfig,
  STUDIO_AUTO_ANIM_LABELS,
  STUDIO_KIND_LABELS,
  type StudioAutoAnimEffect,
  type StudioColorId,
  type StudioEffectConfig,
  type StudioInternalEffectId,
  type StudioInternalIconId,
  type StudioItemKind,
  type StudioNickTextStyle,
} from "@/lib/studio";

export interface AppliedStudioEffectsPayload {
  autoAnimations: StudioAutoAnimEffect[];
  internalEffect: StudioInternalEffectId;
  effectConfig: StudioEffectConfig;
  innerColor?: StudioColorId;
  borderColor?: StudioColorId;
  nickTextStyle?: StudioNickTextStyle;
  internalIcon?: StudioInternalIconId;
  label?: string;
}

type ChatBubble = {
  id: string;
  role: "user" | "assistant";
  text: string;
  presetName?: string;
};

const QUICK_EFFECT_PROMPTS = [
  "Quero uma animação oscilando para lá e para cá junto com o efeito do Sandevistan ativando",
  "Sandevistan ciano, verde e roxo com varredura neon rápida",
  "Balanço pendular suave + partículas flutuantes e brasas douradas",
  "Efeito nebulosa cósmica com letras prismáticas e pulso luminoso",
] as const;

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
  const [prompt, setPrompt] = useState("");
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatBubble[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "Descreva qualquer animação ou efeito em camadas (ex: Sandevistan multicor + balanço pendular para lá e para cá). Aplico direto na Prévia ao Vivo acima!",
    },
  ]);
  const [savedList, setSavedList] = useState<SavedEffectPreset[]>(() => getSavedEffectsLibrary());
  const [saveName, setSaveName] = useState("Sandevistan + Balanço Custom");
  const [lastPrompt, setLastPrompt] = useState("");
  const [saveStatus, setSaveStatus] = useState<string | null>(null);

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
      autoAnimations: currentAutoAnimations,
      internalEffect: currentInternalEffect,
      effectConfig: normalizedConfig,
    });
    setSavedList(next);
    setSaveStatus(`"${name}" salvo em Meus Efeitos!`);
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
      setSaveStatus(`Efeito "${preset.name}" aplicado na prévia!`);
    }
  }

  return (
    <div className="space-y-3 rounded-xl border border-cyan-500/35 bg-gradient-to-br from-cyan-500/8 via-card to-purple-500/8 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="grid size-7 place-items-center rounded-lg bg-cyan-500/20 text-cyan-300">
            <Wand2 className="size-4" />
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-cyan-300">
              IA de Efeitos &amp; Animações em Camadas
            </p>
            <p className="text-[0.68rem] text-muted-foreground">
              Gera movimento pendular, Sandevistan multicor e camadas direto em{" "}
              <span className="font-semibold text-foreground">
                {STUDIO_KIND_LABELS[targetKind]}
              </span>
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 rounded-md border border-cyan-500/35 bg-cyan-500/15 px-2 py-0.5 text-[0.65rem] font-bold text-cyan-200">
          <Layers className="size-3" />
          Tempo Real
        </span>
      </div>

      {/* Chat Conversacional Rápido */}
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

      {/* Chips de Sugestões Combinadas */}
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

      {/* Input da IA de Efeitos */}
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
          placeholder="Ex: quero uma animação oscilando para lá e para cá junto com o Sandevistan..."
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

      {/* Controles Diretos de Camadas (Swing + Sandevistan) */}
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
                  updateConfigPatch({ swingAngleDeg: Number(e.target.value) }, "swing_oscillate")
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
                  ? Array.from(new Set<StudioInternalEffectId>(["sandevistan", ...currentLayers]))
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

      {/* Salvar Efeito Atual na Biblioteca */}
      <div className="flex flex-wrap items-center gap-2 border-t border-border/60 pt-2.5">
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
          Salvar Efeito na Biblioteca
        </Button>
        {packageDraftCount > 0 && onApplyToWholePackage ? (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() =>
              onApplyToWholePackage({
                autoAnimations: currentAutoAnimations,
                internalEffect: currentInternalEffect,
                effectConfig: normalizedConfig,
                label: "Camadas Atuais",
              })
            }
            className="h-8 shrink-0 text-[0.7rem]"
          >
            Aplicar em Todos ({packageDraftCount})
          </Button>
        ) : null}
      </div>

      {saveStatus ? (
        <p className="rounded-md bg-emerald-500/15 px-2.5 py-1 text-[0.7rem] font-medium text-emerald-300">
          {saveStatus}
        </p>
      ) : null}

      {/* Biblioteca: Meus Efeitos e Animações Salvos */}
      <div className="space-y-2 border-t border-border/60 pt-2.5">
        <div className="flex items-center justify-between">
          <p className="text-[0.7rem] font-bold uppercase tracking-wider text-amber-300">
            Meus Efeitos e Animações Salvos ({savedList.length})
          </p>
          <span className="text-[0.65rem] text-muted-foreground">Clique para aplicar 1-clique</span>
        </div>

        <div
          className={`grid gap-2 ${
            compact
              ? "max-h-44 overflow-y-auto sm:grid-cols-1"
              : "max-h-52 overflow-y-auto sm:grid-cols-2"
          }`}
        >
          {savedList.map((preset) => (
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
                  {preset.autoAnimations.slice(0, 4).map((anim) => (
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
  );
}
