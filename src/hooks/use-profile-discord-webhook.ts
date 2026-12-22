import { useServerFn } from "@tanstack/react-start";
import { useCallback } from "react";

import { supabase } from "@/integrations/supabase/client";
import { extractRawDiscordId } from "@/lib/discord";
import { notifyRankAndDivisionDiscord } from "@/lib/discord.functions";
import { divisionInfo } from "@/lib/divisions";

/** Resolve o nome exato da divisão (ou `null` se não houver divisão). */
export function resolveExactDivisionName(
  divisionCodeOrName: string | null | undefined,
): string | null {
  const clean = (divisionCodeOrName ?? "").trim();
  if (!clean) return null;
  const info = divisionInfo(clean);
  if (!info.name || info.name.toLowerCase() === "sem divisão") return null;
  return info.name;
}

/** Busca apenas o registro do militar alvo (rank, division, discord_username) pelo nick. */
export async function fetchMemberDiscordTarget(nick: string): Promise<{
  nick: string;
  rank: string;
  division: string | null;
  discord_username: string | null;
} | null> {
  const cleanNick = nick.trim();
  if (!cleanNick) return null;
  const { data } = await supabase
    .from("profiles")
    .select("nick, rank, division, discord_username")
    .ilike("nick", cleanNick)
    .maybeSingle();
  return data ?? null;
}

/**
 * Hook utilitário para enviar ao Webhook do Discord:
 * 1) `<@ID_DO_DISCORD> NOME_EXATO_DA_PATENTE`
 * 2) (se houver divisão) `<@ID_DO_DISCORD> NOME_EXATO_DA_DIVISAO`
 */
export function useProfileDiscordWebhook() {
  const send = useServerFn(notifyRankAndDivisionDiscord);

  return useCallback(
    (params: {
      discordId: string | null | undefined;
      rank: string;
      division?: string | null | undefined;
    }) => {
      const cleanId = extractRawDiscordId(params.discordId ?? "");
      const cleanRank = params.rank.trim();
      if (!cleanId || !cleanRank) return;

      const exactDivision = resolveExactDivisionName(params.division);
      void send({
        data: {
          discordId: cleanId,
          rank: cleanRank,
          division: exactDivision,
        },
      }).catch(() => {});
    },
    [send],
  );
}
