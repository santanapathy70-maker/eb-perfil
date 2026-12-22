// Vinculação simples do Discord: o militar informa o @ e confirma com um código EB-0000.
// Sincroniza o cargo exibido do Discord automaticamente com a patente no grupo Roblox 739314350.

import { RANKS, normalizeRankName } from "./ranks";

const DAY_MS = 86_400_000;

/** Tira o "@" e deixa minúsculo; null quando não é um usuário do Discord válido. */
export function normalizeDiscord(text: string): string | null {
  const clean = text.trim().replace(/^@+/, "").toLowerCase();
  return /^[a-z0-9._]{2,32}$/.test(clean) ? clean : null;
}

/** Valida um ID numérico (snowflake) ou identificador de Discord sem espaços ou quebras de linha. */
export function isValidDiscordId(text: string): boolean {
  const clean = text.trim();
  if (!clean || clean.length > 64) return false;
  return /^\d{17,20}$/.test(clean) || /^[a-zA-Z0-9._]{2,32}$/.test(clean);
}

/** Remove `<@>`, `<@!>`, `>` e `@` iniciais para obter o ID bruto válido (evita `<@<@...>>`). */
export function extractRawDiscordId(text: string): string | null {
  const clean = text.trim().replace(/^<@!?/, "").replace(/>$/, "").replace(/^@+/, "").trim();
  return isValidDiscordId(clean) ? clean : null;
}

/** Garante o formato `<@ID_DO_DISCORD>` sem duplicar os delimitadores. */
export function formatDiscordMention(text: string): string | null {
  const raw = extractRawDiscordId(text);
  return raw ? `<@${raw}>` : null;
}

function sanitizeSingleLine(text: string | null | undefined, maxLen = 120): string {
  return (text ?? "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim()
    .slice(0, maxLen);
}

/**
 * Monta as mensagens de webhook para perfil/patente/divisão:
 * 1) `<@ID_DO_DISCORD> NOME_EXATO_DA_PATENTE`
 * 2) (se houver divisão) `<@ID_DO_DISCORD> NOME_EXATO_DA_DIVISAO`
 */
export function buildRankAndDivisionWebhookMessages(params: {
  discordId: string;
  rank: string;
  division?: string | null;
}): string[] {
  const mention = formatDiscordMention(params.discordId);
  if (!mention) return [];
  const cleanRank = sanitizeSingleLine(params.rank);
  const cleanDivision = sanitizeSingleLine(params.division);
  const messages: string[] = [];
  if (cleanRank) messages.push(`${mention} ${cleanRank}`);
  if (cleanDivision && cleanDivision.toLowerCase() !== "sem divisão") {
    messages.push(`${mention} ${cleanDivision}`);
  }
  return messages;
}

/** Chave única para evitar reenvio duplicado do webhook no mesmo ciclo de CDP. */
export function buildCdpWebhookKey(params: {
  userId: string;
  rank: string;
  rankSince: string;
  cdpCleared: boolean;
  discordId: string;
}): string {
  const cycle = params.cdpCleared ? "cleared" : "timer";
  return `${params.userId}:${normalizeRankName(params.rank)}:${params.rankSince}:${cycle}:${params.discordId.trim()}`;
}

/**
 * Tempo restante (em ms) para o timer de CDP chegar a zero.
 * Retorna `null` quando a patente não possui próximo nível com CDP.
 */
export function getCdpRemainingMs(
  rank: string,
  since: Date,
  now: Date,
  cleared = false,
): number | null {
  const norm = normalizeRankName(rank);
  const index = RANKS.findIndex((r) => r.name === norm);
  const current = RANKS[index];
  const next = RANKS[index + 1];
  if (!current || !next || current.cdpDays === 0 || next.staff) return null;
  if (cleared) return 0;
  const total = current.cdpDays * DAY_MS;
  const elapsed = Math.max(0, now.getTime() - since.getTime());
  return Math.max(0, total - elapsed);
}

export function newDiscordCode() {
  const n = (crypto.getRandomValues(new Uint32Array(1))[0] ?? 0) % 10000;
  return `EB-${String(n).padStart(4, "0")}`;
}

/** Cargo sincronizado automaticamente no Discord do EB Emperor (Grupo 739314350). */
export function syncedDiscordRole(rank: string, groupRole?: string | null): string {
  const norm = normalizeRankName(rank);
  if (norm === "Creator") return "👑 Creator · Dono EB Emperor";
  if (norm === "Sub-Creator") return "👑 Sub-Creator · Alto Comando";
  if (norm === "Zio Company") return "🛡️ Zio Company";
  if (norm === "HeadAdmin") return "⚔️ HeadAdmin";
  if (groupRole && groupRole.trim()) return `${norm} (${groupRole.trim()})`;
  return norm;
}

const fold = (text: string | null | undefined) =>
  (text ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/** Busca da aba Militares: nick do Roblox, @ do Discord, patente ou cargo no grupo. */
export function matchesMember(
  member: {
    nick: string;
    war_name: string | null;
    discord_username: string | null;
    rank: string;
    group_role: string | null;
  },
  search: string,
) {
  const term = fold(search.trim().replace(/^@+/, ""));
  if (!term) return true;
  return [member.nick, member.war_name, member.discord_username, member.rank, member.group_role]
    .map(fold)
    .some((value) => value.includes(term));
}
