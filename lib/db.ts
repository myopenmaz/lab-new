// Cloudflare D1 data-access layer for CBC Lab.
// All server-side database access goes through this module. It implements the
// small query-builder surface the application uses (from/select/insert/update/
// upsert/delete + filters + embedded relations) on top of the D1 binding, plus
// the four server-side RPCs that previously ran as Postgres functions.

type AnyRow = Record<string, any>;
type DbError = { code: string; message: string; details?: string; hint?: string };
type DbResult<T = any> = { data: T; error: DbError | null; count?: number | null };

type ColumnMeta = { name: string; type: string; notnull: number; dflt: string | null; pk: number };
type FkMeta = { table: string; from: string; to: string };
type TableMeta = { columns: Map<string, ColumnMeta>; fks: FkMeta[] };

const metaCache = new Map<string, Promise<TableMeta>>();

function quoteIdent(name: string) {
  return `"${String(name).replace(/"/g, '""')}"`;
}

function uuid() {
  const c = (globalThis as any).crypto;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, ch => {
    const r = Math.random() * 16 | 0;
    const v = ch === 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
}

function nowIso() {
  return new Date().toISOString();
}

async function rawDb(): Promise<any> {
  const mod: any = await import('cloudflare:workers');
  const binding = mod?.env?.DB;
  if (!binding || typeof binding.prepare !== 'function') throw new Error('D1 binding DB is not configured');
  return binding;
}

async function tableMeta(table: string): Promise<TableMeta> {
  let pending = metaCache.get(table);
  if (!pending) {
    pending = (async () => {
      const db = await rawDb();
      const info = await db.prepare(`PRAGMA table_info(${quoteIdent(table)})`).all();
      const fkInfo = await db.prepare(`PRAGMA foreign_key_list(${quoteIdent(table)})`).all();
      const columns = new Map<string, ColumnMeta>();
      for (const row of info.results || []) {
        columns.set(String(row.name), {
          name: String(row.name),
          type: String(row.type || ''),
          notnull: Number(row.notnull || 0),
          dflt: row.dflt_value == null ? null : String(row.dflt_value),
          pk: Number(row.pk || 0)
        });
      }
      const fks: FkMeta[] = [];
      for (const row of fkInfo.results || []) {
        fks.push({ table: String(row.table), from: String(row.from), to: String(row.to || 'id') });
      }
      return { columns, fks };
    })();
    metaCache.set(table, pending);
  }
  return pending;
}

function isBooleanColumn(col: ColumnMeta | undefined) {
  return !!col && /^BOOL/i.test(col.type);
}
function isJsonColumn(col: ColumnMeta | undefined) {
  return !!col && /^JSON/i.test(col.type);
}

function decodeRow(meta: TableMeta, raw: AnyRow): AnyRow {
  const out: AnyRow = {};
  for (const [name, value] of Object.entries(raw || {})) {
    const col = meta.columns.get(name);
    if (value === null || value === undefined) { out[name] = value ?? null; continue; }
    if (isBooleanColumn(col)) {
      out[name] = value === true || value === 1 || value === '1' || value === 'true';
    } else if (isJsonColumn(col)) {
      if (typeof value === 'string') {
        try { out[name] = JSON.parse(value); } catch { out[name] = value; }
      } else { out[name] = value; }
    } else {
      out[name] = value;
    }
  }
  return out;
}

function encodeValue(meta: TableMeta, column: string, value: any): any {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const col = meta.columns.get(column);
  if (isBooleanColumn(col)) return value === false || value === 0 || value === '0' || value === 'false' ? 0 : 1;
  if (isJsonColumn(col)) {
    if (typeof value === 'string') return value;
    return JSON.stringify(value);
  }
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (typeof value === 'object') return JSON.stringify(value);
  return value;
}

function mapDbError(error: any): DbError {
  const raw = error && typeof error === 'object' ? (error.cause?.message || error.message || String(error)) : String(error);
  const message = String(raw || 'Database error');
  let code = 'D1_ERROR';
  if (/UNIQUE constraint failed/i.test(message)) code = '23505';
  else if (/FOREIGN KEY constraint failed/i.test(message)) code = '23503';
  else if (/NOT NULL constraint failed/i.test(message)) code = '23502';
  else if (/CHECK constraint failed/i.test(message)) code = '23514';
  return { code, message };
}

/* ------------------------------ projections ------------------------------ */

type RelSpec = { key: string; table: string; inner: boolean; hint: string; projection: Projection };
type Projection = { star: boolean; scalars: string[]; relations: RelSpec[] };

function splitTopLevel(input: string, separator: string) {
  const parts: string[] = [];
  let depth = 0, start = 0;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (ch === '(') depth++;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    else if (ch === separator && depth === 0) { parts.push(input.slice(start, i)); start = i + 1; }
  }
  parts.push(input.slice(start));
  return parts;
}

function parseProjection(spec: string): Projection {
  const proj: Projection = { star: false, scalars: [], relations: [] };
  for (const raw of splitTopLevel(String(spec || '*'), ',')) {
    const token = raw.trim();
    if (!token) continue;
    const paren = token.indexOf('(');
    if (paren !== -1 && token.endsWith(')')) {
      const head = token.slice(0, paren).trim();
      const inside = token.slice(paren + 1, -1);
      const parts = head.split('!').map(p => p.trim());
      const table = parts[0];
      const inner = parts.slice(1).some(p => p === 'inner');
      const hint = parts.slice(1).filter(p => p && p !== 'inner').join('!');
      proj.relations.push({ key: table, table, inner, hint, projection: parseProjection(inside) });
    } else if (token === '*') {
      proj.star = true;
    } else {
      proj.scalars.push(token);
    }
  }
  return proj;
}

