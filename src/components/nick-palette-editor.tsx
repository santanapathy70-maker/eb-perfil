import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Crown, Eraser, Palette, Sparkles } from "lucide-react";
import { toast } from "sonner";

import type { CustomNickPalette, NickPaletteMode } from "@/lib/app-types";
import { PRISM_PALETTE, sanitizeNickPalette } from "@/lib/studio";
import { rpcCall } from "@/lib/queries";
import { NickDisplay } from "@/components/member-avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";

const QUICK_PRESETS: Array<{
  label: string;
  color1: string;
  color2: string;
  mode: NickPaletteMode;
}> = [
  { label: "Ouro Imperial", color1: "#fde047", color2: "#ea580c", mode: "gradient" },
  { label: "Esmeralda EB", color1: "#4ade80", color2: "#14b8a6", mode: "gradient" },
  { label: "Cyber Ciano", color1: "#22d3ee", color2: "#3b82f6", mode: "gradient" },
  { label: "Fogo Carmesim", color1: "#f97316", color2: "#ef4444", mode: "gradient" },
  { label: "Roxo Real", color1: "#c084fc", color2: "#ec4899", mode: "gradient" },
  { label: "Branco Puro", color1: "#f8fafc", color2: "#94a3b8", mode: "solid" },
];

const DEFAULT_DRAFT: CustomNickPalette = {
  mode: "gradient",
  color1: "#fde047",
  color2: "#22d3ee",
  glow: true,
  pulse: false,
  letterColors: [...PRISM_PALETTE],
};

/**
 * Editor de Paleta de Cores Individual do Nick.
 * Todos os jogadores podem personalizar cor sólida, degradê de 2 cores, brilho e pulso;
 * o Modo Prismático Creator (cores por letra + onda prismática) é bloqueado apenas para a conta Creator.
 */
