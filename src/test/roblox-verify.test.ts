import { describe, expect, it } from "vitest";
import { bioHasCode, makeCode, signChallenge, verifyChallenge } from "@/lib/roblox.server";

const SECRET = "test-secret";
const NOW = 1_800_000_000_000;

describe("Roblox bio verification", () => {
  it("generates codes in the EB-XXXX format", () => {
    expect(makeCode()).toMatch(/^EB-[A-Z]{4}$/);
  });

  it("accepts the code only when it is in the bio", () => {
    expect(bioHasCode("Soldado do EB\neb-kxtr", "EB-KXTR")).toBe(true);
    expect(bioHasCode("Soldado do EB", "EB-KXTR")).toBe(false);
  });

  it("returns the account and code the challenge was issued for", async () => {
    const token = await signChallenge(SECRET, 156, "EB-KXTR", NOW);
    expect(await verifyChallenge(SECRET, token, NOW + 60_000)).toEqual({
      robloxId: 156,
      code: "EB-KXTR",
    });
  });

  it("rejects a challenge changed to another account or code", async () => {
    const token = await signChallenge(SECRET, 156, "EB-KXTR", NOW);
    expect(await verifyChallenge(SECRET, token.replace("156.", "1."), NOW)).toBeNull();
    expect(await verifyChallenge(SECRET, token.replace("KXTR", "BBBB"), NOW)).toBeNull();
    expect(await verifyChallenge("other-secret", token, NOW)).toBeNull();
  });

  it("rejects a challenge after 15 minutes", async () => {
    const token = await signChallenge(SECRET, 156, "EB-KXTR", NOW);
    expect(await verifyChallenge(SECRET, token, NOW + 16 * 60_000)).toBeNull();
  });
});
