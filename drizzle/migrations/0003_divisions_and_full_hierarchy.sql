ALTER TABLE public.profiles
  ADD COLUMN division text
  CONSTRAINT profiles_division_known CHECK (division IN ('PE','BOPE','CIE','BAC','PQD','CIGS','AMAN','BPEB','AVEX'));
COMMENT ON COLUMN public.profiles.division IS 'Division code; NULL means none (Infantaria Geral).';

ALTER TABLE public.promotions
  ADD COLUMN kind text NOT NULL DEFAULT 'promotion'
    CONSTRAINT promotions_kind_known CHECK (kind IN ('promotion','division')),
  ADD COLUMN old_division text,
  ADD COLUMN new_division text
    CONSTRAINT promotions_new_division_known CHECK (new_division IN ('PE','BOPE','CIE','BAC','PQD','CIGS','AMAN','BPEB','AVEX'));
COMMENT ON COLUMN public.promotions.kind IS 'promotion = rank change; division = division entry or change (new_rank then holds the unchanged rank).';

CREATE OR REPLACE FUNCTION public.apply_promotion()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE target public.profiles%ROWTYPE;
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
    IF FOUND THEN
      NEW.player_id := target.id;
      NEW.old_rank := target.rank;
      UPDATE public.profiles SET rank = NEW.new_rank, rank_since = now() WHERE id = target.id;
    END IF;
  END IF;
  RETURN NEW;
END $$;

UPDATE public.profiles SET rank = 'Aspirante a Oficial' WHERE rank = 'Aspirante';
UPDATE public.promotions SET new_rank = 'Aspirante a Oficial' WHERE new_rank = 'Aspirante';
UPDATE public.promotions SET old_rank = 'Aspirante a Oficial' WHERE old_rank = 'Aspirante';
UPDATE public.profiles SET rank = 'Comandante Supremo', rank_since = now()
  WHERE group_role = 'Owner' AND rank <> 'Comandante Supremo';