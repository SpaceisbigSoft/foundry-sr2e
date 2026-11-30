/**
 * v0.99.7: "Import a file…" (GM panel > Setup > Item catalogue). One window for other people's own databases: CSV and
 * TSV text, Excel and LibreOffice workbooks, JSON lists, Markdown notes (properties or a stats table), the system's
 * own catalogue files, and zips of any of them. Each table found gets a column-matching step (a header or kind the
 * system doesn't know can be pointed at a field or a kind; the choices are remembered for files with the same
 * headers), then everything is loaded into the world or saved as one catalogue file, as the other catalogue tools do.
 *
 * The reading and planning are pure: rules/importfile.ts (which reader), rules/importmap.ts (the mapping) and the
 * readers it names. Book text stays at the user's table: the window says so, and nothing here ships any.
 */
import { SYSTEM } from '../config/system.ts';
import { escHtml } from '../rules/html.ts';
import { catalogueToJson } from '../rules/index.ts';
import { DEFAULT_SKIP_STATUS, OBSIDIAN_KINDS } from '../rules/obsidian.ts';
import { routeFiles, combineInOrder, readNotesInOrder, IMPORT_EXTENSIONS, IMPORT_MAX_BYTES, type InputFile, type OrderedPart, type RoutedFiles } from '../rules/importfile.ts';
import {
  planTable, planKinds, fieldChoices, dateAsFraction, tablesToCatalogue, mappingKey, rememberPlan, pruneMappings, setColumnRole, refreshAuto, IMPORT_KINDS, AUTO, SKIP, KIND_FIELD,
  type PlannedTable, type RememberedMapping, type TablePlan,
} from '../rules/importmap.ts';
import { looksLikeMangledFraction } from '../rules/sheetread.ts';
import { addCount } from '../rules/importtable.ts';
import { t as tx, tCount } from '../helpers/i18n.ts';
import { startProgress } from './progress.ts';
import {
  worldTemplates, download, reportCatalogueLoad, catalogueLoadPreview, loadCatalogue, catalogueLoadSteps, obsidianKindLabel, skippedByReason,
  type CatalogueLoadResult,
} from './catalogue.ts';

const { DialogV2 } = foundry.applications.api;
const esc = escHtml;
const randomId = () => `w-${(foundry.utils as any).randomID?.() ?? Math.random().toString(36).slice(2, 12)}`;

/** The world setting that remembers the column choices, by layout (rules/importmap.ts `mappingKey`); registered in settings.ts. */
export const IMPORT_MAPPINGS_SETTING = 'importMappings';
/** How long the preview waits after the last change before it reads the tables again. */
const PREVIEW_DELAY_MS = 250;
/** The most tables the matching step shows (each is a section; more are read with their automatic choices). */
const MAX_TABLES_SHOWN = 30;

function remembered(): Record<string, RememberedMapping> {
  try { return ((game as any).settings.get(SYSTEM.id, IMPORT_MAPPINGS_SETTING) ?? {}) as Record<string, RememberedMapping>; } catch { return {}; }
}

async function remember(list: readonly PlannedTable[]): Promise<void> {
  const all = { ...remembered() };
  const now = Date.now();
  // A table left unticked isn't remembered (its tab may share headers with one that was read).
  for (const { table, plan } of list) { if (plan.skip) continue; const k = mappingKey(table.headers); all[k] = rememberPlan(table, plan, Object.hasOwn(all, k) ? all[k]! : null, now); }
  try { await (game as any).settings.set(SYSTEM.id, IMPORT_MAPPINGS_SETTING, pruneMappings(all)); } catch (e) { console.warn('sr2e | import a file: the column choices were not saved', e); }
}

/** A kind's label ('weapon' → Weapons, 'vehicle' → Vehicles, 'critter' → Critters). */
function kindLabel(kind: string): string {
  if (kind === 'vehicle') return tx('SR2E.ImportFile997.vehicles');
  return obsidianKindLabel(kind);
}

