/**
 * v0.99.1 live-run fixes, cyberware, bioware, clinics and kit: the pure side (the trust check of a book-rules surgery
 * card, a damaged orthoskin's conflict note, the modifier rows on the v0.99 cards, the police card's legality).
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gmApplyShapeOk, surgerySnapShapeOk } from '../rules/trust.ts';
import { bioConflicts, type BioItem } from '../rules/bioware.ts';
import * as K from '../rules/kit99.ts';

function english(): Record<string, string> {
  const flat: Record<string, string> = {};
  const walk = (o: unknown, p: string): void => { if (typeof o === 'string') { flat[p] = o; return; } if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) walk(v, p ? `${p}.${k}` : k); };
  walk(JSON.parse(readFileSync(join('public', 'lang', 'en.json'), 'utf8')), '');
  return flat;
}
(globalThis as any).__SR2E_EN__ = { ...((globalThis as any).__SR2E_EN__ ?? {}), ...english() };

const surgery = (extra: Record<string, unknown> = {}) => ({
  kind: 'surgery', successes: 2,
  surgery: { id: 'op1', patientUuid: 'Actor.p', patientName: 'Patient', itemId: 'i1', itemName: 'Wired Reflexes', points: 2, care: 'hospital', pay: true, grade99: 'alpha', ...extra },
});

describe('v0.99.1 item 10: a book-rules surgery card passes the trust check', () => {
  test('the frozen grade (grade99) is one of the snapshot\'s keys', () => {
    assert.equal(surgerySnapShapeOk(surgery()), true);
    assert.equal(gmApplyShapeOk('applySurgery', { surgeryApply: { surgeonUuid: 'Actor.s', snap: surgery() } }), true);
  });
  test('a forged extra key still fails; grade99 must be a short string', () => {
    assert.equal(surgerySnapShapeOk(surgery({ nuyen: 1_000_000 })), false);
    assert.equal(surgerySnapShapeOk(surgery({ grade99: { alpha: true } })), false);
    assert.equal(surgerySnapShapeOk(surgery({ grade99: 'x'.repeat(40) })), false);
  });
});

describe('v0.99.1 item 12: damaged bioware conflicts with nothing', () => {
  const bio = (bioKind: string, extra: Partial<BioItem> = {}): BioItem => ({ name: bioKind, bioKind, rating: 2, installed: true, ...extra });
  test('a damaged orthoskin beside dermal plating: no "only the better armor counts" note', () => {
    assert.equal(bioConflicts([bio('orthoskin')], ['Dermal Plating 2']).armorConflict, true);
    const r = bioConflicts([bio('orthoskin', { damaged: true })], ['Dermal Plating 2']);
    assert.equal(r.armorConflict, false);
    assert.deepEqual(r.warnings, []);
  });
});

describe('v0.99.1 item 15: the modifier rows and the police card\'s legality', () => {
  test('a row whose label already ends in its value is not shown twice', () => {
    const t = K.modsText([{ label: 'Average or amateur (Professional Rating 1) +2', value: 2 }, { label: 'Light', value: 1 }, { label: 'Deliberate −2', value: -2 }]);
    assert.equal(t, 'Average or amateur (Professional Rating 1) +2, Light +1, Deliberate −2');
    assert.equal(K.modsText([]), '');
  });
  test('a category and no code: "restricted" or "forbidden" from the category', () => {
    assert.equal(K.legalityText('', 'restricted'), 'restricted');
    assert.equal(K.legalityText('', 'forbidden'), 'forbidden');
    assert.equal(K.legalityText('5P-N', 'restricted'), '5P-N');
    assert.equal(K.legalityText('', ''), '-');
  });
});

describe('v0.99.1 item 15: the wiring in shared files', () => {
  test('a repair of 1.5 hours shows "1.5 h" on the project\'s start card (it showed "2 h")', async () => {
    const { timeLabel } = await import('../rules/waiting.ts');
    assert.equal(timeLabel(1.5), '1.5 h');
    assert.equal(timeLabel(5), '5 h');
    assert.equal(timeLabel(50), '2 d 2 h');
  });
  test('v0.99.2: the decimal in the user\'s locale (game.i18n.lang), at most one decimal; English without one', async () => {
    const { timeLabel } = await import('../rules/waiting.ts');
    const g = globalThis as any;
    const had = 'game' in g, game0 = g.game;
    try {
      g.game = { ...(game0 ?? {}), i18n: { ...(game0?.i18n ?? {}), lang: 'de' } };
      assert.equal(timeLabel(1.5), '1,5 h');
      assert.equal(timeLabel(1.25), '1,3 h');
      g.game = { ...(game0 ?? {}), i18n: { ...(game0?.i18n ?? {}), lang: '' } };
      assert.equal(timeLabel(2.5), '2.5 h');
    } finally { if (had) g.game = game0; else delete g.game; }
  });
  test('the sheet\'s install checkbox is put back as the item is after a refused install', () => {
    const src = readFileSync(join('src', 'module', 'applications', 'sheets.ts'), 'utf8');
    const m = /static async #onToggleInstalled[\s\S]*?\n {2}}\n/.exec(src);
    assert.ok(m);
    assert.match(m[0], /finally[\s\S]*target as HTMLInputElement\)\.checked = Boolean\(item\.system\.installed\)/);
  });
  test('the Apply (GM) surgery confirm takes its operation line from the documents', () => {
    const src = readFileSync(join('src', 'module', 'applications', 'chat.ts'), 'utf8');
    assert.match(src, /surgeryApplyLine\?\.\(flags\[spec\.flag\]\)[^;]*;[^\n]*lines\[0\] = live/);
  });
  test('the GM-only search card carries no rolls', () => {
    const src = readFileSync(join('src', 'module', 'documents', 'index.ts'), 'utf8');
    const line = src.split('\n').find((l) => l.includes("'SR2E.Card.Actor.sSearchOf'"));
    assert.ok(line);
    assert.match(line, /whisper: gms, blind: true, content:/);
    assert.doesNotMatch(line, /rolls/);
  });
});
