import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildCdpWebhookKey,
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
