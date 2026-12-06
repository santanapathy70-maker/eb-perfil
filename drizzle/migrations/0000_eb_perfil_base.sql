CREATE TYPE public.app_role AS ENUM ('instructor');

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  nick text NOT NULL,
  rank text NOT NULL DEFAULT 'Recruta',
  rank_since timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX profiles_nick_lower_idx ON public.profiles (lower(nick));
GRANT SELECT ON public.profiles TO authenticated;
GRANT UPDATE (nick) ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Militares veem todas as fichas" ON public.profiles FOR SELECT TO authenticated USING (true);
CREATE POLICY "Militar altera a propria ficha" ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  UNIQUE (user_id, role)
);
GRANT SELECT, INSERT, DELETE ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;

CREATE POLICY "Militares veem os papeis" ON public.user_roles FOR SELECT TO authenticated USING (true);
CREATE POLICY "Instrutores dao papeis" ON public.user_roles FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'instructor'));
CREATE POLICY "Instrutores tiram papeis de outros" ON public.user_roles FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'instructor') AND user_id <> auth.uid());

CREATE TABLE public.trainings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  location text NOT NULL DEFAULT '',
  starts_at timestamptz NOT NULL,
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX trainings_starts_at_idx ON public.trainings (starts_at);
CREATE INDEX trainings_created_by_idx ON public.trainings (created_by);
GRANT SELECT, INSERT, DELETE ON public.trainings TO authenticated;
GRANT ALL ON public.trainings TO service_role;
ALTER TABLE public.trainings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Militares veem treinos" ON public.trainings FOR SELECT TO authenticated USING (true);
CREATE POLICY "Instrutores criam treinos" ON public.trainings FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'instructor') AND created_by = auth.uid());
CREATE POLICY "Instrutores apagam treinos" ON public.trainings FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'instructor'));

CREATE TABLE public.training_attendance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  training_id uuid NOT NULL REFERENCES public.trainings(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (training_id, user_id)
);
CREATE INDEX training_attendance_user_idx ON public.training_attendance (user_id);
GRANT SELECT, INSERT, DELETE ON public.training_attendance TO authenticated;
GRANT ALL ON public.training_attendance TO service_role;
ALTER TABLE public.training_attendance ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Militares veem presencas" ON public.training_attendance FOR SELECT TO authenticated USING (true);
CREATE POLICY "Militar confirma a propria presenca" ON public.training_attendance FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "Militar cancela a propria presenca" ON public.training_attendance FOR DELETE TO authenticated USING (user_id = auth.uid());

CREATE TABLE public.promotions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_nick text NOT NULL,
  player_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  old_rank text,
  new_rank text NOT NULL,
  reason text NOT NULL,
  proof_path text NOT NULL,
  instructor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX promotions_player_id_idx ON public.promotions (player_id);
CREATE INDEX promotions_instructor_id_idx ON public.promotions (instructor_id);
CREATE INDEX promotions_created_at_idx ON public.promotions (created_at DESC);
GRANT SELECT, INSERT ON public.promotions TO authenticated;
GRANT ALL ON public.promotions TO service_role;
ALTER TABLE public.promotions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Militares veem o registro de acoes" ON public.promotions FOR SELECT TO authenticated USING (true);
CREATE POLICY "Instrutores registram promocoes" ON public.promotions FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'instructor') AND instructor_id = auth.uid());

CREATE OR REPLACE FUNCTION public.apply_promotion()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE target public.profiles%ROWTYPE;
BEGIN
  NEW.player_nick := btrim(NEW.player_nick);
  SELECT * INTO target FROM public.profiles WHERE lower(nick) = lower(NEW.player_nick);
  IF FOUND THEN
    NEW.player_id := target.id;
    NEW.old_rank := target.rank;
    UPDATE public.profiles SET rank = NEW.new_rank, rank_since = now() WHERE id = target.id;
  ELSE
    NEW.player_id := NULL;
    NEW.old_rank := NULL;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER promotions_apply BEFORE INSERT ON public.promotions FOR EACH ROW EXECUTE FUNCTION public.apply_promotion();

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE wanted text;
BEGIN
  wanted := NULLIF(btrim(COALESCE(NEW.raw_user_meta_data->>'nick', '')), '');
  IF wanted IS NULL THEN wanted := split_part(NEW.email, '@', 1); END IF;
  IF EXISTS (SELECT 1 FROM public.profiles WHERE lower(nick) = lower(wanted)) THEN
    wanted := wanted || '_' || substr(NEW.id::text, 1, 4);
  END IF;
  INSERT INTO public.profiles (id, nick) VALUES (NEW.id, wanted);
  IF NOT EXISTS (SELECT 1 FROM public.user_roles) THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'instructor');
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE POLICY "Militares veem as provas" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'provas');
CREATE POLICY "Instrutores enviam provas" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'provas' AND public.has_role(auth.uid(), 'instructor'));