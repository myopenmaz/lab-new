-- CBC M3 hardening: the existing event-trigger helper is not a client RPC.
-- Preserve its definition and any event-trigger attachment, if present.
BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = 'rls_auto_enable'
      AND p.prorettype = 'event_trigger'::regtype
      AND p.prosecdef
  ) THEN
    RAISE EXCEPTION 'Expected CBC baseline function not found; review manually';
  END IF;
END $$;

REVOKE EXECUTE ON FUNCTION public.rls_auto_enable()
  FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  IF has_function_privilege('anon', 'public.rls_auto_enable()', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.rls_auto_enable()', 'EXECUTE')
  THEN
    RAISE EXCEPTION 'Client role still has EXECUTE on event trigger helper';
  END IF;
END $$;

COMMIT;
