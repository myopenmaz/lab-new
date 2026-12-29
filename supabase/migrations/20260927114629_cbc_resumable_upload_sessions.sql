-- Only the server service role can access upload state; no resource is published here.
CREATE TABLE IF NOT EXISTS public.resource_upload_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_member_id uuid NOT NULL REFERENCES public.admin_users(id) ON DELETE RESTRICT,
  contributor_member_id uuid NOT NULL REFERENCES public.admin_users(id) ON DELETE RESTRICT,
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE RESTRICT,
  chapter text NOT NULL DEFAULT '',
  type text NOT NULL,
  original_filename text NOT NULL,
  file_size_bytes bigint NOT NULL CHECK (file_size_bytes > 0),
  storage_key text NOT NULL UNIQUE,
  r2_upload_id text NOT NULL,
  parts jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','finalizing','completed','aborted')),
  resource_id uuid REFERENCES public.resources(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '24 hours')
);
CREATE INDEX IF NOT EXISTS resource_upload_sessions_expiry_idx
  ON public.resource_upload_sessions(expires_at) WHERE status = 'pending';
CREATE UNIQUE INDEX IF NOT EXISTS resources_storage_key_unique
  ON public.resources(storage_key) WHERE storage_key IS NOT NULL;
ALTER TABLE public.resource_upload_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.resource_upload_sessions FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.resource_upload_sessions TO service_role;
