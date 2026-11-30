/**
 * 0.99.7 (tours): the shapes the SR2e tours share, so the campaign-setup tour (applications/campaign.ts)
 * and the other tours (applications/tours.ts) use one step type.
 */

export type SR2TourWindow = 'sheet' | 'gm' | 'add' | 'sidebar';

export interface SR2Step {
  id: string;
  /** Made when the tour is (at ready), in the user's language. */
  title: () => string;
  /** The step's HTML, built from lang texts when the tour is made. */
  body: () => string;
  /** CSS inside the window the tour is about ('' = the whole window). For 'sidebar' steps: inside the sidebar. */
  target?: string;
  /** Switch the sheet to this tab first. */
  tab?: string;
  /** Switch the GM panel to this tab or top-row view first (e.g. 'scene', 'setup'). */
  gmTab?: string;
  /** This step's window when it differs from the tour's (e.g. a GM-panel tour step on the Actors sidebar). */
  window?: SR2TourWindow;
  /** For 'sidebar' steps: the sidebar tab to open first ('actors', 'scenes', 'journal', 'settings', …). */
  sidebarTab?: string;
  tooltipDirection?: string;
}

export interface SR2TourDef {
  id: string;
  title: () => string;
  description: () => string;
  gm: boolean;
  window: SR2TourWindow;
  steps: SR2Step[];
}

/**
 * 0.99.7 (tours, L2), pure: the direction of a step's tooltip from its target's box and the screen: beside a tall
 * target (on the wider side), else above it, or below one near the top of the screen.
 */
export function tooltipDirectionFor(r: { top: number; left: number; right: number; height: number }, screen: { width: number; height: number }): string {
  if (r.height > screen.height * 0.45) return r.left > screen.width - r.right ? 'LEFT' : 'RIGHT';
  return r.top > 220 ? 'UP' : 'DOWN';
}
