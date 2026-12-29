-- CBC M5: restricted content writes. No DELETE permission or policy.
BEGIN;

CREATE FUNCTION cbc_private.is_content_manager()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.member_roles mr
    WHERE mr.profile_id = (SELECT auth.uid())
      AND mr.role IN ('primary_admin', 'leader', 'co_leader')
  );
$$;
REVOKE ALL ON FUNCTION cbc_private.is_content_manager() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION cbc_private.is_content_manager() TO authenticated;

ALTER TABLE public.resources ADD CONSTRAINT youtube_https_url_check
  CHECK (youtube_url IS NULL OR
    youtube_url ~ '^https://www[.]youtube[.]com/watch[?]v=[A-Za-z0-9_-]{11}$');

GRANT INSERT, UPDATE ON public.courses, public.topics, public.creators,
  public.resources TO authenticated;
CREATE POLICY courses_insert ON public.courses FOR INSERT TO authenticated
  WITH CHECK ((SELECT cbc_private.is_content_manager())
    AND status = 'draft' AND created_by = (SELECT auth.uid()));
CREATE POLICY courses_update ON public.courses FOR UPDATE TO authenticated
  USING ((SELECT cbc_private.is_content_manager()))
  WITH CHECK ((SELECT cbc_private.is_content_manager()));
CREATE POLICY topics_insert ON public.topics FOR INSERT TO authenticated
  WITH CHECK ((SELECT cbc_private.is_content_manager()) AND status = 'draft');
CREATE POLICY topics_update ON public.topics FOR UPDATE TO authenticated
  USING ((SELECT cbc_private.is_content_manager()))
  WITH CHECK ((SELECT cbc_private.is_content_manager()));
CREATE POLICY creators_insert ON public.creators FOR INSERT TO authenticated
  WITH CHECK ((SELECT cbc_private.is_content_manager()));
CREATE POLICY creators_update ON public.creators FOR UPDATE TO authenticated
  USING ((SELECT cbc_private.is_content_manager()))
  WITH CHECK ((SELECT cbc_private.is_content_manager()));
CREATE POLICY resources_insert ON public.resources FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT cbc_private.is_team_member())
    AND status = 'draft'
    AND owner_id = (SELECT auth.uid()) AND uploader_id = (SELECT auth.uid())
  );
CREATE POLICY resources_update ON public.resources FOR UPDATE TO authenticated
  USING ((SELECT cbc_private.is_content_manager()) OR
    ((SELECT cbc_private.is_team_member()) AND owner_id = (SELECT auth.uid())))
  WITH CHECK ((SELECT cbc_private.is_content_manager()) OR
    ((SELECT cbc_private.is_team_member()) AND owner_id = (SELECT auth.uid())));

-- Privileged identity fields cannot be swapped via browser updates.
CREATE FUNCTION cbc_private.guard_resource_identity()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.uploader_id IS DISTINCT FROM OLD.uploader_id THEN
    RAISE EXCEPTION 'Resource uploader cannot change' USING ERRCODE = '42501';
  END IF;
  IF NEW.owner_id IS DISTINCT FROM OLD.owner_id AND
     NOT cbc_private.is_content_manager() THEN
    RAISE EXCEPTION 'Only a content manager may change owner' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION cbc_private.guard_resource_identity() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER cbc_resource_identity BEFORE UPDATE ON public.resources
  FOR EACH ROW EXECUTE FUNCTION cbc_private.guard_resource_identity();

-- A PDF cannot be published until a file has been verified by the R2 flow.
CREATE FUNCTION cbc_private.guard_resource_publication()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.status = 'published' AND NEW.resource_type <> 'youtube' AND
     NOT EXISTS (
       SELECT 1 FROM public.resource_files f
       WHERE f.resource_id = NEW.id AND f.upload_state = 'verified'
     ) THEN
    RAISE EXCEPTION 'A verified file is required for PDF publication'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION cbc_private.guard_resource_publication() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER cbc_resource_publication BEFORE INSERT OR UPDATE ON public.resources
  FOR EACH ROW EXECUTE FUNCTION cbc_private.guard_resource_publication();

-- Creator profiles are exposed only for actually visible published materials.
DROP POLICY creators_read ON public.creators;
CREATE POLICY creators_read ON public.creators FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.resources r
      WHERE r.creator_id = creators.id AND r.status = 'published'
        AND r.visibility = 'students'
    ) OR (SELECT cbc_private.is_team_member())
  );
COMMIT;
