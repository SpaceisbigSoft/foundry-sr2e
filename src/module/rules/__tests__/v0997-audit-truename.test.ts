/**
 * Audit 0.99.7 (SEC-A-5): a free spirit's true name is not kept on the spirit (every client receives every actor).
 * The spirit keeps a salted PBKDF2 fingerprint; a name typed for Bind by True Name or a banishing is checked against
 * it; a name typed on the sheet is sealed on the client that typed it; older worlds' names when the GM chooses.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sealTrueName, isTrueName, hasTrueName, normalTrueName, trueNameHash } from '../truename.ts';

describe('SEC-A-5: true names as fingerprints', () => {
  test('sealed: the name can be checked, not read', async () => {
    const s = (await sealTrueName('  Azreth '))!;
    assert.ok(s.trueNameHash.length === 64 && s.trueNameSalt.length === 32);
    assert.ok(!JSON.stringify(s).toLowerCase().includes('azreth'));
    assert.equal(await isTrueName(s, 'azreth'), true);
    assert.equal(await isTrueName(s, ' AZRETH'), true);
    assert.equal(await isTrueName(s, 'Azret'), false);
    assert.equal(await isTrueName(s, ''), false);
    assert.equal(await isTrueName({}, 'azreth'), false);
    assert.equal(hasTrueName(s), true);
    assert.equal(hasTrueName({ trueNameHash: '' }), false);
    assert.equal(await sealTrueName('   '), null);
    // A new salt each time: the same name gives a different fingerprint on another spirit.
    const t = (await sealTrueName('Azreth'))!;
    assert.notEqual(t.trueNameHash, s.trueNameHash);
    assert.equal(await trueNameHash('AZRETH', t.trueNameSalt), t.trueNameHash);
    assert.equal(normalTrueName(' Ab C '), 'ab c');
  });

  test('wired: the sheet\'s name sealed before it leaves the client; checks use the fingerprint; older worlds offered', () => {
    const doc = readFileSync('src/module/documents/index.ts', 'utf8');
    const pre = doc.slice(doc.indexOf('  async _preUpdate(changed: any, options: any, user: any): Promise<any> {'), doc.indexOf('  async _preUpdate(changed: any, options: any, user: any): Promise<any> {') + 1200);
    assert.match(pre, /const sealed = typeof typed === 'string' \? await sealTrueName\(typed\) : null;/);
    assert.match(pre, /'system\.trueName': '', 'system\.trueNameHash': sealed\.trueNameHash/);
    assert.match(doc, /if \(!\(await isTrueName\(spirit\.system, name\)\)\) \{/);
    assert.match(doc, /static async sealTrueNames\(spirits: any\[\] = SR2Actor\.plainTrueNameSpirits\(\)\): Promise<number>/);
    const sp = readFileSync('src/module/applications/spirits96.ts', 'utf8');
    assert.match(sp, /await isTrueName\(spirit\.system, typed\)/);
    assert.doesNotMatch(sp, /system\.trueName\)/);
    // Follow-up: older worlds' names are sealed only when the GM says so (v0997-audit-chat.test.ts).
    const chat = readFileSync('src/module/applications/chat.ts', 'utf8');
    assert.match(chat, /registerTrueNameOffer\(\);/);
    const models = readFileSync('src/module/models/index.ts', 'utf8');
    assert.match(models, /trueNameHash: new fields\.StringField/);
    assert.match(models, /trueNameSalt: new fields\.StringField/);
  });
});
