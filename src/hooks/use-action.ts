import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";
import { toast } from "sonner";
import { ttlCacheInvalidate } from "@/lib/performance";

/** Ação que grava algo: previne cliques duplos rápidos, atualiza caches/listas afetadas e avisa o resultado. */
export function useAction<TInput, TResult>(
  run: (input: TInput) => Promise<TResult>,
  options: { refresh: string[]; success: (result: TResult) => string; debounceMs?: number },
) {
  const queryClient = useQueryClient();
  const lockUntilRef = useRef(0);
  const inFlightRef = useRef(false);
  const cooldownMs = options.debounceMs ?? 250;

  return useMutation({
    mutationFn: async (input: TInput) => {
      const now = Date.now();
      if (inFlightRef.current || now < lockUntilRef.current) {
        throw new Error("Aguarde um instante antes de repetir esta ação.");
      }
      inFlightRef.current = true;
      try {
        return await run(input);
      } finally {
        inFlightRef.current = false;
        lockUntilRef.current = Date.now() + cooldownMs;
      }
    },
    onSuccess: async (result) => {
      ttlCacheInvalidate(options.refresh);
      await Promise.all(
        options.refresh.map((key) => queryClient.invalidateQueries({ queryKey: [key] })),
      );
      toast.success(options.success(result));
    },
    onError: (error) => {
      if (error.message === "Aguarde um instante antes de repetir esta ação.") return;
      toast.error(error.message);
    },
  });
}
