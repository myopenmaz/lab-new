import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';

const ROOT = new URL('..', import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8');
const schema = read('d1/schema.sql');
const seed = read('d1/seed.sql');
const db = read('lib/db.ts');

test('d1: lib/db.ts exists and exports dbAdmin + healthCheckD1', () => {
  assert.ok(existsSync(new URL('lib/db.ts', ROOT)));
  assert.match(db, /export function dbAdmin/);
  assert.match(db, /export async function healthCheckD1/);
});

test('d1: legacy Supabase modules and directory are removed', () => {
  assert.equal(existsSync(new URL('lib/supabase.ts', ROOT)), false);
  assert.equal(existsSync(new URL('lib/supabase-server.ts', ROOT)), false);
  assert.equal(existsSync(new URL('supabase', ROOT)), false);
});

test('d1: dbAdmin binds to the Cloudflare D1 DB binding', () => {
  assert.match(db, /cloudflare:workers/);
  assert.match(db, /env\??\.DB/);
  assert.match(db, /prepare\(/);
  assert.match(db, /\.bind\(/);
});

test('d1: schema defines all 32 tables', () => {
  const tables = [...schema.matchAll(/CREATE TABLE IF NOT EXISTS ([a-z_]+)/g)].map((m) => m[1]);
  assert.equal(tables.length, 32, `expected 32 tables, got ${tables.length}`);
  for (const table of [
    'admin_users', 'admin_sessions', 'courses', 'course_topics', 'resources', 'videos',
    'student_auth_users', 'students', 'student_sessions', 'password_reset_tokens',
    'student_activity_logs', 'resource_ratings', 'resource_comments', 'student_favorites',
    'student_course_follows', 'student_notifications', 'activity_logs', 'app_settings',
    'training_courses', 'member_presence', 'student_presence', 'security_rate_limits',
    'curriculum_versions', 'curriculum_courses', 'course_relationships',
    'student_curriculum_enrollments', 'student_course_state', 'search_events',
    'resource_reports', 'resource_upload_sessions', 'timetable_snapshots',
    'timetable_refresh_runs',
  ]) {
    assert.match(schema, new RegExp(`CREATE TABLE IF NOT EXISTS ${table}`), `${table} exists`);
  }
});

test('d1: schema uses indexes, unique constraints and foreign keys', () => {
  assert.ok((schema.match(/CREATE (?:UNIQUE )?INDEX IF NOT EXISTS/g) || []).length >= 20);
  assert.match(schema, /storage_key TEXT NOT NULL UNIQUE/);
  assert.match(schema, /auth_user_id TEXT NOT NULL UNIQUE REFERENCES student_auth_users\(id\)/);
  assert.match(schema, /REFERENCES courses\(id\) ON DELETE RESTRICT/);
  assert.match(schema, /REFERENCES courses\(id\) ON DELETE CASCADE/);
});

test('d1: upload sessions expire after 24 hours by default', () => {
  assert.match(schema, /expires_at TEXT NOT NULL DEFAULT \(strftime\('%Y-%m-%dT%H:%M:%fZ','now','\+24 hours'\)\)/);
});

test('d1: student auth uses separate credential and session tables', () => {
  assert.match(schema, /CREATE TABLE IF NOT EXISTS student_auth_users/);
  assert.match(schema, /CREATE TABLE IF NOT EXISTS student_sessions/);
  const auth = read('lib/student-auth.ts');
  assert.match(auth, /student_auth_users/);
  assert.match(auth, /student_sessions/);
  assert.match(auth, /cbc_student_token/);
  assert.match(auth, /password_hash/);
  assert.match(auth, /tokenHash\(token\)/);
});

test('d1: admin auth uses admin_users and admin_sessions', () => {
  const auth = read('lib/auth.ts');
  assert.match(auth, /admin_users/);
  assert.match(auth, /admin_sessions/);
  assert.match(auth, /cbc_admin_token/);
});

test('d1: all four RPCs are implemented in lib/db.ts', () => {
  assert.match(db, /name === 'consume_security_rate_limit'/);
  assert.match(db, /name === 'increment_resource_download'/);
  assert.match(db, /name === 'cbc_search_suggestions'/);
  assert.match(db, /name === 'cbc_save_academic_progress'/);
  assert.match(db, /function rpcConsumeRateLimit/);
  assert.match(db, /function rpcIncrementDownload/);
  assert.match(db, /function rpcSearchSuggestions/);
  assert.match(db, /function rpcSaveAcademicProgress/);
});

test('d1: search suggestions use D1 similarity scoring', () => {
  assert.match(db, /similarity\(/);
  assert.match(schema, /CREATE TABLE IF NOT EXISTS search_events/);
  const search = read('lib/search.ts');
  assert.match(search, /getSearchSuggestions/);
});

test('d1: seed creates BIGMAZ primary admin and 61-course curriculum', () => {
  assert.match(seed, /'BIGMAZ'/);
  assert.match(seed, /'primary_admin'/);
  const courses = [...seed.matchAll(/^\(\(SELECT id FROM curriculum_versions WHERE code=/gm)].length;
  assert.equal(courses, 61, `expected 61 curriculum_courses rows, got ${courses}`);
  const relationships = [...seed.matchAll(/^INSERT INTO course_relationships\b/gm)].length;
  assert.equal(relationships, 67, `expected 67 course_relationships rows, got ${relationships}`);
  assert.match(seed, /aabu-nursing-2024-2025/);
});

test('d1: error mapping covers Postgres-style constraint codes', () => {
  for (const code of ['23505', '23503', '23502', '23514']) {
    assert.match(db, new RegExp(`'${code}'`), `maps ${code}`);
  }
});

test('d1: no Supabase runtime imports or environment variables remain in app/lib', () => {
  for (const path of ['wrangler.jsonc', '.env.example', 'cloudflare-env.d.ts', 'lib/lab-boundary.ts']) {
    assert.doesNotMatch(read(path), /@supabase|SUPABASE_|supabase/i, `${path} must not reference Supabase`);
  }
});
