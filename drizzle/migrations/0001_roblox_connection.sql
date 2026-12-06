ALTER TABLE public.profiles
  ADD COLUMN roblox_id bigint,
  ADD COLUMN display_name text,
  ADD COLUMN group_role text;
CREATE UNIQUE INDEX profiles_roblox_id_idx ON public.profiles (roblox_id) WHERE roblox_id IS NOT NULL;
REVOKE UPDATE (nick) ON public.profiles FROM authenticated;
DROP POLICY "Militar altera a propria ficha" ON public.profiles;