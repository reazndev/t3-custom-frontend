import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import { createMemoryStorage, resolveStorage } from "./lib/storage";
import { isMacPlatform } from "./lib/utils";

/** The pane may not squeeze either view below this share of the row. */
const MIN_FRACTION = 0.25;
/** Bounds, in pixels, of the list column a page shows in the pane. */
const LIST_WIDTH = { min: 200, default: 256, max: 560 } as const;

/** Pages that can sit in the split pane, named by their route path. */
export type SplitPage = "pull-requests" | "issues" | "repo";

/** A thread, or a page with the search it shows, which the page validates when it reads it. */
export type SplitTarget =
  | { readonly kind: "thread"; readonly threadRef: ScopedThreadRef }
  | { readonly kind: "page"; readonly page: SplitPage; readonly search: object };

interface SplitPaneState {
  /** The view shown beside the routed one. */
  readonly target: SplitTarget | null;
  /** The split pane's share of the row's width. */
  readonly fraction: number;
  /** The routed view, and the one routed before it, which the shortcut puts beside it. */
  readonly main: SplitTarget | null;
  readonly previousMain: SplitTarget | null;
  /** A page in the pane narrows itself to the project of the thread in the main view. */
  readonly followThread: boolean;
  /** Width, in pixels, of the list column a page shows in the pane. */
  readonly listWidth: number;
}

interface SplitPaneStateV0 {
  readonly threadRef?: ScopedThreadRef | null;
  readonly fraction?: number;
  readonly mainRef?: ScopedThreadRef | null;
  readonly previousMainRef?: ScopedThreadRef | null;
}

const threadTarget = (threadRef: ScopedThreadRef | null | undefined): SplitTarget | null =>
  threadRef ? { kind: "thread", threadRef } : null;

/** A view beside the routed one. It survives reloads, like the open thread does. */
export const useSplitPaneStore = create<SplitPaneState>()(
  persist(
    (): SplitPaneState => ({
      target: null,
      fraction: 0.5,
      main: null,
      previousMain: null,
      followThread: false,
      listWidth: LIST_WIDTH.default,
    }),
    {
      name: "t3code:split-pane:v1",
      version: 1,
      migrate: (persisted, version) => {
        if (version !== 0) return persisted as SplitPaneState;
        const old = persisted as SplitPaneStateV0;
        return {
          target: threadTarget(old.threadRef),
          fraction: old.fraction ?? 0.5,
          main: threadTarget(old.mainRef),
          previousMain: threadTarget(old.previousMainRef),
          followThread: false,
          listWidth: LIST_WIDTH.default,
        };
      },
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

/** Names the view, ignoring a page's search: a page is open once however it is filtered. */
export function splitTargetKey(target: SplitTarget): string {
  return target.kind === "thread" ? scopedThreadKey(target.threadRef) : `page:${target.page}`;
}

export function sameSplitTarget(a: SplitTarget | null, b: SplitTarget | null): boolean {
  return a !== null && b !== null && splitTargetKey(a) === splitTargetKey(b);
}

export function openSplitPane(target: SplitTarget) {
  useSplitPaneStore.setState({ target });
}

export function closeSplitPane() {
  useSplitPaneStore.setState({ target: null });
}

export function resizeSplitPane(fraction: number) {
  useSplitPaneStore.setState({
    fraction: Math.min(1 - MIN_FRACTION, Math.max(MIN_FRACTION, fraction)),
  });
}

export function resizeSplitPageList(width: number) {
  useSplitPaneStore.setState({
    listWidth: Math.round(Math.min(LIST_WIDTH.max, Math.max(LIST_WIDTH.min, width))),
  });
}

export function resetSplitPageListWidth() {
  useSplitPaneStore.setState({ listWidth: LIST_WIDTH.default });
}

export function isInSplitPane(target: SplitTarget): boolean {
  return sameSplitTarget(useSplitPaneStore.getState().target, target);
}

/** Changes the search of the page in the split pane. */
export function updateSplitPageSearch(update: (previous: object) => object) {
  useSplitPaneStore.setState(({ target }) =>
    target?.kind === "page" ? { target: { ...target, search: update(target.search) } } : {},
  );
}

/** Keeps the routed view, and a routed page's latest search, for the shortcut and swaps. */
export function recordMainView(main: SplitTarget | null) {
  useSplitPaneStore.setState((state) => {
    if (main === null) return state;
    if (sameSplitTarget(state.main, main)) return { main };
    return { main, previousMain: state.main ?? state.previousMain };
  });
}

export function setSplitPaneFollowThread(followThread: boolean) {
  useSplitPaneStore.setState({ followThread });
}

/** Closes the split, or opens the previously routed view beside the routed one. */
export function toggleSplitPane() {
  const { target, main, previousMain } = useSplitPaneStore.getState();
  if (target !== null) closeSplitPane();
  else if (previousMain !== null && !sameSplitTarget(previousMain, main)) {
    openSplitPane(previousMain);
  }
}

export const SPLIT_PANE_SHORTCUT_LABEL = isMacPlatform(navigator.platform) ? "⌘\\" : "Ctrl+\\";

export function isSplitPaneShortcut(event: KeyboardEvent): boolean {
  const mod = isMacPlatform(navigator.platform) ? event.metaKey : event.ctrlKey;
  return (
    mod && !event.shiftKey && !event.altKey && (event.key === "\\" || event.code === "Backslash")
  );
}
