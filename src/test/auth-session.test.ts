import { beforeEach, describe, expect, it } from "vitest";
import {
  createMockSupabaseClient,
  resetMockStoreMemoryForTest,
} from "@/integrations/supabase/mock-client";
import {
  SAVED_ACCOUNTS_KEY,
  VERIFIED_SESSION_KEY,
  clearSavedAccounts,
  clearVerifiedSession,
  readSavedAccounts,
  readVerifiedSession,
} from "@/lib/auth-storage";

function encodeMockToken(payload: Record<string, unknown>): string {
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  const encoded = btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `ebmock.${encoded}`;
}

describe("Auth session persistence", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    clearVerifiedSession();
    clearSavedAccounts();
    resetMockStoreMemoryForTest();
  });

  it("saves verification status and Nick after verifyOtp and restores session across reloads", async () => {
    const client = createMockSupabaseClient();
    const tokenHash = encodeMockToken({
      email: "roblox-987654@ebperfil.local",
      nick: "SoldadoTeste",
      robloxId: 987654,
      displayName: "Soldado Teste",
      groupRole: "Soldado",
      rank: "Soldado",
      fixedRank: false,
      trainingStatus: "aprovado",
    });

    const verified = await client.auth.verifyOtp({ token_hash: tokenHash, type: "magiclink" });
    expect(verified.error).toBeNull();
    expect(verified.data.user?.user_metadata["nick"]).toBe("SoldadoTeste");

    const saved = readVerifiedSession();
    expect(saved?.verified).toBe(true);
    expect(saved?.nick).toBe("SoldadoTeste");
    expect(saved?.robloxId).toBe(987654);
    expect(window.localStorage.getItem(VERIFIED_SESSION_KEY)).toContain("SoldadoTeste");
    expect(readSavedAccounts()).toHaveLength(1);

    // Simulate a full page reload by clearing in-memory store and creating a fresh client.
    resetMockStoreMemoryForTest();
    const reloadedClient = createMockSupabaseClient();
    const { data: userRes } = await reloadedClient.auth.getUser();
    expect(userRes.user).not.toBeNull();
    expect(userRes.user?.user_metadata["nick"]).toBe("SoldadoTeste");
    expect(userRes.user?.user_metadata["roblox_id"]).toBe(987654);
  });

  it("restores the verified user session even if the mock DB key is missing", async () => {
    const client = createMockSupabaseClient();
    const tokenHash = encodeMockToken({
      email: "roblox-5858801016@ebperfil.local",
      nick: "rip_zio850",
      robloxId: 5858801016,
      displayName: "rip_zio850",
      groupRole: "Creator",
      rank: "Creator",
      fixedRank: true,
      trainingStatus: "concluido",
    });

    await client.auth.verifyOtp({ token_hash: tokenHash, type: "magiclink" });
    window.localStorage.removeItem("eb_perfil_mock_db_v2");
    window.sessionStorage.removeItem("eb_perfil_mock_db_v2");
    resetMockStoreMemoryForTest();

    const freshClient = createMockSupabaseClient();
    const { data } = await freshClient.auth.getUser();
    expect(data.user).not.toBeNull();
    expect(data.user?.user_metadata["nick"]).toBe("rip_zio850");
  });

  it("clears both session and verified status on signOut while preserving saved device accounts", async () => {
    const client = createMockSupabaseClient();
    const tokenHash = encodeMockToken({
      email: "roblox-123456@ebperfil.local",
      nick: "CaboSilva",
      robloxId: 123456,
      displayName: "Cabo Silva",
      groupRole: "Cabo",
      rank: "Cabo",
      fixedRank: false,
      trainingStatus: "aprovado",
    });

    await client.auth.verifyOtp({ token_hash: tokenHash, type: "magiclink" });
    expect(readVerifiedSession()?.verified).toBe(true);
    expect(readSavedAccounts()).toHaveLength(1);

    await client.auth.signOut();
    expect(readVerifiedSession()).toBeNull();
    expect(window.localStorage.getItem(VERIFIED_SESSION_KEY)).toBeNull();
    expect(readSavedAccounts()).toHaveLength(1);

    resetMockStoreMemoryForTest();
    const afterSignOut = createMockSupabaseClient();
    const { data } = await afterSignOut.auth.getUser();
    expect(data.user).toBeNull();
  });

  it("tracks multiple saved accounts on the device after verifying a second account", async () => {
    const client = createMockSupabaseClient();

    await client.auth.verifyOtp({
      token_hash: encodeMockToken({
        email: "roblox-111111@ebperfil.local",
        nick: "PrimeiroMilitar",
        robloxId: 111111,
        displayName: "Primeiro Militar",
        groupRole: "Soldado",
        rank: "Soldado",
        fixedRank: false,
        trainingStatus: "aprovado",
      }),
      type: "magiclink",
    });
    expect(readSavedAccounts()).toHaveLength(1);

    await client.auth.signOut();

    await client.auth.verifyOtp({
      token_hash: encodeMockToken({
        email: "roblox-222222@ebperfil.local",
        nick: "SegundoMilitar",
        robloxId: 222222,
        displayName: "Segundo Militar",
        groupRole: "Cabo",
        rank: "Cabo",
        fixedRank: false,
        trainingStatus: "aprovado",
      }),
      type: "magiclink",
    });

    const accounts = readSavedAccounts();
    expect(accounts).toHaveLength(2);
    expect(accounts[0]?.nick).toBe("SegundoMilitar");
    expect(accounts[1]?.nick).toBe("PrimeiroMilitar");
    expect(window.localStorage.getItem(SAVED_ACCOUNTS_KEY)).toContain("PrimeiroMilitar");
  });
});
