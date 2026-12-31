/**
 * Read-only parser for the public AABU timetable table (`#REDANDBLACK`).
 *
 * No network, storage or clock side effects live here. The parser is deliberately
 * conservative: structural problems (missing table/header, reordered columns,
 * tfoot total mismatch, incomplete rows) make a result non-refreshable, while
 * per-row source defects (missing course code, anomalous day/time cells,
 * duplicate meetings) are *quarantined with counts* instead of silently dropped.
 *
 * Quarantine is not a parse failure under the explicit partial-coverage policy:
 * the current live source omits the course-code cell on roughly 42% of rows, so
 * rejecting every unrecognized row would make the honest validated subset
 * unusable. Quarantined rows never become courses/sections and are never joined
 * to the curriculum. No rows are fabricated.
 */

export type GazetteMeeting = {
  daysRaw: string;
  startRaw: string;
  endRaw: string;
  instructor: string;
  room: string;
  rowNumber: number;
  /** Non-fatal source anomalies detected on this meeting (e.g. malformed time). */
  anomalies?: string[];
};

export type GazetteSection = {
  courseCode: string;
  number: string;
  credits: number;
  notes: string;
  extra: string;
  closure: 'closed' | 'not_marked_closed' | 'unknown';
  meetings: GazetteMeeting[];
};

export type GazetteCourse = {
  code: string;
  nameAr: string;
  sections: GazetteSection[];
};

/** Stable quarantine categories. The `reason` string stays human-readable. */
export type GazetteQuarantineCategory =
  | 'missing_code'
  | 'invalid_code'
  | 'missing_required_field'
  | 'invalid_credits'
  | 'malformed_time'
  | 'anomalous_days'
  | 'duplicate_meeting'
  | 'section_conflict'
  | 'structural'
  | 'row_incomplete';

export type GazetteUnrecognizedRow = {
  rowNumber: number;
  reason: string;
  category?: GazetteQuarantineCategory;
  detail?: string;
  cells: string[];
};

export type GazetteHeaderValidation = {
  found: boolean;
  /** Logical column count after expanding colspan (canonical verified layout = 11). */
  columnCount: number;
  /** Ordered, normalized header labels (one entry per header cell, colspans expanded). */
  labels: string[];
  /** True when every expected anchor label was found in the verified order. */
  anchorsInOrder: boolean;
  /** True when the section-status column exists only inside an HTML comment. */
  statusColumnCommented: boolean;
  /** True when body cells are mapped through header-derived indices. */
  mappedFromHeader: boolean;
  issues: string[];
};

export type GazetteCoverage = 'full' | 'partial' | 'verified_curriculum_subset' | 'invalid';

export type GazetteSourceAudit = {
  totalRows: number;
  unresolvedRows: number;
  unresolvedRowNumbers: number[];
  rejectedOutsideCurriculum?: number;
  sourceSha256?: string;
  requestMethod?: string;
  summaryTotal?: number | null;
  summaryMatched?: boolean;
  missingCodeRows?: number;
  quarantinedByReason?: Record<string, number>;
  anomalousMeetingRows?: number;
};

export type GazetteParseResult = {
  termLabel: string;
  retrievedAt: string;
  sourceUrl: string;
  /** HTTP method used for the data request (the search endpoint is POST). */
  requestMethod?: string;
  /** SHA-256 hex of the raw results HTML, supplied by the fetch layer. */
  sourceSha256?: string;
  courses: GazetteCourse[];
  dataRowCount: number;
  parsedRowCount: number;
  /** Rows preserved for review instead of being turned into sections. */
  unrecognizedRows: GazetteUnrecognizedRow[];
  /** Count of quarantined rows (mirrors unrecognizedRows.length for new parses). */
  quarantinedRowCount?: number;
  missingCodeRowCount?: number;
  issues: string[];
  /** Non-fatal warnings (e.g. missing tfoot total, header fallback mapping). */
  warnings?: string[];
  validForRefresh: boolean;
  coverage?: GazetteCoverage;
  headerValidation?: GazetteHeaderValidation;
  summaryTotal?: number | null;
  summaryMatched?: boolean;
  sourceAudit?: GazetteSourceAudit;
};