function resolveFk(baseMeta: TableMeta, relationTable: string, hint?: string): FkMeta | null {
  const candidates = baseMeta.fks.filter(fk => fk.table === relationTable);
  if (!candidates.length) return null;
  if (hint) {
    const lower = hint.toLowerCase();
    const hinted = candidates.find(fk => lower.includes(fk.from.toLowerCase()));
    if (hinted) return hinted;
  }
  const singular = relationTable.replace(/ies$/i, 'y').replace(/s$/i, '');
  const conventional = `${singular}_id`;
  return candidates.find(fk => fk.from === conventional) || candidates[0];
}

/* --------------------------------- filters -------------------------------- */

type Filter =
  | { kind: 'cmp'; col: string; op: 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'like' | 'ilike' | 'is'; value: any }
  | { kind: 'not'; col: string; op: string; value: any }
  | { kind: 'in'; col: string; values: any[] }
  | { kind: 'match'; values: Record<string, any> }
  | { kind: 'or'; expr: string };

function parseOrSegments(expr: string) {
  return splitTopLevel(String(expr || ''), ',').map(segment => {
    const text = segment.trim();
    const first = text.indexOf('.');
    const second = text.indexOf('.', first + 1);
    if (first < 0 || second < 0) return null;
    const col = text.slice(0, first).trim();
    const op = text.slice(first + 1, second).trim();
    let value: any = text.slice(second + 1);
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    return { col, op, value };
  }).filter(Boolean) as { col: string; op: string; value: any }[];
}

async function buildCondition(baseTable: string, baseMeta: TableMeta, baseRef: string, col: string, op: string, value: any, notNegate = false): Promise<{ sql: string; params: any[] }> {
  let ref = baseRef;
  let meta = baseMeta;
  let columnName = col;
  let params: any[] = [];
  let conditions: string[] = [];

  if (col.includes('.')) {
    const [relName, relCol] = col.split('.');
    const fk = resolveFk(baseMeta, relName);
    if (!fk) return { sql: notNegate ? '1' : '0', params: [] };
    const relMeta = await tableMeta(relName);
    if (!relMeta.columns.size) return { sql: notNegate ? '1' : '0', params: [] };
    ref = `__rel_${relName.replace(/[^a-zA-Z0-9_]/g, '_')}`;
    meta = relMeta;
    columnName = relCol;
    const columnRef = `${quoteIdent(ref)}.${quoteIdent(columnName)}`;
    const colMeta = meta.columns.get(columnName);
    const enc = (v: any) => encodeValue(meta, columnName, v);
    const cond = buildSimpleCondition(columnRef, colMeta, op, value, enc, params);
    if (!cond) return { sql: notNegate ? '1' : '0', params };
    const relationSql = `EXISTS (SELECT 1 FROM ${quoteIdent(relName)} AS ${quoteIdent(ref)} WHERE ${quoteIdent(ref)}.${quoteIdent(fk.to)} = ${baseRef}.${quoteIdent(fk.from)} AND ${cond})`;
    return { sql: notNegate ? `NOT (${relationSql})` : relationSql, params };
  }

  const columnRef = `${baseRef}.${quoteIdent(columnName)}`;
  const colMeta = baseMeta.columns.get(columnName);
  const enc = (v: any) => encodeValue(baseMeta, columnName, v);
  const cond = buildSimpleCondition(columnRef, colMeta, op, value, enc, params);
  if (!cond) return { sql: notNegate ? '1' : '0', params };
  return { sql: notNegate ? `NOT (${cond})` : cond, params };
}

function buildSimpleCondition(columnRef: string, colMeta: ColumnMeta | undefined, op: string, value: any, enc: (v: any) => any, params: any[]): string | null {
  const isNull = value === null || value === undefined;
  if (op === 'is') {
    if (isNull) return `${columnRef} IS NULL`;
    params.push(enc(value));
    return `${columnRef} = ?`;
  }
  if (op === 'eq') {
    if (isNull) return `${columnRef} IS NULL`;
    params.push(enc(value));
    return `${columnRef} = ?`;
  }
  if (op === 'neq') {
    if (isNull) return `${columnRef} IS NOT NULL`;
    params.push(enc(value));
    return `${columnRef} <> ?`;
  }
  if (op === 'gt' || op === 'gte' || op === 'lt' || op === 'lte') {
    if (isNull) return '0';
    const symbol = op === 'gt' ? '>' : op === 'gte' ? '>=' : op === 'lt' ? '<' : '<=';
    params.push(enc(value));
    return `${columnRef} ${symbol} ?`;
  }
  if (op === 'like') {
    if (isNull) return '0';
    params.push(enc(value));
    return `CAST(${columnRef} AS TEXT) LIKE ?`;
  }
  if (op === 'ilike') {
    if (isNull) return '0';
    params.push(enc(value));
    return `LOWER(CAST(${columnRef} AS TEXT)) LIKE LOWER(?)`;
  }
  if (op === 'in') {
    const values = Array.isArray(value) ? value : [];
    if (!values.length) return '0';
    if (values.length === 1) { params.push(enc(values[0])); return `${columnRef} = ?`; }
    params.push(...values.map(enc));
    return `${columnRef} IN (${values.map(() => '?').join(',')})`;
  }
  return null;
}

