/**
 * Bounded, read-only server-side refresh source for the public AABU timetable.
 *
 * Contract (from the verified investigation, do not relax):
 *  - GET  mat_program_main.jsp once for the term label (the results HTML does not self-label).
 *  - POST mat_program_hash_all.jsp once with application/x-www-form-urlencoded,
 *    body `excel_flg=1&fac_no_list=0&sec_no_list=0`, ordinary browser headers,
 *    no cookies and no credential storage.
 *  - The JSP "storage" action (the same flag set to 2) is NEVER invoked.
 *  - One refresh = at most one GET + one POST. This is an on-demand/admin action,
 *    never a continuous scraper.
 *
 * The module has no top-level Cloudflare binding import; persistence is injected
 * through timetable-store so the fetch/parse path also runs in a plain Node script.
 */
import {
  extractGazetteTermLabel,
  parseGazetteHtml,
  type GazetteParseResult,
} from './gazette-parser.ts';
import {
  buildSnapshotRow,
  classifyParse,
  finishRefreshRun,
  putRawTimetableHtml,
  startRefreshRun,
  TIMETABLE_REQUEST_BODY,
  TIMETABLE_REQUEST_METHOD,
  TIMETABLE_SOURCE_MAIN_URL,
  TIMETABLE_SOURCE_RESULTS_URL,
  type TimetableParseStatus,
} from './timetable-store.ts';

export const AABU_FETCH_TIMEOUT_MS = 20_000;
/** Guard against an unexpectedly large/abusive response (verified size ~0.5 MB). */
export const AABU_MAX_HTML_BYTES = 15_000_000;
export const AABU_USER_AGENT = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

export type TimetableFetchOutcome = {
  ok: boolean;
  retrievedAt: string;
  termLabel: string | null;
  sourceSha256: string | null;
  mainStatus: number | null;
  resultsStatus: number | null;
  parse: GazetteParseResult | null;
  parseStatus: TimetableParseStatus;
  rawHtml: string | null;
  errorCode: string | null;
  errorMessage: string | null;
  /** Immutable timetable_snapshots row payload (always built, including failures). */
  row: Record<string, unknown>;
};

export type TimetableRefreshResult = TimetableFetchOutcome & {
  runId: string | null;
  snapshotId: string | null;
  stored: boolean;
  rawHtmlR2Key: string | null;
  storageError: string | null;
};

/** Edge/WAF block pages (e.g. F5 "Request Rejected") are not timetable HTML. */
const EDGE_REJECTION_PATTERN = /Request Rejected|Access Denied|request has been blocked|Support ID/i;

export function isEdgeRejection(html: string | null | undefined): boolean {
  return !!html && EDGE_REJECTION_PATTERN.test(html) && !/REDANDBLACK/i.test(html);
}

function withTimeout(init: RequestInit | undefined, timeoutMs: number): { init: RequestInit; controller: AbortController } {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  // Do not keep a short-lived server/script process alive solely for the timer.
  if (typeof (timer as any)?.unref === 'function') (timer as any).unref();
  return { init: { ...(init ?? {}), signal: controller.signal }, controller };
}

async function sha256Hex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
}

async function fetchMainPage(fetchImpl: typeof fetch): Promise<{ html: string | null; status: number | null; error: string | null }> {
  const { init, controller } = withTimeout({
    method: 'GET',
    redirect: 'follow',
    headers: {
      'User-Agent': AABU_USER_AGENT,
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'ar,en;q=0.9',
    },
  }, AABU_FETCH_TIMEOUT_MS);
  try {
    const response = await fetchImpl(TIMETABLE_SOURCE_MAIN_URL, init);
    if (!response.ok) return { html: null, status: response.status, error: `main_http_${response.status}` };
    const html = await response.text();
    if (!html) return { html: null, status: response.status, error: 'main_empty' };
    return { html, status: response.status, error: null };
  } catch (error) {
    return { html: null, status: null, error: error instanceof Error && error.name === 'AbortError' ? 'main_timeout' : 'main_fetch_failed' };
  } finally {
    controller.abort();
  }
}