/** The chosen files' bytes, with their paths (a folder's files keep their place in it). */
async function readChosen(files: readonly File[]): Promise<{ inputs: InputFile[]; tooMuch: boolean }> {
  const inputs: InputFile[] = [];
  let total = 0;
  for (const f of files) {
    const path = String((f as any).webkitRelativePath || f.name || '').replace(/\\/g, '/');
    if (!IMPORT_EXTENSIONS.some((x) => path.toLowerCase().endsWith(x))) continue;
    if (total + Number(f.size ?? 0) > IMPORT_MAX_BYTES) return { inputs, tooMuch: true };
    total += Number(f.size ?? 0);
    inputs.push({ path, bytes: new Uint8Array(await f.arrayBuffer()) });
  }
  return { inputs, tooMuch: false };
}

interface ImportChoices { files: File[]; mode: string; fill: boolean; desc: boolean; skip: string; kinds: string[] }

async function chooseFiles(): Promise<ImportChoices | null> {
  const kinds = OBSIDIAN_KINDS.map((k) => `<label class="sr2e-check"><input type="checkbox" name="kind" value="${esc(k)}" checked> ${esc(kindLabel(k))}</label>`).join('');
  const r = await DialogV2.prompt({
    window: { title: tx('SR2E.ImportFile997.title'), icon: 'fa-solid fa-file-import' }, classes: ['sr2e-dialog', 'sr2e-importfile'], position: { width: 600 },
    content: `<p class="hint">${tx('SR2E.ImportFile997.intro')}</p>
      <div class="form-group"><label>${tx('SR2E.ImportFile997.files')}</label><input type="file" name="files" multiple accept="${IMPORT_EXTENSIONS.join(',')}"></div>
      <div class="form-group"><label>${tx('SR2E.ImportFile997.folder')}</label><input type="file" name="folder" webkitdirectory multiple></div>
      <div class="form-group"><label>${tx('SR2E.Dialog.Catalogue.sameNameAlreadyHere')}</label><select name="mode">
        <option value="replace">${tx('SR2E.Dialog.Catalogue.replaceIt')}</option><option value="skip">${tx('SR2E.Dialog.Catalogue.keepMine')}</option><option value="copy">${tx('SR2E.Dialog.Catalogue.keepBothTemplatesGet2Kits')}</option></select></div>
      <label class="sr2e-check"><input type="checkbox" name="fill" checked> ${tx('SR2E.Dialog.Catalogue.fillInMissingValuesOfMatching')}</label>
      <details class="sr2e-importfile-notes"><summary>${tx('SR2E.ImportFile997.notesOptions')}</summary>
        <label class="sr2e-check"><input type="checkbox" name="desc" checked> ${tx('SR2E.Obsidian997.desc')}</label>
        <div class="form-group"><label>${tx('SR2E.Obsidian997.skipStatus')}</label><input type="text" name="skip" value="${esc(DEFAULT_SKIP_STATUS.join(', '))}"></div>
        <fieldset class="sr2e-pick-list"><legend>${tx('SR2E.Obsidian997.kinds')}</legend>${kinds}</fieldset>
      </details>
      <p class="hint">${tx('SR2E.ImportFile997.formatHint')}</p>`,
    ok: {
      label: tx('SR2E.Dialog.Catalogue.next'),
      callback: (_e: Event, b: any) => {
        const el = b.form.elements;
        return {
          files: [...(el.files?.files ?? []), ...(el.folder?.files ?? [])] as File[], mode: String(el.mode.value), fill: Boolean(el.fill.checked), desc: Boolean(el.desc.checked),
          skip: String(el.skip.value ?? ''), kinds: [...b.form.querySelectorAll('input[name="kind"]:checked')].map((i: any) => String(i.value)),
        };
      },
    },
    rejectClose: false,
  });
  return r && typeof r === 'object' ? (r as ImportChoices) : null;
}

/** The window's state while the user matches columns. */
interface Session {
  routed: RoutedFiles;
  planned: PlannedTable[];
  choices: ImportChoices;
  /** v0.99.7 review (M3): each table's reading, kept until its plan changes (the summary redraws after every choice). */
  cache: Map<number, { sig: string; res: ReturnType<typeof tablesToCatalogue> }>;
  /** The notes' and catalogue files' part, read once (the matching changes only the tables'). */
  fixed: { parts: OrderedPart[]; skipped: Array<{ path: string; reason: string }>; warnings: string[]; unknown: Record<string, number>; notes: number };
}