async function buildWhere(baseTable: string, baseMeta: TableMeta, baseRef: string, filters: Filter[]): Promise<{ sql: string; params: any[] }> {
  const clauses: string[] = [];
  const params: any[] = [];
  let orCounter = 0;
  for (const filter of filters) {
    if (filter.kind === 'cmp') {
      const built = await buildCondition(baseTable, baseMeta, baseRef, filter.col, filter.op, filter.value);
      clauses.push(`(${built.sql})`); params.push(...built.params);
    } else if (filter.kind === 'not') {
      const built = await buildCondition(baseTable, baseMeta, baseRef, filter.col, filter.op, filter.value, true);
      clauses.push(`(${built.sql})`); params.push(...built.params);
    } else if (filter.kind === 'in') {
      const built = await buildCondition(baseTable, baseMeta, baseRef, filter.col, 'in', filter.values);
      clauses.push(`(${built.sql})`); params.push(...built.params);
    } else if (filter.kind === 'match') {
      for (const [col, val] of Object.entries(filter.values)) {
        const built = await buildCondition(baseTable, baseMeta, baseRef, col, 'eq', val);
        clauses.push(`(${built.sql})`); params.push(...built.params);
      }
    } else if (filter.kind === 'or') {
      const segments = parseOrSegments(filter.expr);
      if (!segments.length) { clauses.push('0'); continue; }
      const parts: string[] = [];
      for (const seg of segments) {
        // Inline relation path support would require aliases; these OR filters
        // are always on the base table in this app.
        const built = await buildCondition(baseTable, baseMeta, baseRef, seg.col, seg.op, seg.value);
        if (built.sql === '0') continue;
        parts.push(`(${built.sql})`); params.push(...built.params);
        orCounter++;
      }
      clauses.push(parts.length ? `(${parts.join(' OR ')})` : '0');
    }
  }
  return { sql: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '', params };
}

/* ------------------------------ select rows ------------------------------- */

async function hydrateAndProject(db: any, table: string, rawRows: AnyRow[], proj: Projection, keyColumn = 'id'): Promise<{ projected: AnyRow[]; raw: AnyRow[]; byKey: Map<string, AnyRow> }> {
  const meta = await tableMeta(table);
  let rows = (rawRows || []).map(row => decodeRow(meta, row));
  const relationValues: Record<string, any>[] = rows.map(() => ({}));

  for (const rel of proj.relations) {
    const fk = resolveFk(meta, rel.table, rel.hint);
    if (!fk) {
      for (const rv of relationValues) rv[rel.key] = null;
      if (rel.inner) { rows = []; relationValues.length = 0; }
      continue;
    }
    const values = [...new Set(rows.map(row => row[fk.from]).filter(v => v !== null && v !== undefined).map(String))];
    let childRows: AnyRow[] = [];
    if (values.length) {
      const res = await db.prepare(`SELECT * FROM ${quoteIdent(rel.table)} WHERE ${quoteIdent(fk.to)} IN (${values.map(() => '?').join(',')})`).bind(...values).all();
      childRows = res.results || [];
    }
    let child: { projected: AnyRow[]; raw: AnyRow[]; byKey: Map<string, AnyRow> } = { projected: [], raw: [], byKey: new Map() };
    if (childRows.length) child = await hydrateAndProject(db, rel.table, childRows, rel.projection, fk.to);
    const keptRows: AnyRow[] = [];
    const keptRelations: Record<string, any>[] = [];
    for (let i = 0; i < rows.length; i++) {
      const key = rows[i][fk.from];
      const matched = key === null || key === undefined ? null : child.byKey.get(String(key)) ?? null;
      relationValues[i][rel.key] = matched;
      if (!rel.inner || matched !== null) {
        keptRows.push(rows[i]);
        keptRelations.push(relationValues[i]);
      }
    }
    rows = keptRows;
    relationValues.length = 0;
    relationValues.push(...keptRelations);
  }

  const projected: AnyRow[] = rows.map((row, i) => {
    const out: AnyRow = {};
    if (proj.star) {
      for (const column of meta.columns.keys()) out[column] = row[column] ?? null;
    } else {
      for (const scalar of proj.scalars) out[scalar] = row[scalar] ?? null;
    }
    for (const rel of proj.relations) out[rel.key] = relationValues[i]?.[rel.key] ?? null;
    return out;
  });
  const byKey = new Map<string, AnyRow>();
  for (let i = 0; i < rows.length; i++) {
    const key = rows[i]?.[keyColumn];
    if (key !== null && key !== undefined) byKey.set(String(key), projected[i]);
  }
  return { projected, raw: rows, byKey };
}

async function projectRows(db: any, table: string, rawRows: AnyRow[], spec: string | null | undefined): Promise<AnyRow[]> {
  if (!rawRows.length) return [];
  const proj = parseProjection(spec || '*');
  const result = await hydrateAndProject(db, table, rawRows, proj);
  return result.projected;
}

/* --------------------------------- builder -------------------------------- */

