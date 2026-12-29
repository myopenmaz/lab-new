-- The CBC server uses the Supabase service role to read the shared plan and save student state.
-- Explicit table grants are required even when that role bypasses RLS.
GRANT SELECT ON TABLE public.curriculum_versions, public.course_relationships TO service_role;
GRANT SELECT, UPDATE ON TABLE public.curriculum_courses TO service_role;
GRANT SELECT, INSERT ON TABLE public.student_curriculum_enrollments TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.student_course_state TO service_role;
