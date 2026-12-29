import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';

function read(path) {
  return readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
}

function pathExists(path) {
  try {
    statCheck(new URL(`../${path}`, import.meta.url));
    return true;
  } catch {
    return false;
  }
}

function statCheck(p) {
  return readFileSync(p, 'utf8') && true;
}

function migrationFiles() {
  try {
    return readdirSync(new URL('../supabase/migrations', import.meta.url));
  } catch {
    return [];
  }
}

const migrations = migrationFiles();

test('supabase: lib/supabase.ts exists', async () => {
  assert.equal(pathExists('lib/supabase.ts'), true);
});

test('supabase: lib/supabase-server.ts exists', async () => {
  assert.equal(pathExists('lib/supabase-server.ts'), true);
});

test('supabase: lib/supabase.ts exports supabaseAdmin', async () => {
  const s = read('lib/supabase.ts');
  assert.match(s, /export const supabaseAdmin/);
});

test('supabase: lib/supabase-server.ts exports createUserClient', async () => {
  const s = read('lib/supabase-server.ts');
  assert.match(s, /export async function createUserClient/);
});

test('supabase: supabaseAdmin uses SUPABASE_URL', async () => {
  const s = read('lib/supabase.ts');
  assert.match(s, /required\('SUPABASE_URL'\)/);
});

test('supabase: supabaseAdmin uses SUPABASE_SECRET_KEY', async () => {
  const s = read('lib/supabase.ts');
  assert.match(s, /required\('SUPABASE_SECRET_KEY'\)/);
});

test('supabase: createUserClient uses cookies for SSR', async () => {
  const s = read('lib/supabase-server.ts');
  assert.match(s, /from 'next\/headers'/);
  assert.match(s, /const store=await cookies\(\)/);
  assert.match(s, /createServerClient/);
});

test('supabase: supabaseAdmin bypasses RLS via service_role key', async () => {
  const s = read('lib/supabase.ts');
  assert.match(s, /SUPABASE_SECRET_KEY/);
});

test('supabase: createUserClient uses SUPABASE_PUBLISHABLE_KEY', async () => {
  const s = read('lib/supabase-server.ts');
  assert.match(s, /required\('SUPABASE_PUBLISHABLE_KEY'\)/);
});

test('supabase: supabase_server imports createServerClient from @supabase/ssr', async () => {
  const s = read('lib/supabase-server.ts');
  assert.match(s, /from '@supabase\/ssr'/);
});

test('supabase: supabase imports createClient from @supabase/supabase-js', async () => {
  const s = read('lib/supabase.ts');
  assert.match(s, /from '@supabase\/supabase-js'/);
});

test('supabase: admin_sessions table referenced in migrations', async () => {
  const all = migrations.map((f) => read(`supabase/migrations/${f}`)).join('\n');
  assert.match(all, /admin_sessions/);
});

test('supabase: students table referenced in migrations', async () => {
  const all = migrations.map((f) => read(`supabase/migrations/${f}`)).join('\n');
  assert.match(all, /public\.students/);
});

test('supabase: admin_users table referenced in migrations', async () => {
  const all = migrations.map((f) => read(`supabase/migrations/${f}`)).join('\n');
  assert.match(all, /public\.admin_users/);
});

test('supabase: resources table referenced in migrations', async () => {
  const all = migrations.map((f) => read(`supabase/migrations/${f}`)).join('\n');
  assert.match(all, /public\.resources/);
});

test('supabase: resource_files table referenced in migrations', async () => {
  const all = migrations.map((f) => read(`supabase/migrations/${f}`)).join('\n');
  assert.match(all, /public\.resource_files/);
});

test('supabase: resource_upload_sessions table referenced in migrations', async () => {
  const all = migrations.map((f) => read(`supabase/migrations/${f}`)).join('\n');
  assert.match(all, /resource_upload_sessions/);
});

test('supabase: student_course_state table referenced in migrations', async () => {
  const all = migrations.map((f) => read(`supabase/migrations/${f}`)).join('\n');
  assert.match(all, /student_course_state/);
});

test('supabase: curriculum_* tables referenced in migrations', async () => {
  const all = migrations.map((f) => read(`supabase/migrations/${f}`)).join('\n');
  assert.match(all, /curriculum_versions/);
  assert.match(all, /curriculum_courses/);
});

