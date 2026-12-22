import {
  buildRankAndDivisionWebhookMessages,
  extractRawDiscordId,
  isValidDiscordId,
} from "./discord";

const ALLOWED_DISCORD_WEBHOOK_HOSTS = new Set([
  "discord.com",
  "discordapp.com",
  "canary.discord.com",
  "ptb.discord.com",
]);

const DISCORD_WEBHOOK_PATH_RE = /^\/api\/webhooks\/\d+\/[A-Za-z0-9._-]+$/;
const WEBHOOK_TIMEOUT_MS = 5000;
const MAX_SENT_CACHE_SIZE = 5000;

const sentCdpWebhooks = new Set<string>();
const inFlightCdpWebhooks = new Set<string>();

export type CdpWebhookResult = {
  sent: boolean;
  configured: boolean;
  duplicate?: boolean;
  status?: number;
  error?: string;
};

/**
 * Permite apenas URLs HTTPS oficiais de webhook do Discord (`/api/webhooks/<id>/<token>`),
 * evitando envios para a página inicial `https://discord.com` ou destinos externos.
 */
export function isValidDiscordWebhookUrl(raw: string | undefined | null): boolean {
  if (!raw) return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:") return false;
  if (!ALLOWED_DISCORD_WEBHOOK_HOSTS.has(parsed.hostname.toLowerCase())) return false;
  if (parsed.username || parsed.password) return false;
  return DISCORD_WEBHOOK_PATH_RE.test(parsed.pathname);
}

function rememberSentKey(key: string) {
  if (sentCdpWebhooks.size >= MAX_SENT_CACHE_SIZE) {
    const oldest = sentCdpWebhooks.values().next().value;
    if (oldest !== undefined) sentCdpWebhooks.delete(oldest);
  }
  sentCdpWebhooks.add(key);
}

/** Limpa o cache em memória de deduplicação (usado em testes unitários). */
export function resetCdpWebhookDedupeCache() {
  sentCdpWebhooks.clear();
  inFlightCdpWebhooks.clear();
}

/**
 * Envia automaticamente um POST para o Webhook do Discord configurado em
 * `process.env.DISCORD_CDP_WEBHOOK_URL` contendo apenas `{ content: discordId }`.
 */
export async function sendCdpZeroDiscordWebhook(params: {
  discordId: string;
  dedupeKey: string;
  webhookUrl?: string;
  fetchImpl?: typeof fetch;
}): Promise<CdpWebhookResult> {
  const cleanDiscordId = params.discordId.trim();
  if (!isValidDiscordId(cleanDiscordId)) {
    return {
      sent: false,
      configured: true,
      error: "ID do Discord inválido.",
    };
  }

  const targetUrl = (params.webhookUrl ?? process.env["DISCORD_CDP_WEBHOOK_URL"] ?? "").trim();
  if (!targetUrl) {
    return {
      sent: false,
      configured: false,
      error: "DISCORD_CDP_WEBHOOK_URL não configurada no servidor.",
    };
  }

  if (!isValidDiscordWebhookUrl(targetUrl)) {
    return {
      sent: false,
      configured: false,
      error:
        "Configure uma URL completa de Webhook do Discord (https://discord.com/api/webhooks/...) em DISCORD_CDP_WEBHOOK_URL.",
    };
  }

  if (sentCdpWebhooks.has(params.dedupeKey) || inFlightCdpWebhooks.has(params.dedupeKey)) {
    return {
      sent: false,
      configured: true,
      duplicate: true,
    };
  }

  inFlightCdpWebhooks.add(params.dedupeKey);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), WEBHOOK_TIMEOUT_MS);
  const fetcher = params.fetchImpl ?? fetch;

  try {
    const response = await fetcher(targetUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ content: cleanDiscordId }),
      redirect: "error",
      signal: controller.signal,
    });

    if (!response.ok) {
      return {
        sent: false,
        configured: true,
        status: response.status,
        error: `Discord respondeu com status ${response.status}.`,
      };
    }

    rememberSentKey(params.dedupeKey);
    return {
      sent: true,
      configured: true,
      status: response.status,
    };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === "AbortError";
    return {
      sent: false,
      configured: true,
      error: isAbort
        ? "Tempo limite excedido ao chamar o webhook do Discord."
        : "Falha ao enviar notificação para o webhook do Discord.",
    };
  } finally {
    clearTimeout(timeout);
    inFlightCdpWebhooks.delete(params.dedupeKey);
  }
}

