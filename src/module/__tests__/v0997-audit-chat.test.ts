/**
 * Audit 0.99.7, chat cards (applications/chat.ts), with the stubs of v098-vdrive-chat.test.ts:
 * - SEC-A-2: auto-resist on a player's card: at most MAX_CARD_PROMPTS entries, only targets on the card's scene (with
 *   the author's own source), the blast flag only ever makes it wait, and a player's `blastAt` gives no Power 200;
 * - PRAC-6: a card action that throws says so on screen (escaped) and turns its button on again;
 * - PRAC-14: the chain index's key without copying the log;
 * - DEAD-9: the retarget menu entry in the v14 shape, on the v14 hook only;
 * - SEC-A-5 follow-up: sealing older worlds' plain true names is offered to the GM, a record posted first, never automatic.
 */
import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

let settingsNow: Record<string, unknown> = {};
const g = globalThis as any;

// ---------------------------------------------------------------- Foundry stubs (enough to import the app files)
const hooks: Record<string, Function[]> = {};
g.Hooks = { on: (n: string, f: Function) => { (hooks[n] ??= []).push(f); }, once: (n: string, f: Function) => { (hooks[n] ??= []).push(f); } };
const confirms: any[] = [];
const prompts: any[] = [];
let confirmAnswer = true;
g.foundry = {
  abstract: { TypeDataModel: class {} },
  data: { fields: new Proxy({}, { get: () => class { constructor(..._a: any[]) {} } }) },
  utils: { escapeHTML: (s: string) => s, randomID: () => 'rid', deepClone: (v: any) => structuredClone(v) },
  applications: { api: { ApplicationV2: class {}, HandlebarsApplicationMixin: (c: any) => c, DialogV2: { confirm: async (o: any) => { confirms.push(o); return confirmAnswer; }, prompt: async (o: any) => { prompts.push(o); return null; } } }, sheets: { ActorSheetV2: class {}, ItemSheetV2: class {} }, ux: {} },
  documents: {},
};
g.CONFIG = { Actor: {}, Item: {}, Combat: {}, ui: {}, TextEditor: {} };
g.Actor = class {}; g.Item = class {}; g.Combat = class {}; g.Combatant = class {}; g.Application = class {};
g.ChatMessage = { create: async (d: any) => { posted.push(d); return d; }, getSpeaker: () => ({}), getSpeakerActor: (sp: any) => (sp?.actor ? docs.get(`Actor.${sp.actor}`) ?? null : null) };
const warnings: string[] = [];
g.ui = { notifications: { warn: (m: string) => { warnings.push(m); }, info() {}, error: (m: string) => { errors.push(m); } } };
const errors: string[] = [];
const posted: any[] = [];
const docs = new Map<string, any>();
g.fromUuidSync = (u: string) => docs.get(u) ?? null;
g.fromUuid = async (u: string) => docs.get(u) ?? null;

/** A minimal DOM: elements with children, text nodes, attributes, dataset, listeners; innerHTML writes recorded. */
const written: string[] = [];
class El {
  tagName: string; className = ''; children: any[] = []; dataset: any = {}; attrs: Record<string, string> = {}; listeners: Record<string, Function[]> = {};
  title = ''; type = ''; disabled = false; _text = ''; _html = '';
  constructor(tag = 'div') { this.tagName = tag.toUpperCase(); }
  set innerHTML(v: string) { this._html = v; written.push(v); } get innerHTML() { return this._html; }
  set textContent(v: string) { this._text = v; } get textContent(): string { return this._text + this.children.map((c) => c.textContent ?? '').join(''); }
  appendChild(c: any) { this.children.push(c); return c; }
  addEventListener(n: string, f: Function) { (this.listeners[n] ??= []).push(f); }
  removeAttribute(n: string) { delete this.attrs[n]; }
  setAttribute(n: string, v: string) { this.attrs[n] = v; }
  getAttribute(n: string) { return this.attrs[n] ?? null; }
  get classList() { const self = this; return { add: (c: string) => { self.className = `${self.className} ${c}`.trim(); }, contains: (c: string) => self.className.split(' ').includes(c), remove() {}, toggle() {} }; }
  all(): El[] { return this.children.flatMap((c) => (c instanceof El ? [c, ...c.all()] : [])); }
  matches(sel: string): boolean {
    return sel.split(',').map((s) => s.trim()).some((s) => {
      if (s === '[data-sr2e-action]' || s === 'button[data-sr2e-action]') return this.dataset['sr2eAction'] !== undefined && (s.startsWith('[') || this.tagName === 'BUTTON');
      if (s === '[style]') return this.attrs['style'] !== undefined;
      if (s.startsWith('.message-content ')) return false;
      if (s.startsWith('.')) return this.className.split(' ').includes(s.slice(1));
      return false;
    });
  }
  querySelectorAll(sel: string): El[] {
    const out = this.all().filter((e) => e.matches(sel));
    // '.message-content [style]' / '.message-content': everything inside a .message-content
    if (sel.includes('.message-content')) for (const mc of this.all().filter((e) => e.className.split(' ').includes('message-content'))) out.push(mc, ...mc.all().filter((e) => e.attrs['style'] !== undefined));
    return [...new Set(out)];
  }
  querySelector(sel: string): El | null { return this.querySelectorAll(sel)[0] ?? null; }
  click() { for (const f of this.listeners['click'] ?? []) f({ preventDefault() {}, stopPropagation() {} }); }
}
class Text { constructor(public textContent: string) {} }
g.document = { createElement: (t: string) => new El(t), createTextNode: (t: string) => new Text(t), querySelectorAll: () => [], querySelector: () => null, body: new El('body') };

