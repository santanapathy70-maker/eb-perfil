import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildCdpWebhookKey,
  buildRankAndDivisionWebhookMessages,
  extractRawDiscordId,
  formatDiscordMention,
  getCdpRemainingMs,
  isValidDiscordId,
  matchesMember,
  newDiscordCode,
  normalizeDiscord,
  syncedDiscordRole,
} from "@/lib/discord";
import {
  isValidDiscordWebhookUrl,
  resetCdpWebhookDedupeCache,
  sendCdpZeroDiscordWebhook,
  sendRankAndDivisionDiscordWebhooks,
} from "@/lib/discord.server";

const member = {
  nick: "rip_zio850",
  war_name: "Zio",
  discord_username: "paty.santana",
  rank: "3º Sargento",
  group_role: "Owner",
};

describe("vinculação do Discord", () => {
  it("accepts the @username and stores it without the @", () => {
    expect(normalizeDiscord(" @Paty.Santana ")).toBe("paty.santana");
    expect(normalizeDiscord("a")).toBeNull();
    expect(normalizeDiscord("nome com espaço")).toBeNull();
  });

  it("validates numeric Discord IDs and handles", () => {
    expect(isValidDiscordId("123456789012345678")).toBe(true);
    expect(isValidDiscordId("paty.santana")).toBe(true);
    expect(isValidDiscordId("")).toBe(false);
    expect(isValidDiscordId("id com espaço")).toBe(false);
    expect(isValidDiscordId("12345\n67890")).toBe(false);
  });

  it("generates codes like EB-8392", () => {
    expect(newDiscordCode()).toMatch(/^EB-\d{4}$/);
  });

  it("syncs displayed Discord role with EB Emperor rank", () => {
    expect(syncedDiscordRole("Creator")).toContain("Creator");
    expect(syncedDiscordRole("1º Tenente", "1º Tenente")).toBe("1º Tenente (1º Tenente)");
    expect(syncedDiscordRole("Soldado")).toBe("Soldado");
  });
});

describe("busca da aba Militares", () => {
  it("finds by Roblox nick, Discord @ or rank", () => {
    expect(matchesMember(member, "ZIO850")).toBe(true);
    expect(matchesMember(member, "@paty")).toBe(true);
    expect(matchesMember(member, "sargento")).toBe(true);
    expect(matchesMember(member, "owner")).toBe(true);
    expect(matchesMember(member, "")).toBe(true);
    expect(matchesMember(member, "capitão")).toBe(false);
  });
});

