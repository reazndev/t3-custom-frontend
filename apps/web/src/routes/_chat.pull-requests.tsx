import { createFileRoute } from "@tanstack/react-router";

import { SplitPageRoute } from "../components/SplitThreadPane";
import { PullRequestsPage } from "../components/pullRequest/PullRequestsPage";
import { pullRequestsSearchFromUrl } from "../components/pullRequest/pullRequestsSearch.logic";

export const Route = createFileRoute("/_chat/pull-requests")({
  validateSearch: pullRequestsSearchFromUrl,
  component: PullRequestsRoute,
});

function PullRequestsRoute() {
  return (
    <SplitPageRoute page="pull-requests" search={Route.useSearch()}>
      <PullRequestsPage />
    </SplitPageRoute>
  );
}
