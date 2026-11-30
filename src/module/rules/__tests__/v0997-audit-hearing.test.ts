/**
 * Audit 0.99.7 (DEAD-3): high and low frequency cyberears are wired into hearing. A Perception test by ear for a sound
 * above or below human range (SR2Actor.notice's `range`, default 'normal') is not rolled without the ears for it; a
 * normal sound is heard as before.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { canHear, earsDerived } from '../kit.ts';

describe('DEAD-3: sound frequency in hearing perception', () => {
  test('canHear by the ears installed', () => {
    const none = earsDerived([]);
    const high = earsDerived([{ highFrequency: true }]);
    const low = earsDerived([{ lowFrequency: true }]);
    assert.equal(canHear({ ears: none }), true);
    assert.equal(canHear({ ears: none, range: 'normal' }), true);
    assert.equal(canHear({ ears: none, range: 'high' }), false);
    assert.equal(canHear({ ears: high, range: 'high' }), true);
    assert.equal(canHear({ ears: high, range: 'low' }), false);
    assert.equal(canHear({ ears: low, range: 'low' }), true);
    assert.equal(canHear({ ears: null, range: 'low' }), false);
  });

  test('notice() asks canHear for a test by ear, before anything is rolled', () => {
    const src = readFileSync('src/module/documents/index.ts', 'utf8');
    const body = src.slice(src.indexOf('  async notice(o: {'), src.indexOf('  async notice(o: {') + 2500);
    assert.match(body, /range\?: 'normal' \| 'high' \| 'low'/);
    const check = body.indexOf("if (sense === 'hearing' && !SR2Actor.hearsRange(this.hearingNow(), o.range))");
    assert.ok(check > 0 && check < body.indexOf('this.#runTest('));
    assert.match(src, /return canHear\(\{ ears, range: range === 'high' \|\| range === 'low' \? range : 'normal' \}\);/);
    const en = JSON.parse(readFileSync('public/lang/en.json', 'utf8'));
    assert.ok(en.SR2E.Notify.Actor.cantHearHigh.includes('{name}'));
    assert.ok(en.SR2E.Notify.Actor.cantHearLow.includes('{name}'));
  });

  test('the Perception dialog offers sounds above and below human range and passes the range', () => {
    const sheets = readFileSync('src/module/applications/sheets.ts', 'utf8');
    assert.match(sheets, /<option value="hearing-high">\$\{tx\('SR2E\.Dialog\.Sheet\.hearingHigh'\)\}<\/option><option value="hearing-low">/);
    assert.match(sheets, /range: el\.sense\.value === "hearing-high" \? "high" : el\.sense\.value === "hearing-low" \? "low" : "normal"/);
    assert.match(sheets, /\.\.\.\(r\.sense === "hearing" \? \{ range: r\.range \} : \{\}\)/);
    const en = JSON.parse(readFileSync('public/lang/en.json', 'utf8'));
    assert.ok(en.SR2E.Dialog.Sheet.hearingHigh && en.SR2E.Dialog.Sheet.hearingLow);
  });
});