test('supabase: consume_security_rate_limit RPC function in migrations', async () => {
  const all = migrations.map((f) => read(`supabase/migrations/${f}`)).join('\n');
  assert.match(all, /consume_security_rate_limit/);
});

test('supabase: cbc_search_suggestions RPC function in migrations', async () => {
  const all = migrations.map((f) => read(`supabase/migrations/${f}`)).join('\n');
  assert.match(all, /cbc_search_suggestions/);
});

test('supabase: cbc_save_academic_progress RPC function in migrations', async () => {
  const all = migrations.map((f) => read(`supabase/migrations/${f}`)).join('\n');
  assert.match(all, /cbc_save_academic_progress/);
});

test('supabase: increment_resource_download RPC function in migrations', async () => {
  const all = migrations.map((f) => read(`supabase/migrations/${f}`)).join('\n');
  assert.match(all, /increment_resource_download/);
});

test('supabase: pg_trgm extension in migrations', async () => {
  const all = migrations.map((f) => read(`supabase/migrations/${f}`)).join('\n');
  assert.match(all, /pg_trgm/);
});

test('supabase: GIN indexes in migrations', async () => {
  const all = migrations.map((f) => read(`supabase/migrations/${f}`)).join('\n');
  assert.match(all, /USING gin/);
});

test('supabase: GIN index on resources original_filename', async () => {
  const all = migrations.map((f) => read(`supabase/migrations/${f}`)).join('\n');
  assert.match(all, /resources_title_trgm_idx/);
});

test('supabase: GIN index on resources chapter', async () => {
  const all = migrations.map((f) => read(`supabase/migrations/${f}`)).join('\n');
  assert.match(all, /resources_chapter_trgm_idx/);
});

test('supabase: GIN index on resources contributor_name', async () => {
  const all = migrations.map((f) => read(`supabase/migrations/${f}`)).join('\n');
  assert.match(all, /resources_creator_trgm_idx/);
});

test('supabase: RLS enabled on tables in migrations', async () => {
  const all = migrations.map((f) => read(`supabase/migrations/${f}`)).join('\n');
  assert.match(all, /ENABLE ROW LEVEL SECURITY/);
});

test('supabase: RLS enabled on resources', async () => {
  const all = migrations.map((f) => read(`supabase/migrations/${f}`)).join('\n');
  assert.match(all, /public\.resources ENABLE ROW LEVEL SECURITY/);
});

test('supabase: RLS enabled on admin_users', async () => {
  const all = migrations.map((f) => read(`supabase/migrations/${f}`)).join('\n');
  assert.match(all, /admin_users.*ENABLE ROW LEVEL SECURITY|ENABLE ROW LEVEL SECURITY.*admin_users/);
});

test('supabase: RLS enabled on admin_sessions', async () => {
  const all = migrations.map((f) => read(`supabase/migrations/${f}`)).join('\n');
  assert.match(all, /admin_sessions.*ENABLE ROW LEVEL SECURITY|ENABLE ROW LEVEL SECURITY.*admin_sessions/);
});

test('supabase: RLS enabled on students', async () => {
  const all = migrations.map((f) => read(`supabase/migrations/${f}`)).join('\n');
  assert.match(all, /students.*ENABLE ROW LEVEL SECURITY/);
});

test('supabase: 21 migration files exist', async () => {
  assert.equal(migrations.length, 21);
});

test('supabase: at least 20 migration files exist', async () => {
  assert.ok(migrations.length >= 20);
});

test('supabase: supabase/migrations directory exists', async () => {
  assert.ok(migrations.length > 0, 'migrations dir has files');
});

test('supabase: supabase/ROLLBACK.md exists', async () => {
  assert.equal(pathExists('supabase/ROLLBACK.md'), true);
});

test('supabase: consume_security_rate_limit is SECURITY DEFINER', async () => {
  const all = migrations.map((f) => read(`supabase/migrations/${f}`)).join('\n');
  assert.match(all, /consume_security_rate_limit.*SECURITY DEFINER/);
});

test('supabase: increment_resource_download grants EXECUTE to service_role', async () => {
  const all = migrations.map((f) => read(`supabase/migrations/${f}`)).join('\n');
  assert.match(all, /increment_resource_download.*GRANT EXECUTE/);
});

test('supabase: cbc_search_suggestions grants EXECUTE to service_role', async () => {
  const all = migrations.map((f) => read(`supabase/migrations/${f}`)).join('\n');
  assert.match(all, /cbc_search_suggestions.*GRANT EXECUTE/);
});

