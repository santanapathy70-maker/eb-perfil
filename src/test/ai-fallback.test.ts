import { describe, expect, it } from "vitest";
import { AI_MODEL_CHAIN, generateWithFallback, isTransientAiError } from "@/lib/ai.server";

describe("Sistema de Fallback e Retry da IA Gemini (Erro 503)", () => {
  it("uses fast free-tier Gemini models and excludes retired models", () => {
    expect(AI_MODEL_CHAIN).toContain("gemini-4-hydrogen");
    expect(AI_MODEL_CHAIN).toContain("gemini-3.5-flash-lite");
    expect(AI_MODEL_CHAIN).not.toContain("gemini-2.5-flash");
    expect(AI_MODEL_CHAIN).not.toContain("gemini-2.0-flash-lite");
    expect(AI_MODEL_CHAIN).not.toContain("gemini-2.0-flash");
    expect(AI_MODEL_CHAIN.some((m) => m.includes("1.5") || m.includes("2.0"))).toBe(false);
  });

  it("detects 503 / UNAVAILABLE / high demand as transient errors", () => {
    expect(
      isTransientAiError(
        new Error("503 UNAVAILABLE: This model is currently experiencing high demand."),
      ),
    ).toBe(true);
    expect(isTransientAiError({ status: 503, message: "Service Unavailable" })).toBe(true);
    expect(isTransientAiError({ status: 429, message: "RESOURCE_EXHAUSTED" })).toBe(true);
    expect(isTransientAiError(new Error("Syntax error in JSON"))).toBe(false);
  });

  it("retries transient 503 errors and automatically falls back to next fast model", async () => {
    const attemptedModels: string[] = [];
    const result = await generateWithFallback({
      contents: "Qual a hierarquia do EB Emperor?",
      systemInstruction: "Assistente EB",
      retryDelaysMs: [0],
      models: ["gemini-4-hydrogen", "gemini-3.5-flash-lite", "gemini-2.5-flash"],
      executor: async (req) => {
        attemptedModels.push(req.model);
        if (req.model === "gemini-4-hydrogen") {
          throw new Error("503 UNAVAILABLE: high demand");
        }
        return { text: `Resposta de ${req.model}` };
      },
    });

    expect(attemptedModels).toEqual([
      "gemini-4-hydrogen",
      "gemini-4-hydrogen",
      "gemini-3.5-flash-lite",
    ]);
    expect(result.text).toBe("Resposta de gemini-3.5-flash-lite");
  });

  it("throws a clear Portuguese message if every model in the chain fails", async () => {
    await expect(
      generateWithFallback({
        contents: "Oi",
        systemInstruction: "Assistente EB",
        retryDelaysMs: [],
        models: ["gemini-3.5-flash-lite", "gemini-2.5-flash"],
        executor: async () => {
          throw new Error("503 UNAVAILABLE");
        },
      }),
    ).rejects.toThrow("alta demanda no momento (503)");
  });
});
