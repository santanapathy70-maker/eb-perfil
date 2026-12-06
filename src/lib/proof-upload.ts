import { supabase } from "@/integrations/supabase/client";

const MAX_BYTES = 8 * 1024 * 1024;

/** Envia o print do comprovante do Pix para a pasta do próprio militar e devolve o caminho. */
export async function uploadReceipt(userId: string, file: File | null) {
  if (!file) throw new Error("Anexe o comprovante do Pix (print).");
  if (!file.type.startsWith("image/")) throw new Error("O comprovante precisa ser uma imagem.");
  if (file.size > MAX_BYTES) throw new Error("O comprovante pode ter no máximo 8 MB.");
  const ext = (file.name.split(".").pop() ?? "png").toLowerCase().replace(/[^a-z0-9]/g, "");
  const path = `${userId}/${crypto.randomUUID()}.${ext || "png"}`;
  const { error } = await supabase.storage
    .from("comprovantes")
    .upload(path, file, { contentType: file.type });
  if (error) throw new Error("Não foi possível enviar o comprovante.");
  return path;
}
