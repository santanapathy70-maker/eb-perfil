import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Check, Copy, KeyRound, LogIn, ShieldCheck, Trash2, UserRound } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import {
  clearVerifiedSession,
  readSavedAccounts,
  removeSavedAccount,
  saveVerifiedSession,
  subscribeSavedAccounts,
  type SavedAccount,
} from "@/lib/auth-storage";
import {
  connectRobloxAccount,
  lookupRobloxProfile,
  reconnectSavedAccount,
} from "@/lib/roblox.functions";
import { BrandMark, GROUP_ID, GROUP_NAME } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/auth")({
  ssr: false,
  beforeLoad: async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    if (sessionData.session?.user) {
      throw redirect({ to: "/painel", replace: true });
    }
    const { data } = await supabase.auth.getUser();
    if (data.user) {
      throw redirect({ to: "/painel", replace: true });
    }
    clearVerifiedSession();
  },
  head: () => ({
    meta: [
      { title: "Conectar Conta — EB Perfil" },
      { name: "description", content: "Conecte sua conta do Roblox para acessar o EB Perfil." },
      { property: "og:title", content: "Conectar Conta — EB Perfil" },
      {
        property: "og:description",
        content: "Conecte sua conta do Roblox para acessar o EB Perfil.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ConnectPage,
});

type FoundProfile = {
  name: string;
  displayName: string;
  robloxId: number;
  avatarUrl: string | null;
  code: string;
  challenge: string;
};

function ConnectPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const lookup = useServerFn(lookupRobloxProfile);
  const connect = useServerFn(connectRobloxAccount);
  const quickReconnect = useServerFn(reconnectSavedAccount);
  const [nick, setNick] = useState("");
  const [profile, setProfile] = useState<FoundProfile | null>(null);
  const [copied, setCopied] = useState(false);
  const [savedAccounts, setSavedAccounts] = useState<SavedAccount[]>(() => readSavedAccounts());
  const [quickLoadingId, setQuickLoadingId] = useState<number | null>(null);

  useEffect(() => {
    setSavedAccounts(readSavedAccounts());
    return subscribeSavedAccounts(() => {
      setSavedAccounts(readSavedAccounts());
    });
  }, []);

  useEffect(() => {
    let active = true;
    void supabase.auth.getUser().then(({ data }) => {
      if (active && data.user) {
        void navigate({ to: "/painel", replace: true });
      }
    });
    return () => {
      active = false;
    };
  }, [navigate]);

  const search = useMutation({
    mutationFn: async () => {
      const value = nick.trim();
      const validNick = /^[A-Za-z0-9_]{3,20}$/.test(value);
      const validId = /^\d{1,15}$/.test(value);
      if (!validNick && !validId) {
        throw new Error("Digite seu Nick (3 a 20 caracteres) ou UserId numérico do Roblox.");
      }
      const result = await lookup({ data: { nick: value } });
      if (result.status === "not_found")
        throw new Error("Não encontramos essa conta no Roblox. Confira o Nick ou UserId.");
      if (result.status === "unavailable")
        throw new Error("O Roblox não respondeu agora. Tente de novo em instantes.");
      return result;
    },
    onSuccess: (result) => {
      setCopied(false);
      setProfile(result);
    },
    onError: (err) => toast.error(err.message),
  });

  const link = useMutation({
    mutationFn: async (challenge: string) => {
      const result = await connect({ data: { challenge } });
      if (result.status !== "connected") {
        const messages = {
          code_missing:
            "Não achamos o código na sua Bio. Cole o código no “Sobre” do seu perfil, salve e tente de novo.",
          expired: "Esse código expirou. Busque o perfil de novo para gerar outro.",
          unavailable: "Não foi possível verificar agora. Tente de novo em instantes.",
        } as const;
        throw new Error(messages[result.status]);
      }
      const { data: otpData, error } = await supabase.auth.verifyOtp({
        token_hash: result.tokenHash,
        type: "magiclink",
      });
      if (error) throw new Error("Não foi possível liberar o acesso. Tente de novo.");

      const verifiedUser = otpData.user ?? (await supabase.auth.getUser()).data.user;
      if (!verifiedUser) {
        throw new Error("A sessão não foi confirmada. Tente verificar novamente.");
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
        avatarUrl: result.avatarUrl ?? profile?.avatarUrl ?? null,
        quickToken: result.quickToken,
        verifiedAt: new Date().toISOString(),
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["me"] });
      toast.success("Conta verificada e sincronizada com o grupo 739314350!");
      await navigate({ to: "/painel", replace: true });
    },
    onError: (err) => toast.error(err.message),
  });

  const quickLogin = useMutation({
    mutationFn: async (acc: SavedAccount) => {
      setQuickLoadingId(acc.robloxId);
      const result = await quickReconnect({
        data: {
          robloxId: acc.robloxId,
          nick: acc.nick,
          displayName: acc.displayName,
          groupRole: acc.groupRole,
          rank: acc.rank,
          fixedRank: acc.fixedRank,
          quickToken: acc.quickToken ?? null,
        },
      });
      if (result.status !== "connected") {
        if (result.status === "expired") {
          throw new Error("Sessão salva expirada. Verifique seu Nick na Bio novamente.");
        }
        throw new Error("Não foi possível entrar direto agora. Tente verificar o Nick.");
      }
      const { data: otpData, error } = await supabase.auth.verifyOtp({
        token_hash: result.tokenHash,
        type: "magiclink",
      });
      if (error) throw new Error("Falha ao restaurar sessão desta conta.");

      const verifiedUser = otpData.user ?? (await supabase.auth.getUser()).data.user;
      if (!verifiedUser) throw new Error("Sessão não confirmada.");

      saveVerifiedSession({
        verified: true,
        userId: verifiedUser.id,
        email: verifiedUser.email ?? acc.email,
        nick: result.nick,
        robloxId: result.robloxId,
        displayName: result.displayName,
        groupRole: result.groupRole,
        rank: result.rank,
        fixedRank: result.fixedRank,
        trainingStatus: result.trainingStatus,
        accessToken:
          otpData.session?.access_token ?? acc.accessToken ?? `mock-access-${verifiedUser.id}`,
        avatarUrl: result.avatarUrl ?? acc.avatarUrl ?? null,
        quickToken: result.quickToken,
        verifiedAt: new Date().toISOString(),
      });
    },
    onSuccess: async () => {
      setQuickLoadingId(null);
      await queryClient.invalidateQueries({ queryKey: ["me"] });
      toast.success("Entrada rápida concluída! Bem-vindo de volta.");
      await navigate({ to: "/painel", replace: true });
    },
    onError: (err) => {
      setQuickLoadingId(null);
      toast.error(err.message);
    },
  });

  function submitSearch(e: FormEvent) {
    e.preventDefault();
    search.mutate();
  }

  async function copyCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
    } catch {
      toast.error("Não deu para copiar. Selecione o código e copie manualmente.");
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-5 py-10">
      <div className="mb-8 flex flex-col items-center text-center">
        <BrandMark className="size-20" />
        <p className="mt-4 font-display text-4xl font-bold uppercase tracking-wider">EB Perfil</p>
        <p className="mt-1 text-sm text-muted-foreground">
          {GROUP_NAME} · Grupo Roblox {GROUP_ID}
        </p>
      </div>

      <section className="rounded-xl border border-border bg-card p-5">
        <div className="flex items-center justify-between gap-2">
          <h1 className="font-display text-2xl font-bold uppercase tracking-wide">
            Conectar Conta
          </h1>
          <span className="inline-flex items-center gap-1 rounded-md border border-primary/40 bg-primary/10 px-2 py-0.5 text-[0.7rem] font-semibold text-primary">
            <ShieldCheck className="size-3.5" /> Estilo Bloxlink
          </span>
        </div>

        {profile === null ? (
          <form onSubmit={submitSearch} className="mt-4 space-y-4">
            <p className="text-sm text-muted-foreground">
              Verificação segura sem senha: informe apenas seu <strong>Nick</strong> ou{" "}
              <strong>UserId</strong> do Roblox. Nunca pedimos sua senha.
            </p>
            <div className="space-y-1.5">
              <Label htmlFor="nick">Nick ou UserId do Roblox</Label>
              <Input
                id="nick"
                placeholder="Ex.: rip_zio850 ou 5858801016"
                value={nick}
                onChange={(e) => setNick(e.target.value)}
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={20}
                required
              />
            </div>
            <Button
              type="submit"
              size="lg"
              className="btn-glow w-full font-semibold"
              disabled={search.isPending}
            >
              {search.isPending ? "Buscando…" : "Buscar Perfil"}
            </Button>
          </form>
        ) : (
          <div className="mt-4 space-y-5">
            <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4">
              {profile.avatarUrl ? (
                <img
                  src={profile.avatarUrl}
                  alt={`Avatar de ${profile.displayName} no Roblox`}
                  width={72}
                  height={72}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="size-18 shrink-0 rounded-lg border border-border bg-background object-cover"
                />
              ) : (
                <div className="grid size-18 shrink-0 place-items-center rounded-lg border border-border bg-background">
                  <UserRound className="size-8 text-muted-foreground" />
                </div>
              )}
              <div className="min-w-0">
                <p className="truncate font-display text-2xl font-bold tracking-wide">
                  {profile.displayName}
                </p>
                <p className="truncate text-sm text-muted-foreground">
                  @{profile.name} · ID {profile.robloxId}
                </p>
              </div>
            </div>

            <div>
              <p className="text-sm text-muted-foreground">Seu código de verificação</p>
              <div className="mt-1.5 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-lg border border-primary/40 bg-background p-2 pl-4">
                <output
                  aria-label="Código de verificação"
                  className="select-all font-display text-3xl font-bold tracking-[0.2em] text-primary"
                >
                  {profile.code}
                </output>
                <Button variant="secondary" onClick={() => void copyCode(profile.code)}>
                  {copied ? <Check /> : <Copy />}
                  {copied ? "Copiado" : "Copiar"}
                </Button>
              </div>
            </div>

            <ol className="list-decimal space-y-1.5 pl-5 text-sm text-muted-foreground">
              <li>Abra seu perfil no Roblox e edite a descrição (“Sobre”).</li>
              <li>Cole o código acima na descrição e salve.</li>
              <li>Volte aqui e toque em Verificar e Entrar.</li>
            </ol>

            <Button
              size="lg"
              className="btn-glow w-full font-semibold"
              disabled={link.isPending}
              onClick={() => link.mutate(profile.challenge)}
            >
              {link.isPending ? "Verificando…" : "Verificar e Entrar"}
            </Button>
            <button
              type="button"
              className="w-full text-center text-sm text-muted-foreground underline-offset-4 hover:underline"
              onClick={() => setProfile(null)}
            >
              Não é você? Buscar outro Nick/UserId
            </button>
          </div>
        )}
      </section>

      {savedAccounts.length > 0 && profile === null ? (
        <section className="mt-5 rounded-xl border border-primary/30 bg-card/90 p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold uppercase tracking-wide text-primary">
              Suas Contas Verificadas (Entrar Direto)
            </h2>
            <span className="rounded bg-primary/15 px-2 py-0.5 text-[0.68rem] font-bold text-primary">
              {savedAccounts.length}
            </span>
          </div>
          <div className="space-y-2.5">
            {savedAccounts.map((acc) => {
              const busy = quickLogin.isPending && quickLoadingId === acc.robloxId;
              return (
                <div
                  key={acc.robloxId}
                  className="flex items-center justify-between gap-3 rounded-lg border border-border bg-background/80 p-2.5"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    {acc.avatarUrl ? (
                      <img
                        src={acc.avatarUrl}
                        alt={acc.displayName}
                        width={42}
                        height={42}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).style.display = "none";
                        }}
                        className="size-10 shrink-0 rounded-lg border border-border object-cover"
                      />
                    ) : (
                      <div className="grid size-10 shrink-0 place-items-center rounded-lg border border-border bg-card">
                        <UserRound className="size-5 text-primary" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="truncate font-display text-base font-bold leading-tight">
                        {acc.displayName}
                      </p>
                      <p className="truncate text-[0.7rem] text-muted-foreground">
                        @{acc.nick} · ID {acc.robloxId}
                      </p>
                      <p className="truncate text-[0.68rem] font-semibold text-primary">
                        {acc.rank}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Button
                      size="sm"
                      disabled={quickLogin.isPending}
                      onClick={() => quickLogin.mutate(acc)}
                      className="btn-glow gap-1 font-semibold"
                    >
                      <LogIn className="size-3.5" />
                      {busy ? "Entrando..." : "Entrar Direto"}
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      title="Remover da lista"
                      aria-label={`Remover ${acc.nick} da lista`}
                      disabled={quickLogin.isPending}
                      onClick={() => {
                        removeSavedAccount(acc.robloxId);
                        toast.success(`Conta ${acc.nick} removida do dispositivo.`);
                      }}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      <div className="mt-4 flex items-center justify-center gap-1.5 text-center text-xs text-muted-foreground">
        <KeyRound className="size-3.5 text-primary" />
        <span>
          Status de treinamento e patente sincronizados automaticamente com o grupo {GROUP_ID}.
        </span>
      </div>
    </main>
  );
}
