import { GoogleGenAI, Type, type Schema } from "@google/genai";

export const AI_MODEL_CHAIN = [
  "gemini-4-hydrogen",
  "gemini-2.5-flash",
  "gemini-3.1-flash-lite",
  "gemini-2.0-flash-lite",
] as const;

const RETRY_DELAYS_MS = [350, 850] as const;

function createAiClient() {
  const apiKey = process.env["GEMINI_API_KEY"]?.trim();
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY não configurada no servidor. Configure a variável de ambiente GEMINI_API_KEY para ativar a IA.",
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function errorMessageOf(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === "object" && err !== null) {
    const rec = err as Record<string, unknown>;
    const nested = rec["error"];
    if (typeof nested === "object" && nested !== null) {
      const msg = (nested as Record<string, unknown>)["message"];
      if (typeof msg === "string") return msg;
    }
    if (typeof rec["message"] === "string") return rec["message"];
  }
  return String(err ?? "");
}

function errorStatusOf(err: unknown): number | null {
  if (typeof err === "object" && err !== null) {
    const rec = err as Record<string, unknown>;
    if (typeof rec["status"] === "number") return rec["status"];
    if (typeof rec["code"] === "number") return rec["code"];
    const nested = rec["error"];
    if (typeof nested === "object" && nested !== null) {
      const code = (nested as Record<string, unknown>)["code"];
      if (typeof code === "number") return code;
    }
  }
  return null;
}

export function isTransientAiError(err: unknown): boolean {
  const status = errorStatusOf(err);
  if (status === 503 || status === 502 || status === 504 || status === 429 || status === 500) {
    return true;
  }
  const msg = errorMessageOf(err).toLowerCase();
  return (
    msg.includes("503") ||
    msg.includes("unavailable") ||
    msg.includes("high demand") ||
    msg.includes("overloaded") ||
    msg.includes("resource_exhausted") ||
    msg.includes("429") ||
    msg.includes("rate limit") ||
    msg.includes("temporar") ||
    msg.includes("timeout") ||
    msg.includes("econnreset") ||
    msg.includes("fetch failed")
  );
}

export function isModelFallbackEligible(err: unknown): boolean {
  if (isTransientAiError(err)) return true;
  const status = errorStatusOf(err);
  if (status === 404 || status === 400) return true;
  const msg = errorMessageOf(err).toLowerCase();
  return (
    msg.includes("not found") ||
    msg.includes("not_found") ||
    msg.includes("404") ||
    msg.includes("unsupported") ||
    msg.includes("invalid_argument") ||
    msg.includes("model")
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export type GenerateContentRequest = {
  model: string;
  contents: unknown;
  config: {
    systemInstruction: string;
    responseMimeType?: string;
    responseSchema?: Schema;
  };
};

export type GenerateContentExecutor = (
  req: GenerateContentRequest,
) => Promise<{ text?: string | undefined }>;

/**
 * Executa a chamada ao Gemini com repetição automática (retry com backoff exponencial)
 * e troca automática entre modelos rápidos (fallback) caso ocorra erro 503 / UNAVAILABLE / alta demanda.
 */
export async function generateWithFallback(params: {
  contents: unknown;
  systemInstruction: string;
  responseMimeType?: string;
  responseSchema?: Schema;
  models?: readonly string[];
  retryDelaysMs?: readonly number[];
  executor?: GenerateContentExecutor;
}): Promise<{ text: string; modelUsed: string }> {
  const models = params.models ?? AI_MODEL_CHAIN;
  const delays = params.retryDelaysMs ?? RETRY_DELAYS_MS;
  const executor: GenerateContentExecutor =
    params.executor ??
    (async (req) => {
      const ai = createAiClient();
      const res = await ai.models.generateContent({
        model: req.model,
        contents: req.contents as Parameters<typeof ai.models.generateContent>[0]["contents"],
        config: req.config,
      });
      return { text: res.text };
    });

  let lastError: unknown = null;

  for (let mIdx = 0; mIdx < models.length; mIdx++) {
    const model = models[mIdx];
    if (!model) continue;

    // 1 tentativa inicial + até 2 retries rápidos por modelo em caso de 503/alta demanda
    const maxAttempts = delays.length + 1;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        const config: GenerateContentRequest["config"] = {
          systemInstruction: params.systemInstruction,
        };
        if (params.responseMimeType) config.responseMimeType = params.responseMimeType;
        if (params.responseSchema) config.responseSchema = params.responseSchema;

        const response = await executor({
          model,
          contents: params.contents,
          config,
        });
        const text = response.text?.trim();
        if (!text) {
          throw new Error("A IA retornou resposta vazia.");
        }
        return { text, modelUsed: model };
      } catch (err) {
        lastError = err;
        const msg = errorMessageOf(err).toLowerCase();
        // Erro de chave inválida / permissão não deve fazer loop desnecessário
        if (
          msg.includes("api_key") ||
          msg.includes("api key") ||
          msg.includes("permission_denied")
        ) {
          throw err;
        }
        const canRetrySameModel = isTransientAiError(err) && attempt < delays.length;
        if (canRetrySameModel) {
          const baseDelay = delays[attempt] ?? 400;
          const jitter = Math.floor(Math.random() * 120);
          await sleep(baseDelay + jitter);
          continue;
        }
        // Troca imediatamente para o próximo modelo da cadeia de fallback
        if (isModelFallbackEligible(err) && mIdx < models.length - 1) {
          break;
        }
        if (!isModelFallbackEligible(err)) {
          throw err;
        }
      }
    }
  }

  if (isTransientAiError(lastError)) {
    throw new Error(
      "Os servidores da IA estão com alta demanda no momento (503). Tentamos múltiplos modelos automaticamente; aguarde alguns segundos e tente novamente.",
    );
  }
  throw lastError instanceof Error
    ? lastError
    : new Error("Não foi possível obter resposta da IA após múltiplas tentativas.");
}

