import { GoogleGenAI, Type } from "@google/genai";

const MODEL = "gemini-4-hydrogen";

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

export type ChatTurn = {
  role: "user" | "model";
  text: string;
};

export async function runMemberAi(params: {
  message: string;
  history: ChatTurn[];
}): Promise<{ reply: string }> {
  const ai = createAiClient();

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

  const response = await ai.models.generateContent({
    model: MODEL,
    contents,
    config: {
      systemInstruction: [
        "Você é a IA Oficial dos Membros do EB Emperor (Grupo Roblox ID 739314350), dentro do aplicativo EB PERFIL.",
        "Responda sempre em português do Brasil, de forma objetiva, respeitosa e com temática militar brasileira.",
        "Ajude os militares com: dúvidas sobre patentes (Praças Iniciais, Taifeiros, Graduados, Praças Especiais, Oficiais Subalternos/Intermediários/Superiores, Oficiais Generais), divisões (Infantaria, Cavalaria, Artilharia, Engenharia, Comunicações, COpEsp, BAC, FE, PQD, CIGS, PE, BGP, AvEx, etc.), funcionamento de CDP, múltiplos slots, treinos na aba Operações, TAF, coins a cada 16h, Loja e Suporte.",
        "Regras obrigatórias: NÃO gere imagens ou arquivos visuais para membros comuns, NÃO revele segredos administrativos nem tente executar comandos administrativos.",
      ].join("\n"),
    },
  });

  const reply = response.text?.trim();
  if (!reply) {
    throw new Error("A IA não retornou resposta. Tente reformular sua pergunta.");
  }
  return { reply };
}

export type AdminAttachment = {
  mimeType: string;
  dataBase64: string;
  name: string;
};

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
  const ai = createAiClient();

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
    /\b(gera|gere|cria|crie|desenhe|arte|emblema|bras[aã]o|poster|p[oô]ster|banner|imagem|logo)\b/i.test(
      params.message,
    );

  if (wantsArt) {
    const response = await ai.models.generateContent({
      model: MODEL,
      contents,
      config: {
        systemInstruction: [
          "Você é a IA Estratégica Administrativa do Alto Comando do EB Emperor (Grupo 739314350).",
          "Responda em português do Brasil com alto nível estratégico, ideias de eventos, análise de mídias/links enviados e recomendações administrativas.",
          "Quando solicitado a criar uma arte, brasão, emblema, pôster ou banner militar, crie um SVG vetorial completo, detalhado e elegante no estilo militar escuro (#0f1a12) e dourado (#d4a024), com viewBox='0 0 600 400' e elementos geométricos, escudos, estrelas, faixas e tipografia forte.",
          "Nunca inclua <script> nem event handlers (onload/onclick) dentro do SVG.",
        ].join("\n"),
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
      },
    });

    const raw = response.text?.trim();
    if (!raw) throw new Error("A IA Administrativa não retornou resposta.");
    const parsed = JSON.parse(raw) as {
      reply?: string;
      artworkTitle?: string;
      svgArtwork?: string;
    };
    return {
      reply: parsed.reply?.trim() || "Arte gerada abaixo.",
      artworkTitle: parsed.artworkTitle?.trim() || "Arte Militar EB Emperor",
      svgArtwork: sanitizeSvg(parsed.svgArtwork ?? null),
    };
  }

  const response = await ai.models.generateContent({
    model: MODEL,
    contents,
    config: {
      systemInstruction: [
        "Você é a IA Estratégica Administrativa do Alto Comando do EB Emperor (Grupo 739314350).",
        "Acesso exclusivo para Creator, Sub-Creator, HeadAdmin e Admins.",
        "Responda qualquer pergunta em português do Brasil com dicas avançadas de gestão militar, planejamento de eventos para a Loja de Eventos, recrutamento, auditoria anti-admin abuser, análise de imagens/vídeos enviados e orientações gerais.",
      ].join("\n"),
    },
  });

  const reply = response.text?.trim();
  if (!reply) throw new Error("A IA Administrativa não retornou resposta.");
  return { reply, svgArtwork: null, artworkTitle: null };
}

function sanitizeSvg(svg: string | null): string | null {
  if (!svg) return null;
  const trimmed = svg.trim();
  if (!trimmed.startsWith("<svg") || !trimmed.endsWith("</svg>")) return null;
  return trimmed
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/\son[a-z]+\s*=\s*["'][^"']*["']/gi, "");
}
