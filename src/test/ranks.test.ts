import { describe, expect, it } from "vitest";
import { divisionInfo, DIVISION_CODES, RARE_DIVISION_CODES } from "@/lib/divisions";
import {
  CREATOR_EXCLUSIVE_RANKS,
  CREATOR_ROBLOX_ID,
  MAX_SLOTS,
  PUBLIC_RANKS,
  RANK_NAMES,
  SLOT_COIN_PRICE,
  SLOT_PIX_CENTS,
  cdpProgress,
  grantableRanks,
  isOfficer,
  isSecretRank,
  rankForGroupRole,
  readSlotsFromExtra,
  syncTrainingStatusForRank,
  visibleRankLabel,
} from "@/lib/ranks";

const since = new Date("2026-12-01T12:00:00Z");
const after = (days: number) => new Date(since.getTime() + days * 86_400_000);

describe("cdpProgress", () => {
  it("shows partial progress and days left towards the next rank", () => {
    expect(cdpProgress("Cabo", since, after(1.5))).toEqual({
      nextRank: "Taifeiro de 2ª Classe",
      percent: 50,
      daysLeft: 2,
      ready: false,
    });
  });

  it("is ready once the waiting time is served and never passes 100%", () => {
    expect(cdpProgress("Recruta", since, after(4))).toEqual({
      nextRank: "Soldado",
      percent: 100,
      daysLeft: 0,
      ready: true,
    });
  });

  it("has no next rank at Chefe do Estado-Maior nor for staff ranks", () => {
    expect(cdpProgress("Chefe do Estado-Maior", since, after(10)).nextRank).toBeNull();
    expect(cdpProgress("Creator", since, after(10)).nextRank).toBeNull();
  });
});

describe("hierarquia completa do EB", () => {
  it("lists all 34 ranks in ascending hierarchy order", () => {
    expect(RANK_NAMES).toHaveLength(34);
    expect(RANK_NAMES[0]).toBe("Civil / Visitante");
    expect(RANK_NAMES[RANK_NAMES.length - 1]).toBe("Creator");
    expect(RANK_NAMES).toContain("HeadAdmin");
    expect(RANK_NAMES).toContain("Zio Company");
    expect(RANK_NAMES).toContain("Sub-Creator");
    expect(RANK_NAMES).toContain("Creator");
  });

  it("keeps Zio Company secret from non-holders and non-Creator viewers", () => {
    expect(isSecretRank("Zio Company")).toBe(true);
    expect(PUBLIC_RANKS.some((r) => r.name === "Zio Company")).toBe(false);
    expect(visibleRankLabel("Zio Company", 12345, false)).toBe("Patente Confidencial");
    expect(visibleRankLabel("Zio Company", 12345, true)).toBe("Zio Company");
    expect(visibleRankLabel("Zio Company", CREATOR_ROBLOX_ID, false)).toBe("Zio Company");
  });

  it("locks Creator, Sub-Creator and Zio Company exclusively to account 5858801016", () => {
    expect(CREATOR_EXCLUSIVE_RANKS).toEqual(["Zio Company", "Sub-Creator", "Creator"]);
    expect(grantableRanks(CREATOR_ROBLOX_ID)).toHaveLength(34);
    expect(grantableRanks(111)).toHaveLength(31);
    expect(grantableRanks(111)).not.toContain("Creator");
    expect(grantableRanks(111)).not.toContain("Sub-Creator");
    expect(grantableRanks(111)).not.toContain("Zio Company");
  });

  it("treats 2º Tenente+ and special staff ranks as officers who can register actions", () => {
    expect(isOfficer("Aspirante a Oficial")).toBe(false);
    expect(isOfficer("2º Tenente")).toBe(true);
    expect(isOfficer("Chefe do Estado-Maior")).toBe(true);
    expect(isOfficer("HeadAdmin")).toBe(true);
    expect(isOfficer("Creator")).toBe(true);
  });

  it("makes group Owner always Creator and never auto-assigns Creator-exclusive ranks", () => {
    expect(rankForGroupRole("Owner")).toEqual({ rank: "Creator", fixed: true });
    expect(rankForGroupRole("Cabo")).toEqual({ rank: "Cabo", fixed: false });
    expect(rankForGroupRole("Sub-Creator")).toBeNull();
    expect(rankForGroupRole("Zio Company")).toBeNull();
    expect(rankForGroupRole(null)).toBeNull();
  });

  it("syncs training status based on group membership and rank", () => {
    expect(syncTrainingStatusForRank("Recruta", null)).toBe("pendente");
    expect(syncTrainingStatusForRank("Recruta", "Recruta")).toBe("pendente");
    expect(syncTrainingStatusForRank("Soldado", "Soldado")).toBe("aprovado");
    expect(syncTrainingStatusForRank("3º Sargento", "3º Sargento")).toBe("concluido");
  });

  it("reads multiple rank slots cleanly with defaults", () => {
    expect(SLOT_COIN_PRICE).toBe(3000);
    expect(SLOT_PIX_CENTS).toBe(980);
    expect(MAX_SLOTS).toBe(5);
    const parsed = readSlotsFromExtra(
      { max_slots: 2, slots: [{ slot: 2, rank: "Cabo", division: "PQD" }] },
      "1º Tenente",
      "FE",
    );
    expect(parsed.maxSlots).toBe(2);
    expect(parsed.slots).toEqual([
      { slot: 1, rank: "1º Tenente", division: "FE", banner: null, tag: null, title: null },
      { slot: 2, rank: "Cabo", division: "PQD", banner: null, tag: null, title: null },
    ]);
  });
});

describe("divisões completas", () => {
  it("offers all 41 divisions and defaults to no division", () => {
    expect(DIVISION_CODES).toHaveLength(41);
    expect(RARE_DIVISION_CODES.length).toBeGreaterThanOrEqual(7);
    expect(divisionInfo(null).name).toBe("Sem divisão");
    expect(divisionInfo("PQD").short).toBe("Paraquedista");
    expect(divisionInfo("COPESP").short).toBe("COpEsp");
    expect(divisionInfo("CMS").name).toBe("Comando Militar do Sul (CMS)");
  });
});