/** Formatting only: retain the entire identifier, including leading zeros. */
export function normalizeCourseCode(value: string): string {
  return stripBidi(value)
    .replace(/[٠-٩۰-۹]/g, digit => String(digit.codePointAt(0)! - (digit.codePointAt(0)! <= 0x669 ? 0x660 : 0x6f0)))
    .trim();
}

/** Convert Arabic-Indic / extended Arabic-Indic digits to ASCII without other changes. */
export function normalizeDigits(value: string): string {
  return value.replace(/[٠-٩۰-۹]/g, digit =>
    String(digit.codePointAt(0)! - (digit.codePointAt(0)! <= 0x669 ? 0x660 : 0x6f0)));
}

/** Remove bidi embedding/control marks that can split codes, times and day tokens. */
export function stripBidi(value: string): string {
  return value.replace(/[\u200e\u200f\u061c\u202a-\u202e\u2066-\u2069]/g, '');
}

/** Map a term label to its semester kind. Returns null when the label is unrecognized. */
export function semesterFromTermLabel(termLabel: string | null | undefined): 'first' | 'second' | 'summer' | null {
  if (!termLabel) return null;
  if (/الصيف|الصيفي/.test(termLabel)) return 'summer';
  if (/الثاني|الثانى/.test(termLabel)) return 'second';
  if (/الأول|الاول/.test(termLabel)) return 'first';
  return null;
}

const TABLE_ID = 'REDANDBLACK';
/** Canonical verified body layout: code, name, section, credits, start, end, days, instructor, room, notes, trailing-empty. */
const CANONICAL_COLUMN_COUNT = 11;
const CANONICAL_MAP = {
  code: 0, name: 1, section: 2, credits: 3, start: 4, end: 5,
  days: 6, instructor: 7, room: 8, notes: 9, extra: 10,
} as const;

type HeaderAnchorKey = 'code' | 'name' | 'section' | 'credits' | 'time' | 'days' | 'instructor' | 'room' | 'notes';

const HEADER_ANCHORS: Array<{ key: HeaderAnchorKey; patterns: RegExp[] }> = [
  { key: 'code', patterns: [/رقم\s*المادة/, /رمز\s*المادة/, /رقم\s*المقرر/] },
  { key: 'name', patterns: [/اسم\s*المادة/, /اسم\s*المقرر/, /عنوان\s*المادة/] },
  { key: 'section', patterns: [/الشعبة/, /الشعبه/, /رقم\s*الشعب/] },
  { key: 'credits', patterns: [/س\s*معتمدة/, /ساعات?\s*معتمدة/, /الساعات\s*المعتمدة/] },
  { key: 'time', patterns: [/الوقت/, /من\s*الساعة/, /وقت\s*المحاضرة/] },
  { key: 'days', patterns: [/الايام/, /الأيام/, /ايام\s*الاسبوع/, /أيام/] },
  { key: 'instructor', patterns: [/مدرس\s*المادة/, /اسم\s*المدرس/, /المدرس/] },
  { key: 'room', patterns: [/القاعة/, /القاعه/, /الغرفة/, /رقم\s*القاعة/] },
  { key: 'notes', patterns: [/ملاحظات/, /ملاحظة/, /ملاحظه/] },
];

const KNOWN_DAY_TOKENS = new Set(['سبت', 'حد', 'اثن', 'ثن', 'ثل', 'ربع', 'خمس', 'جمع', 'جمعة']);
const DELIVERY_DAY_TOKENS = /^(online|on-?line|عن\s*بعد|عن\s*بُعد|عن\s*بعد\s*مباشر|متزامن|غير\s*متزامن)$/i;
const TIME_PATTERN = /^(\d{1,2})[.:](\d{2})\s*(AM|PM|ص|م)?$/i;

function decodeEntities(value: string): string {
  return value.replace(/&(#(?:x[0-9a-f]+|\d+)|[a-z]+);/gi, (whole, entity: string) => {
    if (entity.startsWith('#')) {
      const hex = entity[1]?.toLowerCase() === 'x';
      const codepoint = Number.parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10);
      return Number.isFinite(codepoint) && codepoint >= 0 && codepoint <= 0x10ffff
        && !(codepoint >= 0xd800 && codepoint <= 0xdfff)
        ? String.fromCodePoint(codepoint) : whole;
    }
    const named: Record<string, string> = {
      nbsp: ' ', amp: '&', quot: '"', apos: "'", lt: '<', gt: '>',
    };
    return named[entity.toLowerCase()] ?? whole;
  });
}

