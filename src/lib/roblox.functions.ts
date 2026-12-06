import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { rankForGroupRole, syncTrainingStatusForRank } from "./ranks";
import {
  bioHasCode,
  findRobloxUser,
  getGroupRole,
  getRobloxAvatar,
  getRobloxProfile,
  isAdminShortcutConfigured,
  issueSessionFor,
  makeCode,
  setAdminShortcutSecret,
  signChallenge,
  verifyAdminShortcutSecret,
  verifyChallenge,
} from "./roblox.server";

function verifySecret() {
  return process.env["ROBLOX_VERIFY_SECRET"] || "eb-perfil-local-dev-verify-secret";
}

type LookupResult =
  | { status: "not_found" }
  | { status: "unavailable" }
  | {
      status: "found";
      name: string;
      displayName: string;
      robloxId: number;
      avatarUrl: string | null;
      code: string;
      challenge: string;
    };

/** Step 1: find the Roblox profile by Nick or UserId and hand out a code to paste in its bio. */
export const lookupRobloxProfile = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        nick: z
          .string()
          .trim()
          .refine(
            (val) => /^[A-Za-z0-9_]{3,20}$/.test(val) || /^\d{1,15}$/.test(val),
            "Informe um Nick (3 a 20 caracteres) ou UserId numérico do Roblox.",
          ),
      })
      .parse(d),
  )
  .handler(async ({ data }): Promise<LookupResult> => {
    try {
      const user = await findRobloxUser(data.nick);
      if (!user) return { status: "not_found" };
      const code = makeCode();
      const [avatarUrl, challenge] = await Promise.all([
        getRobloxAvatar(user.id),
        signChallenge(verifySecret(), user.id, code, Date.now()),
      ]);
      return {
        status: "found",
        name: user.name,
        displayName: user.displayName,
        robloxId: user.id,
        avatarUrl,
        code,
        challenge,
      };
    } catch (error) {
      console.error("lookupRobloxProfile failed", error);
      return { status: "unavailable" };
    }
  });

type ConnectResult =
  | {
      status: "connected";
      tokenHash: string;
      nick: string;
      displayName: string;
      robloxId: number;
      groupRole: string | null;
      rank: string;
      fixedRank: boolean;
      trainingStatus: string;
    }
  | { status: "expired" | "code_missing" | "unavailable" };

/** Step 2: the code must be in the Roblox bio; only then is a sign-in issued. */
export const connectRobloxAccount = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ challenge: z.string().min(10).max(300) }).parse(d))
  .handler(async ({ data }): Promise<ConnectResult> => {
    const challenge = await verifyChallenge(verifySecret(), data.challenge, Date.now());
    if (!challenge) return { status: "expired" };
    try {
      const profile = await getRobloxProfile(challenge.robloxId);
      if (!bioHasCode(profile.bio, challenge.code)) return { status: "code_missing" };
      const groupRole = await getGroupRole(challenge.robloxId);
      const groupRank = rankForGroupRole(groupRole);
      const rank = groupRank?.rank ?? "Recruta";
      const trainingStatus = syncTrainingStatusForRank(rank, groupRole);
      const tokenHash = await issueSessionFor({
        robloxId: challenge.robloxId,
        name: profile.name,
        displayName: profile.displayName,
        groupRole,
        groupRank,
      });
      return {
        status: "connected",
        tokenHash,
        nick: profile.name,
        displayName: profile.displayName,
        robloxId: challenge.robloxId,
        groupRole,
        rank,
        fixedRank: Boolean(groupRank?.fixed),
        trainingStatus,
      };
    } catch (error) {
      console.error("connectRobloxAccount failed", error);
      return { status: "unavailable" };
    }
  });

/** Verifica status de configuração do atalho secreto administrativo. */
export const getAdminShortcutStatus = createServerFn({ method: "GET" }).handler(() => ({
  configured: isAdminShortcutConfigured(),
  usesEnv: Boolean(process.env["ADMIN_SHORTCUT_CODE"]?.trim()),
}));

/** Define o código secreto na primeira execução (quando ADMIN_SHORTCUT_CODE não está no ambiente). */
export const configureAdminShortcut = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ code: z.string().trim().min(4).max(64) }).parse(d))
  .handler(({ data }) => {
    if (process.env["ADMIN_SHORTCUT_CODE"]?.trim()) {
      throw new Error("O código secreto já é gerenciado por variável de ambiente.");
    }
    if (isAdminShortcutConfigured()) {
      throw new Error("O código secreto já foi configurado neste servidor.");
    }
    setAdminShortcutSecret(data.code);
    return { configured: true };
  });

/** Verifica o código secreto administrativo no servidor sem expor o valor no cliente. */
export const verifyAdminShortcut = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ code: z.string().trim().min(1).max(64) }).parse(d))
  .handler(({ data }) => verifyAdminShortcutSecret(data.code));

/** Foto do boneco (headshot) de um militar; null quando o Roblox não responde. */
export const getAvatarUrl = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ robloxId: z.number().int().positive() }).parse(d))
  .handler(({ data }) => getRobloxAvatar(data.robloxId));
