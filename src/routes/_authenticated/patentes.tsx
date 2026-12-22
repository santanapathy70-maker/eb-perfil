import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { z } from "zod";

import { supabase } from "@/integrations/supabase/client";
import { meQuery, promotionsQuery, rpcCall } from "@/lib/queries";
import {
  fetchMemberDiscordTarget,
  useProfileDiscordWebhook,
} from "@/hooks/use-profile-discord-webhook";
import { ALL_DIVISION_CODES, DIVISION_GROUPS, NO_DIVISION, divisionLabel } from "@/lib/divisions";
import {
  ALL_RANK_NAMES,
  CREATOR_EXCLUSIVE_RANKS,
  MAX_SLOTS,
  grantableRankGroups,
  isCreatorAccount,
} from "@/lib/ranks";
import { PageHeader } from "@/components/brand";
import { ConfettiBurst } from "@/components/confetti";
import { PromotionList } from "@/components/promotion-list";
import { EmptyState, RouteError, RouteNotFound } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export const Route = createFileRoute("/_authenticated/patentes")({
  head: () => ({
    meta: [
      { title: "Patentes — EB Perfil" },
      {
        name: "description",
        content: "Registro de promoções, divisões e hierarquia completa do EB Emperor.",
      },
      { property: "og:title", content: "Patentes — EB Perfil" },
      {
        property: "og:description",
        content: "Registro de promoções, divisões e hierarquia completa do EB Emperor.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context }) => {
    void context.queryClient.prefetchQuery(meQuery);
    void context.queryClient.prefetchQuery(promotionsQuery);
  },
  component: PatentesPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

const MAX_PROOF_BYTES = 8 * 1024 * 1024;

const nickField = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9_]{3,20}$/, "Nick inválido: 3 a 20 letras, números ou _");
const reasonField = z.string().trim().min(5, "Explique o motivo (mínimo 5 letras)").max(500);

const actionSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("promotion"),
    nick: nickField,
    rank: z.string().refine((r) => ALL_RANK_NAMES.includes(r), "Escolha a nova patente"),
    reason: reasonField,
  }),
  z.object({
    kind: z.literal("division"),
    nick: nickField,
    division: z
      .string()
      .refine((d) => d === "" || ALL_DIVISION_CODES.includes(d), "Escolha a divisão"),
    reason: reasonField,
  }),
]);

type ActionKind = "promotion" | "division";

const SELECT_CLASS =
  "h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring";

function PatentesPage() {
  const { data: me } = useSuspenseQuery(meQuery);
  const { data: promotions } = useSuspenseQuery(promotionsQuery);
  const [confettiKey, setConfettiKey] = useState(0);

  return (
    <>
      <ConfettiBurst key={confettiKey} active={confettiKey > 0} />
      <PageHeader
        title="Patentes"
        subtitle="Hierarquia completa de patentes e divisões do EB Emperor (Grupo 739314350)."
      />

      {me.canRegister ? (
        <ActionForm
          registrarId={me.id}
          robloxId={me.profile.roblox_id}
          onPromoted={() => setConfettiKey((k) => k + 1)}
        />
      ) : (
        <p className="mb-6 rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
          Membros comuns não podem alterar patentes manualmente. Apenas Instrutores, Oficiais (2º
          Tenente+), Admins, HeadAdmin, Sub-Creator e Creator podem registrar promoções e divisões.
        </p>
      )}

      <h2 className="mb-3 font-display text-lg font-bold uppercase tracking-wide">
        Registro de Ações
      </h2>
      {promotions.length === 0 ? (
        <EmptyState>Nenhuma ação registrada ainda.</EmptyState>
      ) : (
        <PromotionList promotions={promotions} />
      )}
    </>
  );
}