/** One table's reading, from the cache while its plan is unchanged. */
function readTable(s: Session, i: number): ReturnType<typeof tablesToCatalogue> {
  const pt = s.planned[i]!;
  const sig = JSON.stringify(pt.plan);
  const hit = s.cache.get(i);
  if (hit && hit.sig === sig) return hit.res;
  const only = s.choices.kinds.length === OBSIDIAN_KINDS.length ? [] : s.choices.kinds;
  const res = tablesToCatalogue([pt], { existing: worldTemplates(), makeId: randomId, only });
  s.cache.set(i, { sig, res });
  return res;
}

/** Everything read into one catalogue, with the counts the window shows (counted after duplicates are merged). */
function readAll(s: Session) {
  const per = s.planned.map((_, i) => readTable(s, i));
  // In the order the files were read: a later file's entry wins a duplicate, whatever its format.
  const parsed = combineInOrder([
    ...per.map((t, i) => ({ seq: s.planned[i]!.table.seq ?? 0, parsed: t.parsed })),
    ...s.fixed.parts,
    ...s.routed.catalogues.map((c) => ({ seq: c.seq, parsed: c.parsed })),
  ]);
  const counts: Record<string, number> = {};
  for (const tp of parsed.templates) counts[tp.type] = (counts[tp.type] ?? 0) + 1;
  for (const a of parsed.actors) { const k = a.type === 'vehicle' ? 'vehicle' : a.critter ? 'critter' : a.type; counts[k] = (counts[k] ?? 0) + 1; }
  const unknown: Record<string, number> = { ...s.fixed.unknown };
  for (const t of per) for (const [k, n] of Object.entries(t.unknownFields)) addCount(unknown, k, n);
  const dupes = parsed.duplicates.map((d) => tx('SR2E.ImportFile997.duplicate', { thing: d }));
  return { parsed, counts, skipped: [...per.flatMap((t) => t.skipped), ...s.fixed.skipped], warnings: [...dupes, ...per.flatMap((t) => t.warnings), ...s.fixed.warnings], unknown };
}

/** A column's menu value for its role (the name or kind column), else its choice. */
const ROLE_NAME = '@name';
const ROLE_KIND = '@kind';

function columnOptions(kinds: readonly string[], col: TablePlan['columns'][number], role: '' | typeof ROLE_NAME | typeof ROLE_KIND): string {
  const seen = new Set<string>();
  const opts: string[] = [];
  const current = role || col.choice;
  const add = (value: string, label: string) => { if (seen.has(value)) return; seen.add(value); opts.push(`<option value="${esc(value)}"${current === value ? ' selected' : ''}>${esc(label)}</option>`); };
  add(ROLE_NAME, tx('SR2E.ImportFile997.isName'));
  add(ROLE_KIND, tx('SR2E.ImportFile997.isKind'));
  add(AUTO, role ? tx('SR2E.ImportFile997.notRole') : col.auto ? tx('SR2E.ImportFile997.auto', { field: col.auto }) : tx('SR2E.ImportFile997.notUsedAuto'));
  add(SKIP, tx('SR2E.ImportFile997.skip'));
  // The name and kind are the two role entries above; the description is named in the user's language.
  for (const k of kinds.length ? kinds : [null]) {
    for (const f of fieldChoices(k)) {
      if (f.value === 'name' || f.value === KIND_FIELD) continue;
      add(f.value, f.value === 'description' ? tx('SR2E.ImportFile997.fieldDescription') : kinds.length > 1 ? `${f.label} (${kindLabel(k!)})` : f.label);
    }
  }
  // A remembered choice no listed kind offers stays selectable, so it isn't lost by opening the window.
  if (!role && !seen.has(col.choice)) add(col.choice, col.choice);
  return opts.join('');
}

function kindOptions(selected: string, blank: string, withSkip = false): string {
  return [`<option value=""${selected ? '' : ' selected'}>${esc(blank)}</option>`,
    ...(withSkip ? [`<option value="${SKIP}"${selected === SKIP ? ' selected' : ''}>${esc(tx('SR2E.ImportFile997.leaveRowsOut'))}</option>`] : []),
    ...IMPORT_KINDS.map((k) => `<option value="${esc(k)}"${selected === k ? ' selected' : ''}>${esc(kindLabel(k))}</option>`)].join('');
}