const GM = { id: 'gm', name: 'GM', isGM: true };
const P1 = { id: 'p1', name: 'Player One', isGM: false };
const P2 = { id: 'p2', name: 'Player Two', isGM: false };
const users = Object.assign([GM, P1, P2], { activeGM: { id: 'gm', isSelf: true }, get: (id: string) => [GM, P1, P2].find((u) => u.id === id) });
g.game = { user: GM, users, settings: { get: (_s: string, k: string) => settingsNow[k] ?? false, set: async (_s: string, k: string, v: unknown) => { settingsNow[k] = v; } }, messages: { contents: [] }, actors: [], scenes: [] };

/** A stub actor owned by `owners` (user ids). */
function actor(id: string, owners: string[], extra: any = {}): any {
  const a = { id, uuid: `Actor.${id}`, name: extra.name ?? id, type: extra.type ?? 'character', ownership: Object.fromEntries(owners.map((o) => [o, 3])), system: extra.system ?? {}, isOwner: true,
    testUserPermission: (u: any, lvl: string) => lvl === 'OWNER' && (u.isGM || owners.includes(u.id)), items: { get: () => null }, getFlag: () => undefined, ...extra };
  docs.set(a.uuid, a);
  return a;
}
/** A stub chat message by `author` with sr2e flags. */
function message(author: any, flags: Record<string, any>, extra: any = {}): any {
  return { id: extra.id ?? `m${Math.random()}`, author, content: extra.content ?? '', speaker: extra.speaker ?? {}, flags: { shadowrun2e_unified: flags }, isOwner: true,
    getFlag: (_s: string, k: string) => flags[k], setFlag: async (_s: string, k: string, v: any) => { flags[k] = v; }, ...extra };
}

const tick = (ms = 10) => new Promise((r) => setTimeout(r, ms));
let chat: any;
const setup = async () => { if (chat) return chat; chat = await import('../applications/chat.ts'); chat.registerChatHandlers(); return chat; };

beforeEach(() => { warnings.length = 0; errors.length = 0; posted.length = 0; g.game.user = GM; settingsNow = { autoResistNpc: true }; });

/** A token actor on a scene (its token's parent), or a world actor with tokens on scenes. */
function onScene(a: any, ...scenes: string[]): any {
  if (scenes.length === 1) { a.isToken = true; a.token = { parent: { id: scenes[0] } }; }
  else a.getDependentTokens = () => scenes.map((id) => ({ parent: { id } }));
  return a;
}