function textFromHtml(value: string): string {
  return normalizeDigits(stripBidi(decodeEntities(value.replace(/<[^>]*>/g, ' '))))
    .replace(/\s+/g, ' ').trim();
}

type RowSpan = { value: string; remaining: number };

type ExtractedRow = {
  cells: (string | undefined)[];
  issue: string | null;
  groupStart: boolean;
  blankContinuation: boolean;
  /** Number of <td>/<th> opening cells encountered (before span expansion). */
  cellElementCount: number;
};

/**
 * Expand a table row into logical columns. Active rowspans fill their column
 * first; each cell then occupies the next free column and honours colspan by
 * marking the spanned columns occupied. The verified source has no tbody merges,
 * but tolerance here prevents a single merged cell from discarding a whole row.
 */
function cellsFromRow(row: string, spans: (RowSpan | null)[], columnCount: number): ExtractedRow {
  const cells: (string | undefined)[] = Array.from({ length: columnCount });
  let cellElementCount = 0;
  let issue: string | null = null;
  let groupStart = false;
  let blankContinuation = false;

  for (let column = 0; column < columnCount; column++) {
    const span = spans[column];
    if (span && span.remaining > 0) {
      cells[column] = span.value;
      span.remaining -= 1;
      if (span.remaining <= 0) spans[column] = null;
    }
  }

  const cellPattern = /<(td|th)\b([^>]*)>([\s\S]*?)<\/\1\s*>/gi;
  for (const match of row.matchAll(cellPattern)) {
    cellElementCount += 1;
    const tag = match[1].toLowerCase();
    const attributes = match[2] || '';
    const rawRowspan = /\browspan\s*=\s*(?:["'](\d+)["']|(\d+))/i.exec(attributes);
    const rawColspan = /\bcolspan\s*=\s*(?:["'](\d+)["']|(\d+))/i.exec(attributes);
    const rowspan = rawRowspan ? Number(rawRowspan[1] || rawRowspan[2]) : 1;
    const colspan = rawColspan ? Number(rawColspan[1] || rawColspan[2]) : 1;
    if (!Number.isInteger(rowspan) || rowspan < 1 || rowspan > 100
        || !Number.isInteger(colspan) || colspan < 1 || colspan > 20) {
      issue = 'Unsupported or invalid merged table cell.';
      continue;
    }
    let column = cells.findIndex(cell => cell === undefined);
    if (column === -1) {
      // Row has more cells than the header declares; grow the grid defensively.
      column = cells.length;
      cells.push(undefined);
    }
    const value = textFromHtml(match[3]);
    if (column === 0) {
      groupStart = tag === 'th' && /\bscope\s*=\s*["']?row\b/i.test(attributes) && !!value;
      blankContinuation = tag === 'td' && !value;
    }
    cells[column] = value;
    for (let extra = 1; extra < colspan; extra++) {
      const target = column + extra;
      if (target >= cells.length) cells.push(value);
      else if (cells[target] === undefined) cells[target] = value;
    }
    if (rowspan > 1) {
      for (let occupied = 0; occupied < colspan; occupied++) {
        const target = column + occupied;
        while (spans.length <= target) spans.push(null);
        spans[target] = { value, remaining: rowspan - 1 };
      }
    }
  }
  return { cells, issue, groupStart, blankContinuation, cellElementCount };
}

function closureFromNotes(notes: string): GazetteSection['closure'] {
  if (!notes.trim()) return 'unknown';
  return /مغلق(?:ة)?/.test(notes) ? 'closed' : 'not_marked_closed';
}

/** Validate a raw time token like "10.00 AM" / "10:00 ص". Returns null when malformed. */
export function normalizeTimeToken(raw: string): { minutes: number; normalized: string } | null {
  const text = normalizeDigits(stripBidi(raw)).trim().toUpperCase();
  const match = TIME_PATTERN.exec(text);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  let period = match[3];
  if (period === 'ص') period = 'AM';
  if (period === 'م') period = 'PM';
  if (!period) {
    // 24-hour style without marker is accepted only for plausible source values.
    if (hour > 23 || minute > 59) return null;
    return { minutes: hour * 60 + minute, normalized: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}` };
  }
  if (hour < 1 || hour > 12 || minute > 59) return null;
  if (hour === 12 && period === 'AM') return null; // 12.00 AM is the excluded midnight edge
  const minutes = (hour % 12 + (period === 'PM' ? 12 : 0)) * 60 + minute;
  return { minutes, normalized: `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}` };
}

/** Return the list of day tokens that are not recognized day abbreviations or delivery labels. */
export function anomalousDayTokens(daysRaw: string): string[] {
  const tokens = normalizeDigits(stripBidi(daysRaw)).trim().split(/[\s,،/]+/).filter(Boolean);
  const bad: string[] = [];
  for (const token of tokens) {
    if (KNOWN_DAY_TOKENS.has(token)) continue;
    if (DELIVERY_DAY_TOKENS.test(token)) continue;
    // Room/lab labels misaligned into the days column are the known anomaly class.
    bad.push(token);
  }
  return bad;
}

/** The main page provides a human-readable term heading; the results HTML does not self-label. */
export function extractGazetteTermLabel(mainHtml: string): string | null {
  if (!mainHtml) return null;
  const withoutComments = mainHtml.replace(/<!--[\s\S]*?-->/g, '');
  const termPattern = /الفصل\s+(?:الدراسي\s+|الصيفي\s+)?(?:الأول|الاول|الثاني|الثانى|الصيفي)?[^<\n]{0,60}?\d{4}\s*\/\s*\d{4}/;
  // Prefer semantic heading/title locations.
  const scoped: string[] = [];
  for (const match of withoutComments.matchAll(/<title\b[^>]*>([\s\S]*?)<\/title\s*>/gi)) scoped.push(textFromHtml(match[1]));
  for (const match of withoutComments.matchAll(/<h[1-4]\b[^>]*>([\s\S]*?)<\/h[1-4]\s*>/gi)) scoped.push(textFromHtml(match[1]));
  for (const candidate of scoped) {
    const match = termPattern.exec(candidate);
    if (match) return normalizeTermLabel(match[0]);
  }
  // Fallback: first visible-text occurrence anywhere in the document.
  const visible = textFromHtml(withoutComments);
  const match = termPattern.exec(visible);
  return match ? normalizeTermLabel(match[0]) : null;
}

function normalizeTermLabel(label: string): string {
  return normalizeDigits(stripBidi(label)).replace(/\s+/g, ' ').trim();
}

type HeaderLayout = {
  validation: GazetteHeaderValidation;
  map: Record<keyof typeof CANONICAL_MAP, number>;
  columnCount: number;
};

function buildHeaderLayout(tableHtml: string, rawHtml: string): HeaderLayout {
  const issues: string[] = [];
  const statusColumnCommented = /<!--[\s\S]*?حالة\s*الشعبة[\s\S]*?-->/.test(rawHtml);
  const thead = /<thead\b[^>]*>([\s\S]*?)<\/thead\s*>/i.exec(tableHtml)?.[1]
    ?? (/<tr\b[^>]*>[\s\S]*?<th[\s\S]*?<\/tr\s*>/i.exec(tableHtml)?.[0] || '');

  // Expand header cells (colspan) into an ordered logical label list.
  const labels: string[] = [];
  let headerRows = 0;
  for (const rowMatch of thead.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr\s*>/gi)) {
    headerRows += 1;
    for (const cell of rowMatch[1].matchAll(/<(th|td)\b([^>]*)>([\s\S]*?)<\/\1\s*>/gi)) {
      const attrs = cell[2] || '';
      const colspan = Number(/\bcolspan\s*=\s*(?:["'](\d+)["']|(\d+))/i.exec(attrs)?.[1]
        || /\bcolspan\s*=\s*(?:["'](\d+)["']|(\d+))/i.exec(attrs)?.[2] || 1);
      const label = textFromHtml(cell[3]);
      for (let i = 0; i < Math.max(1, colspan); i++) labels.push(i === 0 ? label : '');
    }
  }

  const columnCount = Math.max(CANONICAL_COLUMN_COUNT, labels.length || 0);
  const anchorPositions = new Map<HeaderAnchorKey, number>();
  // Match anchors in their verified order, searching forward only, so a generic
  // label fragment cannot make two anchors claim the same column.
  let searchFrom = 0;
  for (const anchor of HEADER_ANCHORS) {
    let index = -1;
    for (let i = searchFrom; i < labels.length; i++) {
      if (anchor.patterns.some(pattern => pattern.test(labels[i]))) { index = i; break; }
    }
    if (index >= 0) {
      anchorPositions.set(anchor.key, index);
      searchFrom = index + 1;
    }
  }

  const requiredOrder: HeaderAnchorKey[] = ['code', 'name', 'section', 'credits', 'time', 'days', 'instructor', 'room', 'notes'];
  const missing = requiredOrder.filter(key => !anchorPositions.has(key));
  if (missing.length) issues.push(`Timetable header is missing expected columns: ${missing.join(', ')}.`);

  let anchorsInOrder = false;
  if (!missing.length) {
    const positions = requiredOrder.map(key => anchorPositions.get(key)!);
    anchorsInOrder = positions.every((position, index) => index === 0 || position > positions[index - 1]);
    if (!anchorsInOrder) issues.push('Timetable header columns are in an unexpected order.');
  }

  // Derive a body column map from header anchors when the layout is the verified one.
  let map: Record<keyof typeof CANONICAL_MAP, number> = { ...CANONICAL_MAP };
  let mappedFromHeader = false;
  if (anchorsInOrder) {
    const timeCol = anchorPositions.get('time')!;
    const derived: Record<keyof typeof CANONICAL_MAP, number> = {
      code: anchorPositions.get('code')!,
      name: anchorPositions.get('name')!,
      section: anchorPositions.get('section')!,
      credits: anchorPositions.get('credits')!,
      start: timeCol,
      end: timeCol + 1,
      days: anchorPositions.get('days')!,
      instructor: anchorPositions.get('instructor')!,
      room: anchorPositions.get('room')!,
      notes: anchorPositions.get('notes')!,
      extra: anchorPositions.get('notes')! + 1,
    };
    const values = Object.values(derived);
    const distinct = new Set(values);
    const withinGrid = values.every(value => value >= 0 && value < columnCount + 2);
    // The time pair must sit between credits and days; otherwise the second time
    // column is not reliably identifiable and we keep the canonical map.
    const timePairValid = derived.credits < derived.start && derived.end < derived.days;
    if (distinct.size >= 10 && withinGrid && timePairValid) {
      map = derived;
      mappedFromHeader = true;
    } else {
      issues.push('Header time sub-columns could not be mapped safely; using the verified positional layout.');
    }
  }

  return {
    validation: {
      found: headerRows > 0 || labels.length > 0,
      columnCount,
      labels,
      anchorsInOrder,
      statusColumnCommented,
      mappedFromHeader,
      issues,
    },
    map,
    columnCount: mappedFromHeader ? columnCount : CANONICAL_COLUMN_COUNT,
  };
}

function extractSummaryTotal(tableHtml: string): number | null {
  const tfoot = /<tfoot\b[^>]*>([\s\S]*?)<\/tfoot\s*>/i.exec(tableHtml)?.[1];
  const scope = tfoot ?? tableHtml.slice(-4000);
  const match = /المجموع\s*[:=]?\s*([0-9٠-٩۰-۹]+)/.exec(scope);
  if (!match) return null;
  const value = Number(normalizeDigits(match[1]));
  return Number.isFinite(value) ? value : null;
}

/**
 * Parse the exact public table response. Explicit rowspans fill their declared
 * columns; the published table also marks a code group with a row-header th,
 * followed by blank code cells that inherit the group identity.
 *
 * `validForRefresh` is true only when the table structure is trustworthy and at
 * least one section was normalized. Quarantined source rows are allowed under
 * the explicit partial-coverage policy and are reported with counts.
 */
export function parseGazetteHtml(html: string, metadata: {
  termLabel: string;
  retrievedAt: string;
  sourceUrl: string;
  sourceSha256?: string;
  requestMethod?: string;
}): GazetteParseResult {
  const issues: string[] = [];
  const warnings: string[] = [];
  const unrecognizedRows: GazetteUnrecognizedRow[] = [];
  const quarantinedByReason: Record<string, number> = {};
  const courses = new Map<string, GazetteCourse>();
  const sectionMaps = new Map<string, Map<string, GazetteSection>>();
  let dataRowCount = 0;
  let parsedRowCount = 0;
  let missingCodeRowCount = 0;
  let anomalousMeetingRows = 0;
  let summaryTotal: number | null = null;
  let summaryMatched: boolean | undefined;
  let headerValidation: GazetteHeaderValidation | undefined;

  const quarantine = (entry: Omit<GazetteUnrecognizedRow, 'rowNumber'> & { rowNumber?: number }): void => {
    const rowNumber = entry.rowNumber ?? dataRowCount;
    unrecognizedRows.push({ ...entry, rowNumber });
    const key = entry.category || 'structural';
    quarantinedByReason[key] = (quarantinedByReason[key] || 0) + 1;
    if (key === 'missing_code') missingCodeRowCount += 1;
  };

  const baseResult = (): GazetteParseResult => {
    const quarantinedRowCount = unrecognizedRows.length;
    const structurallyValid = issues.length === 0;
    const hasParsedData = parsedRowCount > 0 && courses.size > 0;
    const validForRefresh = structurallyValid && hasParsedData;
    let coverage: GazetteCoverage = 'invalid';
    if (validForRefresh) {
      coverage = quarantinedRowCount === 0 && anomalousMeetingRows === 0 ? 'full' : 'partial';
    }
    const unresolvedRowNumbers = unrecognizedRows.map(row => row.rowNumber);
    return {
      ...metadata,
      requestMethod: metadata.requestMethod || 'POST',
      courses: [...courses.values()],
      dataRowCount,
      parsedRowCount,
      unrecognizedRows,
      quarantinedRowCount,
      missingCodeRowCount,
      issues,
      warnings,
      validForRefresh,
      coverage,
      headerValidation,
      summaryTotal,
      summaryMatched,
      sourceAudit: {
        totalRows: dataRowCount,
        unresolvedRows: quarantinedRowCount,
        unresolvedRowNumbers,
        sourceSha256: metadata.sourceSha256,
        requestMethod: metadata.requestMethod || 'POST',
        summaryTotal,
        summaryMatched,
        missingCodeRows: missingCodeRowCount,
        quarantinedByReason,
        anomalousMeetingRows,
      },
    };
  };

  if (!metadata.termLabel.trim()) {
    issues.push('Missing term label: the results HTML does not self-label and the main-page term could not be extracted.');
  }
  if (!metadata.sourceUrl.trim()) issues.push('Missing source URL.');
  if (!Number.isFinite(Date.parse(metadata.retrievedAt))) issues.push('Missing or invalid retrieval timestamp.');

  if (typeof html !== 'string' || !html.length) {
    issues.push('Timetable HTML response was empty.');
    return baseResult();
  }

  // Preserve the raw comment state for the status-column audit before stripping.
  const statusColumnCommented = /<!--[\s\S]*?حالة\s*الشعبة[\s\S]*?-->/.test(html);
  const clean = html.replace(/<!--[\s\S]*?-->/g, '');
  const tableOpen = /<table\b[^>]*\bid\s*=\s*["']?REDANDBLACK["']?[^>]*>/i.exec(clean);
  if (!tableOpen) {
    issues.push(`Expected timetable table ${TABLE_ID} was not found.`);
    return baseResult();
  }
  const tableBodyStart = tableOpen.index + tableOpen[0].length;
  const tableCloseRel = clean.slice(tableBodyStart).search(/<\/table\s*>/i);
  if (tableCloseRel < 0) {
    issues.push('Timetable table is not closed.');
    return baseResult();
  }
  const table = clean.slice(tableBodyStart, tableBodyStart + tableCloseRel);
  const head = /<thead\b[^>]*>([\s\S]*?)<\/thead\s*>/i.exec(table)?.[1];
  const body = /<tbody\b[^>]*>([\s\S]*?)<\/tbody\s*>/i.exec(table)?.[1];
  if (!head || !body) {
    issues.push('Timetable header or body is missing.');
    return baseResult();
  }

  const layout = buildHeaderLayout(table, html);
  headerValidation = { ...layout.validation, statusColumnCommented };
  if (!headerValidation.found) issues.push('Timetable header row was not found.');
  for (const headerIssue of layout.validation.issues) {
    // Missing/reordered anchors are structural; mapping fallback is only a warning.
    if (/could not be mapped safely/.test(headerIssue)) warnings.push(headerIssue);
    else issues.push(headerIssue);
  }

  summaryTotal = extractSummaryTotal(table);

  const openingRows = (body.match(/<tr\b/gi) ?? []).length;
  const closingRows = (body.match(/<\/tr\s*>/gi) ?? []).length;
  if (openingRows !== closingRows) issues.push('Timetable contains an incomplete table row.');

  const spans: (RowSpan | null)[] = Array(layout.columnCount).fill(null);
  let activeGroup: { code: string; title: string; credits: string } | null = null;
  const rowPattern = /<tr\b[^>]*>([\s\S]*?)<\/tr\s*>/gi;
  for (const match of body.matchAll(rowPattern)) {
    const extracted = cellsFromRow(match[1], spans, layout.columnCount);
    dataRowCount += 1;
    const rowNumber = dataRowCount;
    const { cells, issue, groupStart, blankContinuation } = extracted;

    if (issue) {
      quarantine({ rowNumber, reason: issue, category: 'structural', cells: cells.map(c => c ?? '') });
      spans.fill(null);
      activeGroup = null;
      continue;
    }

    // Rows that omit the code <th> entirely shift left by one cell. Detect the
    // verified shifted shape (name, section, credits, start, end, days, ...) and
    // quarantine as missing_code rather than misreading the course name as code.
    const definedCount = cells.filter(cell => cell !== undefined).length;
    const firstValue = (cells[0] ?? '').trim();
    const firstLooksCode = /^\d+$/.test(normalizeCourseCode(firstValue));
    if (!firstLooksCode && cells[0] !== undefined && cells[1] !== undefined) {
      const shiftedCredits = normalizeDigits((cells[2] ?? '').trim());
      const shiftedStart = (cells[3] ?? '').trim();
      const shiftedEnd = (cells[4] ?? '').trim();
      const shiftedDays = (cells[5] ?? '').trim();
      const shiftedDaysLookValid = anomalousDayTokens(shiftedDays).length === 0
        && (KNOWN_DAY_TOKENS.has(shiftedDays.split(/\s+/)[0]) || DELIVERY_DAY_TOKENS.test(shiftedDays)
          || /سبت|حد|اثن|ثن|ثل|ربع|خمس|جمع/.test(shiftedDays));
      const shiftedShape = /^\d+$/.test(shiftedCredits)
        && !!normalizeTimeToken(shiftedStart) && !!normalizeTimeToken(shiftedEnd) && shiftedDaysLookValid;
      if (shiftedShape || (definedCount <= CANONICAL_COLUMN_COUNT - 1 && !firstLooksCode)) {
        quarantine({
          rowNumber,
          reason: 'Course-code cell is absent; row quarantined without joining to the curriculum.',
          category: 'missing_code',
          detail: shiftedShape ? 'shifted_meeting_shape' : 'non_numeric_first_cell',
          cells: cells.map(c => c ?? ''),
        });
        activeGroup = null;
        continue;
      }
    }

    if (definedCount !== layout.columnCount || cells.some(cell => cell === undefined)) {
      // Tolerate a missing trailing optional column (the final empty/status cell).
      const requiredCount = 10; // code..notes
      const hasRequired = cells.slice(0, requiredCount).every(cell => cell !== undefined && cell.trim() !== '');
      if (definedCount >= requiredCount && hasRequired && cells[0] !== undefined) {
        while (cells.length < CANONICAL_COLUMN_COUNT) cells.push('');
        for (let i = 0; i < CANONICAL_COLUMN_COUNT; i++) if (cells[i] === undefined) cells[i] = '';
      } else {
        quarantine({
          rowNumber,
          reason: `Expected ${layout.columnCount} logical cells; found ${definedCount}.`,
          category: 'row_incomplete',
          cells: cells.map(c => c ?? ''),
        });
        spans.fill(null);
        activeGroup = null;
        continue;
      }
    }

    const m = layout.map;
    const rawCode = cells[m.code] ?? '';
    const title = (cells[m.name] ?? '').trim();
    const number = (cells[m.section] ?? '').trim();
    const creditText = normalizeDigits((cells[m.credits] ?? '').trim());
    const startRaw = (cells[m.start] ?? '').trim();
    const endRaw = (cells[m.end] ?? '').trim();
    const daysRaw = (cells[m.days] ?? '').trim();
    const instructor = (cells[m.instructor] ?? '').trim();
    const room = (cells[m.room] ?? '').trim();
    const notes = (cells[m.notes] ?? '').trim();
    const extra = (cells[m.extra] ?? '').trim();

    let code = normalizeCourseCode(rawCode);
    if (groupStart) activeGroup = { code, title, credits: creditText };
    else if (blankContinuation && activeGroup && title === activeGroup.title && creditText === activeGroup.credits) {
      code = activeGroup.code;
    } else if (!rawCode.trim()) {
      // Explicit empty code cell without a matching continuation group.
      quarantine({
        rowNumber,
        reason: 'Blank course code and no matching active course group.',
        category: 'missing_code',
        cells: cells.map(c => c ?? ''),
      });
      activeGroup = null;
      continue;
    } else if (!/^\d+$/.test(code)) {
      quarantine({
        rowNumber,
        reason: 'Course code is present but not numeric after normalization.',
        category: 'invalid_code',
        cells: cells.map(c => c ?? ''),
      });
      activeGroup = null;
      continue;
    } else if (rawCode.trim()) {
      activeGroup = null;
    }

    if (!title || !number || !/^\d+$/.test(creditText)) {
      quarantine({
        rowNumber,
        reason: 'Required section or credit field is missing or invalid.',
        category: !/^\d+$/.test(creditText) ? 'invalid_credits' : 'missing_required_field',
        cells: cells.map(c => c ?? ''),
      });
      continue;
    }
    if (!startRaw || !endRaw || !daysRaw) {
      quarantine({
        rowNumber,
        reason: 'Required meeting time or days field is missing.',
        category: 'missing_required_field',
        cells: cells.map(c => c ?? ''),
      });
      continue;
    }

    const credits = Number(creditText);
    const timeAnomalies: string[] = [];
    if (!normalizeTimeToken(startRaw)) timeAnomalies.push('malformed_start_time');
    if (!normalizeTimeToken(endRaw)) timeAnomalies.push('malformed_end_time');
    const badDayTokens = anomalousDayTokens(daysRaw);
    if (badDayTokens.length) timeAnomalies.push(`unrecognized_day_tokens:${badDayTokens.slice(0, 4).join(',')}`);
    if (timeAnomalies.length) anomalousMeetingRows += 1;

    const existingCourse = courses.get(code);
    const course = existingCourse ?? { code, nameAr: title, sections: [] };
    if (!existingCourse) {
      courses.set(code, course);
      sectionMaps.set(code, new Map());
    }
    const sections = sectionMaps.get(code)!;
    let section = sections.get(number);
    const closure = closureFromNotes(notes);
    if (section) {
      if (section.credits !== credits || section.notes !== notes || section.extra !== extra
          || section.closure !== closure) {
        quarantine({
          rowNumber,
          reason: `Section ${code}/${number} has conflicting metadata.`,
          category: 'section_conflict',
          cells: cells.map(c => c ?? ''),
        });
        continue;
      }
    } else {
      section = { courseCode: code, number, credits, notes, extra, closure, meetings: [] };
      sections.set(number, section);
      course.sections.push(section);
    }
    const meeting: GazetteMeeting = { daysRaw, startRaw, endRaw, instructor, room, rowNumber, anomalies: timeAnomalies };
    if (section.meetings.some(old => old.daysRaw === daysRaw
        && old.startRaw === startRaw && old.endRaw === endRaw
        && old.instructor === instructor && old.room === room)) {
      quarantine({
        rowNumber,
        reason: `Duplicate meeting in section ${code}/${number}.`,
        category: 'duplicate_meeting',
        cells: cells.map(c => c ?? ''),
      });
      continue;
    }
    section.meetings.push(meeting);
    parsedRowCount += 1;
  }

  if (openingRows !== dataRowCount) issues.push('One or more timetable rows could not be parsed.');
  if (spans.some(span => span && span.remaining > 0)) {
    issues.push('Table contains a rowspan extending beyond the final data row.');
  }
  if (dataRowCount === 0) issues.push('Timetable body has no rows.');

  // Tfoot cross-check: the published summary "المجموع = N" must equal the number
  // of tbody data rows. A mismatch indicates missed/duplicated structural rows.
  if (summaryTotal !== null) {
    summaryMatched = summaryTotal === dataRowCount;
    if (!summaryMatched) {
      issues.push(`Timetable summary total ${summaryTotal} does not match parsed data-row count ${dataRowCount}.`);
    }
  } else {
    warnings.push('Timetable summary total (tfoot) was not found; row-count cross-check skipped.');
  }

  return baseResult();
}
