/**
 * 0.99.7 (tours): "Set up your campaign": the step order, the texts, the journal's pages (escaped), the tour's steps
 * (they only point: nothing writes), and the journal's flag and folder.
 */
import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  CAMPAIGN_STEP_DEFS, CAMPAIGN_STEP_IDS, CAMPAIGN_FLAG, CAMPAIGN_PATTERN, CAMPAIGN_ACTS, campaignKeys, campaignPages,
  stepBodyHtml, fillHtml, cleanTicks, toggleTick, stepBodyKey, pageStepId,
} from '../campaign.ts';

const flat: Record<string, string> = (globalThis as any).__SR2E_EN__ ?? {};
const en = (k: string): string => flat[k] ?? k;

describe('campaign setup: the steps', () => {
  test('the order: demo, rules source, house rules, initiative, catalogue, characters, players, tokens, scene, NPCs, first combat, then every session', () => {
    assert.deepEqual([...CAMPAIGN_STEP_IDS], ['demo', 'rules', 'houseRules', 'initiative', 'catalogue', 'characters', 'players', 'tokens', 'scene', 'npcs', 'combat', 'sessions']);
  });

  test('every key the steps, pages and buttons name is in lang/en.json', () => {
    const missing = campaignKeys().filter((k) => typeof flat[k] !== 'string');
    assert.deepEqual(missing, []);
  });

  test('every placeholder of a step body is one of its labels, and every label is used', () => {
    for (const s of CAMPAIGN_STEP_DEFS) {
      const names = [...en(stepBodyKey(s.id)).matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
      assert.deepEqual([...new Set(names)].sort(), Object.keys(s.labels).sort(), s.id);
    }
  });

  test('the user texts name no version or setting id', () => {
    for (const [k, v] of Object.entries(flat)) {
      if (!k.startsWith('SR2E.Campaign.')) continue;
      assert.doesNotMatch(v, /v?\d+\.\d+\.\d+|campaignSetup|rulesSource|initiativeMode/, k);
    }
  });

  test('sidebar steps name their tab; GM panel steps their view', () => {
    for (const s of CAMPAIGN_STEP_DEFS) {
      if (s.window === 'sidebar') assert.ok(s.sidebarTab, s.id);
      else assert.ok(s.gmTab, s.id);
      assert.ok(s.target, s.id);
    }
  });
});

describe('campaign setup: the journal pages', () => {
  test('one page per step, in order, then "For your players"', () => {
    const pages = campaignPages(en).map((p) => ({ id: pageStepId(p), name: p.name, html: p.text.content }));
    assert.deepEqual(pages.map((p) => p.id), [...CAMPAIGN_STEP_IDS, 'players']);
    assert.match(pages[0]!.html, /keeps your place/);
    assert.equal(pages.at(-1)!.name, en('SR2E.Campaign.players.title'));
    for (const p of pages.slice(0, -1)) assert.match(p.html, /@SR2Campaign\[tick:\w+\]/, p.id);
    // The players' page has no buttons (players never get them anyway).
    assert.doesNotMatch(pages.at(-1)!.html, /@SR2Campaign/);
    assert.match(pages.at(-1)!.html, /<kbd>Alt<\/kbd>\+<kbd>H<\/kbd>/);
  });

  test('every button token is a known action and matches the enricher pattern', () => {
    for (const p of campaignPages(en)) {
      for (const m of p.text.content.matchAll(new RegExp(CAMPAIGN_PATTERN.source, CAMPAIGN_PATTERN.flags))) {
        if (m[1] === 'tick') assert.ok(CAMPAIGN_STEP_IDS.includes(m[2] ?? ''), m[0]);
        else assert.ok((CAMPAIGN_ACTS as readonly string[]).includes(m[1] ?? ''), m[0]);
      }
    }
  });

  test('translations and labels are escaped; a label cannot break out of its token', () => {
    const evil = (k: string) => (k.endsWith('.title') || k.includes('.act.') || k.includes('tick') ? '<img src=x onerror=alert(1)>}]@SR2Campaign[remove]{' : `<script>x</script> {a} ${k}`);
    const pages = campaignPages(evil).map((p) => ({ id: pageStepId(p), html: p.text.content }));
    for (const p of pages) {
      assert.doesNotMatch(p.html, /<script|<img/i, p.id);
      for (const m of p.html.matchAll(new RegExp(CAMPAIGN_PATTERN.source, CAMPAIGN_PATTERN.flags))) assert.doesNotMatch(m[3] ?? '', /[<>]/);
      // Only the page's own tokens: an evil label adds no "remove" button.
      const removes = [...p.html.matchAll(/@SR2Campaign\[remove\]/g)].length;
      assert.equal(removes, p.id === 'sessions' ? 1 : 0, p.id);
    }
    assert.equal(fillHtml(() => '{x} & <b>', 'k', { x: 'L' }), '<strong>{x} &amp; &lt;b&gt;</strong> &amp; &lt;b&gt;');
    assert.doesNotMatch(stepBodyHtml(evil, 'demo'), /<script|<img/);
  });

  test('ticks: the page shows the step as done; only known steps are kept', () => {
    const done = campaignPages(en, { demo: true }).map((p) => ({ html: p.text.content }));
    assert.match(done[0]!.html, new RegExp(`\\{${en('SR2E.Campaign.tickDone')}\\}`));
    assert.match(done[1]!.html, new RegExp(`\\{${en('SR2E.Campaign.tickOpen').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\}`));
    assert.deepEqual(cleanTicks({ demo: true, x: true, rules: 'yes', __proto__: { scene: true } }), { demo: true });
    assert.deepEqual(toggleTick({ demo: true }, 'demo'), {});
    assert.deepEqual(toggleTick({}, 'scene'), { scene: true });
    assert.deepEqual(toggleTick({}, 'constructor'), {});
    assert.deepEqual(cleanTicks(null), {});
  });
});

describe('campaign setup: the tour and the journal in a world', () => {
  const writes: string[] = [];
  const made: any[] = [];
  beforeEach(() => {
    writes.length = 0;
    made.length = 0;
    const g: any = globalThis;
    const record = (what: string) => (...args: any[]) => { writes.push(what); made.push({ what, args }); return Promise.resolve({ id: `${what}-${made.length}`, ...(args[0] ?? {}) }); };
    g.game = {
      user: { isGM: true }, i18n: { localize: (k: string) => k },
      settings: { get: () => ({}), set: record('settings.set'), register: record('settings.register') },
      journal: [], folders: [], actors: [], scenes: [],
    };
    g.ui = { notifications: { info: () => {}, warn: () => {}, error: () => {} } };
    g.Folder = { create: record('Folder.create'), deleteDocuments: record('Folder.delete') };
    g.JournalEntry = { create: record('JournalEntry.create'), deleteDocuments: record('JournalEntry.delete') };
  });

  test('the tour steps only point: making their titles and texts writes nothing', async () => {
    const { CAMPAIGN_STEPS } = await import('../../applications/campaign.ts');
    assert.deepEqual(CAMPAIGN_STEPS.map((s) => s.id), [...CAMPAIGN_STEP_IDS]);
    for (const s of CAMPAIGN_STEPS) {
      assert.ok(s.title().length, s.id);
      const body = s.body();
      assert.ok(body.length, s.id);
      assert.doesNotMatch(body, /@SR2Campaign|data-sr2e-campaign-act/, s.id);
      assert.deepEqual(Object.keys(s).filter((k) => !['id', 'title', 'body', 'target', 'tab', 'gmTab', 'window', 'sidebarTab', 'tooltipDirection'].includes(k)), [], s.id);
    }
    assert.deepEqual(writes, []);
    assert.match(CAMPAIGN_STEPS[0]!.body(), /stop any time/);
  });

  test('the step definitions call no writing function (source check)', () => {
    const src = readFileSync(fileURLToPath(new URL('../campaign.ts', import.meta.url)), 'utf8');
    const defs = src.slice(src.indexOf('export const CAMPAIGN_STEP_DEFS'), src.indexOf('export const CAMPAIGN_STEP_IDS'));
    assert.ok(defs.length > 100);
    assert.doesNotMatch(defs, /\b(create|update|delete|set|register)\w*\s*\(/);
  });

  test('the journal: flagged, in a flagged folder of its own, GM-only, one page per step', async () => {
    const { createCampaignJournal } = await import('../../applications/campaign.ts');
    const entry = await createCampaignJournal();
    const folder = made.find((m) => m.what === 'Folder.create')!.args[0];
    assert.equal(folder.type, 'JournalEntry');
    assert.equal(folder.flags.shadowrun2e_unified[CAMPAIGN_FLAG], true);
    const data = made.find((m) => m.what === 'JournalEntry.create')!.args[0];
    assert.equal(data.flags.shadowrun2e_unified[CAMPAIGN_FLAG], true);
    assert.equal(data.ownership.default, 0);
    assert.equal(data.name, en('SR2E.Campaign.journalName'));
    assert.equal(data.pages.length, CAMPAIGN_STEP_IDS.length + 1);
    assert.ok(entry);
    assert.deepEqual(writes, ['Folder.create', 'JournalEntry.create', 'settings.set']);
    const ids = made.find((m) => m.what === 'settings.set')!.args;
    assert.equal(ids[1], 'campaignJournal');
    assert.equal(ids[2].journal, entry.id);
  });

  test('the journal is found again, not made twice; a player makes nothing', async () => {
    const { createCampaignJournal } = await import('../../applications/campaign.ts');
    const g: any = globalThis;
    g.game.journal = [{ id: 'j1', flags: { shadowrun2e_unified: { [CAMPAIGN_FLAG]: true } } }];
    g.game.settings.get = (_ns: string, key: string) => (key === 'campaignJournal' ? { journal: 'j1', folder: '' } : {});
    assert.equal((await createCampaignJournal()).id, 'j1');
    g.game.journal = [];
    g.game.user.isGM = false;
    assert.equal(await createCampaignJournal(), null);
    assert.deepEqual(writes, []);
  });

  test('review M1: a journal a player flagged by hand is not the campaign journal (its id is not in the GM setting)', async () => {
    const { isCampaignDoc, campaignDocuments, removeCampaignJournal } = await import('../../applications/campaign.ts');
    const g: any = globalThis;
    const forged = { id: 'p1', flags: { shadowrun2e_unified: { [CAMPAIGN_FLAG]: true } } };
    g.game.journal = [forged];
    g.game.settings.get = (_ns: string, key: string) => (key === 'campaignJournal' ? { journal: 'j1', folder: 'f1' } : {});
    assert.equal(isCampaignDoc(forged), false);
    assert.deepEqual(campaignDocuments().journal, []);
    assert.equal(await removeCampaignJournal({ confirm: false }), false);
    assert.deepEqual(writes, []);
  });
});