function tableSection(pt: PlannedTable, ti: number): string {
  const { table, plan } = pt;
  const kinds = planKinds(table, plan);
  const title = `${table.source}${table.sheet ? ` — ${table.sheet}` : ''}`;
  const rows = plan.columns.map((c) => {
    const role = c.index === plan.nameColumn ? ROLE_NAME : c.index === plan.kindColumn ? ROLE_KIND : '';
    const odd = !role && c.samples.some((v) => looksLikeMangledFraction(v) || dateAsFraction(v) !== null) ? ` <span class="sr2e-warn" title="${esc(tx('SR2E.ImportFile997.dateHint'))}">⚠</span>` : '';
    return `<tr><td>${esc(c.header)}</td><td class="hint">${esc(c.samples.join(', '))}${odd}</td>
      <td><select data-table="${ti}" data-col="${c.index}">${columnOptions(kinds, c, role)}</select></td></tr>`;
  }).join('');
  const nameSel = plan.nameColumn < 0 ? `<div class="form-group"><label>${tx('SR2E.ImportFile997.nameColumn')}</label><select data-table="${ti}" data-name="1">
      <option value="">${esc(tx('SR2E.ImportFile997.choose'))}</option>${table.headers.map((h, i) => `<option value="${i}">${esc(h || `#${i + 1}`)}</option>`).join('')}</select></div>` : '';
  // A value given no kind is read as the default kind, when there is one.
  const unknownBlank = plan.defaultKind ? tx('SR2E.ImportFile997.useDefault', { kind: kindLabel(plan.defaultKind) }) : tx('SR2E.ImportFile997.choose');
  const unknownKinds = plan.unknownKinds.map((u, ui) => `<tr><td>${esc(u.value)}</td><td class="hint">${esc(tCount(u.rows, 'SR2E.Count.row'))}</td>
      <td><select data-table="${ti}" data-kindvalue="${ui}">${kindOptions(u.choice, unknownBlank, true)}</select></td></tr>`).join('');
  return `<fieldset class="sr2e-importfile-table" data-table="${ti}"><legend>${esc(title)} · ${esc(tCount(table.rows.length, 'SR2E.Count.row'))}</legend>
    <label class="sr2e-check"><input type="checkbox" data-table="${ti}" data-read="1"${plan.skip ? '' : ' checked'}> ${tx('SR2E.ImportFile997.readTable')}${table.hidden ? ` <span class="hint">${tx('SR2E.ImportFile997.hiddenSheet')}</span>` : ''}</label>
    <div class="form-group"><label>${tx('SR2E.ImportFile997.defaultKind')}</label><select data-table="${ti}" data-default="1">${kindOptions(plan.defaultKind, tx('SR2E.ImportFile997.noDefault'))}</select></div>
    ${nameSel}
    <table class="sr2e-importfile-cols"><thead><tr><th>${tx('SR2E.ImportFile997.column')}</th><th>${tx('SR2E.ImportFile997.example')}</th><th>${tx('SR2E.ImportFile997.readsAs')}</th></tr></thead><tbody>${rows}</tbody></table>
    ${unknownKinds ? `<p>${tx('SR2E.ImportFile997.unknownKinds')}</p><table class="sr2e-importfile-cols"><tbody>${unknownKinds}</tbody></table>` : ''}
  </fieldset>`;
}

function summaryHtml(s: Session): string {
  const all = readAll(s);
  const pv = catalogueLoadPreview(all.parsed);
  const counts = Object.entries(all.counts).filter(([, n]) => n > 0).map(([k, n]) => `<li>${esc(kindLabel(k))}: ${n}</li>`).join('');
  const kitN = all.parsed.kits.length;
  const reasons = skippedByReason(all.skipped).slice(0, 8).map(([why, n]) => `<li>${esc(why)}: ${n}</li>`).join('');
  const unknown = Object.entries(all.unknown).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, n]) => `${esc(k)} (${n})`).join(', ');
  const nothing = !all.parsed.templates.length && !all.parsed.actors.length && !kitN;
  // Values left out are counted apart from the other notes (dates read back, a thing in two files).
  const notRead = all.warnings.filter((w) => / left out\.$/.test(w)).length;
  return `${nothing ? `<p class="sr2e-warn">${tx('SR2E.ImportFile997.nothingYet')}</p>` : `<p>${tx('SR2E.ImportFile997.makes')}</p><ul>${counts}${kitN ? `<li>${esc(tx('SR2E.ImportFile997.kits', { n: kitN }))}</li>` : ''}</ul>`}
    ${pv.actorsExisting ? `<p class="hint">${tx('SR2E.Dialog.Catalogue.alreadyInTheWorld', { plural: esc(String(pv.actorsExisting)), part: s.choices.fill ? tx('SR2E.Dialog.Catalogue.theirItemsMissingValuesFilledIn') : tx('SR2E.Dialog.Catalogue.leftAsTheyAre') })}</p>` : ''}
    ${reasons ? `<p>${tx('SR2E.ImportFile997.leftOut', { n: all.skipped.length })}</p><ul>${reasons}</ul>` : ''}
    ${notRead ? `<p class="hint">${tx('SR2E.ImportFile997.notRead', { n: notRead })}</p>` : ''}
    ${all.warnings.length - notRead ? `<p class="hint">${tx('SR2E.ImportFile997.otherNotes', { n: all.warnings.length - notRead })}</p>` : ''}
    ${unknown ? `<p class="hint">${tx('SR2E.ImportFile997.unknownColumns', { fields: unknown })}</p>` : ''}`;
}

