import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

export const formatDateTime = (iso: string) =>
  format(new Date(iso), "EEE, dd/MM 'às' HH:mm", { locale: ptBR });
export const formatDate = (iso: string) => format(new Date(iso), "dd/MM/yyyy", { locale: ptBR });

const MAX_SAFE_BI = BigInt(Number.MAX_SAFE_INTEGER);

const COMPACT_UNITS: ReadonlyArray<{ threshold: bigint; suffix: string }> = [
  { threshold: 10n ** 27n, suffix: "OQ" },
  { threshold: 10n ** 24n, suffix: "SP" },
  { threshold: 10n ** 21n, suffix: "SX" },
  { threshold: 10n ** 18n, suffix: "QQ" },
  { threshold: 10n ** 15n, suffix: "Q" },
  { threshold: 10n ** 12n, suffix: "T" },
  { threshold: 10n ** 9n, suffix: "B" },
  { threshold: 10n ** 6n, suffix: "M" },
];

export function toBigIntCoins(value: number | bigint | string | null | undefined): bigint {
  if (typeof value === "bigint") return value < 0n ? 0n : value;
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value <= 0) return 0n;
    return BigInt(Math.trunc(value));
  }
  if (typeof value === "string") {
    const cleaned = value.trim().replace(/[.\s_,]/g, "");
    if (/^\d+$/.test(cleaned)) {
      try {
        return BigInt(cleaned);
      } catch {
        return 0n;
      }
    }
  }
  return 0n;
}

export function bigCoinsToSafeNumber(value: bigint): number {
  if (value <= 0n) return 0;
  if (value >= MAX_SAFE_BI) return Number.MAX_SAFE_INTEGER;
  return Number(value);
}

export function getProfileBigCoins(
  profile:
    | {
        coins?: number | null;
        extra_data?: unknown;
      }
    | null
    | undefined,
): bigint {
  if (!profile) return 0n;
  const extra =
    profile.extra_data &&
    typeof profile.extra_data === "object" &&
    !Array.isArray(profile.extra_data)
      ? (profile.extra_data as Record<string, unknown>)
      : null;
  const exact = extra?.["coins_exact"];
  if (typeof exact === "string" && /^\d+$/.test(exact.trim())) {
    try {
      return BigInt(exact.trim());
    } catch {
      // fall through
    }
  }
  return toBigIntCoins(profile.coins ?? 0);
}

/**
 * Faz parsing seguro de entradas gigantes como:
 * "100000000000000000000000000OQ", "100000000000000000000000000", "500T", "1.5B", "10M".
 * Quando o número já possui 15+ dígitos seguido de "OQ", preserva os dígitos exatos sem overflow.
 */
export function parseBigCoinInput(raw: string): bigint | null {
  const trimmed = raw.trim().toUpperCase().replace(/\s+/g, "");
  if (!trimmed) return null;

  // Caso especial: dígitos inteiros + sufixo opcional ("100000000000000000000000000OQ" ou "500T")
  const match = trimmed.match(/^([0-9][0-9.,]*)(OQ|SP|SX|QQ|Q|T|B|M|K)?$/);
  if (!match) return null;

  const numPartRaw = match[1] ?? "";
  const unit = match[2] ?? "";

  // Remove separadores de milhar se não houver decimal ambíguo
  const normalizedNum = numPartRaw.includes(",")
    ? numPartRaw.replace(/\./g, "").replace(",", ".")
    : numPartRaw.replace(/,/g, "");

  // Se for inteiro gigante (sem ponto decimal), usar BigInt direto para precisão total
  if (/^\d+$/.test(normalizedNum)) {
    const base = BigInt(normalizedNum);
    if (!unit) return base;
    // Se já veio com escala gigante explícita (>= 15 dígitos) + "OQ", preserva o inteiro exato pedido
    if (unit === "OQ" && normalizedNum.length >= 15) return base;
    const multMap: Record<string, bigint> = {
      K: 10n ** 3n,
      M: 10n ** 6n,
      B: 10n ** 9n,
      T: 10n ** 12n,
      Q: 10n ** 15n,
      QQ: 10n ** 18n,
      SX: 10n ** 21n,
      SP: 10n ** 24n,
      OQ: 10n ** 27n,
    };
    return base * (multMap[unit] ?? 1n);
  }

  // Decimal com sufixo (ex: "1.5B" ou "2.25T")
  const decMatch = normalizedNum.match(/^(\d+)\.(\d+)$/);
  if (!decMatch) return null;
  const intPart = decMatch[1] ?? "0";
  const fracPart = (decMatch[2] ?? "").slice(0, 12);
  const multExp: Record<string, number> = {
    "": 0,
    K: 3,
    M: 6,
    B: 9,
    T: 12,
    Q: 15,
    QQ: 18,
    SX: 21,
    SP: 24,
    OQ: 27,
  };
  const exp = multExp[unit] ?? 0;
  if (exp === 0) return BigInt(intPart);
  const shift = exp - fracPart.length;
  if (shift < 0) {
    return BigInt(`${intPart}${fracPart.slice(0, exp)}`);
  }
  return BigInt(`${intPart}${fracPart}${"0".repeat(shift)}`);
}

