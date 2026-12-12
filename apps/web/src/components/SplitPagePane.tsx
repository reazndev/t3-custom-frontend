import { useGT } from "gt-react";
import { lazy, Suspense, useState } from "react";

import { trackRequiredChunkLoad } from "../lib/chunkReloadGuard";
import { closeSplitPane, updateSplitPageSearch, type SplitTarget } from "../splitPaneStore";
import { SubagentPaneHeader } from "./chat/SideThreadPane";
import { PageSidebarSlotContext } from "./PageSidebar";
import { SplitPanePageContext } from "./splitPanePage";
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
  const swapWithMain = useSwapSplitPane(target, props.main);
  const [listSlot, setListSlot] = useState<HTMLElement | null>(null);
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
        onOpenInMainView={swapWithMain}
        onClose={closeSplitPane}
      />
      <div className="flex min-h-0 flex-1">
        {target.page === "repo" ? null : (
          <div
            ref={setListSlot}
            className="flex w-64 shrink-0 flex-col overflow-hidden border-e border-border/60"
          />
        )}
        <SplitPanePageContext
          value={{ search: target.search, updateSearch: updateSplitPageSearch }}
        >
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
