import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import { createMemoryStorage, resolveStorage } from "./lib/storage";
import { isMacPlatform } from "./lib/utils";

/** The pane may not squeeze either chat below this share of the row. */
const MIN_FRACTION = 0.25;

interface SplitPaneState {
  /** The thread shown beside the routed one. */
  readonly threadRef: ScopedThreadRef | null;
  /** The split pane's share of the row's width. */
  readonly fraction: number;
  /** The routed thread, and the one routed before it, which the shortcut puts beside it. */
  readonly mainRef: ScopedThreadRef | null;
  readonly previousMainRef: ScopedThreadRef | null;
}

/** A second thread beside the routed one. It survives reloads, like the open thread does. */
export const useSplitPaneStore = create<SplitPaneState>()(
  persist(
    (): SplitPaneState => ({
      threadRef: null,
      fraction: 0.5,
      mainRef: null,
      previousMainRef: null,
    }),
    {
      name: "t3code:split-pane:v1",
      storage: createJSONStorage(() => {
        try {
          return resolveStorage(typeof window !== "undefined" ? window.localStorage : undefined);
        } catch {
          return createMemoryStorage();
        }
      }),
    },
  ),
);

export function openSplitPane(threadRef: ScopedThreadRef) {
  useSplitPaneStore.setState({ threadRef });
}

export function closeSplitPane() {
  useSplitPaneStore.setState({ threadRef: null });
}

export function resizeSplitPane(fraction: number) {
  useSplitPaneStore.setState({
    fraction: Math.min(1 - MIN_FRACTION, Math.max(MIN_FRACTION, fraction)),
  });
}

export function isThreadInSplitPane(threadRef: ScopedThreadRef): boolean {
  return sameThread(useSplitPaneStore.getState().threadRef, threadRef);
}

function sameThread(a: ScopedThreadRef | null, b: ScopedThreadRef | null): boolean {
  return a !== null && b !== null && scopedThreadKey(a) === scopedThreadKey(b);
}

export function recordMainThread(mainRef: ScopedThreadRef | null) {
  useSplitPaneStore.setState((state) =>
    mainRef === null || sameThread(state.mainRef, mainRef)
      ? state
      : { mainRef, previousMainRef: state.mainRef ?? state.previousMainRef },
  );
}

/** Closes the split, or opens the previously routed thread beside the routed one. */
export function toggleSplitPane() {
  const { threadRef, mainRef, previousMainRef } = useSplitPaneStore.getState();
  if (threadRef !== null) closeSplitPane();
  else if (previousMainRef !== null && !sameThread(previousMainRef, mainRef)) {
    openSplitPane(previousMainRef);
  }
}

export const SPLIT_PANE_SHORTCUT_LABEL = isMacPlatform(navigator.platform) ? "\u2318\\" : "Ctrl+\\";

export function isSplitPaneShortcut(event: KeyboardEvent): boolean {
  const mod = isMacPlatform(navigator.platform) ? event.metaKey : event.ctrlKey;
  return (
    mod && !event.shiftKey && !event.altKey && (event.key === "\\" || event.code === "Backslash")
  );
}
