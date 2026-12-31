import {NextResponse} from 'next/server';
import {currentAdmin} from '../../../../../lib/auth';
import {isPrimaryAdmin} from '../../../../../lib/primary-admin';
import {refreshAndStore} from '../../../../../lib/timetable-source';
import {loadTimetableStatus} from '../../../../../lib/timetable-store';

export const dynamic = 'force-dynamic';

/** Strip the large raw HTML / full course graph from the refresh result. */
function refreshSummary(result: Awaited<ReturnType<typeof refreshAndStore>>) {
  return {
    ok: result.ok,
    stored: result.stored,
    snapshotId: result.snapshotId,
    runId: result.runId,
    termLabel: result.termLabel,
    termKind: result.row?.term_kind ?? null,
    retrievedAt: result.retrievedAt,
    parseStatus: result.parseStatus,
    sourceSha256Prefix: result.sourceSha256 ? result.sourceSha256.slice(0, 12) : null,
    mainStatus: result.mainStatus,
    resultsStatus: result.resultsStatus,
    rawHtmlR2Key: result.rawHtmlR2Key,
    counts: result.row ? {
      dataRows: result.row.data_row_count,
      parsedRows: result.row.parsed_row_count,
      quarantinedRows: result.row.quarantined_row_count,
      missingCodeRows: result.row.missing_code_row_count,
      courses: result.row.course_count,
      sections: result.row.section_count,
      meetings: result.row.meeting_count,
    } : null,
    issues: result.parse?.issues?.slice(0, 8) ?? [],
    warnings: result.parse?.warnings?.slice(0, 8) ?? [],
    errorCode: result.errorCode,
    errorMessage: result.errorMessage,
    storageError: result.storageError,
  };
}

/** Read the current timetable status (primary admin only). */
export async function GET() {
  const admin = await currentAdmin();
  if (!admin) return NextResponse.json({error: 'Unauthorized'}, {status: 401});
  if (!isPrimaryAdmin(admin.admin_users)) return NextResponse.json({error: 'Forbidden'}, {status: 403});
  try {
    const status = await loadTimetableStatus();
    return NextResponse.json(status, {headers: {'Cache-Control': 'no-store'}});
  } catch {
    return NextResponse.json({status: 'load_failed', error: 'timetable_store_unavailable'}, {status: 500});
  }
}

/**
 * One bounded, read-only AABU refresh (GET main + POST search once). Primary
 * admin only. Failures are recorded and leave prior snapshots untouched.
 * This endpoint is never scheduled or called continuously by the app.
 */
export async function POST() {
  const admin = await currentAdmin();
  if (!admin) return NextResponse.json({error: 'Unauthorized'}, {status: 401});
  if (!isPrimaryAdmin(admin.admin_users)) return NextResponse.json({error: 'Forbidden'}, {status: 403});

  const result = await refreshAndStore({
    triggeredBy: `admin:${admin.admin_users.id}`,
    triggerSource: 'admin_api',
  });
  const summary = refreshSummary(result);
  const httpStatus = result.storageError
    ? 500
    : result.stored && (result.parseStatus === 'valid' || result.parseStatus === 'partial')
      ? 200
      : 502;
  return NextResponse.json(summary, {status: httpStatus, headers: {'Cache-Control': 'no-store'}});
}
