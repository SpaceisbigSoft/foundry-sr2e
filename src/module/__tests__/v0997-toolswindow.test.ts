// 0.99.7 (the owner, 30 Nov 2026): the SR2e tools window grouped by what you are doing, with a search, one-line rows
// and, for a GM, the GM's side first.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { TOOLS, TOOL_GROUPS, toolGroups, toolMatches } from '../rules/tools.ts';

const read = (rel: string) => readFileSync(fileURLToPath(new URL(`../../../${rel}`, import.meta.url)), 'utf8');
const lang = JSON.parse(read('public/lang/en.json'));

describe('0.99.7 the tools window: groups, search, one line, the GM side first', () => {
  test('every listed tool is in exactly one group of its own side; the three tours are one row', () => {
    const listed = TOOLS.filter((t) => t.listed !== false);
    const shown = [...toolGroups('player', true), ...toolGroups('gm', true)].flatMap((g) => g.tools.map((t) => t.id));
    assert.deepEqual([...shown].sort(), listed.map((t) => t.id).sort());
    assert.equal(new Set(shown).size, shown.length);
    for (const t of listed) assert.equal(TOOL_GROUPS.find((g) => g.id === t.group)?.who, t.who, t.id);
    assert.ok(listed.some((t) => t.id === 'tours'));
    for (const id of ['tourSheet', 'tourAdding', 'tourGm']) assert.equal(TOOLS.find((t) => t.id === id)?.listed, false, id);
  });

  test('a player sees only the players\' groups, whatever side is asked for', () => {
    const p = toolGroups('gm', false);
    assert.deepEqual(p.map((g) => g.id), ['fight', 'character', 'help', 'settings']);
    assert.ok(p.every((g) => g.tools.every((t) => t.who === 'player')));
    assert.deepEqual(toolGroups('gm', true).map((g) => g.id), ['gmRun', 'gmPrep', 'gmBook']);
    assert.equal(toolGroups('gm', true)[0]!.tools[0]!.id, 'gmPanel');
    assert.equal(toolGroups('gm', true)[1]!.tools[0]!.id, 'campaignStart');
    assert.equal(toolGroups('player', true)[0]!.tools[0]!.id, 'defend');
  });

  test('every group and window text exists', () => {
    for (const g of TOOL_GROUPS) assert.equal(typeof lang.SR2E.ToolsWindow.group[g.id], 'string', g.id);
    for (const k of ['sides', 'sideGm', 'sidePlayers', 'search', 'none']) assert.equal(typeof lang.SR2E.ToolsWindow[k], 'string', k);
    assert.ok(lang.SR2E.Tools.tours.label && lang.SR2E.Tools.tours.hint);
  });

  test('the search: every word, in the name or the line, case and accents ignored', () => {
    assert.ok(toolMatches('', 'anything'));
    assert.ok(toolMatches('npc gen', 'NPC generator Grunts, contacts'));
    assert.ok(toolMatches('CAFÉ', 'cafe menu'));
    assert.ok(!toolMatches('npc chase', 'NPC generator'));
  });

  test('the window: a GM opens on the GM side, rows are one line with the hint as tooltip, groups fold and are remembered', () => {
    const src = read('src/module/applications/tools.ts');
    assert.match(src, /const side: 'player' \| 'gm' = gm && st\.side !== 'player' \? 'gm' : 'player';/);
    assert.match(src, /register\(SYSTEM\.id, 'toolsWindow', \{ scope: 'client'/);
    assert.match(src, /toolsSide: SR2Tools\.#onSide/);
    const hbs = read('public/templates/tools.hbs');
    assert.match(hbs, /<details class="sr2e-tools-group" data-group="\{\{id\}\}"\{\{#if open\}\} open\{\{\/if\}\}>/);
    assert.match(hbs, /data-tooltip="\{\{hint\}\}"/);
    assert.ok(!/sr2e-tools-hint/.test(hbs), 'the line on what a tool does is no longer a second line');
    assert.match(hbs, /<input type="search"/);
    assert.match(hbs, /<h2 data-help="tools">/);
  });
});
