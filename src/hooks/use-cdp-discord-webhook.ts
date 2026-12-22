import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef } from "react";

import { buildCdpWebhookKey, getCdpRemainingMs, isValidDiscordId } from "@/lib/discord";
import { notifyCdpZeroDiscord } from "@/lib/discord.functions";

const MAX_TIMEOUT_MS = 2_147_483_647;
const STORAGE_PREFIX = "eb_cdp_webhook_sent:";

function wasAlreadySentLocally(key: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(STORAGE_PREFIX + key) === "1";
  } catch {
    return false;
  }
}

function markSentLocally(key: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_PREFIX + key, "1");
  } catch {
    // Ignore storage quota / privacy mode errors; server dedupe also protects against repeats.
  }
}

/**
 * Monitora o timer de CDP do militar e dispara automaticamente um POST server-side
 * para o webhook do Discord assim que o tempo restante chegar a zero (1 envio por ciclo).
 */
export function useCdpDiscordWebhook(params: {
  userId: string;
  discordId: string | null | undefined;
  rank: string;
  rankSince: string;
  cdpCleared: boolean;
  onReachedZero?: () => void;
}) {
  const { userId, discordId, rank, rankSince, cdpCleared, onReachedZero } = params;
  const sendWebhook = useServerFn(notifyCdpZeroDiscord);
  const attemptedRef = useRef<Set<string>>(new Set());
  const reachedZeroRef = useRef(onReachedZero);
  reachedZeroRef.current = onReachedZero;

  useEffect(() => {
    const cleanDiscordId = (discordId ?? "").trim();
    const hasValidDiscord = isValidDiscordId(cleanDiscordId);
    const sinceDate = new Date(rankSince);
    if (Number.isNaN(sinceDate.getTime())) return;

    let timer: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;

    const triggerIfReady = () => {
      if (cancelled) return;
      const remainingMs = getCdpRemainingMs(rank, sinceDate, new Date(), cdpCleared);
      if (remainingMs === null) return;

      if (remainingMs > 0) {
        timer = setTimeout(triggerIfReady, Math.min(remainingMs, MAX_TIMEOUT_MS));
        return;
      }

      reachedZeroRef.current?.();

      if (!hasValidDiscord) return;
      const dedupeKey = buildCdpWebhookKey({
        userId,
        rank,
        rankSince,
        cdpCleared,
        discordId: cleanDiscordId,
      });

      if (attemptedRef.current.has(dedupeKey) || wasAlreadySentLocally(dedupeKey)) return;
      attemptedRef.current.add(dedupeKey);

      void sendWebhook({
        data: {
          userId,
          discordId: cleanDiscordId,
          rank,
          rankSince,
          cdpCleared,
        },
      })
        .then((res) => {
          if (res.sent || res.duplicate) {
            markSentLocally(dedupeKey);
          } else {
            // Não grava no localStorage quando não configurado ou em falha temporária.
            attemptedRef.current.delete(dedupeKey);
          }
        })
        .catch(() => {
          attemptedRef.current.delete(dedupeKey);
        });
    };

    triggerIfReady();

    return () => {
      cancelled = true;
      if (timer !== null) clearTimeout(timer);
    };
  }, [userId, discordId, rank, rankSince, cdpCleared, sendWebhook]);
}
