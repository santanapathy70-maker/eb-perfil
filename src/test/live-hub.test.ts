import { beforeEach, describe, expect, it } from "vitest";

import {
  DISCORD_VERIFICATION_CODE,
  TEMP_PASS_DAYS,
  getDiscordGateStatus,
  readLiveGiftAnnouncements,
  registerTikTokGiftAndCode,
  sanitizeLiveStreamUrl,
  startTemporaryPass,
  tryRedeemLiveGiftCode,
  verifyDiscordGateCode,
} from "@/lib/live-hub";

describe("Central de Lives e Verificação Discord", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("unlocks permanently with official code EB2026 (case-insensitive)", () => {
    expect(getDiscordGateStatus("u1").access).toBe("unverified");
    expect(verifyDiscordGateCode("u1", "ERRADO")).toBe(false);
    expect(getDiscordGateStatus("u1").access).toBe("unverified");

    expect(verifyDiscordGateCode("u1", `  ${DISCORD_VERIFICATION_CODE.toLowerCase()}  `)).toBe(
      true,
    );
    expect(getDiscordGateStatus("u1").access).toBe("verified");
  });

  it("grants a 21-day temporary pass and blocks access after 21 days without resetting", () => {
    const start = new Date("2026-01-01T00:00:00.000Z");
    startTemporaryPass("u2", start.toISOString());

    const day0 = getDiscordGateStatus("u2", start.getTime());
    expect(day0.access).toBe("temp_active");
    expect(day0.daysLeft).toBe(TEMP_PASS_DAYS);

    // Chamar novamente não reinicia o prazo de 21 dias.
    const day10 = new Date("2026-01-11T00:00:00.000Z");
    startTemporaryPass("u2", day10.toISOString());
    expect(getDiscordGateStatus("u2", day10.getTime()).daysLeft).toBe(11);

    const day22 = new Date("2026-01-23T00:00:00.000Z");
    expect(getDiscordGateStatus("u2", day22.getTime()).access).toBe("temp_expired");
  });

  it("accepts only HTTPS TikTok or YouTube URLs for live streams", () => {
    expect(sanitizeLiveStreamUrl("https://www.tiktok.com/@ebemperor/live").ok).toBe(true);
    expect(sanitizeLiveStreamUrl("https://youtu.be/abc123").ok).toBe(true);
    expect(sanitizeLiveStreamUrl("").ok).toBe(true);
    expect(sanitizeLiveStreamUrl("javascript:alert(1)").ok).toBe(false);
    expect(sanitizeLiveStreamUrl("http://www.tiktok.com/@ebemperor/live").ok).toBe(false);
    expect(sanitizeLiveStreamUrl("https://evil.example/live").ok).toBe(false);
  });

  it("registers a Galáxia gift announcement, generates a global code, and delivers rewards once per user", async () => {
    const { announcement, rewardCode } = await registerTikTokGiftAndCode({
      giftTier: "galaxia",
      viewerHandle: "@espectador_vip",
      rank: "Cabo",
      division: "INF",
      createdBy: "rip_zio850",
      createdByUserId: "creator-1",
    });

    expect(announcement.viewerHandle).toBe("espectador_vip");
    expect(rewardCode.isGlobal).toBe(true);
    expect(rewardCode.code).toMatch(/^GALAXIA-/);
    expect(readLiveGiftAnnouncements()).toHaveLength(1);

    const redeemed = await tryRedeemLiveGiftCode(rewardCode.code, "member-1");
    expect(redeemed).not.toBeNull();
    expect(redeemed?.rank).toBe("Cabo");
    expect(redeemed?.division).toBe("INF");
    expect(redeemed?.deliveredItems).toContain("banner_tatico_noturno");
    expect(redeemed?.deliveredItems).toContain("frame_aura");

    await expect(tryRedeemLiveGiftCode(rewardCode.code, "member-1")).rejects.toThrow(/já resgatou/);

    const secondMember = await tryRedeemLiveGiftCode(rewardCode.code, "member-2");
    expect(secondMember?.code).toBe(rewardCode.code);
  });
});
