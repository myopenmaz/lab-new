import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const ROOT = new URL('..', import.meta.url);
const read = path => readFileSync(new URL(path, ROOT), 'utf8');

const component = read('components/AcademicScheduleSuggestions.tsx');
const studentRoute = read('app/api/student/timetable/route.ts');
const adminRoute = read('app/api/admin/timetable/refresh/route.ts');
const source = read('lib/timetable-source.ts');
const store = read('lib/timetable-store.ts');
const script = read('scripts/refresh-aabu-timetable.mjs');
const page = read('app/my-library/page.tsx');
const curriculumMap = read('components/AcademicCurriculumMap.tsx');

const SCHEDULER_REASON_CODES = [
  'mixed_language_tracks', 'conflicting_student_status', 'unknown_student_course',
  'selected_courses_unavailable', 'no_offered_eligible_courses',
  'no_nonconflicting_schedule_within_credit_limits', 'desired_credits_out_of_range',
  'invalid_time_preferences', 'semester_type_mismatch', 'academic_term_mismatch',
  'timetable_snapshot_stale', 'timetable_snapshot_invalid', 'search_limit_reached',
  'search_incomplete',
];

test('schedule UI loads the server snapshot and no longer bundles the static verified JSON', () => {
  assert.match(component, /\/api\/student\/timetable/);
  assert.doesNotMatch(component, /aabu_gazette_curriculum_verified_subset/);
  assert.doesNotMatch(component, /from '\.\.\/data\/aabu_gazette_curriculum_snapshot/);
  assert.match(component, /initialTimetable/);
});

test('schedule UI renders every explicit timetable state', () => {
  for (const state of ['loading', 'load_failed', 'no_snapshot', 'empty', 'parse_error', 'stale', 'term_mismatch', 'invalid', 'partial', 'ok']) {
    assert.ok(component.includes(`'${state}'`) || component.includes(`"${state}"`), `missing state ${state}`);
  }
  assert.match(component, /data-timetable-status=\{status\}/);
});

test('schedule UI shows term, date and age and gates submission on servable states', () => {
  assert.match(component, /meta\?\.termLabel/);
  assert.match(component, /retrievedAt/);
  assert.match(component, /ageDays/);
  assert.match(component, /const servable = \(status === 'ok' \|\| status === 'partial'\)/);
  assert.match(component, /disabled=\{!servable\}/);
  // Stale and wrong-term panels must not render the course form.
  assert.match(component, /\{servable && parse && <form/);
});

test('schedule UI treats unknown closure as non-schedulable and disables unmet prerequisites', () => {
  assert.match(component, /section\.closure === 'not_marked_closed'/);
  assert.match(component, /strictPassMissing/);
  assert.match(component, /schedule-suggestions__course-option--blocked/);
  assert.match(component, /trackConflict/);
});

test('all scheduler reason codes have Arabic UI labels', () => {
  for (const code of SCHEDULER_REASON_CODES) {
    assert.ok(component.includes(code), `reason code not represented in UI: ${code}`);
  }
});

test('schedule UI keeps the required expand control and omits printed room/notes columns', () => {
  assert.match(component, /عرض المزيد/);
  assert.doesNotMatch(component, /['"]القاعة['"]/);
  assert.doesNotMatch(component, /['"]ملاحظات['"]/);
});

test('student timetable route is student-gated and returns explicit status JSON', () => {
  assert.match(studentRoute, /currentStudent/);
  assert.match(studentRoute, /safeLoadTimetableStatus/);
  assert.match(studentRoute, /status: 401/);
  assert.match(studentRoute, /Cache-Control/);
});

test('admin refresh route is primary-admin-only and uses the bounded refresh source', () => {
  assert.match(adminRoute, /currentAdmin/);
  assert.match(adminRoute, /isPrimaryAdmin/);
  assert.match(adminRoute, /refreshAndStore/);
  assert.match(adminRoute, /status: 403/);
  // The route must not accept a caller-supplied body that could change the scrape contract.
  assert.doesNotMatch(adminRoute, /await req\.json\(\)/);
});

test('refresh source and script use only the safe read-only contract', () => {
  for (const file of [source, store, script]) {
    assert.match(file, /excel_flg=1&fac_no_list=0&sec_no_list=0/);
    assert.doesNotMatch(file, /excel_flg=2/, 'forbidden storage flag literal must never appear');
  }
  assert.match(source, /mat_program_main\.jsp/);
  assert.match(source, /mat_program_hash_all\.jsp/);
  assert.match(source, /AbortController/);
  assert.match(source, /Referer/);
  assert.match(script, /--apply/);
  assert.match(script, /fetchAndParseTimetable/);
  // No continuous scheduling / setInterval / cron in the refresh path.
  assert.doesNotMatch(source, /setInterval/);
});

test('my-library page loads timetable safely and forwards it to the curriculum map', () => {
  assert.match(page, /safeLoadTimetableStatus/);
  assert.match(page, /initialTimetable=\{timetable\}/);
  assert.match(curriculumMap, /initialTimetable/);
  assert.match(curriculumMap, /<AcademicScheduleSuggestions[^>]*initialTimetable=\{initialTimetable\}/);
});
