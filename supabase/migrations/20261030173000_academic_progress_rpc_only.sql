-- Force every academic progress mutation through the revisioned server RPC.
REVOKE INSERT ON public.student_curriculum_enrollments FROM authenticated;
REVOKE INSERT,UPDATE,DELETE ON public.student_course_state FROM authenticated;
GRANT SELECT ON public.student_curriculum_enrollments,public.student_course_state TO authenticated;
GRANT SELECT,INSERT,UPDATE ON public.student_curriculum_enrollments TO service_role;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.student_course_state TO service_role;