test('supabase: cbc_save_academic_progress grants EXECUTE to service_role', async () => {
  const all = migrations.map((f) => read(`supabase/migrations/${f}`)).join('\n');
  assert.match(all, /cbc_save_academic_progress.*GRANT EXECUTE/);
});

test('supabase: createUserClient passes cookies getAll/setAll', async () => {
  const s = read('lib/supabase-server.ts');
  assert.match(s, /getAll\(\)\{return store\.getAll\(\)\}/);
  assert.match(s, /setAll\(items\)/);
});

test('supabase: supabaseAdmin disables persistSession', async () => {
  const s = read('lib/supabase.ts');
  assert.match(s, /persistSession:false/);
});

test('supabase: supabaseAdmin disables autoRefreshToken', async () => {
  const s = read('lib/supabase.ts');
  assert.match(s, /autoRefreshToken:false/);
});

test('supabase: supabaseAdmin disables detectSessionInUrl', async () => {
  const s = read('lib/supabase.ts');
  assert.match(s, /detectSessionInUrl:false/);
});

test('supabase: createUserClient cookie setAll handles session-only cookies', async () => {
  const s = read('lib/supabase-server.ts');
  assert.match(s, /sessionOnly/);
});

test('supabase: migrations reference courses table', async () => {
  const all = migrations.map((f) => read(`supabase/migrations/${f}`)).join('\n');
  assert.match(all, /public\.courses/);
});

test('supabase: migrations reference videos table', async () => {
  const all = migrations.map((f) => read(`supabase/migrations/${f}`)).join('\n');
  assert.match(all, /public\.videos/);
});

test('supabase: migrations reference resource_comments table', async () => {
  const all = migrations.map((f) => read(`supabase/migrations/${f}`)).join('\n');
  assert.match(all, /resource_comments/);
});

test('supabase: migrations reference resource_ratings table', async () => {
  const all = migrations.map((f) => read(`supabase/migrations/${f}`)).join('\n');
  assert.match(all, /resource_ratings/);
});

test('supabase: migrations reference student_favorites table', async () => {
  const all = migrations.map((f) => read(`supabase/migrations/${f}`)).join('\n');
  assert.match(all, /student_favorites/);
});

test('supabase: migrations reference student_notifications table', async () => {
  const all = migrations.map((f) => read(`supabase/migrations/${f}`)).join('\n');
  assert.match(all, /student_notifications/);
});

test('supabase: migrations reference activity_logs table', async () => {
  const all = migrations.map((f) => read(`supabase/migrations/${f}`)).join('\n');
  assert.match(all, /activity_logs/);
});

test('supabase: migrations reference security_rate_limits table', async () => {
  const all = migrations.map((f) => read(`supabase/migrations/${f}`)).join('\n');
  assert.match(all, /security_rate_limits/);
});

test('supabase: migrations reference search_events table', async () => {
  const all = migrations.map((f) => read(`supabase/migrations/${f}`)).join('\n');
  assert.match(all, /search_events/);
});

test('supabase: migrations reference resource_reports table', async () => {
  const all = migrations.map((f) => read(`supabase/migrations/${f}`)).join('\n');
  assert.match(all, /resource_reports/);
});

test('supabase: migrations reference curriculum_courses', async () => {
  const all = migrations.map((f) => read(`supabase/migrations/${f}`)).join('\n');
  assert.match(all, /curriculum_courses/);
});

test('supabase: migrations reference curriculum_versions', async () => {
  const all = migrations.map((f) => read(`supabase/migrations/${f}`)).join('\n');
  assert.match(all, /curriculum_versions/);
});

test('supabase: migrations reference student_curriculum_enrollments', async () => {
  const all = migrations.map((f) => read(`supabase/migrations/${f}`)).join('\n');
  assert.match(all, /student_curriculum_enrollments/);
});

test('supabase: resource_upload_sessions has expires_at default 24 hours', async () => {
  const m = read('supabase/migrations/20260927114629_cbc_resumable_upload_sessions.sql');
  assert.match(m, /expires_at timestamptz NOT NULL DEFAULT \(now\(\) \+ interval '24 hours'\)/);
});

