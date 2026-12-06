import { useEffect, useRef, useState } from "react";
import { Dices, Coins, Sparkles } from "lucide-react";
import { z } from "zod";
import { rpcCall, type Me, type Shop } from "@/lib/queries";
import { ROULETTE_COST_COINS } from "@/lib/shop";
import { useAction } from "@/hooks/use-action";
import { Button } from "@/components/ui/button";
import { ConfettiBurst, playTickSound } from "@/components/confetti";

const spinResultSchema = z.object({
  rank: z.string(),
  applied: z.boolean(),
  rewardType: z.enum(["coins", "frame", "rank"]).optional(),
  rewardCoins: z.number().optional(),
  sliceIndex: z.number().optional(),
  paidWithCoins: z.boolean().optional(),
});

type SpinResult = z.infer<typeof spinResultSchema>;

const SLICE_COLORS = ["#1c3021", "#2f2710", "#16261a", "#3d3011", "#203826", "#4a3812"];

function shortSliceLabel(name: string): string {
  if (name.startsWith("+") && name.includes("Coins")) {
    return name.replace(" Coins", "🪙");
  }
  if (name === "Moldura Fogo") return "🔥 Moldura";
  return name
    .replace("Sargento", "Sgt")
    .replace("Tenente-Coronel", "Ten Cel")
    .replace("Tenente", "Ten")
    .replace("General de Brigada", "Gen Bda");
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function describeWedge(cx: number, cy: number, r: number, startAngle: number, endAngle: number) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArcFlag = endAngle - startAngle <= 180 ? "0" : "1";
  return [
    "M",
    cx,
    cy,
    "L",
    start.x,
    start.y,
    "A",
    r,
    r,
    0,
    largeArcFlag,
    0,
    end.x,
    end.y,
    "Z",
  ].join(" ");
}

const SPIN_DURATION_MS = 4500;

