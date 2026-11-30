import { SYSTEM } from "./config/system.ts";
import { behaviorFromName, vehicleSkillAttribute } from "./rules/index.ts";
import { allActors } from "./helpers/actors.ts";
import type { HouseRules } from "./settings.ts";
import { escHtml } from "./rules/html.ts";
import { isLeadGm, leadSettled } from "./applications/leader.ts";
import { t as tx, tCount } from './helpers/i18n.ts';
import { collectNotice923, notice923Html } from './notice923.ts';
import { foreignWorldSigns, ignoringForeignWorld } from './helpers/foreign.ts';
import { needsMove, moveWorldDocuments, moveWorldSettings, MOVE_DONE_KEY, OLD_ID } from './helpers/move.ts';
import { limbStamp, LIMB_PAID_FLAG } from './rules/ware99.ts';
export { FOREIGN_WORLD, foreignWorldSigns } from './helpers/foreign.ts';

/**
 * World data migrations. The GM's client runs every migration newer than the world's stored
 * version once, in order, storing each version as it succeeds (v0.81.0: a failed run doesn't redo the steps
 * before it), then stores the system version. Add a migration when a field is renamed or reshaped; new fields with
 * defaults need none. A migration that isn't safe to run twice marks what it changed.
 */
interface Migration {
  version: string;
  label: string;
  /** v0.99.4: `stored` is the world's migration version before this load's steps ran ('' for a new world). */
  run: (ctx?: { stored: string }) => Promise<void>;
  /** v0.93.0: the step changes world data (actors, items or settings): the GM is asked to back up first. */
  changes?: boolean;
}