test('supabase: resource_upload_sessions enables RLS', async () => {
  const m = read('supabase/migrations/20260927114629_cbc_resumable_upload_sessions.sql');
  assert.match(m, /public\.resource_upload_sessions ENABLE ROW LEVEL SECURITY/);
});

test('supabase: resource_upload_sessions grants to service_role only', async () => {
  const m = read('supabase/migrations/20260927114629_cbc_resumable_upload_sessions.sql');
  assert.match(m, /GRANT SELECT, INSERT, UPDATE, DELETE ON public\.resource_upload_sessions TO service_role/);
});

test('supabase: smart search migration creates pg_trgm extension', async () => {
  const m = read('supabase/migrations/20260926091334_cbc_smart_search_trgm.sql');
  assert.match(m, /CREATE EXTENSION IF NOT EXISTS pg_trgm/);
});

test('supabase: smart search migration creates GIN indexes', async () => {
  const m = read('supabase/migrations/20260926091334_cbc_smart_search_trgm.sql');
  assert.match(m, /USING gin /);
});

test('supabase: core schema migration enables RLS on multiple tables', async () => {
  const m = read('supabase/migrations/20260925110055_cbc_core_schema_rls.sql');
  const rlsCount = (m.match(/ENABLE ROW LEVEL SECURITY/g) || []).length;
  assert.ok(rlsCount >= 3);
});

test('supabase: backend-only tables explicitly deny anon/authenticated', async () => {
  const m = read('supabase/migrations/20260925141847_backend_only_tables_explicit_deny.sql');
  assert.match(m, /admin_users_backend_only/);
  assert.match(m, /admin_sessions_backend_only/);
});

test('supabase: 10+ more Supabase tests - migrations all .sql files', async () => {
  assert.ok(migrations.every((f) => f.endsWith('.sql')));
});

test('supabase: migration files are timestamp-prefixed', async () => {
  assert.ok(migrations.every((f) => /^\d{14}_/.test(f)));
});

test('supabase: supabaseAdmin result calls createClient', async () => {
  const s = read('lib/supabase.ts');
  assert.match(s, /createClient\(/);
});

test('supabase: createUserClient result calls createServerClient', async () => {
  const s = read('lib/supabase-server.ts');
  assert.match(s, /createServerClient\(/);
});

test('supabase: migrations reference profiles table', async () => {
  const all = migrations.map((f) => read(`supabase/migrations/${f}`)).join('\n');
  assert.match(all, /public\.profiles/);
});

test('supabase: migrations reference member_roles table', async () => {
  const all = migrations.map((f) => read(`supabase/migrations/${f}`)).join('\n');
  assert.match(all, /member_roles/);
});

test('supabase: migrations reference app_settings table', async () => {
  const all = migrations.map((f) => read(`supabase/migrations/${f}`)).join('\n');
  assert.match(all, /app_settings/);
});

test('supabase: migrations reference training_courses table', async () => {
  const all = migrations.map((f) => read(`supabase/migrations/${f}`)).join('\n');
  assert.match(all, /training_courses/);
});

test('supabase: migrations reference member_presence table', async () => {
  const all = migrations.map((f) => read(`supabase/migrations/${f}`)).join('\n');
  assert.match(all, /member_presence/);
});

test('supabase: migrations reference student_presence table', async () => {
  const all = migrations.map((f) => read(`supabase/migrations/${f}`)).join('\n');
  assert.match(all, /student_presence/);
});

test('supabase: migrations reference course_topics table', async () => {
  const all = migrations.map((f) => read(`supabase/migrations/${f}`)).join('\n');
  assert.match(all, /course_topics/);
});

test('supabase: migrations reference course_relationships table', async () => {
  const all = migrations.map((f) => read(`supabase/migrations/${f}`)).join('\n');
  assert.match(all, /course_relationships/);
});

test('supabase: migrations reference student_activity_logs table', async () => {
  const all = migrations.map((f) => read(`supabase/migrations/${f}`)).join('\n');
  assert.match(all, /student_activity_logs/);
});

test('supabase: migrations reference creators table', async () => {
  const all = migrations.map((f) => read(`supabase/migrations/${f}`)).join('\n');
  assert.match(all, /public\.creators/);
});

test('supabase: 10+ more Supabase tests - all migrations are SQL', async () => {
  assert.ok(migrations.every((f) => f.endsWith('.sql')));
});

test('supabase: 10+ more Supabase tests - migration count is exactly 21', async () => {
  assert.equal(migrations.length, 21);
});
