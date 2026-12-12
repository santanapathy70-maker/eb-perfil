import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowLeft,
  ArrowLeftRight,
  Check,
  Copy,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { saveVerifiedSession, type SavedAccount } from "@/lib/auth-storage";
import { connectRobloxAccount, lookupRobloxProfile } from "@/lib/roblox.functions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export type VerifiedAccountResult = {
  tokenHash: string;
  nick: string;
  displayName: string;
  robloxId: number;
  groupRole: string | null;
  rank: string;
  fixedRank: boolean;
  trainingStatus: string;
};

type ChallengeState = {
  name: string;
  displayName: string;
  robloxId: number;
  avatarUrl: string | null;
  code: string;
  challenge: string;
};

export function AccountVerificationDialog({
  open,
  onOpenChange,
  mode,
  targetNick,
  targetDisplayName,
  targetRank,
  targetRobloxId,
  onVerified,
  onBack,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: "exit" | "switch";
  targetNick: string;
  targetDisplayName?: string | null;
  targetRank?: string | null;
  targetRobloxId?: number | null;
  onVerified: (result: VerifiedAccountResult) => Promise<void> | void;
  onBack?: () => void;
}) {
  const lookup = useServerFn(lookupRobloxProfile);
  const connect = useServerFn(connectRobloxAccount);
  const [challengeData, setChallengeData] = useState<ChallengeState | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const requestChallenge = useMutation({
    mutationFn: async () => {
      const identifier =
        targetRobloxId && Number.isFinite(targetRobloxId) && targetRobloxId > 0
          ? String(targetRobloxId)
          : targetNick.trim();
      const result = await lookup({ data: { nick: identifier } });
      if (result.status === "not_found") {
        throw new Error("Conta do Roblox não encontrada para verificação.");
      }
      if (result.status === "unavailable") {
        throw new Error("O Roblox não respondeu agora. Tente gerar o código novamente.");
      }
      return result;
    },
    onSuccess: (result) => {
      setCopied(false);
      setLookupError(null);
      setChallengeData(result);
    },
    onError: (err) => {
      setChallengeData(null);
      setLookupError(err.message);
    },
  });

  const verifyChallenge = useMutation({
    mutationFn: async (challenge: string) => {
      const result = await connect({ data: { challenge } });
      if (result.status !== "connected") {
        const messages = {
          code_missing:
            "Não achamos o código na Bio desse perfil. Cole o código no “Sobre” do Roblox, salve e tente de novo.",
          expired: "Esse código expirou. Gere um novo código para continuar.",
          unavailable: "Não foi possível verificar agora. Tente novamente em instantes.",
        } as const;
        if (result.status === "expired") {
          setChallengeData(null);
        }
        throw new Error(messages[result.status]);
      }
      await onVerified(result);
      return result;
    },
    onError: (err) => toast.error(err.message),
  });

  useEffect(() => {
    if (!open || !targetNick) {
      setChallengeData(null);
      setLookupError(null);
      setCopied(false);
      return;
    }
    requestChallenge.mutate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, targetNick, targetRobloxId]);

  async function copyCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
    } catch {
      toast.error("Não deu para copiar. Selecione o código e copie manualmente.");
    }
  }

  const isExit = mode === "exit";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[calc(100vw-2rem)] rounded-xl sm:max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-2">
            {onBack ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-8 shrink-0"
                onClick={onBack}
                aria-label="Voltar para lista de contas"
              >
                <ArrowLeft className="size-4" />
              </Button>
            ) : null}
            <div>
              <DialogTitle className="flex items-center gap-2 font-display text-2xl uppercase tracking-wide">
                <ShieldCheck className="size-5 text-primary" />
                {isExit ? "Confirmar Saída da Conta" : "Verificar Conta"}
              </DialogTitle>
              <DialogDescription>
                {isExit
                  ? `Por segurança, confirme o código de verificação de @${targetNick} antes de sair.`
                  : `Confirme o código de verificação na bio de @${targetNick} antes de liberar o acesso ao painel.`}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex items-center gap-3 rounded-lg border border-border bg-background/70 p-3">
            {challengeData?.avatarUrl ? (
              <img
                src={challengeData.avatarUrl}
                alt={`Avatar de ${challengeData.displayName}`}
                width={48}
                height={48}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                className="size-12 shrink-0 rounded-lg border border-border bg-card object-cover"
              />
            ) : (
              <div className="grid size-12 shrink-0 place-items-center rounded-lg border border-border bg-card">
                <UserRound className="size-6 text-muted-foreground" />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate font-display text-xl font-bold leading-tight">
                {challengeData?.displayName ?? targetDisplayName ?? targetNick}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                @{targetNick}
                {targetRank ? ` · ${targetRank}` : ""}
              </p>
            </div>
          </div>

          {requestChallenge.isPending ? (
            <div className="rounded-lg border border-border bg-background/60 p-4 text-center text-sm text-muted-foreground">
              Gerando código de verificação seguro…
            </div>
          ) : lookupError || !challengeData ? (
            <div className="space-y-3 rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm">
              <p className="flex items-start gap-2 text-destructive">
                <ShieldAlert className="mt-0.5 size-4 shrink-0" />
                <span>{lookupError ?? "Código expirado ou indisponível."}</span>
              </p>
              <Button
                type="button"
                variant="secondary"
                className="w-full"
                onClick={() => requestChallenge.mutate()}
              >
                <RefreshCw className="size-4" /> Gerar novo código
              </Button>
            </div>
          ) : (
            <>
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Seu código de verificação
                </p>
                <div className="mt-1.5 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-lg border border-primary/40 bg-background p-2 pl-4">
                  <output
                    aria-label="Código de verificação"
                    className="select-all font-display text-3xl font-bold tracking-[0.2em] text-primary"
                  >
                    {challengeData.code}
                  </output>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => void copyCode(challengeData.code)}
                  >
                    {copied ? <Check /> : <Copy />}
                    {copied ? "Copiado" : "Copiar"}
                  </Button>
                </div>
              </div>

              <ol className="list-decimal space-y-1 pl-5 text-xs text-muted-foreground">
                <li>
                  Acesse o perfil <strong>@{challengeData.name}</strong> no Roblox e edite o campo{" "}
                  <strong>“Sobre”</strong>.
                </li>
                <li>Cole o código acima na descrição e salve.</li>
                <li>
                  Clique abaixo para validar e {isExit ? "sair da conta" : "acessar o painel"}.
                </li>
              </ol>

              <div className="flex flex-col gap-2">
                <Button
                  type="button"
                  size="lg"
                  className="btn-glow w-full font-semibold"
                  disabled={verifyChallenge.isPending}
                  onClick={() => verifyChallenge.mutate(challengeData.challenge)}
                >
                  {verifyChallenge.isPending
                    ? "Verificando…"
                    : isExit
                      ? "Verificar Código e Sair"
                      : "Verificar Código e Entrar"}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={requestChallenge.isPending || verifyChallenge.isPending}
                  onClick={() => requestChallenge.mutate()}
                >
                  <RefreshCw className="size-3.5" /> Gerar outro código
                </Button>
              </div>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function SwitchAccountDialog({
  open,
  onOpenChange,
  accounts,
  currentRobloxId,
  currentUserId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accounts: SavedAccount[];
  currentRobloxId: number | null;
  currentUserId: string;
}) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const [selected, setSelected] = useState<SavedAccount | null>(null);

  useEffect(() => {
    if (!open) setSelected(null);
  }, [open]);

  if (selected) {
    return (
      <AccountVerificationDialog
        open={open}
        onOpenChange={onOpenChange}
        mode="switch"
        targetNick={selected.nick}
        targetDisplayName={selected.displayName}
        targetRank={selected.rank}
        targetRobloxId={selected.robloxId}
        onBack={() => setSelected(null)}
        onVerified={async (result) => {
          const { data: otpData, error } = await supabase.auth.verifyOtp({
            token_hash: result.tokenHash,
            type: "magiclink",
          });
          if (error) {
            throw new Error("Não foi possível liberar o acesso da conta escolhida.");
          }
          const verifiedUser = otpData.user ?? (await supabase.auth.getUser()).data.user;
          if (!verifiedUser) {
            throw new Error("A sessão da conta escolhida não pôde ser confirmada.");
          }
          saveVerifiedSession({
            verified: true,
            userId: verifiedUser.id,
            email: verifiedUser.email ?? `roblox-${result.robloxId}@ebperfil.local`,
            nick: result.nick,
            robloxId: result.robloxId,
            displayName: result.displayName,
            groupRole: result.groupRole,
            rank: result.rank,
            fixedRank: result.fixedRank,
            trainingStatus: result.trainingStatus,
            accessToken: otpData.session?.access_token ?? `mock-access-${verifiedUser.id}`,
            verifiedAt: new Date().toISOString(),
          });
          await queryClient.cancelQueries();
          queryClient.clear();
          await queryClient.invalidateQueries();
          await router.invalidate();
          onOpenChange(false);
          toast.success(`Conta alterada para @${result.nick}!`);
        }}
      />
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[calc(100vw-2rem)] rounded-xl sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-display text-2xl uppercase tracking-wide">
            <ArrowLeftRight className="size-5 text-primary" /> Trocar de Conta
          </DialogTitle>
          <DialogDescription>
            Escolha uma das contas salvas neste dispositivo. Por segurança, você passará pela etapa
            de verificação por código antes de acessar o painel da conta escolhida.
          </DialogDescription>
        </DialogHeader>

        <ul className="space-y-2">
          {accounts.map((account) => {
            const isCurrent =
              (currentRobloxId !== null && account.robloxId === currentRobloxId) ||
              account.userId === currentUserId;
            return (
              <li key={`${account.robloxId}-${account.userId}`}>
                <button
                  type="button"
                  disabled={isCurrent}
                  onClick={() => setSelected(account)}
                  className={`flex w-full items-center justify-between gap-3 rounded-xl border p-3 text-left transition-colors ${
                    isCurrent
                      ? "border-primary/50 bg-primary/10 opacity-90"
                      : "border-border bg-background/70 hover:border-primary/60 hover:bg-background"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="grid size-10 shrink-0 place-items-center rounded-lg border border-border bg-card font-display text-lg font-bold uppercase text-primary">
                      {account.nick.slice(0, 2)}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-display text-lg font-bold leading-tight">
                        {account.displayName}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        @{account.nick} · {account.rank}
                      </p>
                    </div>
                  </div>
                  {isCurrent ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-primary/40 bg-primary/15 px-2 py-1 text-[0.7rem] font-semibold text-primary">
                      <UserCheck className="size-3.5" /> Atual
                    </span>
                  ) : (
                    <span className="shrink-0 rounded-md border border-border bg-card px-2.5 py-1 text-xs font-semibold text-primary">
                      Verificar →
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
