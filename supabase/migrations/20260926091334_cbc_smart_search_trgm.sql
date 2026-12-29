
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;

CREATE INDEX IF NOT EXISTS courses_name_trgm_idx
  ON public.courses USING gin (name extensions.gin_trgm_ops);
CREATE INDEX IF NOT EXISTS topics_name_trgm_idx
  ON public.course_topics USING gin (name extensions.gin_trgm_ops);
CREATE INDEX IF NOT EXISTS resources_title_trgm_idx
  ON public.resources USING gin (original_filename extensions.gin_trgm_ops);
CREATE INDEX IF NOT EXISTS resources_chapter_trgm_idx
  ON public.resources USING gin (chapter extensions.gin_trgm_ops);
CREATE INDEX IF NOT EXISTS resources_creator_trgm_idx
  ON public.resources USING gin (contributor_name extensions.gin_trgm_ops);

CREATE OR REPLACE FUNCTION public.cbc_search_suggestions(
  p_query text,
  p_limit integer DEFAULT 8
)
RETURNS TABLE(
  result_type text,
  result_id uuid,
  label text,
  secondary text,
  score real
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, extensions
AS $$
WITH q AS (
  SELECT nullif(btrim(p_query),'') AS term
),
course_hits AS (
  SELECT
    'course'::text AS result_type,
    c.id AS result_id,
    c.name AS label,
    coalesce(c.short_description,'') AS secondary,
    greatest(
      similarity(lower(c.name), lower(q.term)),
      CASE WHEN lower(c.name) LIKE lower(q.term)||'%' THEN 0.99 ELSE 0 END
    )::real AS score
  FROM public.courses c
  CROSS JOIN q
  WHERE q.term IS NOT NULL
    AND c.published
    AND c.archived_at IS NULL
    AND (
      similarity(lower(c.name), lower(q.term)) >= 0.18
      OR lower(c.name) LIKE '%'||lower(q.term)||'%'
    )
),
topic_hits AS (
  SELECT
    'topic'::text,
    t.id,
    t.name,
    c.name,
    greatest(
      similarity(lower(t.name), lower(q.term)),
      CASE WHEN lower(t.name) LIKE lower(q.term)||'%' THEN 0.98 ELSE 0 END
    )::real
  FROM public.course_topics t
  JOIN public.courses c ON c.id=t.course_id
  CROSS JOIN q
  WHERE q.term IS NOT NULL
    AND t.active
    AND c.published
    AND c.archived_at IS NULL
    AND (
      similarity(lower(t.name), lower(q.term)) >= 0.18
      OR lower(t.name) LIKE '%'||lower(q.term)||'%'
    )
),
material_hits AS (
  SELECT
    'material'::text,
    r.id,
    r.original_filename,
    concat_ws(' · ',nullif(r.chapter,''),c.name),
    greatest(
      similarity(lower(r.original_filename), lower(q.term)),
      similarity(lower(coalesce(r.chapter,'')), lower(q.term)),
      similarity(lower(coalesce(r.contributor_name,'')), lower(q.term)),
      CASE WHEN lower(r.original_filename) LIKE lower(q.term)||'%' THEN 0.97 ELSE 0 END
    )::real
  FROM public.resources r
  JOIN public.courses c ON c.id=r.course_id
  CROSS JOIN q
  WHERE q.term IS NOT NULL
    AND r.published
    AND r.archived_at IS NULL
    AND c.published
    AND c.archived_at IS NULL
    AND (
      similarity(lower(r.original_filename), lower(q.term)) >= 0.18
      OR similarity(lower(coalesce(r.chapter,'')), lower(q.term)) >= 0.18
      OR similarity(lower(coalesce(r.contributor_name,'')), lower(q.term)) >= 0.18
      OR lower(r.original_filename) LIKE '%'||lower(q.term)||'%'
      OR lower(coalesce(r.chapter,'')) LIKE '%'||lower(q.term)||'%'
      OR lower(coalesce(r.contributor_name,'')) LIKE '%'||lower(q.term)||'%'
    )
),
creator_hits AS (
  SELECT
    'creator'::text,
    r.contributor_member_id,
    max(r.contributor_name),
    'مساهم في CBC'::text,
    max(
      greatest(
        similarity(lower(coalesce(r.contributor_name,'')), lower(q.term)),
        CASE WHEN lower(coalesce(r.contributor_name,'')) LIKE lower(q.term)||'%' THEN 0.96 ELSE 0 END
      )
    )::real
  FROM public.resources r
  JOIN public.courses c ON c.id=r.course_id
  CROSS JOIN q
  WHERE q.term IS NOT NULL
    AND r.contributor_member_id IS NOT NULL
    AND r.contributor_name IS NOT NULL
    AND r.published
    AND r.archived_at IS NULL
    AND c.published
    AND c.archived_at IS NULL
    AND (
      similarity(lower(r.contributor_name), lower(q.term)) >= 0.18
      OR lower(r.contributor_name) LIKE '%'||lower(q.term)||'%'
    )
  GROUP BY r.contributor_member_id
)
SELECT result_type,result_id,label,secondary,score
FROM (
  SELECT * FROM course_hits
  UNION ALL SELECT * FROM topic_hits
  UNION ALL SELECT * FROM material_hits
  UNION ALL SELECT * FROM creator_hits
) hits
ORDER BY score DESC, label
LIMIT least(greatest(coalesce(p_limit,8),1),20);
$$;

REVOKE ALL ON FUNCTION public.cbc_search_suggestions(text,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cbc_search_suggestions(text,integer) TO service_role;
