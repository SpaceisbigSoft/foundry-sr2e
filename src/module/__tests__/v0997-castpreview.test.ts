/**
 * v0.99.7: the Cast dialog's TN preview (SR2Actor.spellPreview) matches the TN the cast rolls against (29 Nov 2026
 * live check: a Manabolt by a caster without Sorcery previewed TN 4 but rolled with the +8 defaulting row). The stubs
 * are a copy of v0923-sorcery.test.ts's.
 */
import { test, describe, before, beforeEach } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { RULES } from '../rules/index.ts';

const g = globalThis as any;
const faces: number[] = [];
const chat: any[] = [];
const warnings: string[] = [];
const infos: string[] = [];
const uuidRegistry = new Map<string, any>();
const created: any[] = [];
const hooks = new Map<string, Array<(...a: any[]) => any>>();
let settings: Record<string, unknown> = {};
let mid = 0;

class StubRoll {
  formula: string;
  dice: any[] = [];
  total = 0;
  constructor(formula: string) { this.formula = formula; }
  async evaluate() {
    const m = /^(\d+)d6(?:\s*\+\s*(\d+))?$/.exec(this.formula);
    if (!m) throw new Error(`unexpected formula ${this.formula}`);
    const n = Number(m[1]);
    const results = Array.from({ length: n }, () => {
      const f = faces.shift();
      if (f === undefined) throw new Error('out of scripted faces');
      return { result: f };
    });
    this.dice = [{ results }];
    this.total = results.reduce((a, r) => a + r.result, 0) + Number(m[2] ?? 0);
    return this;
  }
}

function setPath(obj: any, path: string, value: unknown) {
  const parts = path.split('.');
  let o = obj;
  for (const p of parts.slice(0, -1)) o = (o[p] ??= {});
  const last = parts[parts.length - 1] as string;
  if (last.startsWith('-=')) delete o[last.slice(2)]; else o[last] = value;
}
function flatten(o: any, pre = '', out: Record<string, unknown> = {}) {
  for (const [k, v] of Object.entries(o ?? {})) {
    if (v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length) flatten(v, `${pre}${k}.`, out); else out[`${pre}${k}`] = v;
  }
  return out;
}

let CharacterDataModel: any, SR2Actor: any;

const GM = () => ({ id: 'gm1', name: 'GM', isGM: true, can: () => true });

/** A chat message as Foundry gives it back: an id and getFlag. */
const asMessage = (d: any) => ({ id: `m${++mid}`, timestamp: mid, ...d, getFlag(s: string, k: string) { return this.flags?.[s]?.[k]; }, async setFlag(s: string, k: string, v: any) { ((this.flags ??= {})[s] ??= {})[k] = v; } });

