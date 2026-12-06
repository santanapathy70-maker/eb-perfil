// Vinculação simples do Discord: o militar informa o @ e confirma com um código EB-0000.
// Sincroniza o cargo exibido do Discord automaticamente com a patente no grupo Roblox 739314350.

import { normalizeRankName } from "./ranks";

/** Tira o "@" e deixa minúsculo; null quando não é um usuário do Discord válido. */
export function normalizeDiscord(text: string): string | null {
  const clean = text.trim().replace(/^@+/, "").toLowerCase();
  return /^[a-z0-9._]{2,32}$/.test(clean) ? clean : null;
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