/**
 * v0.99.7 (review L5): whether a failure is the browser running out of room (files too large for it), not a bug: a
 * RangeError (an array or string past its limit) or an out-of-memory error. Exported for the tests.
 */
export function failedForSize(e: unknown): boolean {
  if (e instanceof RangeError) return true;
  const m = String((e as any)?.name ?? '') + ' ' + String((e as any)?.message ?? e ?? '');
  return /out of memory|allocation failed|invalid (string|array) length|array buffer allocation/i.test(m);
}

/**
 * v0.99.7 (audit; review L5): a reading that fails says so in the window instead of breaking it: "too large" only when
 * it ran out of room (or an import limit was met), otherwise "could not be read" with the error in the console.
 */
function readFailNotice(e: unknown, tooLarge = false): void {
  console.error('sr2e | import a file: the files could not be read', e);
  ui.notifications.error(tooLarge || failedForSize(e) ? tx('SR2E.App.ImportFile.tooLarge') : tx('SR2E.App.ImportFile.couldNotRead'), { permanent: true });
}

/** The summary, or a short note when reading the tables failed ("too large" only when that is why). */
function safeSummary(s: Session): string {
  try { return summaryHtml(s); } catch (e) {
    console.error('sr2e | import a file: the summary could not be built', e);
    return `<p class="sr2e-warn">${esc(s.routed.tooLarge || failedForSize(e) ? tx('SR2E.App.ImportFile.tooLarge') : tx('SR2E.App.ImportFile.couldNotRead'))}</p>`;
  }
}

function filesHtml(r: RoutedFiles): string {
  const parts: string[] = [];
  if (r.tables.length) parts.push(tx('SR2E.ImportFile997.foundTables', { n: r.tables.length }));
  if (r.notes.length) parts.push(tx('SR2E.ImportFile997.foundNotes', { n: r.notes.length }));
  if (r.catalogues.length) parts.push(tx('SR2E.ImportFile997.foundCatalogues', { n: r.catalogues.length }));
  if (r.emptyTables) parts.push(tx('SR2E.ImportFile997.emptyTables', { n: r.emptyTables }));
  const problems = r.errors.slice(0, 6).map((e) => `<li>${esc(e)}</li>`).join('');
  return `<p>${esc(parts.join(' · '))}</p>
    ${r.ignored.length ? `<p class="hint">${tx('SR2E.ImportFile997.ignored', { n: r.ignored.length, files: esc(r.ignored.slice(0, 5).join(', ')) })}</p>` : ''}
    ${problems ? `<p>${tx('SR2E.ImportFile997.problems', { n: r.errors.length })}</p><ul class="sr2e-warn">${problems}</ul>` : ''}`;
}

