-- 0001_timetable_snapshots.sql
-- Phase 2 (academic timetable stream): additive, immutable AABU offering
-- snapshot storage. These tables are intentionally separate from the official
-- curriculum (curriculum_versions/curriculum_courses/course_relationships) and
-- from student progress (student_curriculum_enrollments/student_course_state).
-- They never alter existing curriculum or student rows.
--
-- Apply to the LAB D1 database only (cbc-lab-db). The fresh-install
-- d1/schema.sql is maintained separately by the integration owner; this file is
-- the reviewed incremental migration for the live LAB database.
--
-- Timestamps are ISO-8601 UTC strings; booleans use 0/1 with BOOLEAN affinity;
-- JSON columns are stored as JSON text and parsed by lib/timetable-store.ts.

CREATE TABLE IF NOT EXISTS timetable_snapshots (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab',abs(random()) % 4 + 1,1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))),
  -- Term label comes from the referring main page; the results HTML does not self-label.
  term_label TEXT,
  term_kind TEXT NOT NULL DEFAULT 'unknown' CHECK(term_kind IN ('first','second','summer','unknown')),
  retrieved_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  source_main_url TEXT NOT NULL,
  source_results_url TEXT NOT NULL,
  request_method TEXT NOT NULL DEFAULT 'POST',
  request_body TEXT NOT NULL DEFAULT 'excel_flg=1&fac_no_list=0&sec_no_list=0',
  -- SHA-256 of the raw results HTML, used for audit and the R2 object key.
  source_sha256 TEXT,
  raw_html_r2_key TEXT,
  raw_html_bytes INTEGER,
  -- valid/partial are servable; invalid/parse_error are retained for audit only.
  parse_status TEXT NOT NULL CHECK(parse_status IN ('valid','partial','invalid','parse_error')),
  valid_for_refresh BOOLEAN NOT NULL DEFAULT 0,
  coverage TEXT CHECK(coverage IS NULL OR coverage IN ('full','partial','verified_curriculum_subset','invalid')),
  data_row_count INTEGER NOT NULL DEFAULT 0,
  parsed_row_count INTEGER NOT NULL DEFAULT 0,
  quarantined_row_count INTEGER NOT NULL DEFAULT 0,
  missing_code_row_count INTEGER NOT NULL DEFAULT 0,
  course_count INTEGER NOT NULL DEFAULT 0,
  section_count INTEGER NOT NULL DEFAULT 0,
  meeting_count INTEGER NOT NULL DEFAULT 0,
  summary_total INTEGER,
  summary_matched BOOLEAN,
  -- Full GazetteParseResult JSON (courses/sections/meetings + audit). NULL for fetch failures.
  normalized_json JSON,
  coverage_json JSON,
  source_audit_json JSON,
  issues_json JSON NOT NULL DEFAULT '[]',
  warnings_json JSON NOT NULL DEFAULT '[]',
  error_code TEXT,
  error_message TEXT
);

-- Latest snapshot for a term / latest usable snapshot lookups.
CREATE INDEX IF NOT EXISTS timetable_snapshots_term_retrieved_idx
  ON timetable_snapshots(term_label, retrieved_at DESC);
CREATE INDEX IF NOT EXISTS timetable_snapshots_usable_idx
  ON timetable_snapshots(valid_for_refresh, parse_status, retrieved_at DESC);
CREATE INDEX IF NOT EXISTS timetable_snapshots_sha_idx
  ON timetable_snapshots(source_sha256);

-- Append-only audit of refresh attempts (admin API or script). A failed refresh
-- inserts a 'failed' run and a failure snapshot row; it never updates/deletes
-- prior snapshot rows, so the last known good snapshot remains intact.
CREATE TABLE IF NOT EXISTS timetable_refresh_runs (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab',abs(random()) % 4 + 1,1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))),
  started_at TEXT NOT NULL,
  finished_at TEXT,
  triggered_by TEXT NOT NULL,
  trigger_source TEXT NOT NULL DEFAULT 'admin_api' CHECK(trigger_source IN ('admin_api','script','system')),
  outcome TEXT NOT NULL DEFAULT 'running' CHECK(outcome IN ('running','success','partial','failed','unchanged')),
  http_status_main INTEGER,
  http_status_results INTEGER,
  term_label TEXT,
  source_sha256 TEXT,
  snapshot_id TEXT REFERENCES timetable_snapshots(id) ON DELETE SET NULL,
  error_code TEXT,
  error_message TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE INDEX IF NOT EXISTS timetable_refresh_runs_started_idx
  ON timetable_refresh_runs(started_at DESC);
