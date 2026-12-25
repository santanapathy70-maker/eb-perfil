import { useState, type FormEvent } from "react";
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  KeyRound,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";

import {
  OFFICIAL_DISCORD_INVITE_URL,
  TEMP_PASS_DAYS,
  startTemporaryPass,
  useDiscordGateStatus,
  verifyDiscordGateCode,
} from "@/lib/live-hub";
import { BrandMark, GROUP_NAME } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/**
 * Portão de verificação Discord exibido antes de liberar o acesso completo ao app:
 * - Botão 1: "Entrar no Discord" (abre https://discord.gg/zq82apwxQw) + campo de código "EB2026".
 * - Botão 2: "Não tenho conta no Discord" (libera Passe Temporário de 21 dias na primeira vez).
 * Após 21 dias, o app bloqueia novamente exigindo a verificação no Discord.
 */
export function DiscordVerificationGate({ userId, nick }: { userId: string; nick: string }) {
  const gate = useDiscordGateStatus(userId);
  const [codeInput, setCodeInput] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (gate.access === "verified" || gate.access === "temp_active") {
    return null;
  }

  const isExpired = gate.access === "temp_expired";

  function handleVerify(event: FormEvent) {
    event.preventDefault();
    setErrorMsg(null);
    if (!codeInput.trim()) {
      setErrorMsg("Digite o código de verificação do Discord.");
      return;
    }
    const ok = verifyDiscordGateCode(userId, codeInput);
    if (!ok) {
      setErrorMsg("Código inválido. Entre no Discord EB Emperor e digite o código oficial.");
      return;
    }
    setCodeInput("");
    toast.success("Discord verificado! Acesso permanente desbloqueado.");
  }

  function handleTempPass() {
    startTemporaryPass(userId);
    toast.success(`Passe Temporário ativado: ${TEMP_PASS_DAYS} dias de acesso completo!`);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="discord-gate-title"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-background/95 p-4 backdrop-blur-xs"
    >
      <div className="gift-banner-slide max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-primary/50 bg-card p-6 shadow-2xl">
        <div className="flex flex-col items-center text-center">
          <BrandMark className="size-12" />
          <span
            className={`mt-3 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[0.7rem] font-bold uppercase tracking-wider ${
              isExpired
                ? "border-destructive/60 bg-destructive/15 text-destructive"
                : "border-discord/50 bg-discord/15 text-discord"
            }`}
          >
            {isExpired ? (
              <>
                <ShieldAlert className="size-3.5" /> Passe Temporário Expirado
              </>
            ) : (
              <>
                <ShieldCheck className="size-3.5" /> Verificação Oficial
              </>
            )}
          </span>
          <h1
            id="discord-gate-title"
            className="mt-3 font-display text-3xl font-bold uppercase tracking-wide text-foreground"
          >
            {isExpired ? "Hora de Verificar no Discord" : `Bem-vindo ao ${GROUP_NAME}`}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {isExpired ? (
              <>
                @{nick}, seus <strong>{TEMP_PASS_DAYS} dias</strong> de Passe Temporário chegaram ao
                fim. Crie sua conta no Discord, entre no servidor oficial{" "}
                <strong>EB Emperor</strong> e informe o código para continuar usando o app.
              </>
            ) : (
              <>
                @{nick}, entre no servidor oficial do Discord <strong>EB Emperor</strong> para
                desbloquear todas as funções permanentemente.
              </>
            )}
          </p>
        </div>

        <div className="mt-5 space-y-4">
          <Button
            asChild
            className="btn-glow h-12 w-full gap-2 bg-discord text-sm font-bold text-background hover:bg-discord/90"
          >
            <a href={OFFICIAL_DISCORD_INVITE_URL} target="_blank" rel="noopener noreferrer">
              Entrar no Discord <ExternalLink className="size-4" />
            </a>
          </Button>

          <form
            onSubmit={handleVerify}
            className="space-y-2.5 rounded-xl border border-border bg-background/60 p-4"
          >
            <Label
              htmlFor="discord-gate-code"
              className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              <KeyRound className="size-3.5 text-primary" /> Digite o Código de Verificação do
              Discord
            </Label>
            <Input
              id="discord-gate-code"
              placeholder="Ex.: EB2026"
              autoCapitalize="characters"
              autoComplete="off"
              maxLength={24}
              value={codeInput}
              onChange={(e) => {
                setCodeInput(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
            />
            {errorMsg ? (
              <p role="alert" className="text-xs font-medium text-destructive">
                {errorMsg}
              </p>
            ) : null}
            <Button type="submit" className="w-full font-bold">
              Verificar Código
            </Button>
          </form>

          {!isExpired ? (
            <div className="border-t border-border pt-3 text-center">
              <Button
                type="button"
                variant="outline"
                className="w-full font-semibold"
                onClick={handleTempPass}
              >
                Não tenho conta no Discord
              </Button>
              <p className="mt-1.5 text-[0.7rem] text-muted-foreground">
                Libera o acesso completo por {TEMP_PASS_DAYS} dias (3 semanas) de teste.
              </p>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/** Selo discreto exibido no perfil indicando acesso permanente ou dias restantes do Passe Temporário. */
export function TempPassProfileBadge({ userId }: { userId: string }) {
  const gate = useDiscordGateStatus(userId);
  if (gate.access === "verified") {
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-online/40 bg-online/10 px-2 py-0.5 text-[0.7rem] font-semibold text-online">
        <CheckCircle2 className="size-3" /> Discord Verificado
      </span>
    );
  }
  if (gate.access === "temp_active") {
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-primary/40 bg-primary/10 px-2 py-0.5 text-[0.7rem] font-semibold text-primary">
        <Clock className="size-3" /> Passe Temporário: {gate.daysLeft}{" "}
        {gate.daysLeft === 1 ? "dia restante" : "dias restantes"}
      </span>
    );
  }
  return null;
}