const MIGRATIONS: Migration[] = [
  // v0.22.0: metatype and care fields have defaults; nothing to convert. Kept as the first entry.
  { version: "0.22.0", label: "Metatypes and care (no data changes)", run: async () => {} },
  // v0.27.0: IC gained a behavior (default killer); set it from the IC type name where that names one.
  { version: "0.27.0", label: "IC behaviors from their type names", changes: true, run: async () => {
    for (const a of [...(game.actors ?? [])].filter((x: any) => x.type === "ic")) {
      const b = icBehaviorUpdate(a.system?.icType, a.system?.behavior);
      if (b) await a.update({ "system.behavior": b });
    }
  } },
  // v0.40.0: psychotropic IC are modeled; IC named for one (still on the default killer) become psychotropic.
  { version: "0.40.0", label: "Psychotropic IC from their type names", changes: true, run: async () => {
    for (const a of [...(game.actors ?? [])].filter((x: any) => x.type === "ic")) {
      if (icBehaviorUpdate(a.system?.icType, a.system?.behavior) === "psychotropic") await a.update({ "system.behavior": "psychotropic" });
    }
  } },
  // v0.59.0: v0.58.0's data on every copy: bone lacing and filtration typed by name (they came in as
  // 'other'), and vehicle skills still on Quickness linked to Reaction. World actors, the actors of
  // unlinked tokens on every scene, and world items.
  { version: "0.59.0", label: "Bone lacing, filtration and vehicle skills (v0.58.0 data)", changes: true, run: async () => {
    for (const actor of everyActor()) {
      const ups = ownItems(actor).map((i: any) => ({ _id: i.id, ...(itemMigrationUpdate(i) ?? {}) })).filter((u: any) => Object.keys(u).length > 1);
      if (ups.length) await actor.updateEmbeddedDocuments("Item", ups);
    }
    for (const item of [...(game.items ?? [])] as any[]) {
      const up = itemMigrationUpdate(item);
      if (up) await item.update(up);
    }
  } },
  // v0.77.0: the book check made Killing Hands four levels (L/M/S/D, was M/S/D): saved powers move up
  // one level so they keep their damage (not when the GM has set the level table as a house rule).
  // The GM gets a note on the other changes that touch existing characters.
  { version: "0.77.0", label: "Killing Hands levels (book check)", changes: true, run: async () => {
    const custom = Boolean((game.settings.get(SYSTEM.id as any, "houseRules" as any) as any)?.values?.["ADEPT.killingHands.levels"]);
    let n = 0;
    if (!custom) {
      // v0.81.0 (A-4): "+1 level" isn't safe to run twice, so each moved power is marked (MIG077) and skipped after.
      for (const actor of everyActor()) {
        const ups = ownItems(actor).map((i: any) => { const up = killingHandsMigrationUpdate(i); return up ? { _id: i.id, ...up, [MIG077]: true } : null; }).filter(Boolean) as any[];
        if (ups.length) { await actor.updateEmbeddedDocuments("Item", ups); n += ups.length; }
      }
      for (const item of [...(game.items ?? [])] as any[]) {
        const up = killingHandsMigrationUpdate(item);
        if (up) { await item.update({ ...up, [MIG077]: true }); n++; }
      }
    }
    const gms = [...((game as any).users ?? [])].filter((u: any) => u.isGM).map((u: any) => u.id);
    await (globalThis as any).ChatMessage?.create?.({ whisper: gms, content: `<p><strong>${tx('SR2E.Card.Migrations.sr2eV0770RulesValues')}</strong> ${tx('SR2E.Card.Migrations.alsoImprovedReflexesMadeByThe', { part: custom ? tx('SR2E.Card.Migrations.killingHandsLevelsAreAHouse') : tCount(n, 'SR2E.Card.Migrations.killingHandsNowHasFourLevels') })}</p>` });
  } },
  // v0.81.1 (RB2-6): v0.81.0 removed some rules (one merged into another). A world's stored house rules for them were
  // ignored with only a console line: the merged one moves across, the others are dropped, and the GM is told.
  { version: "0.81.1", label: "House rules for removed rules", changes: true, run: async () => {
    // Loaded here, not at the top: settings.ts builds Foundry windows when it loads.
    const { getPath, RULE_DEFAULTS } = await import("./settings.ts");
    const stored = game.settings.get(SYSTEM.id as any, "houseRules" as any) as HouseRules | null;
    const r = houseRulesCleanup(stored, (path) => getPath(RULE_DEFAULTS, path) !== undefined);
    if (r.moved.length || r.dropped.length) await game.settings.set(SYSTEM.id as any, "houseRules" as any, r.next as any);
    // Round 2 (FIX2-BRIEF I1): the house rules the shape check refuses at load are whispered to the GM by
    // settings.ts reportRefusedHouseRules at every world load whose list is new (round 3, V2 #17), not here.
    const note = houseRulesNote(r, []);
    if (!note) return;
    const gms = [...((game as any).users ?? [])].filter((u: any) => u.isGM).map((u: any) => u.id);
    await (globalThis as any).ChatMessage?.create?.({ whisper: gms, content: note });
  } },
  // v0.92.3: the books' rules became the default. Nothing is converted (each change has a house rule that restores
  // v0.92.2): the lead GM gets one card listing the actors whose numbers or status change, by reason (notice923.ts).
  { version: "0.92.3", label: "v0.92.3 rules changes (a notice; no data changes)", run: async () => {
    await notifyRules923();
  } },
  // v0.93.1: the new system id. A world from the old id is moved before the steps run (runMigrations, helpers/move.ts);
  // this step only records the version.
  { version: "0.93.1", label: "The new system id (no data changes here)", run: async () => {} },
  // v0.99.0 (RULES.WARE_V99.limbs, Cybertechnology pp. 49–51): a cyberlimb's enhancement Essence is now added to its own
  // cost; existing limbs had it typed into essenceCost, so each gets a stamp of the points already priced (limb99Paid).
  // Safe to run twice: a stamped limb is skipped. World actors, unlinked tokens' actors and world items.
  { version: "0.99.0", get label() { return tx('SR2E.Ware99.Migration.limbs99'); }, changes: true, run: async () => {
    await stampLimbs99();
  } },
  // v0.99.4 (the owner's choice, 29 Nov 2026): initiative follows the SR2 book's Combat Phases by default (rules/initmode.ts);
  // a world from before this version ran it the SR3 way, so its GMs get one card saying how to keep that. No data changes;
  // a new world (nothing stored yet) gets no card.
  { version: "0.99.4", get label() { return tx('SR2E.Card.Migrations.initiative994Label'); }, run: async (ctx) => {
    await notifyInitiative994(ctx?.stored ?? "");
  } },
];