describe('SEC-A-2: auto-resist on a player\'s card', () => {
  test('a player\'s card: at most MAX_CARD_PROMPTS entries; a GM\'s: 100', async () => {
    const c = await setup();
    assert.equal(c.MAX_CARD_PROMPTS, 12);
    assert.equal(c.autoResistLimit(message(P1, {})), 12);
    assert.equal(c.autoResistLimit(message(GM, {})), 100);
    const pc = onScene(actor(`pc${Math.random()}`, ['p1']), 'S1');
    const npc = onScene(actor(`npc${Math.random()}`, []), 'S1');
    const card = message(P1, { test: { actorUuid: pc.uuid } }, { content: '<button data-sr2e-action="resist"></button>', speaker: { scene: 'S1' } });
    assert.equal(c.autoResistsEntry(card, 'resist', 0, npc, [pc.uuid]), true);
    assert.equal(c.autoResistsEntry(card, 'resist', 11, npc, [pc.uuid]), true);
    assert.equal(c.autoResistsEntry(card, 'resist', 12, npc, [pc.uuid]), false);
  });

  test('the target must be on the card\'s scene, with the author\'s own source', async () => {
    const c = await setup();
    const pc = onScene(actor(`pc${Math.random()}`, ['p1']), 'S1');
    const here = onScene(actor(`npc${Math.random()}`, []), 'S1');
    const there = onScene(actor(`npc${Math.random()}`, []), 'S2');
    const nowhere = actor(`npc${Math.random()}`, []);
    const card = (speaker: any = { scene: 'S1' }) => message(P1, { test: { actorUuid: pc.uuid } }, { content: '<button data-sr2e-action="resist"></button>', speaker });
    assert.equal(c.onCardScene(card(), here, [pc.uuid]), true);
    assert.equal(c.onCardScene(card(), there, [pc.uuid]), false);       // another scene
    assert.equal(c.onCardScene(card(), nowhere, [pc.uuid]), false);     // no token anywhere
    assert.equal(c.onCardScene(card({ scene: 'S2' }), there, [pc.uuid]), false); // the speaker scene moved, the source didn't
    assert.equal(c.onCardScene(card({}), here, [pc.uuid]), true);       // no speaker scene: the source's scene
    const npcOther = actor(`npc${Math.random()}`, []);                  // a source the author doesn't own counts for nothing
    onScene(npcOther, 'S2');
    assert.equal(c.onCardScene(card({}), there, [npcOther.uuid]), false);
    // A world actor with tokens on two scenes is on both.
    const world = onScene(actor(`npc${Math.random()}`, []), 'S2', 'S1');
    assert.equal(c.onCardScene(card(), world, [pc.uuid]), true);
    // A GM's card needs no check; nor a target the author owns.
    assert.equal(c.onCardScene(message(GM, {}), there, []), true);
    const own = onScene(actor(`pc${Math.random()}`, ['p1']), 'S9');
    assert.equal(c.onCardScene(card(), own, [pc.uuid]), true);
    assert.equal(c.autoResistsEntry(card(), 'resist', 0, there, [pc.uuid]), false);
  });

  test('a blast flag makes the card wait whatever the content says; a player\'s blastAt gives no Power 200', async () => {
    const c = await setup();
    const pc = onScene(actor(`pc${Math.random()}`, ['p1']), 'S1');
    const npc = onScene(actor(`npc${Math.random()}`, []), 'S1');
    const plain = '<button data-sr2e-action="resist"></button>';
    const forged = message(P1, { test: { actorUuid: pc.uuid }, blastAt: { power: 200 } }, { content: plain, speaker: { scene: 'S1' } });
    assert.equal(c.autoResistPlanned(forged, 'resist', 0, npc), false);
    assert.equal(c.autoResistsEntry(forged, 'resist', 0, npc, [pc.uuid]), false);
    assert.equal(c.damageCap(forged), 60);
    assert.equal(c.damageCap(message(GM, { blastAt: { power: 200 } })), 200);
    assert.equal(c.damageCap(message(GM, {})), 60);
  });

  test('the forged 100-entry card of the report: the lead GM\'s client resists at most 12, only on the scene', async () => {
    await setup();
    const pc = onScene(actor(`pc${Math.random()}`, ['p1']), 'S1');
    const resisted: string[] = [];
    const npcs = Array.from({ length: 100 }, (_v, i) => onScene(actor(`npc${i}x${Math.random()}`, [], { resistFromState: async () => { resisted.push(String(i)); } }), i % 2 ? 'S2' : 'S1'));
    const damages = npcs.map((n) => ({ targetUuid: n.uuid, power: 200, level: 'D' }));
    const m = message(P1, { test: { actorUuid: pc.uuid }, damages }, { id: `forged${Math.random()}`, content: '<button data-sr2e-action="resist"></button>', speaker: { scene: 'S1' } });
    users.activeGM = { id: 'gm', isSelf: true } as any;
    g.game.user = GM;
    confirmAnswer = false; // the GM says "later" to the prompts for the rest
    confirms.length = 0;
    try {
      for (const f of hooks['createChatMessage'] ?? []) f(m);
      await tick(400);
    } finally { confirmAnswer = true; }
    // Entries 0..11 only, and of those the ones on S1 (even indices); the GM is asked about the others it prompts for.
    assert.deepEqual(resisted.map(Number).sort((a, b) => a - b), [0, 2, 4, 6, 8, 10]);
    assert.equal(confirms.length, 6);
  });
});

describe('PRAC-6: a card action that throws', () => {
  test('an error notification (escaped) and the button on again', async () => {
    const c = await setup();
    const button = { disabled: true, dataset: {} };
    c.actionFailed('resist', button, new Error('<b>gone</b>'));
    assert.equal(button.disabled, false);
    assert.equal(errors.length, 1);
    assert.ok(errors[0]!.includes('&lt;b&gt;gone&lt;/b&gt;'), String(errors[0]));
    assert.ok(!errors[0]!.includes('<b>'));
    const src = readFileSync('src/module/applications/chat.ts', 'utf8');
    const guarded = src.slice(src.indexOf('async function guarded('), src.indexOf('export function actionFailed('));
    assert.match(guarded, /actionFailed\(action, button, err\)/);
  });
});

