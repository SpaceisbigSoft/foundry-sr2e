/**
 * Audit 0.99.7 (SEC-B-3): a name in a chat card can't carry enricher syntax. Foundry enriches a card's content when it
 * shows it, matching each text node's text (entities already decoded), so `escName` puts each of `[ ] { } @` in a
 * text node of its own. Checked with a small model of that pass: the text nodes of the HTML, and the inline-roll and
 * content-link patterns run over each.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { escHtml, escName } from '../html.ts';

/** The text nodes of an HTML string (tags split them), entities decoded, as a browser's TreeWalker gives them. */
function textNodes(html: string): string[] {
  const dec = (s: string) => s.replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n))).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
  return html.split(/<[^>]*>/).filter((t) => t.length).map(dec);
}
const INLINE_ROLL = /\[\[(\/[a-zA-Z]+\s)?(.*?)(]{2,3})(?:{([^}]+)})?/gi;
const CONTENT_LINK = /@(UUID|Actor|Item|JournalEntry|Compendium|Embed|Check)\[([^#\]]+)(?:#([^\]]+))?](?:{([^}]+)})?/g;
const enriches = (html: string) => textNodes(html).some((t) => new RegExp(INLINE_ROLL).test(t) || new RegExp(CONTENT_LINK).test(t));

describe('SEC-B-3: enricher syntax in names', () => {
  const evil = ['Knife} [[1d1+49]] {', 'Predator [[/r 1d6x+40]]', 'Gun} @UUID[Actor.x]{y', '@Check[agility]', '[[[1d6]]]'];

  test('escHtml leaves the patterns whole (the finding); escName splits them', () => {
    for (const n of evil) {
      assert.equal(enriches(`<p><strong>${escHtml(n)}</strong> attacks</p>`), true, n);
      assert.equal(enriches(`<p><strong>${escName(n)}</strong> attacks</p>`), false, n);
    }
  });

  test('escName reads the same and escapes HTML like escHtml', () => {
    for (const n of [...evil, 'Ares <Predator> & "Co"', 'plain']) assert.equal(textNodes(escName(n)).join(''), n);
    assert.equal(escName('plain name'), escHtml('plain name'));
    assert.equal(escName('<b>'), '&lt;b&gt;');
    assert.equal(escName('a[b'), 'a<span>&#91;</span>b');
  });

  test('the item card links the item without an @UUID label a name could break out of', async () => {
    const { itemLink } = await import('../../applications/richtext.ts');
    const html = itemLink({ uuid: 'Actor.a.Item.b', id: 'b', name: 'Knife} [[1d1+49]] {' });
    assert.equal(enriches(html), false);
    assert.match(html, /^<a class="content-link" draggable="true" data-link="" data-uuid="Actor\.a\.Item\.b" data-id="b" data-type="Item">/);
    const src = readFileSync('src/module/applications/richtext.ts', 'utf8');
    assert.doesNotMatch(src, /@UUID\[\$\{esc\(item\.uuid\)\}\]\{/);
  });

  test('documents/index.ts cards use escName for text, escHtml in attributes', () => {
    const src = readFileSync('src/module/documents/index.ts', 'utf8');
    assert.match(src, /\nconst escText = escName;\nconst escAttr = escHtml;\n/);
  });
});
