/**
 * v0.99.4: the initiative mode, the Foundry glue side: SR2Combat's turn order under SR2 Combat Phases and SR3
 * Initiative Passes on a stub combat, the GM's switch (setting, re-order from the current totals, chat note; refused
 * for a player) and the tracker header strip. The pure order is rules/__tests__/initmode.test.ts's. These check OUR
 * wiring, not that Foundry behaves as the stubs do.
 */
import { test, describe, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { setInitiativeMode, initiativeModeNow } from '../rules/initmode.ts';

const g = globalThis as any;
const chat: any[] = [];
const warnings: string[] = [];
let setWrites: Array<[string, string, unknown]> = [];
let SR2Combat: any;
let IM: typeof import('../applications/initmode.ts');

function setPath(obj: any, path: string, value: unknown) {
  const parts = path.split('.');
  let o = obj;
  for (const p of parts.slice(0, -1)) o = (o[p] ??= {});
  o[parts[parts.length - 1] as string] = value;
}

/** A tiny DOM: elements with classes, children and the few properties the strip uses. */
class FakeEl {
  tagName: string; className = ''; children: FakeEl[] = []; parentElement: FakeEl | null = null; attrs: Record<string, string> = {};
  title = ''; value = ''; selected = false; disabled = false; private _text = ''; listeners: Record<string, Array<(ev: any) => unknown>> = {};
  constructor(tag: string) { this.tagName = tag.toUpperCase(); }
  get textContent(): string { return this._text + this.children.map((c) => c.textContent).join(''); }
  set textContent(v: string) { this._text = v; this.children = []; }
  setAttribute(k: string, v: string) { this.attrs[k] = v; }
  appendChild(c: FakeEl) { c.remove(); c.parentElement = this; this.children.push(c); return c; }
  remove() { if (this.parentElement) { const p = this.parentElement; p.children = p.children.filter((x) => x !== this); this.parentElement = null; } }
  addEventListener(t: string, f: (ev: any) => unknown) { (this.listeners[t] ??= []).push(f); }
  get firstElementChild(): FakeEl | null { return this.children[0] ?? null; }
  private all(): FakeEl[] { return this.children.flatMap((c) => [c, ...c.all()]); }
  querySelector(sel: string): FakeEl | null {
    const parts = sel.split(',').map((s) => s.trim());
    return this.all().find((el) => parts.some((p) => (p.startsWith('.') ? el.className.split(/\s+/).includes(p.slice(1)) : el.tagName === p.toUpperCase()))) ?? null;
  }
}

/** A stub combatant: score, name, an actor with Reaction and Quickness (the tie-breaks). */
const cbt = (id: string, initiative: number | null, reaction = 5) => ({ id, name: id, initiative, isDefeated: false,
  actor: { type: 'stub', uuid: `Actor.${id}`, system: { derived: { status: 'ok', reaction }, attributes: { quickness: { total: 4 }, intelligence: { total: 4 } } } } });

before(async () => {
  g.foundry = {
    abstract: { TypeDataModel: class {} },
    data: { fields: new Proxy({}, { get: () => class { constructor(..._a: any[]) {} } }) },
    utils: { randomID: () => Math.random().toString(36).slice(2, 12), deepClone: (o: any) => JSON.parse(JSON.stringify(o)) },
  };
  g.Roll = class {};
  g.ChatMessage = { create: async (d: any) => { chat.push(d); return d; }, getSpeaker: () => ({}) };
  g.Hooks = { on: () => {}, once: () => {}, callAll: () => {} };
  g.game = {
    i18n: { localize: (k: string) => k }, user: { id: 'gm1', isGM: true }, users: Object.assign([{ id: 'gm1', isGM: true }], { activeGM: { id: 'gm1', isSelf: true } }),
    settings: { get: () => undefined, register: () => {}, set: async (ns: string, k: string, v: unknown) => { setWrites.push([ns, k, v]); setInitiativeMode(v); } },
    combats: { contents: [] }, messages: { contents: [] },
  };
  g.fromUuidSync = () => null;
  g.ui = { notifications: { warn: (m: string) => { warnings.push(m); }, info: () => {}, error: () => {} }, combat: { render: () => {} } };
  g.Actor = class {}; g.Item = class {}; g.Combatant = class {};
  // Foundry's Combat as far as SR2Combat uses it: setupTurns sorts every combatant (SR2Combat filters), the turn index,
  // a combatant getter, and updates that set the turns up again as Foundry does after a change.
  g.Combat = class {
    turns: any[] = []; turn: number | null = 0; combatants: any[] = []; flags: any = {}; round = 1; started = true; id = 'cmb1';
    get combatant() { return this.turns[this.turn ?? -1]; }
    // Foundry calls the sort unbound (`turns.sort(this._sortCombatants)`): so does the stub.
    setupTurns() { const sort = (this as any)._sortCombatants; const t = [...this.combatants].sort(sort); this.turns = t; return t; }
    getFlag(_s: string, k: string) { return this.flags[k]; }
    async setFlag(_s: string, k: string, v: any) { this.flags[k] = v; }
    async update(d: any) { for (const [k, v] of Object.entries(d)) { if (k.startsWith('flags.')) setPath(this.flags, k.split('.').slice(2).join('.'), v); else (this as any)[k] = v; } (this as any).setupTurns(); }
    async updateEmbeddedDocuments(_t: string, ups: any[]) { for (const u of ups) { const c = this.combatants.find((x) => x.id === u._id); if (c) c.initiative = u.initiative; } (this as any).setupTurns(); }
    async nextTurn() { this.turn = (this.turn ?? -1) + 1; return this; }
    // As Foundry's: the rolled scores (from `rolls`), then the turn moves to keep the same combatant (updateTurn).
    rolls: Record<string, number> = {};
    async rollInitiative(ids: string[], { updateTurn = true }: any = {}) {
      const current = this.turns[this.turn ?? -1]?.id;
      for (const c of this.combatants) if (ids.includes(c.id) && c.id in this.rolls) c.initiative = this.rolls[c.id];
      (this as any).setupTurns();
      if (updateTurn && current) { const i = this.turns.findIndex((t: any) => t.id === current); if (i >= 0) this.turn = i; }
      return this;
    }
    async previousRound() { this.round = Math.max(0, this.round - 1); return this; }
  };
  ({ SR2Combat } = await import('../documents/index.ts'));
  IM = await import('../applications/initmode.ts');
});

beforeEach(() => { setInitiativeMode('sr2'); chat.length = 0; warnings.length = 0; setWrites = []; g.game.user = { id: 'gm1', isGM: true }; });

function combatOf(list: any[]): any {
  const c = new SR2Combat();
  for (const x of list) x.parent = c;
  c.combatants = list;
  c.setupTurns();
  c.turn = 0;
  g.game.combats = { contents: [c] };
  g.game.combat = c;
  return c;
}

/** Who acts, at what score, through `n` actions (Next Turn between them). */
async function run(c: any, n: number): Promise<string[]> {
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    out.push(`${c.combatant.id}${c.combatant.initiative}`);
    if (i < n - 1) await c.nextTurn();
  }
  return out;
}

