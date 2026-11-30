/**
 * v0.99.7: the column mapping of "Import a file…". Every table a reader found (rules/importtable.ts: a sheet, a CSV
 * file, a Markdown table, a JSON list) is planned here: which column names the thing, which gives its kind, and what
 * each other column fills. A header the system doesn't know ("Dmg Code", "Conc.") can be pointed at a field instead of
 * being dropped, and a Type value it doesn't know ("Hold-out") at a kind. The choices are remembered per set of
 * headers, so the next file laid out the same way needs none.
 *
 * Each row then becomes a note with properties and goes through the Obsidian notes reader (rules/obsidian.ts), so a
 * table row and a note are read by exactly the same rules: items through the catalogue's table reader, vehicles and
 * critters as actors. Foundry-free.
 */
import {
  CATALOGUE_COLUMNS, CATALOGUE_SHORTHANDS, CATALOGUE_TYPES, VEHICLE_COLUMNS, VEHICLE_SHORTHANDS, TYPE_COLUMN_FALLBACK, catalogueTypeOf, normHeader, resolveColumn,
  type CatalogueType,
} from './catalogcsv.ts';
import { noteKindOf, notesToCatalogue, weaponClassSkill, OBSIDIAN_KINDS, type NoteFile, type ObsidianResult } from './obsidian.ts';
import { NAME_HEADER_WORDS, type ImportTable } from './importtable.ts';
import type { ItemTemplate } from './items.ts';

/** A kind a row can be: an item type, 'vehicle' or 'critter' (the notes reader's kinds). */
export type ImportKind = string;
export const IMPORT_KINDS: readonly ImportKind[] = OBSIDIAN_KINDS;

/** A column choice: keep what the header means by itself, don't use the column, or read it as this header. */
export const AUTO = '@auto';
/** The header a column read as the kind is written under (the notes reader's own). */
export const KIND_FIELD = 'sr2e_type';
export const SKIP = '@skip';

const NAME_WORDS: ReadonlySet<string> = NAME_HEADER_WORDS;
const TYPE_WORDS = new Set(['type', 'itemtype', 'kind', 'sr2etype', 'category', 'tipo', 'typ', 'art', 'kategorie', 'categoria', 'categorie', 'clase', 'klasse', 'genre']);
/** A word compared without case, accents or punctuation ("Ausrüstung" → "ausrustung"). */
const bare = (s: string) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
/** v0.99.7 (the corpus): the kinds' usual names in German, Spanish, French and Italian. */
const FOREIGN_KINDS: Readonly<Record<string, ImportKind>> = {
  waffe: 'weapon', waffen: 'weapon', arma: 'weapon', armas: 'weapon', arme: 'weapon', armes: 'weapon', armi: 'weapon',
  panzerung: 'armor', rustung: 'armor', armadura: 'armor', armaduras: 'armor', armure: 'armor', armatura: 'armor',
  ausrustung: 'gear', equipo: 'gear', equipamiento: 'gear', equipement: 'gear', equipaggiamento: 'gear', ausstattung: 'gear',
  zauber: 'spell', zauberspruch: 'spell', hechizo: 'spell', hechizos: 'spell', conjuro: 'spell', incantesimo: 'spell',
  cybertech: 'cyberware', cyberwear: 'cyberware', biowear: 'cyberware', bioware: 'cyberware', genetech: 'cyberware',
  fahrzeug: 'vehicle', fahrzeuge: 'vehicle', vehiculo: 'vehicle', vehiculos: 'vehicle', vehicule: 'vehicle', veicolo: 'vehicle', drohne: 'vehicle', dron: 'vehicle',
  kreatur: 'critter', criatura: 'critter', creature: 'critter', critter: 'critter',
  fertigkeit: 'skill', habilidad: 'skill', competence: 'skill', abilita: 'skill',
};
/** The property the notes reader takes a note's kind from first. */
const KIND_KEY = 'sr2e_type';
/** v0.99.7 (audit): an item kind the catalogue has columns for (never a name inherited from Object.prototype). */
const isItemKind = (kind: string | null | undefined): kind is CatalogueType => !!kind && (CATALOGUE_TYPES as readonly string[]).includes(kind);
/** The kind's own type field (a spell's spellType), when it has one. */
const typeFallback = (kind: string): string | undefined => (isItemKind(kind) ? TYPE_COLUMN_FALLBACK[kind] : undefined);
const CRITTER_KEYS = ['body', 'quickness', 'strength', 'charisma', 'intelligence', 'willpower', 'essence', 'reaction', 'powers', 'weaknesses', 'attacks', 'habitat', 'range', 'armor'];

/** The kind a cell names (any word the notes reader takes: "Weapons", "Bioware", "Drone"…), or null. */
export function kindOfCell(text: string): ImportKind | null {
  const t = String(text ?? '').trim();
  if (!t) return null;
  const k = noteKindOf(t) ?? noteKindOf(t.replace(/s$/i, '')) ?? noteKindOf(t.replace(/es$/i, ''));
  if (k) return k.kind === 'item' ? k.type : k.kind;
  const c = catalogueTypeOf(t);
  if (c) return c.type;
  if (Object.prototype.hasOwnProperty.call(FOREIGN_KINDS, bare(t))) return FOREIGN_KINDS[bare(t)]!;
  // v0.99.7 (the corpus): a weapon class ("Heavy Pistol", "SMG", "Pistols", "Hold-out") is a weapon (its class is kept).
  return isWeaponClass(t) ? 'weapon' : null;
}

/**
 * A cell that is a weapon class and nothing else ("Heavy Pistol", "SMGs", "Knives"), never a thing that only mentions
 * one ("Sentry drone", "Laser microphone", "Shotgun shells", "Survival knife", "Pistol holster").
 */
const WEAPON_CLASS_CELL = new RegExp('^(?:(?:light|heavy|machine|hold-?out|holdout|sporting|sniper|assault|hunting|combat|sport|pocket)\\s+)?'
  + '(?:pistols?|revolvers?|rifles?|shotguns?|carbines?|smgs?|sub-?machine\\s*guns?|machine\\s*guns?|[lmh]mgs?|assault\\s*cannons?|'
  + 'grenade\\s*launchers?|missile\\s*launchers?|rocket\\s*launchers?|launchers?|crossbows?|bows?|blades?|swords?|knives|knife|axes?|'
  + 'clubs?|batons?|whips?|pole\\s*arms?|polearms?|staffs?|melee(?:\\s*weapons?)?|edged\\s*weapons?|throwing\\s*weapons?|tasers?|hold-?outs?|holdouts?)$', 'i');
