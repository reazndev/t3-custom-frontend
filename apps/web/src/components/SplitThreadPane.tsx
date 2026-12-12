import { useAtomValue } from "@effect/atom-react";
import { threadKey } from "@t3tools/client-runtime/state/entities";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";

import { ComposerHandleContext } from "../composerHandleContext";
import { useDiffPanelStore } from "../diffPanelStore";
import type { SideChatParentPanel } from "../lib/sideChatPane";
import { useRightPanelStore } from "../rightPanelStore";
import { useMediaQuery } from "../hooks/useMediaQuery";
import {
  closeSplitPane,
  isSplitPaneShortcut,
  recordMainView,
  resizeSplitPane,
  sameSplitTarget,
  splitTargetKey,
  toggleSplitPane,
  useSplitPaneStore,
  type SplitPage,
  type SplitTarget,
} from "../splitPaneStore";
import { useQuietThreadShell } from "../state/entities";
import { useEnvironmentShellStatus } from "../state/shell";
import { environmentThreadShells, useEnvironmentThread } from "../state/threads";
import { isThreadRouteSnapshotAuthoritative, resolveThreadRouteRenderState } from "../threadRoutes";
import { useThreadPopout } from "../threadPopoutStore";
import ChatView from "./ChatView";
import { PoppedOutThreadState } from "./ThreadPopoutHost";
import { BackgroundThreadContext } from "./chat/backgroundThread";
import { SubagentPaneHeader } from "./chat/SideThreadPane";
import { SplitPagePane } from "./SplitPagePane";
import { SidebarInset } from "./ui/sidebar";
import { useSwapSplitPane } from "./useSwapSplitPane";

/**
 * A second thread beside the routed one. It draws the thread's chat without its right panel or
 * terminal, like a pop-out window does; anything that needs those moves the thread to the main view.
 */
export function SplitThreadPane(props: {
  readonly threadRef: ScopedThreadRef;
  /** The routed view, which takes this pane's place when the two swap. */
  readonly main: SplitTarget | null;
}) {
  const { threadRef } = props;
  const shell = useQuietThreadShell(threadRef);
  const shellStatus = useEnvironmentShellStatus(threadRef.environmentId);
  const unlistedDetail = useEnvironmentThread(
    shell === null ? threadRef.environmentId : null,
    shell === null ? threadRef.threadId : null,
  );
  const hidden = useAtomValue(environmentThreadShells.hiddenThreadKeysAtom).has(
    threadKey(threadRef),
  );
  const poppedOut = useThreadPopout(threadRef) !== undefined;
  const gone =
    hidden ||
    resolveThreadRouteRenderState({
      bootstrapComplete: isThreadRouteSnapshotAuthoritative(shellStatus),
      serverThreadExists: shell !== null,
      serverThreadDeleted: shell?.deletedAt != null,
      unlistedThreadDetail: unlistedDetail,
      draftThreadExists: false,
    }) === "missing";
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- closes the pane once its thread is deleted, archived or hidden by a tag filter
  useEffect(() => {
    if (gone) closeSplitPane();
  }, [gone]);

  const swapWithMain = useSwapSplitPane({ kind: "thread", threadRef }, props.main);

  // A file, pull request, preview or diff opened from this pane lands in the thread's right panel,
  // which only the main view draws.
  const key = threadKey(threadRef);
  const panelOpen = useRightPanelStore((state) => state.byThreadKey[key]?.isOpen === true);
  const panelActions = useRightPanelStore((state) => state.userActionRevisionByThreadKey[key] ?? 0);
  const [panelActionsAtOpen] = useState(panelActions);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- moves the thread to the main view when this pane opens something in the right panel
  useEffect(() => {
    if (panelOpen && panelActions !== panelActionsAtOpen) swapWithMain();
  }, [panelActions, panelActionsAtOpen, panelOpen, swapWithMain]);

  if (gone) return null;
  const panel: SideChatParentPanel = {
    hostRef: threadRef,
    openToolDiff: (target) => {
      useDiffPanelStore.getState().selectToolCall(threadRef, target);
      useRightPanelStore.getState().open(threadRef, "diff");
    },
    runShellCommand: swapWithMain,
  };
  return (
    // The attribute is how the embedded chat knows the keyboard is meant for it.
    <section data-side-chat-pane data-split-pane className="flex min-h-0 min-w-0 flex-col">
      <SubagentPaneHeader
        title={shell?.title ?? ""}
        onOpenInMainView={swapWithMain}
        onClose={closeSplitPane}
      />
      <div data-split-pane-body className="flex min-h-0 flex-1 flex-col">
        {poppedOut ? (
          <PoppedOutThreadState threadRef={threadRef} />
        ) : (
          <BackgroundThreadContext value>
            <ComposerHandleContext value={null}>
              <ChatView
                key={key}
                environmentId={threadRef.environmentId}
                threadId={threadRef.threadId}
                routeKind="server"
                embedded={panel}
              />
            </ComposerHandleContext>
          </BackgroundThreadContext>
        )}
      </div>
    </section>
  );
}