export type ChatTurn = {
  role: "user" | "model";
  text: string;
};

export async function runMemberAi(params: {
  message: string;
  history: ChatTurn[];
}): Promise<{ reply: string }> {
  const contents = [
    ...params.history.slice(-10).map((turn) => ({
      role: turn.role,
      parts: [{ text: turn.text }],
    })),
    {
      role: "user" as const,
      parts: [{ text: params.message }],
    },
  ];

  const { text } = await generateWithFallback({
    contents,
    systemInstruction: [
      "Você é a IA Oficial dos Membros do EB Emperor (Grupo Roblox ID 739314350), dentro do aplicativo EB PERFIL.",
      "Responda sempre em português do Brasil, de forma objetiva, respeitosa e com temática militar brasileira.",
      "Ajude os militares com: dúvidas sobre patentes (Praças Iniciais, Taifeiros, Graduados, Praças Especiais, Oficiais Subalternos/Intermediários/Superiores, Oficiais Generais), divisões (Infantaria, Cavalaria, Artilharia, Engenharia, Comunicações, COpEsp, BAC, FE, PQD, CIGS, PE, BGP, AvEx, etc.), funcionamento de CDP, múltiplos slots, treinos na aba Treinos & TAF, coins a cada 16h, Loja de Moedas, Loja Limitada e Suporte.",
      "Regras obrigatórias: NÃO gere imagens ou arquivos visuais para membros comuns, NÃO revele segredos administrativos nem tente executar comandos administrativos.",
    ].join("\n"),
  });

  return { reply: text };
}

export type AdminAttachment = {
  mimeType: string;
  dataBase64: string;
  name: string;
};

function extractJsonOrSvgFromText(raw: string): {
  reply?: string;
  artworkTitle?: string;
  svgArtwork?: string;
} {
  const cleaned = raw
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
  try {
    return JSON.parse(cleaned) as {
      reply?: string;
      artworkTitle?: string;
      svgArtwork?: string;
    };
  } catch {
    const svgMatch = raw.match(/<svg[\s\S]*?<\/svg>/i);
    if (svgMatch) {
      return {
        reply: raw.replace(svgMatch[0], "").trim() || "Arte vetorial SVG gerada abaixo.",
        artworkTitle: "Arte Militar EB Emperor",
        svgArtwork: svgMatch[0],
      };
    }
    return { reply: raw };
  }
}

