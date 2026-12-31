import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseGazetteHtml,
  extractGazetteTermLabel,
  normalizeTimeToken,
  anomalousDayTokens,
  normalizeCourseCode,
  semesterFromTermLabel,
} from '../lib/gazette-parser.ts';

const TERM = 'الفصل الدراسي الثاني 2026 / 2027';
const META = {termLabel: TERM, retrievedAt: '2026-12-31T12:00:00.000Z', sourceUrl: 'https://example.test/results', sourceSha256: 'sha-fixture', requestMethod: 'POST'};

const HEADER = `<thead><tr>
<th scope="col">رقم المادة</th><th scope="col">اسم المادة</th><th scope="col">الشعبة</th><th scope="col">س معتمدة</th>
<th scope="col" colspan="2">الوقت</th><th scope="col">الايام</th><th scope="col">مدرس المادة</th><th scope="col">القاعة</th><th scope="col">ملاحظات</th><th scope="col"></th>
<!-- <th scope="col">حالة الشعبة</th> -->
</tr></thead>`;

/** A canonical 11-cell body row. Pass code:'' to omit the code cell entirely (current source shape). */
function bodyRow({code = '102152', name = 'مادة', section = '1', credits = '3', start = '10.00 AM', end = '11.30 AM', days = 'ثن ربع', instructor = 'مدرس', room = '233غز', notes = 'وجاهي', extra = '', codeRowspan = 0, notesColspan = 0} = {}) {
  const codeCell = code
    ? `<th scope="row"${codeRowspan > 1 ? ` rowspan="${codeRowspan}"` : ''}>${code}</th>`
    : '';
  const notesCell = notesColspan > 1 ? `<td colspan="${notesColspan}">${notes}</td>` : `<td>${notes}</td>`;
  const extraCell = notesColspan > 1 ? '' : `<td>${extra}</td>`;
  return `<tr class="odd">${codeCell}<td>${name}</td><td>${section}</td><td>${credits}</td><td>${start}</td><td>${end}</td><td>${days}</td><td>${instructor}</td><td>${room}</td>${notesCell}${extraCell}</tr>`;
}

function table(rows, {total, header = HEADER, tfoot = true} = {}) {
  const count = total ?? rows.length;
  const foot = tfoot ? `<tfoot><tr><td colspan="11">المجموع = ${count}</td></tr></tfoot>` : '';
  return `<table id="REDANDBLACK">${header}<tbody>${rows.join('')}</tbody>${foot}</table>`;
}

function parse(rows, options = {}) {
  return parseGazetteHtml(table(rows, options), {...META, ...(options.metadata || {})});
}

test('clean 11-column fixture parses all rows as full coverage with matching tfoot', () => {
  const html = table([
    bodyRow({code: '102152', name: 'فقه العبادات'}),
    bodyRow({code: '201322', name: 'قانون تجاري', days: 'حد ثل', start: '1.00 PM', end: '2.30 PM', notes: 'مدمج'}),
    bodyRow({code: '5001100', name: 'ثقافة', days: 'حد ثل خمس', start: '6.00 PM', end: '7.00 PM', room: 'Online', notes: 'عن بعد'}),
  ]);
  const result = parseGazetteHtml(html, META);
  assert.equal(result.issues.length, 0, JSON.stringify(result.issues));
  assert.equal(result.validForRefresh, true);
  assert.equal(result.coverage, 'full');
  assert.equal(result.dataRowCount, 3);
  assert.equal(result.parsedRowCount, 3);
  assert.equal(result.courses.length, 3);
  assert.equal(result.summaryTotal, 3);
  assert.equal(result.summaryMatched, true);
  assert.equal(result.headerValidation.anchorsInOrder, true);
  assert.equal(result.headerValidation.mappedFromHeader, true);
  assert.equal(result.headerValidation.statusColumnCommented, true);
  assert.equal(result.headerValidation.columnCount, 11);
  assert.equal(result.sourceSha256, 'sha-fixture');
  assert.equal(result.requestMethod, 'POST');
  assert.equal(result.sourceAudit.totalRows, 3);
  assert.equal(result.sourceAudit.summaryMatched, true);
});

