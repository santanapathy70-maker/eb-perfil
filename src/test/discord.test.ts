import { describe, expect, it } from "vitest";
import { matchesMember, newDiscordCode, normalizeDiscord, syncedDiscordRole } from "@/lib/discord";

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
