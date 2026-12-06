-- ===== profiles =====
ALTER TABLE public.profiles
  ADD COLUMN war_name text,
  ADD COLUMN coins integer NOT NULL DEFAULT 0,
  ADD COLUMN last_daily_claim timestamptz,
  ADD COLUMN spins integer NOT NULL DEFAULT 0,
  ADD COLUMN equipped_frame text,
  ADD COLUMN equipped_tag text,
  ADD COLUMN cdp_cleared boolean NOT NULL DEFAULT false,
  ADD COLUMN banned boolean NOT NULL DEFAULT false;

CREATE FUNCTION public.reset_cdp_on_rank_change() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.rank IS DISTINCT FROM OLD.rank THEN NEW.cdp_cleared := false; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER profiles_reset_cdp BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.reset_cdp_on_rank_change();

-- ===== roles =====
CREATE FUNCTION public.is_admin(_user_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role::text IN ('admin','owner'))
$$;
REVOKE EXECUTE ON FUNCTION public.is_admin(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin(uuid) TO authenticated, service_role;

CREATE FUNCTION public.is_owner(_user_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role::text = 'owner')
$$;
REVOKE EXECUTE ON FUNCTION public.is_owner(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_owner(uuid) TO authenticated, service_role;

DROP POLICY "Instrutores dao papeis" ON public.user_roles;
DROP POLICY "Instrutores tiram papeis de outros" ON public.user_roles;
CREATE POLICY "Instrutores dao instrutor e dona da admin" ON public.user_roles FOR INSERT TO authenticated
  WITH CHECK (
    (role::text = 'instructor' AND public.has_role(auth.uid(), 'instructor'))
    OR (role::text = 'admin' AND public.is_owner(auth.uid()))
  );
CREATE POLICY "Instrutores tiram instrutor e dona tira admin" ON public.user_roles FOR DELETE TO authenticated
  USING (
    user_id <> auth.uid() AND (
      (role::text = 'instructor' AND public.has_role(auth.uid(), 'instructor'))
      OR (role::text = 'admin' AND public.is_owner(auth.uid()))
    )
  );

INSERT INTO public.user_roles (user_id, role)
SELECT id, 'owner'::public.app_role FROM public.profiles WHERE lower(nick) = 'rip_zio850'
ON CONFLICT DO NOTHING;

-- ===== rank helpers =====
CREATE FUNCTION public.rank_list() RETURNS text[] LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT ARRAY['Recruta','Soldado','Cabo','3º Sargento','2º Sargento','1º Sargento','Subtenente',
    'Aluno','Cadete','Aspirante a Oficial','2º Tenente','1º Tenente','Capitão','Major','Tenente-Coronel',
    'Coronel','General de Brigada','General de Divisão','General de Exército','Marechal','Comandante Supremo']::text[]
$$;
CREATE FUNCTION public.rank_position(_rank text) RETURNS integer LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT COALESCE(array_position(public.rank_list(), _rank), 0)
$$;
CREATE FUNCTION public.discounted(_price integer, _pct integer) RETURNS integer LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT round(_price * (100 - _pct) / 100.0)::integer
$$;

-- ===== settings =====
CREATE TABLE public.app_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  coin_discount integer NOT NULL DEFAULT 0 CHECK (coin_discount BETWEEN 0 AND 90),
  vip_discount integer NOT NULL DEFAULT 0 CHECK (vip_discount BETWEEN 0 AND 90)
);
GRANT SELECT ON public.app_settings TO authenticated;
GRANT ALL ON public.app_settings TO service_role;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Militares veem descontos" ON public.app_settings FOR SELECT TO authenticated USING (true);
INSERT INTO public.app_settings DEFAULT VALUES;

-- ===== coin shop =====
CREATE TABLE public.shop_items (
  id text PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('frame','tag')),
  name text NOT NULL,
  price integer NOT NULL CHECK (price > 0),
  sort integer NOT NULL DEFAULT 0
);
GRANT SELECT ON public.shop_items TO authenticated;
GRANT ALL ON public.shop_items TO service_role;
ALTER TABLE public.shop_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Militares veem a loja" ON public.shop_items FOR SELECT TO authenticated USING (true);
INSERT INTO public.shop_items (id, kind, name, price, sort) VALUES
  ('frame_ferro','frame','Recruta de Ferro',80,1),
  ('frame_camuflagem','frame','Camuflagem Tática',120,2),
  ('frame_aco','frame','Aço Blindado',160,3),
  ('frame_ouro','frame','Ouro Imperial',240,4),
  ('frame_fogo','frame','Fogo de Combate',320,5),
  ('frame_aura','frame','Aura Suprema',400,6),
  ('tag_veterano','tag','Veterano',100,1),
  ('tag_atirador','tag','Atirador de Elite',140,2),
  ('tag_estrategista','tag','Estrategista',180,3),
  ('tag_lenda','tag','Lenda do EB',280,4),
  ('tag_elite','tag','Elite Imperial',360,5);