describe('v0.99.4 the tracker order follows the initiative mode', () => {
  test('SR2 Combat Phases (the default): 27 and 12 act at 27, 17, 12, 7, 2', async () => {
    assert.equal(initiativeModeNow(), 'sr2');
    const c = combatOf([cbt('a', 27), cbt('b', 12)]);
    assert.deepEqual(c.turns.map((t: any) => t.id), ['a']);                 // the top band: only 27 acts in phases 27–18
    assert.deepEqual(await run(c, 5), ['a27', 'a17', 'b12', 'a7', 'b2']);
    assert.equal(c.pass, 2);
  });

  test('SR3 Initiative Passes: the same totals act at 27, 12 | 17, 2 | 7', async () => {
    setInitiativeMode('sr3');
    const c = combatOf([cbt('a', 27), cbt('b', 12)]);
    assert.deepEqual(c.turns.map((t: any) => t.id), ['a', 'b']);
    assert.deepEqual(await run(c, 5), ['a27', 'b12', 'a17', 'b2', 'a7']);
  });

  test('SR1: 23 and 12 act at 23, 16, 12, 9, 5, 2; a 10 acts once', async () => {
    setInitiativeMode('sr1');
    const c = combatOf([cbt('a', 23), cbt('b', 12)]);
    assert.deepEqual(await run(c, 6), ['a23', 'a16', 'b12', 'a9', 'b5', 'a2']);
    const d = combatOf([cbt('a', 10), cbt('b', 4)]);
    assert.deepEqual(await run(d, 2), ['a10', 'b4']);
    assert.deepEqual(d.turns.map((t: any) => t.id), ['a', 'b']);            // one band of 7 phases (10–4)
  });

  test('the GM switches to SR1; players see its name', async () => {
    combatOf([cbt('a', 23), cbt('b', 12)]);
    assert.equal(await IM.switchInitiativeMode('sr1'), true);
    assert.match(chat.at(-1).content, /The GM switched initiative to SR1 actions every 7 points\./);
    assert.deepEqual(IM.initiativeModeView({ mode: 'sr1', started: true, pass: 2 }), { mode: 'SR1: every 7 points, up to 4 actions', pass: '' });
  });

  test('ties go to Reaction in both modes', async () => {
    for (const m of ['sr2', 'sr3']) {
      setInitiativeMode(m);
      const c = combatOf([cbt('slow', 14, 4), cbt('quick', 14, 6)]);
      assert.deepEqual(await run(c, 4), ['quick14', 'slow14', 'quick4', 'slow4'], m);
    }
  });

  test('SR3 ties: the first pass\'s score kept on the combat decides before Reaction (a wounded combatant keeps his place); SR2 keeps the system\'s ties', async () => {
    setInitiativeMode('sr3');
    const c = combatOf([cbt('ace', 22, 4), cbt('bo', 19, 7)]);
    c.flags.firstPass = { round: 1, init: { ace: 22, bo: 19 } };
    c.combatants[0].initiative = 9; c.combatants[1].initiative = 9;   // pass 2; a wound took 3 off Ace
    c.flags.pass = 1;
    c.setupTurns();
    assert.deepEqual(c.turns.map((t: any) => t.id), ['ace', 'bo']);
    // An old Combat Turn's record doesn't count: Reaction decides.
    c.flags.firstPass = { round: 0, init: { ace: 22, bo: 19 } };
    c.setupTurns();
    assert.deepEqual(c.turns.map((t: any) => t.id), ['bo', 'ace']);
    // SR2: the system's own ties (Reaction first), the first pass not read.
    setInitiativeMode('sr2');
    c.flags.firstPass = { round: 1, init: { ace: 22, bo: 19 } };
    c.setupTurns();
    assert.deepEqual(c.turns.map((t: any) => t.id), ['bo', 'ace']);
  });

  test('the first pass\'s scores are kept when the first pass ends (for rolls the GM didn\'t make)', async () => {
    setInitiativeMode('sr3');
    const c = combatOf([cbt('a', 22), cbt('b', 12)]);
    c.turn = 1;
    await c.nextTurn();
    assert.deepEqual(c.flags.firstPass, { round: 1, init: { a: 22, b: 12 } });
  });

  test('SR2: a band where everyone is surprised is passed over; Previous Turn goes back to the scores before it', async () => {
    const c = combatOf([cbt('a', 27), cbt('b', 12)]);
    c.flags.surprise = { round: 1, ids: ['a'] };
    c.setupTurns();
    assert.deepEqual(c.turns.map((t: any) => t.id), []);                    // a loses the 27 (the top 10 phases)
    c.turn = 0;
    await c.nextTurn();
    assert.deepEqual(c.combatants.map((x: any) => x.initiative), [17, 12]);
    assert.deepEqual(c.turns.map((t: any) => t.id), ['a', 'b']);
    // End that band (7, 2 left): a band with turns follows directly.
    c.turn = 1; await c.nextTurn();
    assert.deepEqual(c.combatants.map((x: any) => x.initiative), [7, 2]);
    assert.equal(c.pass, 2);
    // Back from pass 2 to pass 1 with the kept scores.
    c.turn = 0;
    await c.previousTurn();
    assert.equal(c.pass, 1);
    assert.deepEqual(c.combatants.map((x: any) => x.initiative), [17, 12]);
  });

  test('SR2: later empty bands are passed over in one step, and Previous Turn goes back over them', async () => {
    const { RULES } = await import('../rules/index.ts');
    const was = RULES.SURPRISE.losesPasses;
    (RULES.SURPRISE as any).losesPasses = 2;
    try {
      const c = combatOf([cbt('a', 27), cbt('b', 4)]);
      c.flags.surprise = { round: 1, ids: ['a'] };
      c.setupTurns(); c.turn = 0;
      assert.deepEqual(c.turns.map((t: any) => t.id), []);
      await c.nextTurn();                                                    // 27–18 and 17–8: only a, surprised
      assert.equal(c.pass, 2);
      assert.deepEqual(c.combatants.map((x: any) => x.initiative), [7, 4]);
      assert.deepEqual(c.turns.map((t: any) => t.id), ['a', 'b']);
      assert.deepEqual(c.flags.passBefore, { round: 1, pass: 0, to: 2, init: { a: 27, b: 4 } });
      await c.previousTurn();
      assert.equal(c.pass, 0);
      assert.deepEqual(c.combatants.map((x: any) => x.initiative), [27, 4]);
    } finally { (RULES.SURPRISE as any).losesPasses = was; }
  });
});