class QueryBuilder implements PromiseLike<DbResult> {
  table: string;
  action: 'select' | 'insert' | 'update' | 'upsert' | 'delete' = 'select';
  selectSpec: string | null = null;
  selectOpts: { count?: string; head?: boolean } = {};
  filters: Filter[] = [];
  orders: { col: string; ascending: boolean }[] = [];
  limitValue: number | null = null;
  mode: 'many' | 'single' | 'maybeSingle' = 'many';
  payload: any = null;
  onConflict: string | null = null;

  constructor(table: string) { this.table = table; }

  select(columns = '*', opts: { count?: string; head?: boolean } = {}) {
    this.selectSpec = columns || '*';
    if (opts?.count) this.selectOpts.count = opts.count;
    if (opts?.head) this.selectOpts.head = true;
    return this;
  }
  insert(values: any) { this.action = 'insert'; this.payload = values; return this; }
  update(values: any) { this.action = 'update'; this.payload = values; return this; }
  upsert(values: any, opts: { onConflict?: string } = {}) { this.action = 'upsert'; this.payload = values; this.onConflict = opts?.onConflict || null; return this; }
  delete() { this.action = 'delete'; return this; }

  eq(col: string, value: any) { this.filters.push({ kind: 'cmp', col, op: 'eq', value }); return this; }
  neq(col: string, value: any) { this.filters.push({ kind: 'cmp', col, op: 'neq', value }); return this; }
  gt(col: string, value: any) { this.filters.push({ kind: 'cmp', col, op: 'gt', value }); return this; }
  gte(col: string, value: any) { this.filters.push({ kind: 'cmp', col, op: 'gte', value }); return this; }
  lt(col: string, value: any) { this.filters.push({ kind: 'cmp', col, op: 'lt', value }); return this; }
  lte(col: string, value: any) { this.filters.push({ kind: 'cmp', col, op: 'lte', value }); return this; }
  like(col: string, value: any) { this.filters.push({ kind: 'cmp', col, op: 'like', value }); return this; }
  ilike(col: string, value: any) { this.filters.push({ kind: 'cmp', col, op: 'ilike', value }); return this; }
  is(col: string, value: any) { this.filters.push({ kind: 'cmp', col, op: 'is', value }); return this; }
  in(col: string, values: any[]) { this.filters.push({ kind: 'in', col, values: Array.isArray(values) ? values : [] }); return this; }
  not(col: string, op: string, value: any) { this.filters.push({ kind: 'not', col, op, value }); return this; }
  match(values: Record<string, any>) { this.filters.push({ kind: 'match', values: values || {} }); return this; }
  or(expr: string) { this.filters.push({ kind: 'or', expr }); return this; }
  order(col: string, opts: { ascending?: boolean } = {}) { this.orders.push({ col, ascending: opts?.ascending !== false }); return this; }
  limit(n: number) { this.limitValue = Math.max(0, Number(n) || 0); return this; }
  single() { this.mode = 'single'; return this; }
  maybeSingle() { this.mode = 'maybeSingle'; return this; }

  then(onfulfilled?: ((value: DbResult) => any) | null, onrejected?: ((reason: any) => any) | null): Promise<any> {
    return this.execute().then(onfulfilled as any, onrejected as any);
  }

  private applyMode(rows: AnyRow[]): { data: any; error: DbError | null } {
    if (this.mode === 'single') {
      if (rows.length === 1) return { data: rows[0], error: null };
      return { data: null, error: { code: 'PGRST116', message: rows.length ? 'JSON object requested, multiple rows returned' : 'JSON object requested, no rows returned' } };
    }
    if (this.mode === 'maybeSingle') {
      if (rows.length === 0) return { data: null, error: null };
      if (rows.length === 1) return { data: rows[0], error: null };
      return { data: null, error: { code: 'PGRST116', message: 'JSON object requested, multiple rows returned' } };
    }
    return { data: rows, error: null };
  }

  private async nextMemberCode(db: any) {
    const res = await db.prepare(`SELECT member_code FROM admin_users WHERE member_code IS NOT NULL`).all();
    let max = 0;
    for (const row of res.results || []) {
      const match = String(row.member_code || '').match(/^CBC-(\d+)$/);
      if (match) max = Math.max(max, Number(match[1]));
    }
    return `CBC-${String(max + 1).padStart(4, '0')}`;
  }

  private async prepareEncodedRow(db: any, meta: TableMeta, input: AnyRow) {
    const providedKeys = new Set<string>();
    const values: Record<string, any> = {};
    for (const [key, rawValue] of Object.entries(input || {})) {
      if (rawValue === undefined) continue;
      if (!meta.columns.has(key)) continue;
      providedKeys.add(key);
      values[key] = encodeValue(meta, key, rawValue);
    }
    if (meta.columns.has('id') && (values.id === undefined || values.id === null)) {
      values.id = uuid();
    }
    if (this.table === 'admin_users' && meta.columns.has('member_code') && (values.member_code === undefined || values.member_code === null)) {
      values.member_code = await this.nextMemberCode(db);
    }
    return { values, providedKeys };
  }

