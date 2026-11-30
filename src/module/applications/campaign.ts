/**
 * 0.99.7 (tours): "Set up your campaign": a GM-only tour and a one-click GM journal with one page per step
 * (demo → rules source → house rules → initiative → catalogue → characters → players → tokens → scene → NPCs →
 * first combat). STUB: filled in by the campaign-setup builder.
 */
import type { SR2Step } from './tourtypes.ts';

/** The campaign-setup tour's steps (registered by tours.ts as tour id 'campaign-setup', GM only, window 'gm'). */
export const CAMPAIGN_STEPS: SR2Step[] = [];

/** Make (or find and open) the "SR2e: set up your campaign" GM journal. Returns the JournalEntry. */
export async function createCampaignJournal(): Promise<any> { return null; }

/** Open the campaign journal and start the campaign-setup tour (GM only). */
export async function startCampaignSetup(): Promise<void> { /* stub */ }

/** Hooks for the journal's action buttons; called once at init. */
export function registerCampaign(): void { /* stub */ }
