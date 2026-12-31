/**
 * Additive storage + status resolution for immutable AABU timetable snapshots.
 *
 * This module is the ONLY timetable persistence boundary. It deliberately uses
 * the D1 binding directly (instead of the generic query builder in lib/db.ts) so
 * the timetable tables stay isolated from curriculum/student data. Nothing here
 * mutates curriculum or student rows.
 *
 * The pure helpers (resolveTimetableStatus / buildSnapshotRow / classifyParse)
 * have no Cloudflare imports and are unit-tested under Node. All binding access
 * is dynamic inside functions so importing this module in tests is safe.
 */
import {semesterFromTermLabel, type GazetteParseResult} from './gazette-parser.ts';

export const TIMETABLE_MAX_AGE_DAYS = 7;
export const TIMETABLE_RAW_PREFIX = 'timetable-raw/';
export const TIMETABLE_SOURCE_MAIN_URL = 'https://web2.aabu.edu.jo/nara/reg/MatProgram/mat_program_main.jsp';
export const TIMETABLE_SOURCE_RESULTS_URL = 'https://web2.aabu.edu.jo/nara/reg/MatProgram/mat_program_hash_all.jsp';
/** The only permitted read-only search body. The JSP storage action (flag value 2) is never sent. */
export const TIMETABLE_REQUEST_BODY = 'excel_flg=1&fac_no_list=0&sec_no_list=0';
export const TIMETABLE_REQUEST_METHOD = 'POST';

export type TimetableTermKind = 'first' | 'second' | 'summer' | 'unknown';
export type TimetableParseStatus = 'valid' | 'partial' | 'invalid' | 'parse_error';
export type TimetableStatus =
  | 'loading'        // client-only initial state
  | 'no_snapshot'
  | 'empty'
  | 'parse_error'
  | 'stale'
  | 'term_mismatch'
  | 'invalid'
  | 'partial'
  | 'ok'
  | 'load_failed';

export type TimetableSnapshotCounts = {
  dataRows: number;
  parsedRows: number;
  quarantinedRows: number;
  missingCodeRows: number;
  courses: number;
  sections: number;
  meetings: number;
};

export type TimetableSnapshotMeta = {
  id: string;
  termLabel: string | null;
  termKind: TimetableTermKind;
  retrievedAt: string;
  ageDays: number;
  sourceMainUrl: string;
  sourceResultsUrl: string;
  requestMethod: string;
  requestBody: string;
  sourceSha256: string | null;
  sourceSha256Prefix: string | null;
  rawHtmlR2Key: string | null;
  rawHtmlBytes: number | null;
  parseStatus: TimetableParseStatus;
  validForRefresh: boolean;
  coverage: string | null;
  counts: TimetableSnapshotCounts;
  summaryTotal: number | null;
  summaryMatched: boolean | null;
  issues: string[];
  warnings: string[];
  errorCode: string | null;
  errorMessage: string | null;
};

export type TimetableRefreshInfo = {
  startedAt: string | null;
  finishedAt: string | null;
  outcome: string | null;
  errorCode: string | null;
  triggeredBy: string | null;
};

export type TimetableStatusResponse = {
  status: Exclude<TimetableStatus, 'loading'>;
  reasons: string[];
  now: string;
  maxAgeDays: number;
  expectedTermLabel: string | null;
  expectedSemester: 'first' | 'second' | 'summer' | null;
  snapshot: TimetableSnapshotMeta | null;
  /** Present only for servable states (ok/partial) and empty; withheld for stale/mismatch/invalid. */
  parse: GazetteParseResult | null;
  lastRefresh: TimetableRefreshInfo | null;
};

export type SnapshotRowInput = {
  id?: string;
  termLabel: string | null;
  retrievedAt: string;
  sourceSha256: string | null;
  sourceMainUrl?: string;
  sourceResultsUrl?: string;
  requestMethod?: string;
  requestBody?: string;
  rawHtmlR2Key?: string | null;
  rawHtmlBytes?: number | null;
  parse: GazetteParseResult | null;
  parseStatus: TimetableParseStatus;
  errorCode?: string | null;
  errorMessage?: string | null;
};

export function termKindOf(termLabel: string | null | undefined): TimetableTermKind {
  return semesterFromTermLabel(termLabel) ?? 'unknown';
}

export function classifyParse(parse: GazetteParseResult | null, parseThrew = false): TimetableParseStatus {
  if (parseThrew || !parse) return 'parse_error';
  if (!parse.validForRefresh) return 'invalid';
  return parse.coverage === 'partial' ? 'partial' : 'valid';
}