  private async executeSelect(db: any, baseMeta: TableMeta): Promise<DbResult> {
    const baseRef = quoteIdent('__b');
    const where = await buildWhere(this.table, baseMeta, baseRef, this.filters);
    if (this.selectOpts.head) {
      const res = await db.prepare(`SELECT COUNT(*) AS count FROM ${quoteIdent(this.table)} AS ${baseRef} ${where.sql}`).bind(...where.params).all();
      const count = Number(res.results?.[0]?.count || 0);
      return { data: null, error: null, count };
    }
    let orderSql = '';
    if (this.orders.length) {
      orderSql = ' ORDER BY ' + this.orders.map(o => {
        const direction = o.ascending ? 'ASC' : 'DESC';
        const nulls = o.ascending ? 'NULLS LAST' : 'NULLS FIRST';
        return `${baseRef}.${quoteIdent(o.col)} ${direction} ${nulls}`;
      }).join(', ');
    }
    const limitSql = this.limitValue !== null ? ` LIMIT ${Math.max(0, Math.trunc(this.limitValue))}` : '';
    const res = await db.prepare(`SELECT * FROM ${quoteIdent(this.table)} AS ${baseRef} ${where.sql}${orderSql}${limitSql}`).bind(...where.params).all();
    const rawRows = res.results || [];
    const projected = await projectRows(db, this.table, rawRows, this.selectSpec);
    const modeResult = this.applyMode(projected);
    let count: number | undefined = undefined;
    if (this.selectOpts.count === 'exact') {
      const countRes = await db.prepare(`SELECT COUNT(*) AS count FROM ${quoteIdent(this.table)} AS ${baseRef} ${where.sql}`).bind(...where.params).all();
      count = Number(countRes.results?.[0]?.count || 0);
    }
    return { ...modeResult, ...(count !== undefined ? { count } : {}) };
  }

  private async executeInsert(db: any, baseMeta: TableMeta): Promise<DbResult> {
    const inputs: AnyRow[] = Array.isArray(this.payload) ? this.payload : [this.payload || {}];
    if (!inputs.length) return { data: [], error: null };
    const wantsRows = !!this.selectSpec;
    const prepared = [] as { columns: string[]; values: any[] }[];
    for (const input of inputs) {
      const { values } = await this.prepareEncodedRow(db, baseMeta, input);
      const columns = Object.keys(values);
      if (!columns.length) { prepared.push({ columns: ['id'], values: [uuid()] }); continue; }
      prepared.push({ columns, values: columns.map(c => values[c]) });
    }
    const sameColumns = prepared.every(p => p.columns.join('|') === prepared[0].columns.join('|'));
    const returning = wantsRows ? ' RETURNING *' : '';
    const statements: any[] = [];
    if (sameColumns) {
      const columns = prepared[0].columns;
      const placeholders = prepared.map(() => `(${columns.map(() => '?').join(',')})`).join(',');
      const params = prepared.flatMap(p => p.values);
      statements.push(db.prepare(`INSERT INTO ${quoteIdent(this.table)} (${columns.map(quoteIdent).join(',')}) VALUES ${placeholders}${returning}`).bind(...params));
    } else {
      for (const p of prepared) {
        statements.push(db.prepare(`INSERT INTO ${quoteIdent(this.table)} (${p.columns.map(quoteIdent).join(',')}) VALUES (${p.columns.map(() => '?').join(',')})${returning}`).bind(...p.values));
      }
    }
    const results = statements.length === 1 ? [await statements[0].all()] : await db.batch(statements);
    if (!wantsRows) return { data: null, error: null };
    const rawRows = results.flatMap((r: any) => r.results || []);
    const projected = await projectRows(db, this.table, rawRows, this.selectSpec);
    return this.applyMode(projected);
  }

  private async executeUpdate(db: any, baseMeta: TableMeta): Promise<DbResult> {
    if (!this.payload || typeof this.payload !== 'object') return { data: null, error: { code: 'PGRST204', message: 'No update values provided' } };
    const values: Record<string, any> = {};
    for (const [key, rawValue] of Object.entries(this.payload)) {
      if (rawValue === undefined) continue;
      if (!baseMeta.columns.has(key)) continue;
      values[key] = encodeValue(baseMeta, key, rawValue);
    }
    const columns = Object.keys(values);
    if (!columns.length) return { data: null, error: { code: 'PGRST204', message: 'No update values provided' } };
    const baseRef = quoteIdent(this.table);
    const where = await buildWhere(this.table, baseMeta, baseRef, this.filters);
    const setSql = columns.map(c => `${quoteIdent(c)} = ?`).join(', ');
    const wantsRows = !!this.selectSpec;
    const returning = wantsRows ? ' RETURNING *' : '';
    const res = await db.prepare(`UPDATE ${quoteIdent(this.table)} SET ${setSql} ${where.sql}${returning}`).bind(...columns.map(c => values[c]), ...where.params).all();
    if (!wantsRows) return { data: null, error: null };
    const projected = await projectRows(db, this.table, res.results || [], this.selectSpec);
    return this.applyMode(projected);
  }

  private async executeDelete(db: any, baseMeta: TableMeta): Promise<DbResult> {
    const baseRef = quoteIdent(this.table);
    const where = await buildWhere(this.table, baseMeta, baseRef, this.filters);
    const wantsRows = !!this.selectSpec;
    const returning = wantsRows ? ' RETURNING *' : '';
    const res = await db.prepare(`DELETE FROM ${quoteIdent(this.table)} ${where.sql}${returning}`).bind(...where.params).all();
    if (!wantsRows) return { data: null, error: null };
    const projected = await projectRows(db, this.table, res.results || [], this.selectSpec);
    return this.applyMode(projected);
  }

