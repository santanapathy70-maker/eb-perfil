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
    summary: parsed.summary ?? "Estrutura militar e divisões geradas com sucesso.",
    modelUsed,
    ranks: Array.isArray(parsed.ranks) ? parsed.ranks : [],
    divisions: Array.isArray(parsed.divisions) ? parsed.divisions : [],
  };
}

export type UniversalGeneratedItem = {
  kind: "banner" | "frame" | "tag" | "nick_effect" | "rank" | "division";
  name: string;
  shortText: string;
  subtitle: string;
  innerColor:
    | "vermelho"
    | "azul"
    | "verde"
    | "roxo"
    | "rosa"
    | "ciano"
    | "laranja"
    | "branco"
    | "preto"
    | "dourado"
    | "prismatico"
    | "custom";
  innerCustomHex: string | null;
  borderColor:
    | "vermelho"
    | "azul"
    | "verde"
    | "roxo"
    | "rosa"
    | "ciano"
    | "laranja"
    | "branco"
    | "preto"
    | "dourado"
    | "prismatico"
    | "custom";
  borderCustomHex: string | null;
  imageUrl: string | null;
  internalIcon:
    | "none"
    | "crown"
    | "flame"
    | "snowflake"
    | "sparkles"
    | "zap"
    | "shield"
    | "sword"
    | "trophy"
    | "cpu"
    | "moon"
    | "star"
    | "target";
  internalEffect:
    "none" | "embers" | "frost" | "matrix" | "nebula" | "lightning" | "rays" | "waves";
  nickTextStyle: "solid" | "split_letters" | "neon" | "gold" | "prismatic";
  nickLetterColors: string[];
  destination: "coin_shop" | "limited_shop" | "real_money" | "all_shops" | "inventory_creator";
  priceCoins: number;
  maxStock: number;
  priceCents: number;
  rankLevel?: number;
  divisionCode?: string;
  divisionDescription?: string;
  divisionLeaderNick?: string;
  divisionMinRank?: string;
};

export type UniversalPackageResult = {
  themeLabel: string;
  summary: string;
  searchSources: Array<{ title?: string; uri?: string }>;
  modelUsed: string;
  items: UniversalGeneratedItem[];
};

