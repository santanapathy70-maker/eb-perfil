import { useState, type FormEvent } from "react";
import { Copy, ExternalLink, Gift, Radio, Sparkles } from "lucide-react";
import { toast } from "sonner";

import { ALL_DIVISIONS } from "@/lib/divisions";
import {
  GIFT_REWARD_TIERS,
  getGiftTierDef,
  registerTikTokGiftAndCode,
  saveLiveState,
  useLiveGiftAnnouncements,
  useLiveState,
  type TikTokGiftTier,
} from "@/lib/live-hub";
import { ALL_RANK_NAMES } from "@/lib/ranks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";

const SELECT_CLASS =
  "h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring";

export function CreatorLiveAdminPanel({ userId, nick }: { userId: string; nick: string }) {
  const liveState = useLiveState();
  const { rewardCodes } = useLiveGiftAnnouncements();

  const [isLive, setIsLive] = useState(liveState.isLive);
  const [streamUrl, setStreamUrl] = useState(liveState.streamUrl);
  const [title, setTitle] = useState(liveState.title);
  const [notice, setNotice] = useState(liveState.notice);

  const [giftTier, setGiftTier] = useState<TikTokGiftTier>("rosquinha");
  const [viewerHandle, setViewerHandle] = useState("");
  const [customCode, setCustomCode] = useState("");
  const [selectedRank, setSelectedRank] = useState("");
  const [selectedDivision, setSelectedDivision] = useState("");
  const [submittingGift, setSubmittingGift] = useState(false);

  const tierDef = getGiftTierDef(giftTier);

  function handleSaveLive(nextLive?: boolean) {
    const targetLive = nextLive ?? isLive;
    const res = saveLiveState({
      isLive: targetLive,
      streamUrl,
      title,
      notice,
      updatedBy: nick,
    });
    if (!res.ok) {
      toast.error(res.error ?? "Não foi possível atualizar o status da live.");
      return;
    }
    setIsLive(targetLive);
    toast.success(
      targetLive
        ? "🔴 Modo AO VIVO ativado! Selo vermelho visível para todos."
        : "Modo AO VIVO desativado.",
    );
  }

  async function handleRegisterGift(event: FormEvent) {
    event.preventDefault();
    setSubmittingGift(true);
    try {
      const { rewardCode } = await registerTikTokGiftAndCode({
        giftTier,
        viewerHandle,
        customCode,
        rank: selectedRank || null,
        division: selectedDivision || null,
        createdBy: nick,
        createdByUserId: userId,
      });
      setViewerHandle("");
      setCustomCode("");
      toast.success(
        `🎉 Presente anunciado! Código ${rewardCode.code} gerado e pronto para resgate.`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao registrar presente.");
    } finally {
      setSubmittingGift(false);
    }
  }

  function copyCode(code: string) {
    void navigator.clipboard?.writeText(code).then(
      () => toast.success(`Código ${code} copiado!`),
      () => toast.error("Não foi possível copiar o código."),
    );
  }

  return (
    <div className="space-y-4">
      {/* Interruptor "ESTOU AO VIVO AGORA" */}
      <section className="rounded-xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 font-display text-lg font-bold uppercase tracking-wide">
              <Radio className={`size-5 ${isLive ? "text-destructive" : "text-primary"}`} />
              Painel do Criador — Modo Ao Vivo
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Quando ativo, um selo vermelho pulsante &quot;AO VIVO&quot; aparece no topo da tela
              inicial para todos os usuários.
            </p>
          </div>
          <div className="flex items-center gap-2.5 rounded-lg border border-border bg-background/60 px-3 py-2">
            <span
              className={`text-xs font-bold uppercase ${isLive ? "text-destructive" : "text-muted-foreground"}`}
            >
              {isLive ? "AO VIVO AGORA" : "OFFLINE"}
            </span>
            <Switch
              aria-label="ESTOU AO VIVO AGORA"
              checked={isLive}
              onCheckedChange={(checked) => handleSaveLive(checked)}
            />
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSaveLive();
          }}
          className="mt-4 space-y-3"
        >
          <div className="space-y-1">
            <Label htmlFor="live-title">Título da transmissão</Label>
            <Input
              id="live-title"
              placeholder="Ex.: Live Oficial EB Emperor — Sorteio de Kits!"
              maxLength={80}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="live-stream-url">Link da transmissão (TikTok ou YouTube)</Label>
            <Input
              id="live-stream-url"
              type="url"
              placeholder="https://www.tiktok.com/@seu_perfil/live"
              value={streamUrl}
              onChange={(e) => setStreamUrl(e.target.value)}
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="live-notice">Aviso rápido da live</Label>
            <Textarea
              id="live-notice"
              rows={2}
              maxLength={220}
              placeholder="Ex.: Entra no chat da aba Live para receber EB Coins!"
              value={notice}
              onChange={(e) => setNotice(e.target.value)}
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <Button type="submit" className="font-semibold">
              Salvar Configurações da Live
            </Button>
            {liveState.streamUrl ? (
              <Button asChild variant="outline">
                <a href={liveState.streamUrl} target="_blank" rel="noopener noreferrer">
                  Abrir Link <ExternalLink className="size-3.5" />
                </a>
              </Button>
            ) : null}
          </div>
        </form>
      </section>

      {/* Sistema de Anúncio e Gerador de Códigos de Prêmio */}
      <section className="rounded-xl border border-primary/40 bg-card p-5">
        <h2 className="flex items-center gap-2 font-display text-lg font-bold uppercase tracking-wide text-primary">
          <Gift className="size-5" /> Registrar Presente da Live (TikTok)
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Ao confirmar, um banner animado &quot;NOVO PRESENTE RECEBIDO!&quot; aparece no topo do app
          e um código único resgatável é gerado automaticamente.
        </p>

        <form onSubmit={(e) => void handleRegisterGift(e)} className="mt-4 space-y-3">
          <div className="grid gap-2 sm:grid-cols-3">
            {GIFT_REWARD_TIERS.map((tier) => {
              const selected = giftTier === tier.tier;
              return (
                <button
                  key={tier.tier}
                  type="button"
                  onClick={() => setGiftTier(tier.tier)}
                  className={`rounded-xl border p-3 text-left transition-colors ${
                    selected
                      ? "border-primary bg-primary/15 text-foreground"
                      : "border-border bg-background/60 text-muted-foreground hover:border-primary/40"
                  }`}
                >
                  <p className="font-display text-base font-bold uppercase">
                    {tier.emoji} {tier.label}
                  </p>
                  <p className="mt-0.5 text-[0.7rem]">{tier.shortTag}</p>
                </button>
              );
            })}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="gift-viewer-handle">@ do Espectador (TikTok)</Label>
              <Input
                id="gift-viewer-handle"
                placeholder="@espectador_eb"
                maxLength={40}
                value={viewerHandle}
                onChange={(e) => setViewerHandle(e.target.value)}
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="gift-custom-code">Código (opcional — gera automático)</Label>
              <Input
                id="gift-custom-code"
                placeholder="Ex.: GALAXIA-VIP2026"
                autoCapitalize="characters"
                maxLength={24}
                value={customCode}
                onChange={(e) => setCustomCode(e.target.value.toUpperCase())}
              />
            </div>
          </div>

          {tierDef.grantsRank || tierDef.grantsDivision ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {tierDef.grantsRank ? (
                <div className="space-y-1">
                  <Label htmlFor="gift-rank">Patente do Prêmio</Label>
                  <select
                    id="gift-rank"
                    className={SELECT_CLASS}
                    value={selectedRank}
                    onChange={(e) => setSelectedRank(e.target.value)}
                  >
                    <option value="">Opcional / definir depois</option>
                    {ALL_RANK_NAMES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}

              {tierDef.grantsDivision ? (
                <div className="space-y-1">
                  <Label htmlFor="gift-division">Divisão do Prêmio</Label>
                  <select
                    id="gift-division"
                    className={SELECT_CLASS}
                    value={selectedDivision}
                    onChange={(e) => setSelectedDivision(e.target.value)}
                  >
                    <option value="">Opcional / definir depois</option>
                    {ALL_DIVISIONS.map((d) => (
                      <option key={d.code} value={d.code}>
                        {d.short}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
            </div>
          ) : null}

          <Button type="submit" className="btn-glow w-full font-bold" disabled={submittingGift}>
            <Sparkles className="size-4" />
            {submittingGift ? "Anunciando…" : "Confirmar e Anunciar Presente"}
          </Button>
        </form>

        {rewardCodes.length > 0 ? (
          <div className="mt-5 border-t border-border pt-4">
            <h3 className="font-display text-sm font-bold uppercase tracking-wider text-muted-foreground">
              Códigos Gerados Recentemente ({rewardCodes.length})
            </h3>
            <ul className="mt-2 space-y-2">
              {rewardCodes.slice(0, 12).map((rc) => (
                <li
                  key={rc.code}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-background/60 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-mono font-bold text-primary">
                      {rc.giftEmoji} {rc.code}{" "}
                      <span className="font-sans font-normal text-muted-foreground">
                        · @{rc.viewerHandle} · {rc.isGlobal ? "Global" : "Individual"} ({rc.uses}/
                        {rc.maxUses})
                      </span>
                    </p>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => copyCode(rc.code)}>
                    <Copy className="size-3.5" /> Copiar
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>
    </div>
  );
}