export async function runAdminAi(params: {
  message: string;
  history: ChatTurn[];
  attachments: AdminAttachment[];
  generateArt: boolean;
}): Promise<{
  reply: string;
  svgArtwork: string | null;
  artworkTitle: string | null;
}> {
  const userParts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [
    { text: params.message },
  ];

  for (const att of params.attachments.slice(0, 3)) {
    userParts.push({
      inlineData: {
        mimeType: att.mimeType,
        data: att.dataBase64,
      },
    });
  }

  const contents = [
    ...params.history.slice(-10).map((turn) => ({
      role: turn.role,
      parts: [{ text: turn.text }],
    })),
    {
      role: "user" as const,
      parts: userParts,
    },
  ];

  const wantsArt =
    params.generateArt ||
    /\b(gera|gere|cria|crie|desenhe|arte|emblema|bras[aã]o|poster|p[oô]ster|banner|imagem|logo|svg)\b/i.test(
      params.message,
    );

  if (wantsArt) {
    const artInstruction = [
      "Você é a IA Estratégica Administrativa do Alto Comando do EB Emperor (Grupo 739314350).",
      "Responda em português do Brasil com alto nível estratégico, ideias de eventos, análise de mídias/links enviados e recomendações administrativas.",
      "Quando solicitado a criar uma arte, brasão, emblema, pôster ou banner militar, crie um SVG vetorial completo, detalhado e elegante no estilo militar escuro (#0f1a12) e dourado (#d4a024), com viewBox='0 0 600 400' e elementos geométricos, escudos, estrelas, faixas e tipografia forte.",
      "Nunca inclua <script> nem event handlers (onload/onclick) dentro do SVG.",
    ].join("\n");

    let raw = "";
    try {
      const structured = await generateWithFallback({
        contents,
        systemInstruction: artInstruction,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            reply: {
              type: Type.STRING,
              description: "Resposta textual completa em português para o administrador.",
            },
            artworkTitle: {
              type: Type.STRING,
              description: "Título curto da arte militar criada.",
            },
            svgArtwork: {
              type: Type.STRING,
              description:
                "Código SVG completo começando em <svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 600 400'> e terminando em </svg>, sem scripts.",
            },
          },
          required: ["reply"],
        },
      });
      raw = structured.text;
    } catch {
      // Fallback para texto livre caso algum modelo secundário rejeite responseSchema
      const plain = await generateWithFallback({
        contents,
        systemInstruction: `${artInstruction}\nRetorne um JSON válido com {"reply": "...", "artworkTitle": "...", "svgArtwork": "<svg ...>...</svg>"} ou inclua o bloco <svg>...</svg> diretamente.`,
      });
      raw = plain.text;
    }

    const parsed = extractJsonOrSvgFromText(raw);
    return {
      reply: parsed.reply?.trim() || "Arte gerada abaixo.",
      artworkTitle: parsed.artworkTitle?.trim() || "Arte Militar EB Emperor",
      svgArtwork: sanitizeSvg(parsed.svgArtwork ?? null),
    };
  }

  const { text } = await generateWithFallback({
    contents,
    systemInstruction: [
      "Você é a IA Estratégica Administrativa do Alto Comando do EB Emperor (Grupo 739314350).",
      "Acesso exclusivo para Creator, Sub-Creator, Zio Company, HeadAdmin e Admins.",
      "Responda qualquer pergunta em português do Brasil com dicas avançadas de gestão militar, planejamento de eventos para a Loja de Eventos e Loja Limitada, recrutamento, auditoria anti-admin abuser, análise de imagens/vídeos enviados e orientações gerais.",
    ].join("\n"),
  });

  return { reply: text, svgArtwork: null, artworkTitle: null };
}

