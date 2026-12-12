import { useGT } from "gt-react";
import { lazy, Suspense, useState, type PointerEvent } from "react";

import { trackRequiredChunkLoad } from "../lib/chunkReloadGuard";
import { useProjects, useThreadShell } from "../state/entities";
import {
  closeSplitPane,
  resetSplitPageListWidth,
  resizeSplitPageList,
  setSplitPaneFollowThread,
  updateSplitPageSearch,
  useSplitPaneStore,
  type SplitTarget,
} from "../splitPaneStore";
import { Button } from "./ui/button";
import { SubagentPaneHeader } from "./chat/SideThreadPane";
import { PageSidebarSlotContext } from "./PageSidebar";
import { trackPointerDrag } from "./pointerDrag";
import { SplitPanePageContext } from "./splitPanePage";
import { sameProjectScope, searchScopedToProject } from "./splitPaneFollow.logic";
import { useSwapSplitPane } from "./useSwapSplitPane";

const PullRequestsPage = lazy(() =>
  trackRequiredChunkLoad(() => import("./pullRequest/PullRequestsPage")).then((module) => ({
    default: module.PullRequestsPage,
  })),
);
const RepoPage = lazy(() =>
  trackRequiredChunkLoad(() => import("./repo/RepoPage")).then((module) => ({
    default: module.RepoPage,
  })),
);
const IssuesPage = lazy(() =>
  trackRequiredChunkLoad(() => import("./issue/IssuesPage")).then((module) => ({
    default: module.IssuesPage,
  })),
);

/** A page beside the routed view, with its list in the pane instead of the app sidebar. */
export function SplitPagePane(props: {
  readonly target: Extract<SplitTarget, { kind: "page" }>;
  readonly main: SplitTarget | null;
}) {
  const { target } = props;
  const gt = useGT();
  const [listSlot, setListSlot] = useState<HTMLElement | null>(null);
  const followThread = useSplitPaneStore((state) => state.followThread);
  const listWidth = useSplitPaneStore((state) => state.listWidth);
  const projects = useProjects();
  const mainThreadRef = props.main?.kind === "thread" ? props.main.threadRef : null;
  // A draft has no shell yet, so the page keeps the scope it last showed.
  const followed = useThreadShell(followThread ? mainThreadRef : null);
  const search =
    followed === null
      ? target.search
      : searchScopedToProject(
          target.page,
          target.search,
          { environmentId: followed.environmentId, id: followed.projectId },
          projects,
        );
  const swapWithMain = useSwapSplitPane({ ...target, search }, props.main);
  // Choosing another project in the page stops following, so the choice sticks.
  const updateSearch = (update: (previous: object) => object) => {
    const next = update(search);
    if (followed !== null && !sameProjectScope(target.page, next, search)) {
      setSplitPaneFollowThread(false);
    }
    updateSplitPageSearch(() => next);
  };
  const startListResize = (event: PointerEvent<HTMLDivElement>) => {
    if (listSlot === null) return;
    const left = listSlot.getBoundingClientRect().left;
    trackPointerDrag(event, (clientX) => resizeSplitPageList(clientX - left));
  };
  return (
    <section data-side-chat-pane data-split-pane className="flex min-h-0 min-w-0 flex-1 flex-col">
      <SubagentPaneHeader
        title={
          target.page === "pull-requests"
            ? gt`Pull requests`
            : target.page === "issues"
              ? gt`Issues`
              : gt`Repository`
        }
        trailing={
          mainThreadRef === null ? null : (
            <Button
              size="xs"
              variant={followThread ? "secondary" : "ghost-muted"}
              aria-pressed={followThread}
              onClick={() => setSplitPaneFollowThread(!followThread)}
            >
              {gt`Follow thread`}
            </Button>
          )
        }
        onOpenInMainView={swapWithMain}
        onClose={closeSplitPane}
      />
      <div className="flex min-h-0 flex-1">
        {target.page === "repo" ? null : (
          <>
            {/* A page leaves the slot empty when it shows its list as a table, which hides the column. */}
            <div
              ref={setListSlot}
              style={{ width: listWidth }}
              className="peer flex shrink-0 flex-col overflow-hidden border-e border-border/60 empty:hidden"
            />
            <div
              role="separator"
              aria-orientation="vertical"
              className="relative z-10 -ms-1 w-1.5 shrink-0 cursor-col-resize peer-empty:hidden"
              onPointerDown={startListResize}
              onDoubleClick={resetSplitPageListWidth}
            />
          </>
        )}
        <SplitPanePageContext value={{ search, updateSearch }}>
          <PageSidebarSlotContext value={listSlot}>
            <Suspense fallback={null}>
              {target.page === "pull-requests" ? (
                <PullRequestsPage />
              ) : target.page === "issues" ? (
                <IssuesPage />
              ) : (
                <RepoPage />
              )}
            </Suspense>
          </PageSidebarSlotContext>
        </SplitPanePageContext>
      </div>
    </section>
  );
}
