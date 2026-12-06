import { useEffect, useState } from "react";

type Piece = {
  id: number;
  left: string;
  tx: string;
  ty: string;
  rot: string;
  delay: string;
  duration: string;
  color: string;
  size: number;
};

const COLORS = ["#d4a024", "#facc15", "#eab308", "#a16207", "#fef08a", "#4d7c0f"];

function buildPieces(count = 42): Piece[] {
  return Array.from({ length: count }, (_, i) => {
    const drift = ((i * 37) % 160) - 80;
    const fall = 92 + (i % 4) * 8;
    const spin = 420 + (i % 6) * 140;
    return {
      id: i,
      left: `${((i * 29 + 7) % 94) + 3}%`,
      tx: `${drift}px`,
      ty: `${fall}vh`,
      rot: `${i % 2 === 0 ? spin : -spin}deg`,
      delay: `${(i % 7) * 0.06}s`,
      duration: `${1.85 + (i % 5) * 0.22}s`,
      color: COLORS[i % COLORS.length] ?? "#d4a024",
      size: 7 + (i % 4) * 2,
    };
  });
}

export function playVictorySound() {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.09);
      gain.gain.setValueAtTime(0.08, ctx.currentTime + idx * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.09 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.09);
      osc.stop(ctx.currentTime + idx * 0.09 + 0.36);
    });
  } catch {
    // Ignore audio context blocks.
  }
}

export function playTickSound() {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(680, ctx.currentTime);
    gain.gain.setValueAtTime(0.04, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.05);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.055);
  } catch {
    // Ignore audio context blocks.
  }
}

export function ConfettiBurst({ active }: { active: boolean }) {
  const [pieces] = useState<Piece[]>(() => buildPieces(42));
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!active) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    setVisible(true);
    playVictorySound();
    const t = setTimeout(() => setVisible(false), 2600);
    return () => clearTimeout(t);
  }, [active]);

  if (!visible) return null;

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
      {pieces.map((p) => (
        <span
          key={p.id}
          className="confetti-piece"
          style={
            {
              left: p.left,
              width: `${p.size}px`,
              height: `${p.size * 1.4}px`,
              backgroundColor: p.color,
              borderRadius: "2px",
              animationDelay: p.delay,
              animationDuration: p.duration,
              "--tx": p.tx,
              "--ty": p.ty,
              "--rot": p.rot,
            } as Record<string, string>
          }
        />
      ))}
    </div>
  );
}