test('current-source shape: ~42% code-less rows are quarantined with counts, not fatal', () => {
  const rows = [];
  for (let i = 0; i < 7; i++) rows.push(bodyRow({code: `10000${i}`, name: `مادة مرقمة ${i}`, days: i % 2 ? 'حد ثل' : 'ثن ربع'}));
  for (let i = 0; i < 5; i++) rows.push(bodyRow({code: '', name: `مادة بلا كود ${i}`, section: String(i + 1), days: 'حد ثل'}));
  const result = parse(rows, {total: 12});
  assert.equal(result.dataRowCount, 12);
  assert.equal(result.parsedRowCount, 7);
  assert.equal(result.missingCodeRowCount, 5);
  assert.equal(result.quarantinedRowCount, 5);
  assert.equal(result.unrecognizedRows.length, 5);
  assert.ok(result.unrecognizedRows.every(row => row.category === 'missing_code'));
  assert.equal(result.sourceAudit.quarantinedByReason.missing_code, 5);
  assert.equal(result.sourceAudit.unresolvedRows, 5);
  assert.equal(result.summaryMatched, true);
  assert.equal(result.validForRefresh, true, 'partial policy keeps the validated coded subset usable');
  assert.equal(result.coverage, 'partial');
  assert.equal(result.courses.length, 7);
  // Quarantined rows never become courses.
  assert.ok(result.courses.every(course => /^\d+$/.test(course.code)));
});

test('tfoot total mismatch is a structural failure even when rows parse', () => {
  const result = parse([bodyRow({}), bodyRow({code: '201322'})], {total: 99});
  assert.equal(result.summaryTotal, 99);
  assert.equal(result.summaryMatched, false);
  assert.ok(result.issues.some(issue => /summary total/i.test(issue)));
  assert.equal(result.validForRefresh, false);
  assert.equal(result.coverage, 'invalid');
});

test('missing tfoot total is a warning, not a silent cross-check', () => {
  const result = parse([bodyRow({})], {tfoot: false});
  assert.equal(result.summaryTotal, null);
  assert.equal(result.summaryMatched, undefined);
  assert.ok(result.warnings.some(w => /tfoot/i.test(w)));
  assert.equal(result.validForRefresh, true);
});

test('reordered headers fail order validation and refresh validity', () => {
  const reordered = `<thead><tr>
<th scope="col">رقم المادة</th><th scope="col">اسم المادة</th><th scope="col">الشعبة</th><th scope="col">س معتمدة</th>
<th scope="col">الايام</th><th scope="col" colspan="2">الوقت</th><th scope="col">مدرس المادة</th><th scope="col">القاعة</th><th scope="col">ملاحظات</th><th scope="col"></th>
</tr></thead>`;
  const result = parse([bodyRow({})], {header: reordered});
  assert.equal(result.headerValidation.anchorsInOrder, false);
  assert.ok(result.issues.some(issue => /unexpected order|missing expected/i.test(issue)));
  assert.equal(result.validForRefresh, false);
});

test('uncommented status column is detected as not commented', () => {
  const header = HEADER.replace('<!-- <th scope="col">حالة الشعبة</th> -->', '<th scope="col">حالة الشعبة</th>');
  const result = parseGazetteHtml(table([bodyRow({})], {header}), META);
  assert.equal(result.headerValidation.statusColumnCommented, false);
});

test('malformed times and anomalous day tokens are flagged on the meeting without dropping the row', () => {
  const result = parse([bodyRow({code: '300001', start: '99.99 XM', end: '25.00 PM', days: '208حق'})]);
  assert.equal(result.dataRowCount, 1);
  assert.equal(result.parsedRowCount, 1);
  const meeting = result.courses[0].sections[0].meetings[0];
  assert.ok(meeting.anomalies.includes('malformed_start_time'));
  assert.ok(meeting.anomalies.includes('malformed_end_time'));
  assert.ok(meeting.anomalies.some(a => a.startsWith('unrecognized_day_tokens')));
  assert.equal(result.sourceAudit.anomalousMeetingRows, 1);
  assert.equal(result.coverage, 'partial');
  assert.equal(result.validForRefresh, true);
});