CREATE TABLE public.user_items (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  item_id text NOT NULL REFERENCES public.shop_items(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, item_id)
);
CREATE INDEX user_items_item_id_idx ON public.user_items (item_id);
GRANT SELECT ON public.user_items TO authenticated;
GRANT ALL ON public.user_items TO service_role;
ALTER TABLE public.user_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Militar ve os proprios itens" ON public.user_items FOR SELECT TO authenticated USING (user_id = auth.uid());

-- ===== VIP shop =====
CREATE TABLE public.vip_products (
  id text PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('skip_cdp','rank_up','division','spins')),
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  price_cents integer NOT NULL CHECK (price_cents > 0),
  spins integer NOT NULL DEFAULT 0,
  sort integer NOT NULL DEFAULT 0
);
GRANT SELECT ON public.vip_products TO authenticated;
GRANT ALL ON public.vip_products TO service_role;
ALTER TABLE public.vip_products ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Militares veem a loja vip" ON public.vip_products FOR SELECT TO authenticated USING (true);
INSERT INTO public.vip_products (id, kind, name, description, price_cents, spins, sort) VALUES
  ('skip_cdp','skip_cdp','Pular CDP','Zera o tempo de espera da sua patente atual.',500,0,1),
  ('rank_up','rank_up','Patente','Sobe para a patente seguinte à sua (até General de Exército).',1000,0,2),
  ('division','division','Divisão','Entre na divisão que você escolher.',800,0,3),
  ('spin_1','spins','1 giro na Roleta','Um giro na Roleta da Sorte Militar.',200,1,4),
  ('spin_3','spins','3 giros na Roleta','Três giros na Roleta da Sorte Militar.',500,3,5);

CREATE TABLE public.roulette_prizes (
  rank text PRIMARY KEY,
  tier text NOT NULL,
  weight integer NOT NULL CHECK (weight > 0)
);
GRANT SELECT ON public.roulette_prizes TO authenticated;
GRANT ALL ON public.roulette_prizes TO service_role;
ALTER TABLE public.roulette_prizes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Militares veem as chances" ON public.roulette_prizes FOR SELECT TO authenticated USING (true);
-- weights add up to 100000: 85 / 12 / 2.9 / 0.1 percent
INSERT INTO public.roulette_prizes (rank, tier, weight) VALUES
  ('Recruta','Patentes baixas',40000),('Soldado','Patentes baixas',30000),('Cabo','Patentes baixas',15000),
  ('3º Sargento','Sargentos',7000),('2º Sargento','Sargentos',3500),('1º Sargento','Sargentos',1500),
  ('2º Tenente','Tenentes e Capitão',1700),('1º Tenente','Tenentes e Capitão',900),('Capitão','Tenentes e Capitão',300),
  ('Major','Oficiais superiores e Generais',50),('Tenente-Coronel','Oficiais superiores e Generais',25),
  ('Coronel','Oficiais superiores e Generais',13),('General de Brigada','Oficiais superiores e Generais',7),
  ('General de Divisão','Oficiais superiores e Generais',4),('General de Exército','Oficiais superiores e Generais',1);

