import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

/** Ação que grava algo: atualiza as listas afetadas e avisa o resultado na tela. */
export function useAction<TInput, TResult>(
  run: (input: TInput) => Promise<TResult>,
  options: { refresh: string[]; success: (result: TResult) => string },
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSuccess: async (result) => {
      await Promise.all(
        options.refresh.map((key) => queryClient.invalidateQueries({ queryKey: [key] })),
      );
      toast.success(options.success(result));
    },
    onError: (error) => toast.error(error.message),
  });
}
