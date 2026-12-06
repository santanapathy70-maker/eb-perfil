CREATE OR REPLACE FUNCTION public.can_register_actions(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_role(_user_id, 'instructor') OR EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = _user_id
      AND rank IN ('2º Tenente','1º Tenente','Capitão','Major','Tenente-Coronel','Coronel',
                   'General de Brigada','General de Divisão','General de Exército','Marechal','Comandante Supremo')
  )
$$;
REVOKE EXECUTE ON FUNCTION public.can_register_actions(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_register_actions(uuid) TO authenticated, service_role;

ALTER POLICY "Instrutores registram promocoes" ON public.promotions
  WITH CHECK (public.can_register_actions(auth.uid()) AND instructor_id = auth.uid());
ALTER POLICY "Instrutores enviam provas" ON storage.objects
  WITH CHECK (bucket_id = 'provas' AND public.can_register_actions(auth.uid()));