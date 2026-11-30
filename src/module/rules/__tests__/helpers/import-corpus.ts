/**
 * v0.99.7: runs the "Import a file…" test corpus (src/module/rules/__tests__/fixtures/import-corpus/<group>/) the way
 * the window does: route the file, plan each table (with a human's mapping from expected.json), read the notes and
 * catalogue files, combine, then compare with what expected.json says a careful person would expect. Used by
 * v0997-corpus.test.ts and scripts/import-corpus.mts (the report). Every file in the corpus is invented.
 */
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { routeFiles, combineInOrder, readNotesInOrder, type OrderedPart } from '../../importfile.ts';
import { planTable, setColumnRole, tablesToCatalogue, kindOfCell, IMPORT_KINDS, SKIP, type TablePlan } from '../../importmap.ts';
import { DEFAULT_SKIP_STATUS } from '../../obsidian.ts';
import { normHeader } from '../../catalogcsv.ts';
import type { ImportTable } from '../../importtable.ts';

export const CORPUS_DIR = 'src/module/rules/__tests__/fixtures/import-corpus';

export interface TableMapping {
  defaultKind?: string;
  columns?: Record<string, string>;
  roles?: { name?: string; kind?: string };
  kinds?: Record<string, string>;
}
export interface ItemCheck { kind: string; name: string; fields?: Record<string, unknown> }
export interface CorpusEntry {
  /** One file; or `files`, several chosen together in this order. */
  file: string;
  files?: string[];
  about?: string;
  tables?: Record<string, TableMapping>;
  expect: { counts?: Record<string, number>; items?: ItemCheck[]; errors?: boolean; notes?: string };
  /** Set once a mismatch is understood and accepted: why (the test then reports it instead of failing). */
  known?: string;
}

export interface CorpusResult {
  group: string;
  entry: CorpusEntry;
  problems: string[];
  counts: Record<string, number>;
  tables: string[];
  errors: string[];
  unknownColumns: Record<string, number>;
  skipped: number;
}

let n = 0;
const makeId = () => `c${n++}`;

const tableKey = (t: ImportTable) => `${t.source}|${t.sheet}`;

function applyMapping(t: ImportTable, p: TablePlan, m: TableMapping, problems: string[]): void {
  const find = (h: string) => t.headers.findIndex((x) => normHeader(x) === normHeader(h));
  if (m.roles?.name) { const i = find(m.roles.name); if (i < 0) problems.push(`mapping: no column "${m.roles.name}" for the name`); else setColumnRole(t, p, i, 'name'); }
  if (m.roles?.kind) { const i = find(m.roles.kind); if (i < 0) problems.push(`mapping: no column "${m.roles.kind}" for the kind`); else setColumnRole(t, p, i, 'kind'); }
  if (m.defaultKind) { if (IMPORT_KINDS.includes(m.defaultKind)) p.defaultKind = m.defaultKind; else problems.push(`mapping: "${m.defaultKind}" is not a kind`); }
  for (const [h, f] of Object.entries(m.columns ?? {})) {
    const i = find(h);
    if (i < 0) { problems.push(`mapping: no column "${h}"`); continue; }
    if (f === 'name') setColumnRole(t, p, i, 'name');
    else if (f === 'sr2e_type' || f === 'kind') setColumnRole(t, p, i, 'kind');
    else p.columns[i]!.choice = f === 'skip' ? SKIP : f;
  }
  for (const [v, k] of Object.entries(m.kinds ?? {})) {
    const u = p.unknownKinds.find((x) => normHeader(x.value) === normHeader(v));
    // A value the importer now knows by itself needs no mapping (it is checked by the counts instead).
    if (!u) { if (!kindOfCell(v)) problems.push(`mapping: no kind value "${v}" to map`); continue; }
    u.choice = k === 'skip' ? SKIP : (k as any);
  }
}

const close = (a: unknown, b: unknown) => (typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) < 1e-9 : JSON.stringify(a) === JSON.stringify(b));

function getPath(o: unknown, path: string): unknown {
  let x: any = o;
  for (const k of path.split('.')) { if (x == null || typeof x !== 'object') return undefined; x = x[k]; }
  return x;
}

