import type { EnvironmentId, ProjectId } from "@t3tools/contracts";

import type { SplitPage } from "../splitPaneStore";

interface ProjectRef {
  readonly environmentId: EnvironmentId;
  readonly id: ProjectId;
}

const scopeKeys = (page: SplitPage): ReadonlyArray<string> =>
  page === "issues" ? ["hideProjects"] : ["environmentId", "projectId"];

/** A page's search narrowed to one project, written in the scope fields that page reads. */
export function searchScopedToProject(
  page: SplitPage,
  search: object,
  project: ProjectRef,
  projects: ReadonlyArray<ProjectRef>,
): object {
  // The Issues page names its scope by the projects it hides.
  if (page === "issues") {
    return {
      ...search,
      hideProjects: projects
        .filter((other) => other.environmentId !== project.environmentId || other.id !== project.id)
        .map((other) => [other.environmentId, other.id] as const),
    };
  }
  return { ...search, environmentId: project.environmentId, projectId: project.id };
}

/** Whether two searches of a page name the same project scope. */
export function sameProjectScope(page: SplitPage, a: object, b: object): boolean {
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  return scopeKeys(page).every((key) => JSON.stringify(left[key]) === JSON.stringify(right[key]));
}
