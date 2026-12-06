CREATE TABLE public.avisos_eb (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  titulo text NOT NULL CHECK (char_length(btrim(titulo)) BETWEEN 1 AND 80),
  mensagem text NOT NULL CHECK (char_length(btrim(mensagem)) BETWEEN 1 AND 2000),
  categoria text NOT NULL CHECK (categoria IN ('updates', 'taf')),
  autor_nick text NOT NULL,
  criado_em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX avisos_eb_categoria_criado_em_idx ON public.avisos_eb (categoria, criado_em DESC);

GRANT SELECT, INSERT, DELETE ON public.avisos_eb TO authenticated;
GRANT ALL ON public.avisos_eb TO service_role;
ALTER TABLE public.avisos_eb ENABLE ROW LEVEL SECURITY;

-- Admins (e a dona) ou a conta do Roblox 5858801016; contas banidas não publicam.
CREATE FUNCTION public.can_post_avisos(_user_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = _user_id AND NOT p.banned
      AND (public.is_admin(_user_id) OR p.roblox_id = 5858801016)
  )
$$;
REVOKE EXECUTE ON FUNCTION public.can_post_avisos(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_post_avisos(uuid) TO authenticated, service_role;

CREATE POLICY "Militares veem os avisos" ON public.avisos_eb
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins publicam avisos" ON public.avisos_eb
  FOR INSERT TO authenticated
  WITH CHECK (
    public.can_post_avisos(auth.uid())
    AND autor_nick = (SELECT p.nick FROM public.profiles p WHERE p.id = auth.uid())
  );
CREATE POLICY "Admins excluem avisos" ON public.avisos_eb
  FOR DELETE TO authenticated USING (public.can_post_avisos(auth.uid()));