describe('v0.99.4 the GM switches the mode', () => {
  test('mid-combat: the order is rebuilt from the current totals (no re-roll), the acting combatant keeps acting, a note goes to everyone', async () => {
    const c = combatOf([cbt('a', 27), cbt('b', 12)]);
    await c.nextTurn();                                                      // SR2 band 2: a at 17, b at 12
    assert.deepEqual(c.turns.map((t: any) => t.id), ['a', 'b']);
    c.turn = 1;                                                              // b is acting
    await c.nextTurn();                                                      // a 7, b 2
    assert.deepEqual(c.turns.map((t: any) => `${t.id}${t.initiative}`), ['a7', 'b2']);
    assert.equal(await IM.switchInitiativeMode('sr3'), true);
    assert.equal(setWrites.length, 1);
    assert.deepEqual(setWrites[0]!.slice(1), ['initiativeMode', 'sr3']);
    assert.equal(initiativeModeNow(), 'sr3');
    assert.deepEqual(c.combatants.map((x: any) => x.initiative), [7, 2]);  // nothing re-rolled
    assert.equal(c.combatant.id, 'a');
    assert.equal(chat.length, 1);
    assert.match(chat[0].content, /The GM switched initiative to SR3 Initiative Passes\./);
    // Back to SR2 with b acting: b stays the acting one when it still acts in the band.
    setWrites = [];
    const d = combatOf([cbt('a', 15), cbt('b', 12)]);
    d.turn = 1;
    assert.equal(d.combatant.id, 'b');
    assert.equal(await IM.switchInitiativeMode('sr2'), true);
    assert.deepEqual(d.turns.map((t: any) => t.id), ['a', 'b']);            // 15 and 12 are both in the 15–6 band
    assert.equal(d.combatant.id, 'b');
    // Unchanged: nothing written, no note.
    chat.length = 0;
    assert.equal(await IM.switchInitiativeMode('sr2'), false);
    assert.equal(chat.length, 0);
  });

  test('a player can\'t switch it', async () => {
    g.game.user = { id: 'p1', isGM: false };
    combatOf([cbt('a', 27), cbt('b', 12)]);
    assert.equal(await IM.switchInitiativeMode('sr3'), false);
    assert.deepEqual(setWrites, []);
    assert.equal(initiativeModeNow(), 'sr2');
    assert.equal(chat.length, 0);
    assert.deepEqual(warnings, ['Only the GM can change how initiative is ordered.']);
  });
});

