/**
 * v0.99.7: writes docs/import-templates/*.csv, one blank sheet per kind with every column "Import a file…" reads by
 * itself (from the system's own column lists, so they never drift). Run: node --import tsx scripts/import-templates.mts
 * The .xlsx and .ods next to them are the same sheets saved by LibreOffice (one tab per kind; see the docs page).
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { CATALOGUE_COLUMNS, CATALOGUE_SHORTHANDS, CATALOGUE_TYPES, VEHICLE_COLUMNS, VEHICLE_SHORTHANDS } from '../src/module/rules/catalogcsv.ts';

const out = 'docs/import-templates';
mkdirSync(out, { recursive: true });
const cell = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
const write = (name: string, headers: string[]) => writeFileSync(`${out}/${name}.csv`, `${headers.map(cell).join(',')}\n`);
for (const t of CATALOGUE_TYPES) {
  const short = (CATALOGUE_SHORTHANDS[t] ?? []).map((s) => s.name);
  const filled = new Set((CATALOGUE_SHORTHANDS[t] ?? []).flatMap((s) => s.fills.split(',').map((x) => x.trim())));
  write(t, ['Name', ...short, ...CATALOGUE_COLUMNS[t].map((c) => c.path).filter((p) => !filled.has(p))]);
}
const vShort = VEHICLE_SHORTHANDS.map((s) => s.name);
const vFilled = new Set(VEHICLE_SHORTHANDS.flatMap((s) => s.fills.split(',').map((x) => x.trim())));
write('vehicle', ['Name', ...vShort, ...VEHICLE_COLUMNS.map((c) => c.path).filter((p) => !vFilled.has(p))]);
write('critter', ['Name', 'Body', 'Quickness', 'Strength', 'Charisma', 'Intelligence', 'Willpower', 'Essence', 'Reaction', 'Powers', 'Weaknesses', 'Attacks', 'Habitat', 'Description']);
write('mixed', ['Name', 'Type', 'Cost', 'Availability', 'Street Index', 'Legality', 'Weight', 'Description']);
console.log('wrote', CATALOGUE_TYPES.length + 3, 'sheets');
