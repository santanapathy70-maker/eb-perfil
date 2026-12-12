import { useEffect, useState } from "react";
import { isDocumentVisible } from "@/lib/performance";

export function useVisibilityAwareNow(intervalMs = 1000): Date {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    if (typeof window === "undefined") return;
    let id: number | null = null;

    const start = () => {
      if (id !== null || !isDocumentVisible()) return;
      setNow(new Date());
      id = window.setInterval(() => {
        if (isDocumentVisible()) {
          setNow(new Date());
        }
      }, intervalMs);
    };

    const stop = () => {
      if (id !== null) {
        window.clearInterval(id);
        id = null;
      }
    };

    const onVis = () => {
      if (isDocumentVisible()) start();
      else stop();
    };

    start();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [intervalMs]);

  return now;
}

export function LiveCountdownText({
  render,
  intervalMs = 1000,
}: {
  render: (now: Date) => string;
  intervalMs?: number;
}) {
  const now = useVisibilityAwareNow(intervalMs);
  return <>{render(now)}</>;
}
