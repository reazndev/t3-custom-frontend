import { EnvironmentId, ProjectId } from "@t3tools/contracts";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

export const REPO_TABS = [
  "all",
  "threads",
  "pull-requests",
  "pipelines",
  "deployments",
  "issues",
] as const;
export type RepoTab = (typeof REPO_TABS)[number];

export interface RepoSearch {
  readonly environmentId?: EnvironmentId | undefined;
  readonly projectId?: ProjectId | undefined;
  readonly tab: RepoTab;
  readonly q?: string | undefined;
}

const decodeEnvironmentId = Schema.decodeUnknownOption(EnvironmentId);
const decodeProjectId = Schema.decodeUnknownOption(ProjectId);
const MAX_QUERY_LENGTH = 200;

// Every optional key is an own key, even when undefined: the router lays these over the parent
// route's unvalidated search, where a key left out would keep its raw value.
export const repoSearchFromUrl = (raw: Record<string, unknown>): RepoSearch => ({
  environmentId: Option.getOrUndefined(decodeEnvironmentId(raw.environmentId)),
  projectId: Option.getOrUndefined(decodeProjectId(raw.projectId)),
  tab: REPO_TABS.find((tab) => tab === raw.tab) ?? "all",
  q: typeof raw.q === "string" && raw.q.trim() ? raw.q.slice(0, MAX_QUERY_LENGTH) : undefined,
});

/** Whether a row matches the filter text, by any of its words: title, number, branch, author. */
export function matchesRepoFilter(
  query: string,
  fields: ReadonlyArray<string | null | undefined>,
): boolean {
  const needle = query.trim().toLowerCase();
  return needle === "" || fields.some((field) => field?.toLowerCase().includes(needle) === true);
}

export const newestFirst = (a: { updatedAt: string }, b: { updatedAt: string }) =>
  b.updatedAt.localeCompare(a.updatedAt);