export function NickPaletteEditor({
  nick,
  currentPalette,
  isCreator,
  hasActiveShopEffect,
}: {
  nick: string;
  currentPalette: CustomNickPalette | null | undefined;
  isCreator: boolean;
  hasActiveShopEffect?: boolean;
}) {
  const qc = useQueryClient();
  const initial = currentPalette ? sanitizeNickPalette(currentPalette, isCreator) : DEFAULT_DRAFT;
  const [draft, setDraft] = useState<CustomNickPalette>(initial ?? DEFAULT_DRAFT);

  const chars = Array.from(nick || "Militar");
  const visibleLetterSlots = Math.max(4, Math.min(16, chars.length));

  const saveMut = useMutation({
    mutationFn: async (palette: CustomNickPalette | null) => {
      await rpcCall(
        "save_nick_palette",
        {
          _palette: palette as unknown as Record<string, unknown> | null,
        },
        "Erro ao salvar paleta.",
      );
    },
    onSuccess: (_data, palette) => {
      toast.success(
        palette
          ? "Paleta de cores do Nick salva globalmente!"
          : "Paleta removida. Nick voltou ao estilo padrão.",
      );
      qc.invalidateQueries({ queryKey: ["me"] });
      qc.invalidateQueries({ queryKey: ["directory"] });
      qc.invalidateQueries({ queryKey: ["community-chat"] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Erro ao salvar paleta."),
  });

  const setLetterColor = (idx: number, hex: string) => {
    setDraft((prev) => {
      const next = [...prev.letterColors];
      while (next.length <= idx) {
        next.push(PRISM_PALETTE[next.length % PRISM_PALETTE.length] ?? "#fde047");
      }
      next[idx] = hex;
      return { ...prev, letterColors: next.slice(0, 24) };
    });
  };

  return (
    <Card className="border-primary/25 bg-card/80">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Palette className="size-4 text-primary" />
              Paleta de Cores do Nick
            </CardTitle>
            <CardDescription>
              Personalize as cores do seu nome exibido no Perfil, Militares, Diretório e Chat.
            </CardDescription>
          </div>
          {currentPalette ? (
            <span className="rounded-md border border-primary/40 bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
              Paleta Ativa
            </span>
          ) : null}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {hasActiveShopEffect ? (
          <p className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            Você está com um efeito de Nick da loja equipado. Ao clicar em{" "}
            <strong>Salvar Paleta</strong>, sua paleta personalizada passará a ser exibida
            automaticamente.
          </p>
        ) : null}

        {/* Pré-visualização ao vivo */}
        <div className="rounded-xl border border-border/80 bg-background/80 px-4 py-4 text-center">
          <p className="mb-1 text-[0.7rem] font-semibold uppercase tracking-wider text-muted-foreground">
            Pré-visualização ao vivo
          </p>
          <div className="flex min-h-9 items-center justify-center">
            <NickDisplay
              name={nick || "Militar"}
              customPalette={draft}
              allowCreatorPrismatic={isCreator}
              className="text-xl sm:text-2xl"
            />
          </div>
        </div>

        {/* Modos */}
        <div className="space-y-1.5">
          <Label>Modo de Cor</Label>
          <div className="grid gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setDraft((d) => ({ ...d, mode: "solid" }))}
              className={`min-h-11 rounded-lg border px-3 py-2 text-left text-xs font-semibold transition ${
                draft.mode === "solid"
                  ? "border-primary bg-primary/15 text-primary"
                  : "border-border/70 bg-background/60 text-muted-foreground hover:border-primary/40"
              }`}
            >
              Cor Sólida Individual
            </button>
            <button
              type="button"
              onClick={() => setDraft((d) => ({ ...d, mode: "gradient" }))}
              className={`min-h-11 rounded-lg border px-3 py-2 text-left text-xs font-semibold transition ${
                draft.mode === "gradient"
                  ? "border-primary bg-primary/15 text-primary"
                  : "border-border/70 bg-background/60 text-muted-foreground hover:border-primary/40"
              }`}
            >
              Degradê Animado (2 Cores)
            </button>

            {isCreator ? (
              <>
                <button
                  type="button"
                  onClick={() => setDraft((d) => ({ ...d, mode: "creator_prismatic_letters" }))}
                  className={`min-h-11 rounded-lg border px-3 py-2 text-left text-xs font-semibold transition ${
                    draft.mode === "creator_prismatic_letters"
                      ? "border-amber-400 bg-amber-500/15 text-amber-200"
                      : "border-amber-500/35 bg-background/60 text-amber-300/80 hover:border-amber-400/70"
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Crown className="size-3.5 text-amber-300" />
                    Modo Prismático Creator · Letra por Letra
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setDraft((d) => ({ ...d, mode: "creator_prismatic_wave" }))}
                  className={`min-h-11 rounded-lg border px-3 py-2 text-left text-xs font-semibold transition ${
                    draft.mode === "creator_prismatic_wave"
                      ? "border-amber-400 bg-amber-500/15 text-amber-200"
                      : "border-amber-500/35 bg-background/60 text-amber-300/80 hover:border-amber-400/70"
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Sparkles className="size-3.5 text-amber-300" />
                    Modo Prismático Creator · Onda Arco-Íris
                  </span>
                </button>
              </>
            ) : null}
          </div>
        </div>

        {/* Seletores de cor */}
        {draft.mode === "solid" || draft.mode === "gradient" ? (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex items-center justify-between gap-3 rounded-lg border border-border/70 bg-background/60 px-3 py-2">
                <Label htmlFor="nick-c1" className="text-xs">
                  {draft.mode === "solid" ? "Cor Principal" : "Cor 1 (Início)"}
                </Label>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs text-muted-foreground">{draft.color1}</span>
                  <input
                    id="nick-c1"
                    type="color"
                    value={draft.color1}
                    onChange={(e) => setDraft((d) => ({ ...d, color1: e.target.value }))}
                    className="h-9 w-11 cursor-pointer rounded border border-border bg-transparent"
                  />
                </div>
              </div>

              {draft.mode === "gradient" ? (
                <div className="flex items-center justify-between gap-3 rounded-lg border border-border/70 bg-background/60 px-3 py-2">
                  <Label htmlFor="nick-c2" className="text-xs">
                    Cor 2 (Fim)
                  </Label>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-muted-foreground">{draft.color2}</span>
                    <input
                      id="nick-c2"
                      type="color"
                      value={draft.color2}
                      onChange={(e) => setDraft((d) => ({ ...d, color2: e.target.value }))}
                      className="h-9 w-11 cursor-pointer rounded border border-border bg-transparent"
                    />
                  </div>
                </div>
              ) : null}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {QUICK_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() =>
                    setDraft((d) => ({
                      ...d,
                      mode: preset.mode,
                      color1: preset.color1,
                      color2: preset.color2,
                    }))
                  }
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-border/70 bg-background/70 px-2.5 py-1 text-xs font-medium hover:border-primary/50"
                >
                  <span
                    className="size-3 rounded-full border border-white/30"
                    style={{
                      background:
                        preset.mode === "gradient"
                          ? `linear-gradient(135deg, ${preset.color1}, ${preset.color2})`
                          : preset.color1,
                    }}
                  />
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {isCreator && draft.mode === "creator_prismatic_letters" ? (
          <div className="space-y-2 rounded-lg border border-amber-500/35 bg-amber-500/5 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label className="text-xs text-amber-200">
                Cores Individuais por Letra (Creator Exclusivo)
              </Label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setDraft((d) => ({ ...d, letterColors: [...PRISM_PALETTE] }))}
              >
                Padrão Arco-Íris
              </Button>
            </div>
            <div className="flex flex-wrap gap-2">
              {Array.from({ length: visibleLetterSlots }).map((_, idx) => {
                const ch = chars[idx] ?? String(idx + 1);
                const val =
                  draft.letterColors[idx % Math.max(1, draft.letterColors.length)] ??
                  PRISM_PALETTE[idx % PRISM_PALETTE.length] ??
                  "#fde047";
                return (
                  <label
                    key={idx}
                    className="flex cursor-pointer flex-col items-center gap-1 rounded-md border border-border/70 bg-background/80 px-2 py-1.5 text-xs"
                  >
                    <span className="font-mono font-bold">{ch === " " ? "␣" : ch}</span>
                    <input
                      type="color"
                      value={val}
                      onChange={(e) => setLetterColor(idx, e.target.value)}
                      className="h-7 w-9 cursor-pointer rounded border border-border bg-transparent"
                    />
                  </label>
                );
              })}
            </div>
          </div>
        ) : null}

        {/* Opções de Brilho e Pulso */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setDraft((d) => ({ ...d, glow: !d.glow }))}
            className={`min-h-10 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
              draft.glow
                ? "border-primary bg-primary/15 text-primary"
                : "border-border/70 bg-background/60 text-muted-foreground"
            }`}
          >
            {draft.glow ? "✓ Brilho Neon Ativo" : "Brilho Neon Desligado"}
          </button>
          <button
            type="button"
            onClick={() => setDraft((d) => ({ ...d, pulse: !d.pulse }))}
            className={`min-h-10 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
              draft.pulse
                ? "border-primary bg-primary/15 text-primary"
                : "border-border/70 bg-background/60 text-muted-foreground"
            }`}
          >
            {draft.pulse ? "✓ Animação Pulso Ativa" : "Animação Pulso Desligada"}
          </button>
        </div>

        {/* Botões de ação */}
        <div className="flex flex-wrap gap-2 pt-1">
          <Button
            type="button"
            disabled={saveMut.isPending}
            onClick={() => saveMut.mutate(draft)}
            className="min-h-11 flex-1 sm:flex-none"
          >
            <Palette className="size-4" />
            {saveMut.isPending ? "Salvando..." : "Salvar Paleta do Nick"}
          </Button>
          {currentPalette ? (
            <Button
              type="button"
              variant="outline"
              disabled={saveMut.isPending}
              onClick={() => saveMut.mutate(null)}
              className="min-h-11"
            >
              <Eraser className="size-4" />
              Remover Paleta
            </Button>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
