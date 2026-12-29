-- HUMAN-OPERATED LAB SQL EDITOR ONLY. NEVER RUN IN PRODUCTION.
-- Target project: cmdqjkgsiyjyrijxhiiw. Source migration SHA: 8318de33bacb5ec80fd03e1cadf6b664955e684c
-- Exact original migration below; this operator copy appends a final COMMIT for manual SQL Editor execution.
-- Precheck: seven bootstrap tables empty; public.cbc_member_seq must be absent.
-- CBC 2.0 Legacy-Base compatibility schema.
-- Preconditions: existing bootstrap content tables are empty. This migration aborts if data is found.
BEGIN;

DO $$
DECLARE n bigint;
BEGIN
  SELECT (SELECT count(*) FROM public.courses)+(SELECT count(*) FROM public.resources)+(SELECT count(*) FROM public.profiles)+(SELECT count(*) FROM public.member_roles) INTO n;
  IF n <> 0 THEN RAISE EXCEPTION 'CBC compatibility migration requires empty bootstrap tables; found % rows', n; END IF;
END $$;

DROP TABLE IF EXISTS public.resource_files CASCADE;
DROP TABLE IF EXISTS public.resources CASCADE;
DROP TABLE IF EXISTS public.creators CASCADE;
DROP TABLE IF EXISTS public.topics CASCADE;
DROP TABLE IF EXISTS public.courses CASCADE;
DROP TABLE IF EXISTS public.member_roles CASCADE;
DROP TABLE IF EXISTS public.profiles CASCADE;
DROP SCHEMA IF EXISTS cbc_private CASCADE;
CREATE SCHEMA cbc_private;
REVOKE ALL ON SCHEMA cbc_private FROM PUBLIC, anon, authenticated;

CREATE SEQUENCE public.cbc_member_seq START 1;
CREATE TABLE public.admin_users(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), username text NOT NULL UNIQUE CHECK(username ~ '^[A-Za-z0-9._-]{3,40}$'),
 display_name text NOT NULL, password_hash text, member_code text UNIQUE DEFAULT ('CBC-' || lpad(nextval('public.cbc_member_seq')::text,4,'0')), role text NOT NULL DEFAULT 'member' CHECK(role IN ('primary_admin','leader','co_leader','member')),
 permissions jsonb NOT NULL DEFAULT '{}'::jsonb, active boolean NOT NULL DEFAULT true, archived_at timestamptz, university_id text,
 must_change_password boolean NOT NULL DEFAULT true, password_changed_at timestamptz, temporary_password_issued_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(password_hash IS NOT NULL OR username='BIGMAZ')
);
CREATE UNIQUE INDEX admin_users_one_primary_idx ON public.admin_users((role)) WHERE role='primary_admin';
CREATE UNIQUE INDEX admin_users_university_id_uidx ON public.admin_users(university_id) WHERE university_id IS NOT NULL AND university_id<>'';

CREATE TABLE public.admin_sessions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),token_hash text NOT NULL UNIQUE CHECK(length(token_hash)=64),user_id uuid NOT NULL REFERENCES public.admin_users(id) ON DELETE CASCADE,expires_at timestamptz NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX admin_sessions_user_expires_idx ON public.admin_sessions(user_id,expires_at DESC);