/**
 * v0.99.4: whisper the initiative notice to the GMs, once (this step runs once per world, on the lead GM). Only for a
 * world that existed before (a migration version was stored); '' = nothing posted.
 */
export async function notifyInitiative994(stored: string): Promise<string> {
  const html = initiativeNotice994Html(stored);
  if (!html) return "";
  const gms = [...((game as any).users ?? [])].filter((u: any) => u.isGM).map((u: any) => u.id);
  const me = String((game as any).user?.id ?? "");
  await (globalThis as any).ChatMessage?.create?.({ whisper: gms.length ? gms : me ? [me] : [], content: html });
  return html;
}

/** v0.99.4, pure: the notice's card, or '' for a new world or one already at 0.99.4 or later. */
export function initiativeNotice994Html(stored: string): string {
  if (!stored || compareVersions(stored, "0.99.4") >= 0) return "";
  return `<div class="sr2e-roll"><h3>${escHtml(tx('SR2E.Card.Migrations.initiative994Title'))}</h3><p>${escHtml(tx('SR2E.Card.Migrations.initiative994Body', { sr3: tx('SR2E.App.InitMode.sr3') }))}</p></div>`;
}

/** v0.99.0: the update that stamps an existing cyberlimb with the points its Essence already prices (null = none). */
export function limbStampUpdate(i: any): Record<string, unknown> | null {
  const st = limbStamp(i);
  return st ? { [`flags.${SYSTEM.id}.${LIMB_PAID_FLAG}`]: st } : null;
}

/** v0.99.0: stamp every existing cyberlimb (limbStampUpdate). Returns how many were stamped. */
export async function stampLimbs99(): Promise<number> {
  let n = 0;
  for (const actor of everyActor()) {
    const ups = ownItems(actor).map((i: any) => { const up = limbStampUpdate(i); return up ? { _id: i.id, ...up } : null; }).filter(Boolean) as any[];
    if (ups.length) { await actor.updateEmbeddedDocuments("Item", ups); n += ups.length; }
  }
  for (const item of [...(game.items ?? [])] as any[]) {
    const up = limbStampUpdate(item);
    if (up) { await item.update(up); n++; }
  }
  return n;
}

/**
 * v0.92.3: whisper the rules-changes notice to this (the lead) GM: the actors whose numbers change with the new defaults,
 * grouped by reason, with the house rules that restore v0.92.2. Reads only. Nothing is posted when nobody is affected.
 */
export async function notifyRules923(): Promise<string> {
  // Loaded here, not at the top: approvals.ts builds Foundry windows when it loads.
  const { inCreation } = await import("./applications/approvals.ts");
  const html = notice923Html(collectNotice923(everyActor(), { inCreation }));
  if (!html) return "";
  const me = String((game as any).user?.id ?? "");
  await (globalThis as any).ChatMessage?.create?.({ whisper: me ? [me] : [], content: html });
  return html;
}

/**
 * Pure (round 2): the GM's note for the 0.81.1 house-rule check: what moved, what was dropped, and what is refused at
 * load (each with its reason). '' when there is nothing to say.
 */
export function houseRulesNote(r: { moved: string[]; dropped: string[] }, refused: readonly string[]): string {
  if (!r.moved.length && !r.dropped.length && !refused.length) return "";
  const list = (xs: readonly string[]) => xs.map((x) => `<code>${escHtml(x)}</code>`).join(", ");
  return `<p><strong>${tx('SR2E.Card.Migrations.sr2eV0811HouseRules')}</strong>${tx('SR2E.Card.Migrations.checkTheHouseRulesWindowIf', { part: r.moved.length ? tx('SR2E.Card.Migrations.movedToTheRuleThatReplaced', { list: list(r.moved) }) : "", part2: r.dropped.length ? tx('SR2E.Card.Migrations.droppedTheRuleIsGoneSo', { list: list(r.dropped) }) : "", part3: refused.length ? tx('SR2E.Card.Migrations.notAppliedTheValueIsnT', { list: list(refused) }) : "" })}</p>`;
}

