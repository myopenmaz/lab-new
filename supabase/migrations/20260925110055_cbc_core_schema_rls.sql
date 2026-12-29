-- CBC M3: additive academic content foundation.
-- No existing application tables or auth users were present at review time.
-- No rows are seeded here. All public tables have RLS before Data API grants.
BEGIN;

CREATE SCHEMA IF NOT EXISTS cbc_private;
REVOKE ALL ON SCHEMA cbc_private FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA cbc_private TO authenticated;

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE RESTRICT,
  display_name text NOT NULL DEFAULT 'طالب' CHECK (length(display_name) BETWEEN 1 AND 120),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.member_roles (
  profile_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE RESTRICT,
  role text NOT NULL DEFAULT 'student'
    CHECK (role IN ('primary_admin', 'leader', 'co_leader', 'member', 'student')),
  assigned_at timestamptz NOT NULL DEFAULT now(),
  assigned_by uuid REFERENCES public.profiles(id) ON DELETE RESTRICT
);
CREATE INDEX member_roles_role_idx ON public.member_roles(role, profile_id);

CREATE TABLE public.courses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text NOT NULL CHECK (length(title) BETWEEN 1 AND 180),
  description text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'published', 'archived')),
  display_order integer NOT NULL DEFAULT 0,
  created_by uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  archived_at timestamptz,
  CHECK ((status = 'archived') = (archived_at IS NOT NULL))
);
CREATE INDEX courses_published_order_idx
  ON public.courses(display_order, id) WHERE status = 'published';

CREATE TABLE public.topics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE RESTRICT,
  parent_topic_id uuid,
  title text NOT NULL CHECK (length(title) BETWEEN 1 AND 180),
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'published', 'archived')),
  display_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  archived_at timestamptz,
  UNIQUE (id, course_id),
  FOREIGN KEY (parent_topic_id, course_id)
    REFERENCES public.topics(id, course_id) ON DELETE RESTRICT,
  CHECK (parent_topic_id IS DISTINCT FROM id),
  CHECK ((status = 'archived') = (archived_at IS NOT NULL))
);
CREATE INDEX topics_course_order_idx
  ON public.topics(course_id, display_order, id) WHERE status = 'published';

CREATE TABLE public.creators (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  display_name text NOT NULL CHECK (length(display_name) BETWEEN 1 AND 120),
  bio text NOT NULL DEFAULT '',
  linked_profile_id uuid UNIQUE REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.resources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE RESTRICT,
  topic_id uuid,
  creator_id uuid REFERENCES public.creators(id) ON DELETE RESTRICT,
  uploader_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  title text NOT NULL CHECK (length(title) BETWEEN 1 AND 240),
  resource_type text NOT NULL
    CHECK (resource_type IN ('summary', 'transcript', 'questions', 'youtube')),
  question_subtype text
    CHECK (question_subtype IN ('previous_years', 'proposed')),
  youtube_url text,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'published', 'archived')),
  visibility text NOT NULL DEFAULT 'students'
    CHECK (visibility IN ('students', 'team')),
  display_order integer NOT NULL DEFAULT 0,
  published_at timestamptz,
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (topic_id, course_id)
    REFERENCES public.topics(id, course_id) ON DELETE RESTRICT,
  CHECK (
    (resource_type = 'questions' AND question_subtype IS NOT NULL)
    OR (resource_type <> 'questions' AND question_subtype IS NULL)
  ),
  CHECK (
    (resource_type = 'youtube' AND youtube_url IS NOT NULL)
    OR (resource_type <> 'youtube' AND youtube_url IS NULL)
  ),
  CHECK ((status = 'archived') = (archived_at IS NOT NULL)),
  CHECK (status <> 'published' OR published_at IS NOT NULL)
);
CREATE INDEX resources_course_status_order_idx
  ON public.resources(course_id, topic_id, display_order, id)
  WHERE status = 'published' AND visibility = 'students';
