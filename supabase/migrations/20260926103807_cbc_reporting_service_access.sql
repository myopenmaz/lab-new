-- Both tables are intentionally private to server routes. The original
-- REVOKE from PUBLIC removed the service_role data grants as well.
GRANT SELECT, INSERT, UPDATE ON TABLE public.resource_reports TO service_role;
GRANT SELECT, INSERT ON TABLE public.search_events TO service_role;

-- Never make report queues or raw search events available to anonymous users.
REVOKE ALL ON TABLE public.resource_reports, public.search_events FROM anon;
REVOKE ALL ON TABLE public.search_events FROM authenticated;