describe('v0.99.4 the tracker header strip', () => {
  const tracker = () => { const root = new FakeEl('section'); const head = new FakeEl('header'); head.className = 'combat-tracker-header'; root.appendChild(head); return { root, head }; };
  before(() => { g.document = { createElement: (t: string) => new FakeEl(t) }; });

  test('the GM gets a select with both modes, the current one selected; changing it switches', async () => {
    const c = combatOf([cbt('a', 27), cbt('b', 12)]);
    const { root, head } = tracker();
    IM.decorateInitiativeMode(root);
    const strip = head.querySelector('.sr2e-init-mode')!;
    assert.ok(strip);
    const sel = strip.querySelector('select')!;
    assert.deepEqual(sel.children.map((o) => [o.value, o.textContent, o.selected]), [['sr2', 'SR2: Combat Phases', true], ['sr3', 'SR3: Initiative Passes', false], ['sr1', 'SR1: every 7 points, up to 4 actions', false]]);
    assert.equal(strip.querySelector('.sr2e-init-pass'), null);             // SR2: no pass shown
    // Built once per render (a second render replaces it).
    IM.decorateInitiativeMode(root);
    assert.equal(head.children.filter((x) => x.className.includes('sr2e-init-mode')).length, 1);
    const again = head.querySelector('select')!;
    again.value = 'sr3';
    for (const f of again.listeners['change'] ?? []) await f({ stopPropagation() {} });
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(initiativeModeNow(), 'sr3');
    assert.equal(c.turns.length, 2);
  });

  test('a player sees which mode is in use and, under SR3, the pass; no select', () => {
    g.game.user = { id: 'p1', isGM: false };
    setInitiativeMode('sr3');
    const c = combatOf([cbt('a', 17), cbt('b', 2)]);
    c.flags.pass = 1;
    const { root, head } = tracker();
    IM.decorateInitiativeMode(root);
    const strip = head.querySelector('.sr2e-init-mode')!;
    assert.equal(strip.querySelector('select'), null);
    assert.equal(strip.querySelector('.sr2e-init-name')!.textContent, 'SR3: Initiative Passes');
    assert.equal(strip.querySelector('.sr2e-init-pass')!.textContent, 'Pass 2');
    setInitiativeMode('sr2');
    IM.decorateInitiativeMode(root);
    assert.equal(head.querySelector('.sr2e-init-name')!.textContent, 'SR2: Combat Phases');
    assert.equal(head.querySelector('.sr2e-init-pass'), null);
  });
});

describe('v0.99.4 the one-time initiative notice for existing worlds', () => {
  test('an existing world (stored < 0.99.4) gets one whispered card to the GMs; a new world and a later one get none', async () => {
    const mig = await import('../migrations.ts');
    const { readFileSync } = await import('node:fs');
    g.game.users = Object.assign([{ id: 'gm1', isGM: true }, { id: 'p1', isGM: false }, { id: 'gm2', isGM: true }], { activeGM: { id: 'gm1', isSelf: true } });
    // The step is pending only below 0.99.4, so it runs (and posts) once: the version is stored after it.
    assert.ok(mig.pendingMigrations('0.99.3').includes('0.99.4'));
    assert.ok(!mig.pendingMigrations('0.99.4').includes('0.99.4'));
    assert.equal(await mig.notifyInitiative994(''), '');                      // a new world: nothing stored yet
    assert.equal(await mig.notifyInitiative994('0.99.4'), '');
    assert.equal(chat.length, 0);
    const html = await mig.notifyInitiative994('0.98.2');
    assert.equal(chat.length, 1);
    assert.deepEqual(chat[0].whisper, ['gm1', 'gm2']);
    assert.match(html, /Initiative now follows the SR2 book: Combat Phases count down/);
    assert.match(html, /Core pp\. 79–80/);
    assert.match(html, /SR3: Initiative Passes/);
    // The runner hands each step the version stored before this load's steps ran.
    assert.match(readFileSync('src/module/migrations.ts', 'utf8'), /await m\.run\(\{ stored \}\);/);
  });
});

