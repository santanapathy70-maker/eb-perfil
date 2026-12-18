import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { CREATOR_ROBLOX_ID, isCreatorAccount } from "./ranks";
import {
  runAdminAi,
  runCreatorStructureAi,
  runMemberAi,
  runPackageEffectsAi,
  runSupportBotReply,
  runUniversalSearchAi,
} from "./ai.server";

const TurnSchema = z.object({
  role: z.enum(["user", "model"]),
  text: z.string().min(1).max(4000),
});

const ReasoningModeSchema = z.enum(["fast", "balanced"]).default("fast");

/** IA dos Membros: estritamente texto, sem anexos e sem geração de imagens. */
export const askMemberAi = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        message: z.string().trim().min(1).max(2000),
        history: z.array(TurnSchema).max(16).default([]),
        reasoningMode: ReasoningModeSchema,
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    return runMemberAi({
      message: data.message,
      history: data.history,
      reasoningMode: data.reasoningMode,
    });
  });

const AttachmentSchema = z.object({
  name: z.string().min(1).max(120),
  mimeType: z
    .string()
    .refine(
      (m) => m.startsWith("image/") || m.startsWith("video/"),
      "Apenas imagens e vídeos são suportados na IA Administrativa.",
    ),
  dataBase64: z.string().min(4).max(8_000_000),
});

/** IA Administrativa: restrita a Admin, HeadAdmin, Sub-Creator e Creator. */
export const askAdminAi = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        message: z.string().trim().min(1).max(4000),
        history: z.array(TurnSchema).max(16).default([]),
        attachments: z.array(AttachmentSchema).max(3).default([]),
        generateArt: z.boolean().default(false),
        reasoningMode: ReasoningModeSchema,
        callerUserId: z.string().min(1),
        callerRobloxId: z.number().nullable().default(null),
        callerRank: z.string().default(""),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const isCreator = data.callerRobloxId === CREATOR_ROBLOX_ID;
    const isStaffRank =
      data.callerRank === "Creator" ||
      data.callerRank === "Sub-Creator" ||
      data.callerRank === "Zio Company" ||
      data.callerRank === "HeadAdmin";

    if (
      !isCreator &&
      !isStaffRank &&
      process.env["SUPABASE_URL"] &&
      process.env["SUPABASE_SERVICE_ROLE_KEY"]
    ) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data: roles } = await supabaseAdmin
        .from("user_roles")
        .select("role")
        .eq("user_id", data.callerUserId)
        .in("role", ["admin", "owner"]);
      if (!roles || roles.length === 0) {
        throw new Error("Acesso negado: a IA Administrativa é exclusiva para Admins e Creator.");
      }
    }

    return runAdminAi({
      message: data.message,
      history: data.history,
      attachments: data.attachments,
      generateArt: data.generateArt,
      reasoningMode: data.reasoningMode,
    });
  });

/** Gerador de Estrutura Automática (Patentes + Divisões) via Gemini — exclusivo do Creator. */
export const generateCreatorStructure = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        theme: z.string().trim().max(400).default(""),
        groupId: z.number().int().positive().default(739314350),
        existingRanks: z.array(z.string()).max(120).default([]),
        existingDivisions: z.array(z.string()).max(120).default([]),
        reasoningMode: ReasoningModeSchema,
        callerRobloxId: z.number().nullable().default(null),
        callerNick: z.string().default(""),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    if (!isCreatorAccount(data.callerRobloxId, data.callerNick)) {
      throw new Error("Acesso negado: exclusivo para o Creator (rip_zio850).");
    }
    return runCreatorStructureAi({
      theme: data.theme,
      groupId: data.groupId,
      existingRanks: data.existingRanks,
      existingDivisions: data.existingDivisions,
      reasoningMode: data.reasoningMode,
    });
  });

/** IA Universal com Pesquisa no Google Grounding — gera pacotes temáticos completos para qualquer tema. */
export const generateUniversalPackage = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        prompt: z.string().trim().min(1).max(500),
        defaultDestination: z
          .enum(["coin_shop", "limited_shop", "real_money", "all_shops", "inventory_creator"])
          .default("coin_shop"),
        defaultMaxStock: z.union([z.number(), z.string()]).default("50"),
        reasoningMode: ReasoningModeSchema,
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    return runUniversalSearchAi({
      prompt: data.prompt,
      defaultDestination: data.defaultDestination,
      defaultMaxStock: data.defaultMaxStock,
      reasoningMode: data.reasoningMode,
    });
  });

/** IA Especialista em Efeitos & Animações em Camadas para Construtor / Estúdio Creator. */
export const generatePackageEffectsAi = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        prompt: z.string().trim().min(1).max(600),
        targetKind: z
          .enum(["banner", "frame", "tag", "nick_effect", "rank", "division"])
          .default("banner"),
        currentAutoAnimations: z.array(z.string()).max(16).default([]),
        currentInternalEffect: z.string().default("none"),
        reasoningMode: ReasoningModeSchema,
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    return runPackageEffectsAi({
      prompt: data.prompt,
      targetKind: data.targetKind,
      currentAutoAnimations: data.currentAutoAnimations as Parameters<
        typeof runPackageEffectsAi
      >[0]["currentAutoAnimations"],
      currentInternalEffect: data.currentInternalEffect as Parameters<
        typeof runPackageEffectsAi
      >[0]["currentInternalEffect"],
      reasoningMode: data.reasoningMode,
    });
  });

const SupportTurnSchema = z.object({
  authorNick: z.string().min(1).max(80),
  isStaff: z.boolean().default(false),
  message: z.string().min(1).max(4000),
  createdAt: z.string().optional(),
});

/** Resposta automática da Staff EB (Lucas_AndradeEB) na aba Suporte via Gemini (gemini-3.5-flash-lite). */
export const askSupportBotReply = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        ticketCategory: z.string().trim().min(1).max(120),
        ticketSubject: z.string().trim().min(1).max(200),
        ticketOriginalMessage: z.string().trim().min(1).max(4000),
        userNick: z.string().trim().min(1).max(80),
        history: z.array(SupportTurnSchema).max(60).default([]),
        hasBotSpokenBefore: z.boolean().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    return runSupportBotReply({
      ticketCategory: data.ticketCategory,
      ticketSubject: data.ticketSubject,
      ticketOriginalMessage: data.ticketOriginalMessage,
      userNick: data.userNick,
      history: data.history,
      hasBotSpokenBefore: data.hasBotSpokenBefore,
    });
  });