test('Arabic-Indic digits and bidi marks normalize in codes and times', () => {
  assert.equal(normalizeCourseCode('١٠٢١٥٢'), '102152');
  assert.equal(normalizeCourseCode('102152\u200e'), '102152');
  assert.deepEqual(normalizeTimeToken('١٠.٠٠ AM'), {minutes: 600, normalized: '10:00'});
  assert.equal(normalizeTimeToken('12.00 AM'), null);
  assert.deepEqual(anomalousDayTokens('حد ثل'), []);
  assert.deepEqual(anomalousDayTokens('Online'), []);
  assert.ok(anomalousDayTokens('مختبر الكيمياء').length > 0);
  const result = parse([bodyRow({code: '٥٠٠١١٠٠', days: 'حد ثل'})]);
  assert.equal(result.courses[0].code, '5001100');
});

test('closure is closed / open / unknown honestly from notes', () => {
  const result = parse([
    bodyRow({code: '1', notes: 'وجاهي مغلقة'}),
    bodyRow({code: '2', notes: 'مدمج'}),
    bodyRow({code: '3', notes: ''}),
  ]);
  const byCode = Object.fromEntries(result.courses.map(c => [c.code, c.sections[0].closure]));
  assert.equal(byCode['1'], 'closed');
  assert.equal(byCode['2'], 'not_marked_closed');
  assert.equal(byCode['3'], 'unknown');
});

test('duplicate meetings are quarantined instead of double counted', () => {
  const result = parse([
    bodyRow({code: '100', section: '1', days: 'حد', start: '8.00 AM', end: '9.00 AM'}),
    bodyRow({code: '100', section: '1', days: 'حد', start: '8.00 AM', end: '9.00 AM'}),
  ]);
  assert.equal(result.dataRowCount, 2);
  assert.equal(result.parsedRowCount, 1);
  assert.equal(result.unrecognizedRows[0].category, 'duplicate_meeting');
  assert.equal(result.courses[0].sections[0].meetings.length, 1);
});

test('rowspan code cell is inherited by the following row', () => {
  const result = parse([
    bodyRow({code: '102152', codeRowspan: 2, section: '1', days: 'حد', start: '8.00 AM', end: '9.00 AM'}),
    bodyRow({code: '', section: '1', days: 'ثن', start: '8.00 AM', end: '9.00 AM'}),
  ]);
  // The second row is covered by the rowspan code, so it is not a missing-code row.
  assert.equal(result.missingCodeRowCount ?? 0, 0);
  assert.equal(result.parsedRowCount, 2);
  assert.equal(result.courses.length, 1);
  assert.equal(result.courses[0].sections[0].meetings.length, 2);
});

test('colspan on a trailing notes cell keeps positional mapping stable', () => {
  const result = parse([bodyRow({code: '102152', notes: 'وجاهي', notesColspan: 2})]);
  assert.equal(result.parsedRowCount, 1);
  assert.equal(result.courses[0].sections[0].notes, 'وجاهي');
});

test('term extraction reads title/headings and normalizes Arabic digits', () => {
  const main = `<html><head><title>جامعة آل البيت | الفصل الدراسي الثاني 2026 / 2027</title></head><body><h3>الفصل الدراسي الثاني 2026 / 2027</h3></body></html>`;
  assert.equal(extractGazetteTermLabel(main), 'الفصل الدراسي الثاني 2026 / 2027');
  const arabicDigits = main.replace('2026', '٢٠٢٦').replace('2027', '٢٠٢٧');
  assert.equal(extractGazetteTermLabel(arabicDigits), 'الفصل الدراسي الثاني 2026 / 2027');
  assert.equal(extractGazetteTermLabel('<html><body>no term here</body></html>'), null);
  assert.equal(semesterFromTermLabel('الفصل الصيفي 2026 / 2027'), 'summer');
  assert.equal(semesterFromTermLabel('الفصل الدراسي الأول 2026 / 2027'), 'first');
  assert.equal(semesterFromTermLabel('غير معروف'), null);
});

test('missing table and empty html return invalid results without throwing', () => {
  const noTable = parseGazetteHtml('<html><body>nothing</body></html>', META);
  assert.equal(noTable.validForRefresh, false);
  assert.ok(noTable.issues.some(i => /REDANDBLACK/.test(i)));
  const empty = parseGazetteHtml('', META);
  assert.equal(empty.validForRefresh, false);
  assert.ok(empty.issues.length > 0);
});

test('missing term label is a structural issue that blocks refresh', () => {
  const result = parseGazetteHtml(table([bodyRow({})]), {...META, termLabel: ''});
  assert.equal(result.validForRefresh, false);
  assert.ok(result.issues.some(i => /term label/i.test(i)));
});