function countSectionsMeetings(parse: GazetteParseResult | null): { sections: number; meetings: number } {
  let sections = 0;
  let meetings = 0;
  for (const course of parse?.courses ?? []) {
    sections += course.sections.length;
    for (const section of course.sections) meetings += section.meetings.length;
  }
  return { sections, meetings };
}

/** Build the full parameter object for one immutable timetable_snapshots row. */
export function buildSnapshotRow(input: SnapshotRowInput): Record<string, unknown> {
  const parse = input.parse;
  const counts = countSectionsMeetings(parse);
  const termKind = termKindOf(input.termLabel);
  const coverage = parse?.coverage ?? (input.parseStatus === 'parse_error' ? null : 'invalid');
  const audit = parse?.sourceAudit ?? null;
  const coverageJson = JSON.stringify({
    coverage,
    parseStatus: input.parseStatus,
    counts: {
      dataRows: parse?.dataRowCount ?? 0,
      parsedRows: parse?.parsedRowCount ?? 0,
      quarantinedRows: parse?.unrecognizedRows?.length ?? 0,
      missingCodeRows: parse?.missingCodeRowCount ?? audit?.missingCodeRows ?? 0,
      courses: parse?.courses?.length ?? 0,
      sections: counts.sections,
      meetings: counts.meetings,
    },
    quarantinedByReason: audit?.quarantinedByReason ?? {},
    summaryTotal: parse?.summaryTotal ?? audit?.summaryTotal ?? null,
    summaryMatched: parse?.summaryMatched ?? audit?.summaryMatched ?? null,
  });
  return {
    id: input.id ?? (globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `tt-${Date.now()}-${Math.random().toString(16).slice(2)}`),
    term_label: input.termLabel,
    term_kind: termKind,
    retrieved_at: input.retrievedAt,
    source_main_url: input.sourceMainUrl ?? TIMETABLE_SOURCE_MAIN_URL,
    source_results_url: input.sourceResultsUrl ?? TIMETABLE_SOURCE_RESULTS_URL,
    request_method: input.requestMethod ?? TIMETABLE_REQUEST_METHOD,
    request_body: input.requestBody ?? TIMETABLE_REQUEST_BODY,
    source_sha256: input.sourceSha256,
    raw_html_r2_key: input.rawHtmlR2Key ?? null,
    raw_html_bytes: input.rawHtmlBytes ?? null,
    parse_status: input.parseStatus,
    valid_for_refresh: parse?.validForRefresh ? 1 : 0,
    coverage,
    data_row_count: parse?.dataRowCount ?? 0,
    parsed_row_count: parse?.parsedRowCount ?? 0,
    quarantined_row_count: parse?.unrecognizedRows?.length ?? 0,
    missing_code_row_count: parse?.missingCodeRowCount ?? audit?.missingCodeRows ?? 0,
    course_count: parse?.courses?.length ?? 0,
    section_count: counts.sections,
    meeting_count: counts.meetings,
    summary_total: parse?.summaryTotal ?? audit?.summaryTotal ?? null,
    summary_matched: parse?.summaryMatched ?? audit?.summaryMatched ?? null,
    normalized_json: parse ? JSON.stringify(parse) : null,
    coverage_json: coverageJson,
    source_audit_json: audit ? JSON.stringify(audit) : null,
    issues_json: JSON.stringify(parse?.issues ?? (input.errorMessage ? [input.errorMessage] : [])),
    warnings_json: JSON.stringify(parse?.warnings ?? []),
    error_code: input.errorCode ?? null,
    error_message: input.errorMessage ?? null,
  };
}

export const SNAPSHOT_COLUMNS = [
  'id', 'term_label', 'term_kind', 'retrieved_at', 'source_main_url', 'source_results_url',
  'request_method', 'request_body', 'source_sha256', 'raw_html_r2_key', 'raw_html_bytes',
  'parse_status', 'valid_for_refresh', 'coverage', 'data_row_count', 'parsed_row_count',
  'quarantined_row_count', 'missing_code_row_count', 'course_count', 'section_count',
  'meeting_count', 'summary_total', 'summary_matched', 'normalized_json', 'coverage_json',
  'source_audit_json', 'issues_json', 'warnings_json', 'error_code', 'error_message',
] as const;

export const SNAPSHOT_INSERT_SQL = `INSERT INTO timetable_snapshots (
  ${SNAPSHOT_COLUMNS.join(', ')}
) VALUES (
  ${SNAPSHOT_COLUMNS.map(() => '?').join(', ')}
)`;

