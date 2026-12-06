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
  -- Only accounts connected through Roblox can become the first instructor.
  IF NEW.email LIKE 'roblox-%@ebperfil.local'
     AND NOT EXISTS (SELECT 1 FROM public.user_roles) THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'instructor');
  END IF;
  RETURN NEW;
END $$;

INSERT INTO public.user_roles (user_id, role)
SELECT p.id, 'instructor'::public.app_role
FROM public.profiles p
WHERE p.roblox_id IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM public.user_roles)
ORDER BY p.created_at
LIMIT 1;