/** v0.81.1 (RB2-6): rules v0.81.0 merged into another; a world's override of the old path moves to the new one. */
export const RENAMED_RULES: Readonly<Record<string, string>> = { "MAGIC_EXTRA.elementCategories": "MAGIC_EXTRA.elementalCategories" };

/**
 * Pure (v0.81.1, RB2-6): the stored house rules without the paths that are no longer rules (`isRule`), with a renamed
 * rule's value moved to its new path (unless the world set that one too). Returns what moved and what was dropped.
 */
export function houseRulesCleanup(stored: HouseRules | null | undefined, isRule: (path: string) => boolean): { next: HouseRules; moved: string[]; dropped: string[] } {
  const moved: string[] = [], dropped: string[] = [];
  const next: HouseRules = { values: { ...(stored?.values ?? {}) }, advanced: { ...(stored?.advanced ?? {}) } };
  for (const part of ["values", "advanced"] as const) {
    const rec = next[part]!;
    for (const path of Object.keys(rec)) {
      if (isRule(path)) continue;
      const to = Object.hasOwn(RENAMED_RULES, path) ? RENAMED_RULES[path]! : "";
      if (to && isRule(to) && !Object.hasOwn(next.values!, to) && !Object.hasOwn(next.advanced!, to)) { rec[to] = rec[path]; moved.push(`${path} → ${to}`); }
      else dropped.push(path);
      delete rec[path];
    }
  }
  return { next, moved, dropped };
}

/** v0.81.0: the marker on a Killing Hands power migration 0.77.0 moved (it never moves one twice). */
const MIG077 = `flags.${SYSTEM.id}.mig077`;

/** v0.77.0: a Killing Hands adept power saved under the old M/S/D levels moves up one level (max 4); null = none (or already moved). */
export function killingHandsMigrationUpdate(i: { type: string; system?: any; flags?: any }): Record<string, unknown> | null {
  if (i?.type !== "adeptpower" || i.system?.special !== "killingHands") return null;
  if (i.flags?.[SYSTEM.id]?.mig077) return null;
  const level = Number(i.system?.level ?? 0);
  if (!(level >= 1) || level >= 4) return null;
  return { "system.level": Math.min(4, Math.floor(level) + 1) };
}

/** World actors and the synthetic actors of unlinked tokens on every scene (A-14: helpers/actors.ts allActors). */
export function everyActor(): any[] {
  return allActors();
}

/**
 * The items a migration may change on an actor. v0.81.0 (A-4): on an unlinked token's actor only those its delta
 * holds (the rest show the world actor's items, migrated there; updating them would copy them all into the delta,
 * detaching the token from later edits of its actor, or move them a second time).
 */
export function ownItems(actor: any): any[] {
  const items: any[] = [...(actor?.items ?? [])];
  if (!actor?.isToken) return items;
  const delta: any = actor.token?.delta;
  const src: any[] = delta?._source?.items ?? [];
  const ids = new Set(src.map((i: any) => i?._id).filter(Boolean));
  return items.filter((i: any) => ids.has(i.id));
}

/** v0.59.0: the update an item needs for v0.58.0's data (null = none). */
export function itemMigrationUpdate(i: { type: string; name: string; system?: any }): Record<string, unknown> | null {
  const name = String(i.name ?? "");
  const sys = i.system ?? {};
  if (i.type === "skill") return sys.attribute === "quickness" && vehicleSkillAttribute(name) ? { "system.attribute": "reaction" } : null;
  if (i.type !== "cyberware") return null;
  const n = name.toLowerCase();
  if (/bone\s*lac/.test(n) && (sys.kind === "other" || (sys.kind === "boneLacing" && !sys.lacing))) {
    const lacing = /titan/.test(n) ? "titanium" : /alumin/.test(n) ? "aluminum" : /plastic/.test(n) ? "plastic" : "";
    return { "system.kind": "boneLacing", ...(lacing ? { "system.lacing": lacing } : {}) };
  }
  if (/filt/.test(n) && (sys.kind === "other" || (sys.kind === "filtration" && !sys.filterKind))) {
    const filterKind = /blood/.test(n) ? "blood" : /air|lung|breath/.test(n) ? "air" : /ingest|gut|stomach|toxin/.test(n) ? "ingested" : "";
    return { "system.kind": "filtration", ...(filterKind ? { "system.filterKind": filterKind } : {}) };
  }
  return null;
}