export const REFRESH_RUN_INSERT_SQL = `INSERT INTO timetable_refresh_runs (
  id, started_at, triggered_by, trigger_source, outcome
) VALUES (?, ?, ?, ?, 'running')`;

export const REFRESH_RUN_FINISH_SQL = `UPDATE timetable_refresh_runs SET
  finished_at = ?, outcome = ?, http_status_main = ?, http_status_results = ?,
  term_label = ?, source_sha256 = ?, snapshot_id = ?, error_code = ?, error_message = ?
WHERE id = ?`;

function parseJsonColumn<T>(value: unknown): T | null {
  if (value == null) return null;
  if (typeof value === 'object') return value as T;
  try { return JSON.parse(String(value)) as T; } catch { return null; }
}

export function rowToMeta(row: any, nowMs: number): TimetableSnapshotMeta {
  const retrievedMs = Date.parse(row.retrieved_at);
  const ageDays = Number.isFinite(retrievedMs) ? Math.max(0, Math.floor((nowMs - retrievedMs) / 86400000)) : 0;
  const issues = parseJsonColumn<string[]>(row.issues_json) ?? [];
  const warnings = parseJsonColumn<string[]>(row.warnings_json) ?? [];
  return {
    id: String(row.id),
    termLabel: row.term_label ?? null,
    termKind: (row.term_kind as TimetableTermKind) || termKindOf(row.term_label),
    retrievedAt: row.retrieved_at,
    ageDays,
    sourceMainUrl: row.source_main_url,
    sourceResultsUrl: row.source_results_url,
    requestMethod: row.request_method,
    requestBody: row.request_body,
    sourceSha256: row.source_sha256 ?? null,
    sourceSha256Prefix: row.source_sha256 ? String(row.source_sha256).slice(0, 12) : null,
    rawHtmlR2Key: row.raw_html_r2_key ?? null,
    rawHtmlBytes: row.raw_html_bytes ?? null,
    parseStatus: row.parse_status,
    validForRefresh: Number(row.valid_for_refresh) === 1,
    coverage: row.coverage ?? null,
    counts: {
      dataRows: Number(row.data_row_count) || 0,
      parsedRows: Number(row.parsed_row_count) || 0,
      quarantinedRows: Number(row.quarantined_row_count) || 0,
      missingCodeRows: Number(row.missing_code_row_count) || 0,
      courses: Number(row.course_count) || 0,
      sections: Number(row.section_count) || 0,
      meetings: Number(row.meeting_count) || 0,
    },
    summaryTotal: row.summary_total == null ? null : Number(row.summary_total),
    summaryMatched: row.summary_matched == null ? null : Number(row.summary_matched) === 1,
    issues,
    warnings,
    errorCode: row.error_code ?? null,
    errorMessage: row.error_message ?? null,
  };
}

export function rowToParse(row: any): GazetteParseResult | null {
  return parseJsonColumn<GazetteParseResult>(row.normalized_json);
}

function isUsableRow(row: any | null | undefined): boolean {
  return !!row && Number(row.valid_for_refresh) === 1
    && (row.parse_status === 'valid' || row.parse_status === 'partial');
}

export type ResolveTimetableInput = {
  latestRow: any | null;
  latestUsableRow?: any | null;
  latestRun?: any | null;
  now?: string | number | Date;
  expectedTermLabel?: string | null;
  expectedSemester?: 'first' | 'second' | 'summer' | null;
  maxAgeDays?: number;
};

/**
 * Pure status matrix. The server loader and the client share this decision so
 * the UI can never disagree with the API about whether sections are servable.
 *
 * Servable states are exactly `ok` and `partial` (fresh, term-consistent,
 * structurally valid). `empty` carries the parse for audit but has no sections.
 * Stale / term_mismatch / invalid / parse_error withhold the normalized courses.
 */