CREATE TABLE public.pix_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  product_id text NOT NULL REFERENCES public.vip_products(id),
  product_name text NOT NULL,
  division text,
  amount_cents integer NOT NULL,
  discount_pct integer NOT NULL DEFAULT 0,
  proof_path text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz,
  decided_by uuid
);
CREATE INDEX pix_orders_user_id_idx ON public.pix_orders (user_id);
CREATE INDEX pix_orders_status_idx ON public.pix_orders (status, created_at);
CREATE INDEX pix_orders_product_id_idx ON public.pix_orders (product_id);
GRANT SELECT ON public.pix_orders TO authenticated;
GRANT ALL ON public.pix_orders TO service_role;
ALTER TABLE public.pix_orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Militar ve os proprios pedidos e admins veem todos" ON public.pix_orders FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin(auth.uid()));

CREATE TABLE public.bank_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('income','withdrawal')),
  amount_cents integer NOT NULL CHECK (amount_cents > 0),
  order_id uuid REFERENCES public.pix_orders(id) ON DELETE SET NULL,
  note text NOT NULL DEFAULT '',
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX bank_ledger_order_id_idx ON public.bank_ledger (order_id);
CREATE INDEX bank_ledger_created_at_idx ON public.bank_ledger (created_at);
GRANT SELECT ON public.bank_ledger TO authenticated;
GRANT ALL ON public.bank_ledger TO service_role;
ALTER TABLE public.bank_ledger ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins veem o cofre" ON public.bank_ledger FOR SELECT TO authenticated USING (public.is_admin(auth.uid()));

CREATE TABLE public.roulette_spins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  rank text NOT NULL,
  applied boolean NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX roulette_spins_user_id_idx ON public.roulette_spins (user_id, created_at);
GRANT SELECT ON public.roulette_spins TO authenticated;
GRANT ALL ON public.roulette_spins TO service_role;
ALTER TABLE public.roulette_spins ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Militar ve os proprios giros e admins veem todos" ON public.roulette_spins FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin(auth.uid()));

-- ===== promo codes =====
CREATE TABLE public.promo_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE CHECK (code = upper(btrim(code)) AND char_length(code) BETWEEN 3 AND 24),
  reward_kind text NOT NULL CHECK (reward_kind IN ('coins','cdp')),
  coins integer NOT NULL DEFAULT 0 CHECK (coins BETWEEN 0 AND 100000),
  max_uses integer NOT NULL CHECK (max_uses > 0),
  uses integer NOT NULL DEFAULT 0,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (reward_kind = 'cdp' OR coins > 0)
);
GRANT SELECT, INSERT, DELETE ON public.promo_codes TO authenticated;
GRANT ALL ON public.promo_codes TO service_role;
ALTER TABLE public.promo_codes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins veem codigos" ON public.promo_codes FOR SELECT TO authenticated USING (public.is_admin(auth.uid()));
CREATE POLICY "Admins criam codigos" ON public.promo_codes FOR INSERT TO authenticated
  WITH CHECK (public.is_admin(auth.uid()) AND created_by = auth.uid() AND uses = 0);
CREATE POLICY "Admins excluem codigos" ON public.promo_codes FOR DELETE TO authenticated USING (public.is_admin(auth.uid()));

CREATE TABLE public.promo_redemptions (
  code_id uuid NOT NULL REFERENCES public.promo_codes(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (code_id, user_id)
);
CREATE INDEX promo_redemptions_user_id_idx ON public.promo_redemptions (user_id);
GRANT SELECT ON public.promo_redemptions TO authenticated;
GRANT ALL ON public.promo_redemptions TO service_role;
ALTER TABLE public.promo_redemptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Militar ve os proprios resgates" ON public.promo_redemptions FOR SELECT TO authenticated USING (user_id = auth.uid());

-- ===== receipts storage =====
CREATE POLICY "Militar envia o proprio comprovante" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'comprovantes' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "Militar ve o proprio comprovante e admins veem todos" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'comprovantes' AND ((storage.foldername(name))[1] = auth.uid()::text OR public.is_admin(auth.uid())));

