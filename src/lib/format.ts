import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

export const formatDateTime = (iso: string) =>
  format(new Date(iso), "EEE, dd/MM 'às' HH:mm", { locale: ptBR });
export const formatDate = (iso: string) => format(new Date(iso), "dd/MM/yyyy", { locale: ptBR });

/**
 * Formata saldos gigantes de Emperor Coins de forma compacta (1M, 1,5B, 1T)
 * para caber com folga em telas de celular sem quebrar o layout.
 */
export function formatCompactCoins(value: number): string {
  if (!Number.isFinite(value)) return "0";
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";

  const fmt = (divisor: number, suffix: string) => {
    const scaled = abs / divisor;
    const rounded = Math.round(scaled * 100) / 100;
    const text = Number.isInteger(rounded)
      ? String(rounded)
      : rounded.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
    return `${sign}${text}${suffix}`;
  };

  if (abs >= 1_000_000_000_000_000) return fmt(1_000_000_000_000_000, "Q");
  if (abs >= 1_000_000_000_000) return fmt(1_000_000_000_000, "T");
  if (abs >= 1_000_000_000) return fmt(1_000_000_000, "B");
  if (abs >= 1_000_000) return fmt(1_000_000, "M");
  return Math.trunc(value).toLocaleString("pt-BR");
}
