-- Lightweight aggregate search telemetry, without student identifiers.
CREATE TABLE public.search_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 kind text NOT NULL CHECK(kind IN ('query','click')),
 query text CHECK(query IS NULL OR char_length(query)<=120),
 result_count smallint CHECK(result_count IS NULL OR result_count>=0),
 result_type text CHECK(result_type IS NULL OR result_type IN ('course','topic','material','creator')),
 result_id uuid,
 filters jsonb NOT NULL DEFAULT '{}'::jsonb,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX search_events_created_idx ON public.search_events(created_at DESC);
CREATE INDEX search_events_zero_idx ON public.search_events(query,created_at DESC) WHERE kind='query' AND result_count=0;
ALTER TABLE public.search_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.search_events FROM PUBLIC,anon,authenticated;
-- Service-role access only. Search is available to students through CBC's authorized server routes.
-- Optional trigram indexes if pg_trgm is already installed. The service remains functional without it.
DO $$
DECLARE extension_schema text;
BEGIN
 SELECT n.nspname INTO extension_schema FROM pg_extension e JOIN pg_namespace n ON n.oid=e.extnamespace WHERE e.extname='pg_trgm';
 IF extension_schema IS NOT NULL THEN
   EXECUTE format('CREATE INDEX courses_name_trgm_idx ON public.courses USING gin (name %I.gin_trgm_ops)',extension_schema);
   EXECUTE format('CREATE INDEX topics_name_trgm_idx ON public.course_topics USING gin (name %I.gin_trgm_ops)',extension_schema);
   EXECUTE format('CREATE INDEX resources_title_trgm_idx ON public.resources USING gin (original_filename %I.gin_trgm_ops)',extension_schema);
   EXECUTE format('CREATE INDEX resources_chapter_trgm_idx ON public.resources USING gin (chapter %I.gin_trgm_ops)',extension_schema);
   EXECUTE format('CREATE INDEX resources_creator_trgm_idx ON public.resources USING gin (contributor_name %I.gin_trgm_ops)',extension_schema);
 END IF;
END$$;