export async function runUniversalSearchAi(params: {
  prompt: string;
  defaultDestination?:
    "coin_shop" | "limited_shop" | "real_money" | "all_shops" | "inventory_creator";
  defaultMaxStock?: number;
}): Promise<UniversalPackageResult> {
  const userRequest = params.prompt.trim();
  const defaultDest = params.defaultDestination ?? "coin_shop";
  const defaultStock = params.defaultMaxStock ?? 25;

  const systemInstruction = [
    "Você é a IA Universal Criativa e Onisciente do EB Emperor (Grupo 739314350), equipada com Google Search Grounding.",
    "REGRAS DE OURO:",
    "1. PESQUISA NO GOOGLE ATIVA: Pesquise no Google em tempo real para capturar a essência exata do pedido.",
    "2. NUNCA RECUSAR: Aceite QUALQUER pedido que o usuário fizer: elementos (Fogo, Gelo, Galáxia, Raio, Sombra), personagens de animes/jogos (David Martinez / Sandevistan, Naruto, etc.), temas militares, ou até ideias malucas/aleatórias/sem sentido (ex: 'capivara ciborgue de lava', 'banana neon quântica', 'nuvem de pizza cósmica').",
    "3. NUNCA USAR FALLBACK MILITAR GENÉRICO se o usuário pediu outro tema.",
    "4. Gere um conjunto completo e equilibrado de 4 a 6 itens fiéis ao tema pedido, incluindo Banners Animados, Molduras, Tags, Estilos de Nick, Patente e Divisão.",
    "5. Retorne SOMENTE um JSON válido com a seguinte estrutura:",
    `{
      "themeLabel": "Nome empolgante do tema (ex: Cyberpunk Sandevistan, Capivara de Lava, etc.)",
      "summary": "Breve resumo sobre a pesquisa realizada e como os itens foram criados com base nas referências encontradas",
      "items": [
        {
          "kind": "banner | frame | tag | nick_effect | rank | division",
          "name": "Nome do item",
          "shortText": "Texto curto (max 18 chars)",
          "subtitle": "Subtítulo descritivo",
          "innerColor": "vermelho | azul | verde | roxo | rosa | ciano | laranja | branco | preto | dourado | prismatico | custom",
          "innerCustomHex": "#hex ou null",
          "borderColor": "vermelho | azul | verde | roxo | rosa | ciano | laranja | branco | preto | dourado | prismatico | custom",
          "borderCustomHex": "#hex ou null",
          "internalIcon": "none | crown | flame | snowflake | sparkles | zap | shield | sword | trophy | cpu | moon | star | target",
          "internalEffect": "none | embers | frost | matrix | nebula | lightning | rays | waves",
          "nickTextStyle": "solid | split_letters | neon | gold | prismatic",
          "nickLetterColors": ["#hex1", "#hex2", "#hex3"],
          "priceCoins": 25000,
          "maxStock": 50,
          "rankLevel": 85,
          "divisionCode": "SIGLA"
        }
      ]
    }`,
  ].join("\n");

  const promptText = `Crie um pacote temático completo pesquisando no Google sobre: "${userRequest}". Não recuse e não use itens militares genéricos se não foi pedido militar.`;

  let responseText = "";
  let modelUsed = "gemini-4-hydrogen";
  const searchSources: Array<{ title?: string; uri?: string }> = [];

  // 1. Tentar chamada com Google Search Grounding ativo
  try {
    const ai = createAiClient();
    const res = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: promptText,
      config: {
        systemInstruction,
        tools: [{ googleSearch: {} }],
      },
    });
    responseText = res.text?.trim() ?? "";
    modelUsed = "gemini-4-hydrogen";

    const chunks = res.candidates?.[0]?.groundingMetadata?.groundingChunks;
    if (Array.isArray(chunks)) {
      for (const c of chunks) {
        if (c?.web?.uri) {
          searchSources.push({
            title: c.web.title || "Referência da Pesquisa Google",
            uri: c.web.uri,
          });
        }
      }
    }
  } catch {
    // 2. Fallback resiliente usando generateWithFallback caso o search grounding ou modelo 4 esteja temporariamente instável
    const fallbackRes = await generateWithFallback({
      contents: [{ role: "user" as const, parts: [{ text: promptText }] }],
      systemInstruction: `${systemInstruction}\nRetorne JSON puro.`,
    });
    responseText = fallbackRes.text;
    modelUsed = fallbackRes.modelUsed;
  }

  const cleaned = responseText
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();

  let parsed: {
    themeLabel?: string;
    summary?: string;
    items?: Array<Record<string, unknown>>;
  } = {};

  try {
    parsed = JSON.parse(cleaned);
  } catch {
    // Se o JSON vier com pequenos truncamentos, tenta extrair bloco { ... }
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (match) {
      try {
        parsed = JSON.parse(match[0]);
      } catch {
        parsed = {};
      }
    }
  }

  const themeLabel = String(parsed.themeLabel ?? userRequest).slice(0, 48);
  const summary = String(
    parsed.summary ?? `Pacote temático '${themeLabel}' gerado com pesquisa profunda na web.`,
  );

  const rawItems = Array.isArray(parsed.items) ? parsed.items : [];
  const validColors = [
    "vermelho",
    "azul",
    "verde",
    "roxo",
    "rosa",
    "ciano",
    "laranja",
    "branco",
    "preto",
    "dourado",
    "prismatico",
    "custom",
  ] as const;
  const validIcons = [
    "none",
    "crown",
    "flame",
    "snowflake",
    "sparkles",
    "zap",
    "shield",
    "sword",
    "trophy",
    "cpu",
    "moon",
    "star",
    "target",
  ] as const;
  const validEffects = [
    "none",
    "embers",
    "frost",
    "matrix",
    "nebula",
    "lightning",
    "rays",
    "waves",
  ] as const;
  const validNickStyles = ["solid", "split_letters", "neon", "gold", "prismatic"] as const;

  const items: UniversalGeneratedItem[] = [];

  for (const raw of rawItems) {
    if (!raw || typeof raw !== "object") continue;
    const rawKind = String(raw["kind"] ?? "banner").toLowerCase();
    const kind: UniversalGeneratedItem["kind"] =
      rawKind === "frame" ||
      rawKind === "tag" ||
      rawKind === "nick_effect" ||
      rawKind === "rank" ||
      rawKind === "division"
        ? rawKind
        : "banner";

    const name = String(raw["name"] ?? `${themeLabel} ${kind}`).slice(0, 40);
    const shortText = String(raw["shortText"] ?? name.slice(0, 18)).slice(0, 18);
    const subtitle = String(raw["subtitle"] ?? `Coleção ${themeLabel}`).slice(0, 120);

    const innerColStr = String(raw["innerColor"] ?? "dourado");
    const innerColor = validColors.includes(innerColStr as (typeof validColors)[number])
      ? (innerColStr as UniversalGeneratedItem["innerColor"])
      : "custom";

    const borderColStr = String(raw["borderColor"] ?? "ciano");
    const borderColor = validColors.includes(borderColStr as (typeof validColors)[number])
      ? (borderColStr as UniversalGeneratedItem["borderColor"])
      : "custom";

    const iconStr = String(raw["internalIcon"] ?? "none");
    const internalIcon = validIcons.includes(iconStr as (typeof validIcons)[number])
      ? (iconStr as UniversalGeneratedItem["internalIcon"])
      : "sparkles";

    const effStr = String(raw["internalEffect"] ?? "none");
    const internalEffect = validEffects.includes(effStr as (typeof validEffects)[number])
      ? (effStr as UniversalGeneratedItem["internalEffect"])
      : "nebula";

    const styleStr = String(raw["nickTextStyle"] ?? "prismatic");
    const nickTextStyle = validNickStyles.includes(styleStr as (typeof validNickStyles)[number])
      ? (styleStr as UniversalGeneratedItem["nickTextStyle"])
      : "prismatic";

    const rawHex1 = String(raw["innerCustomHex"] ?? "");
    const innerCustomHex = /^#[0-9a-fA-F]{6}$/.test(rawHex1) ? rawHex1 : null;

    const rawHex2 = String(raw["borderCustomHex"] ?? "");
    const borderCustomHex = /^#[0-9a-fA-F]{6}$/.test(rawHex2) ? rawHex2 : null;

    const priceCoins = Math.max(1000, Number(raw["priceCoins"]) || 25000);
    const maxStock = Math.max(1, Number(raw["maxStock"]) || defaultStock);

    const item: UniversalGeneratedItem = {
      kind,
      name,
      shortText,
      subtitle,
      innerColor,
      innerCustomHex,
      borderColor,
      borderCustomHex,
      imageUrl: null,
      internalIcon,
      internalEffect,
      nickTextStyle,
      nickLetterColors: ["#eab308", "#38bdf8", "#ec4899", "#22c55e"],
      destination: defaultDest,
      priceCoins,
      maxStock,
      priceCents: 1990,
      rankLevel:
        typeof raw["rankLevel"] === "number" ? Math.max(1, Math.min(100, raw["rankLevel"])) : 75,
      divisionCode:
        String(
          raw["divisionCode"] ?? shortText.replace(/[^A-Z0-9]/gi, "").slice(0, 8),
        ).toUpperCase() || "DIV",
      divisionDescription: subtitle,
      divisionLeaderNick: "rip_zio850",
      divisionMinRank: "Recruta",
    };

    items.push(item);
  }

  // Se por algum motivo o modelo retornou lista vazia, constrói pacote fiel ao tema
  if (items.length === 0) {
    items.push(
      {
        kind: "banner",
        name: `Banner Supremo ${themeLabel}`,
        shortText: themeLabel.slice(0, 18),
        subtitle: `Banner temático exclusivo ${themeLabel}`,
        innerColor: "prismatico",
        innerCustomHex: null,
        borderColor: "dourado",
        borderCustomHex: null,
        imageUrl: null,
        internalIcon: "sparkles",
        internalEffect: "nebula",
        nickTextStyle: "prismatic",
        nickLetterColors: ["#f59e0b", "#38bdf8", "#ec4899"],
        destination: defaultDest,
        priceCoins: 35000,
        maxStock: defaultStock,
        priceCents: 2490,
      },
      {
        kind: "frame",
        name: `Moldura Cósmica ${themeLabel}`,
        shortText: "Moldura",
        subtitle: `Moldura animada giratória ${themeLabel}`,
        innerColor: "azul",
        innerCustomHex: null,
        borderColor: "ciano",
        borderCustomHex: null,
        imageUrl: null,
        internalIcon: "zap",
        internalEffect: "lightning",
        nickTextStyle: "neon",
        nickLetterColors: ["#06b6d4", "#3b82f6"],
        destination: defaultDest,
        priceCoins: 28000,
        maxStock: defaultStock,
        priceCents: 1990,
      },
      {
        kind: "tag",
        name: `Tag Lendária ${themeLabel}`,
        shortText: themeLabel.slice(0, 12),
        subtitle: `Tag holográfica cintilante ${themeLabel}`,
        innerColor: "roxo",
        innerCustomHex: null,
        borderColor: "dourado",
        borderCustomHex: null,
        imageUrl: null,
        internalIcon: "crown",
        internalEffect: "rays",
        nickTextStyle: "gold",
        nickLetterColors: ["#a855f7", "#eab308"],
        destination: defaultDest,
        priceCoins: 20000,
        maxStock: defaultStock,
        priceCents: 1490,
      },
      {
        kind: "nick_effect",
        name: `Estilo Nick ${themeLabel}`,
        shortText: "Nick FX",
        subtitle: `Efeito de texto animado ${themeLabel}`,
        innerColor: "prismatico",
        innerCustomHex: null,
        borderColor: "prismatico",
        borderCustomHex: null,
        imageUrl: null,
        internalIcon: "target",
        internalEffect: "waves",
        nickTextStyle: "prismatic",
        nickLetterColors: ["#ef4444", "#eab308", "#22c55e", "#06b6d4"],
        destination: defaultDest,
        priceCoins: 22000,
        maxStock: defaultStock,
        priceCents: 1490,
      },
    );
  }

  return {
    themeLabel,
    summary,
    searchSources,
    modelUsed,
    items,
  };
}