/** A page's route: the page, with the split pane beside it as a thread has. */
export function SplitPageRoute(props: {
  readonly page: SplitPage;
  readonly search: object;
  readonly children: ReactNode;
}) {
  return (
    <SidebarInset className="h-dvh min-h-0 overflow-hidden overscroll-y-none">
      <SplitPaneLayout
        main={{ kind: "page", page: props.page, search: props.search }}
        background={false}
      >
        {props.children}
      </SplitPaneLayout>
    </SidebarInset>
  );
}

/**
 * The routed view, with the split view beside it when one is open. The pane hides, without
 * closing, while the routed view is the split one, on narrow screens, and behind a modal page.
 */
export function SplitPaneLayout(props: {
  readonly main: SplitTarget | null;
  readonly background: boolean;
  readonly children: ReactNode;
}) {
  const target = useSplitPaneStore((state) => state.target);
  const fraction = useSplitPaneStore((state) => state.fraction);
  const wide = useMediaQuery("md");
  const rowRef = useRef<HTMLDivElement>(null);
  const mainKey = props.main === null ? null : splitTargetKey(props.main);
  const mainSearch = props.main?.kind === "page" ? props.main.search : null;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- remembers the view routed before this one, which the shortcut opens beside it
  useEffect(() => {
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- the key and search stand for the target, which is a new object on each render
    recordMainView(props.main);
  }, [mainKey, mainSearch]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- listens for the split shortcut while a thread view is in front
  useEffect(() => {
    if (props.background) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || !isSplitPaneShortcut(event)) return;
      event.preventDefault();
      toggleSplitPane();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [props.background]);
  if (target === null || !wide || props.background || sameSplitTarget(target, props.main)) {
    return props.children;
  }

  const startResize = (event: PointerEvent<HTMLDivElement>) => {
    const row = rowRef.current;
    if (row === null) return;
    event.preventDefault();
    const handle = event.currentTarget;
    handle.setPointerCapture(event.pointerId);
    const bounds = row.getBoundingClientRect();
    const move = (moveEvent: globalThis.PointerEvent) =>
      resizeSplitPane((bounds.right - moveEvent.clientX) / bounds.width);
    const stop = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", stop);
      handle.removeEventListener("pointercancel", stop);
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", stop);
    handle.addEventListener("pointercancel", stop);
  };

  return (
    <div ref={rowRef} data-split-row className="flex min-h-0 flex-1">
      {/* The main chat pins its titlebar controls to the window's corner. Layout containment makes
          this column their box, so they stay over the main chat instead of the split one. */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col [contain:layout]">{props.children}</div>
      <div
        role="separator"
        aria-orientation="vertical"
        data-split-handle
        className="w-1.5 shrink-0 cursor-col-resize"
        onPointerDown={startResize}
        onDoubleClick={() => resizeSplitPane(0.5)}
      />
      <div className="flex min-h-0 shrink-0 flex-col" style={{ width: `${fraction * 100}%` }}>
        {target.kind === "thread" ? (
          <SplitThreadPane threadRef={target.threadRef} main={props.main} />
        ) : (
          <SplitPagePane target={target} main={props.main} />
        )}
      </div>
    </div>
  );
}
