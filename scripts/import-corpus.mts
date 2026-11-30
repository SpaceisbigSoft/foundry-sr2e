/**
 * v0.99.7: the "Import a file…" corpus report. Runs every file of src/module/rules/__tests__/fixtures/import-corpus
 * through the importer as the window would (with the mapping its expected.json gives) and prints what came out next to
 * what a careful person would expect. Run: node --import tsx --import ./src/module/__tests__/helpers/english-lang.ts scripts/import-corpus.mts [--md]
 */
import { corpusGroups, runEntry } from '../src/module/rules/__tests__/helpers/import-corpus.ts';

const md = process.argv.includes('--md');
let pass = 0;
let fail = 0;
const lines: string[] = [];
for (const g of corpusGroups()) {
  lines.push(md ? `\n## ${g.group}\n` : `\n=== ${g.group} ===`);
  for (const e of g.entries) {
    const r = await runEntry(g.group, e);
    const ok = r.problems.length === 0;
    if (ok) pass++; else fail++;
    const counts = Object.entries(r.counts).map(([k, n]) => `${k} ${n}`).join(', ') || 'nothing';
    const unknown = Object.keys(r.unknownColumns).slice(0, 8).join(', ');
    lines.push(`${md ? '- ' : ''}${ok ? 'PASS' : e.known ? 'KNOWN' : 'FAIL'} ${e.file}: ${counts}${r.skipped ? `; ${r.skipped} left out` : ''}${unknown ? `; unused columns: ${unknown}` : ''}`);
    if (e.about) lines.push(`${md ? '  ' : '    '}(${e.about})`);
    for (const p of r.problems) lines.push(`${md ? '  - ' : '    ! '}${p}`);
    if (e.known && !ok) lines.push(`${md ? '  - ' : '    ~ '}known: ${e.known}`);
    if (r.errors.length) lines.push(`${md ? '  - ' : '    · '}reading: ${r.errors.slice(0, 3).join(' | ')}`);
  }
  for (const f of g.unlisted) lines.push(`${md ? '- ' : ''}UNLISTED ${f}`);
}
console.log(lines.join('\n'));
console.log(`\n${pass} pass, ${fail} with problems`);
