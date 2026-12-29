CREATE TABLE public.resource_reports (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 reporter_student_id uuid REFERENCES public.students(id) ON DELETE CASCADE,
 reporter_member_id uuid REFERENCES public.admin_users(id) ON DELETE SET NULL,
 resource_id uuid REFERENCES public.resources(id) ON DELETE SET NULL,
 route text CHECK(route IS NULL OR char_length(route)<=240),
 reason text NOT NULL CHECK(reason IN ('pdf_unavailable','wrong_file','wrong_category','missing_pages','duplicate','incorrect_metadata','broken_page','other')),
 message text CHECK(message IS NULL OR char_length(message)<=1000),
 status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','reviewing','resolved')),
 assigned_to uuid REFERENCES public.admin_users(id) ON DELETE SET NULL,
 resolution_note text CHECK(resolution_note IS NULL OR char_length(resolution_note)<=1000),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 resolved_at timestamptz,
 CHECK(reporter_student_id IS NOT NULL OR reporter_member_id IS NOT NULL)
);
CREATE INDEX resource_reports_status_created_idx ON public.resource_reports(status,created_at DESC);
CREATE INDEX resource_reports_resource_idx ON public.resource_reports(resource_id,created_at DESC) WHERE resource_id IS NOT NULL;
CREATE INDEX resource_reports_student_idx ON public.resource_reports(reporter_student_id,created_at DESC) WHERE reporter_student_id IS NOT NULL;
CREATE UNIQUE INDEX resource_reports_one_active_issue_idx ON public.resource_reports(reporter_student_id,resource_id,reason) WHERE reporter_student_id IS NOT NULL AND resource_id IS NOT NULL AND status IN ('open','reviewing');
ALTER TABLE public.resource_reports ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.resource_reports FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT ON public.resource_reports TO authenticated;
-- Student JWTs can only create/view their own reports. Team uses server-side sessions and service role after role checks.
CREATE POLICY student_reports_read ON public.resource_reports FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM public.students s WHERE s.id=reporter_student_id AND s.auth_user_id=(SELECT auth.uid()) AND s.active));
CREATE POLICY student_reports_insert ON public.resource_reports FOR INSERT TO authenticated WITH CHECK(
 reporter_member_id IS NULL AND assigned_to IS NULL AND status='open' AND resolution_note IS NULL
 AND EXISTS(SELECT 1 FROM public.students s WHERE s.id=reporter_student_id AND s.auth_user_id=(SELECT auth.uid()) AND s.active)
 AND (resource_id IS NULL OR EXISTS(SELECT 1 FROM public.resources r JOIN public.courses c ON c.id=r.course_id WHERE r.id=resource_id AND r.published AND r.archived_at IS NULL AND c.published AND c.archived_at IS NULL))
);
