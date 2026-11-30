/**
 * Audit 0.99.7 (PRAC-10): no game-state write fails without a word. The silent "not saved" catch blocks of
 * documents/index.ts and applications/chat.ts log what and whose (`notSaved`), and say it on screen unless the write
 * is the system's own bookkeeping.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p: string) => readFileSync(p, 'utf8');

describe('PRAC-10: failed saves are reported', () => {
  test('no silent "not saved" catch is left', () => {
    for (const f of ['src/module/documents/index.ts', 'src/module/applications/chat.ts']) {
      assert.equal((read(f).match(/catch \{ \/\* not saved \*\/ \}/g) ?? []).length, 0, f);
    }
  });

  test('notSaved logs with the sr2e prefix and warns (escaped) unless quiet', () => {
    const src = read('src/module/documents/index.ts');
    const fn = src.slice(src.indexOf('export function notSaved('), src.indexOf('export function notSaved(') + 600);
    assert.match(fn, /console\.warn\(`sr2e \| not saved: \$\{key\} on \$\{who\}`, err\)/);
    assert.match(fn, /if \(quiet\) return;/);
    assert.match(fn, /SR2E\.Notify\.Actor\.notSaved', \{ key: escHtml\(key\), name: escHtml\(who\) \}/);
    // The writes the rules rely on are not quiet.
    for (const key of ['focusMagicLost', 'essenceLossAt', 'regenAt', 'rejectionAt', 'noRegen', 'flashTn']) {
      assert.ok(new RegExp(`notSaved\\(\\w+, '${key}', err\\)`).test(src), key);
    }
    const en = JSON.parse(read('public/lang/en.json'));
    assert.ok(en.SR2E.Notify.Actor.notSaved.includes('{key}'));
    assert.ok(en.SR2E.Notify.Chat.actionFailed.includes('{error}'));
  });
});
