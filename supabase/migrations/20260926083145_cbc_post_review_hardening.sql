-- Post-review hardening for CBC sprint tables.
-- search_events is intentionally backend/service-role only; explicit deny keeps that intent visible to advisors.
CREATE POLICY search_events_no_client_access
ON public.search_events
FOR ALL
TO anon, authenticated
USING (false)
WITH CHECK (false);

CREATE INDEX resource_reports_reporter_member_idx
ON public.resource_reports(reporter_member_id, created_at DESC)
WHERE reporter_member_id IS NOT NULL;

CREATE INDEX resource_reports_assigned_to_idx
ON public.resource_reports(assigned_to, status, created_at DESC)
WHERE assigned_to IS NOT NULL;