before(async () => {
  // As in glue.test.ts and v072.test.ts: rules that add steps or prompts are off unless a test turns them on.
  (RULES.DISASTERS as any).prompt = false;
  (RULES.MAGIC_V39.ritualStages as any).enabled = false;
  (RULES.MAGIC_V39.sites as any).enforce = 'off';
  (RULES.MAGIC_V39.domains as any).enforce = 'off';
  (RULES.MAGIC_V56.learning as any).enabled = false;
  (RULES.WAITING as any).enabled = false;
  g.foundry = {
    abstract: { TypeDataModel: class {} },
    data: { fields: new Proxy({}, { get: () => class { constructor(..._a: any[]) {} } }) },
    utils: {
      randomID: () => Math.random().toString(36).slice(2, 12), deepClone: (o: any) => JSON.parse(JSON.stringify(o)), flattenObject: flatten,
      getProperty: (o: any, p: string) => p.split('.').reduce((x: any, k: string) => x?.[k], o),
      setProperty: (o: any, p: string, v: unknown) => { setPath(o, p, v); return true; },
    },
    applications: { api: { DialogV2: { confirm: async () => false, prompt: async () => null, wait: async () => null } } },
  };
  g.Roll = StubRoll;
  g.ChatMessage = { create: async (d: any) => { const m = asMessage(d); chat.push(m); return m; }, getSpeaker: () => ({}) };
  g.Hooks = { on: (h: string, fn: any) => { if (!hooks.has(h)) hooks.set(h, []); hooks.get(h)!.push(fn); }, once: () => {}, callAll: () => {} };
  g.game = {
    i18n: { localize: (k: string) => k }, user: GM(), users: Object.assign([GM()], { activeGM: { id: 'gm1', isSelf: true } }),
    time: { worldTime: 0 }, settings: { get: (_s: string, k: string) => settings[k], set: async () => {}, register: () => {} },
    actors: [], messages: { contents: [] },
  };
  g.fromUuidSync = (u: string) => uuidRegistry.get(u) ?? null;
  g.fromUuid = async (u: string) => uuidRegistry.get(u) ?? null;
  g.ui = { notifications: { warn: (m: string) => { warnings.push(m); }, info: (m: string) => { infos.push(m); }, error: () => {} } };
  g.Actor = class {
    items: any[] = []; system: any; flags: any = {}; isOwner = true; ownership: any = { default: 0 };
    getFlag(scope: string, key: string) { return this.flags[scope]?.[key]; }
    async setFlag(scope: string, key: string, v: any) { (this.flags[scope] ??= {})[key] = v; }
    async unsetFlag(scope: string, key: string) { if (this.flags[scope]) delete this.flags[scope][key]; }
    async update(d: any) { for (const [k, v] of Object.entries(d)) setPath(this, k, v); this.system.parent ??= this; this.system.prepareDerivedData?.(); }
    async createEmbeddedDocuments(_t: string, docs: any[]) { let n = this.items.length; const made = docs.map((d) => ({ id: `i${n++}`, ...d, system: { ...d.system } })); this.items.push(...made); this.system.prepareDerivedData?.(); return made; }
    async updateEmbeddedDocuments(_t: string, ups: any[]) { for (const u of ups) { const it = this.items.find((i) => i.id === u._id); if (it) Object.assign(it.system, u.system); } this.system.prepareDerivedData?.(); }
  };
  (g.Actor as any).implementation = { create: async (d: any) => { created.push(d); return { uuid: `Actor.made${created.length}`, ...d }; } };
  g.Item = class {};
  g.Combatant = class { actor: any; };
  g.Combat = class { combatants: any[] = []; flags: any = {}; getFlag(_s: string, k: string) { return this.flags[k]; } async setFlag(_s: string, k: string, v: any) { this.flags[k] = v; } };
  ({ CharacterDataModel } = await import('../models/index.ts'));
  ({ SR2Actor } = await import('../documents/index.ts'));
  g.CONFIG = { Actor: { documentClass: SR2Actor } };
});

beforeEach(() => {
  faces.length = 0; chat.length = 0; warnings.length = 0; infos.length = 0; created.length = 0; settings = {};
  hooks.clear();
  g.game.user = GM();
  g.game.users = Object.assign([GM()], { activeGM: { id: 'gm1', isSelf: true } });
  g.game.time = { worldTime: 0 };
  g.game.actors = [];
  g.game.messages = { contents: [] };
  delete g.game.combat;
  delete g.game.combats;
  delete g.game.scenes;
});

const A = { body: 4, quickness: 5, strength: 4, charisma: 4, intelligence: 5, willpower: 5 };
const withGet = (list: any[]) => Object.assign(list, { get(id: string) { return list.find((i: any) => i.id === id); } });
let n = 0;

/** A character (or NPC) on the real data model, registered for fromUuid. */
function who(extra: any = {}, items: any[] = [], attrs: Record<string, number> = A): any {
  const sys = Object.create(CharacterDataModel.prototype);
  sys.attributes = Object.fromEntries(Object.entries(attrs).map(([k, v]) => [k, { base: v, mod: 0 }]));
  const { name, type, flags, ...rest } = extra;
  Object.assign(sys, {
    essence: 6, magic: 0, reactionBonus: 0, initiativeDiceBonus: 0, karma: { pool: 0, poolSpent: 0, good: 30, career: 30 }, metamagic: {}, initiateGrade: 0,
    nuyen: 0, sustaining: [], drugs: [], geasa: [], ledger: [], recovering: [], diseases: [], care: { stabilised: false, dyingSince: -1 }, contacts: [],
    addictions: [], anchored: [], qualities: [], lifestyle: { level: 'low', paidUntil: -1, outright: false }, training: [], metatype: 'human', racialModifiers: true,
    poolSpent: { combat: 0, spell: 0, hacking: 0, control: 0 }, monitor: { physical: 0, stun: 0 }, rigging: { vehicleUuid: '', jumpedIn: false, subscribed: [] }, ...rest,
  });
  const a = new SR2Actor();
  a.system = sys;
  a.name = name ?? 'Runner'; a.type = type ?? 'character';
  a.uuid = `Actor.v0997-${++n}`; a.id = `id${n}`;
  if (flags) a.flags = flags;
  a.items = withGet(items.map((it) => ({ ...it, system: { ...it.system }, parent: a, toObject() { return JSON.parse(JSON.stringify({ name: this.name, type: this.type, system: this.system, _id: this.id })); },
    async update(d: any) { for (const [k, v] of Object.entries(d)) setPath(this, k, v); a.system.prepareDerivedData(); } })));
  a.statuses = new Set<string>();
  a.system.parent = a; a.system.prepareDerivedData();
  uuidRegistry.set(a.uuid, a);
  return a;
}
const skill = (id: string, name: string, rating: number, attribute = 'quickness', more: any = {}) => ({ id, type: 'skill', name, system: { rating, attribute, kind: 'active', specialization: '', specializationRating: 0, ...more } });