describe('PRAC-14 and DEAD-9 (source)', () => {
  const src = readFileSync('src/module/applications/chat.ts', 'utf8');
  test('the chain index never spreads the whole log for its key', () => {
    const fn = src.slice(src.indexOf('function testIndex('), src.indexOf('function testIndex(') + 900);
    assert.doesNotMatch(fn, /\[\.\.\.\(msgs\?\.contents/);
    assert.match(fn, /msgs\.size/);
  });
  test('the retarget menu: the v14 hook and shape only', async () => {
    void (await setup());
    assert.ok(!src.includes("'getChatLogEntryContext'"));
    assert.ok(!src.includes('release?.generation'));
    const add = (hooks['getChatMessageContextOptions'] ?? [])[0] as (app: unknown, options: any[]) => void;
    assert.equal(typeof add, 'function');
    const options: any[] = [];
    add({}, options);
    assert.equal(options.length, 1);
    assert.equal(typeof options[0].onClick, 'function');
    assert.equal(typeof options[0].visible, 'function');
    assert.equal(options[0].callback, undefined);
  });
});

describe('SEC-A-5 follow-up: sealing plain true names is the GM\'s choice', () => {
  const plainSpirit = (name: string, trueName: string) => {
    const a: any = actor(`sp${Math.random()}`, [], { type: 'spirit', name, system: { trueName, trueNameHash: '', trueNameSalt: '' } });
    a.update = async (u: any) => { a.system.trueName = u['system.trueName']; a.system.trueNameHash = u['system.trueNameHash']; a.system.trueNameSalt = u['system.trueNameSalt']; };
    return a;
  };

  test('nothing is sealed on load by itself; the lead GM is asked once', async () => {
    await setup();
    const tn = await import('../applications/truenames.ts');
    const s1 = plainSpirit('Azreth the free', 'Azreth');
    g.game.actors = [s1];
    tn._resetTrueNameOffer(); confirms.length = 0; posted.length = 0;
    confirmAnswer = false;                               // "Not now"
    try { assert.equal(await tn.offerTrueNameSeal(), 0); } finally { confirmAnswer = true; }
    assert.equal(confirms.length, 1);
    assert.equal(s1.system.trueName, 'Azreth');           // untouched
    assert.equal(posted.length, 0);
    assert.equal(settingsNow['trueNameSealAsked'], true);
    // Not asked again (this session or the next load), unless from the Settings button.
    tn._resetTrueNameOffer();
    assert.equal(await tn.offerTrueNameSeal(), 0);
    assert.equal(confirms.length, 1);
    // A closed dialog (no answer) doesn't count as asked.
    settingsNow['trueNameSealAsked'] = false; tn._resetTrueNameOffer();
    confirmAnswer = null as any;
    try { await tn.offerTrueNameSeal(); } finally { confirmAnswer = true; }
    assert.equal(settingsNow['trueNameSealAsked'], false);
    g.game.actors = [];
  });

  test('yes: the record goes to the GMs first (no rolls, names escaped), then the names are sealed', async () => {
    await setup();
    const tn = await import('../applications/truenames.ts');
    const { isTrueName } = await import('../rules/truename.ts');
    const s1 = plainSpirit('Azreth the free', ' Azreth ');
    const s2 = plainSpirit('Odd', 'Knife} [[1d1+49]] {');
    const sealedAlready = plainSpirit('Done', '');
    g.game.actors = [s1, s2, sealedAlready];
    settingsNow['trueNameSealAsked'] = true; posted.length = 0;
    const n = await tn.offerTrueNameSeal({ force: true });    // the Settings button
    assert.equal(n, 2);
    assert.equal(posted.length, 1);
    const card = posted[0];
    assert.deepEqual(card.whisper, ['gm']);
    assert.equal(card.rolls, undefined);
    assert.match(card.content, /Azreth/);
    assert.ok(!card.content.includes('[[1d1+49]]'));
    assert.equal(s1.system.trueName, '');
    assert.equal(await isTrueName(s1.system, 'azreth'), true);
    assert.equal(await isTrueName(s2.system, 'Knife} [[1d1+49]] {'), true);
    // The Settings button with nothing left: nothing asked.
    confirms.length = 0;
    assert.equal(await tn.offerTrueNameSeal({ force: true }), 0);
    assert.equal(confirms.length, 0);
    g.game.actors = [];
  });

  test('a player is never asked; chat registers the offer, not the seal', async () => {
    await setup();
    const tn = await import('../applications/truenames.ts');
    g.game.user = P1;
    try { assert.equal(await tn.offerTrueNameSeal({ force: true }), 0); } finally { g.game.user = GM; }
    const src = readFileSync('src/module/applications/chat.ts', 'utf8');
    assert.ok(src.includes('registerTrueNameOffer();'));
    assert.ok(!/Hooks\.once\('ready'[^\n]*sealTrueNames/.test(src));
  });
});
