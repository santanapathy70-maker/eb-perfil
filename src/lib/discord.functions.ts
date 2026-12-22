import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  buildCdpWebhookKey,
  extractRawDiscordId,
  getCdpRemainingMs,
  isValidDiscordId,
} from "./discord";
import { sendCdpZeroDiscordWebhook, sendRankAndDivisionDiscordWebhooks } from "./discord.server";

const NotifyCdpZeroInputSchema = z.object({
  userId: z.string().trim().min(1).max(120),
  discordId: z.string().trim().min(1).max(64).refine(isValidDiscordId, "ID do Discord inválido."),
  rank: z.string().trim().min(1).max(80),
  rankSince: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .refine((value) => !Number.isNaN(Date.parse(value)), "Data rankSince inválida."),
  cdpCleared: z.boolean().default(false),
});

/**
 * Envia o ID do Discord do militar no campo `content` para o webhook do Discord
 * assim que o timer do CDP dele chegar a zero (com deduplicação por ciclo).
 */
export const notifyCdpZeroDiscord = createServerFn({ method: "POST" })
  .inputValidator((input) => NotifyCdpZeroInputSchema.parse(input))
  .handler(async ({ data }) => {
    const remainingMs = getCdpRemainingMs(
      data.rank,
      new Date(data.rankSince),
      new Date(),
      data.cdpCleared,
    );

    if (remainingMs === null || remainingMs > 0) {
      return {
        sent: false,
        configured: true,
        error: "O timer de CDP ainda não chegou a zero.",
      };
    }

    const dedupeKey = buildCdpWebhookKey({
      userId: data.userId,
      rank: data.rank,
      rankSince: data.rankSince,
      cdpCleared: data.cdpCleared,
      discordId: data.discordId,
    });

    return sendCdpZeroDiscordWebhook({
      discordId: data.discordId,
      dedupeKey,
    });
  });

const NotifyRankAndDivisionInputSchema = z.object({
  discordId: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .refine((value) => extractRawDiscordId(value) !== null, "ID do Discord inválido."),
  rank: z.string().trim().min(1).max(120),
  division: z.string().trim().max(120).nullable().optional(),
});

/**
 * Sempre que um militar salvar o perfil, entrar em uma divisão ou mudar de patente:
 * 1) POST com `content: "<@ID_DO_DISCORD> NOME_EXATO_DA_PATENTE"`
 * 2) Se também tiver divisão, 2º POST com `content: "<@ID_DO_DISCORD> NOME_EXATO_DA_DIVISAO"`
 */
export const notifyRankAndDivisionDiscord = createServerFn({ method: "POST" })
  .inputValidator((input) => NotifyRankAndDivisionInputSchema.parse(input))
  .handler(async ({ data }) => {
    return sendRankAndDivisionDiscordWebhooks({
      discordId: data.discordId,
      rank: data.rank,
      division: data.division ?? null,
    });
  });
