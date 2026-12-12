import { createFileRoute } from "@tanstack/react-router";

import { SplitPageRoute } from "../components/SplitThreadPane";
import { IssuesPage } from "../components/issue/IssuesPage";
import { issuesSearchFromUrl } from "../components/issue/issuesSearch.logic";

export const Route = createFileRoute("/_chat/issues")({
  validateSearch: issuesSearchFromUrl,
  component: IssuesRoute,
});

function IssuesRoute() {
  return (
    <SplitPageRoute page="issues" search={Route.useSearch()}>
      <IssuesPage />
    </SplitPageRoute>
  );
}
