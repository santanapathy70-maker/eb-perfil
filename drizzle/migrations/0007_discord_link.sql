ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS discord_username text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS discord_code text;

GRANT SELECT ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;

CREATE OR REPLACE FUNCTION public.link_discord(_username text, _code text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p public.profiles; v text := lower(ltrim(btrim(COALESCE(_username, '')), '@'));
BEGIN
  p := public.current_member();
  IF v !~ '^[a-z0-9._]{2,32}$' THEN
    RAISE EXCEPTION 'Digite um @ do Discord válido (2 a 32 letras, números, ponto ou _).';
  END IF;
  IF COALESCE(_code, '') !~ '^EB-[0-9]{4}$' THEN
    RAISE EXCEPTION 'Código inválido. Gere um novo código.';
  END IF;
  UPDATE public.profiles SET discord_username = v, discord_code = _code WHERE id = p.id;
  RETURN v;
END $$;

CREATE OR REPLACE FUNCTION public.unlink_discord() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p public.profiles;
BEGIN
  p := public.current_member();
  UPDATE public.profiles SET discord_username = NULL, discord_code = NULL WHERE id = p.id;
END $$;

REVOKE EXECUTE ON FUNCTION public.link_discord(text, text), public.unlink_discord() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.link_discord(text, text), public.unlink_discord() TO authenticated, service_role;