export function AnimatedRoulette({ me, shop }: { me: Me; shop: Shop }) {
  const prizes = shop.prizes;
  const sliceCount = Math.max(1, prizes.length);
  const sliceAngle = 360 / sliceCount;

  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [result, setResult] = useState<SpinResult | null>(null);
  const [confettiKey, setConfettiKey] = useState(0);
  const tickTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    return () => {
      if (tickTimer.current) clearInterval(tickTimer.current);
    };
  }, []);

  const totalWeight = prizes.reduce((sum, p) => sum + p.weight, 0);
  const tiers = [...new Set(prizes.map((p) => p.tier))]
    .map((tier) => ({
      tier,
      weight: prizes.filter((p) => p.tier === tier).reduce((sum, p) => sum + p.weight, 0),
    }))
    .sort((a, b) => b.weight - a.weight);

  const spin = useAction(
    async (useCoins: boolean) => {
      setResult(null);
      setSpinning(true);

      let tickCount = 0;
      tickTimer.current = setInterval(() => {
        tickCount += 1;
        if (tickCount <= 18) playTickSound();
      }, 200);

      try {
        const res = await rpcCall<unknown>(
          "spin_roulette",
          { _use_coins: useCoins },
          "Não foi possível girar a roleta.",
        );
        const parsed = spinResultSchema.parse(res);
        const idx =
          typeof parsed.sliceIndex === "number"
            ? parsed.sliceIndex
            : Math.max(
                0,
                prizes.findIndex((p) => p.rank === parsed.rank),
              );

        // Calcula o ângulo exato para alinhar a fatia vencedora sob o ponteiro do topo (0deg)
        const targetCenter = idx * sliceAngle + sliceAngle / 2;
        const desiredMod = (360 - (targetCenter % 360) + 360) % 360;
        const currentMod = ((rotation % 360) + 360) % 360;
        const delta = (desiredMod - currentMod + 360) % 360;
        const nextRotation = rotation + 6 * 360 + delta;

        setRotation(nextRotation);
        await new Promise((resolve) => setTimeout(resolve, SPIN_DURATION_MS));
        setResult(parsed);
        setConfettiKey((k) => k + 1);
        return parsed;
      } finally {
        if (tickTimer.current) {
          clearInterval(tickTimer.current);
          tickTimer.current = null;
        }
        setSpinning(false);
      }
    },
    {
      refresh: ["me", "shop", "promotions"],
      success: (won) => {
        if (won.rewardType === "coins") return `🎰 Você ganhou +${won.rewardCoins} Coins!`;
        if (won.rewardType === "frame") {
          return won.applied
            ? "🔥 Você ganhou e equipou a Moldura Fogo!"
            : `🔥 Você já tinha a Moldura Fogo e ganhou +${won.rewardCoins ?? 400} Coins!`;
        }
        return won.applied
          ? `🎖️ Roleta: promovido para ${won.rank}!`
          : `🎰 Saiu ${won.rank}! Bônus de +${won.rewardCoins ?? 350} Coins adicionado.`;
      },
    },
  );

  const canSpinTicket = me.profile.spins >= 1;
  const canSpinCoins = me.profile.coins >= ROULETTE_COST_COINS;

  return (
    <section className="mt-6 rounded-xl border border-primary/40 bg-card p-5">
      <ConfettiBurst key={confettiKey} active={confettiKey > 0} />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-xl font-bold uppercase tracking-wide">
            🎰 Roleta da Sorte Militar
          </h2>
          <p className="text-xs text-muted-foreground">
            Gire usando 1 ticket de giro ou {ROULETTE_COST_COINS} Emperor Coins.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`rounded-full bg-primary/15 px-3 py-1 text-xs font-bold text-primary ${
              me.profile.spins > 0 ? "icon-pulse" : ""
            }`}
          >
            🎟️ {me.profile.spins} {me.profile.spins === 1 ? "giro" : "giros"}
          </span>
        </div>
      </div>

      {/* Roda circular animada */}
      <div className="relative mx-auto my-6 flex w-full max-w-[320px] flex-col items-center">
        {/* Ponteiro superior vibrante */}
        <div
          aria-hidden="true"
          className={`z-20 -mb-3 h-0 w-0 border-x-[12px] border-t-[22px] border-x-transparent border-t-primary drop-shadow-[0_2px_6px_rgba(212,160,36,0.75)] ${
            spinning ? "animate-bounce" : ""
          }`}
        />

        <div className="relative flex size-[290px] items-center justify-center rounded-full border-4 border-primary/60 bg-background p-1.5 shadow-[0_0_32px_rgba(212,160,36,0.18)] sm:size-[310px]">
          {/* Luzes piscantes na borda */}
          {Array.from({ length: 16 }).map((_, i) => {
            const pos = polarToCartesian(50, 50, 48.5, i * (360 / 16));
            return (
              <span
                key={i}
                aria-hidden="true"
                className="roulette-bulb pointer-events-none absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary"
                style={{
                  left: `${pos.x}%`,
                  top: `${pos.y}%`,
                  animationDelay: `${(i % 2) * 0.4}s`,
                }}
              />
            );
          })}

          <svg
            viewBox="0 0 300 300"
            className="size-full rounded-full"
            style={{
              transform: `rotate(${rotation}deg)`,
              transition: spinning
                ? `transform ${SPIN_DURATION_MS}ms cubic-bezier(0.12, 0.88, 0.16, 1)`
                : "none",
            }}
          >
            {prizes.map((p, idx) => {
              const start = idx * sliceAngle;
              const end = start + sliceAngle;
              const mid = start + sliceAngle / 2;
              const labelPos = polarToCartesian(150, 150, 102, mid);
              const fill = SLICE_COLORS[idx % SLICE_COLORS.length] ?? "#1c3021";
              return (
                <g key={`${p.rank}-${idx}`}>
                  <path
                    d={describeWedge(150, 150, 148, start, end)}
                    fill={fill}
                    stroke="#d4a024"
                    strokeWidth="1.2"
                    strokeOpacity="0.45"
                  />
                  <text
                    x={labelPos.x}
                    y={labelPos.y}
                    fill="#f8efd6"
                    fontSize="8.5"
                    fontWeight="700"
                    textAnchor="middle"
                    dominantBaseline="middle"
                    transform={`rotate(${mid - 90}, ${labelPos.x}, ${labelPos.y})`}
                  >
                    {shortSliceLabel(p.rank)}
                  </text>
                </g>
              );
            })}
            <circle cx="150" cy="150" r="24" fill="#0f1a12" stroke="#d4a024" strokeWidth="3" />
            <text
              x="150"
              y="151"
              fill="#d4a024"
              fontSize="11"
              fontWeight="800"
              textAnchor="middle"
              dominantBaseline="middle"
            >
              EB
            </text>
          </svg>
        </div>
      </div>

      {/* Resultado do giro */}
      <div
        aria-live="polite"
        className="mb-4 rounded-lg border border-border bg-background p-4 text-center"
      >
        {spinning ? (
          <p className="flex items-center justify-center gap-2 font-display text-xl font-bold uppercase tracking-wide text-primary">
            <Sparkles className="size-5 animate-spin" /> Girando a roleta…
          </p>
        ) : result ? (
          <div className="animate-fade-in">
            <p className="font-display text-3xl font-bold uppercase tracking-wide text-primary">
              {result.rank}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {result.rewardType === "coins"
                ? `Você recebeu +${result.rewardCoins} Emperor Coins diretamente na conta!`
                : result.rewardType === "frame"
                  ? result.applied
                    ? "Moldura Fogo desbloqueada e equipada!"
                    : `Você já possuía essa moldura — bônus de +${result.rewardCoins ?? 400} Coins!`
                  : result.applied
                    ? "Parabéns! Sua nova patente já foi aplicada na ficha."
                    : `Patente sorteada! Como você já possui patente igual ou superior, ganhou +${result.rewardCoins ?? 350} Coins de bônus.`}
            </p>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            Prêmios incluem Emperor Coins, Moldura Fogo e Patentes até General de Brigada!
          </p>
        )}
      </div>

      <div className="grid gap-2.5 sm:grid-cols-2">
        <Button
          size="lg"
          className="btn-glow w-full font-semibold"
          disabled={spinning || spin.isPending || !canSpinTicket}
          onClick={() => spin.mutate(false)}
        >
          <Dices />
          {canSpinTicket ? `Girar com Ticket (${me.profile.spins})` : "Sem tickets de giro"}
        </Button>
        <Button
          size="lg"
          variant="secondary"
          className="btn-glow w-full font-semibold"
          disabled={spinning || spin.isPending || !canSpinCoins}
          onClick={() => spin.mutate(true)}
        >
          <Coins /> Girar por {ROULETTE_COST_COINS} Coins
        </Button>
      </div>

      <h3 className="mt-5 text-xs font-medium uppercase tracking-wider text-muted-foreground">
        Probabilidades da Roleta
      </h3>
      <ul className="mt-2 grid gap-1.5 text-sm sm:grid-cols-2">
        {tiers.map(({ tier, weight }) => (
          <li
            key={tier}
            className="flex items-center justify-between gap-2 rounded-md border border-border/60 bg-background/50 px-3 py-1.5"
          >
            <span className="truncate text-muted-foreground">{tier}</span>
            <span className="tabular-nums font-semibold text-primary">
              {((weight / totalWeight) * 100).toLocaleString("pt-BR", {
                maximumFractionDigits: 1,
              })}
              %
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