  private async executeUpsert(db: any, baseMeta: TableMeta): Promise<DbResult> {
    const inputs: AnyRow[] = Array.isArray(this.payload) ? this.payload : [this.payload || {}];
    if (!inputs.length) return { data: [], error: null };
    const wantsRows = !!this.selectSpec;
    const returning = wantsRows ? ' RETURNING *' : '';
    const conflictCols = String(this.onConflict || '').split(',').map(c => c.trim()).filter(Boolean);
    if (!conflictCols.length) {
      for (const [name, col] of baseMeta.columns) if (col.pk > 0) conflictCols.push(name);
    }
    const prepared = [] as { columns: string[]; values: any[]; provided: Set<string> }[];
    for (const input of inputs) {
      const { values, providedKeys } = await this.prepareEncodedRow(db, baseMeta, input);
      const columns = Object.keys(values);
      prepared.push({ columns, values: columns.map(c => values[c]), provided: providedKeys });
    }
    const sameColumns = prepared.every(p => p.columns.join('|') === prepared[0].columns.join('|'));
    const statements: any[] = [];
    const buildSql = (columns: string[], provided: Set<string>, rowCount: number) => {
      const updateColumns = columns.filter(c => !conflictCols.includes(c) && provided.has(c));
      const conflictClause = updateColumns.length
        ? ` ON CONFLICT (${conflictCols.map(quoteIdent).join(',')}) DO UPDATE SET ${updateColumns.map(c => `${quoteIdent(c)} = excluded.${quoteIdent(c)}`).join(', ')}`
        : ` ON CONFLICT (${conflictCols.map(quoteIdent).join(',')}) DO NOTHING`;
      return `INSERT INTO ${quoteIdent(this.table)} (${columns.map(quoteIdent).join(',')}) VALUES ${Array.from({ length: rowCount }, () => `(${columns.map(() => '?').join(',')})`).join(',')}${conflictClause}${returning}`;
    };
    if (sameColumns) {
      const columns = prepared[0].columns;
      const sql = buildSql(columns, prepared[0].provided, prepared.length);
      statements.push(db.prepare(sql).bind(...prepared.flatMap(p => p.values)));
    } else {
      for (const p of prepared) {
        statements.push(db.prepare(buildSql(p.columns, p.provided, 1)).bind(...p.values));
      }
    }
    const results = statements.length === 1 ? [await statements[0].all()] : await db.batch(statements);
    if (!wantsRows) return { data: null, error: null };
    const rawRows = results.flatMap((r: any) => r.results || []);
    const projected = await projectRows(db, this.table, rawRows, this.selectSpec);
    return this.applyMode(projected);
  }

  async execute(): Promise<DbResult> {
    try {
      const db = await rawDb();
      const meta = await tableMeta(this.table);
      if (!meta.columns.size) return { data: null, error: { code: '42P01', message: `relation "${this.table}" does not exist` } };
      if (this.action === 'insert') return await this.executeInsert(db, meta);
      if (this.action === 'update') return await this.executeUpdate(db, meta);
      if (this.action === 'delete') return await this.executeDelete(db, meta);
      if (this.action === 'upsert') return await this.executeUpsert(db, meta);
      return await this.executeSelect(db, meta);
    } catch (error) {
      return { data: null, error: mapDbError(error), count: null };
    }
  }
}

/* ----------------------------------- RPC ---------------------------------- */

function trigramSet(input: string) {
  const text = `  ${String(input || '').toLowerCase()} `;
  const set = new Set<string>();
  for (let i = 0; i < text.length - 2; i++) set.add(text.slice(i, i + 3));
  return set;
}
function similarity(a: string, b: string) {
  const A = trigramSet(a), B = trigramSet(b);
  if (!A.size || !B.size) return 0;
  let intersection = 0;
  for (const gram of A) if (B.has(gram)) intersection++;
  return intersection / (A.size + B.size - intersection);
}

function rpcError(code: string, message: string): DbError {
  return { code, message };
}

async function rpcConsumeRateLimit(db: any, params: AnyRow): Promise<DbResult> {
  const key = String(params.p_key ?? '');
  const limit = Number(params.p_limit);
  const windowSeconds = Number(params.p_window_seconds);
  if (!Number.isInteger(limit) || !Number.isInteger(windowSeconds) || limit < 1 || windowSeconds < 1 || key.length > 220) {
    return { data: null, error: rpcError('22023', 'invalid rate limit parameters') };
  }
  const now = Date.now();
  const nowText = new Date(now).toISOString();
  const cutoff = new Date(now - windowSeconds * 1000).toISOString();
  const sql = `
    INSERT INTO security_rate_limits (key, window_start, count, updated_at)
    VALUES (?, ?, 1, ?)
    ON CONFLICT(key) DO UPDATE SET
      window_start = CASE WHEN security_rate_limits.window_start <= ? THEN excluded.window_start ELSE security_rate_limits.window_start END,
      count = CASE WHEN security_rate_limits.window_start <= ? THEN 1 ELSE security_rate_limits.count + 1 END,
      updated_at = excluded.updated_at
    RETURNING window_start, count
  `;
  const res = await db.prepare(sql).bind(key, nowText, nowText, cutoff, cutoff).all();
  const row = res.results?.[0];
  if (!row) return { data: null, error: rpcError('D1_ERROR', 'rate limit update returned no row') };
  const count = Number(row.count);
  const windowStartMs = Date.parse(String(row.window_start));
  const windowEndMs = windowStartMs + windowSeconds * 1000;
  const retryAfter = Math.max(Math.ceil((windowEndMs - now) / 1000), 0);
  return {
    data: [{ allowed: count <= limit, remaining: Math.max(limit - count, 0), retry_after: retryAfter }],
    error: null
  };
}