export function resolveTimetableStatus(input: ResolveTimetableInput): TimetableStatusResponse {
  const nowDate = input.now === undefined ? new Date() : new Date(input.now);
  const nowMs = Number.isFinite(nowDate.getTime()) ? nowDate.getTime() : Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const maxAgeDays = Number.isFinite(input.maxAgeDays as number) ? Number(input.maxAgeDays) : TIMETABLE_MAX_AGE_DAYS;
  const expectedTermLabel = input.expectedTermLabel?.trim() || null;
  const expectedSemester = input.expectedSemester ?? null;
  const reasons: string[] = [];

  const latestRun = input.latestRun ?? null;
  const lastRefresh: TimetableRefreshInfo | null = latestRun ? {
    startedAt: latestRun.started_at ?? null,
    finishedAt: latestRun.finished_at ?? null,
    outcome: latestRun.outcome ?? null,
    errorCode: latestRun.error_code ?? null,
    triggeredBy: latestRun.triggered_by ?? null,
  } : null;

  const base: TimetableStatusResponse = {
    status: 'no_snapshot', reasons, now: nowIso, maxAgeDays,
    expectedTermLabel, expectedSemester, snapshot: null, parse: null, lastRefresh,
  };

  const latest = input.latestRow ?? null;
  const usable = input.latestUsableRow !== undefined ? input.latestUsableRow : (isUsableRow(latest) ? latest : null);

  if (!latest && !usable) {
    reasons.push('timetable_no_snapshot');
    return { ...base, status: 'no_snapshot' };
  }

  // No usable snapshot: report the newest attempt's failure honestly.
  if (!usable) {
    const row = latest;
    const meta = row ? rowToMeta(row, nowMs) : null;
    if (row?.parse_status === 'parse_error') {
      reasons.push('timetable_parse_error');
      if (row.error_code) reasons.push(row.error_code);
      return { ...base, status: 'parse_error', snapshot: meta };
    }
    reasons.push('timetable_snapshot_invalid');
    return { ...base, status: 'invalid', snapshot: meta };
  }

  const meta = rowToMeta(usable, nowMs);
  const parse = rowToParse(usable);
  if (!parse || !Array.isArray(parse.courses)) {
    reasons.push('timetable_stored_parse_corrupt');
    return { ...base, status: 'invalid', snapshot: meta };
  }

  // A newer failed attempt must be visible even while an older snapshot is served.
  if (latest && latest.id !== usable.id && !isUsableRow(latest)) {
    reasons.push('latest_refresh_failed');
    if (latest.error_code) reasons.push(latest.error_code);
  }

  // Term consistency precedes content checks: wrong-term sections are never served.
  // The results HTML cannot self-label, so the stored term is the main-page label.
  if (expectedTermLabel && meta.termLabel !== expectedTermLabel) {
    reasons.push('academic_term_mismatch');
    return { ...base, status: 'term_mismatch', snapshot: meta };
  }
  const storedKind = meta.termKind === 'unknown' ? termKindOf(parse.termLabel) : meta.termKind;
  if (expectedSemester && storedKind !== 'unknown' && storedKind !== expectedSemester) {
    reasons.push('semester_type_mismatch');
    return { ...base, status: 'term_mismatch', snapshot: meta };
  }
  if (meta.termKind === 'unknown' && expectedSemester) {
    reasons.push('term_label_unverified');
    return { ...base, status: 'term_mismatch', snapshot: meta };
  }

  // Freshness precedes emptiness: an old empty snapshot is still stale and must
  // not be presented as a current empty offering.
  const retrievedMs = Date.parse(meta.retrievedAt);
  if (Number.isFinite(retrievedMs)) {
    if (retrievedMs > nowMs + 5 * 60 * 1000) {
      reasons.push('timetable_snapshot_from_future');
      return { ...base, status: 'stale', snapshot: meta };
    }
    if (nowMs - retrievedMs > maxAgeDays * 86400000) {
      reasons.push('timetable_snapshot_stale');
      return { ...base, status: 'stale', snapshot: meta };
    }
  }

  if (parse.courses.length === 0 || meta.counts.parsedRows === 0) {
    reasons.push('timetable_empty');
    return { ...base, status: 'empty', snapshot: meta, parse };
  }

  const isPartial = usable.parse_status === 'partial' || usable.coverage === 'partial'
    || meta.counts.quarantinedRows > 0 || meta.counts.missingCodeRows > 0;
  if (isPartial) {
    reasons.push('timetable_partial_coverage');
    return { ...base, status: 'partial', snapshot: meta, parse };
  }
  return { ...base, status: 'ok', snapshot: meta, parse };
}

/* ------------------------------- D1 access ------------------------------- */

async function d1(): Promise<any> {
  const mod: any = await import('cloudflare:workers');
  const db = mod?.env?.DB;
  if (!db || typeof db.prepare !== 'function') throw new Error('D1 binding DB is not configured');
  return db;
}

async function r2Bucket(): Promise<any | null> {
  try {
    const mod: any = await import('cloudflare:workers');
    return mod?.env?.CBC_FILES ?? null;
  } catch {
    return null;
  }
}

