import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import { createMemoryStorage, resolveStorage } from "./lib/storage";

/** The pane may not squeeze either chat below this share of the row. */
const MIN_FRACTION = 0.25;

interface SplitPaneState {
  /** The thread shown beside the routed one. */
  readonly threadRef: ScopedThreadRef | null;
  /** The split pane's share of the row's width. */
  readonly fraction: number;
}

/** A second thread beside the routed one. It survives reloads, like the open thread does. */
export const useSplitPaneStore = create<SplitPaneState>()(
  persist((): SplitPaneState => ({ threadRef: null, fraction: 0.5 }), {
    name: "t3code:split-pane:v1",
    storage: createJSONStorage(() => {
      try {
        return resolveStorage(typeof window !== "undefined" ? window.localStorage : undefined);
      } catch {
        return createMemoryStorage();
      }
    }),
  }),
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
  const shown = useSplitPaneStore.getState().threadRef;
  return shown !== null && scopedThreadKey(shown) === scopedThreadKey(threadRef);
}
