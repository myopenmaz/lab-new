'use client';
import {useEffect, useMemo, useState, type FormEvent} from 'react';
import curriculum from '../data/aabu_nursing_curriculum_rules_2024_2025.json';
import {suggestSchedules, type Day, type ScheduleOption, type SchedulePreferences, type SuggestionResult} from '../lib/schedule-suggestions';
import {requirementCourses, strictPassMissing, trackConflict, type AcademicCourse, type Track} from '../lib/academic-planner';
import {semesterFromTermLabel, type GazetteParseResult} from '../lib/gazette-parser';
import type {TimetableStatusResponse} from '../lib/timetable-store';
import type {AcademicProgress} from '../lib/academic-progress';
import './academic-schedule-suggestions.css';

const courses = curriculum.courses as AcademicCourse[];
const courseByCode = new Map(courses.map(course => [course.code, course]));
const dayLabels: Record<Day, string> = {0: 'السبت', 1: 'الأحد', 2: 'الاثنين', 3: 'الثلاثاء', 4: 'الأربعاء', 5: 'الخميس'};
const semesterOptions: Array<{value: 'first' | 'second' | 'summer'; label: string}> = [
  {value: 'first', label: 'الفصل الأول'},
  {value: 'second', label: 'الفصل الثاني'},
  {value: 'summer', label: 'الفصل الصيفي'},
];