export type RankDivisionWebhookResult = {
  sent: boolean;
  configured: boolean;
  sentCount: number;
  totalMessages: number;
  statuses: number[];
  error?: string;
};

/**
 * Envia automaticamente um POST para o Webhook do Discord com:
 * 1) `{ content: "<@ID_DO_DISCORD> NOME_EXATO_DA_PATENTE" }`
 * 2) Se o militar também tiver divisão, envia imediatamente um segundo POST com:
 *    `{ content: "<@ID_DO_DISCORD> NOME_EXATO_DA_DIVISAO" }`
 */
export async function sendRankAndDivisionDiscordWebhooks(params: {
  discordId: string;
  rank: string;
  division?: string | null | undefined;
  webhookUrl?: string;
  fetchImpl?: typeof fetch;
}): Promise<RankDivisionWebhookResult> {
  const rawId = extractRawDiscordId(params.discordId);
  const messages = buildRankAndDivisionWebhookMessages({
    discordId: params.discordId,
    rank: params.rank,
    division: params.division ?? null,
  });

  if (!rawId || messages.length === 0) {
    return {
      sent: false,
      configured: true,
      sentCount: 0,
      totalMessages: 0,
      statuses: [],
      error: "ID do Discord ou patente inválidos.",
    };
  }

  const targetUrl = (params.webhookUrl ?? process.env["DISCORD_CDP_WEBHOOK_URL"] ?? "").trim();
  if (!targetUrl) {
    return {
      sent: false,
      configured: false,
      sentCount: 0,
      totalMessages: messages.length,
      statuses: [],
      error: "DISCORD_CDP_WEBHOOK_URL não configurada no servidor.",
    };
  }

  if (!isValidDiscordWebhookUrl(targetUrl)) {
    return {
      sent: false,
      configured: false,
      sentCount: 0,
      totalMessages: messages.length,
      statuses: [],
      error:
        "Configure uma URL completa de Webhook do Discord (https://discord.com/api/webhooks/...) em DISCORD_CDP_WEBHOOK_URL.",
    };
  }

  const fetcher = params.fetchImpl ?? fetch;
  const allowedMentions = /^\d{17,20}$/.test(rawId)
    ? { parse: [] as string[], users: [rawId] }
    : { parse: [] as string[] };

  const statuses: number[] = [];
  let sentCount = 0;

  for (const content of messages) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), WEBHOOK_TIMEOUT_MS);
    try {
      const response = await fetcher(targetUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          content,
          allowed_mentions: allowedMentions,
        }),
        redirect: "error",
        signal: controller.signal,
      });
      statuses.push(response.status);
      if (!response.ok) {
        return {
          sent: false,
          configured: true,
          sentCount,
          totalMessages: messages.length,
          statuses,
          error: `Discord respondeu com status ${response.status}.`,
        };
      }
      sentCount += 1;
    } catch (err) {
      const isAbort = err instanceof Error && err.name === "AbortError";
      return {
        sent: false,
        configured: true,
        sentCount,
        totalMessages: messages.length,
        statuses,
        error: isAbort
          ? "Tempo limite excedido ao chamar o webhook do Discord."
          : "Falha ao enviar notificação para o webhook do Discord.",
      };
    } finally {
      clearTimeout(timeout);
    }
  }

  return {
    sent: sentCount === messages.length,
    configured: true,
    sentCount,
    totalMessages: messages.length,
    statuses,
  };
}
