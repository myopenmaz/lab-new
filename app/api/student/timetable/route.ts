import {NextResponse} from 'next/server';
import {currentStudent} from '../../../../lib/student-auth';
import {safeLoadTimetableStatus} from '../../../../lib/timetable-store';

export const dynamic = 'force-dynamic';

const SEMESTERS = ['first', 'second', 'summer'] as const;

/**
 * Read-only timetable status for the signed-in student. The response always
 * carries an explicit state (no_snapshot/empty/parse_error/stale/term_mismatch/
 * invalid/partial/ok/load_failed); normalized sections are only included for
 * servable states so stale or wrong-term data can never be rendered as current.
 */
export async function GET(req: Request) {
  const session = await currentStudent();
  if (!session) return NextResponse.json({error: 'Unauthorized'}, {status: 401});

  const url = new URL(req.url);
  const termLabel = url.searchParams.get('termLabel');
  const semesterParam = url.searchParams.get('semester');
  const expectedSemester = (SEMESTERS as readonly string[]).includes(semesterParam || '')
    ? (semesterParam as (typeof SEMESTERS)[number])
    : null;

  const status = await safeLoadTimetableStatus({
    expectedTermLabel: termLabel,
    expectedSemester,
  });
  return NextResponse.json(status, {
    status: status.status === 'load_failed' ? 500 : 200,
    headers: {'Cache-Control': 'no-store'},
  });
}
