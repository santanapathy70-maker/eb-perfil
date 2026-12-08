import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import {
  Award,
  Bot,
  CheckCircle2,
  Coins,
  Crown,
  Download,
  Globe,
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
  Wrench,
  Zap,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { MechanicPanelSection } from "@/components/mechanic-panel-section";
import { creatorCommandQuery, meQuery } from "@/lib/queries";
import { formatBigCoinsFull, parseBigCoinInput } from "@/lib/format";
import { actionError } from "@/lib/shop";
import { useAction } from "@/hooks/use-action";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  loader: async ({ context }) => {
    await context.queryClient.ensureQueryData(meQuery);
    await context.queryClient.ensureQueryData(creatorCommandQuery);
  },
  component: CreatorPanelPage,
});

function CreatorPanelPage() {
  const { data: me } = useSuspenseQuery(meQuery);
  const { data: cmdData } = useQuery(creatorCommandQuery);

  const [activeTab, setActiveTab] = useState("geral");

  // State: Coin Manager
  const [targetQuery, setTargetQuery] = useState("");
  const [selectedProfileId, setSelectedProfileId] = useState("");
  const [coinMode, setCoinMode] = useState<"add" | "set" | "remove">("add");
  const [coinAmountInput, setCoinAmountInput] = useState("100000000000000000000000000OQ");

  // State: AI Structure Generator
  const [aiStructurePrompt, setAiStructurePrompt] = useState(
    "Criar hierarquia militar avançada de Elite para o Grupo 739314350",
  );

  // State: Universal Search Generator (Estúdio)
  const [universalPrompt, setUniversalPrompt] = useState(
    "Pacote cósmico de limitados do Sandevistan com tema Cyberpunk",
  );
  const [universalDest, setUniversalDest] = useState<
    "coin_shop" | "limited_shop" | "real_money" | "all_shops" | "inventory_creator"
  >("limited_shop");
  const [universalMaxStock, setUniversalMaxStock] = useState(50);
  const [universalResult, setUniversalResult] = useState<Record<string, unknown> | null>(null);

  // State: Slot Inspector & Mass Edit
  const [slotInspectNick, setSlotInspectNick] = useState("");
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
      const { data, error } = await supabase.rpc("creator_manage_coins", {
        _target_id: selectedProfileId || null,
        _target_nick: !selectedProfileId ? targetQuery : null,
        _mode: coinMode,
        _amount: coinAmountInput,
      });
      if (error) throw actionError(error, "Falha na gestão de moedas.");
      return data;
    },
    {
      refresh: ["me", "creator-command", "militares"],
      success: (res: Record<string, unknown>) =>
        `Sucesso! Saldo de ${res?.targetNick as string}: ${res?.newBalanceFormatted as string}`,
    },
  );

  const generateStructureAction = useAction(
    async () => {
      const { data, error } = await supabase.rpc("generate_creator_structure", {
        _theme: aiStructurePrompt,
      });
      if (error) throw actionError(error, "Falha ao gerar estrutura com IA.");
      return data;
    },
    {
      refresh: ["creator-command"],
      success: (res: Record<string, unknown>) => {
        const ranks = res?.ranks as unknown[] | undefined;
        const divisions = res?.divisions as unknown[] | undefined;
        return `IA gerou ${ranks?.length ?? 0} patentes e ${divisions?.length ?? 0} divisões!`;
      },
    },
  );

  const applyAiStructureAction = useAction(
    async (struct: {
      ranks: Array<Record<string, unknown>>;
      divisions: Array<Record<string, unknown>>;
    }) => {
      const { data, error } = await supabase.rpc("creator_apply_ai_structure", {
        _ranks: struct.ranks,
        _divisions: struct.divisions,
      });
      if (error) throw actionError(error, "Falha ao aplicar estrutura no banco global.");
      return data;
    },
    { refresh: ["creator-command"], success: () => "Estrutura aplicada globalmente com sucesso!" },
  );

  const generateUniversalAction = useAction(
    async () => {
      const { data, error } = await supabase.rpc("generate_universal_package", {
        _prompt: universalPrompt,
        _default_destination: universalDest,
        _default_max_stock: universalMaxStock,
      });
      if (error) throw actionError(error, "Falha na IA Universal com Pesquisa Google.");
      return data;
    },
    {
      refresh: ["creator-command", "loja"],
      success: () => "Pacote gerado e publicado com sucesso!",
    },
  );

  const massUpdateSlotsAction = useAction(
    async () => {
      const { data, error } = await supabase.rpc("creator_mass_update_slots", {
        _filter_type: massFilterType,
        _filter_value: massFilterValue,
        _slot_num: massSlotNum,
        _banner: massBanner || null,
        _tag: massTag || null,
      });
      if (error) throw actionError(error, "Falha na aplicação em massa.");
      return data;
    },
    {
      refresh: ["creator-command", "militares"],
      success: (res: Record<string, unknown>) =>
        `${res?.updatedCount as number} militares atualizados com sucesso!`,
    },
  );

  const saveGlobalConfigAction = useAction(
    async (cfg: Record<string, unknown>) => {
      const { data, error } = await supabase.rpc("creator_save_global_config", {
        _config: cfg,
      });
      if (error) throw actionError(error, "Falha ao salvar configurações globais.");
      return data;
    },
    {
      refresh: ["me", "creator-command"],
      success: () => "Configurações globais salvas com sucesso!",
    },
  );

  const runAutopilotAction = useAction(
    async () => {
      const { data, error } = await supabase.rpc("creator_run_autopilot_cycle", {});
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
      const { data, error } = await supabase.rpc("creator_export_backup", {});
      if (error) throw actionError(error, "Falha ao exportar backup.");
      return data;
    },
    {
      success: (snapshot: string) => {
        setBackupJson(snapshot);
        setBackupOpen(true);
        return "Backup gerado com sucesso!";
      },
    },
  );

  const resetSystemAction = useAction(
    async (scope: "custom_only" | "full_wipe_keep_creator") => {
      const { data, error } = await supabase.rpc("creator_reset_system", { _scope: scope });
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
        <div className="w-full rounded-2xl border border-destructive/50 bg-card p-8 text-center shadow-2xl">
          <Lock className="mx-auto size-16 text-destructive animate-pulse" />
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

  return (
    <div className="space-y-6 pb-12">
      {/* Top Header Banner */}
      <div className="relative overflow-hidden rounded-2xl border border-primary/60 bg-gradient-to-r from-primary/20 via-background to-amber-500/15 p-6 shadow-xl">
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
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="rounded-2xl border border-primary/40 bg-card p-6 shadow-sm space-y-3">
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
              <h2 className="font-display text-xl font-bold">rip_zio850</h2>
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

          {/* Broadcast Global Announcement */}
          <div className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4">
            <h2 className="font-display text-xl font-bold flex items-center gap-2">
              <Megaphone className="size-5 text-primary" /> Enviar Anúncio Global em Tempo Real
            </h2>
            <p className="text-xs text-muted-foreground">
              Publique um comunicado oficial visível instantaneamente no topo da tela de todos os
              militares conectados.
            </p>
            <BroadcastAnnouncementForm />
          </div>
        </TabsContent>

        {/* TAB 2: MOEDAS INFINITAS */}
        <TabsContent value="moedas" className="space-y-6">
          <div className="rounded-2xl border border-amber-500/40 bg-card p-6 shadow-sm space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-2xl font-bold flex items-center gap-2">
                  <Coins className="size-6 text-amber-400" /> Gerenciador Supremo de Moedas (BigInt
                  / Valores Infinitos)
                </h2>
                <p className="text-xs text-muted-foreground mt-1">
                  Adicione, defina ou remova Emperor Coins para qualquer militar sem limite numérico
                  nem erro de estouro (suporta valores gigantes como{" "}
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
        </TabsContent>

        {/* TAB 3: PATENTES E DIVISÕES */}
        <TabsContent value="patentes" className="space-y-6">
          <div className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              <div>
                <h2 className="font-display text-2xl font-bold flex items-center gap-2">
                  <Award className="size-6 text-primary" /> Gerador Automático de Patentes e
                  Divisões (IA)
                </h2>
                <p className="text-xs text-muted-foreground mt-1">
                  Analise o Grupo Roblox <strong className="text-foreground">739314350</strong> ou
                  crie uma nova estrutura tática em segundos.
                </p>
              </div>
              <Button
                className="btn-glow font-bold"
                disabled={generateStructureAction.isPending}
                onClick={() => {
                  generateStructureAction.mutate(undefined, {
                    onSuccess: (res: Record<string, unknown>) => {
                      const ranks = res?.ranks as Array<Record<string, unknown>> | undefined;
                      const divisions = res?.divisions as
                        Array<Record<string, unknown>> | undefined;
                      if (ranks && divisions) {
                        applyAiStructureAction.mutate({
                          ranks,
                          divisions,
                        });
                      }
                    },
                  });
                }}
              >
                <Sparkles className="size-4 mr-2" />{" "}
                {generateStructureAction.isPending ? "Gerando..." : "Gerar e Aplicar no Automático"}
              </Button>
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
                <Award className="size-5 text-primary" /> Patentes Cadastradas ({customRanks.length}
                )
              </h3>
              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {customRanks.map((r: Record<string, unknown>) => (
                  <div
                    key={r.id as string}
                    className="flex items-center justify-between rounded-xl border border-border bg-background p-3 text-xs"
                  >
                    <div>
                      <p
                        className="font-bold text-foreground"
                        style={{ color: r.colorHex as string }}
                      >
                        {r.name as string}{" "}
                        <span className="text-muted-foreground">({r.short as string})</span>
                      </p>
                      <p className="text-[0.7rem] text-muted-foreground">
                        Nível {r.level as number} · {r.group as string}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-destructive hover:bg-destructive/10"
                      onClick={() => {
                        if (window.confirm(`Excluir patente ${r.name as string}?`)) {
                          supabase
                            .rpc("creator_delete_rank", { _id_or_name: r.id as string })
                            .then(() => {
                              window.location.reload();
                            });
                        }
                      }}
                    >
                      <Trash2 className="size-4" />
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
                    key={d.id as string}
                    className="flex items-center justify-between rounded-xl border border-border bg-background p-3 text-xs"
                  >
                    <div>
                      <p
                        className="font-bold text-foreground"
                        style={{ color: d.colorHex as string }}
                      >
                        {d.name as string}{" "}
                        <span className="text-muted-foreground">[{d.code as string}]</span>
                      </p>
                      <p className="text-[0.7rem] text-muted-foreground">
                        {d.description as string}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-destructive hover:bg-destructive/10"
                      onClick={() => {
                        if (window.confirm(`Excluir divisão ${d.code as string}?`)) {
                          supabase
                            .rpc("creator_delete_division", { _id_or_code: d.id as string })
                            .then(() => {
                              window.location.reload();
                            });
                        }
                      }}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </TabsContent>

        {/* TAB 4: ESTÚDIO & IA UNIVERSAL (GOOGLE SEARCH GROUNDING) */}
        <TabsContent value="estudio" className="space-y-6">
          <div className="rounded-2xl border border-primary/50 bg-card p-6 shadow-xl space-y-5">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-primary/20 p-3 text-primary">
                <Globe className="size-6" />
              </div>
              <div>
                <h2 className="font-display text-2xl font-bold">
                  IA Universal com Pesquisa no Google Grounding
                </h2>
                <p className="text-xs text-muted-foreground">
                  Digite qualquer pedido (animes, elementos da natureza, ideias malucas ou temas
                  futuristas). A IA pesquisa no Google em tempo real e cria um pacote completo de
                  itens com links e citações verificadas.
                </p>
              </div>
            </div>

            <div className="space-y-4">
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  O que você quer criar? (Qualquer tema)
                </label>
                <Input
                  placeholder="Ex: David Martinez Sandevistan, Capivara de Lava, Galáxia Quântica, etc."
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
                      Loja de Limitados (Com Estoque &amp; Timer)
                    </option>
                    <option value="coin_shop">Loja de Moedas</option>
                    <option value="real_money">Loja de Eventos / Pix</option>
                    <option value="all_shops">Todas as Lojas</option>
                    <option value="inventory_creator">Inventário Exclusivo do Creator</option>
                  </select>
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Estoque Máximo (Se Limitado)
                  </label>
                  <Input
                    type="number"
                    min={1}
                    max={500}
                    value={universalMaxStock}
                    onChange={(e) => setUniversalMaxStock(Number(e.target.value) || 50)}
                  />
                </div>
              </div>

              <Button
                className="btn-glow w-full font-bold uppercase tracking-wider py-6"
                disabled={generateUniversalAction.isPending}
                onClick={() => {
                  generateUniversalAction.mutate(undefined, {
                    onSuccess: (res: unknown) => setUniversalResult(res as Record<string, unknown>),
                  });
                }}
              >
                <Sparkles className="size-5 mr-2" />{" "}
                {generateUniversalAction.isPending
                  ? "Pesquisando no Google e Criando..."
                  : "Pesquisar no Google & Publicar Tudo Agora"}
              </Button>
            </div>

            {universalResult && (
              <div className="mt-6 rounded-xl border border-primary/40 bg-background/80 p-5 space-y-3 animate-fade-in">
                <h3 className="font-display text-lg font-bold text-primary flex items-center gap-2">
                  <CheckCircle2 className="size-5" /> Pacote Publicado com Sucesso!
                </h3>
                <p className="text-xs text-muted-foreground">
                  Modelo Utilizado: {universalResult.modelUsed as string}
                </p>
                <p className="text-xs font-bold text-foreground">
                  Resumo: {universalResult.summary as string}
                </p>
                {Array.isArray(universalResult.searchSources) &&
                  universalResult.searchSources.length > 0 && (
                    <div className="text-[0.7rem] text-muted-foreground space-y-1 pt-2 border-t border-border">
                      <p className="font-bold text-primary">Fontes da Pesquisa Google Grounding:</p>
                      {(universalResult.searchSources as Array<Record<string, unknown>>).map(
                        (s: Record<string, unknown>, i: number) => (
                          <a
                            key={i}
                            href={s.uri as string}
                            target="_blank"
                            rel="noreferrer"
                            className="block truncate text-primary hover:underline"
                          >
                            🔗 {s.title as string} ({s.uri as string})
                          </a>
                        ),
                      )}
                    </div>
                  )}
              </div>
            )}
          </div>
        </TabsContent>

        {/* TAB 5: SLOTS GLOBAIS */}
        <TabsContent value="slots" className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Inspector */}
            <div className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4">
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
              {slotInspectNick && (
                <div className="space-y-2 pt-2">
                  {profiles
                    .filter((p: Record<string, unknown>) =>
                      (p.nick as string).toLowerCase().includes(slotInspectNick.toLowerCase()),
                    )
                    .slice(0, 3)
                    .map((p: Record<string, unknown>) => (
                      <div
                        key={p.id as string}
                        className="rounded-xl border border-border bg-background p-3 text-xs space-y-1"
                      >
                        <p className="font-bold text-foreground">
                          @{p.nick as string}{" "}
                          <span className="text-muted-foreground">({p.rank as string})</span>
                        </p>
                        <p className="text-muted-foreground">
                          Max Slots: {(p.extra_data as Record<string, unknown>)?.max_slots ?? 1} ·
                          Slot Ativo: {(p.extra_data as Record<string, unknown>)?.active_slot ?? 1}
                        </p>
                      </div>
                    ))}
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
                  <label className="text-xs font-bold text-muted-foreground">Valor do Filtro</label>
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
        </TabsContent>

        {/* TAB 6: ADMIN COMPLETO */}
        <TabsContent value="admin" className="space-y-6">
          <div className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4">
            <h2 className="font-display text-2xl font-bold flex items-center gap-2">
              <ShieldAlert className="size-5 text-primary" /> Painel Administrativo Geral (Espelho)
            </h2>
            <p className="text-xs text-muted-foreground">
              Acesse todas as ferramentas de moderação, aprovação Pix e gerenciamento de eventos do
              EB Perfil diretamente por aqui.
            </p>
            <Button className="font-bold" onClick={() => (window.location.href = "/admin")}>
              Abrir Painel Admin Completo
            </Button>
          </div>
        </TabsContent>

        {/* TAB 7: CONFIGURAÇÕES SUPREMAS */}
        <TabsContent value="configs" className="space-y-6">
          <div className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-5">
            <h2 className="font-display text-2xl font-bold flex items-center gap-2">
              <Globe className="size-6 text-primary" /> Configurações Globais &amp; Modo Manutenção
            </h2>
            <p className="text-xs text-muted-foreground">
              Ative o modo manutenção para bloquear novos acessos (mantendo apenas o Creator imune)
              ou execute o piloto automático.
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
          </div>
        </TabsContent>

        <TabsContent value="mecanico" className="space-y-6">
          <MechanicPanelSection />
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

function BroadcastAnnouncementForm() {
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [priority, setPriority] = useState<"normal" | "urgent" | "zio">("zio");

  const broadcastAction = useAction(
    async () => {
      if (!title.trim() || !message.trim()) throw new Error("Preencha o título e a mensagem.");
      const { data, error } = await supabase.rpc("create_global_announcement", {
        _title: title,
        _message: message,
        _priority: priority,
      });
      if (error) throw actionError(error, "Falha ao enviar anúncio.");
      return data;
    },
    {
      refresh: ["global-announcements"],
      success: () => {
        setTitle("");
        setMessage("");
        return "Anúncio global publicado com sucesso!";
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
          placeholder="Título do Comunicado (Ex: 🚨 MANUTENÇÃO EXTRAORDINÁRIA)"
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
        placeholder="Escreva a mensagem oficial..."
        className="h-24 w-full rounded-lg border border-border bg-background p-3 text-xs text-foreground focus:outline-none"
        value={message}
        onChange={(e) => setMessage(e.target.value)}
      />
      <Button type="submit" className="btn-glow font-bold" disabled={broadcastAction.isPending}>
        <Megaphone className="size-4 mr-2" />{" "}
        {broadcastAction.isPending ? "Publicando..." : "Publicar Anúncio Global"}
      </Button>
    </form>
  );
}
