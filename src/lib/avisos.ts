// Avisos: aba "Updates" (novidades com suporte a fotos) e sub-aba "TAF" dentro de Treinos & TAF.
// As mesmas regras existem no banco (can_post_avisos).
import { CREATOR_ROBLOX_ID } from "@/lib/ranks";

export const AVISO_CATEGORIES = [
  { id: "updates", label: "📢 Updates" },
  { id: "taf", label: "🏋️ Treinos TAF" },
] as const;
export type AvisoCategory = (typeof AVISO_CATEGORIES)[number]["id"];

export const isAvisoCategory = (value: unknown): value is AvisoCategory =>
  AVISO_CATEGORIES.some((c) => c.id === value);

/** Só admins e a conta 5858801016 publicam e excluem avisos. */
export function canPostAvisos(member: { isAdmin: boolean; robloxId: number | null }) {
  return member.isAdmin || member.robloxId === CREATOR_ROBLOX_ID;
}

const PHOTO_MAX_PX = 500;
const PHOTO_PREFIX = "data:image/jpeg;base64,";

/** Tamanho da foto reduzida para caber em `max` px no maior lado, sem ampliar. */
export function fitWithin(width: number, height: number, max = PHOTO_MAX_PX) {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

/** Comprime uma foto da galeria (máx. 500px) e devolve um DataURL JPEG. */
export async function compressPhoto(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const size = fitWithin(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Não foi possível ler a foto.");
  ctx.drawImage(bitmap, 0, 0, size.width, size.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.75);
}

/** Foto guardada no aviso (`dados.foto`), só quando é um JPEG embutido válido. */
export function avisoPhoto(dados: unknown): string | null {
  if (typeof dados !== "object" || dados === null) return null;
  const foto = (dados as Record<string, unknown>)["foto"];
  return typeof foto === "string" && foto.startsWith(PHOTO_PREFIX) ? foto : null;
}

/** Diretrizes padrão de Cronograma & TAF do EB Emperor. */
export const TAF_DEFAULT_SCHEDULE = [
  {
    id: "taf-std-1",
    day: "Segunda e Quarta · 19:00",
    title: "TAF Físico & Resistência Básica",
    requirements: "Corrida de pista, 20 flexões sincronizadas e disciplina em forma.",
    instructor: "Estado-Maior EB",
  },
  {
    id: "taf-std-2",
    day: "Terça e Quinta · 20:00",
    title: "Treino Tático de Divisões",
    requirements: "Ordem unida, embarque rápido, patrulha e comunicação por rádio.",
    instructor: "Instrutores Oficiais",
  },
  {
    id: "taf-std-3",
    day: "Sábado · 17:00",
    title: "Exame TAF Geral & Avaliação de CDP",
    requirements: "Obrigatório para liberação de promoção acima de Cabo/Sargento.",
    instructor: "Comando de Instrução",
  },
] as const;