describe('v0.99.4 review fixes', () => {
  test('1. band members are fixed when the band begins: a score that drops after acting, a late roll above the top', async () => {
    const c = combatOf([cbt('a', 27), cbt('b', 20), cbt('cc', 18)]);
    assert.deepEqual(c.turns.map((t: any) => t.id), ['a', 'b', 'cc']);        // phases 27–18
    await c.nextTurn();                                                         // a done; the band is recorded
    assert.deepEqual(Object.keys(c.flags.band.start).sort(), ['a', 'b', 'cc']);
    assert.equal(c.combatant.id, 'b');
    await c.updateEmbeddedDocuments('Combatant', [{ _id: 'b', initiative: 16 }]);  // b pays 4 for something on its turn
    assert.deepEqual(c.turns.map((t: any) => t.id), ['a', 'b', 'cc']);        // still in the band, in its place
    await c.nextTurn();
    assert.equal(c.combatant.id, 'cc');
    c.combatants.push(cbt('late', 30)); c.setupTurns();                         // rolled late, above the top
    assert.deepEqual(c.turns.map((t: any) => t.id), ['a', 'b', 'cc', 'late']);  // after those who have had their turn
    assert.equal(c.combatant.id, 'cc');
    await c.nextTurn();
    assert.equal(c.combatant.id, 'late');
    await c.nextTurn();                                                         // the band ends
    const by = Object.fromEntries(c.combatants.map((x: any) => [x.id, x.initiative]));
    assert.deepEqual(by, { a: 17, b: 6, cc: 8, late: 20 });                     // b acts next at 6, not again at 16
  });

  test('2. surprise is each combatant\'s first action: a surprised 12 under a 27 loses its 12; the surprise turn is the first action', async () => {
    const c = combatOf([cbt('a', 27), cbt('s', 12)]);
    c.flags.surprise = { round: 1, ids: ['s'] };
    c.setupTurns(); c.turn = 0;
    await c.nextTurn();                                                         // band 27–18: a
    assert.deepEqual(c.turns.map((t: any) => t.id), ['a']);                    // 17–8: s at 12 is surprised (its first action)
    assert.deepEqual(c.surprisedNow(), ['s']);
    await c.nextTurn();
    assert.deepEqual(c.combatants.map((x: any) => x.initiative), [7, 2]);     // s lost the 12
    assert.deepEqual(c.surprisedNow(), []);                                    // its second action is its own
    assert.equal(c.actionIndexOf(c.combatants[1]), 1);
    // A first band nobody may act in is passed over at once (after the Surprise test, at a new Combat Turn).
    const d = combatOf([cbt('x', 27), cbt('y', 12)]);
    d.flags.surprise = { round: 1, ids: ['x'] };
    d.setupTurns();
    await d.skipEmptyBands();
    assert.equal(d.pass, 1);
    assert.deepEqual(d.turns.map((t: any) => t.id), ['x', 'y']);
  });

  test('3. full defense under SR2 lasts until the defender\'s own next action, not the next band', async () => {
    const { SR2Actor } = await import('../documents/index.ts');
    const c = combatOf([cbt('a', 27), cbt('b', 5)]);
    const me = c.combatants[1];
    const fake = { getFlag: (_s: string, k: string) => (k === 'fullDefense' ? { combatId: 'cmb1', round: 1, pass: 0, next: 5 } : undefined), myCombatant: () => me };
    const up = () => SR2Actor.prototype.fullDefenseUp.call(fake);
    assert.equal(up(), true);                                                   // band 0, a at 27
    await c.nextTurn();                                                         // band 1: a at 17
    assert.equal(c.pass, 1);
    assert.equal(up(), true);                                                   // (the pass rule would have ended it here)
    await c.nextTurn();                                                         // band 2: a at 7, then b at 5
    assert.equal(c.combatant.id, 'a');
    assert.equal(up(), true);
    await c.nextTurn();
    assert.equal(c.combatant.id, 'b');
    assert.equal(up(), false);                                                  // b's own action: over
  });

  test('4. Previous Turn without kept scores gives the step back only to the band under SR2', async () => {
    const c = combatOf([cbt('a', 17), cbt('b', 2)]);
    c.flags.pass = 1; c.setupTurns(); c.turn = 0;
    await c.previousTurn();
    assert.deepEqual(c.combatants.map((x: any) => x.initiative), [27, 2]);    // b (not in the band) stays
  });

  test('5. SR1: a late roller\'s first-pass score is kept at any band\'s end (it keeps its actions)', async () => {
    setInitiativeMode('sr1');
    const c = combatOf([cbt('a', 30), cbt('late', 23)]);
    c.flags.pass = 1;                                                           // rolled after the first band
    c.flags.firstPass = { round: 1, init: { a: 30 } };
    c.combatants[0].initiative = 23; c.setupTurns(); c.turn = c.turns.length - 1;
    await c.nextTurn();
    assert.equal(c.flags.firstPass.init.late, 23);
    assert.equal(c.firstPassScore(c.combatants[1]), 23);
    assert.deepEqual(c.combatants.map((x: any) => x.initiative), [16, 16]);   // late: 23 → 16, three more to come
  });

  test('6. under SR2/SR1 no "Pass N" when nobody is acting', async () => {
    const { passBanner } = await import('../rules/gmdash.ts');
    assert.equal(passBanner({ started: true, round: 2, pass: 3, phase: null, noPass: true })!.title, 'Combat Turn 2');
    assert.equal(passBanner({ started: true, round: 2, pass: 3, phase: 17, noPass: true })!.title, 'Combat Turn 2 · Phase 17');
    assert.equal(passBanner({ started: true, round: 2, pass: 3 })!.title, 'Combat Turn 2 · Pass 3');
  });

  test('7. the GM notice says SR3 orders turns as before, with SR3 ties', async () => {
    const mig = await import('../migrations.ts');
    assert.match(mig.initiativeNotice994Html('0.98.0'), /it orders turns as before; ties now follow SR3(&#39;|')s rules\./);
  });

  test('8. suppression under SR2 counts phase numbers (10 phases), not turns', async () => {
    const R95 = await import('../rules/fire95.ts');
    const at = { combatId: 'c', round: 1, pass: 0, turn: 0, phase: 18 };
    assert.equal(R95.phasesSince(at, { combatId: 'c', round: 1, pass: 1, turn: 1, phase: 9, top: 27 }, 3), 9);
    assert.equal(R95.fofActive(at, { combatId: 'c', round: 1, pass: 1, turn: 1, phase: 9 }, 3), true);
    assert.equal(R95.fofActive(at, { combatId: 'c', round: 1, pass: 1, turn: 2, phase: 8 }, 3), false);
    assert.equal(R95.phasesSince({ ...at, phase: 4 }, { combatId: 'c', round: 2, pass: 0, turn: 0, phase: 20, top: 25 }, 3), 4 + 5);
    // Without phases (SR3): the turn count, as before.
    assert.equal(R95.phasesSince({ combatId: 'c', round: 1, pass: 0, turn: 1 }, { combatId: 'c', round: 1, pass: 0, turn: 3 }, 4), 2);
  });

  test('9. the migration step\'s label is translated', async () => {
    const { readFileSync } = await import('node:fs');
    assert.match(readFileSync('src/module/migrations.ts', 'utf8'), /version: "0\.99\.4", get label\(\) \{ return tx\('SR2E\.Card\.Migrations\.initiative994Label'\); \}/);
  });

  test('re-review 1. a tie: after the first of two at 15 acts and drops, it doesn\'t come round again', async () => {
    const c = combatOf([cbt('a', 15, 6), cbt('b', 15, 4)]);
    assert.deepEqual(c.turns.map((t: any) => t.id), ['a', 'b']);
    await c.nextTurn();                                                         // a done, b's turn
    await c.updateEmbeddedDocuments('Combatant', [{ _id: 'a', initiative: 10 }]);  // a pays 5 out of turn
    assert.deepEqual(c.turns.map((t: any) => t.id), ['a', 'b']);
    assert.equal(c.combatant.id, 'b');
    assert.deepEqual(c.flags.band.acted, ['a']);
  });

  test('re-review 2. a score paid down before its action moves down (the phases keep counting down)', async () => {
    const c = combatOf([cbt('f', 18), cbt('d', 15), cbt('e', 12)]);
    assert.deepEqual(c.turns.map((t: any) => t.id), ['f', 'd', 'e']);
    await c.updateEmbeddedDocuments('Combatant', [{ _id: 'd', initiative: 10 }]);  // d pays 5 while f acts
    assert.deepEqual(c.turns.map((t: any) => t.id), ['f', 'e', 'd']);
    await c.nextTurn();
    assert.equal(c.combatant.id, 'e');
    await c.nextTurn();
    assert.equal(c.combatant.id, 'd');
    assert.equal(c.combatant.initiative, 10);
  });

  test('re-review 3. a band is recorded when initiative is rolled into a started combat (GM)', async () => {
    const c = combatOf([cbt('a', null), cbt('b', null)]);
    c.rolls = { a: 22, b: 9 };
    await c.rollInitiative(['a', 'b']);
    assert.deepEqual(c.flags.band.start, { a: 22 });
    assert.equal(c.flags.band.floor, 12);
    assert.equal(c.flags.band.begun, false);
    // A later roll before anyone has acted records the band again.
    c.combatants.push(cbt('p', null)); c.rolls.p = 30;
    await c.rollInitiative(['p']);
    assert.deepEqual(c.flags.band.start, { p: 30, a: 22 });
    assert.equal(c.flags.band.floor, 20);
  });

  test('third review 2. a late roll above the top before anyone acted: the turn goes to it (not counted as acted)', async () => {
    const c = combatOf([cbt('a', null), cbt('b', null)]);
    c.rolls = { a: 20, b: 9 };
    await c.rollInitiative(['a', 'b']);
    assert.equal(c.combatant.id, 'a');
    c.combatants.push(cbt('p', null)); c.rolls.p = 30;
    await c.rollInitiative(['p']);                                              // Foundry would move the turn to keep a
    assert.equal(c.turn, 0);
    assert.equal(c.combatant.id, 'p');
    assert.deepEqual(c.flags.band.acted, []);
    await c.nextTurn();                                                         // p acts first, then the band ends (20 is below 30 − 10)
    assert.deepEqual(c.combatants.map((x: any) => [x.id, x.initiative]), [['a', 20], ['b', 9], ['p', 20]]);
    assert.equal(c.flags.taken.n.p, 1);
    assert.equal(c.flags.taken.n.a ?? 0, 0);
  });

  test('third review 1. the order comes from the band flag alone (a reload, the GM\'s own client)', async () => {
    const c = combatOf([cbt('a', 27), cbt('b', 20), cbt('cc', 18)]);
    await c.nextTurn();                                                         // a done; b's turn
    assert.deepEqual([c.flags.band.acted, c.flags.band.current, c.flags.band.begun], [['a'], 'b', true]);
    await c.updateEmbeddedDocuments('Combatant', [{ _id: 'b', initiative: 15 }]);  // b pays 5 on its own turn
    assert.equal(c.combatant.id, 'b');
    // A client that loads now: same combatants, flags and turn, no list of its own.
    const fresh = new SR2Combat();
    fresh.combatants = c.combatants; fresh.flags = c.flags; fresh.turn = c.turn; fresh.round = 1;
    fresh.setupTurns();
    assert.deepEqual(fresh.turns.map((t: any) => t.id), ['a', 'b', 'cc']);
    assert.equal(fresh.combatant.id, 'b');
    // A flag change rebuilds the list (Foundry doesn't when only flags change).
    fresh.turns = [];
    fresh._onUpdate({ flags: { shadowrun2e_unified: { band: c.flags.band } } }, {}, 'gm1');
    assert.deepEqual(fresh.turns.map((t: any) => t.id), ['a', 'b', 'cc']);
  });

  test('third review 1b. a player\'s Next under SR2 goes to the GM (who writes the band with the turn)', async () => {
    const c = combatOf([cbt('a', 27), cbt('b', 20)]);
    g.game.user = { id: 'p1', isGM: false };
    const socket = await import('../applications/socket.ts');
    let asked = '';
    const orig = (socket as any).requestGm;
    // The relay is the system's (requestGm); here only that it is asked, and nothing moves on the player's client.
    g.game.socket = { emit: (_n: string, m: any) => { asked = m?.op ?? ''; }, on: () => {} };
    g.foundry.utils.randomID = () => 'r1';
    g.game.users = Object.assign([{ id: 'gm1', isGM: true }, { id: 'p1', isGM: false }], { activeGM: { id: 'gm1', isSelf: false } });
    const p = c.nextTurn();
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(asked, 'nextTurn');
    assert.equal(c.turn, 0);
    await socket.handleSocket({ type: 'reply', id: 'r1', to: 'p1', ok: true } as any, 'gm1');
    await p;
    void orig;
    g.game.users = Object.assign([{ id: 'gm1', isGM: true }], { activeGM: { id: 'gm1', isSelf: true } });
    delete g.game.socket;
  });

  test('third review 3. band writes are serialized and merged', async () => {
    const c = combatOf([cbt('a', 27), cbt('b', 20), cbt('cc', 18)]);
    await Promise.all([c.nextTurn(), c.rebuildBand()]);
    assert.deepEqual(c.flags.band.acted, ['a']);
    assert.equal(c.flags.band.current, 'b');
  });

  test('third review 4. a real "no action left" full defense holds; a forged one with actions left does not', async () => {
    setInitiativeMode('sr1');
    const { SR2Actor } = await import('../documents/index.ts');
    const c = combatOf([cbt('a', 13), cbt('one', 10)]);
    c.flags.firstPass = { round: 1, init: { a: 27, one: 10 } };
    c.flags.pass = 2; c.setupTurns(); c.turn = 0;                               // the third band: a at 13, then one at 10
    const one = c.combatants[1];
    const fake = { getFlag: (_s: string, k: string) => (k === 'fullDefense' ? { combatId: 'cmb1', round: 1, pass: 0, next: null } : undefined), myCombatant: () => one };
    assert.equal(SR2Actor.prototype.fullDefenseUp.call(fake), false);           // 'one' still has its action at 10: forged, the pass rule ends it
    c.turn = 1; c.setupTurns();
    assert.equal(c.combatant.id, 'one');
    assert.equal(SR2Actor.prototype.fullDefenseUp.call(fake), true);            // its only action is now: nothing after
  });

  test('third review 5. Previous Round brings back that Combat Turn\'s actions taken', async () => {
    const c = combatOf([cbt('a', 7), cbt('b', 2)]);
    c.round = 3;
    c.flags.lastPass = { round: 2, pass: 2, init: { a: 4, b: -1 }, taken: { a: 3, b: 2 } };
    await c.previousRound();
    assert.equal(c.round, 2);
    assert.equal(c.takenOf(c.combatants[0]), 3);
    assert.equal(c.takenOf(c.combatants[1]), 2);
  });

  test('re-review 5. a surprised combatant who pays initiative before its first action is still surprised', async () => {
    const c = combatOf([cbt('a', 27), cbt('s', 25)]);
    c.flags.surprise = { round: 1, ids: ['s'] };
    c.flags.firstPass = { round: 1, init: { a: 27, s: 25 } };
    await c.updateEmbeddedDocuments('Combatant', [{ _id: 's', initiative: 13 }]);   // paid 12 before acting
    assert.equal(c.actionIndexOf(c.combatants[1]), 0);
    assert.deepEqual(c.surprisedNow(), ['s']);
  });

  test('re-review 6. switching SR2 → SR1 mid-band records the band under SR1\'s floor', async () => {
    const c = combatOf([cbt('a', 20), cbt('b', 12)]);
    await c.nextTurn();                                                         // a done; band recorded (floor 10)
    assert.equal(c.flags.band.floor, 10);
    assert.equal(await IM.switchInitiativeMode('sr1'), true);
    assert.equal(c.flags.band.floor, 13);
    assert.deepEqual(c.flags.band.acted, ['a']);
  });

  test('re-review 7/8. suppression ignores an unrolled actor; a forged full-defense next is not believed', async () => {
    const { readFileSync } = await import('node:fs');
    assert.match(readFileSync('src/module/applications/fire95.ts', 'utf8'), /raw === null \|\| raw === undefined \? NaN/);
    const { SR2Actor } = await import('../documents/index.ts');
    const c = combatOf([cbt('a', 27), cbt('b', 5)]);
    const me = c.combatants[1];
    const fake = (next: unknown) => ({ getFlag: (_s: string, k: string) => (k === 'fullDefense' ? { combatId: 'cmb1', round: 1, pass: 0, next } : undefined), myCombatant: () => me });
    await c.nextTurn(); await c.nextTurn();                                     // band 3: a at 7
    // Pass rule for a forged null or an out-of-range number: declared in pass 0, now pass 2: over.
    assert.equal(SR2Actor.prototype.fullDefenseUp.call(fake(null)), false);
    assert.equal(SR2Actor.prototype.fullDefenseUp.call(fake(-99)), false);
    assert.equal(SR2Actor.prototype.fullDefenseUp.call(fake(5)), true);
  });

  test('live 1. SR3 and SR1 sort with the sort called unbound (as Foundry does); switching to SR3 posts its note', async () => {
    for (const m of ['sr3', 'sr1']) {
      setInitiativeMode(m);
      const c = combatOf([cbt('a', 14, 4), cbt('b', 14, 6), cbt('cc', 20)]);
      assert.deepEqual(c.turns.map((t: any) => t.id), m === 'sr3' ? ['cc', 'b', 'a'] : ['cc', 'b', 'a'], m);
      assert.equal(SR2Combat.prototype._sortCombatants.call(undefined, c.combatants[0], c.combatants[1]) > 0, true);
    }
    setInitiativeMode('sr2');
    const c = combatOf([cbt('a', 27), cbt('b', 12)]);
    assert.equal(await IM.switchInitiativeMode('sr3'), true);
    assert.match(chat.at(-1).content, /SR3 Initiative Passes/);
    c.turn = 1;
    await c.nextTurn();                                                         // the end of Pass 1 under SR3
    assert.equal(c.pass, 1);
    assert.deepEqual(c.turns.map((t: any) => `${t.id}${t.initiative}`), ['a17', 'b2']);
  });

  test('live 2. no #private members on the combat (Foundry copies documents); a copy without the constructor still works', async () => {
    const { readFileSync } = await import('node:fs');
    const src = readFileSync('src/module/documents/index.ts', 'utf8');
    const a = src.indexOf('export class SR2Combat extends Combat');
    const body = src.slice(a, src.indexOf('\n}\n', a));
    assert.deepEqual([...new Set(body.match(/(?<![\w'"`])#(?!awaitTicks)[A-Za-z_]\w*/g) ?? [])].filter((x) => !body.includes(`SR2Actor.${x}`)), []);
    const copy: any = Object.assign(Object.create(SR2Combat.prototype), { combatants: [cbt('a', 27), cbt('b', 12)], flags: {}, round: 1, turn: 0, started: true, id: 'cmb2', turns: [] });
    copy.setupTurns();
    assert.deepEqual(copy.turns.map((t: any) => t.id), ['a']);
    await copy.nextTurn();
    assert.deepEqual(copy.combatants.map((x: any) => x.initiative), [17, 12]);
  });

  test('live 3. after the Surprise test the turn goes to the first who may act (not whoever was current)', async () => {
    const c = combatOf([cbt('mongoose', 18), cbt('rivet', 15)]);
    c.turn = 1;                                                                 // the GM had moved to Rivet... and back: Mongoose current
    c.turn = 0;
    await c._sr2eWriteBand(() => ({ round: 1, pass: 0, floor: 8, start: { mongoose: 18, rivet: 15 }, acted: [], current: 'mongoose', begun: true }));
    // The surprise turn (order mode): initiative = successes + 1; Rivet 3 successes, Mongoose 2.
    await c.updateEmbeddedDocuments('Combatant', [{ _id: 'mongoose', initiative: 3 }, { _id: 'rivet', initiative: 4 }]);
    assert.equal(c.combatant.id, 'mongoose');                                   // pinned as current before the fix
    await c.afterSurprise();
    assert.equal(c.combatant.id, 'rivet');
    assert.equal(c.flags.band.current, 'rivet');
  });

  test('live 4. defendNewest with no actor warns instead of throwing', async () => {
    const { readFileSync } = await import('node:fs');
    const src = readFileSync('src/module/sr2e-system.ts', 'utf8');
    assert.match(src, /defendNewest: \(actor\?: any\) => \{/);
    assert.match(src, /if \(!who\?\.uuid\) \{ ui\.notifications\?\.warn\?\.\(tx\('SR2E\.Notify\.Api\.defendWho'\)\); return false; \}/);
  });

  test('live 5. a current combatant whose score drops on his own turn keeps it, and gets no second action in the band', async () => {
    const c = combatOf([cbt('sparrow', 27), cbt('snake', 20)]);
    await c._sr2eWriteBand(() => ({ round: 1, pass: 0, floor: 17, start: { sparrow: 27, snake: 20 }, acted: [], current: 'sparrow', begun: true }));
    await c.updateEmbeddedDocuments('Combatant', [{ _id: 'sparrow', initiative: 19 }]);
    assert.deepEqual(c.turns.map((t: any) => t.id), ['sparrow', 'snake']);
    assert.equal(c.combatant.id, 'sparrow');
    const seen: string[] = [];
    for (let i = 0; i < 4; i++) { seen.push(`${c.combatant.id}${c.combatant.initiative}@${c.pass}`); if (i < 3) await c.nextTurn(); }
    assert.deepEqual(seen, ['sparrow19@0', 'snake20@0', 'snake10@1', 'sparrow9@1']);
  });
});

describe('v0.99.4 live-test fixes (surprise before the start, no stale banner)', () => {
  test('a Surprise test rolled before Start Combat (round 0) counts for Combat Turn 1', () => {
    assert.equal(SR2Combat.surpriseRound(0), 1);
    assert.equal(SR2Combat.surpriseRound(undefined), 1);
    assert.equal(SR2Combat.surpriseRound(1), 1);
    assert.equal(SR2Combat.surpriseRound(3), 3);
  });
  test('starting a combat with a surprise flag sets the first turn (bound super call)', async () => {
    const { readFileSync } = await import('node:fs');
    const src = readFileSync(new URL('../documents/index.ts', import.meta.url), 'utf8');
    assert.match(src, /async startCombat\(\)[\s\S]{0,200}super\.startCombat as \(\) => Promise<any>\)\.call\(this\)[\s\S]{0,200}afterSurprise\(\)/);
    assert.doesNotMatch(src, /\(super\.startCombat as any\)\(\)/);
  });
  test('the tracker drops the pass banner when there is no combat', async () => {
    const { readFileSync } = await import('node:fs');
    const src = readFileSync(new URL('../applications/tokens.ts', import.meta.url), 'utf8');
    assert.match(src, /if \(html && !combat\) html\.querySelectorAll\('\.sr2e-pass-banner'\)\.forEach\(\(el\) => el\.remove\(\)\);/);
  });
});