async function fetchResults(fetchImpl: typeof fetch): Promise<{ html: string | null; status: number | null; error: string | null }> {
  const { init, controller } = withTimeout({
    method: TIMETABLE_REQUEST_METHOD,
    redirect: 'follow',
    headers: {
      'User-Agent': AABU_USER_AGENT,
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'ar,en;q=0.9',
      'Content-Type': 'application/x-www-form-urlencoded',
      Referer: TIMETABLE_SOURCE_MAIN_URL,
      Origin: 'https://web2.aabu.edu.jo',
    },
    body: TIMETABLE_REQUEST_BODY,
  }, AABU_FETCH_TIMEOUT_MS);
  try {
    const response = await fetchImpl(TIMETABLE_SOURCE_RESULTS_URL, init);
    if (!response.ok) return { html: null, status: response.status, error: `results_http_${response.status}` };
    const html = await response.text();
    if (!html) return { html: null, status: response.status, error: 'results_empty' };
    if (html.length > AABU_MAX_HTML_BYTES) return { html: null, status: response.status, error: 'results_too_large' };
    return { html, status: response.status, error: null };
  } catch (error) {
    return { html: null, status: null, error: error instanceof Error && error.name === 'AbortError' ? 'results_timeout' : 'results_fetch_failed' };
  } finally {
    controller.abort();
  }
}

/**
 * Pure response processing: term extraction, sha, defensive parse and row
 * building. Separated from networking so saved HTML artifacts can be
 * reprocessed/tested without issuing another request to AABU.
 */
export async function processTimetableResponse(input: {
  mainHtml: string | null;
  resultsHtml: string | null;
  mainStatus?: number | null;
  resultsStatus?: number | null;
  retrievedAt: string;
}): Promise<TimetableFetchOutcome> {
  const { mainHtml, resultsHtml, retrievedAt } = input;
  const mainStatus = input.mainStatus ?? null;
  const resultsStatus = input.resultsStatus ?? null;
  const termLabel = mainHtml && !isEdgeRejection(mainHtml) ? extractGazetteTermLabel(mainHtml) : null;
  const sourceSha256 = resultsHtml ? await sha256Hex(resultsHtml) : null;

  let parse: GazetteParseResult | null = null;
  let parseThrew = false;
  let parseErrorMessage: string | null = null;
  const edgeRejected = isEdgeRejection(resultsHtml);

  if (resultsHtml && !edgeRejected) {
    try {
      parse = parseGazetteHtml(resultsHtml, {
        termLabel: termLabel ?? '',
        retrievedAt,
        sourceUrl: `${TIMETABLE_SOURCE_RESULTS_URL}?${TIMETABLE_REQUEST_BODY}`,
        sourceSha256: sourceSha256 ?? undefined,
        requestMethod: TIMETABLE_REQUEST_METHOD,
      });
    } catch (error) {
      parseThrew = true;
      parseErrorMessage = error instanceof Error ? error.message.slice(0, 300) : 'parse_exception';
    }
  }

  let parseStatus: TimetableParseStatus;
  let errorCode: string | null = null;
  let errorMessage: string | null = null;
  if (edgeRejected) {
    parseStatus = 'parse_error';
    errorCode = 'source_request_rejected';
    errorMessage = 'AABU edge protection rejected the read-only search request (HTTP 200 rejection page); no timetable rows were returned.';
  } else if (!resultsHtml) {
    parseStatus = 'parse_error';
    errorCode = resultsStatus ? `results_http_${resultsStatus}` : 'results_fetch_failed';
    errorMessage = `Results request failed (${resultsStatus ?? 'network'}); main page: ${mainStatus ?? 'network error'}.`;
  } else if (parseThrew || !parse) {
    parseStatus = 'parse_error';
    errorCode = 'parse_exception';
    errorMessage = parseErrorMessage;
  } else {
    parseStatus = classifyParse(parse);
    if (parseStatus === 'invalid') {
      // The parser already records the specific structural/term issue.
      errorCode = parse.issues.some(issue => /term label/i.test(issue))
        ? 'term_label_missing'
        : 'timetable_invalid_structure';
      errorMessage = parse.issues.slice(0, 6).join(' | ');
    }
  }

  const row = buildSnapshotRow({
    termLabel,
    retrievedAt,
    sourceSha256,
    rawHtmlBytes: resultsHtml ? new TextEncoder().encode(resultsHtml).length : null,
    parse,
    parseStatus,
    errorCode,
    errorMessage,
  });

  const ok = !!resultsHtml && !edgeRejected && !!parse && parse.validForRefresh;
  return {
    ok,
    retrievedAt,
    termLabel,
    sourceSha256,
    mainStatus,
    resultsStatus,
    parse,
    parseStatus,
    rawHtml: resultsHtml,
    errorCode,
    errorMessage,
    row,
  };
}