/** Run one corpus entry. */
export async function runEntry(group: string, entry: CorpusEntry): Promise<CorpusResult> {
  const problems: string[] = [];
  const names = entry.files ?? [entry.file];
  const routed = await routeFiles(names.map((f) => ({ path: f, bytes: new Uint8Array(readFileSync(join(CORPUS_DIR, group, f))) })));
  const used = new Set<string>();
  const planned = routed.tables.map((table) => {
    const plan = planTable(table);
    const m = entry.tables?.[tableKey(table)];
    if (m) { used.add(tableKey(table)); applyMapping(table, plan, m, problems); }
    return { table, plan };
  });
  for (const k of Object.keys(entry.tables ?? {})) if (!used.has(k)) problems.push(`no table "${k}" was found (found: ${routed.tables.map(tableKey).join(', ') || 'none'})`);
  const parts: OrderedPart[] = [];
  const unknownColumns: Record<string, number> = {};
  let skipped = 0;
  for (const pt of planned) {
    const r = tablesToCatalogue([pt], { makeId });
    parts.push({ seq: pt.table.seq ?? 0, parsed: r.parsed });
    skipped += r.skipped.length;
    for (const [k, v] of Object.entries(r.unknownFields)) unknownColumns[k] = (unknownColumns[k] ?? 0) + v;
  }
  const notes = readNotesInOrder(routed, { makeId, description: true, skipStatus: [...DEFAULT_SKIP_STATUS] });
  parts.push(...notes.parts);
  skipped += notes.skipped.length;
  for (const [k, v] of Object.entries(notes.unknown)) unknownColumns[k] = (unknownColumns[k] ?? 0) + v;
  for (const c of routed.catalogues) parts.push({ seq: c.seq, parsed: c.parsed });
  const all = combineInOrder(parts);
  const counts: Record<string, number> = {};
  for (const t of all.templates) counts[t.type] = (counts[t.type] ?? 0) + 1;
  for (const a of all.actors) { const k = a.type === 'vehicle' ? 'vehicle' : a.critter ? 'critter' : a.type; counts[k] = (counts[k] ?? 0) + 1; }

  const ex = entry.expect;
  if (ex.errors === true && !routed.errors.length) problems.push('expected a reading error, got none');
  if (ex.errors === false && routed.errors.length) problems.push(`unexpected reading errors: ${routed.errors.slice(0, 3).join(' | ')}`);
  for (const [k, want] of Object.entries(ex.counts ?? {})) {
    const got = counts[k] ?? 0;
    if (got !== want) problems.push(`count ${k}: got ${got}, expected ${want}`);
  }
  for (const k of Object.keys(counts)) if (ex.counts && !(k in ex.counts)) problems.push(`count ${k}: got ${counts[k]}, expected none`);
  for (const it of ex.items ?? []) {
    const lower = it.name.trim().toLowerCase();
    const isActor = it.kind === 'vehicle' || it.kind === 'critter';
    const hit: any = isActor
      ? all.actors.find((a) => a.name.trim().toLowerCase() === lower && (it.kind === 'vehicle' ? a.type === 'vehicle' : a.critter))
      : all.templates.find((t) => t.type === it.kind && t.name.trim().toLowerCase() === lower);
    if (!hit) {
      const other = [...all.templates.filter((t) => t.name.trim().toLowerCase() === lower).map((t) => t.type), ...all.actors.filter((a) => a.name.trim().toLowerCase() === lower).map((a) => a.type)];
      problems.push(`item ${it.kind} "${it.name}": missing${other.length ? ` (found as ${other.join(', ')})` : ''}`);
      continue;
    }
    for (const [f, want] of Object.entries(it.fields ?? {})) {
      // A critter's attributes live in its stat block; vehicles and items in system.
      // "statBlock" (a critter's attribute lines) is checked as containing the text.
      if (f === 'statBlock') { if (!String(hit.statBlock ?? '').includes(String(want))) problems.push(`item ${it.kind} "${it.name}": statBlock ${JSON.stringify(hit.statBlock)} lacks ${JSON.stringify(want)}`); continue; }
      if (f === 'items') { const names = (hit.items ?? []).map((x: any) => x.name); for (const w of want as string[]) if (!names.includes(w)) problems.push(`item ${it.kind} "${it.name}": no item "${w}" (has ${names.join(', ')})`); continue; }
      const got = getPath(hit.system, f);
      if (!close(got, want)) problems.push(`item ${it.kind} "${it.name}": ${f} = ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`);
    }
  }
  return { group, entry, problems, counts, tables: routed.tables.map(tableKey), errors: routed.errors, unknownColumns, skipped };
}

/** Every group's entries (and files on disk that no entry names). */
export function corpusGroups(): Array<{ group: string; entries: CorpusEntry[]; unlisted: string[] }> {
  if (!existsSync(CORPUS_DIR)) return [];
  return readdirSync(CORPUS_DIR).filter((g) => statSync(join(CORPUS_DIR, g)).isDirectory()).sort().map((group) => {
    const dir = join(CORPUS_DIR, group);
    const exp = JSON.parse(readFileSync(join(dir, 'expected.json'), 'utf8')) as { files: CorpusEntry[]; together?: CorpusEntry[] };
    const listed = new Set(exp.files.map((f) => f.file));
    const together = (exp.together ?? []).map((t) => ({ ...t, file: (t.files ?? []).join(' + ') }));
    const unlisted = readdirSync(dir).filter((f) => !listed.has(f) && f !== 'expected.json' && !f.startsWith('.') && !(f.endsWith('.py')) && statSync(join(dir, f)).isFile());
    return { group, entries: [...exp.files, ...together], unlisted };
  });
}
