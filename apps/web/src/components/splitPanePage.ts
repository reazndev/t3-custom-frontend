import { createContext } from "react";

import { isElementOfAnyWindow } from "../lib/ownerWindow";

/**
 * A page drawn in the split pane. Its search lives in the split pane store instead of the URL,
 * which belongs to the routed view.
 */
export interface SplitPanePage {
  readonly search: object;
  readonly updateSearch: (update: (previous: object) => object) => void;
}

export const SplitPanePageContext = createContext<SplitPanePage | null>(null);

/** Whether a key is for this view: keys pressed in the split pane go to the view inside it. */
export function isKeyForView(event: KeyboardEvent, inSplitPane: boolean): boolean {
  const inPane =
    isElementOfAnyWindow(event.target) && event.target.closest("[data-split-pane]") !== null;
  return inPane === inSplitPane;
}
