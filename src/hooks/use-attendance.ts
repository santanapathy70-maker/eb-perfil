import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

/** Confirma ou cancela a presença do militar em um treino. */
export function useToggleAttendance(userId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ trainingId, confirmed }: { trainingId: string; confirmed: boolean }) => {
      const { error } = confirmed
        ? await supabase
            .from("training_attendance")
            .delete()
            .eq("training_id", trainingId)
            .eq("user_id", userId)
        : await supabase
            .from("training_attendance")
            .insert({ training_id: trainingId, user_id: userId });
      if (error) throw error;
      return !confirmed;
    },
    onSuccess: async (nowConfirmed) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["trainings"] }),
        queryClient.invalidateQueries({ queryKey: ["me"] }),
      ]);
      toast.success(nowConfirmed ? "Presença confirmada" : "Presença cancelada");
    },
    onError: () => toast.error("Não foi possível atualizar sua presença. Tente de novo."),
  });
}