/** The behavior an existing IC should get from its type name (null = leave it). */
export function icBehaviorUpdate(icType: string | undefined, current: string | undefined): string | null {
  const b = behaviorFromName(String(icType ?? ""));
  return b && b !== (current ?? "killer") ? b : null;
}

/** Compare two dotted versions: negative if a < b. */
export function compareVersions(a: string, b: string): number {
  const pa = String(a).split(".").map((n) => Number(n) || 0), pb = String(b).split(".").map((n) => Number(n) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d;
  }
  return 0;
}

/** Which migrations still need to run for a world at `stored`. */
export function pendingMigrations(stored: string, list: readonly { version: string }[] = MIGRATIONS): string[] {
  return list.filter((m) => compareVersions(m.version, stored || "0.0.0") > 0).map((m) => m.version);
}

export function registerMigrationSetting(): void {
  game.settings.register(SYSTEM.id, "migrationVersion", { scope: "world", config: false, type: String, default: "" });
  // v0.93.0: a GM who has checked a world the guard below refuses (and backed it up) can let the updates run anyway.
  game.settings.register(SYSTEM.id, "ignoreForeignWorld", { scope: "world", config: false, type: Boolean, default: false });
  // v0.93.1: when this world was moved here from the old id (helpers/move.ts); empty = not moved (or a new world).
  game.settings.register(SYSTEM.id, MOVE_DONE_KEY, { scope: "world", config: false, type: String, default: "" });
}

/**
 * v0.93.1: ask the GM before moving a world from the old id (back up first). True = go on; false = not now (asked again at
 * the next load; nothing is written).
 */
async function askMove(): Promise<boolean> {
  const D: any = (foundry as any)?.applications?.api?.DialogV2;
  if (!D?.wait) return true;
  const r = await D.wait({
    window: { title: tx('SR2E.Dialog.Migrations.moveTitle') },
    content: `<p>${tx('SR2E.Dialog.Migrations.moveBody', { old: escHtml(OLD_ID), id: escHtml(SYSTEM.id) })}</p>`,
    buttons: [
      { action: "continue", label: tx('SR2E.Dialog.Migrations.backupContinue'), default: true },
      { action: "later", label: tx('SR2E.Dialog.Migrations.backupLater') },
    ],
    rejectClose: false,
  });
  return r === "continue";
}

/** Pure (v0.93.1): the GM's report after a move: documents changed by collection, settings moved; or the failure. */
export function moveReport(counts: Record<string, number>, settings: number, failed: string | null): string {
  const rows = Object.entries(counts).map(([k, n]) => `<li>${escHtml(k)}: ${escHtml(String(n))}</li>`).join("");
  const body = failed
    ? `<p class="sr2e-warn">${tx('SR2E.Card.Migrations.moveFailed', { error: escHtml(failed) })}</p>`
    : `<p>${tx('SR2E.Card.Migrations.moveDone', { settings: escHtml(String(settings)) })}</p>`;
  return `<p><strong>${tx('SR2E.Card.Migrations.moveTitle')}</strong></p>${body}${rows ? `<ul>${rows}</ul>` : ""}`;
}

/** Pure (v0.93.0): whether the GM is asked to back up first: a step changes data and the world holds any actors or items. */
export function needsBackupPrompt(todo: readonly { changes?: boolean }[], data: { actors?: any[]; items?: any[] } | null | undefined): boolean {
  return todo.some((m) => m.changes) && ((data?.actors?.length ?? 0) + (data?.items?.length ?? 0)) > 0;
}

