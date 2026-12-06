ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS extra_data jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE OR REPLACE FUNCTION public.rank_list() RETURNS text[] LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT ARRAY['Recruta','Soldado','Taifeiro 2ª Classe','Taifeiro 1ª Classe','Taifeiro-Mor','Cabo','Aluno',
    '3º Sargento','2º Sargento','1º Sargento','Subtenente','Cadete','Aspirante a Oficial',
    '2º Tenente','1º Tenente','Capitão','Major','Tenente-Coronel','Coronel',
    'General de Brigada','General de Divisão','General de Exército','Marechal',
    'Suporte','Aprovador de Compras','Sub-creator','Creator']::text[]
$$;

CREATE OR REPLACE FUNCTION public.division_list() RETURNS text[] LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT ARRAY['INF','CAV','ART','ENG','COM','MB','INT','SAU','IME','QCO','QAO','SAREX','PQD','SELVA','MONT',
    'CAAT','PANT','AMV','BLD','AVEX','DQBRN','CIBER','PE','GDA','PREC','CMDOS','FE']::text[]
$$;

CREATE OR REPLACE FUNCTION public.is_creator(_user_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = _user_id AND roblox_id = 5858801016 AND NOT banned)
$$;
REVOKE EXECUTE ON FUNCTION public.is_creator(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.is_creator(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.can_register_actions(_user_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_role(_user_id, 'instructor') OR EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = _user_id
      AND (public.rank_position(rank) BETWEEN public.rank_position('2º Tenente') AND public.rank_position('Marechal')
           OR rank IN ('Sub-creator','Creator'))
  )
$$;

CREATE OR REPLACE FUNCTION public.apply_promotion() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  target public.profiles%ROWTYPE;
  protected text[] := ARRAY['Suporte','Aprovador de Compras','Sub-creator','Creator'];
BEGIN
  NEW.player_nick := btrim(NEW.player_nick);
  NEW.player_id := NULL;
  NEW.old_rank := NULL;
  NEW.old_division := NULL;
  SELECT * INTO target FROM public.profiles WHERE lower(nick) = lower(NEW.player_nick);
  IF NEW.kind = 'division' THEN
    NEW.new_rank := '';
    IF FOUND THEN
      NEW.player_id := target.id;
      NEW.new_rank := target.rank;
      NEW.old_division := target.division;
      UPDATE public.profiles SET division = NEW.new_division WHERE id = target.id;
    END IF;
  ELSE
    NEW.new_division := NULL;
    IF NOT (NEW.new_rank = ANY (public.rank_list())) THEN
      RAISE EXCEPTION 'Patente desconhecida.';
    END IF;
    IF (NEW.new_rank = ANY (protected) OR (FOUND AND target.rank = ANY (protected)))
       AND NOT public.is_creator(NEW.instructor_id) THEN
      RAISE EXCEPTION 'Só a Creator pode dar ou tirar esta patente.';
    END IF;
    IF FOUND THEN
      NEW.player_id := target.id;
      NEW.old_rank := target.rank;
      UPDATE public.profiles SET rank = NEW.new_rank, rank_since = now() WHERE id = target.id;
    END IF;
  END IF;
  RETURN NEW;
END $$;

UPDATE public.profiles SET rank = 'Creator' WHERE roblox_id = 5858801016 AND rank <> 'Creator';
UPDATE public.profiles SET rank = 'Marechal' WHERE rank = 'Comandante Supremo';

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_division_known;
ALTER TABLE public.promotions DROP CONSTRAINT IF EXISTS promotions_new_division_known;
UPDATE public.profiles SET division = CASE division
  WHEN 'BOPE' THEN 'CMDOS' WHEN 'BAC' THEN 'CMDOS' WHEN 'CIGS' THEN 'SELVA' WHEN 'BPEB' THEN 'GDA'
  WHEN 'CIE' THEN NULL WHEN 'AMAN' THEN NULL ELSE division END
WHERE division IS NOT NULL;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_division_known
  CHECK (division = ANY (public.division_list()));
ALTER TABLE public.promotions ADD CONSTRAINT promotions_new_division_known
  CHECK (new_division = ANY (public.division_list())) NOT VALID;

CREATE OR REPLACE FUNCTION public.create_pix_order(_product text, _proof_path text, _division text DEFAULT NULL::text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p public.profiles; prod public.vip_products; pct integer; new_id uuid; div text := NULL;
BEGIN
  p := public.current_member();
  SELECT * INTO prod FROM public.vip_products WHERE id = _product;
  IF NOT FOUND THEN RAISE EXCEPTION 'Produto não encontrado.'; END IF;
  IF _proof_path IS NULL OR left(_proof_path, 37) <> p.id::text || '/' THEN
    RAISE EXCEPTION 'Anexe o comprovante do Pix.';
  END IF;
  IF prod.kind = 'rank_up' AND public.rank_position(p.rank) >= public.rank_position('General de Exército') THEN
    RAISE EXCEPTION 'Sua patente já é a mais alta que a loja oferece.';
  END IF;
  IF prod.kind = 'division' THEN
    IF _division IS NULL OR NOT (_division = ANY (public.division_list())) THEN
      RAISE EXCEPTION 'Escolha a divisão.';
    END IF;
    IF _division IS NOT DISTINCT FROM p.division THEN RAISE EXCEPTION 'Você já está nesta divisão.'; END IF;
    div := _division;
  END IF;
  SELECT vip_discount INTO pct FROM public.app_settings;
  INSERT INTO public.pix_orders (user_id, product_id, product_name, division, amount_cents, discount_pct, proof_path)
  VALUES (p.id, prod.id, prod.name, div, public.discounted(prod.price_cents, pct), pct, _proof_path)
  RETURNING id INTO new_id;
  RETURN new_id;
END $$;

CREATE OR REPLACE FUNCTION public.touch_presence() RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.profiles
  SET extra_data = jsonb_set(extra_data, '{last_seen}', to_jsonb(now()))
  WHERE id = auth.uid() AND NOT banned
$$;
REVOKE EXECUTE ON FUNCTION public.touch_presence() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.touch_presence() TO authenticated;

ALTER TABLE public.avisos_eb ADD COLUMN IF NOT EXISTS tipo text NOT NULL DEFAULT 'aviso';
ALTER TABLE public.avisos_eb ADD COLUMN IF NOT EXISTS dados jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.avisos_eb ADD CONSTRAINT avisos_eb_dados_size CHECK (octet_length(dados::text) <= 300000);

DROP POLICY "Militares veem os avisos" ON public.avisos_eb;
CREATE POLICY "Militares veem os avisos" ON public.avisos_eb FOR SELECT TO authenticated
  USING (tipo = 'aviso');
DROP POLICY "Admins publicam avisos" ON public.avisos_eb;
CREATE POLICY "Admins publicam avisos" ON public.avisos_eb FOR INSERT TO authenticated
  WITH CHECK (tipo = 'aviso' AND public.can_post_avisos(auth.uid())
    AND autor_nick = (SELECT p.nick FROM public.profiles p WHERE p.id = auth.uid()));