function ActionForm({
  registrarId,
  robloxId,
  onPromoted,
}: {
  registrarId: string;
  robloxId: number | null;
  onPromoted: () => void;
}) {
  const queryClient = useQueryClient();
  const notifyDiscordProfile = useProfileDiscordWebhook();
  const fileRef = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState<ActionKind>("promotion");
  const [slot, setSlot] = useState(1);
  const [nick, setNick] = useState("");
  const [rank, setRank] = useState("");
  const [division, setDivision] = useState("");
  const [reason, setReason] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const isDivision = kind === "division";
  const isCreator = isCreatorAccount(robloxId);
  const allowedGroups = grantableRankGroups(robloxId);

  const register = useMutation({
    mutationFn: async () => {
      const parsed = actionSchema.safeParse(
        isDivision ? { kind, nick, division, reason } : { kind, nick, rank, reason },
      );
      if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Confira os campos.");

      if (
        parsed.data.kind === "promotion" &&
        CREATOR_EXCLUSIVE_RANKS.includes(parsed.data.rank) &&
        !isCreator
      ) {
        throw new Error(
          "Acesso negado: apenas o Creator (5858801016 / rip_zio850) pode conceder ou remover Creator, Sub-Creator e Zio Company.",
        );
      }

      if (!file) throw new Error("Anexe a foto de prova (print).");
      if (!file.type.startsWith("image/")) throw new Error("A prova precisa ser uma imagem.");
      if (file.size > MAX_PROOF_BYTES) throw new Error("A foto de prova pode ter no máximo 8 MB.");

      const ext = (file.name.split(".").pop() ?? "png").toLowerCase().replace(/[^a-z0-9]/g, "");
      const path = `${registrarId}/${crypto.randomUUID()}.${ext || "png"}`;
      const upload = await supabase.storage
        .from("provas")
        .upload(path, file, { contentType: file.type });
      if (upload.error) throw new Error("Não foi possível enviar a foto de prova.");

      const action = parsed.data;
      await rpcCall(
        "promote_slot",
        {
          _slot: slot,
          _kind: action.kind,
          _player_nick: action.nick,
          _new_rank: action.kind === "promotion" ? action.rank : "",
          _new_division: action.kind === "division" ? action.division || null : null,
          _reason: action.reason,
          _proof_path: path,
        },
        "Não foi possível registrar a ação.",
      );
      return {
        kind: action.kind,
        player_nick: action.nick,
        new_rank: action.kind === "promotion" ? action.rank : null,
        new_division: action.kind === "division" ? action.division || null : null,
      };
    },
    onSuccess: async (row) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["promotions"] }),
        queryClient.invalidateQueries({ queryKey: ["me"] }),
        queryClient.invalidateQueries({ queryKey: ["members"] }),
        queryClient.invalidateQueries({ queryKey: ["admin"] }),
      ]);
      try {
        const target = await fetchMemberDiscordTarget(row.player_nick);
        if (target?.discord_username) {
          notifyDiscordProfile({
            discordId: target.discord_username,
            rank: row.new_rank ?? target.rank,
            division: row.kind === "division" ? row.new_division : target.division,
          });
        }
      } catch {
        // Notificação Discord é assíncrona e não deve bloquear o registro.
      }
      onPromoted();
      const what = row.kind === "division" ? "Mudança de divisão" : "Promoção";
      toast.success(`${what} de ${row.player_nick} (Slot ${slot}) registrada!`);
      setNick("");
      setRank("");
      setDivision("");
      setReason("");
      setFile(null);
      if (fileRef.current) fileRef.current.value = "";
    },
    onError: (err) => toast.error(err.message),
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    register.mutate();
  }

  const title = isDivision ? "Registrar divisão" : "Registrar promoção";

  return (
    <form onSubmit={submit} className="mb-6 space-y-4 rounded-xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-lg font-bold uppercase tracking-wide">{title}</h2>
        <span className="rounded-md border border-primary/40 bg-primary/10 px-2 py-0.5 text-[0.7rem] font-semibold text-primary">
          {isCreator ? "👑 Trava Creator Liberada" : "🔒 Patentes exclusivas bloqueadas"}
        </span>
      </div>

      <div role="group" aria-label="Tipo de registro" className="grid grid-cols-2 gap-2">
        {(
          [
            ["promotion", "🎖️ Promoção"],
            ["division", "🛡️ Divisão"],
          ] as const
        ).map(([value, label]) => (
          <Button
            key={value}
            type="button"
            variant={kind === value ? "default" : "secondary"}
            aria-pressed={kind === value}
            onClick={() => setKind(value)}
          >
            {label}
          </Button>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_130px]">
        <div className="space-y-1.5">
          <Label htmlFor="p-nick">Nick do jogador</Label>
          <Input
            id="p-nick"
            placeholder="Ex.: SdOliveira"
            value={nick}
            onChange={(e) => setNick(e.target.value)}
            maxLength={20}
            autoCapitalize="none"
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="p-slot">Slot alvo</Label>
          <select
            id="p-slot"
            value={slot}
            onChange={(e) => setSlot(Number(e.target.value))}
            className={SELECT_CLASS}
          >
            {Array.from({ length: MAX_SLOTS }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n} className="bg-card">
                Slot {n} {n === 1 ? "(Principal)" : ""}
              </option>
            ))}
          </select>
        </div>
      </div>

      {isDivision ? (
        <div className="space-y-1.5">
          <Label htmlFor="p-division">Divisão / Arma / Comando</Label>
          <select
            id="p-division"
            value={division}
            onChange={(e) => setDivision(e.target.value)}
            className={SELECT_CLASS}
          >
            <option value="" className="bg-card">
              {NO_DIVISION.name}
            </option>
            {DIVISION_GROUPS.map((g) => (
              <optgroup key={g.group} label={g.group} className="bg-card">
                {g.divisions.map((d) => (
                  <option key={d.code} value={d.code} className="bg-card">
                    {divisionLabel(d.code)}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
      ) : (
        <div className="space-y-1.5">
          <Label htmlFor="p-rank">Nova patente</Label>
          <select
            id="p-rank"
            value={rank}
            onChange={(e) => setRank(e.target.value)}
            required
            className={SELECT_CLASS}
          >
            <option value="" disabled>
              Escolha a patente…
            </option>
            {allowedGroups.map((g) => (
              <optgroup key={g.group} label={g.group} className="bg-card">
                {g.ranks.map((r) => (
                  <option key={r} value={r} className="bg-card">
                    {r}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="p-reason">Motivo</Label>
        <Textarea
          id="p-reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          maxLength={500}
          rows={3}
          required
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="p-proof">Foto de prova (print)</Label>
        <Input
          id="p-proof"
          ref={fileRef}
          type="file"
          accept="image/*"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          required
          className="h-auto py-2 file:mr-3 file:rounded-md file:bg-secondary file:px-3 file:py-1 file:text-secondary-foreground"
        />
      </div>

      <Button
        type="submit"
        size="lg"
        className="btn-glow w-full font-semibold"
        disabled={register.isPending}
      >
        {register.isPending ? "Registrando…" : title}
      </Button>
    </form>
  );
}