/** Wire the matching step's menus to the plans, and redraw the summary (and a table, when its kinds change). */
function wire(root: HTMLElement, s: Session): void {
  const out = root.querySelector<HTMLElement>('.sr2e-importfile-summary');
  let timer: ReturnType<typeof setTimeout> | null = null;
  const later = () => { if (timer) clearTimeout(timer); timer = setTimeout(() => { timer = null; if (out) out.innerHTML = safeSummary(s); }, PREVIEW_DELAY_MS); };
  const redrawTable = (ti: number) => {
    const fs = root.querySelector<HTMLElement>(`fieldset.sr2e-importfile-table[data-table="${ti}"]`);
    const pt = s.planned[ti];
    if (!fs || !pt) return;
    refreshAuto(pt.table, pt.plan);
    fs.outerHTML = tableSection(pt, ti);
  };
  root.addEventListener('change', (ev) => {
    const box = ev.target as HTMLInputElement | null;
    if (box?.tagName === 'INPUT' && box.dataset.read && box.dataset.table !== undefined) {
      const pt = s.planned[Number(box.dataset.table)];
      if (pt) { pt.plan.skip = !box.checked; later(); }
      return;
    }
    const el = ev.target as HTMLSelectElement | null;
    if (!el || el.tagName !== 'SELECT' || el.dataset.table === undefined) return;
    const pt = s.planned[Number(el.dataset.table)];
    if (!pt) return;
    const v = String(el.value ?? '');
    if (el.dataset.col !== undefined) {
      const i = Number(el.dataset.col);
      const c = pt.plan.columns[i];
      const wasRole = i === pt.plan.nameColumn || i === pt.plan.kindColumn;
      if (v === ROLE_NAME) setColumnRole(pt.table, pt.plan, i, 'name');
      else if (v === ROLE_KIND) setColumnRole(pt.table, pt.plan, i, 'kind');
      else {
        if (wasRole) setColumnRole(pt.table, pt.plan, i, null);
        if (c) c.choice = v;
      }
      if (wasRole || v === ROLE_NAME || v === ROLE_KIND) redrawTable(Number(el.dataset.table));
    } else if (el.dataset.default) {
      pt.plan.defaultKind = IMPORT_KINDS.includes(v) ? v : '';
      redrawTable(Number(el.dataset.table));
    } else if (el.dataset.kindvalue !== undefined) {
      const u = pt.plan.unknownKinds[Number(el.dataset.kindvalue)];
      if (u) u.choice = v === SKIP ? SKIP : IMPORT_KINDS.includes(v) ? v : '';
      redrawTable(Number(el.dataset.table));
    } else if (el.dataset.name) {
      const i = v === '' ? -1 : Number(v);
      if (Number.isInteger(i) && i >= 0 && i < pt.table.headers.length) setColumnRole(pt.table, pt.plan, i, 'name');
      redrawTable(Number(el.dataset.table));
    }
    later();
  });
}