export async function insertTimetableSnapshot(row: Record<string, unknown>): Promise<string> {
  const db = await d1();
  const values = SNAPSHOT_COLUMNS.map(column => row[column] ?? null);
  await db.prepare(SNAPSHOT_INSERT_SQL).bind(...values).run();
  return String(row.id);
}

export async function startRefreshRun(triggeredBy: string, triggerSource = 'admin_api'): Promise<string> {
  const db = await d1();
  const id = globalThis.crypto.randomUUID();
  const startedAt = new Date().toISOString();
  await db.prepare(REFRESH_RUN_INSERT_SQL).bind(id, startedAt, triggeredBy, triggerSource).run();
  return id;
}

export async function finishRefreshRun(runId: string, patch: {
  outcome: 'success' | 'partial' | 'failed' | 'unchanged';
  httpStatusMain?: number | null;
  httpStatusResults?: number | null;
  termLabel?: string | null;
  sourceSha256?: string | null;
  snapshotId?: string | null;
  errorCode?: string | null;
  errorMessage?: string | null;
}): Promise<void> {
  const db = await d1();
  await db.prepare(REFRESH_RUN_FINISH_SQL).bind(
    new Date().toISOString(), patch.outcome,
    patch.httpStatusMain ?? null, patch.httpStatusResults ?? null,
    patch.termLabel ?? null, patch.sourceSha256 ?? null, patch.snapshotId ?? null,
    patch.errorCode ?? null, patch.errorMessage ?? null, runId,
  ).run();
}

export async function getLatestSnapshotRow(): Promise<any | null> {
  const db = await d1();
  const res = await db.prepare(
    `SELECT * FROM timetable_snapshots ORDER BY retrieved_at DESC, created_at DESC, id DESC LIMIT 1`,
  ).all();
  return res.results?.[0] ?? null;
}

export async function getLatestUsableSnapshotRow(): Promise<any | null> {
  const db = await d1();
  const res = await db.prepare(
    `SELECT * FROM timetable_snapshots
     WHERE valid_for_refresh = 1 AND parse_status IN ('valid','partial')
     ORDER BY retrieved_at DESC, created_at DESC, id DESC LIMIT 1`,
  ).all();
  return res.results?.[0] ?? null;
}

export async function getLatestRefreshRun(): Promise<any | null> {
  const db = await d1();
  const res = await db.prepare(
    `SELECT * FROM timetable_refresh_runs ORDER BY started_at DESC, id DESC LIMIT 1`,
  ).all();
  return res.results?.[0] ?? null;
}

/** Server loader: queries D1 and resolves the explicit status matrix. Throws on infra failure. */
export async function loadTimetableStatus(options: Omit<ResolveTimetableInput, 'latestRow' | 'latestUsableRow' | 'latestRun'> = {}): Promise<TimetableStatusResponse> {
  const [latestRow, latestUsableRow, latestRun] = await Promise.all([
    getLatestSnapshotRow(), getLatestUsableSnapshotRow(), getLatestRefreshRun(),
  ]);
  return resolveTimetableStatus({ ...options, latestRow, latestUsableRow, latestRun });
}

/** Page/SSR-safe loader: infrastructure failure becomes load_failed instead of throwing. */
export async function safeLoadTimetableStatus(options: Parameters<typeof loadTimetableStatus>[0] = {}): Promise<TimetableStatusResponse> {
  try {
    return await loadTimetableStatus(options);
  } catch (error) {
    const now = new Date().toISOString();
    return {
      status: 'load_failed',
      reasons: ['timetable_store_unavailable', error instanceof Error ? error.message.slice(0, 160) : 'unknown_store_error'],
      now, maxAgeDays: TIMETABLE_MAX_AGE_DAYS,
      expectedTermLabel: options.expectedTermLabel ?? null,
      expectedSemester: options.expectedSemester ?? null,
      snapshot: null, parse: null, lastRefresh: null,
    };
  }
}

/** Best-effort raw HTML archival under a dedicated R2 prefix. Never throws. */
export async function putRawTimetableHtml(sourceSha256: string, html: string): Promise<{ key: string; bytes: number } | null> {
  try {
    const bucket = await r2Bucket();
    if (!bucket || typeof bucket.put !== 'function') return null;
    const key = `${TIMETABLE_RAW_PREFIX}${sourceSha256}.html`;
    await bucket.put(key, html, { httpMetadata: { contentType: 'text/html; charset=utf-8' } });
    return { key, bytes: new TextEncoder().encode(html).length };
  } catch {
    return null;
  }
}
