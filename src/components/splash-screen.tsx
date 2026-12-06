import { useEffect, useState } from "react";
import { BrandMark, GROUP_ID, GROUP_NAME } from "./brand";

export function SplashScreen() {
  const [visible, setVisible] = useState(false);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const key = "eb_perfil_splash_shown";
    if (window.sessionStorage.getItem(key)) return;
    window.sessionStorage.setItem(key, "1");
    setVisible(true);
    const fadeTimer = setTimeout(() => setFading(true), 950);
    const hideTimer = setTimeout(() => setVisible(false), 1400);
    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(hideTimer);
    };
  }, []);

  if (!visible) return null;

  return (
    <div
      aria-hidden="true"
      onClick={() => setVisible(false)}
      className={`splash fixed inset-0 z-50 flex flex-col items-center justify-center transition-opacity duration-400 ${
        fading ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
    >
      <div className="relative flex flex-col items-center text-center">
        <div className="splash-crest rounded-3xl border border-primary/50 bg-card/85 p-6 shadow-2xl shadow-primary/25">
          <BrandMark className="size-20" />
        </div>
        <h1 className="rank-shimmer mt-5 font-display text-4xl font-bold uppercase tracking-[0.18em] text-primary">
          EB PERFIL
        </h1>
        <p className="mt-1 text-xs font-semibold uppercase tracking-[0.25em] text-muted-foreground">
          {GROUP_NAME} · Grupo {GROUP_ID}
        </p>
      </div>
    </div>
  );
}
