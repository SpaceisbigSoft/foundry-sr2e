/**
 * Audit 0.99.7 (review 2, M3): a GM-only card carries no `rolls` (SEC-A-1: a message's rolls reach every client), so
 * the places that ask "is this a roll?" read a small flag instead: `flags.<system>.rollInfo`, set on the card where its
 * rolls were left out. It holds only the formula and total (the card's text shows the dice anyway).
 * Read by the GM panel's recent rolls (applications/groups.ts), the card styling (applications/look.ts) and undo's
 * plain-chat test (applications/undo.ts).
 */
import { SYSTEM_ID } from '../config/system.ts';

export interface RollInfo { formula: string; total: number; count: number }

/** What the readers need from a card's rolls (null when there are none). */
export function rollInfoOf(rolls: unknown): RollInfo | null {
  const list = (Array.isArray(rolls) ? rolls : rolls ? [rolls] : []).filter((r: any) => r && typeof r === 'object');
  if (!list.length) return null;
  const formula = list.map((r: any) => String(r.formula ?? '')).filter(Boolean).join(', ').slice(0, 200);
  const total = list.reduce((a: number, r: any) => a + (Number(r.total) || 0), 0);
  return { formula, total, count: list.length };
}

/** The entry to spread into a card's system flags: `{ rollInfo }`, or nothing when there were no rolls. */
export function rollInfoFlag(rolls: unknown): { rollInfo?: RollInfo } {
  const info = rollInfoOf(rolls);
  return info ? { rollInfo: info } : {};
}

/** Whether a chat message is a roll: Foundry rolls on it, or a GM-only card's roll flag. */
export function hasRolls(message: any): boolean {
  return (message?.rolls?.length ?? 0) > 0 || Boolean(message?.flags?.[SYSTEM_ID]?.rollInfo);
}

/** Whether a message's system flags hold anything besides the roll flag (the roll flag alone doesn't make a card ours). */
export function hasSystemFlagsBesidesRoll(message: any): boolean {
  const f = message?.flags?.[SYSTEM_ID];
  return Boolean(f && typeof f === 'object' && Object.keys(f).some((k) => k !== 'rollInfo'));
}
