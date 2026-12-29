/** Read-only parser for the public AABU timetable table. No network or storage side effects. */
export type GazetteMeeting = {
  daysRaw: string;
  startRaw: string;
  endRaw: string;
  instructor: string;
  room: string;
  rowNumber: number;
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

export type GazetteUnrecognizedRow = {
  rowNumber: number;
  reason: string;
  cells: string[];
};

export type GazetteParseResult = {
  termLabel: string;
  retrievedAt: string;
  sourceUrl: string;
  courses: GazetteCourse[];
  dataRowCount: number;
  parsedRowCount: number;
  unrecognizedRows: GazetteUnrecognizedRow[];
  issues: string[];
  validForRefresh: boolean;
  coverage?: 'verified_curriculum_subset';
  sourceAudit?: {totalRows:number;unresolvedRows:number;unresolvedRowNumbers:number[];rejectedOutsideCurriculum?:number;sourceSha256?:string};
};

/** Formatting only: retain the entire identifier, including leading zeros. */
export function normalizeCourseCode(value:string):string {
  return value.replace(/[\u200e\u200f\u061c\u202a-\u202e\u2066-\u2069]/g,'')
    .replace(/[\u0660-\u0669\u06f0-\u06f9]/g,digit=>String(digit.codePointAt(0)!-(digit.codePointAt(0)!<=0x669?0x660:0x6f0)))
    .trim();
}

const TABLE_ID = 'REDANDBLACK';
const HEADERS = [
  'رقم المادة', 'اسم المادة', 'الشعبة', 'س معتمدة',
  'الوقت', 'الايام', 'مدرس المادة', 'القاعة', 'ملاحظات',
];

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
  return decodeEntities(value.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
}

type RowSpan = {value:string; remaining:number};
function cellsFromRow(row: string, spans: (RowSpan|null)[]): {cells:string[]; issue:string|null;mergedCode:boolean;groupStart:boolean;blankContinuation:boolean} {
  const cells: string[] = [];
  const mergedCode=!!spans[0]?.remaining;
  let groupStart=false,blankContinuation=false;
  for(let column=0;column<11;column++){
    const span=spans[column];
    if(span&&span.remaining>0){cells[column]=span.value;span.remaining--;if(!span.remaining)spans[column]=null}
  }
  const cellPattern=/<(td|th)\b([^>]*)>([\s\S]*?)<\/\1\s*>/gi;
  for(const match of row.matchAll(cellPattern)){
    const attributes=match[2];
    const rawSpan=/\browspan\s*=\s*(?:["'](\d+)["']|(\d+))/i.exec(attributes);
    const rawColspan=/\bcolspan\s*=\s*(?:["'](\d+)["']|(\d+))/i.exec(attributes);
    const rowspan=rawSpan?Number(rawSpan[1]||rawSpan[2]):1;
    const colspan=rawColspan?Number(rawColspan[1]||rawColspan[2]):1;
    if(!Number.isInteger(rowspan)||rowspan<1||rowspan>100||colspan!==1)return {cells,issue:'Unsupported or invalid merged table cell.',mergedCode,groupStart,blankContinuation};
    const column=Array.from({length:11},(_,index)=>index).find(index=>cells[index]===undefined);
    if(column===undefined)return {cells,issue:'Table row has more than 11 logical cells.',mergedCode,groupStart,blankContinuation};
    const value=textFromHtml(match[3]);
    if(column===0){groupStart=match[1].toLowerCase()==='th'&&/\bscope\s*=\s*["']?row\b/i.test(attributes)&&!!value;blankContinuation=match[1].toLowerCase()==='td'&&!value;}
    cells[column]=value;
    if(rowspan>1)spans[column]={value,remaining:rowspan-1};
  }
  return {cells,issue:null,mergedCode,groupStart,blankContinuation};
}

function closureFromNotes(notes: string): GazetteSection['closure'] {
  if (!notes) return 'unknown';
  return /مغلق(?:ة)?/.test(notes) ? 'closed' : 'not_marked_closed';
}

/** The main page provides a human-readable term heading, but no term ID field. */
export function extractGazetteTermLabel(mainHtml: string): string | null {
  const clean = mainHtml.replace(/<!--[\s\S]*?-->/g, '');
  for (const match of clean.matchAll(/<h3\b[^>]*>([\s\S]*?)<\/h3\s*>/gi)) {
    const label = textFromHtml(match[1]);
    if (/الفصل (?:الدراسي|الصيفي)/.test(label) && /\d{4}\s*\/\s*\d{4}/.test(label)) return label;
  }
  return null;
}

/**
 * Parse the exact public table response. Explicit rowspans fill their declared
 * columns. The published table also marks a code group with a row-header th,
 * followed by blank td cells. Title and credits guard that structural group.
 * validForRefresh is deliberately false for empty, malformed or ambiguous data.
 */
export function parseGazetteHtml(html: string, metadata: {
  termLabel: string;
  retrievedAt: string;
  sourceUrl: string;
}): GazetteParseResult {
  const issues: string[] = [];
  const unrecognizedRows: GazetteUnrecognizedRow[] = [];
  const courses = new Map<string, GazetteCourse>();
  const sectionMaps = new Map<string, Map<string, GazetteSection>>();
  let dataRowCount = 0;
  let parsedRowCount = 0;
  const result = (): GazetteParseResult => ({
    ...metadata, courses: [...courses.values()], dataRowCount, parsedRowCount,
    unrecognizedRows, issues,
    validForRefresh: dataRowCount > 0 && parsedRowCount === dataRowCount
      && unrecognizedRows.length === 0 && issues.length === 0,
  });

  if (!metadata.termLabel.trim() || !metadata.sourceUrl.trim()
      || !Number.isFinite(Date.parse(metadata.retrievedAt))) {
    issues.push('Missing or invalid term, source URL, or retrieval timestamp.');
  }
  const clean = html.replace(/<!--[\s\S]*?-->/g, '');
  const tableOpen = /<table\b[^>]*\bid\s*=\s*["']?REDANDBLACK["']?[^>]*>/i.exec(clean);
  if (!tableOpen) {
    issues.push(`Expected timetable table ${TABLE_ID} was not found.`);
    return result();
  }
  const tableBody = clean.slice(tableOpen.index + tableOpen[0].length);
  const tableClose = tableBody.search(/<\/table\s*>/i);
  if (tableClose < 0) {
    issues.push('Timetable table is not closed.');
    return result();
  }
  const table = tableBody.slice(0, tableClose);
  const head = /<thead\b[^>]*>([\s\S]*?)<\/thead\s*>/i.exec(table)?.[1];
  const body = /<tbody\b[^>]*>([\s\S]*?)<\/tbody\s*>/i.exec(table)?.[1];
  if (!head || !body) {
    issues.push('Timetable header or body is missing.');
    return result();
  }
  const headerText = textFromHtml(head);
  if (HEADERS.some((heading) => !headerText.includes(heading))) {
    issues.push('Timetable column headings differ from the verified fixture.');
  }

  const openingRows = (body.match(/<tr\b/gi) ?? []).length;
  const closingRows = (body.match(/<\/tr\s*>/gi) ?? []).length;
  if (openingRows !== closingRows) issues.push('Timetable contains an incomplete table row.');

  const spans:(RowSpan|null)[]=Array(11).fill(null);
  let activeGroup:{code:string;title:string;credits:string}|null=null;
  const rowPattern = /<tr\b[^>]*>([\s\S]*?)<\/tr\s*>/gi;
  for (const match of body.matchAll(rowPattern)) {
    const {cells,issue,mergedCode,groupStart,blankContinuation}=cellsFromRow(match[1],spans);
    dataRowCount += 1;
    const rowNumber = dataRowCount;
    const preserve = (reason: string): void => {
      unrecognizedRows.push({rowNumber, reason, cells});
    };
    if (issue || cells.length !== 11 || Array.from({length:11},(_,index)=>cells[index]).some(cell=>cell===undefined)) {
      preserve(issue||`Expected 11 cells; found ${cells.length}.`);
      spans.fill(null);
      activeGroup=null;
      continue;
    }
    const [rawCode, title, number, creditText, startRaw, endRaw,
      daysRaw, instructor, room, notes, extra] = cells;
    let code=normalizeCourseCode(rawCode);
    if(groupStart)activeGroup={code,title,credits:creditText};
    else if(blankContinuation&&activeGroup&&title===activeGroup.title&&creditText===activeGroup.credits)code=activeGroup.code;
    else if(!mergedCode&&rawCode.trim())activeGroup=null;
    if (!code || !/^\d+$/.test(code)) {
      preserve('Blank or invalid course code has no explicit source identity.');
      activeGroup=null;
      continue;
    }
    if (!title || !number || !/^\d+$/.test(creditText)
        || !startRaw || !endRaw || !daysRaw) {
      preserve('Required section or meeting field is missing or invalid.');
      continue;
    }
    const credits = Number(creditText);
    const existingCourse = courses.get(code);
    const course = existingCourse ?? {code, nameAr: title, sections: []};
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
        preserve(`Section ${code}/${number} has conflicting metadata.`);
        continue;
      }
    } else {
      section = {courseCode: code, number, credits, notes, extra, closure, meetings: []};
      sections.set(number, section);
      course.sections.push(section);
    }
    const meeting = {daysRaw, startRaw, endRaw, instructor, room, rowNumber};
    if (section.meetings.some((old) => old.daysRaw === daysRaw
        && old.startRaw === startRaw && old.endRaw === endRaw
        && old.instructor === instructor && old.room === room)) {
      preserve(`Duplicate meeting in section ${code}/${number}.`);
      continue;
    }
    section.meetings.push(meeting);
    parsedRowCount += 1;
  }
  if (openingRows !== dataRowCount) issues.push('One or more timetable rows could not be parsed.');
  if(spans.some(span=>span&&span.remaining>0))issues.push('Table contains a rowspan extending beyond the final data row.');
  if (dataRowCount === 0) issues.push('Timetable body has no rows.');
  return result();
}

