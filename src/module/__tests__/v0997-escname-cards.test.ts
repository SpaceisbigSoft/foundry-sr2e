/**
 * Audit 0.99.7 (attack test A09, SEC-B-3): a name in a chat card is `escName` text, so a character named
 * `Joe [[6]]` or `@UUID[Actor.x]{y}` can't plant an inline roll or a link in a system card. Foundry turns `[[…]]`
 * in a message's raw content into a roll when the message is made, and enriches each text node (entities already
 * decoded) when the card is shown: so neither the raw HTML nor any one decoded text node may hold the pattern.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { makeRequest, applyResult, requestHtml, requestCardContent, type RollRequest } from '../rules/rollrequest.ts';
import { surpriseNote } from '../applications/melee95.ts';
import { escName } from '../rules/html.ts';

const EVIL = 'Joe [[6]] @UUID[Actor.x]{y}';

const ENTITIES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&#91;': '[', '&#93;': ']', '&#123;': '{', '&#125;': '}', '&#64;': '@' };
const decode = (s: string): string => s.replace(/&(?:amp|lt|gt|quot|#39|#91|#93|#123|#125|#64);/g, (e) => ENTITIES[e]!);
/** The decoded text of each text node (what an enricher matches against). */
const textNodes = (html: string): string[] => html.split(/<[^>]*>/).map(decode);
/** The card's text as a reader sees it (tags dropped, entities decoded). */
const plain = (html: string): string => decode(html.replace(/<[^>]*>/g, ''));

function assertNoEnricher(html: string): void {
  assert.ok(!html.includes('[['), 'no raw [[ in the content (ChatMessage._preCreate)');
  assert.ok(!html.includes('@UUID['), 'no raw @UUID[ in the content');
  for (const t of textNodes(html)) {
    assert.ok(!/\[\[/.test(t), `no inline roll can form in a text node: ${t}`);
    assert.ok(!/@[A-Za-z]+\[/.test(t), `no @-enricher can form in a text node: ${t}`);
  }
}

const request = (): RollRequest => makeRequest({
  id: 'r1', kind: 'skill', key: 'Stealth [[1d1+49]]', tn: 4, hidden: false, now: 1000,
  rows: [{ actorUuid: 'Actor.a', name: EVIL, playerOwned: true }, { actorUuid: 'Actor.b', name: 'Bob', playerOwned: false }],
})!;

describe('0.99.7 SEC-B-3: names in chat cards', () => {
  test('escName reads the same and splits each enricher character into its own text node', () => {
    const html = escName(EVIL);
    assert.equal(plain(html), EVIL);
    assertNoEnricher(html);
    assert.ok(html.includes('<span>&#91;</span><span>&#91;</span>6<span>&#93;</span><span>&#93;</span>'));
    assert.ok(html.includes('<span>&#64;</span>UUID<span>&#91;</span>'));
  });

  test('the roll request card: a row named like a roll or a link stays text (stored and GM views)', () => {
    const s = request();
    const stored = requestCardContent(s);
    assertNoEnricher(stored);
    assert.ok(stored.includes(escName(EVIL)), 'the row name is escName text');
    assert.ok(plain(stored).includes(EVIL), 'and reads as the name');
    assert.ok(stored.includes(escName('Stealth [[1d1+49]]')), 'the skill name in the head too');
    const gm = requestHtml(s, { gm: true, owns: () => true });
    assertNoEnricher(gm.replace(/title="[^"]*"/g, ''));
    // The Roll-for button's title is an attribute: escHtml there (no span tags in a tooltip).
    assert.match(gm, /title="[^"<]*Joe \[\[6\]\][^"<]*"/);
  });

  test('the tally line\'s best names are escName text', () => {
    const r = applyResult(request(), 'Actor.a', { successes: 3, botch: false, cardId: 'c1', testId: 't1' });
    const html = requestCardContent(r.state);
    assertNoEnricher(html);
    const sum = html.slice(html.indexOf('sr2e-rr-sum'));
    assert.ok(sum.includes(escName(EVIL)), 'the best roller is named with escName');
  });

  test('the surprise card line (melee95) names the surprised with escName', () => {
    const combat = { combatants: { get: (id: string) => (id === 'c1' ? { name: EVIL } : null) } };
    const html = surpriseNote(combat, ['c1']);
    assertNoEnricher(html);
    assert.ok(plain(html).includes(EVIL));
  });
});