export function isWeaponClass(text: string): boolean {
  const t = String(text ?? '').trim();
  return WEAPON_CLASS_CELL.test(t) && weaponClassSkill(t.replace(/knives/i, 'knife')) !== null;
}

/** The word a table's name gives its kind by (the tab's or the file's: "Drones", "Bioware"), as noteKindOf reads it. */
function kindWordFor(t: Pick<ImportTable, 'source' | 'sheet'>): string | null {
  const base = (t.source.split('/').pop() ?? t.source).replace(/\.[a-z0-9]+$/i, '');
  for (const w of [t.sheet, base]) {
    const nw = nameWords(w);
    if (!nw) continue;
    const parts = [nw.whole, ...(nw.last && !MODIFIER_WORDS.has(bare(nw.last)) ? [nw.last] : [])];
    for (const part of parts) for (const v of [part, part.replace(/s$/i, ''), part.replace(/es$/i, '')]) if (v && noteKindOf(v)) return v;
  }
  return null;
}

/** A header that is only a currency sign ("$", "€", "£", "¥") is the cost. */
const CURRENCY_HEADER = /^\s*[$€£¥￥]\s*$/;

/** The kind a table's own name suggests: the sheet's tab ("Weapons"), else the file name ("cyberware.csv"). */
export function defaultKindFor(t: Pick<ImportTable, 'source' | 'sheet'>): ImportKind | null {
  const base = (t.source.split('/').pop() ?? t.source).replace(/\.[a-z0-9]+$/i, '');
  // The whole name, then its last word ("Biowear-Genetech", "SR2 Master - Weapons", "Vehicle Weapons", "Spell
  // Focus"), the sheet's before the file's. A name ending in a word like Mods, Upgrades or Accessories ("Drone
  // Upgrades") names no kind: its rows are something for that kind, not the kind itself.
  for (const w of [t.sheet, base]) {
    const v = nameWords(w);
    if (!v) continue;
    const k = kindOfCell(v.whole) ?? (v.last && !MODIFIER_WORDS.has(bare(v.last)) ? kindOfCell(v.last) : null);
    if (k) return k;
  }
  return null;
}

/** Words that, last in a tab's or file's name, make it a list of add-ons rather than of the kind before them. */
const MODIFIER_WORDS = new Set(['mods', 'mod', 'modifications', 'upgrades', 'upgrade', 'accessories', 'accessory', 'supplies', 'parts', 'options', 'extras', 'addons', 'addon', 'kits', 'prices', 'list', 'lists', 'notes', 'rules', 'house']);

/** A name's whole text and its last word (without a trailing "(…)"), or null for an empty one. */
function nameWords(w: string): { whole: string; last: string } | null {
  const whole = String(w ?? '').replace(/\([^)]*\)\s*$/, '').trim();
  if (!whole) return null;
  const words = whole.split(/[\s_\-/&+,]+/).filter(Boolean);
  let last = words[words.length - 1] ?? '';
  // "Weapons v2", "Vehicle R2", "Gear 2026", "Spells 2e": skip a trailing version, edition or number.
  if (/^[a-z]{0,3}\d+[a-z]{0,2}$/i.test(last) && words.length > 1) last = words[words.length - 2]!;
  return { whole, last };
}

/** One choice of the column menu: the header a column is read as, and its label. */
export interface FieldChoice { value: string; label: string }

function pathLabel(path: string): string {
  return path.replace(/\./g, ' › ').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
}

/** The fields a kind's columns can fill, for the column menu (the name, the kind and the description first). */
export function fieldChoices(kind: ImportKind | null): FieldChoice[] {
  // The first three have no label here: the window names them in the user's language (SR2E.ImportFile997.field*).
  const out: FieldChoice[] = [{ value: 'name', label: '' }, { value: KIND_KEY, label: '' }, { value: 'description', label: '' }];
  const seen = new Set(out.map((c) => normHeader(c.value)));
  const add = (value: string, label: string) => { const n = normHeader(value); if (!seen.has(n)) { seen.add(n); out.push({ value, label }); } };
  if (kind === 'vehicle') {
    for (const s of VEHICLE_SHORTHANDS) add(s.aliases[0]!, `${s.name.toLowerCase()} (${s.fills})`);
    for (const c of VEHICLE_COLUMNS) add(c.path, pathLabel(c.path));
  } else if (kind === 'critter') {
    for (const k of CRITTER_KEYS) add(k, k);
  } else if (isItemKind(kind)) {
    const t = kind;
    for (const s of CATALOGUE_SHORTHANDS[t] ?? []) add(s.aliases[0]!, `${s.name.toLowerCase()} (${s.fills})`);
    for (const c of CATALOGUE_COLUMNS[t]) add(c.path, pathLabel(c.path));
  }
  return out;
}

/**
 * A header without its "(…)" and "[…]" parts, as `/\([^)]*\)|\[[^\]]*\]/g` removes them (each from its opening
 * bracket to the first closing one after it), in one pass: the regex is quadratic on a header of many "(".
 */
export function withoutBrackets(header: string): string {
  const s = String(header ?? '');
  let out = '';
  let last = 0;
  let paren = -2;
  let square = -2;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch !== '(' && ch !== '[') continue;
    let close: number;
    if (ch === '(') { if (paren !== -1 && paren <= i) paren = s.indexOf(')', i + 1); close = paren; }
    else { if (square !== -1 && square <= i) square = s.indexOf(']', i + 1); close = square; }
    if (close < 0) continue;
    out += s.slice(last, i);
    last = close + 1;
    i = close;
  }
  return out + s.slice(last);
}