export function formatBigCoinsFull(value: number | bigint | string): string {
  const bi = toBigIntCoins(value);
  const s = bi.toString();
  return s.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/**
 * Formata saldos gigantes de Emperor Coins de forma compacta (1M, 1,5B, 1T, 1Q, 100SP, 1OQ)
 * com suporte completo a BigInt sem nunca retornar Infinity ou NaN.
 */
export function formatCompactCoins(value: number | bigint | string): string {
  if (typeof value === "number" && !Number.isFinite(value)) return "0";
  const sign =
    (typeof value === "bigint" && value < 0n) || (typeof value === "number" && value < 0)
      ? "-"
      : "";
  const absBi =
    typeof value === "bigint"
      ? value < 0n
        ? -value
        : value
      : typeof value === "string"
        ? toBigIntCoins(value)
        : BigInt(Math.trunc(Math.abs(value)));

  for (const unit of COMPACT_UNITS) {
    if (absBi >= unit.threshold) {
      const scaled = (absBi * 100n) / unit.threshold;
      const intPart = scaled / 100n;
      const fracPart = Number(scaled % 100n);
      if (fracPart === 0) return `${sign}${intPart.toString()}${unit.suffix}`;
      const fracStr =
        fracPart % 10 === 0 ? String(fracPart / 10) : String(fracPart).padStart(2, "0");
      return `${sign}${intPart.toString()},${fracStr}${unit.suffix}`;
    }
  }

  return `${sign}${formatBigCoinsFull(absBi)}`;
}

/**
 * Faz parsing seguro de estoques ilimitados (1 até 100000000000000000+) usando BigInt.
 */
export function parseStockBigInt(
  value: number | bigint | string | null | undefined,
  fallback = 50n,
): bigint {
  if (typeof value === "bigint") return value >= 1n ? value : fallback;
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value < 1) return fallback;
    return BigInt(Math.trunc(value));
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return fallback;
    const big = parseBigCoinInput(trimmed);
    if (big !== null && big >= 1n) return big;
    const digitsOnly = trimmed.replace(/\D+/g, "");
    if (digitsOnly) {
      try {
        const parsed = BigInt(digitsOnly);
        return parsed >= 1n ? parsed : fallback;
      } catch {
        return fallback;
      }
    }
  }
  return fallback;
}

export function subtractStockBigInt(
  maxStock: number | bigint | string | null | undefined,
  claimedCount: number | bigint,
): bigint {
  const maxBi = parseStockBigInt(maxStock, 0n);
  const usedBi = typeof claimedCount === "bigint" ? claimedCount : toBigIntCoins(claimedCount);
  if (maxBi <= usedBi) return 0n;
  return maxBi - usedBi;
}

export function formatStockDisplay(value: number | bigint | string | null | undefined): string {
  const bi = parseStockBigInt(value, 0n);
  if (bi < 1_000_000n) return formatBigCoinsFull(bi);
  return formatCompactCoins(bi);
}
