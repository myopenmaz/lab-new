-- CBC LAB: atomic academic progress persistence and strict student row ownership.
-- Additive migration; preserves the seeded curriculum catalog and existing state.
ALTER TABLE public.student_curriculum_enrollments
  ADD COLUMN IF NOT EXISTS revision bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS language_track text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid='public.student_curriculum_enrollments'::regclass
      AND conname='student_curriculum_language_track_check'
  ) THEN
    ALTER TABLE public.student_curriculum_enrollments
      ADD CONSTRAINT student_curriculum_language_track_check
      CHECK(language_track IS NULL OR language_track IN ('german','english'));
  END IF;
END $$;

DROP POLICY IF EXISTS state_owner_insert ON public.student_course_state;
CREATE POLICY state_owner_insert ON public.student_course_state
FOR INSERT TO authenticated WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.students s
    JOIN public.student_curriculum_enrollments e ON e.student_id=s.id
    JOIN public.curriculum_courses c
      ON c.id=student_course_state.curriculum_course_id
     AND c.version_id=e.version_id
    WHERE s.id=student_course_state.student_id
      AND s.auth_user_id=(SELECT auth.uid())
      AND s.active
  )
);

DROP POLICY IF EXISTS state_owner_update ON public.student_course_state;
CREATE POLICY state_owner_update ON public.student_course_state
FOR UPDATE TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.students s
    WHERE s.id=student_course_state.student_id
      AND s.auth_user_id=(SELECT auth.uid())
      AND s.active
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.students s
    JOIN public.student_curriculum_enrollments e ON e.student_id=s.id
    JOIN public.curriculum_courses c
      ON c.id=student_course_state.curriculum_course_id
     AND c.version_id=e.version_id
    WHERE s.id=student_course_state.student_id
      AND s.auth_user_id=(SELECT auth.uid())
      AND s.active
  )
);

CREATE OR REPLACE FUNCTION public.cbc_save_academic_progress(
  p_student_id uuid,
  p_version_id uuid,
  p_course_id uuid,
  p_status text,
  p_language_track text,
  p_update_track boolean,
  p_expected_revision bigint
) RETURNS TABLE(new_revision bigint)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path=public,pg_temp
AS $$
DECLARE
  v_revision bigint;
BEGIN
  IF p_expected_revision IS NULL OR p_expected_revision < 0 THEN
    RAISE EXCEPTION 'invalid_expected_revision' USING ERRCODE='22023';
  END IF;
  IF p_course_id IS NULL AND NOT p_update_track THEN
    RAISE EXCEPTION 'empty_progress_update' USING ERRCODE='22023';
  END IF;
  IF p_status IS NOT NULL AND p_status NOT IN ('completed','current') THEN
    RAISE EXCEPTION 'invalid_course_status' USING ERRCODE='22023';
  END IF;
  IF p_update_track AND p_language_track IS NOT NULL AND p_language_track NOT IN ('german','english') THEN
    RAISE EXCEPTION 'invalid_language_track' USING ERRCODE='22023';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.curriculum_versions
    WHERE id=p_version_id AND active
  ) THEN
    RAISE EXCEPTION 'inactive_curriculum_version' USING ERRCODE='23503';
  END IF;
  IF p_course_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.curriculum_courses
    WHERE id=p_course_id AND version_id=p_version_id
  ) THEN
    RAISE EXCEPTION 'course_not_in_curriculum' USING ERRCODE='23503';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(p_student_id::text,0));
  INSERT INTO public.student_curriculum_enrollments(student_id,version_id)
  VALUES(p_student_id,p_version_id)
  ON CONFLICT(student_id) DO NOTHING;

  SELECT revision INTO v_revision
  FROM public.student_curriculum_enrollments
  WHERE student_id=p_student_id AND version_id=p_version_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'curriculum_version_conflict' USING ERRCODE='40001';
  END IF;
  IF v_revision<>p_expected_revision THEN
    RAISE EXCEPTION 'academic_revision_conflict' USING ERRCODE='40001';
  END IF;

  IF p_course_id IS NOT NULL THEN
    IF p_status IS NULL THEN
      DELETE FROM public.student_course_state
      WHERE student_id=p_student_id AND curriculum_course_id=p_course_id;
    ELSE
      INSERT INTO public.student_course_state(student_id,curriculum_course_id,status,updated_at)
      VALUES(p_student_id,p_course_id,p_status,now())
      ON CONFLICT(student_id,curriculum_course_id) DO UPDATE
      SET status=EXCLUDED.status,updated_at=EXCLUDED.updated_at;
    END IF;
  END IF;

  UPDATE public.student_curriculum_enrollments
  SET revision=revision+1,
      language_track=CASE WHEN p_update_track THEN p_language_track ELSE language_track END,
      updated_at=now()
  WHERE student_id=p_student_id
  RETURNING revision INTO v_revision;
  RETURN QUERY SELECT v_revision;
END $$;

REVOKE ALL ON FUNCTION public.cbc_save_academic_progress(uuid,uuid,uuid,text,text,boolean,bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.cbc_save_academic_progress(uuid,uuid,uuid,text,text,boolean,bigint) TO service_role;
