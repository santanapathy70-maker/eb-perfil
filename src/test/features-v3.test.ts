import { beforeEach, describe, expect, it } from "vitest";
import {
  createMockSupabaseClient,
  resetMockStoreMemoryForTest,
} from "@/integrations/supabase/mock-client";
import {
  clearSavedAccounts,
  clearVerifiedSession,
  readSavedAccounts,
  removeSavedAccount,
  saveVerifiedSession,
} from "@/lib/auth-storage";
import { formatStockDisplay, parseStockBigInt, subtractStockBigInt } from "@/lib/format";
import { CREATOR_NICK, CREATOR_ROBLOX_ID } from "@/lib/ranks";
import { signQuickReconnectToken, verifyQuickReconnectToken } from "@/lib/roblox.server";
import {
  clearHealLogs,
  executeDeepSelfHealing,
  getHealLogs,
  reportHealError,
} from "@/lib/self-healing";
import {
  getAllStudioItems,
  parseStudioCommandAndGenerate,
  registerStudioItems,
  sanitizeStudioVideoUrl,
} from "@/lib/studio";

function encodeMockToken(payload: Record<string, unknown>): string {
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  const encoded = btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `ebmock.${encoded}`;
}

async function signInAs(
  client: ReturnType<typeof createMockSupabaseClient>,
  params: { robloxId: number; nick: string; rank?: string; fixedRank?: boolean },
) {
  await client.auth.verifyOtp({
    token_hash: encodeMockToken({
      email: `roblox-${params.robloxId}@ebperfil.local`,
      nick: params.nick,
      robloxId: params.robloxId,
      displayName: params.nick,
      groupRole: params.rank ?? "Recruta",
      rank: params.rank ?? "Recruta",
      fixedRank: Boolean(params.fixedRank),
      trainingStatus: "aprovado",
    }),
    type: "magiclink",
  });
}

describe("v3: Estoque Ilimitado BigInt, Sandevistan, Contas Verificadas, Exclusão & Mecânico", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    clearVerifiedSession();
    clearSavedAccounts();
    clearHealLogs();
    resetMockStoreMemoryForTest();
    registerStudioItems([]);
  });

  it("suporta estoque ilimitado de 1 até 100000000000000000+ com BigInt sem overflow", () => {
    const huge = "100000000000000000";
    const parsed = parseStockBigInt(huge);
    expect(parsed).toBe(100000000000000000n);
    expect(subtractStockBigInt(huge, 1)).toBe(99999999999999999n);
    expect(formatStockDisplay(huge)).toBe("100Q");
    expect(formatStockDisplay("50")).toBe("50");
  });

  it("salva, lista e remove contas já verificadas + assina token rápido de reconexão", async () => {
    const secret = "test-secret-eb-perfil";
    const token = await signQuickReconnectToken(secret, 991234, "SoldadoTest");
    const verified = await verifyQuickReconnectToken(secret, token);
    expect(verified).toEqual({
      robloxId: 991234,
      nick: "soldadotest",
    });

    saveVerifiedSession({
      verified: true,
      userId: "user-991234",
      email: "roblox-991234@ebperfil.local",
      nick: "SoldadoTest",
      robloxId: 991234,
      displayName: "Soldado Test",
      groupRole: "Soldado",
      rank: "Soldado",
      fixedRank: false,
      trainingStatus: "aprovado",
      accessToken: "acc-1",
      quickToken: token,
      avatarUrl: "https://tr.rbxcdn.com/mock/avatar.png",
      verifiedAt: new Date().toISOString(),
    });

    expect(readSavedAccounts()).toHaveLength(1);
    expect(readSavedAccounts()[0]?.quickToken).toBe(token);

    removeSavedAccount(991234);
    expect(readSavedAccounts()).toHaveLength(0);
  });

  it("gera tema Sandevistan com efeito interno próprio e sanitiza URLs de vídeo", () => {
    const sandevistan = parseStudioCommandAndGenerate("banner do Sandevistan David Martinez", {
      isCreator: true,
    });
    expect(sandevistan.drafts[0]?.internalEffect).toBe("sandevistan");
    expect(sanitizeStudioVideoUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe(
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    );
    expect(sanitizeStudioVideoUrl("javascript:alert(1)")).toBeNull();
  });

  it("permite publicar item com estoque 100000000000000000, comprar e excluir da loja", async () => {
    const client = createMockSupabaseClient();
    await signInAs(client, { robloxId: CREATOR_ROBLOX_ID, nick: CREATOR_NICK, rank: "Creator" });

    const gen = parseStudioCommandAndGenerate("banner limitado do Sandevistan", {
      isCreator: true,
    });
    const draft = {
      ...gen.drafts[0]!,
      destination: "limited_shop" as const,
      priceCoins: 500,
      maxStock: Number.MAX_SAFE_INTEGER,
      maxStockExact: "100000000000000000",
      videoUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    };

    const batchRes = await client.rpc("studio_create_batch", { _drafts: [draft] });
    expect(batchRes.error).toBeNull();
    const itemId = (batchRes.data as { itemIds: string[] }).itemIds[0]!;
    expect(getAllStudioItems().find((i) => i.id === itemId)?.maxStockExact).toBe(
      "100000000000000000",
    );

    const buyRes = await client.rpc("buy_limited_item", { _id: itemId });
    expect(buyRes.error).toBeNull();

    const delStudio = await client.rpc("creator_delete_shop_item", { _id: itemId });
    expect(delStudio.error).toBeNull();
    expect(getAllStudioItems().find((i) => i.id === itemId)).toBeUndefined();

    // Tombstone de item nativo das lojas
    const delBuiltin = await client.rpc("creator_delete_shop_item", {
      _id: "lim_banner_soberano_item",
    });
    expect(delBuiltin.error).toBeNull();
    const deletedRows = await client
      .from("avisos_eb")
      .select("titulo")
      .eq("tipo", "deleted_shop_item");
    const ids = ((deletedRows.data ?? []) as Array<Record<string, unknown>>).map((r) =>
      String(r["titulo"] ?? ""),
    );
    expect(ids).toContain("lim_banner_soberano_item");
  });

  it("executa varredura profunda do Mecânico Supremo e gera relatório de reparo", async () => {
    window.localStorage.setItem("eb_perfil_broken_json_test", "{corrupted_json");
    window.localStorage.setItem("eb_perfil_nan_test", '{"coins": NaN}');
    reportHealError("Loja", new Error("Falha simulada de preço"), "Checkout");

    const res = await executeDeepSelfHealing();
    expect(res.repairedCount).toBeGreaterThanOrEqual(3);
    expect(res.report.length).toBeGreaterThanOrEqual(3);
    expect(window.localStorage.getItem("eb_perfil_broken_json_test")).toBeNull();
    expect(window.localStorage.getItem("eb_perfil_nan_test")).toBe('{"coins": 0}');
    expect(getHealLogs().every((l) => l.status === "repaired")).toBe(true);
  });
});