async function rpcIncrementDownload(db: any, params: AnyRow): Promise<DbResult> {
  await db.prepare(`UPDATE resources SET download_count = COALESCE(download_count, 0) + 1 WHERE id = ?`).bind(String(params.p_resource_id ?? '')).all();
  return { data: null, error: null };
}

async function rpcSearchSuggestions(db: any, params: AnyRow): Promise<DbResult> {
  const query = String(params.p_query ?? '').trim();
  if (!query) return { data: [], error: null };
  const limit = Math.min(Math.max(Number.isFinite(Number(params.p_limit)) ? Math.trunc(Number(params.p_limit)) : 8, 1), 20);
  const term = query.toLowerCase();

  const [coursesRes, topicsRes, materialsRes] = await Promise.all([
    db.prepare(`SELECT id, name, short_description FROM courses WHERE published = 1 AND archived_at IS NULL`).all(),
    db.prepare(`SELECT t.id, t.name, c.name AS course_name FROM course_topics t JOIN courses c ON c.id = t.course_id WHERE t.active = 1 AND c.published = 1 AND c.archived_at IS NULL`).all(),
    db.prepare(`SELECT r.id, r.original_filename, r.chapter, r.contributor_name, r.contributor_member_id, c.name AS course_name FROM resources r JOIN courses c ON c.id = r.course_id WHERE r.published = 1 AND r.archived_at IS NULL AND c.published = 1 AND c.archived_at IS NULL`).all()
  ]);

  const hits: { result_type: string; result_id: string; label: string; secondary: string; score: number }[] = [];
  const includesTerm = (value: any) => String(value || '').toLowerCase().includes(term);
  const startsTerm = (value: any) => String(value || '').toLowerCase().startsWith(term);

  for (const row of coursesRes.results || []) {
    const name = String(row.name || '');
    const score = Math.max(similarity(name, query), startsTerm(name) ? 0.99 : 0);
    if (similarity(name, query) >= 0.18 || includesTerm(name)) {
      hits.push({ result_type: 'course', result_id: String(row.id), label: name, secondary: String(row.short_description || ''), score });
    }
  }
  for (const row of topicsRes.results || []) {
    const name = String(row.name || '');
    const score = Math.max(similarity(name, query), startsTerm(name) ? 0.98 : 0);
    if (similarity(name, query) >= 0.18 || includesTerm(name)) {
      hits.push({ result_type: 'topic', result_id: String(row.id), label: name, secondary: String(row.course_name || ''), score });
    }
  }
  const creators = new Map<string, { id: string; name: string; score: number }>();
  for (const row of materialsRes.results || []) {
    const filename = String(row.original_filename || '');
    const chapter = String(row.chapter || '');
    const contributor = String(row.contributor_name || '');
    const score = Math.max(
      similarity(filename, query),
      similarity(chapter, query),
      similarity(contributor, query),
      startsTerm(filename) ? 0.97 : 0
    );
    if (
      similarity(filename, query) >= 0.18 || similarity(chapter, query) >= 0.18 || similarity(contributor, query) >= 0.18 ||
      includesTerm(filename) || includesTerm(chapter) || includesTerm(contributor)
    ) {
      const secondaryParts = [chapter, String(row.course_name || '')].filter(Boolean);
      hits.push({ result_type: 'material', result_id: String(row.id), label: filename, secondary: secondaryParts.join(' · '), score });
    }
    if (row.contributor_member_id && contributor) {
      const creatorScore = Math.max(similarity(contributor, query), startsTerm(contributor) ? 0.96 : 0);
      if (similarity(contributor, query) >= 0.18 || includesTerm(contributor)) {
        const id = String(row.contributor_member_id);
        const existing = creators.get(id);
        if (!existing) creators.set(id, { id, name: contributor, score: creatorScore });
        else {
          if (contributor > existing.name) existing.name = contributor;
          if (creatorScore > existing.score) existing.score = creatorScore;
        }
      }
    }
  }
  for (const creator of creators.values()) {
    hits.push({ result_type: 'creator', result_id: creator.id, label: creator.name, secondary: 'مساهم في CBC', score: creator.score });
  }
  hits.sort((a, b) => (b.score - a.score) || a.label.localeCompare(b.label));
  return { data: hits.slice(0, limit), error: null };
}