CREATE TABLE public.courses(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),name text NOT NULL UNIQUE,slug text NOT NULL UNIQUE CHECK(slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),sort_order int NOT NULL DEFAULT 0,published boolean NOT NULL DEFAULT true,description text,short_description text,icon_key text,category text NOT NULL DEFAULT 'all',archived_at timestamptz,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.course_topics(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,name text NOT NULL,sort_order int NOT NULL DEFAULT 0,active boolean NOT NULL DEFAULT true,created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(course_id,name));
CREATE TABLE public.resources(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,chapter text,type text NOT NULL CHECK(type IN ('summary','transcript','previous_years','suggested','slides','notes','references')),contributor_name text,contributor_member_id uuid REFERENCES public.admin_users(id) ON DELETE SET NULL,storage_key text NOT NULL UNIQUE CHECK(length(storage_key) BETWEEN 16 AND 512),storage_etag text,file_size_bytes bigint CHECK(file_size_bytes>0),original_filename text NOT NULL,published boolean NOT NULL DEFAULT true,download_count bigint NOT NULL DEFAULT 0,archived_at timestamptz,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.videos(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,topic text,title text NOT NULL,youtube_url text NOT NULL,contributor_member_id uuid REFERENCES public.admin_users(id) ON DELETE SET NULL,contributor_name text,published boolean NOT NULL DEFAULT true,archived_at timestamptz,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now());

CREATE TABLE public.students(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),auth_user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,email text NOT NULL UNIQUE,name text NOT NULL,avatar_url text,active boolean NOT NULL DEFAULT true,created_at timestamptz NOT NULL DEFAULT now(),last_login_at timestamptz);
CREATE TABLE public.student_activity_logs(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),student_id uuid REFERENCES public.students(id) ON DELETE SET NULL,action text NOT NULL,resource_id uuid REFERENCES public.resources(id) ON DELETE SET NULL,details jsonb NOT NULL DEFAULT '{}'::jsonb,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.resource_ratings(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,resource_id uuid NOT NULL REFERENCES public.resources(id) ON DELETE CASCADE,rating int NOT NULL CHECK(rating BETWEEN 1 AND 5),created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),UNIQUE(student_id,resource_id));
CREATE TABLE public.resource_comments(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,resource_id uuid NOT NULL REFERENCES public.resources(id) ON DELETE CASCADE,body text NOT NULL CHECK(char_length(body) BETWEEN 2 AND 600),status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','hidden')),created_at timestamptz NOT NULL DEFAULT now(),edited_at timestamptz,deleted_at timestamptz,moderated_by uuid REFERENCES public.admin_users(id) ON DELETE SET NULL,moderated_at timestamptz);
CREATE TABLE public.student_favorites(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,resource_id uuid NOT NULL REFERENCES public.resources(id) ON DELETE CASCADE,created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(student_id,resource_id));
CREATE TABLE public.student_course_follows(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,followed_at timestamptz NOT NULL DEFAULT now(),last_seen_at timestamptz NOT NULL DEFAULT now(),UNIQUE(student_id,course_id));
CREATE TABLE public.student_notifications(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,course_id uuid REFERENCES public.courses(id) ON DELETE CASCADE,kind text NOT NULL DEFAULT 'update',title text NOT NULL,body text,href text,entity_type text,entity_id text,read_at timestamptz,created_at timestamptz NOT NULL DEFAULT now());

CREATE TABLE public.activity_logs(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),actor_user_id uuid REFERENCES public.admin_users(id) ON DELETE SET NULL,actor_username text,actor_name text,action text NOT NULL,entity_type text,entity_id text,entity_label text,details jsonb NOT NULL DEFAULT '{}'::jsonb,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.app_settings(key text PRIMARY KEY,value text NOT NULL);
CREATE TABLE public.training_courses(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),title text NOT NULL,description text,image_url text,starts_at timestamptz,registration_url text,registration_status text NOT NULL DEFAULT 'active' CHECK(registration_status IN ('active','closed','coming_soon')),published boolean NOT NULL DEFAULT true,sort_order int NOT NULL DEFAULT 0,archived_at timestamptz,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.member_presence(member_id uuid PRIMARY KEY REFERENCES public.admin_users(id) ON DELETE CASCADE,last_seen_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.student_presence(student_id uuid PRIMARY KEY REFERENCES public.students(id) ON DELETE CASCADE,first_seen_at timestamptz NOT NULL DEFAULT now(),last_seen_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.security_rate_limits(key text PRIMARY KEY,window_start timestamptz NOT NULL DEFAULT now(),count integer NOT NULL DEFAULT 0,updated_at timestamptz NOT NULL DEFAULT now());

CREATE INDEX resources_course_created_idx ON public.resources(course_id,created_at DESC);CREATE INDEX resources_public_idx ON public.resources(course_id,published,archived_at,created_at DESC);CREATE INDEX resources_member_type_idx ON public.resources(contributor_member_id,type,created_at DESC);CREATE INDEX videos_member_created_idx ON public.videos(contributor_member_id,created_at DESC);CREATE INDEX student_activity_created_idx ON public.student_activity_logs(created_at DESC);CREATE INDEX resource_comments_resource_idx ON public.resource_comments(resource_id,created_at DESC);CREATE INDEX resource_ratings_resource_idx ON public.resource_ratings(resource_id);CREATE INDEX student_notifications_student_idx ON public.student_notifications(student_id,read_at,created_at DESC);CREATE INDEX activity_logs_created_at_idx ON public.activity_logs(created_at DESC);CREATE INDEX student_presence_last_seen_idx ON public.student_presence(last_seen_at DESC);CREATE INDEX member_presence_last_seen_idx ON public.member_presence(last_seen_at DESC);

CREATE FUNCTION cbc_private.protect_primary_admin() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF TG_OP='DELETE' AND OLD.username='BIGMAZ' THEN RAISE EXCEPTION 'Primary Admin cannot be deleted' USING ERRCODE='42501'; END IF;
 IF TG_OP='UPDATE' AND OLD.username='BIGMAZ' THEN
   IF NEW.username IS DISTINCT FROM 'BIGMAZ' OR NEW.role IS DISTINCT FROM 'primary_admin' OR NEW.active IS DISTINCT FROM true OR NEW.archived_at IS NOT NULL THEN RAISE EXCEPTION 'Primary Admin identity and role are protected' USING ERRCODE='42501'; END IF;
 END IF;
 RETURN CASE WHEN TG_OP='DELETE' THEN OLD ELSE NEW END;
END$$;
REVOKE ALL ON FUNCTION cbc_private.protect_primary_admin() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER cbc_protect_primary_admin BEFORE UPDATE OR DELETE ON public.admin_users FOR EACH ROW EXECUTE FUNCTION cbc_private.protect_primary_admin();

CREATE OR REPLACE FUNCTION public.consume_security_rate_limit(p_key text,p_limit integer,p_window_seconds integer) RETURNS TABLE(allowed boolean,remaining integer,retry_after integer) LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$DECLARE r public.security_rate_limits%rowtype;now_ts timestamptz:=now();window_end timestamptz;BEGIN IF p_limit<1 OR p_window_seconds<1 OR length(p_key)>220 THEN RAISE EXCEPTION 'invalid rate limit parameters';END IF;INSERT INTO public.security_rate_limits(key,window_start,count,updated_at) VALUES(p_key,now_ts,0,now_ts) ON CONFLICT(key)DO NOTHING;SELECT * INTO r FROM public.security_rate_limits WHERE key=p_key FOR UPDATE;IF r.window_start<=now_ts-make_interval(secs=>p_window_seconds) THEN UPDATE public.security_rate_limits SET window_start=now_ts,count=1,updated_at=now_ts WHERE key=p_key RETURNING * INTO r;ELSE UPDATE public.security_rate_limits SET count=count+1,updated_at=now_ts WHERE key=p_key RETURNING * INTO r;END IF;window_end:=r.window_start+make_interval(secs=>p_window_seconds);allowed:=r.count<=p_limit;remaining:=greatest(p_limit-r.count,0);retry_after:=greatest(ceil(extract(epoch from(window_end-now_ts)))::integer,0);RETURN NEXT;END$$;
REVOKE ALL ON FUNCTION public.consume_security_rate_limit(text,integer,integer) FROM PUBLIC,anon,authenticated;GRANT EXECUTE ON FUNCTION public.consume_security_rate_limit(text,integer,integer) TO service_role;
CREATE OR REPLACE FUNCTION public.increment_resource_download(p_resource_id uuid) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path=public AS $$UPDATE public.resources SET download_count=coalesce(download_count,0)+1 WHERE id=p_resource_id$$;REVOKE ALL ON FUNCTION public.increment_resource_download(uuid) FROM PUBLIC,anon,authenticated;GRANT EXECUTE ON FUNCTION public.increment_resource_download(uuid) TO service_role;

INSERT INTO public.admin_users(username,display_name,password_hash,member_code,role,permissions,active,archived_at,must_change_password,temporary_password_issued_at) VALUES('BIGMAZ','BIGMAZ',NULL,NULL,'primary_admin','{}'::jsonb,true,NULL,true,now()) ON CONFLICT(username) DO UPDATE SET role='primary_admin',active=true,archived_at=NULL;

-- Backend access is explicit. Supabase secret keys map to privileged backend access,
-- but Postgres table privileges are still granted deliberately here.
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.admin_users, public.admin_sessions, public.courses, public.course_topics,
  public.resources, public.videos, public.students, public.student_activity_logs,
  public.resource_ratings, public.resource_comments, public.student_favorites,
  public.student_course_follows, public.student_notifications, public.activity_logs,
  public.app_settings, public.training_courses, public.member_presence,
  public.student_presence, public.security_rate_limits
TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.cbc_member_seq TO service_role;

DO $$DECLARE t text;BEGIN FOREACH t IN ARRAY ARRAY['admin_users','admin_sessions','courses','course_topics','resources','videos','students','student_activity_logs','resource_ratings','resource_comments','student_favorites','student_course_follows','student_notifications','activity_logs','app_settings','training_courses','member_presence','student_presence','security_rate_limits'] LOOP EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC,anon,authenticated',t);END LOOP;END$$;
GRANT SELECT ON public.courses,public.course_topics,public.resources,public.videos,public.training_courses TO authenticated;
CREATE POLICY courses_student_read ON public.courses FOR SELECT TO authenticated USING(published AND archived_at IS NULL);
CREATE POLICY topics_student_read ON public.course_topics FOR SELECT TO authenticated USING(active AND EXISTS(SELECT 1 FROM public.courses c WHERE c.id=course_topics.course_id AND c.published AND c.archived_at IS NULL));
CREATE POLICY resources_student_read ON public.resources FOR SELECT TO authenticated USING(published AND archived_at IS NULL AND EXISTS(SELECT 1 FROM public.courses c WHERE c.id=resources.course_id AND c.published AND c.archived_at IS NULL));
CREATE POLICY videos_student_read ON public.videos FOR SELECT TO authenticated USING(published AND archived_at IS NULL);
CREATE POLICY training_student_read ON public.training_courses FOR SELECT TO authenticated USING(published AND archived_at IS NULL);
GRANT SELECT ON public.students,public.resource_ratings,public.resource_comments,public.student_favorites,public.student_course_follows,public.student_notifications TO authenticated;
CREATE POLICY students_self_read ON public.students FOR SELECT TO authenticated USING(auth_user_id=(SELECT auth.uid()));
CREATE POLICY ratings_self_read ON public.resource_ratings FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM public.students s WHERE s.id=resource_ratings.student_id AND s.auth_user_id=(SELECT auth.uid())));
CREATE POLICY comments_self_read ON public.resource_comments FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM public.students s WHERE s.id=resource_comments.student_id AND s.auth_user_id=(SELECT auth.uid())));
CREATE POLICY favorites_self_read ON public.student_favorites FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM public.students s WHERE s.id=student_favorites.student_id AND s.auth_user_id=(SELECT auth.uid())));
CREATE POLICY follows_self_read ON public.student_course_follows FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM public.students s WHERE s.id=student_course_follows.student_id AND s.auth_user_id=(SELECT auth.uid())));
CREATE POLICY notifications_self_read ON public.student_notifications FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM public.students s WHERE s.id=student_notifications.student_id AND s.auth_user_id=(SELECT auth.uid())));
COMMIT;