/** The window: choose the files, match the columns, then load into the world or save as a catalogue file. */
export async function importFileDialog(): Promise<void> {
  if (!(game as any).user?.isGM) return void ui.notifications.warn(tx('SR2E.Notify.Catalogue.onlyTheGmCanChangeThe'));
  const choices = await chooseFiles();
  if (!choices) return;
  if (!choices.files.length) return void ui.notifications.warn(tx('SR2E.ImportFile997.noFiles'));
  let routed: RoutedFiles;
  let s: Session;
  let cutShort = false;
  try {
    const chosen = await readChosen(choices.files);
    if (chosen.tooMuch) ui.notifications.warn(tx('SR2E.ImportFile997.tooMuch'));
    if (!chosen.inputs.length) return void ui.notifications.warn(tx('SR2E.ImportFile997.noneReadable'));
    routed = await routeFiles(chosen.inputs);
    if (routed.errors.length) console.warn('sr2e | import a file, problems reading the files:', routed.errors);
    // v0.99.7 (audit): a limit of the import stopped a read: say so plainly (the list of problems says which file).
    if (routed.tooLarge) { cutShort = true; ui.notifications.warn(tx('SR2E.App.ImportFile.cutShort'), { permanent: true }); }

    const notesOut = readNotesInOrder(routed, {
      existing: worldTemplates(), makeId: randomId, description: choices.desc,
      skipStatus: choices.skip.split(/[,;]/).map((x) => x.trim()).filter(Boolean),
      only: choices.kinds.length === OBSIDIAN_KINDS.length ? [] : choices.kinds,
    });
    const mem = remembered();
    s = {
      routed, choices, cache: new Map(),
      planned: routed.tables.map((table) => ({ table, plan: planTable(table, { remembered: Object.hasOwn(mem, mappingKey(table.headers)) ? mem[mappingKey(table.headers)]! : null }) })),
      fixed: { parts: notesOut.parts, skipped: notesOut.skipped, warnings: notesOut.warnings, unknown: notesOut.unknown, notes: notesOut.notes },
    };
  } catch (e) { return void readFailNotice(e, cutShort); }
  if (!routed.tables.length && !routed.notes.length && !routed.catalogues.length) {
    console.warn('sr2e | import a file: nothing to read.', { errors: routed.errors, skipped: routed.ignored, sheetsWithNoRows: routed.emptyTables });
    for (const e of routed.errors.slice(0, 3)) ui.notifications.warn(esc(e));
    return void ui.notifications.warn(tx('SR2E.ImportFile997.noneReadable'));
  }
  const shown = s.planned.slice(0, MAX_TABLES_SHOWN).map((pt, i) => tableSection(pt, i)).join('');
  const choice = await DialogV2.wait({
    window: { title: tx('SR2E.ImportFile997.title'), icon: 'fa-solid fa-file-import' }, classes: ['sr2e-dialog', 'sr2e-importfile'], position: { width: 760 },
    content: `<div class="sr2e-importfile-body">${filesHtml(routed)}
      ${s.planned.length ? `<p class="hint">${tx('SR2E.ImportFile997.matchHint')}</p>${shown}${s.planned.length > MAX_TABLES_SHOWN ? `<p class="hint">${tx('SR2E.ImportFile997.moreTables', { n: s.planned.length - MAX_TABLES_SHOWN })}</p>` : ''}
        <label class="sr2e-check"><input type="checkbox" name="remember" checked> ${tx('SR2E.ImportFile997.remember')}</label>` : ''}
      <div class="sr2e-importfile-summary sr2e-cat-preview">${safeSummary(s)}</div>
      <p class="hint">${tx('SR2E.Obsidian997.consoleHint')}</p></div>`,
    buttons: [
      { action: 'load', label: tx('SR2E.Obsidian997.load'), icon: 'fa-solid fa-file-arrow-up', default: true, callback: (_e: Event, b: any) => ({ go: 'load', remember: Boolean(b.form?.elements?.remember?.checked) }) },
      { action: 'save', label: tx('SR2E.Obsidian997.save'), icon: 'fa-solid fa-file-arrow-down', callback: (_e: Event, b: any) => ({ go: 'save', remember: Boolean(b.form?.elements?.remember?.checked) }) },
      { action: 'cancel', label: tx('SR2E.Obsidian997.cancel') },
    ],
    render: (_ev: any, dlg: any) => {
      const root: HTMLElement | null = dlg?.element instanceof HTMLElement ? dlg.element : _ev?.target?.element instanceof HTMLElement ? _ev.target.element : null;
      if (root) wire(root, s);
    },
    rejectClose: false,
  });
  if (!choice || typeof choice !== 'object') return;
  const go = (choice as any).go as string;
  if (s.planned.length && (choice as any).remember) await remember(s.planned);
  let all: ReturnType<typeof readAll>;
  try { all = readAll(s); } catch (e) { return void readFailNotice(e, Boolean(s.routed.tooLarge)); }
  if (all.skipped.length) console.warn('sr2e | import a file, rows and notes left out:', all.skipped);
  if (all.warnings.length) console.warn('sr2e | import a file, values not read and other notes:', all.warnings);
  if (!all.parsed.templates.length && !all.parsed.actors.length && !all.parsed.kits.length) return void ui.notifications.warn(tx('SR2E.ImportFile997.nothingYet'));
  if (go === 'save') {
    download(catalogueToJson({ templates: all.parsed.templates, kits: all.parsed.kits, actors: all.parsed.actors, exportedAt: new Date().toISOString(), systemVersion: String((game as any).system?.version ?? '') }),
      'application/json', `sr2e-catalogue-import-${(game as any).world?.id ?? 'world'}.json`);
    ui.notifications.info(tx('SR2E.Notify.Catalogue.bookTextWarning'), { permanent: true });
    return;
  }
  if (go !== 'load') return;
  const progress = startProgress(tx('SR2E.Notify.Catalogue.loadingTheCatalogue'), catalogueLoadSteps(all.parsed, choices.fill));
  let res: CatalogueLoadResult;
  try { res = await loadCatalogue('', choices.mode as any, { fill: choices.fill, parsed: all.parsed as any, progress }); } finally { progress.done(); }
  reportCatalogueLoad(res);
}
