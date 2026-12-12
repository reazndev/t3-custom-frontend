import { createFileRoute } from "@tanstack/react-router";

import { SplitPageRoute } from "../components/SplitThreadPane";
import { RepoPage } from "../components/repo/RepoPage";
import { repoSearchFromUrl } from "../components/repo/repoSearch.logic";

export const Route = createFileRoute("/_chat/repo")({
  validateSearch: repoSearchFromUrl,
  component: RepoRoute,
});

function RepoRoute() {
  return (
    <SplitPageRoute page="repo" search={Route.useSearch()}>
      <RepoPage />
    </SplitPageRoute>
  );
}