CREATE INDEX resources_creator_published_idx
  ON public.resources(creator_id, id) WHERE status = 'published';
CREATE INDEX resources_owner_idx ON public.resources(owner_id, created_at DESC);

CREATE TABLE public.resource_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  resource_id uuid NOT NULL REFERENCES public.resources(id) ON DELETE RESTRICT,
  object_key text NOT NULL UNIQUE CHECK (length(object_key) BETWEEN 16 AND 512),
  original_filename text NOT NULL
    CHECK (length(original_filename) BETWEEN 1 AND 240),
  content_type text NOT NULL DEFAULT 'application/pdf'
    CHECK (content_type = 'application/pdf'),
  size_bytes bigint CHECK (size_bytes > 0),
  upload_state text NOT NULL DEFAULT 'pending'
    CHECK (upload_state IN ('pending', 'uploaded', 'verified', 'failed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  verified_at timestamptz,
  CHECK (
    (upload_state = 'verified' AND verified_at IS NOT NULL AND size_bytes IS NOT NULL)
    OR (upload_state <> 'verified' AND verified_at IS NULL)
  )
);
CREATE INDEX resource_files_resource_idx
  ON public.resource_files(resource_id, upload_state);

-- The helper lives outside exposed API schemas and takes no role from clients.
CREATE FUNCTION cbc_private.is_team_member()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.member_roles mr
    WHERE mr.profile_id = (SELECT auth.uid())
      AND mr.role IN ('primary_admin', 'leader', 'co_leader', 'member')
  );
$$;
REVOKE ALL ON FUNCTION cbc_private.is_team_member() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION cbc_private.is_team_member() TO authenticated;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.member_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.topics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.creators ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resource_files ENABLE ROW LEVEL SECURITY;

-- No browser write grants or write policies exist at this foundation stage.
-- M4/M5 will add narrowly scoped write paths with ownership validation.
REVOKE ALL ON public.profiles, public.member_roles, public.courses,
  public.topics, public.creators, public.resources, public.resource_files
  FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.profiles, public.member_roles, public.courses,
  public.topics, public.creators, public.resources, public.resource_files
  TO authenticated;

CREATE POLICY profiles_read ON public.profiles FOR SELECT TO authenticated
  USING (id = (SELECT auth.uid()) OR (SELECT cbc_private.is_team_member()));
CREATE POLICY member_roles_read ON public.member_roles FOR SELECT TO authenticated
  USING (profile_id = (SELECT auth.uid()));

CREATE POLICY courses_read ON public.courses FOR SELECT TO authenticated
  USING (status = 'published' OR (SELECT cbc_private.is_team_member()));
CREATE POLICY topics_read ON public.topics FOR SELECT TO authenticated
  USING (
    (status = 'published' AND EXISTS (
      SELECT 1 FROM public.courses c
      WHERE c.id = topics.course_id AND c.status = 'published'
    ))
    OR (SELECT cbc_private.is_team_member())
  );
CREATE POLICY resources_read ON public.resources FOR SELECT TO authenticated
  USING (
    (
      status = 'published' AND visibility = 'students'
      AND EXISTS (
        SELECT 1 FROM public.courses c
        WHERE c.id = resources.course_id AND c.status = 'published'
      )
      AND (topic_id IS NULL OR EXISTS (
        SELECT 1 FROM public.topics t
        WHERE t.id = resources.topic_id AND t.status = 'published'
      ))
    )
    OR (SELECT cbc_private.is_team_member())
  );
CREATE POLICY creators_read ON public.creators FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.resources r
      WHERE r.creator_id = creators.id AND r.status = 'published'
    )
    OR (SELECT cbc_private.is_team_member())
  );
CREATE POLICY resource_files_team_read ON public.resource_files
  FOR SELECT TO authenticated
  USING ((SELECT cbc_private.is_team_member()));

COMMIT;
