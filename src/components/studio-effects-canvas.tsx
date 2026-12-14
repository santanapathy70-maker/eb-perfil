import { useEffect, useRef } from "react";
import { DEFAULT_SANDEVISTAN_COLORS, type StudioEffectConfig } from "@/lib/studio";
import { cn } from "@/lib/utils";

/**
 * Camada HTML5 Canvas leve para renderizar trilhas neon do efeito Sandevistan e partículas
 * dinâmicas em tempo real sobre Banners, Molduras, Tags, Nicks, Patentes e Divisões.
 */
export function StudioEffectsCanvas({
  sandevistan,
  particles,
  effectConfig,
  className,
}: {
  sandevistan: boolean;
  particles?: boolean | undefined;
  effectConfig?: StudioEffectConfig | null | undefined;
  className?: string | undefined;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!sandevistan && !particles) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (typeof navigator !== "undefined" && /jsdom/i.test(navigator.userAgent)) return;
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext("2d");
    } catch {
      return;
    }
    if (!ctx) return;

    const colors =
      effectConfig?.sandevistanColors && effectConfig.sandevistanColors.length >= 2
        ? effectConfig.sandevistanColors
        : [...DEFAULT_SANDEVISTAN_COLORS];
    const speedFactor = effectConfig?.sandevistanSpeedSec
      ? Math.max(0.5, 1.35 / effectConfig.sandevistanSpeedSec)
      : 1.25;

    let rafId = 0;
    let tick = 0;
    let lastDrawAt = 0;

    const streaks = Array.from({ length: sandevistan ? 5 : 3 }, (_, idx) => ({
      offset: idx * 0.22,
      color: colors[idx % colors.length] ?? "#06b6d4",
      yRatio: 0.15 + ((idx * 17) % 70) / 100,
    }));

    const sparks = Array.from({ length: particles ? 10 : 0 }, (_, idx) => ({
      x: ((idx * 37) % 100) / 100,
      y: ((idx * 53) % 100) / 100,
      r: 1.5 + (idx % 3),
      color: effectConfig?.particleColor ?? colors[idx % colors.length] ?? "#facc15",
      speed: 0.004 + (idx % 4) * 0.002,
    }));

    const draw = (now: number) => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") {
        rafId = 0;
        return;
      }
      if (now - lastDrawAt < 34) {
        rafId = window.requestAnimationFrame(draw);
        return;
      }
      lastDrawAt = now;
      tick += 0.036 * speedFactor;
      const w = canvas.width || 300;
      const h = canvas.height || 100;
      ctx.clearRect(0, 0, w, h);

      if (sandevistan) {
        for (let i = 0; i < streaks.length; i++) {
          const s = streaks[i]!;
          const phase = (tick + s.offset) % 1.4;
          const x = -w * 0.25 + phase * w * 1.15;
          ctx.save();
          ctx.globalAlpha = Math.max(0, 0.35 - phase * 0.22);
          ctx.fillStyle = s.color;
          ctx.transform(1, 0, -0.32, 1, 0, 0);
          ctx.fillRect(x, h * 0.08, w * 0.14, h * 0.84);
          ctx.restore();
        }
      }

      for (const sp of sparks) {
        const yPos = (((sp.y - tick * sp.speed * 18) % 1) + 1) % 1;
        ctx.save();
        ctx.globalAlpha = 0.65;
        ctx.fillStyle = sp.color;
        ctx.beginPath();
        ctx.arc(sp.x * w, yPos * h, sp.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      rafId = window.requestAnimationFrame(draw);
    };

    const startLoop = () => {
      if (
        !rafId &&
        typeof window !== "undefined" &&
        typeof window.requestAnimationFrame === "function"
      ) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    const onVisibility = () => {
      if (typeof document !== "undefined" && document.visibilityState !== "hidden") {
        startLoop();
      }
    };

    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", onVisibility);
    }
    startLoop();

    return () => {
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", onVisibility);
      }
      if (
        rafId &&
        typeof window !== "undefined" &&
        typeof window.cancelAnimationFrame === "function"
      ) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [sandevistan, particles, effectConfig]);

  if (!sandevistan && !particles) return null;

  return (
    <canvas
      ref={canvasRef}
      width={360}
      height={140}
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute z-[2] opacity-85",
        effectConfig?.effectDirection === "outward"
          ? "overflow-visible -inset-4 scale-110 size-[calc(100%+2rem)]"
          : "overflow-hidden inset-0 size-full",
        className,
      )}
    />
  );
}
