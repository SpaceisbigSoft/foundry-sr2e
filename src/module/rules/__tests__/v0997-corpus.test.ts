// v0.99.7: the "Import a file…" corpus: invented files in many formats and styles (fixtures/import-corpus/<group>/),
// each with what a careful person would expect it to import as (expected.json). `node --import tsx --import
// ./src/module/__tests__/helpers/english-lang.ts scripts/import-corpus.mts` prints the full report.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { corpusGroups, runEntry } from './helpers/import-corpus.ts';

const groups = corpusGroups();

describe('v0.99.7 Import a file: the corpus', () => {
  test('both groups are there, every file is listed', () => {
    assert.deepEqual(groups.map((g) => g.group), ['docs', 'realish', 'sheets']);
    for (const g of groups) assert.deepEqual(g.unlisted, [], g.group);
  });
  for (const g of groups) {
    for (const e of g.entries) {
      test(`${g.group}: ${e.file}`, async () => {
        const r = await runEntry(g.group, e);
        if (e.known) return; // an accepted gap, reported by the script
        assert.deepEqual(r.problems, [], e.about ?? e.file);
      });
    }
  }
});