const mage = (extra: any = {}, items: any[] = [], attrs: Record<string, number> = A) =>
  who({ name: 'Mage', magic: 6, tradition: 'hermetic', ...extra }, [skill('so', 'Sorcery', 5, 'willpower'), ...items], attrs);
const spell = (over: any = {}) => ({ id: 'sp1', name: 'Detect Life', type: 'spell', system: {
  category: 'detection', spellType: 'mana', learnedForce: 3, damageLevel: 'L', damageType: 'stun', targetNumber: 4,
  drainModifier: 0, drainLevel: 'L', duration: 'instant', ...over } });

const manabolt = () => spell({ name: 'Manabolt', category: 'combat', spellType: 'mana', damageLevel: 'M', drainLevel: 'S', learnedForce: 4 });
const previewTn = (pv: any) => Math.max(2, pv.base + [...pv.modifiers, ...pv.fixed].reduce((t: number, m: any) => t + Number(m.value || 0), 0));
const castCard = () => chat.find((m) => m.flags?.shadowrun2e_unified?.test?.kind === 'spell');
async function castTn(m: any, opts: any = {}) {
  for (let i = 0; i < 60; i++) faces.push(5);
  await m.castSpell(manabolt(), { force: 4, ...opts });
  return castCard().flags.shadowrun2e_unified.test.targetNumber as number;
}

describe('v0.99.7 Cast dialog preview = the cast\'s TN', () => {
  test('with Sorcery and no target: TN 4 in both', async () => {
    const m = mage();
    const pv = m.spellPreview(manabolt(), { targetUuids: [] });
    assert.equal(previewTn(pv), 4);
    assert.equal(await castTn(m), 4);
  });
  test('without Sorcery the preview carries the defaulting row the card rolls with (Awakenings p. 93)', async () => {
    const m = who({ name: 'Hedge', magic: 6, tradition: 'hermetic' });
    const pv = m.spellPreview(manabolt(), { targetUuids: [] });
    assert.ok(pv.fixed.some((x: any) => x.id === 'defaulting96'), JSON.stringify(pv.fixed));
    assert.ok(!pv.modifiers.some((x: any) => x.id === 'defaulting96'));
    const tn = await castTn(m);
    assert.ok(tn > 4);
    assert.equal(previewTn(pv), tn);
  });
  test('stacking: the preview counts the stacked spells as the cast does', async () => {
    const m = mage();
    const pv = m.spellPreview(manabolt(), { targetUuids: [], stack96: 1 });
    const tn = await castTn(m, { stack96: 1 });
    assert.ok(tn > 4, 'stacking raises the TN');
    assert.equal(previewTn(pv), tn);
  });
  test('switching the defaulting or stacking row off is ignored by the cast (review fix)', async () => {
    // A fresh caster each time (the first cast's Drain would add a wound).
    const hedge = () => who({ name: 'Hedge', magic: 6, tradition: 'hermetic' });
    const before = await castTn(hedge());
    chat.length = 0;
    assert.equal(await castTn(hedge(), { exclude: ['#defaulting96'] }), before);
    chat.length = 0;
    const st = await castTn(mage(), { stack96: 1 });
    chat.length = 0;
    assert.equal(await castTn(mage(), { stack96: 1, exclude: ['#stacked96'] }), st);
  });
  test('the dialog passes the stacking field to the preview and shows the fixed rows without a tick box', () => {
    const src = readFileSync(join(process.cwd(), 'src/module/applications/sheets.ts'), 'utf8');
    assert.match(src, /spellPreview\(spell, \{ targetUuids: chosen, \.\.\.\(c96\.stack96/);
    assert.match(src, /auto: pv\.modifiers, manual: pv\.fixed/);
  });
});