/** What a header fills for a kind by itself (a field's label), or null when the kind doesn't use it. */
export function headerTarget(kind: ImportKind | null, header: string): string | null {
  if (CURRENCY_HEADER.test(header)) return 'cost';
  const n = normHeader(header);
  if (!n) return null;
  if (NAME_WORDS.has(n) || NAME_WORDS.has(bare(header))) return 'name';
  if (n === normHeader(KIND_KEY)) return 'kind';
  if (n === 'description' || n === 'desc') return 'description';
  if (/^system\./i.test(header.trim())) return header.trim();
  if (!kind) return null;
  if (n === 'type') { const f = typeFallback(kind); return f ? pathLabel(f) : null; }
  if (kind === 'vehicle') {
    const sh = VEHICLE_SHORTHANDS.find((s) => s.aliases.some((a) => normHeader(a) === n));
    if (sh) return sh.fills;
    if (n === 'vehicleclass' || n === 'class' || n === 'category') return 'category';
    const c = VEHICLE_COLUMNS.find((x) => normHeader(x.path) === n) ?? VEHICLE_COLUMNS.find((x) => x.aliases.some((a) => normHeader(a) === n));
    return c ? pathLabel(c.path) : null;
  }
  if (kind === 'critter') return CRITTER_KEYS.includes(n) ? n : null;
  if (!isItemKind(kind)) return null;
  const t = kind;
  const strip = withoutBrackets(header);
  for (const h of [n, normHeader(strip)]) {
    const sh = (CATALOGUE_SHORTHANDS[t] ?? []).find((s) => s.aliases.some((a) => normHeader(a) === h));
    if (sh) return sh.fills;
  }
  const c = resolveColumn(t, header);
  return c ? pathLabel(c.path) : null;
}

// ---------------------------------------------------------------- Plans

export interface ColumnPlan {
  index: number;
  header: string;
  /** The first few values, for the window. */
  samples: string[];
  /** What the header fills by itself for the table's kinds ("cost", "damage level, damage type"), or null. */
  auto: string | null;
  /** AUTO, SKIP, or the header to read it as (a value of fieldChoices). Not used for the name and kind columns. */
  choice: string;
}

export interface KindValuePlan { value: string; rows: number; choice: ImportKind | typeof SKIP | '' }

export interface TablePlan {
  /** The column that names each row's kind, or -1. */
  kindColumn: number;
  /** The kind for rows with no kind cell, or one that isn't a kind and wasn't given one ('' = none chosen). */
  defaultKind: ImportKind | '';
  /** The column with the names, or -1 (then nothing can be read until one is chosen). */
  nameColumn: number;
  columns: ColumnPlan[];
  /** Kind-column values that aren't kinds, with how many rows have them ('' choice: the default kind). */
  unknownKinds: KindValuePlan[];
  /** Leave the whole table out (a sheet hidden in its workbook starts so; the window has a tick box). */
  skip?: boolean;
  /** The table's own word for its default kind ("Drones", "Bioware"), which sets a field the kind alone doesn't. */
  defaultWord?: string;
  /** The rows are another game system's export (`_stats.systemId`): its system.… columns are read as plain names. */
  foreign?: boolean;
  /** Kind-value choices kept while the kind column is switched off, so switching it back keeps them. */
  keptKinds?: KindValuePlan[];
}

/** This system's ids (its own exports' system.… columns are read as they are). */
const OWN_SYSTEM_IDS = new Set(['shadowrun2eunified', 'sr2e']);

/** "system.damage.value" from another system → "damage"; "system.price" → "price". */
export function foreignHeader(h: string): string {
  const m = /^\s*system\.(.+)$/i.exec(h);
  if (!m) return h;
  const parts = m[1]!.split('.').filter((x) => !/^(value|max|base|current)$/i.test(x));
  return parts.length ? parts.join(' ') : m[1]!;
}

/**
 * What a remembered layout holds: the column choices by header, the kind values' choices, which headers are the name
 * and kind columns (null: none; absent: as found by itself), and the default kind by sheet or file name (two tabs with
 * the same headers, Weapons and Armor, keep their own). All compared without case or punctuation.
 */
export interface RememberedMapping {
  columns: Record<string, string>;
  kinds: Record<string, string>;
  name?: string | null;
  kind?: string | null;
  defaultKinds?: Record<string, string>;
  /** When it was last used (ms), to keep the most recent ones. */
  used?: number;
}

