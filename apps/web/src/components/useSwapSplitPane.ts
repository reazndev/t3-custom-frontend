import { useNavigate } from "@tanstack/react-router";

import { useStableCallback } from "../hooks/useStableCallback";
import { closeSplitPane, openSplitPane, type SplitTarget } from "../splitPaneStore";
import { buildThreadRouteParams } from "../threadRoutes";
import { issuesSearchFromUrl } from "./issue/issuesSearch.logic";
import { pullRequestsSearchFromUrl } from "./pullRequest/pullRequestsSearch.logic";
import { repoSearchFromUrl } from "./repo/repoSearch.logic";

/** Routes the split pane's view and puts the routed one in the pane. */
export function useSwapSplitPane(target: SplitTarget, main: SplitTarget | null) {
  const navigate = useNavigate();
  return useStableCallback(() => {
    if (main === null) closeSplitPane();
    else openSplitPane(main);
    if (target.kind === "thread") {
      void navigate({
        to: "/$environmentId/$threadId",
        params: buildThreadRouteParams(target.threadRef),
      });
      return;
    }
    const search = target.search as Record<string, unknown>;
    if (target.page === "pull-requests") {
      void navigate({ to: "/pull-requests", search: pullRequestsSearchFromUrl(search) });
    } else if (target.page === "issues") {
      void navigate({ to: "/issues", search: issuesSearchFromUrl(search) });
    } else {
      void navigate({ to: "/repo", search: repoSearchFromUrl(search) });
    }
  });
}