async function rpcSaveAcademicProgress(db: any, params: AnyRow): Promise<DbResult> {
  const studentId = String(params.p_student_id ?? '');
  const versionId = String(params.p_version_id ?? '');
  const courseId = params.p_course_id === null || params.p_course_id === undefined || params.p_course_id === '' ? null : String(params.p_course_id);
  const status = params.p_status === null || params.p_status === undefined ? null : String(params.p_status);
  const languageTrack = params.p_language_track === null || params.p_language_track === undefined ? null : String(params.p_language_track);
  const updateTrack = params.p_update_track === true;
  const rawRevision = params.p_expected_revision;
  const expectedRevision = rawRevision === null || rawRevision === undefined ? NaN : Number(rawRevision);

  if (!Number.isFinite(expectedRevision) || expectedRevision < 0) return { data: null, error: rpcError('22023', 'invalid_expected_revision') };
  if (courseId === null && !updateTrack) return { data: null, error: rpcError('22023', 'empty_progress_update') };
  if (status !== null && !['completed', 'current'].includes(status)) return { data: null, error: rpcError('22023', 'invalid_course_status') };
  if (updateTrack && languageTrack !== null && !['german', 'english'].includes(languageTrack)) return { data: null, error: rpcError('22023', 'invalid_language_track') };

  const versionRow = await db.prepare(`SELECT id FROM curriculum_versions WHERE id = ? AND active = 1`).bind(versionId).first();
  if (!versionRow) return { data: null, error: rpcError('23503', 'inactive_curriculum_version') };
  if (courseId !== null) {
    const courseRow = await db.prepare(`SELECT id FROM curriculum_courses WHERE id = ? AND version_id = ?`).bind(courseId, versionId).first();
    if (!courseRow) return { data: null, error: rpcError('23503', 'course_not_in_curriculum') };
  }

  const timestamp = nowIso();
  await db.prepare(`INSERT INTO student_curriculum_enrollments (student_id, version_id) VALUES (?, ?) ON CONFLICT(student_id) DO NOTHING`).bind(studentId, versionId).run();
  const enrollment: any = await db.prepare(`SELECT version_id, revision FROM student_curriculum_enrollments WHERE student_id = ?`).bind(studentId).first();
  if (!enrollment || String(enrollment.version_id) !== versionId) return { data: null, error: rpcError('P0001', 'curriculum_version_conflict') };
  if (Number(enrollment.revision) !== expectedRevision) return { data: null, error: rpcError('P0001', 'academic_revision_conflict') };

  const statements: any[] = [];
  if (courseId !== null) {
    if (status === null) {
      statements.push(db.prepare(`
        DELETE FROM student_course_state
        WHERE student_id = ? AND curriculum_course_id = ?
          AND EXISTS (SELECT 1 FROM student_curriculum_enrollments WHERE student_id = ? AND version_id = ? AND revision = ?)
      `).bind(studentId, courseId, studentId, versionId, expectedRevision));
    } else {
      statements.push(db.prepare(`
        INSERT INTO student_course_state (student_id, curriculum_course_id, status, updated_at)
        SELECT ?, ?, ?, ?
        WHERE EXISTS (SELECT 1 FROM student_curriculum_enrollments WHERE student_id = ? AND version_id = ? AND revision = ?)
        ON CONFLICT(student_id, curriculum_course_id) DO UPDATE SET status = excluded.status, updated_at = excluded.updated_at
      `).bind(studentId, courseId, status, timestamp, studentId, versionId, expectedRevision));
    }
  }
  statements.push(db.prepare(`
    UPDATE student_curriculum_enrollments
    SET revision = revision + 1,
        language_track = CASE WHEN ? = 1 THEN ? ELSE language_track END,
        updated_at = ?
    WHERE student_id = ? AND version_id = ? AND revision = ?
    RETURNING revision
  `).bind(updateTrack ? 1 : 0, languageTrack, timestamp, studentId, versionId, expectedRevision));

  const results = statements.length === 1 ? [await statements[0].all()] : await db.batch(statements);
  const updateRes = results[results.length - 1];
  const updated = updateRes?.results?.[0];
  if (!updated) {
    const current: any = await db.prepare(`SELECT version_id, revision FROM student_curriculum_enrollments WHERE student_id = ?`).bind(studentId).first();
    if (!current || String(current.version_id) !== versionId) return { data: null, error: rpcError('P0001', 'curriculum_version_conflict') };
    return { data: null, error: rpcError('P0001', 'academic_revision_conflict') };
  }
  return { data: [{ new_revision: Number(updated.revision) }], error: null };
}

async function executeRpc(name: string, params: AnyRow): Promise<DbResult> {
  try {
    const db = await rawDb();
    if (name === 'consume_security_rate_limit') return await rpcConsumeRateLimit(db, params);
    if (name === 'increment_resource_download') return await rpcIncrementDownload(db, params);
    if (name === 'cbc_search_suggestions') return await rpcSearchSuggestions(db, params);
    if (name === 'cbc_save_academic_progress') return await rpcSaveAcademicProgress(db, params);
    return { data: null, error: rpcError('42883', `function ${name} does not exist`) };
  } catch (error) {
    return { data: null, error: mapDbError(error) };
  }
}

/* --------------------------------- exports -------------------------------- */

export function dbAdmin() {
  return {
    from(table: string): any { return new QueryBuilder(table); },
    rpc(name: string, params: AnyRow = {}) { return executeRpc(name, params); }
  };
}

export type DbClient = ReturnType<typeof dbAdmin>;

export async function healthCheckD1(): Promise<boolean> {
  try {
    const db = await rawDb();
    const required = ['admin_users', 'students', 'courses', 'resources', 'curriculum_courses', 'curriculum_versions', 'app_settings', 'security_rate_limits', 'student_auth_users', 'student_sessions'];
    const res = await db.prepare(`SELECT name FROM sqlite_master WHERE type = 'table'`).all();
    const names = new Set((res.results || []).map((row: any) => String(row.name)));
    return required.every(name => names.has(name));
  } catch {
    return false;
  }
}
