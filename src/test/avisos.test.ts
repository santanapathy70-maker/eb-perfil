import { describe, expect, it } from "vitest";
import { canPostAvisos } from "@/lib/avisos";

describe("quem publica em Updates & TAF", () => {
  it("allows admins and the Roblox account 5858801016 only", () => {
    expect(canPostAvisos({ isAdmin: true, robloxId: 111 })).toBe(true);
    expect(canPostAvisos({ isAdmin: false, robloxId: 5858801016 })).toBe(true);
    expect(canPostAvisos({ isAdmin: false, robloxId: 111 })).toBe(false);
    expect(canPostAvisos({ isAdmin: false, robloxId: null })).toBe(false);
  });
});
