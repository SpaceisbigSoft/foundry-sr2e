/**
 * Audit 0.99.7, review 2 fixes:
 * - M3: a GM-only card keeps no rolls (SEC-A-1) but a roll flag, so the GM panel's recent rolls, the card styling and
 *   undo's plain-chat test still treat it as a roll.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const g = globalThis as any;
g.Hooks ??= { on() {}, once() {}, callAll() {} };
g.foundry ??= { utils: { escapeHTML: (s: string) => s } };
g.CONFIG ??= {};
const ID = 'shadowrun2e_unified';

describe('M3: GM-only cards still count as rolls', () => {
  test('rollInfoFlag holds formula, total and count; nothing without rolls', async () => {
    const { rollInfoFlag, hasRolls } = await import('../rules/rollinfo.ts');
    assert.deepEqual(rollInfoFlag([{ formula: '3d6', total: 11 }, { formula: '1d6', total: 4 }]), { rollInfo: { formula: '3d6, 1d6', total: 15, count: 2 } });
    assert.deepEqual(rollInfoFlag([]), {});
    assert.deepEqual(rollInfoFlag(undefined), {});
    assert.equal(hasRolls({ flags: { [ID]: rollInfoFlag([{ formula: '2d6', total: 7 }]) } }), true);
    assert.equal(hasRolls({ rolls: [{}] }), true);
    assert.equal(hasRolls({ flags: { [ID]: { other: 1 } } }), false);
  });

  test('the readers: recent rolls, card styling, undo plain chat', async () => {
    const { recentRollRow } = await import('../applications/groups.ts');
    const { plainSystemCard, isOurCard } = await import('../applications/look.ts');
    const gmOnly = { id: 'm', content: '<p><em>GM only</em> ID check: 2 successes</p>', whisper: ['gm'], flags: { [ID]: { rollInfo: { formula: '4d6', total: 14, count: 1 } } } };
    const plain = { id: 'n', content: '<p>X starts: Installing.</p>', flags: {} };
    assert.ok(recentRollRow(gmOnly, (h: string) => h));
    assert.equal(recentRollRow(plain, (h: string) => h), null);
    // Styled as before SEC-A-1 (when the card had its rolls): not one of our plain notices.
    assert.equal(plainSystemCard(gmOnly), false);
    const html: any = { querySelector: () => null };
    assert.equal(isOurCard(gmOnly, html), false);
    assert.equal(isOurCard({ ...gmOnly, flags: { [ID]: { ...gmOnly.flags[ID], gmRoll: { successes: 1 } } } }, html), true);
    assert.equal(plainSystemCard(plain), true);
    // undo.ts: the roll flag is not plain chat (the source; undo.ts needs a full Foundry to import).
    const undo = readFileSync('src/module/applications/undo.ts', 'utf8');
    assert.match(undo, /isPlainChat = \(msg: any\): boolean => !msg\?\.flags\?\.\[SYSTEM\.id\] && !hasRolls\(msg\)/);
  });

  test('every site that left out a GM-only card\'s rolls sets the roll flag', () => {
    // The 23 sites SEC-A-1 changed: documents/index.ts 15, core95 4, mxlife97 2, sorcery96 1, vsec98 1.
    const count = (f: string) => (readFileSync(`src/module/${f}`, 'utf8').match(/rollInfoFlag\((?:rolls|sink|roll\.rolls)\)/g) ?? []).length;
    assert.equal(count('documents/index.ts'), 15);
    assert.equal(count('applications/core95.ts'), 4);
    assert.equal(count('applications/mxlife97.ts'), 2);
    assert.equal(count('applications/sorcery96.ts'), 1);
    assert.equal(count('applications/vsec98.ts'), 1);
  });
});

describe('L3: names written with escName read plainly in labels', () => {
  test('cardTitle (the GM panel\'s recent rolls and the undo log) gives the plain name', async () => {
    const { cardTitle } = await import('../rules/gmtools.ts');
    const { escName } = await import('../rules/html.ts');
    assert.equal(cardTitle(`<div class="sr2e-roll"><h3>Attack: ${escName('Knife [Mono] {x} @y')}</h3></div>`), 'Attack: Knife [Mono] {x} @y');
    assert.equal(cardTitle(`<p><strong>${escName('A & <b>')}</strong> dives for cover</p>`), 'A & <b> dives for cover');
    assert.equal(cardTitle('<h3>&amp;lt;not a tag&amp;gt;</h3>'), '&lt;not a tag&gt;');
  });

  test('a notification takes escHtml, not escName', () => {
    const src = readFileSync('src/module/documents/index.ts', 'utf8');
    const fn = src.slice(src.indexOf('export function actingRefused('), src.indexOf('/** The document kinds whose writes'));
    assert.ok(!/escText\(|escName\(/.test(fn));
    assert.match(fn, /escHtml\(String\(actingAuthor/);
  });
});