/** The key a table's layout is remembered by: its headers, compared without case, punctuation or order. */
export function mappingKey(headers: readonly string[]): string {
  const set = [...new Set(headers.map((h) => normHeader(h)).filter(Boolean))].sort().join('|');
  let h = 0x811c9dc5;
  for (let i = 0; i < set.length; i++) { h ^= set.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return `h${h.toString(16).padStart(8, '0')}-${set.length}`;
}

/** The name a table's default kind is remembered under: its sheet's tab, else its file's name. */
function tableNameKey(t: Pick<ImportTable, 'source' | 'sheet'>): string {
  return normHeader(t.sheet || (t.source.split('/').pop() ?? t.source).replace(/\.[a-z0-9]+$/i, ''));
}

function mappedKind(p: TablePlan, cell: string): ImportKind | typeof SKIP | '' {
  const n = normHeader(cell);
  return p.unknownKinds.find((u) => normHeader(u.value) === n)?.choice ?? '';
}

/** The kind a row is, as the plan reads it: its kind cell's, the kind chosen for that value, or the default kind. */
export function rowKind(p: TablePlan, cell: string): ImportKind | typeof SKIP | '' {
  const c = cell.trim();
  if (!c) return p.defaultKind;
  return kindOfCell(c) ?? (mappedKind(p, c) || p.defaultKind);
}

/** The kinds a table's rows can be, as the plan says. */
export function planKinds(t: ImportTable, p: TablePlan): ImportKind[] {
  const out = new Set<ImportKind>();
  if (p.kindColumn >= 0) {
    for (const r of t.rows) { const k = rowKind(p, r.cells[p.kindColumn] ?? ''); if (k && k !== SKIP) out.add(k); }
  } else if (p.defaultKind) out.add(p.defaultKind);
  return [...out];
}

/** The auto meaning of a header for any of the kinds. */
function autoFor(kinds: readonly ImportKind[], header: string): string | null {
  for (const k of kinds.length ? kinds : [null]) { const a = headerTarget(k, header); if (a) return a; }
  return null;
}

/** The kind column's values that aren't kinds, keeping choices already made (else the remembered ones). */
function unknownKindsOf(t: ImportTable, kindColumn: number, keep: readonly KindValuePlan[], rem: Record<string, string> | undefined): KindValuePlan[] {
  if (kindColumn < 0) return [];
  const unknown = new Map<string, KindValuePlan>();
  for (const r of t.rows) {
    const cell = (r.cells[kindColumn] ?? '').trim();
    if (!cell || kindOfCell(cell)) continue;
    const n = normHeader(cell);
    const u = unknown.get(n) ?? { value: cell, rows: 0, choice: keep.find((k) => normHeader(k.value) === n)?.choice ?? validKind(own(rem, n)) };
    u.rows++;
    unknown.set(n, u);
  }
  return [...unknown.values()].sort((a, b) => b.rows - a.rows);
}

/** Work out what each column fills by itself again (after the kinds or the name and kind columns changed). */
export function refreshAuto(t: ImportTable, p: TablePlan): void {
  const kinds = planKinds(t, p);
  for (const c of p.columns) c.auto = c.index === p.kindColumn ? 'kind' : c.index === p.nameColumn ? 'name' : autoFor(kinds, p.foreign ? foreignHeader(c.header) : c.header);
}

/**
 * Make a column the name column ('name'), the kind column ('kind'), or an ordinary one again (null). The kind values
 * that aren't kinds are listed again, and what every column fills by itself is worked out again.
 */
export function setColumnRole(t: ImportTable, p: TablePlan, index: number, role: 'name' | 'kind' | null): void {
  if (index < 0 || index >= t.headers.length) return;
  const col = p.columns[index];
  if (role === 'name') { p.nameColumn = index; if (p.kindColumn === index) p.kindColumn = -1; }
  else if (role === 'kind') { p.kindColumn = index; if (p.nameColumn === index) p.nameColumn = -1; }
  else { if (p.nameColumn === index) p.nameColumn = -1; if (p.kindColumn === index) p.kindColumn = -1; }
  if (col && role) col.choice = AUTO;
  const keep = [...p.unknownKinds, ...(p.keptKinds ?? []).filter((k) => !p.unknownKinds.some((u) => normHeader(u.value) === normHeader(k.value)))];
  p.unknownKinds = unknownKindsOf(t, p.kindColumn, keep, undefined);
  p.keptKinds = keep.filter((k) => k.choice);
  if (!p.keptKinds.length) delete p.keptKinds;
  refreshAuto(t, p);
}

/**
 * Plan a table: find the name and kind columns, the default kind (a remembered one for this tab or file, the tab's or
 * file's name, or `defaultKind`), what each column fills, and the kind values that aren't kinds. `remembered` (the
 * layout's saved choices) is applied over the automatic ones.
 */
export function planTable(t: ImportTable, opts: { defaultKind?: ImportKind; remembered?: RememberedMapping | null } = {}): TablePlan {
  const rem = opts.remembered ?? null;
  const norms = t.headers.map((h) => normHeader(h));
  const remDefault = own(rem?.defaultKinds, tableNameKey(t));
  let defaultKind: ImportKind | '' = (remDefault && IMPORT_KINDS.includes(remDefault) ? remDefault : '') || defaultKindFor(t) || opts.defaultKind || '';
  const byHeader = (n: string | null | undefined) => (n ? norms.indexOf(n) : -1);
  let nameColumn = rem && rem.name !== undefined ? byHeader(rem.name) : -1;
  if (!(rem && rem.name !== undefined) || (rem.name && nameColumn < 0)) nameColumn = t.headers.findIndex((h) => NAME_WORDS.has(normHeader(h)) || NAME_WORDS.has(bare(h)));
  // A list headed by its kind ("Spell", "Weapon", "Program") whose cells aren't kinds: that column holds the names,
  // and the header gives the default kind.
  let headerKind: ImportKind | null = null;
  // A header that ends in "name" ("Vehicle Name", "Spell Name").
  if (nameColumn < 0) nameColumn = norms.findIndex((n) => n.length > 4 && n.endsWith('name'));
  if (nameColumn < 0) {
    for (let i = 0; i < t.headers.length && nameColumn < 0; i++) {
      // Only the system's own kind words here ("Spell", "Weapon"): a foreign word or a weapon class as a header is
      // more likely a column of something else ("Sort" in a sorted list).
      const h = t.headers[i] ?? '';
      const nk = noteKindOf(h) ?? noteKindOf(h.replace(/s$/i, ''));
      const k = nk ? (nk.kind === 'item' ? nk.type : nk.kind) : null;
      if (!k || TYPE_WORDS.has(norms[i]!)) continue;
      const cells = t.rows.map((r) => r.cells[i] ?? '').filter(Boolean);
      // Mostly text, not kinds (names may repeat: a rating per row).
      if (cells.length && cells.filter((c) => kindOfCell(c)).length < cells.length / 2 && textLike(t, i)) { nameColumn = i; headerKind = k; }
    }
  }
  // v0.99.7 (the owner's master tables): no header says "name", so the column that reads most like names: text,
  // nearly every row filled, nearly all different ("Subcategory" beside a "Category" of section headings).
  if (nameColumn < 0) {
    let best = -1;
    let score = 0;
    for (let i = 0; i < t.headers.length; i++) { const sc = nameLike(t, i); if (sc > score) { score = sc; best = i; } }
    nameColumn = best;
  }
  if (!defaultKind && headerKind) defaultKind = headerKind;
  // The kind column: sr2e_type first, then a Type/Kind/Category column whose values are mostly kinds. A Type column
  // that isn't (a spell's M/P, a gear category) stays an ordinary column for the default kind.
  let kindColumn = -1;
  if (rem && rem.kind !== undefined && (rem.kind === null || byHeader(rem.kind) >= 0)) kindColumn = byHeader(rem.kind);
  else {
    kindColumn = norms.indexOf(normHeader(KIND_KEY));
    if (kindColumn < 0) {
      // First a Type-like column whose cells are mostly kinds; only then (with no default kind) the first column
      // headed Type or Kind itself (its values get a menu), never Art, Genre, Category or the like.
      const typeLike = (i: number) => i !== nameColumn && (TYPE_WORDS.has(norms[i]!) || TYPE_WORDS.has(bare(t.headers[i] ?? '')));
      for (let i = 0; i < norms.length && kindColumn < 0; i++) {
        if (!typeLike(i)) continue;
        const cells = t.rows.map((r) => r.cells[i] ?? '').filter(Boolean);
        if (!cells.length) continue;
        const kinds = cells.filter((c) => kindOfCell(c)).length;
        const remembered = cells.filter((c) => own(rem?.kinds, normHeader(c)) !== undefined).length;
        if (kinds + remembered >= cells.length / 2) kindColumn = i;
      }
      if (kindColumn < 0 && !defaultKind) {
        kindColumn = norms.findIndex((n, i) => i !== nameColumn && ['type', 'kind', 'itemtype'].includes(n) && t.rows.some((r) => r.cells[i]));
      }
    }
  }
  if (kindColumn === nameColumn) kindColumn = -1;
  const sysCol = norms.indexOf('statssystemid');
  const foreign = sysCol >= 0 && t.rows.some((r) => { const v = normHeader(r.cells[sysCol] ?? ''); return v !== '' && !OWN_SYSTEM_IDS.has(v); });
  const word = kindWordFor(t);
  const plan: TablePlan = {
    kindColumn, defaultKind, nameColumn, columns: [], unknownKinds: unknownKindsOf(t, kindColumn, [], rem?.kinds),
    ...(t.hidden ? { skip: true } : {}), ...(foreign ? { foreign: true } : {}), ...(word && kindOfCell(word) === defaultKind ? { defaultWord: word } : {}),
  };
  plan.columns = t.headers.map((header, index) => {
    const samples = t.rows.map((r) => r.cells[index] ?? '').filter(Boolean).slice(0, 3);
    const r = own(rem?.columns, normHeader(header));
    const choice = typeof r === 'string' && r && r !== 'name' && normHeader(r) !== normHeader(KIND_KEY) ? r : AUTO;
    return { index, header, samples, auto: null, choice };
  });
  refreshAuto(t, plan);
  return plan;
}

/**
 * How much a column reads like names, 0 when not at all: most rows filled, mostly text (not numbers, codes or kinds),
 * nearly all values different, a few letters long. Higher is more name-like.
 */
export function nameLike(t: ImportTable, i: number): number {
  const all = t.rows.map((r) => (r.cells[i] ?? '').trim());
  const cells = all.filter(Boolean);
  if (cells.length < Math.max(1, t.rows.length * 0.6)) return 0;
  const texty = cells.filter((c) => /[a-z]{3}/i.test(c) && !/^[-+]?[\d.,\s/()%¥]+[a-z]{0,3}$/i.test(c) && !kindOfCell(c)).length;
  if (texty < cells.length * 0.8) return 0;
  const unique = new Set(cells.map((c) => c.toLowerCase())).size / cells.length;
  if (unique < 0.8) return 0;
  const avg = cells.reduce((a, c) => a + c.length, 0) / cells.length;
  if (avg < 3 || avg > 80) return 0;
  // Codes ("SKU-001", "W12") aren't names; long sentences (notes, descriptions) are less likely to be.
  if (cells.filter((c) => /^[a-z]{1,5}[-_ ]?\d+[a-z]?$/i.test(c)).length >= cells.length / 2) return 0;
  const words = cells.reduce((a, c) => a + c.split(/\s+/).length, 0) / cells.length;
  const sentence = avg > 40 || words > 6 ? 0.5 : 1;
  return (unique + texty / cells.length) * sentence;
}

/** Is a column mostly text (not numbers or codes) in most rows? Names may repeat. */
function textLike(t: ImportTable, i: number): boolean {
  const cells = t.rows.map((r) => (r.cells[i] ?? '').trim()).filter(Boolean);
  if (cells.length < Math.max(1, t.rows.length * 0.6)) return false;
  return cells.filter((c) => /[a-z]{3}/i.test(c) && !/^[-+]?[\d.,\s/()%¥]+[a-z]{0,3}$/i.test(c)).length >= cells.length * 0.8;
}

function validKind(k: string | undefined): ImportKind | typeof SKIP | '' {
  if (k === SKIP) return SKIP;
  return k && IMPORT_KINDS.includes(k) ? k : '';
}

function own<T>(o: Record<string, T> | undefined | null, k: string): T | undefined {
  return o && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined;
}

/**
 * The choices of a plan, to remember for the next table with these headers (merged into what was remembered before,
 * so the other tabs' default kinds stay). The default kind is kept only when it isn't the one the name gives.
 */
export function rememberPlan(t: ImportTable, p: TablePlan, before: RememberedMapping | null = null, now = Date.now()): RememberedMapping {
  const columns: Record<string, string> = {};
  for (const c of p.columns) if (c.choice !== AUTO && normHeader(c.header)) columns[normHeader(c.header)] = c.choice;
  const kinds: Record<string, string> = { ...(before?.kinds ?? {}) };
  for (const u of p.unknownKinds) { const n = normHeader(u.value); if (u.choice) kinds[n] = u.choice; else delete kinds[n]; }
  const defaultKinds: Record<string, string> = { ...(before?.defaultKinds ?? {}) };
  const nameKey = tableNameKey(t);
  if (p.defaultKind && p.defaultKind !== (defaultKindFor(t) ?? '')) defaultKinds[nameKey] = p.defaultKind; else delete defaultKinds[nameKey];
  const head = (i: number) => (i >= 0 ? normHeader(t.headers[i] ?? '') || null : null);
  return { columns, kinds, name: head(p.nameColumn), kind: head(p.kindColumn), defaultKinds, used: now };
}

/** Keep the most recently used layouts (at most `max`). */
export function pruneMappings(all: Record<string, RememberedMapping>, max = 50): Record<string, RememberedMapping> {
  const list = Object.entries(all ?? {}).filter(([k, v]) => /^h[0-9a-f]{8}-\d+$/.test(k) && v && typeof v === 'object');
  list.sort((a, b) => Number(b[1].used ?? 0) - Number(a[1].used ?? 0));
  return Object.fromEntries(list.slice(0, max));
}

// ---------------------------------------------------------------- Rows to notes

/** A YAML double-quoted scalar the frontmatter reader takes back exactly. */
function yamlString(s: string): string {
  return JSON.stringify(s).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

/** The name a row's note is shown under in warnings: "gear.xlsx (Weapons) row 5". */
export function rowLabel(t: Pick<ImportTable, 'source' | 'sheet'>, row: number): string {
  return `${t.source}${t.sheet ? ` (${t.sheet})` : ''} row ${row}`;
}

/** What `tableNotes` made: the notes, and the rows it left out (no name, no kind, or a kind chosen to leave out). */
export interface TableNotes { notes: NoteFile[]; skipped: Array<{ path: string; reason: string }>; restored: string[]; warnings?: string[] }

/**
 * A spreadsheet turns a Handling of "4/8" into a date (8 April); a date never means anything there, so it is read back
 * as month/day ("2026-04-08" → "4/8"), as such a sheet's dates are written in the United States. Null for anything else.
 */
export function dateAsFraction(v: string): string | null {
  const t = v.trim();
  const m = /^\d{4}-(\d{2})-(\d{2})$/.exec(t);
  if (m) return `${Number(m[1])}/${Number(m[2])}`;
  // Google Sheets' web page shows the date it made as "4/8/2025".
  const us = /^(\d{1,2})\/(\d{1,2})\/\d{4}$/.exec(t);
  if (us && Number(us[1]) <= 12 && Number(us[2]) <= 31) return `${Number(us[1])}/${Number(us[2])}`;
  // v0.99.7 (the corpus): Excel's CSV export writes the date it made as text, "8-Apr" (or "Apr-8", "08-Apr-26").
  const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const dm = /^(\d{1,2})[-\s/.]([a-z]{3})[a-z]*\.?(?:[-\s/.]\d{2,4})?$/i.exec(t);
  const md = /^([a-z]{3})[a-z]*\.?[-\s/.](\d{1,2})(?:[-\s/.,]+\d{2,4})?$/i.exec(t);
  const day = dm ? Number(dm[1]) : md ? Number(md[2]) : NaN;
  const mon = months.indexOf((dm ? dm[2] : md ? md[1] : '')!.toLowerCase()) + 1;
  return mon > 0 && day >= 1 && day <= 31 ? `${mon}/${day}` : null;
}

/**
 * Each row of a table as a note: its kind as `sr2e_type`, its name as `name`, every used column under the header the
 * plan reads it as. The notes reader (rules/obsidian.ts) reads them as it reads notes.
 */
export function tableNotes(t: ImportTable, p: TablePlan): TableNotes {
  const out: TableNotes = { notes: [], skipped: [], restored: [], warnings: [] };
  if (p.skip) return out;
  const refused: string[] = [];
  const keys = t.headers.map((h, i) => {
    if (i === p.kindColumn || i === p.nameColumn) return null;
    const c = p.columns[i];
    if (!c || c.choice === SKIP) return null;
    const key = c.choice === AUTO ? (CURRENCY_HEADER.test(h) ? 'cost' : p.foreign ? foreignHeader(h) : h) : c.choice;
    if (!key.trim()) return null;
    // v0.99.7 (audit): a table in a Markdown note is read as notes are (rules/obsidian.ts): notes may come from anyone's
    // vault, so its "system.…" columns don't write raw fields. A spreadsheet's or JSON file's still do (the docs say so).
    if (t.fromMarkdown && /^\s*system\./i.test(key)) { refused.push(key); return null; }
    // The name and the kind come only from their own columns (a column is made one with setColumnRole).
    if (normHeader(key) === normHeader(KIND_KEY) || NAME_WORDS.has(normHeader(key))) return null;
    // A "Type" that isn't the kind column is the kind's own type field (a spell's M/P), as the table reader reads it.
    if (normHeader(key) === 'type') return { fallback: true } as const;
    // v0.99.7 (a master workbook): "Reach/Ammo", two fields in one column, read as the one each row means.
    if (c.choice === AUTO && /\//.test(h)) {
      const parts = h.split('/').map((x) => x.trim()).filter(Boolean);
      if (parts.length === 2) return { split: [parts[0]!, parts[1]!] as [string, string], header: h } as const;
    }
    return key;
  });
  if (refused.length) out.warnings!.push(`${t.source}${t.sheet ? ` (${t.sheet})` : ''}: columns named "system.…" aren't read from a note's table: ${refused.slice(0, 5).join(', ')}.`);
  // The other Type-like columns (a Category beside the kind column), whose words can set a field ("MELEE WEAPONS").
  // The damage columns, for telling a melee weapon by its Strength-based damage.
  const damageCols = t.headers.map((_h, i) => i).filter((i) => /damage|dmg|schaden|dano|danno/i.test(t.headers[i] ?? ''));
  const typeCols = t.headers.map((_h, i) => i).filter((i) => i !== p.kindColumn && i !== p.nameColumn && (TYPE_WORDS.has(normHeader(t.headers[i] ?? '')) || TYPE_WORDS.has(bare(t.headers[i] ?? ''))));
  for (const r of t.rows) {
    const path = `${rowLabel(t, r.row)}.md`;
    // A name with a line break in its cell (Alt+Enter) is one line.
    const name = p.nameColumn >= 0 ? (r.cells[p.nameColumn] ?? '').replace(/\s+/g, ' ').trim() : '';
    if (!name) { out.skipped.push({ path, reason: 'no name' }); continue; }
    const cell = p.kindColumn >= 0 ? (r.cells[p.kindColumn] ?? '').trim() : '';
    const kind = rowKind(p, cell);
    if (kind === SKIP) { out.skipped.push({ path, reason: `kind "${cell}" left out` }); continue; }
    if (!kind) { out.skipped.push({ path, reason: cell ? `"${cell}" is not a kind` : 'no kind' }); continue; }
    // Only a name: a row of notes in a vehicles sheet (a merged heading row) isn't a vehicle.
    if ((kind === 'vehicle' || kind === 'critter') && !r.cells.some((v, i) => v && i !== p.nameColumn && i !== p.kindColumn && keys[i])) {
      out.skipped.push({ path, reason: 'only a name' }); continue;
    }
    // An item row keeps its own words (Bioware, Melee weapon…), which set a field; anything else is the kind itself.
    // (Only words the notes reader knows itself: "Waffe" is passed on as "weapon". A row with no kind cell takes the
    // table's own word: a "Drones" tab makes drones.)
    let kindWord = cell ? (kindOfCell(cell) === kind ? knownWord(cell) ?? kind : kind) : (p.defaultWord && kindOfCell(p.defaultWord) === kind ? p.defaultWord : kind);
    // A Category word of the same kind that says more ("MELEE WEAPONS" for a weapon) sets its field too.
    if (!(noteKindOf(kindWord) as any)?.preset) {
      for (const i of typeCols) { const w = knownWord(r.cells[i] ?? ''); if (w && kindOfCell(w) === kind && noteKindOf(w)?.kind === 'item' && (noteKindOf(w) as any).preset) { kindWord = w; break; } }
    }
    // Melee: its kind word ("Melee weapon"), its weapon class (Clubs, Stun Baton, Whips), or Strength-based damage in
    // the damage column itself (a rifle's note "min (STR 4)" doesn't count).
    const classCell = [cell, ...typeCols.map((i) => r.cells[i] ?? '')].find((x) => x && isWeaponClass(x));
    const melee = (noteKindOf(kindWord) as any)?.preset?.melee === true || (classCell ? weaponClassSkill(classCell)?.melee === true : false)
      || weaponClassSkill(name)?.melee === true
      || damageCols.some((i) => /^\s*\(\s*STR\b/i.test(r.cells[i] ?? ''));
    const lines = ['---', `${KIND_KEY}: ${yamlString(kindWord)}`, `name: ${yamlString(name)}`];
    const used = new Set<string>([normHeader(KIND_KEY), 'name']);
    // A kind cell that isn't a kind (a spell's "M", a gun's "Heavy Pistol") on a row of the default kind is that kind's
    // own type field where it has one, as a Type column is.
    const ownType = cell && !kindOfCell(cell) && !mappedKind(p, cell) ? typeFallback(kind) : undefined;
    if (ownType) { lines.push(`${yamlString(ownType)}: ${yamlString(cell)}`); used.add(normHeader(ownType)); }
    // A weapon's class as its kind cell ("Heavy Pistol") gives its skill, as a weapon_class property does.
    if (kind === 'weapon' && cell && !noteKindOf(cell) && isWeaponClass(cell)) { lines.push(`weapon_class: ${yamlString(cell)}`); used.add('weaponclass'); }
    // Each column as one or two [field, value] pairs: a "Speed/Accel" column of "90/7" gives both fields their half.
    const pairs: Array<[number, string, string]> = [];
    keys.forEach((k0, i) => {
      if (!k0) return;
      const v0 = (r.cells[i] ?? '').trim();
      if (!v0) return;
      if (typeof k0 === 'string') { pairs.push([i, k0, v0]); return; }
      if ('split' in k0 && k0.split) {
        const [a, b] = k0.split;
        // A header the kind knows whole ("B/I" for armor) is read whole.
        if (headerTarget(kind, k0.header)) { pairs.push([i, k0.header, v0]); return; }
        const na = normHeader(a);
        const nb = normHeader(b);
        if ((na === 'reach' && nb === 'ammo') || (na === 'ammo' && nb === 'reach')) {
          // Reach on a melee weapon, ammo on the rest (a "(c)" is always ammo).
          const reach = !/\(/.test(v0) && melee;
          pairs.push([i, reach ? (na === 'reach' ? a : b) : (na === 'ammo' ? a : b), v0]);
          return;
        }
        const ka = headerTarget(kind, a);
        const kb = headerTarget(kind, b);
        const halves = v0.split('/');
        if (ka && kb && halves.length === 2) { pairs.push([i, a, halves[0]!.trim()], [i, b, halves[1]!.trim()]); return; }
        const one = ka ? a : kb ? b : '';
        if (one) pairs.push([i, one, v0]);
        return;
      }
      const f = typeFallback(kind as string);
      if (f) pairs.push([i, f, v0]);
    });
    for (const [, k, v] of pairs) {
      if (!v) continue;
      const n = normHeader(k);
      if (used.has(n)) continue; // the first column read as a field wins
      used.add(n);
      // A date in a number or fraction field is a spreadsheet's doing (Handling 4/8, Concealability 2/9 typed into
      // Excel): read back as month/day. Only a whole-date cell ("2025-02-09", Google's "2/9/2025", or Excel's "9-Feb"
      // text in a vehicle's Handling). A text field (a date column, Availability) keeps its date.
      const wholeDate = /^\d{4}-\d{2}-\d{2}$|^\d{1,2}\/\d{1,2}\/\d{4}$/.test(v.trim());
      const fixed = (wholeDate && numericField(kind, k)) || (kind === 'vehicle' && headerTarget('vehicle', k)?.startsWith('handling')) ? dateAsFraction(v) : null;
      if (fixed) out.restored.push(`${rowLabel(t, r.row)}: ${k}: the date ${v} read back as ${fixed}.`);
      // A tick written as the header's initial or word ("D" or "Drone" under "Drone?") in a yes/no column is a yes.
      if (!fixed && isYesNoColumn(kind, k) && markFor(k, v)) { lines.push(`${yamlString(k)}: "yes"`); continue; }
      // A description written as HTML (another tool's export) is read as its text, not shown with its tags; a web
      // page's cells are text already (their entities decoded once by the HTML reader).
      const text = !fixed && !t.fromHtml && (n === 'description' || n === 'desc') && /<\/?[a-z][^>]*>/i.test(v) ? htmlToText(v) : null;
      lines.push(`${yamlString(k)}: ${yamlString(fixed ?? text ?? v)}`);
    }
    lines.push('---', '');
    out.notes.push({ path, text: lines.join('\n') });
  }
  return out;
}

/** The form of a word the notes reader knows itself ("MELEE WEAPONS" → "MELEE WEAPON"), or null. */
function knownWord(w: string): string | null {
  const t = String(w ?? '').trim();
  if (!t) return null;
  for (const v of [t, t.replace(/s$/i, ''), t.replace(/es$/i, '')]) if (noteKindOf(v)) return v;
  return null;
}

/** Does this header fill a number or fraction field for the kind (a column, or a shorthand like Handling)? */
function numericField(kind: string, header: string): boolean {
  const n = normHeader(header);
  if (kind === 'vehicle') {
    if (VEHICLE_SHORTHANDS.some((sh) => sh.aliases.some((a) => normHeader(a) === n))) return true;
    const c = VEHICLE_COLUMNS.find((x) => normHeader(x.path) === n) ?? VEHICLE_COLUMNS.find((x) => x.aliases.some((a) => normHeader(a) === n));
    return !!c && (c.kind === 'number' || c.kind === 'integer');
  }
  if (!isItemKind(kind)) return false;
  if ((CATALOGUE_SHORTHANDS[kind] ?? []).some((sh) => sh.aliases.some((a) => normHeader(a) === n))) return true;
  const c = resolveColumn(kind, header);
  return !!c && (c.kind === 'number' || c.kind === 'integer');
}

/** Does this header fill a yes/no field for the kind? */
function isYesNoColumn(kind: string, header: string): boolean {
  const n = normHeader(header);
  if (kind === 'vehicle') return VEHICLE_COLUMNS.some((c) => c.kind === 'boolean' && (normHeader(c.path) === n || c.aliases.some((a) => normHeader(a) === n)));
  if (!isItemKind(kind)) return false;
  return resolveColumn(kind, header)?.kind === 'boolean';
}

/** "D" or "Drone" under "Drone?": the header's first letter or its word, as a tick. */
function markFor(header: string, cell: string): boolean {
  const h = normHeader(header);
  const c = normHeader(cell);
  // A lone Y or N is yes or no itself (the yes/no reader takes it), never an initial.
  return !!h && !!c && (c === h || (c.length === 1 && c !== 'y' && c !== 'n' && h.startsWith(c)));
}

/** HTML from another tool as plain text: paragraphs and breaks as new lines, tags dropped, entities decoded. */
export function htmlToText(html: string): string {
  // v0.99.7 (audit): each step is linear (the tag-stripping regexes were quadratic on a cell of many "<script" or "<").
  let s = withoutRawText(String(html ?? ''));
  s = s.replace(/<\s*br\s*\/?>/gi, '\n').replace(/<\/\s*(p|div|li|h[1-6])\s*>/gi, '\n');
  s = withoutTags(s, true);
  s = withoutTags(s, false)
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, d) => { const c = Number(d); return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : ''; })
    .replace(/&amp;/g, '&');
  // (Spaces before a line break dropped, as /[ \t]+\n/g did.)
  s = s.split('\n').map((l, i, all) => (i < all.length - 1 ? trimSpacesEnd(l) : l)).join('\n');
  return s.replace(/\n{3,}/g, '\n\n').trim();
}

/** A line without the spaces and tabs at its end (a loop: /[ \t]+$/ is quadratic on a long run of spaces). */
function trimSpacesEnd(l: string): string {
  let e = l.length;
  while (e > 0 && (l.charCodeAt(e - 1) === 32 || l.charCodeAt(e - 1) === 9)) e--;
  return e === l.length ? l : l.slice(0, e);
}

/** JavaScript's `\s` (what the regexes this replaces skipped after a "<"). */
const isJsSpace = (c: number) => c === 32 || (c >= 9 && c <= 13) || c === 0xa0 || c === 0xfeff || (c >= 0x2000 && c <= 0x200a) || c === 0x1680 || c === 0x2028 || c === 0x2029 || c === 0x202f || c === 0x205f || c === 0x3000;

/**
 * `<script…>…</script>` and `<style…>…</style>` (any case) dropped with what is inside, as
 * /<\s*(script|style)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi did, in one pass.
 */
function withoutRawText(s: string): string {
  if (!/script|style/i.test(s)) return s;
  let out = '';
  let last = 0;
  let gt = -2;
  // Where a search for a kind's closing tag found none: none is after any later place either.
  const none: Record<'script' | 'style', number> = { script: Infinity, style: Infinity };
  const closer = (word: 'script' | 'style', from: number): number => {
    if (from >= none[word]) return -1;
    const re = word === 'script' ? /<\s*\/\s*script\s*>/gi : /<\s*\/\s*style\s*>/gi;
    re.lastIndex = from;
    const m = re.exec(s);
    if (!m) { none[word] = from; return -1; }
    return m.index + m[0].length;
  };
  for (let i = s.indexOf('<'); i >= 0; i = s.indexOf('<', i + 1)) {
    let j = i + 1;
    while (j < s.length && isJsSpace(s.charCodeAt(j))) j++;
    const word = s.slice(j, j + 6).toLowerCase() === 'script' ? 'script' : s.slice(j, j + 5).toLowerCase() === 'style' ? 'style' : null;
    if (!word) continue;
    if (gt !== -1 && gt < j) gt = s.indexOf('>', j);
    if (gt < 0) break; // no ">" after it: no tag opens here or later
    const end = closer(word, gt + 1);
    if (end < 0) continue;
    out += s.slice(last, i);
    last = end;
    i = end - 1;
  }
  return out + s.slice(last);
}

/**
 * The tags dropped: every `<…>` (as /<[^>]*>/g), or with `li` each `<li…>` turned into a bullet (as
 * /<\s*li[^>]*>/gi → "• "). One pass each: a tag runs to the first ">" after its "<".
 */
function withoutTags(s: string, li: boolean): string {
  if (s.indexOf('<') < 0) return s;
  let out = '';
  let last = 0;
  let gt = -2;
  for (let i = s.indexOf('<'); i >= 0; i = s.indexOf('<', i + 1)) {
    let j = i + 1;
    if (li) {
      while (j < s.length && isJsSpace(s.charCodeAt(j))) j++;
      if (s.slice(j, j + 2).toLowerCase() !== 'li') continue;
      j += 2;
    }
    if (gt !== -1 && gt < j) gt = s.indexOf('>', j);
    if (gt < 0) break;
    out += s.slice(last, i) + (li ? '• ' : '');
    last = gt + 1;
    i = gt;
  }
  return out + s.slice(last);
}

/**
 * The most characters of one row's properties. v0.99.7 (audit): 2 MB, not every cell at its longest (8 MB): a real
 * row is a few KB, and the import's character budget (rules/importfile.ts) bounds all the rows' notes together.
 */
export const ROW_MAX_CHARS = 2 * 1024 * 1024;

/** One table and its plan, for `tablesToCatalogue`. */
export interface PlannedTable { table: ImportTable; plan: TablePlan }

/**
 * Every planned table read into one catalogue (the shape the Obsidian import gives, so the window loads or saves it
 * the same way). A name appearing twice across tables: the later table wins, as the notes reader decides.
 */
export function tablesToCatalogue(list: readonly PlannedTable[], opts: { existing?: ItemTemplate[]; makeId: () => string; only?: string[] }): ObsidianResult & { rowsSkipped: Array<{ path: string; reason: string }> } {
  const notes: NoteFile[] = [];
  const rowsSkipped: Array<{ path: string; reason: string }> = [];
  const restored: string[] = [];
  for (const { table, plan } of list) {
    const n = tableNotes(table, plan);
    for (const x of n.notes) notes.push(x);
    rowsSkipped.push(...n.skipped);
    restored.push(...n.restored, ...(n.warnings ?? []));
  }
  // A row's properties may run past a note's 64 KB (200 columns of long text): the notes reader takes them whole here.
  const res = notesToCatalogue(notes, { existing: opts.existing ?? [], makeId: opts.makeId, description: true, skipStatus: [], allowSystem: true, maxFrontmatter: ROW_MAX_CHARS, ...(opts.only?.length ? { only: opts.only } : {}) });
  const strip = (s: string) => s.replace(/\.md(?=:|$)/, '');
  res.skipped = [...rowsSkipped, ...res.skipped].map((s) => ({ path: strip(s.path), reason: s.reason }));
  res.warnings = [...restored, ...res.warnings.map((w) => w.replace(/\.md: /, ': '))];
  return { ...res, rowsSkipped };
}