/**
 * Perform the single bounded GET + POST, parse defensively and build the
 * immutable snapshot row. Never throws for source/parse failures: they are
 * returned as an honest outcome with a row that records the failed attempt.
 */
export async function fetchAndParseTimetable(options: { now?: string; fetchImpl?: typeof fetch } = {}): Promise<TimetableFetchOutcome> {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const retrievedAt = options.now ?? new Date().toISOString();

  // Exactly one GET (term label) and one POST (results), regardless of GET outcome.
  const main = await fetchMainPage(fetchImpl);
  const results = await fetchResults(fetchImpl);

  return processTimetableResponse({
    mainHtml: main.html,
    resultsHtml: results.html,
    mainStatus: main.status,
    resultsStatus: results.status,
    retrievedAt,
  });
}

/**
 * Worker-side refresh: fetch + parse, archive raw HTML best-effort to R2 under
 * the dedicated prefix, insert the immutable D1 row and close the audit run.
 * A source/parse failure still records a failed snapshot row and run; prior
 * snapshots are never updated or deleted.
 */
export async function refreshAndStore(options: {
  triggeredBy?: string;
  triggerSource?: string;
  now?: string;
  storeRawHtml?: boolean;
  fetchImpl?: typeof fetch;
} = {}): Promise<TimetableRefreshResult> {
  const triggeredBy = options.triggeredBy ?? 'system';
  const triggerSource = options.triggerSource ?? 'admin_api';

  let runId: string | null = null;
  try {
    runId = await startRefreshRun(triggeredBy, triggerSource);
  } catch (error) {
    // Audit trail is best-effort; the snapshot insert is the primary record.
    runId = null;
    console.error('timetable refresh run could not be started', { message: error instanceof Error ? error.message : String(error) });
  }

  const outcome = await fetchAndParseTimetable({ now: options.now, fetchImpl: options.fetchImpl });

  let snapshotId: string | null = null;
  let rawHtmlR2Key: string | null = null;
  let storageError: string | null = null;

  try {
    if (outcome.rawHtml && outcome.sourceSha256 && options.storeRawHtml !== false) {
      const archived = await putRawTimetableHtml(outcome.sourceSha256, outcome.rawHtml);
      if (archived) {
        rawHtmlR2Key = archived.key;
        outcome.row.raw_html_r2_key = archived.key;
        outcome.row.raw_html_bytes = archived.bytes;
      }
    }
    const { insertTimetableSnapshot } = await import('./timetable-store.ts');
    snapshotId = await insertTimetableSnapshot(outcome.row);
  } catch (error) {
    storageError = error instanceof Error ? error.message.slice(0, 300) : 'snapshot_insert_failed';
    console.error('timetable snapshot insert failed', { message: storageError });
  }

  if (runId) {
    try {
      const runOutcome = storageError
        ? 'failed'
        : outcome.parseStatus === 'valid'
          ? 'success'
          : outcome.parseStatus === 'partial'
            ? 'partial'
            : 'failed';
      await finishRefreshRun(runId, {
        outcome: runOutcome,
        httpStatusMain: outcome.mainStatus,
        httpStatusResults: outcome.resultsStatus,
        termLabel: outcome.termLabel,
        sourceSha256: outcome.sourceSha256,
        snapshotId,
        errorCode: storageError ? 'storage_failed' : outcome.errorCode,
        errorMessage: storageError ?? outcome.errorMessage,
      });
    } catch (error) {
      console.error('timetable refresh run could not be finished', { message: error instanceof Error ? error.message : String(error) });
    }
  }

  return { ...outcome, runId, snapshotId, stored: !!snapshotId && !storageError, rawHtmlR2Key, storageError };
}