describe("webhook do Discord quando o CDP zera", () => {
  beforeEach(() => {
    resetCdpWebhookDedupeCache();
  });

  it("accepts only official HTTPS Discord webhook URLs", () => {
    expect(isValidDiscordWebhookUrl("https://discord.com/api/webhooks/123456789/abc_DEF-123")).toBe(
      true,
    );
    expect(
      isValidDiscordWebhookUrl("https://ptb.discord.com/api/webhooks/123456789/token-xyz"),
    ).toBe(true);
    expect(isValidDiscordWebhookUrl("https://discord.com")).toBe(false);
    expect(isValidDiscordWebhookUrl("http://discord.com/api/webhooks/123456789/token")).toBe(false);
    expect(isValidDiscordWebhookUrl("https://evil.example/api/webhooks/123456789/token")).toBe(
      false,
    );
    expect(isValidDiscordWebhookUrl("")).toBe(false);
  });

  it("computes remaining CDP time accurately", () => {
    const start = new Date("2026-01-01T00:00:00.000Z");
    expect(getCdpRemainingMs("Soldado", start, new Date("2026-01-01T00:00:00.000Z"), true)).toBe(0);
    const later = getCdpRemainingMs("Soldado", start, new Date("2026-01-01T01:00:00.000Z"), false);
    expect(later).not.toBeNull();
    expect(later!).toBeGreaterThan(0);
    expect(getCdpRemainingMs("Soldado", start, new Date("2026-06-01T00:00:00.000Z"), false)).toBe(
      0,
    );
    expect(getCdpRemainingMs("Creator", start, new Date("2026-06-01T00:00:00.000Z"), false)).toBe(
      null,
    );
  });

  it("sends POST with strictly { content: discordId } and deduplicates repeats", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    const webhookUrl = "https://discord.com/api/webhooks/987654321/test_token";
    const dedupeKey = buildCdpWebhookKey({
      userId: "user-1",
      rank: "Soldado",
      rankSince: "2026-01-01T00:00:00.000Z",
      cdpCleared: false,
      discordId: "123456789012345678",
    });

    const first = await sendCdpZeroDiscordWebhook({
      discordId: "123456789012345678",
      dedupeKey,
      webhookUrl,
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    expect(first).toEqual({ sent: true, configured: true, status: 204 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [calledUrl, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(calledUrl).toBe(webhookUrl);
    expect(init.method).toBe("POST");
    expect(init.body).toBe('{"content":"123456789012345678"}');
    expect(init.redirect).toBe("error");

    const second = await sendCdpZeroDiscordWebhook({
      discordId: "123456789012345678",
      dedupeKey,
      webhookUrl,
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    expect(second).toEqual({ sent: false, configured: true, duplicate: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("returns unconfigured error when DISCORD_CDP_WEBHOOK_URL is missing or bare discord.com", async () => {
    const fetchMock = vi.fn();
    const missing = await sendCdpZeroDiscordWebhook({
      discordId: "123456789012345678",
      dedupeKey: "k-missing",
      webhookUrl: "",
      fetchImpl: fetchMock as unknown as typeof fetch,
    });
    expect(missing.sent).toBe(false);
    expect(missing.configured).toBe(false);

    const bareHost = await sendCdpZeroDiscordWebhook({
      discordId: "123456789012345678",
      dedupeKey: "k-bare",
      webhookUrl: "https://discord.com",
      fetchImpl: fetchMock as unknown as typeof fetch,
    });
    expect(bareHost.sent).toBe(false);
    expect(bareHost.configured).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("webhook do Discord para perfil, patente e divisão", () => {
  it("normalizes Discord IDs into a single <@ID> mention without double-wrapping", () => {
    expect(extractRawDiscordId("123456789012345678")).toBe("123456789012345678");
    expect(extractRawDiscordId("<@123456789012345678>")).toBe("123456789012345678");
    expect(extractRawDiscordId("<@!123456789012345678>")).toBe("123456789012345678");
    expect(formatDiscordMention("<@123456789012345678>")).toBe("<@123456789012345678>");
    expect(formatDiscordMention("@123456789012345678")).toBe("<@123456789012345678>");
    expect(formatDiscordMention("invalido com espaco")).toBeNull();
  });

  it("builds 1 message for rank only and 2 messages when division is present", () => {
    expect(
      buildRankAndDivisionWebhookMessages({
        discordId: "123456789012345678",
        rank: "Cabo",
        division: null,
      }),
    ).toEqual(["<@123456789012345678> Cabo"]);

    expect(
      buildRankAndDivisionWebhookMessages({
        discordId: "123456789012345678",
        rank: "Cabo",
        division: "Sem divisão",
      }),
    ).toEqual(["<@123456789012345678> Cabo"]);

    expect(
      buildRankAndDivisionWebhookMessages({
        discordId: "<@123456789012345678>",
        rank: "Cabo\nExtra",
        division: "Infantaria",
      }),
    ).toEqual(["<@123456789012345678> Cabo Extra", "<@123456789012345678> Infantaria"]);
  });

  it("sends 1 POST for rank only and 2 sequential POSTs when member also has a division", async () => {
    const fetchMock = vi.fn().mockImplementation(async () => new Response(null, { status: 204 }));
    const webhookUrl = "https://discord.com/api/webhooks/987654321/test_token";

    const single = await sendRankAndDivisionDiscordWebhooks({
      discordId: "123456789012345678",
      rank: "Soldado",
      division: null,
      webhookUrl,
      fetchImpl: fetchMock as unknown as typeof fetch,
    });
    expect(single).toEqual({
      sent: true,
      configured: true,
      sentCount: 1,
      totalMessages: 1,
      statuses: [204],
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, firstInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(String(firstInit.body))).toEqual({
      content: "<@123456789012345678> Soldado",
      allowed_mentions: { parse: [], users: ["123456789012345678"] },
    });

    fetchMock.mockClear();

    const both = await sendRankAndDivisionDiscordWebhooks({
      discordId: "123456789012345678",
      rank: "Cabo",
      division: "Infantaria",
      webhookUrl,
      fetchImpl: fetchMock as unknown as typeof fetch,
    });
    expect(both).toEqual({
      sent: true,
      configured: true,
      sentCount: 2,
      totalMessages: 2,
      statuses: [204, 204],
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [, rankInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    const [, divInit] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(JSON.parse(String(rankInit.body))).toEqual({
      content: "<@123456789012345678> Cabo",
      allowed_mentions: { parse: [], users: ["123456789012345678"] },
    });
    expect(JSON.parse(String(divInit.body))).toEqual({
      content: "<@123456789012345678> Infantaria",
      allowed_mentions: { parse: [], users: ["123456789012345678"] },
    });
  });

  it("blocks invalid bare https://discord.com webhook URLs without fetching", async () => {
    const fetchMock = vi.fn();
    const res = await sendRankAndDivisionDiscordWebhooks({
      discordId: "123456789012345678",
      rank: "Cabo",
      division: "Infantaria",
      webhookUrl: "https://discord.com",
      fetchImpl: fetchMock as unknown as typeof fetch,
    });
    expect(res.sent).toBe(false);
    expect(res.configured).toBe(false);
    expect(res.sentCount).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