function sanitizeSvg(svg: string | null): string | null {
  if (!svg) return null;
  const trimmed = svg.trim();
  const start = trimmed.indexOf("<svg");
  const end = trimmed.lastIndexOf("</svg>");
  if (start === -1 || end === -1 || end <= start) return null;
  const slice = trimmed.slice(start, end + 6);
  return slice
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/\son[a-z]+\s*=\s*["'][^"']*["']/gi, "");
}

export type AiGeneratedRankItem = {
  name: string;
  short: string;
  group: string;
  level: number;
  colorHex: string;
  cdpDays: number;
  permissions: string[];
};

export type AiGeneratedDivisionItem = {
  code: string;
  name: string;
  short: string;
  group: string;
  description: string;
  minRank: string;
  colorHex: string;
  icon: string;
};

export async function runCreatorStructureAi(params: {
  theme: string;
  groupId?: number;
  existingRanks: string[];
  existingDivisions: string[];
}): Promise<{
  summary: string;
  modelUsed: string;
  ranks: AiGeneratedRankItem[];
  divisions: AiGeneratedDivisionItem[];
}> {
  const groupId = params.groupId ?? 739314350;
  const systemInstruction = [
    `Você é o Arquiteto Militar Supremo do EB Emperor (Grupo Roblox ID ${groupId}) no aplicativo EB PERFIL.`,
    "Gere uma estrutura balanceada de novas patentes (hierarquia 1 a 100) e divisões militares táticas em português do Brasil.",
    "Regras estritas:",
    "- Nunca duplique nomes de patentes ou códigos de divisões já existentes fornecidos no prompt.",
    "- Nunca gere patentes chamadas 'Creator', 'Sub-Creator', 'Zio Company' ou 'HeadAdmin'.",
    "- Retorne 3 a 5 patentes inéditas com level entre 10 e 95 e 3 a 4 divisões especializadas com códigos curtos únicos de 3 a 8 letras maiúsculas.",
    "- Use cores hex válidas (#RRGGBB) harmonizadas com estética militar/tática.",
  ].join("\n");

  const prompt = [
    `Tema / Diretriz do Creator: ${params.theme.trim() || "Estrutura tática equilibrada para o Grupo Roblox 739314350"}`,
    `Patentes já existentes (NÃO duplicar): ${params.existingRanks.slice(0, 60).join(", ")}`,
    `Divisões já existentes (NÃO duplicar): ${params.existingDivisions.slice(0, 60).join(", ")}`,
  ].join("\n\n");

  const { text, modelUsed } = await generateWithFallback({
    contents: [{ role: "user" as const, parts: [{ text: prompt }] }],
    systemInstruction,
    responseMimeType: "application/json",
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        summary: { type: Type.STRING },
        ranks: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING },
              short: { type: Type.STRING },
              group: { type: Type.STRING },
              level: { type: Type.INTEGER },
              colorHex: { type: Type.STRING },
              cdpDays: { type: Type.INTEGER },
              permissions: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ["name", "short", "group", "level", "colorHex", "cdpDays", "permissions"],
          },
        },
        divisions: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              code: { type: Type.STRING },
              name: { type: Type.STRING },
              short: { type: Type.STRING },
              group: { type: Type.STRING },
              description: { type: Type.STRING },
              minRank: { type: Type.STRING },
              colorHex: { type: Type.STRING },
              icon: { type: Type.STRING },
            },
            required: [
              "code",
              "name",
              "short",
              "group",
              "description",
              "minRank",
              "colorHex",
              "icon",
            ],
          },
        },
      },
      required: ["summary", "ranks", "divisions"],
    },
  });

  const cleaned = text
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
  const parsed = JSON.parse(cleaned) as {
    summary?: string;
    ranks?: AiGeneratedRankItem[];
    divisions?: AiGeneratedDivisionItem[];
  };

  return {
    summary: parsed.summary?.trim() || "Estrutura militar gerada com sucesso via Gemini.",
    modelUsed,
    ranks: Array.isArray(parsed.ranks) ? parsed.ranks.slice(0, 8) : [],
    divisions: Array.isArray(parsed.divisions) ? parsed.divisions.slice(0, 8) : [],
  };
}

