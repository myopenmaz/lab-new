-- CBC M4: signup lifecycle, safe profile edits, controlled role assignment.
-- Additive. Deliberately no automatic Primary Admin promotion or initial user seed.
BEGIN;

CREATE FUNCTION cbc_private.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name)
  VALUES (
    NEW.id,
    coalesce(nullif(left(btrim(NEW.raw_user_meta_data ->> 'full_name'), 120), ''), 'طالب')
  );
  INSERT INTO public.member_roles (profile_id, role)
  VALUES (NEW.id, 'student');
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION cbc_private.handle_new_user() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER cbc_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION cbc_private.handle_new_user();

-- Only a user can update their own display name. Column privileges prevent
-- editing ids, timestamps and any future privileged profile columns.
GRANT UPDATE (display_name) ON public.profiles TO authenticated;
CREATE POLICY profiles_update_self ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid()))
  WITH CHECK (id = (SELECT auth.uid()));

CREATE FUNCTION cbc_private.assign_member_role(target_user uuid, new_role text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  actor uuid := auth.uid();
  actor_role text;
  existing_role text;
BEGIN
  IF actor IS NULL OR target_user IS NULL OR new_role IS NULL OR
     new_role NOT IN ('primary_admin', 'leader', 'co_leader', 'member', 'student')
  THEN
    RAISE EXCEPTION 'Invalid role request' USING ERRCODE = '42501';
  END IF;
  SELECT role INTO actor_role FROM public.member_roles
    WHERE profile_id = actor;
  IF actor_role NOT IN ('primary_admin', 'leader') OR actor_role IS NULL THEN
    RAISE EXCEPTION 'Not authorized to assign roles' USING ERRCODE = '42501';
  END IF;
  SELECT role INTO existing_role FROM public.member_roles
    WHERE profile_id = target_user FOR UPDATE;
  IF existing_role IS NULL THEN
    RAISE EXCEPTION 'Target must have a CBC profile' USING ERRCODE = '22023';
  END IF;
  IF existing_role = 'primary_admin' AND new_role <> 'primary_admin' THEN
    RAISE EXCEPTION 'Primary Admin cannot be demoted' USING ERRCODE = '42501';
  END IF;
  IF actor_role = 'leader' AND
     (existing_role IN ('primary_admin', 'leader', 'co_leader') OR
      new_role NOT IN ('student', 'member')) THEN
    RAISE EXCEPTION 'Leader cannot change protected roles' USING ERRCODE = '42501';
  END IF;
  IF existing_role = new_role THEN
    RETURN;
  END IF;
  UPDATE public.member_roles
  SET role = new_role, assigned_by = actor, assigned_at = now()
  WHERE profile_id = target_user;
END;
$$;
REVOKE ALL ON FUNCTION cbc_private.assign_member_role(uuid, text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION cbc_private.assign_member_role(uuid, text)
  TO authenticated;

COMMIT;