/** Pure (v0.93.0): the GM's report after the updates ran: each step that ran, and the one that failed. '' when nothing ran. */
export function migrationReport(ran: readonly { version: string; label: string }[], failed: { version: string; label: string } | null): string {
  if (!ran.length && !failed) return "";
  const li = (m: { version: string; label: string }) => `<li>${escHtml(m.version)}: ${escHtml(m.label)}</li>`;
  const ok = ran.length ? `<p>${tx('SR2E.Card.Migrations.ranSteps')}</p><ul>${ran.map(li).join("")}</ul>` : "";
  const bad = failed ? `<p class="sr2e-warn">${tx('SR2E.Card.Migrations.failedStep', { version: escHtml(failed.version), label: escHtml(failed.label) })}</p>` : "";
  return `<p><strong>${tx('SR2E.Card.Migrations.reportTitle')}</strong></p>${ok}${bad}`;
}

/** v0.93.0: the console command that lets SR2e update a world the guard refuses (code, not text to translate). */
export function overrideCommand(id: string): string {
  return 'game.settings.set(' + JSON.stringify(String(id)).replace(/"/g, "'") + ", 'ignoreForeignWorld', true)";
}

/** v0.93.0: the window the lead GM gets when the world is another system's (nothing was changed). */
export function foreignWorldHtml(signs: readonly string[]): string {
  return `<p><strong>${tx('SR2E.Card.Migrations.foreignTitle')}</strong></p><p>${tx('SR2E.Card.Migrations.foreignBody', { id: escHtml(SYSTEM.id) })}</p><ul>${signs.map((x) => `<li><code>${escHtml(x)}</code></li>`).join("")}</ul><p>${tx('SR2E.Card.Migrations.foreignOverride', { command: `<code>${escHtml(overrideCommand(SYSTEM.id))}</code>` })}</p>`;
}

/** v0.93.0: ask the GM to back up before the updates run. True = go on; false = not now (asked again at the next load). */
async function askBackup(todo: readonly Migration[]): Promise<boolean> {
  const D: any = (foundry as any)?.applications?.api?.DialogV2;
  if (!D?.wait) return true;
  const list = todo.filter((m) => m.changes).map((m) => `<li>${escHtml(m.version)}: ${escHtml(m.label)}</li>`).join("");
  const r = await D.wait({
    window: { title: tx('SR2E.Dialog.Migrations.backupTitle') },
    content: `<p>${tx('SR2E.Dialog.Migrations.backupBody')}</p><ul>${list}</ul>`,
    buttons: [
      { action: "continue", label: tx('SR2E.Dialog.Migrations.backupContinue'), default: true },
      { action: "later", label: tx('SR2E.Dialog.Migrations.backupLater') },
    ],
    rejectClose: false,
  });
  return r === "continue";
}

/**
 * 0.99.7 (tours, H1): a new world: no update version stored yet and no documents of its own. Its updates have nothing
 * to change, so they are skipped (the latest version is stored) and the GM gets the welcome instead of a report.
 * (A world from before the version was stored has documents, so it still runs every step.)
 */
export function isNewWorld(stored: string, counts: { actors: number; items: number; scenes: number; journal: number }): boolean {
  return stored === "" && counts.actors === 0 && counts.items === 0 && counts.scenes === 0 && counts.journal === 0;
}

/** Runs the world's updates (the lead GM). True when the world was new (no steps ran; the caller shows the welcome). */
export async function runMigrations(): Promise<boolean | void> {
  if (!game.user?.isGM) return;
  // v0.59.0: only the active GM migrates (two GMs logging in at once must not both run them). v0.85.0: and only its
  // lead window, once the windows have heard each other.
  await leadSettled();
  if (!isLeadGm()) return;
  // v0.93.0: another system's world (futurekill's has the same id) is never updated: nothing is written, and the GM is told.
  const data: any = (game as any).data ?? {};
  const signs = foreignWorldSigns(data);
  if (signs.length && !ignoringForeignWorld()) {
    console.warn(`${SYSTEM.LOG.HEAD}This world looks like another system's; no updates were run.`, signs);
    ui.notifications?.error?.(tx('SR2E.Notify.Migrations.foreignWorld', { id: SYSTEM.id }), { permanent: true });
    // Review 2: a window, not a chat message: nothing is written to the other system's world, not even a whisper.
    const D: any = (foundry as any)?.applications?.api?.DialogV2;
    void D?.prompt?.({ window: { title: tx('SR2E.Card.Migrations.foreignTitle') }, content: foreignWorldHtml(signs), rejectClose: false });
    return;
  }
  // v0.93.1: a world from the old id moves first (its update version comes across with its settings), behind its own prompt.
  if (needsMove(data.settings, SYSTEM.id)) {
    if (!(await askMove())) return;
    const me = String((game as any).user?.id ?? "");
    let counts: Record<string, number> = {}, moved = 0;
    try {
      console.log(`${SYSTEM.LOG.HEAD}Moving this world from ${OLD_ID} to ${SYSTEM.id}`);
      counts = await moveWorldDocuments(SYSTEM.id);
      moved = await moveWorldSettings(SYSTEM.id, (k) => Boolean((game.settings as any).settings?.has?.(`${SYSTEM.id}.${k}`)));
      await game.settings.set(SYSTEM.id, MOVE_DONE_KEY as any, new Date().toISOString() as any);
    } catch (err) {
      console.error(`${SYSTEM.LOG.HEAD}Moving the world failed`, err);
      ui.notifications?.error?.(tx('SR2E.Notify.Migrations.moveFailed'), { permanent: true });
      await (globalThis as any).ChatMessage?.create?.({ whisper: me ? [me] : [], content: moveReport(counts, moved, String((err as any)?.message ?? err)) });
      return;
    }
    await (globalThis as any).ChatMessage?.create?.({ whisper: me ? [me] : [], content: moveReport(counts, moved, null) });
  }
  const stored = String(game.settings.get(SYSTEM.id, "migrationVersion") ?? "");
  const g: any = game;
  const size = (c: any): number => Number(c?.size ?? c?.contents?.length ?? 0);
  if (isNewWorld(stored, { actors: size(g.actors), items: size(g.items), scenes: size(g.scenes), journal: size(g.journal) })) {
    const latest = [String(game.system?.version ?? ""), MIGRATIONS.at(-1)?.version ?? ""].filter(Boolean).reduce((a, b) => (compareVersions(a, b) >= 0 ? a : b), "0.0.0");
    await game.settings.set(SYSTEM.id, "migrationVersion", latest);
    return true;
  }
  // A-4: the tested pendingMigrations is the filter that runs.
  const pending = new Set(pendingMigrations(stored));
  const todo = MIGRATIONS.filter((m) => pending.has(m.version));
  // v0.93.0: back up first (Continue, or Not now: nothing runs and nothing is stored, so the GM is asked again next time).
  if (needsBackupPrompt(todo, data) && !(await askBackup(todo))) return;
  const ran: Migration[] = [];
  let failed: Migration | null = null;
  for (const m of todo) {
    try {
      console.log(`${SYSTEM.LOG.HEAD}Migrating world data to ${m.version}: ${m.label}`);
      await m.run({ stored });
      // A-4: each step is stored as it succeeds, so a later failure doesn't run this one again next time.
      await game.settings.set(SYSTEM.id, "migrationVersion", m.version);
      ran.push(m);
    } catch (err) {
      console.error(`${SYSTEM.LOG.HEAD}Migration ${m.version} failed`, err);
      ui.notifications?.error?.(tx('SR2E.Notify.Migrations.sr2eMigrationToFailedSeeThe', { version: escHtml(m.version) }));
      failed = m;
      break;
    }
  }
  // v0.93.0: a short report of what ran and what failed, when a step changed data (the no-change steps need none).
  if (failed || ran.some((m) => m.changes)) {
    const me = String((game as any).user?.id ?? "");
    await (globalThis as any).ChatMessage?.create?.({ whisper: me ? [me] : [], content: migrationReport(ran, failed) });
  }
  if (failed) return;
  // Foundry reports the old system version until it restarts, so store whichever is newer.
  const candidates = [String(game.system?.version ?? ""), MIGRATIONS.at(-1)?.version ?? "", stored].filter(Boolean);
  const current = candidates.reduce((a, b) => (compareVersions(a, b) >= 0 ? a : b), "0.0.0");
  if (current !== stored) await game.settings.set(SYSTEM.id, "migrationVersion", current);
}