-- ===== actions =====
CREATE FUNCTION public.current_member() RETURNS public.profiles
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p public.profiles;
BEGIN
  SELECT * INTO p FROM public.profiles WHERE id = auth.uid() FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Sessão expirada. Entre novamente.'; END IF;
  IF p.banned THEN RAISE EXCEPTION 'Sua conta está banida.'; END IF;
  RETURN p;
END $$;

CREATE FUNCTION public.require_admin() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Apenas admins podem fazer isso.';
  END IF;
END $$;

CREATE FUNCTION public.set_war_name(_name text DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p public.profiles; v text := NULLIF(btrim(COALESCE(_name, '')), '');
BEGIN
  p := public.current_member();
  IF v IS NOT NULL AND char_length(v) NOT BETWEEN 2 AND 24 THEN
    RAISE EXCEPTION 'O nome de exibição deve ter de 2 a 24 caracteres.';
  END IF;
  UPDATE public.profiles SET war_name = v WHERE id = p.id;
END $$;

CREATE FUNCTION public.claim_daily() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p public.profiles; total integer;
BEGIN
  p := public.current_member();
  IF p.last_daily_claim IS NOT NULL AND p.last_daily_claim > now() - interval '24 hours' THEN
    RAISE EXCEPTION 'Você já resgatou as moedas de hoje. Volte em 24h.';
  END IF;
  UPDATE public.profiles SET coins = coins + 40, last_daily_claim = now() WHERE id = p.id RETURNING coins INTO total;
  RETURN total;
END $$;

CREATE FUNCTION public.buy_item(_item text) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p public.profiles; item public.shop_items; cost integer; total integer;
BEGIN
  p := public.current_member();
  SELECT * INTO item FROM public.shop_items WHERE id = _item;
  IF NOT FOUND THEN RAISE EXCEPTION 'Item não encontrado.'; END IF;
  IF EXISTS (SELECT 1 FROM public.user_items WHERE user_id = p.id AND item_id = item.id) THEN
    RAISE EXCEPTION 'Você já tem este item.';
  END IF;
  SELECT public.discounted(item.price, coin_discount) INTO cost FROM public.app_settings;
  IF p.coins < cost THEN RAISE EXCEPTION 'Moedas insuficientes.'; END IF;
  INSERT INTO public.user_items (user_id, item_id) VALUES (p.id, item.id);
  UPDATE public.profiles SET coins = coins - cost WHERE id = p.id RETURNING coins INTO total;
  RETURN total;
END $$;

CREATE FUNCTION public.equip_item(_kind text, _item text DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p public.profiles;
BEGIN
  p := public.current_member();
  IF _kind NOT IN ('frame','tag') THEN RAISE EXCEPTION 'Tipo de item inválido.'; END IF;
  IF _item IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.user_items ui JOIN public.shop_items si ON si.id = ui.item_id
    WHERE ui.user_id = p.id AND ui.item_id = _item AND si.kind = _kind
  ) THEN RAISE EXCEPTION 'Você não tem este item.'; END IF;
  IF _kind = 'frame' THEN UPDATE public.profiles SET equipped_frame = _item WHERE id = p.id;
  ELSE UPDATE public.profiles SET equipped_tag = _item WHERE id = p.id; END IF;
END $$;

CREATE FUNCTION public.redeem_code(_code text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p public.profiles; c public.promo_codes;
BEGIN
  p := public.current_member();
  SELECT * INTO c FROM public.promo_codes WHERE code = upper(btrim(COALESCE(_code, ''))) FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Código inválido.'; END IF;
  IF EXISTS (SELECT 1 FROM public.promo_redemptions WHERE code_id = c.id AND user_id = p.id) THEN
    RAISE EXCEPTION 'Você já usou este código.';
  END IF;
  IF c.uses >= c.max_uses THEN RAISE EXCEPTION 'Este código já esgotou.'; END IF;
  INSERT INTO public.promo_redemptions (code_id, user_id) VALUES (c.id, p.id);
  UPDATE public.promo_codes SET uses = uses + 1 WHERE id = c.id;
  IF c.reward_kind = 'coins' THEN
    UPDATE public.profiles SET coins = coins + c.coins WHERE id = p.id;
  ELSE
    UPDATE public.profiles SET cdp_cleared = true WHERE id = p.id;
  END IF;
  RETURN jsonb_build_object('kind', c.reward_kind, 'coins', c.coins);
END $$;

CREATE FUNCTION public.create_pix_order(_product text, _proof_path text, _division text DEFAULT NULL) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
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
    IF _division IS NULL OR _division NOT IN ('PE','BOPE','CIE','BAC','PQD','CIGS','AMAN','BPEB','AVEX') THEN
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

CREATE FUNCTION public.approve_pix_order(_order uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE o public.pix_orders; prod public.vip_products; buyer public.profiles; next_rank text;
BEGIN
  PERFORM public.require_admin();
  SELECT * INTO o FROM public.pix_orders WHERE id = _order FOR UPDATE;
  IF NOT FOUND OR o.status <> 'pending' THEN RAISE EXCEPTION 'Este pedido não está mais pendente.'; END IF;
  SELECT * INTO prod FROM public.vip_products WHERE id = o.product_id;
  SELECT * INTO buyer FROM public.profiles WHERE id = o.user_id FOR UPDATE;
  IF prod.kind = 'skip_cdp' THEN
    UPDATE public.profiles SET cdp_cleared = true WHERE id = buyer.id;
  ELSIF prod.kind = 'spins' THEN
    UPDATE public.profiles SET spins = spins + prod.spins WHERE id = buyer.id;
  ELSIF prod.kind = 'rank_up' THEN
    IF public.rank_position(buyer.rank) >= public.rank_position('General de Exército') THEN
      RAISE EXCEPTION 'Este militar já tem a patente mais alta que a loja oferece. Recuse o pedido.';
    END IF;
    next_rank := (public.rank_list())[public.rank_position(buyer.rank) + 1];
    INSERT INTO public.promotions (kind, player_nick, new_rank, reason, proof_path, instructor_id)
    VALUES ('promotion', buyer.nick, next_rank, 'Compra na Loja VIP', 'loja', auth.uid());
  ELSIF prod.kind = 'division' THEN
    INSERT INTO public.promotions (kind, player_nick, new_rank, new_division, reason, proof_path, instructor_id)
    VALUES ('division', buyer.nick, '', o.division, 'Compra na Loja VIP', 'loja', auth.uid());
  END IF;
  UPDATE public.pix_orders SET status = 'approved', decided_at = now(), decided_by = auth.uid() WHERE id = o.id;
  INSERT INTO public.bank_ledger (kind, amount_cents, order_id, note, created_by)
  VALUES ('income', o.amount_cents, o.id, o.product_name || ' — ' || buyer.nick, auth.uid());
END $$;

CREATE FUNCTION public.reject_pix_order(_order uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.require_admin();
  UPDATE public.pix_orders SET status = 'rejected', decided_at = now(), decided_by = auth.uid()
  WHERE id = _order AND status = 'pending';
  IF NOT FOUND THEN RAISE EXCEPTION 'Este pedido não está mais pendente.'; END IF;
END $$;

CREATE FUNCTION public.register_withdrawal(_amount_cents integer, _note text DEFAULT '') RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE balance integer;
BEGIN
  PERFORM public.require_admin();
  PERFORM pg_advisory_xact_lock(739314350);
  SELECT COALESCE(SUM(CASE WHEN kind = 'income' THEN amount_cents ELSE -amount_cents END), 0)
    INTO balance FROM public.bank_ledger;
  IF _amount_cents IS NULL OR _amount_cents <= 0 THEN RAISE EXCEPTION 'Informe um valor maior que zero.'; END IF;
  IF _amount_cents > balance THEN RAISE EXCEPTION 'O valor é maior que o saldo do cofre.'; END IF;
  INSERT INTO public.bank_ledger (kind, amount_cents, note, created_by)
  VALUES ('withdrawal', _amount_cents, left(btrim(COALESCE(_note, '')), 200), auth.uid());
END $$;

CREATE FUNCTION public.spin_roulette() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p public.profiles; prize record; total integer; roll integer; acc integer := 0; won text; applied boolean;
BEGIN
  p := public.current_member();
  IF p.spins < 1 THEN RAISE EXCEPTION 'Você não tem giros. Compre na Loja VIP.'; END IF;
  SELECT SUM(weight) INTO total FROM public.roulette_prizes;
  roll := floor(random() * total)::integer;
  FOR prize IN SELECT rank, weight FROM public.roulette_prizes ORDER BY weight DESC, rank LOOP
    acc := acc + prize.weight;
    won := prize.rank;
    EXIT WHEN roll < acc;
  END LOOP;
  applied := public.rank_position(won) > public.rank_position(p.rank);
  UPDATE public.profiles SET spins = spins - 1 WHERE id = p.id;
  IF applied THEN
    INSERT INTO public.promotions (kind, player_nick, new_rank, reason, proof_path, instructor_id)
    VALUES ('promotion', p.nick, won, 'Roleta da Sorte Militar', 'loja', p.id);
  END IF;
  INSERT INTO public.roulette_spins (user_id, rank, applied) VALUES (p.id, won, applied);
  RETURN jsonb_build_object('rank', won, 'applied', applied);
END $$;

CREATE FUNCTION public.admin_clear_cdp(_user uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.require_admin();
  UPDATE public.profiles SET cdp_cleared = true WHERE id = _user;
  IF NOT FOUND THEN RAISE EXCEPTION 'Militar não encontrado.'; END IF;
END $$;

CREATE FUNCTION public.admin_set_ban(_user uuid, _banned boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.require_admin();
  IF _user = auth.uid() THEN RAISE EXCEPTION 'Você não pode banir a si mesmo.'; END IF;
  IF _banned AND public.is_admin(_user) THEN RAISE EXCEPTION 'Admins não podem ser banidos.'; END IF;
  UPDATE public.profiles SET banned = _banned WHERE id = _user;
  IF NOT FOUND THEN RAISE EXCEPTION 'Militar não encontrado.'; END IF;
END $$;

CREATE FUNCTION public.set_discounts(_coin integer, _vip integer) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.require_admin();
  IF _coin NOT BETWEEN 0 AND 90 OR _vip NOT BETWEEN 0 AND 90 THEN
    RAISE EXCEPTION 'O desconto deve ficar entre 0 e 90 por cento.';
  END IF;
  UPDATE public.app_settings SET coin_discount = _coin, vip_discount = _vip WHERE id;
END $$;

REVOKE EXECUTE ON FUNCTION public.current_member(), public.require_admin(), public.reset_cdp_on_rank_change()
  FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION
  public.set_war_name(text), public.claim_daily(), public.buy_item(text), public.equip_item(text, text),
  public.redeem_code(text), public.create_pix_order(text, text, text), public.approve_pix_order(uuid),
  public.reject_pix_order(uuid), public.register_withdrawal(integer, text), public.spin_roulette(),
  public.admin_clear_cdp(uuid), public.admin_set_ban(uuid, boolean), public.set_discounts(integer, integer)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION
  public.set_war_name(text), public.claim_daily(), public.buy_item(text), public.equip_item(text, text),
  public.redeem_code(text), public.create_pix_order(text, text, text), public.approve_pix_order(uuid),
  public.reject_pix_order(uuid), public.register_withdrawal(integer, text), public.spin_roulette(),
  public.admin_clear_cdp(uuid), public.admin_set_ban(uuid, boolean), public.set_discounts(integer, integer)
  TO authenticated, service_role;