function timeLabel(minutes: number) {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}.${String(minutes % 60).padStart(2, '0')}`;
}

function ageText(ageDays: number): string {
  if (!Number.isFinite(ageDays) || ageDays < 0) return 'تاريخ غير معروف';
  if (ageDays === 0) return 'اليوم';
  if (ageDays === 1) return 'قبل يوم واحد';
  if (ageDays === 2) return 'قبل يومين';
  if (ageDays <= 10) return `قبل ${ageDays} أيام`;
  return `قبل ${ageDays} يومًا`;
}

/** Course names behind an unmet strict prior-pass / all-alternatives group. */
function unmetPrerequisiteNames(course: AcademicCourse, completed: ReadonlySet<string>): string[] {
  const names: string[] = [];
  for (const rule of course.requirements) {
    if (!strictPassMissing(rule, completed)) continue;
    for (const code of requirementCourses(rule)) {
      const referenced = courseByCode.get(code);
      names.push(referenced ? referenced.name_ar : code);
    }
  }
  return [...new Set(names)];
}

function UniversitySchedule({option, index, termLabel}: {option: ScheduleOption; index: number; termLabel: string}) {
  return <div className="schedule-suggestions__table-shell"><p className="schedule-suggestions__term">{termLabel}</p><p className="schedule-suggestions__scroll-hint">مرّر الجدول أفقيًا لعرض جميع الأعمدة <span aria-hidden="true">←</span></p><div className="schedule-suggestions__timetable" role="region" tabIndex={0} aria-label={`جدول الجامعة للخيار ${index + 1}؛ يمكن تمريره أفقيًا`}>
    <table><caption>جدول الجامعة للخيار {index + 1} · {termLabel}</caption><colgroup><col className="schedule-col-code" /><col className="schedule-col-name" /><col className="schedule-col-section" /><col className="schedule-col-credits" /><col className="schedule-col-time" /><col className="schedule-col-time" /><col className="schedule-col-days" /><col className="schedule-col-instructor" /></colgroup><thead><tr>{['رقم المادة', 'اسم المادة', 'الشعبة', 'س.م', 'من الساعة', 'إلى الساعة', 'الأيام', 'المدرس'].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead><tbody>
      {option.choices.map(choice => {
        const groups = new Map<string, {start: number; end: number; days: Day[]; instructor: string}>();
        for (const slot of choice.slots) {
          const key = [slot.start, slot.end, slot.instructor].join('|');
          const group = groups.get(key);
          if (group) group.days.push(slot.day);
          else groups.set(key, {start: slot.start, end: slot.end, days: [slot.day], instructor: slot.instructor});
        }
        const meetings = [...groups.values()].sort((a, b) => a.start - b.start || a.days[0] - b.days[0]);
        return meetings.map((meeting, meetingIndex) => <tr key={`${choice.courseCode}:${choice.sectionNumber}:${meetingIndex}`}>
          {meetingIndex === 0 && <><th scope="row" rowSpan={meetings.length} dir="ltr">{choice.courseCode}</th><td rowSpan={meetings.length} className="schedule-suggestions__course-name">{choice.courseName}</td><td rowSpan={meetings.length} dir="ltr">{choice.sectionNumber}</td><td rowSpan={meetings.length} dir="ltr">{choice.credits}</td></>}
          <td dir="ltr">{timeLabel(meeting.start)}</td><td dir="ltr">{timeLabel(meeting.end)}</td><td>{meeting.days.sort((a, b) => a - b).map(day => dayLabels[day]).join('، ')}</td><td>{meeting.instructor || '—'}</td>
        </tr>);
      })}
    </tbody></table>
  </div></div>;
}

const reasonLabels: Record<string, string> = {
  mixed_language_tracks: 'يوجد تعارض بين مساري اللغة. راجع اختيار المسار وتقدمك في الخطة.',
  conflicting_student_status: 'المساق نفسه محدد مكتملًا وقيد الدراسة؛ راجع تقدمك.',
  unknown_student_course: 'يتضمن التقدم مساقًا غير معروف في الخطة.',
  selected_courses_unavailable: 'مساق محدد غير موجود ضمن الشعب المتاحة الصالحة أو لا يستوفي متطلباته المعروفة.',
  no_offered_eligible_courses: 'لا توجد في بيانات الطرح الحالية مساقات تستوفي المتطلبات المعروفة.',
  no_nonconflicting_schedule_within_credit_limits: 'لا يوجد جدول يحقق المتطلبات وحد الساعات دون تعارض في المحاضرات.',
  desired_credits_out_of_range: 'العبء المختار خارج الحد المسموح للفصل.',
  invalid_time_preferences: 'أحد تفضيلات الوقت غير صالح.',
  semester_type_mismatch: 'نوع الفصل المحدد لا يطابق الفصل المنشور في اللقطة.',
  academic_term_mismatch: 'الفصل الدراسي المطلوب لا يطابق فصل اللقطة المحفوظة.',
  timetable_snapshot_stale: 'لقطة الجدول المحفوظة أقدم من سبعة أيام؛ يلزم تحديثها قبل الاعتماد.',
  timetable_snapshot_from_future: 'تاريخ حفظ اللقطة في المستقبل؛ تحقق من ساعة الخادم.',
  timetable_snapshot_invalid: 'لقطة الجدول غير صالحة بنيويًا ولا يمكن استخدامها.',
  timetable_snapshot_corrupt: 'تعذّرت قراءة بيانات اللقطة المخزنة.',
  timetable_empty: 'اللقطة المحفوظة لا تحتوي شعبًا قابلة للاستخدام.',
  timetable_parse_error: 'تعذّرت قراءة صفحة الجدول الواردة من الجامعة في آخر محاولة تحديث.',
  timetable_no_snapshot: 'لا توجد لقطة جدول محفوظة بعد.',
  timetable_partial_coverage: 'اللقطة تغطي جزءًا من الجدول فقط مع عزل صفوف لغياب الهوية أو شذوذ الحقول.',
  latest_refresh_failed: 'آخر محاولة تحديث للجدول فشلت؛ النسخة المعروضة هي آخر لقطة صالحة.',
  search_limit_reached: 'بلغ البحث الحد الأقصى من التركيبات قبل فحصها بالكامل.',
  search_incomplete: 'البحث غير شامل بسبب حد التركيبات.',
};

type UiStatus = 'loading' | 'load_failed' | TimetableStatusResponse['status'];

export default function AcademicScheduleSuggestions({
  progress,
  track,
  initialTimetable = null,
}: {
  progress: Record<string, AcademicProgress>;
  track: Track;
  initialTimetable?: TimetableStatusResponse | null;
}) {
  const [server, setServer] = useState<TimetableStatusResponse | null>(initialTimetable);
  const [loading, setLoading] = useState<boolean>(!initialTimetable);
  const [loadFailed, setLoadFailed] = useState<boolean>(false);
  const [targetSemester, setTargetSemester] = useState<'first' | 'second' | 'summer' | null>(
    initialTimetable?.snapshot?.termKind && initialTimetable.snapshot.termKind !== 'unknown'
      ? initialTimetable.snapshot.termKind
      : null,
  );
  const [preferredCourses, setPreferredCourses] = useState<string[]>([]);
  const [courseChooserOpen, setCourseChooserOpen] = useState(false);
  const [result, setResult] = useState<SuggestionResult | null>(null);
  const [visibleCount, setVisibleCount] = useState(3);
  const [activeIndex, setActiveIndex] = useState(0);

  async function loadStatus(semester: 'first' | 'second' | 'summer' | null) {
    setLoading(true);
    setLoadFailed(false);
    try {
      const query = semester ? `?semester=${encodeURIComponent(semester)}` : '';
      const response = await fetch(`/api/student/timetable${query}`, {headers: {Accept: 'application/json'}, cache: 'no-store'});
      const body = await response.json().catch(() => null);
      if (!body || typeof body.status !== 'string') throw new Error('invalid_timetable_response');
      setServer(body as TimetableStatusResponse);
      if (!semester && body.snapshot?.termKind && body.snapshot.termKind !== 'unknown') {
        setTargetSemester(body.snapshot.termKind);
      }
    } catch {
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!initialTimetable) void loadStatus(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const completedCodes = useMemo(() => new Set(Object.entries(progress).filter(([, status]) => status === 'completed').map(([code]) => code)), [progress]);
  const currentCodes = useMemo(() => new Set(Object.entries(progress).filter(([, status]) => status === 'current').map(([code]) => code)), [progress]);

  const status: UiStatus = loadFailed ? 'load_failed' : loading && !server ? 'loading' : (server?.status ?? 'loading');
  const meta = server?.snapshot ?? null;
  const parse: GazetteParseResult | null = server?.parse ?? null;
  const termLabel = parse?.termLabel ?? meta?.termLabel ?? '';
  const sourceSemester = semesterFromTermLabel(termLabel);
  const servable = (status === 'ok' || status === 'partial') && !!parse && !!sourceSemester;

  const offeredCodes = useMemo(() => new Set(
    (parse?.courses ?? [])
      .filter(course => course.sections.some(section => section.closure === 'not_marked_closed'))
      .map(course => course.code),
  ), [parse]);

  const chooserCourses = useMemo(
    () => courses.filter(course => offeredCodes.has(course.code) && !progress[course.code]),
    [offeredCodes, progress],
  );
  const absentCourses = useMemo(() => courses.filter(course => !offeredCodes.has(course.code)), [offeredCodes]);

  useEffect(() => { setResult(null); setActiveIndex(0); setVisibleCount(3); }, [server, progress, track]);

  function changeSemester(next: 'first' | 'second' | 'summer') {
    setTargetSemester(next);
    setResult(null);
    void loadStatus(next);
  }

  function statusFor(course: AcademicCourse): string {
    if (course.code === '5001128' || course.category === 'remedial_outside_plan') {
      return 'متطلب خاص؛ لا يُتوقع طرحه كشعبة محاضرة عادية.';
    }
    const offering = parse?.courses.find(item => item.code === course.code);
    if (!offering) return 'المساق غير موجود في لقطة الجدول الحالية الصالحة؛ تحقّق من الجامعة بشأن طرحه.';
    const open = offering.sections.some(section => section.closure === 'not_marked_closed');
    if (!open) return 'المساق موجود لكن شعبه مغلقة أو حالة الشعبة غير مؤكدة في اللقطة.';
    return 'لا توجد شعب متاحة لهذا المساق ضمن اختيارات الجدول الحالية.';
  }

  function generate(event: FormEvent) {
    event.preventDefault();
    if (!servable || !parse || !sourceSemester) return;
    const preferences: SchedulePreferences = {
      completed: [...completedCodes],
      current: [...currentCodes],
      track,
      termLabel: parse.termLabel,
      semester: sourceSemester,
      desiredCredits: sourceSemester === 'summer' ? 7 : 15,
      requiredCourses: preferredCourses.filter(code => !progress[code]),
      reduceGaps: true,
      balanceWorkload: true,
    };
    setVisibleCount(3);
    setActiveIndex(0);
    setResult(suggestSchedules(courses, parse, preferences));
  }

  const active = result?.options[activeIndex];
  const coverageCounts = meta?.counts ?? null;

  return <section id="schedule-suggestions" className="schedule-suggestions" aria-labelledby="schedule-heading" dir="rtl" data-timetable-status={status} data-snapshot-term={meta?.termLabel ?? undefined} data-snapshot-age-days={meta?.ageDays ?? undefined}>
    <header className="schedule-suggestions__header"><span className="schedule-suggestions__eyebrow">CBC · المخطط الأكاديمي</span><h2 id="schedule-heading">اقتراح الجدول الدراسي</h2><p>اختر المساقات التي ترغب بدراستها، وسنقترح لك جداول مناسبة دون تعارض، اعتمادًا على لقطة رسمية محفوظة لجدول الجامعة.</p></header>

    <div className="schedule-suggestions__context">
      <div className="schedule-suggestions__context-term">
        {meta
          ? <p className="schedule-suggestions__source">مصدر اللقطة: <a href="https://web2.aabu.edu.jo/nara/reg/MatProgram/mat_program_main.jsp" target="_blank" rel="noopener noreferrer">جدول الجامعة العام</a> · <strong>{meta.termLabel ?? 'تعذّر استخراج الفصل'}</strong> · حُفظت <time dir="ltr" dateTime={meta.retrievedAt}>{meta.retrievedAt.slice(0, 10)}</time> · <span>{ageText(meta.ageDays)}</span>{meta.sourceSha256Prefix ? <span dir="ltr" className="schedule-suggestions__sha" title="بصمة SHA-256 لمصدر HTML">{meta.sourceSha256Prefix}…</span> : null}</p>
          : <p className="schedule-suggestions__source">مصدر الجدول: <a href="https://web2.aabu.edu.jo/nara/reg/MatProgram/mat_program_main.jsp" target="_blank" rel="noopener noreferrer">جدول الجامعة العام</a></p>}
        <label className="schedule-suggestions__term-select">الفصل المستهدف
          <select value={targetSemester ?? ''} onChange={event => changeSemester(event.target.value as 'first' | 'second' | 'summer')} aria-label="الفصل الدراسي المستهدف">
            <option value="" disabled>اختر الفصل</option>
            {semesterOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </label>
        <button type="button" className="schedule-suggestions__reload" onClick={() => void loadStatus(targetSemester)} disabled={loading}>{loading ? 'جارٍ التحميل…' : 'إعادة تحميل الحالة'}</button>
      </div>
    </div>

    {status === 'loading' && <p className="schedule-suggestions__state" role="status" aria-live="polite">جارٍ تحميل حالة الجدول من الخادم…</p>}

    {status === 'load_failed' && <div className="schedule-suggestions__state schedule-suggestions__state--error" role="alert"><strong>تعذّر الاتصال بخدمة الجدول.</strong><span>لم نتمكن من تحميل حالة اللقطة. لا تُنشأ اقتراحات من بيانات محلية قديمة.</span><button type="button" onClick={() => void loadStatus(targetSemester)}>إعادة المحاولة</button></div>}

    {status === 'no_snapshot' && <div className="schedule-suggestions__state" role="status"><strong>لا توجد لقطة جدول محفوظة بعد.</strong><span>يجب تحديث الجدول من مصدر الجامعة عبر مشرف أول أو سكربت التحديث قبل عرض الشعب أو اقتراح الجداول. لن نستخدم نسخة تجريبية أو بيانات مختلقة.</span></div>}

    {status === 'parse_error' && <div className="schedule-suggestions__state schedule-suggestions__state--error" role="alert"><strong>تعذّرت قراءة جدول الجامعة في آخر محاولة تحديث.</strong>{meta?.errorMessage ? <span>{meta.errorMessage}</span> : null}{meta?.issues?.length ? <ul>{meta.issues.slice(0, 5).map(issue => <li key={issue}>{issue}</li>)}</ul> : <span>بنية الصفحة الواردة غير متوقعة. تبقى اللقطات السابقة — إن وجدت — محفوظة دون تعديل.</span>}</div>}

    {status === 'invalid' && <div className="schedule-suggestions__state schedule-suggestions__state--error" role="alert"><strong>اللقطة المحفوظة غير صالحة للاعتماد.</strong><span>فشل فحص بنية الأعمدة أو إجمالي الصفوف أو هوية الفصل، لذلك لن تُستخدم الشعب في الاقتراح.</span>{meta?.issues?.length ? <ul>{meta.issues.slice(0, 6).map(issue => <li key={issue}>{issue}</li>)}</ul> : null}</div>}

    {status === 'empty' && <div className="schedule-suggestions__state" role="status"><strong>اللقطة المحفوظة لا تحتوي شعبًا قابلة للاستخدام.</strong><span>عدد الصفوف المقروءة {coverageCounts?.parsedRows ?? 0} من أصل {coverageCounts?.dataRows ?? 0}؛ قد تكون الصفوف بلا أرقام مواد أو حقول أساسية. راجع الجامعة أو حدّث اللقطة.</span></div>}

    {status === 'stale' && <div className="schedule-suggestions__state schedule-suggestions__state--warning" role="alert"><strong>لقطة الجدول قديمة ({meta ? ageText(meta.ageDays) : ''}).</strong><span>تاريخ الحفظ <time dir="ltr" dateTime={meta?.retrievedAt}>{meta?.retrievedAt.slice(0, 10)}</time> وفصلها {meta?.termLabel ?? 'غير معروف'}. لا تُعرض الشعب القديمة كجدول حالي ولا يُسمح بتوليد اقتراحات منها حتى يحدّث المشرف اللقطة.</span></div>}

    {status === 'term_mismatch' && <div className="schedule-suggestions__state schedule-suggestions__state--warning" role="alert"><strong>الفصل المطلوب لا يطابق فصل اللقطة المتاحة.</strong><span>الفصل المستهدف: {semesterOptions.find(option => option.value === (server?.expectedSemester ?? targetSemester))?.label ?? 'غير محدد'}؛ فصل اللقطة المحفوظة: {meta?.termLabel ?? 'غير معروف'} ({meta ? ageText(meta.ageDays) : ''}). لن نعرض شعب فصل مختلف على أنها الفصل الحالي.</span></div>}

    {status === 'partial' && <p className="schedule-suggestions__warning" role="note">لقطة جزئية صالحة: قُرئ {coverageCounts?.parsedRows ?? meta?.counts.parsedRows} صفًا من {coverageCounts?.dataRows ?? meta?.counts.dataRows}، وعُزل {coverageCounts?.quarantinedRows ?? meta?.counts.quarantinedRows} صفًا ({coverageCounts?.missingCodeRows ?? meta?.counts.missingCodeRows} بلا رقم مادة) دون حذفها أو تخمين هويتها. قد تغيب شعب عن الاقتراح؛ راجع الجامعة قبل التسجيل.</p>}

    {server?.reasons.includes('latest_refresh_failed') && status !== 'parse_error' && status !== 'invalid' && <p className="schedule-suggestions__warning" role="status">فشل آخر تحديث للجدول؛ المعروض آخر لقطة صالحة ({meta ? ageText(meta.ageDays) : ''}).</p>}

    {servable && parse && <form onSubmit={generate} className="schedule-suggestions__form">
      <details className="schedule-suggestions__course-selection" onToggle={event => setCourseChooserOpen(event.currentTarget.open)}>
        <summary>المساقات المطلوبة <span>اختياري</span></summary>
        {courseChooserOpen && <>
          <p>كل مساق تحدده سيظهر في جميع الجداول المقترحة. المساقات ذات المتطلب السابق غير المستوفى أو تعارض المسار معطّلة حتى لا نقترح تسجيلًا غير صالح.</p>
          <div className="schedule-suggestions__course-prefs">
            {chooserCourses.map(course => {
              const prereqNames = unmetPrerequisiteNames(course, completedCodes);
              const trackBlocked = trackConflict(new Set([...completedCodes, ...currentCodes]), new Set([course.code]), track);
              const remedial = course.category === 'remedial_outside_plan';
              const disabled = remedial || trackBlocked || prereqNames.length > 0;
              const reason = remedial
                ? 'مساق استدراكي خارج ساعات الخطة؛ لا يُضاف تلقائيًا.'
                : trackBlocked
                  ? 'يتعارض مع مسار اللغة المحدد أو تقدمك.'
                  : prereqNames.length
                    ? `متطلب سابق غير مستوفى: ${prereqNames.slice(0, 3).join('، ')}${prereqNames.length > 3 ? '…' : ''}`
                    : '';
              return <label key={course.code} className={disabled ? 'schedule-suggestions__course-option--blocked' : undefined} title={reason || undefined}>
                <input type="checkbox" checked={!disabled && preferredCourses.includes(course.code)} disabled={disabled} onChange={() => setPreferredCourses(old => old.includes(course.code) ? old.filter(code => code !== course.code) : [...old, course.code])} />
                <span className="schedule-suggestions__course-option-text">{course.name_ar} <bdi dir="ltr">({course.code})</bdi>{reason ? <small>{reason}</small> : null}</span>
              </label>;
            })}
          </div>
          {!chooserCourses.length && <p>لا توجد مساقات متبقية ذات شعب مفتوحة في اللقطة الحالية.</p>}
        </>}
      </details>

      <details className="schedule-suggestions__status"><summary>حالة المساقات غير الموجودة أو المغلقة أو غير المؤكدة ({absentCourses.length})</summary><ul>{absentCourses.map(course => <li key={course.code}><bdi dir="ltr">{course.code}</bdi> · {course.name_ar}: {statusFor(course)}</li>)}</ul></details>

      <button type="submit" disabled={!servable} aria-describedby={!sourceSemester ? 'schedule-semester-error' : undefined}>اقتراح جدول مناسب <span aria-hidden="true">←</span></button>
      {!sourceSemester && <p className="schedule-suggestions__warning" id="schedule-semester-error">تعذّر تحديد نوع الفصل من بيانات الطرح؛ لا يمكن حساب حدود الساعات.</p>}
    </form>}

    {result && <div className="schedule-suggestions__results" id="schedule-results">
      <p className="schedule-suggestions__result-status" role="status" aria-live="polite">{result.options.length ? `عُثر على ${result.options.length} جدولًا صالحًا وفق البيانات المتاحة.` : result.status === 'source_unusable' ? 'لا يمكن استخدام بيانات الطرح الحالية.' : 'لم يُعثر على جدول صالح ضمن البيانات الحالية.'}</p>
      {result.reasons.filter(reason => reasonLabels[reason]).map(reason => <p key={reason} className="schedule-suggestions__reason">{reasonLabels[reason]}</p>)}
      {result.status === 'source_unusable' && <p className="schedule-suggestions__warning">بيانات الطرح غير صالحة أو متجاوزة حد الصلاحية. يلزم توفير لقطة رسمية حديثة قبل إنشاء الاقتراحات.</p>}
      {result.status === 'no_verified_schedule_found' && <p className="schedule-suggestions__warning">توقف البحث قبل فحص جميع التركيبات؛ لم يُعثر على جدول في الجزء المفحوص.</p>}
      {result.status === 'no_valid_schedule' && <p className="schedule-suggestions__warning">تحقق من تقدمك وحد الساعات ونطاق بيانات الطرح. لن نضيف شعبًا غير منشورة لإكمال الجدول.</p>}
      {result.truncated && <p className="schedule-suggestions__warning">البحث غير شامل. الجداول المعروضة فقط هي التي اجتازت الفحص.</p>}
      {active && <>
        <div className="schedule-suggestions__result-head"><div><span className="schedule-suggestions__eyebrow">الجدول المقترح</span><h3>الخيار {activeIndex + 1} من {Math.min(visibleCount, result.options.length)}</h3></div><span className="schedule-suggestions__valid">دون تعارض</span></div>
        <div className="schedule-suggestions__option-nav" role="group" aria-label="خيارات الجدول">{result.options.slice(0, visibleCount).map((_, index) => <button key={index} type="button" aria-pressed={activeIndex === index} onClick={() => setActiveIndex(index)}>الخيار {index + 1}</button>)}{result.options.length > visibleCount && <button type="button" className="schedule-suggestions__more" onClick={() => setVisibleCount(count => Math.min(count + 3, result.options.length))}>عرض المزيد</button>}</div>
        <article className="schedule-suggestions__option" aria-label={`الخيار ${activeIndex + 1}`}><div className="schedule-suggestions__metrics"><span><strong>{active.credits}</strong> ساعة معتمدة</span><span><strong>{active.locationListedDays.length}</strong> أيام حضور محددة</span><span>دون تعارض</span></div><UniversitySchedule option={active} index={activeIndex} termLabel={termLabel} /><details className="schedule-suggestions__details"><summary>المساقات والشعب <span>({active.choices.length})</span></summary><ul>{active.choices.map(choice => <li key={choice.courseCode}><strong>{choice.courseName}</strong><span><bdi dir="ltr">{choice.courseCode}</bdi> · شعبة <bdi dir="ltr">{choice.sectionNumber}</bdi> · {choice.credits} ساعات</span></li>)}</ul></details><p className="schedule-suggestions__caution">تحتاج المقاعد ومواقع التدريب وإمكان الانتقال بين القاعات إلى تأكيد من الجامعة. اللقطة لا تثبت حالة التسجيل أو المقاعد.</p></article>
      </>}
    </div>}
  </section>;
}
