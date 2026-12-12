import { scopeProjectRef, scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentProject } from "@t3tools/client-runtime/state/models";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { useAtomValue } from "@effect/atom-react";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { T, useGT, useMessages } from "gt-react";
import { PlusIcon } from "lucide-react";
import { use, type ReactNode } from "react";

import {
  readLastUsedProjectKey,
  resolveDefaultProjectRef,
  useNewThreadHandler,
} from "~/hooks/useHandleNewThread";
import { ensureLocalApi, readLocalApi } from "~/localApi";
import { useOpenIssueLink } from "~/lib/openIssueLink";
import { ISSUES_PANEL_REF } from "~/rightPanelStore";
import { useIssuesSupported, usePullRequestsSupported } from "~/state/environments";
import { useProjects, useThreadShellsForProjectRefs } from "~/state/entities";
import { useIssueList } from "~/state/issues";
import {
  pullRequestEnvironment,
  usePullRequestList,
  usePullRequestListStats,
} from "~/state/pullRequests";
import { useEnvironmentQuery } from "~/state/query";
import { useAtomCommand } from "~/state/use-atom-command";
import { buildThreadRouteParams } from "~/threadRoutes";
import { useUiStateStore } from "~/uiStateStore";
import { ProjectScopePicker } from "../ProjectScopePicker";
import {
  groupPullRequestsByInvolvement,
  pullRequestDiffStatKey,
  type EnvironmentPullRequestEntry,
} from "../pullRequest/pullRequestList.logic";
import { PullRequestSearchInput } from "../pullRequest/PullRequestListFilters";
import { readPullRequestListPreferences } from "../pullRequest/pullRequestListPreferences";
import { SplitPanePageContext } from "../splitPanePage";
import { Button } from "../ui/button";
import { RefreshIcon } from "../ui/refresh-icon";
import { Toggle, ToggleGroup } from "../ui/toggle-group";
import {
  RepoIssueRow,
  RepoPipelineRow,
  RepoPullRequestRow,
  RepoSection,
  RepoTableFrame,
  RepoThreadRow,
} from "./RepoRows";
import {
  matchesRepoFilter,
  newestFirst,
  REPO_TABS,
  repoSearchFromUrl,
  type RepoSearch,
  type RepoTab,
} from "./repoSearch.logic";

const LIST_LIMIT = 50;

/** One project at a glance: its open threads, pull requests, issues, and finished threads. */
export function RepoPage() {
  const navigate = useNavigate();
  const splitPane = use(SplitPanePageContext);
  const routeSearch = useSearch({ from: "/_chat/repo", shouldThrow: false });
  const search =
    splitPane === null && routeSearch !== undefined
      ? routeSearch
      : repoSearchFromUrl((splitPane?.search ?? {}) as Record<string, unknown>);
  const updateSearch = (patch: Partial<RepoSearch>) => {
    const next = { ...search, ...patch };
    if (splitPane === null) void navigate({ to: "/repo", search: next, replace: true });
    else splitPane.updateSearch(() => next);
  };

  const projectOrder = useUiStateStore((store) => store.projectOrder);
  const projects = useProjects().filter(
    (project) => project.archivedAt == null && !project.isScratch,
  );
  const fallback = resolveDefaultProjectRef(projects, projectOrder, readLastUsedProjectKey());
  const project =
    projects.find(
      (candidate) =>
        candidate.id === search.projectId && candidate.environmentId === search.environmentId,
    ) ??
    projects.find(
      (candidate) =>
        candidate.id === fallback?.projectId && candidate.environmentId === fallback.environmentId,
    ) ??
    null;

  return (
    <div className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto">
      {project === null ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-1 p-8 text-center">
          <p className="text-sm font-medium text-foreground">
            <T>No projects yet</T>
          </p>
          <p className="text-sm text-muted-foreground">
            <T>Add a project to see its threads, pull requests, and issues here.</T>
          </p>
        </div>
      ) : (
        <RepoView
          key={`${project.environmentId}:${project.id}`}
          project={project}
          projects={projects}
          search={search}
          onSearchChange={updateSearch}
        />
      )}
    </div>
  );
}

function RepoView(props: {
  readonly project: EnvironmentProject;
  readonly projects: ReadonlyArray<EnvironmentProject>;
  readonly search: RepoSearch;
  readonly onSearchChange: (patch: Partial<RepoSearch>) => void;
}) {
  const gt = useGT();
  const resolve = useMessages();
  const navigate = useNavigate();
  const newThread = useNewThreadHandler();
  const openIssueLink = useOpenIssueLink(undefined, ISSUES_PANEL_REF);
  const { project, search } = props;
  const environmentId = project.environmentId;
  const query = search.q ?? "";

  const threads = useThreadShellsForProjectRefs([scopeProjectRef(environmentId, project.id)])
    .filter((thread) => thread.archivedAt === null && thread.deletedAt === null)
    .filter((thread) => matchesRepoFilter(query, [thread.title, thread.branch]))
    .toSorted(newestFirst);
  const openThreads = threads.filter((thread) => thread.settledOverride !== "settled");
  const finishedThreads = threads.filter((thread) => thread.settledOverride === "settled");

  const pullRequestsSupported = usePullRequestsSupported();
  const pullRequestList = usePullRequestList(
    pullRequestsSupported
      ? [
          {
            environmentId,
            input: { state: "open", involvement: "all", projectId: project.id, limit: LIST_LIMIT },
          },
        ]
      : [],
  );
  const pullRequests = (pullRequestList.data?.entries ?? [])
    .filter((entry) =>
      matchesRepoFilter(query, [
        entry.title,
        `#${entry.number}`,
        entry.headBranch,
        entry.author?.login,
        entry.author?.name,
      ]),
    )
    .toSorted(newestFirst);
  const statsRefs = pullRequests
    .filter((entry) => entry.additions === 0 && entry.deletions === 0)
    .map(({ projectId, host, repository, number }) => ({ projectId, host, repository, number }));
  const statsQuery = usePullRequestListStats(
    statsRefs.length === 0 ? [] : [{ environmentId, input: { refs: statsRefs } }],
  );
  const statsByKey = new Map(
    (statsQuery.stats ?? []).map((stat) => [pullRequestDiffStatKey(stat), stat]),
  );
  const statOf = (entry: EnvironmentPullRequestEntry) =>
    entry.additions > 0 || entry.deletions > 0
      ? entry
      : statsByKey.get(pullRequestDiffStatKey({ ...entry, environmentId }));

  const issuesSupported = useIssuesSupported();
  const issueList = useIssueList(
    issuesSupported
      ? [
          {
            environmentId,
            input: {
              state: "open",
              involvement: "all",
              projectId: project.id,
              limit: LIST_LIMIT,
              sort: "updated",
            },
          },
        ]
      : [],
  );
  const issues = issueList.answers
    .flatMap(([, result]) => result.entries)
    .filter((entry) =>
      matchesRepoFilter(query, [
        entry.title,
        entry.displayKey,
        entry.author?.login,
        ...entry.labels.map((label) => label.name),
      ]),
    )
    .toSorted(newestFirst);

  const pipelineQuery = useEnvironmentQuery(
    pullRequestsSupported
      ? pullRequestEnvironment.pipelineRuns({ environmentId, input: { projectId: project.id } })
      : null,
    resolve,
  );
  const pipelineRuns = (pipelineQuery.data?.runs ?? []).filter((run) =>
    matchesRepoFilter(query, [run.title, run.workflow, run.branch, `#${run.runNumber}`]),
  );
  const canRerun = useAtomValue(
    pullRequestEnvironment.rerunPipelineRun.permissionAtom(environmentId),
  );
  const rerunPipelineRun = useAtomCommand(pullRequestEnvironment.rerunPipelineRun);

  const refreshing = pullRequestList.isPending || issueList.isPending || pipelineQuery.isPending;
  const refresh = () => {
    pullRequestList.refresh();
    issueList.refresh();
    pipelineQuery.refresh();
  };

  const openThread = (thread: EnvironmentThreadShell) =>
    void navigate({
      to: "/$environmentId/$threadId",
      params: buildThreadRouteParams(scopeThreadRef(thread.environmentId, thread.id)),
    });
  const openPullRequest = (entry: EnvironmentPullRequestEntry) =>
    void navigate({
      to: "/pull-requests",
      search: {
        ...readPullRequestListPreferences(),
        repository: entry.repository,
        number: entry.number,
        selectedProjectId: entry.projectId,
        selectedEnvironmentId: environmentId,
        selectedHost: entry.host,
      },
    });

  const tab = search.tab;
  const shows = (section: RepoTab) => tab === "all" || tab === section;
  const tabCounts: Record<RepoTab, number | null> = {
    all: null,
    threads: openThreads.length + finishedThreads.length,
    "pull-requests": pullRequestsSupported ? pullRequests.length : null,
    pipelines: pullRequestsSupported ? pipelineRuns.length : null,
    issues: issuesSupported ? issues.length : null,
  };
  const tabLabels: Record<RepoTab, string> = {
    all: gt({ context: "repository page tab" })`All`,
    threads: gt`Threads`,
    "pull-requests": gt`Pull requests`,
    pipelines: gt`CI/CD`,
    issues: gt`Issues`,
  };
  const listPlaceholder = (
    list: { readonly isPending: boolean; readonly error: string | null },
    count: number,
    retry: () => void,
    empty: string,
  ): ReactNode =>
    count > 0 ? null : list.error !== null ? (
      <span className="flex items-center gap-2">
        {list.error}
        <Button size="xs" variant="outline" onClick={retry}>
          <T>Retry</T>
        </Button>
      </span>
    ) : list.isPending ? (
      gt`Loading…`
    ) : (
      empty
    );
  const pullRequestError = pullRequestList.error?.message ?? null;
  const pullRequestRows = (entries: ReadonlyArray<EnvironmentPullRequestEntry>) =>
    entries.map((entry) => (
      <RepoPullRequestRow
        key={`${entry.host}:${entry.repository}#${entry.number}`}
        entry={entry}
        stat={statOf(entry)}
        onOpen={() => openPullRequest(entry)}
      />
    ));

  return (
    <RepoTableFrame
      header={
        <>
          <ProjectScopePicker
            label={gt`Repository`}
            projects={props.projects}
            value={project}
            allowAll={false}
            onChange={(next) =>
              next &&
              props.onSearchChange({ projectId: next.id, environmentId: next.environmentId })
            }
          />
          <span className="min-w-0 flex-1" />
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={gt`Refresh repository`}
            onClick={refresh}
            disabled={refreshing}
          >
            <RefreshIcon size="md" refreshing={refreshing} />
          </Button>
          <Button
            size="sm"
            onClick={() => void newThread(scopeProjectRef(environmentId, project.id))}
          >
            <PlusIcon aria-hidden />
            {gt`New thread`}
          </Button>
        </>
      }
      controls={
        <>
          <ToggleGroup
            size="segmented"
            variant="segmented"
            aria-label={gt`Repository sections`}
            value={[tab]}
            onValueChange={(next) => {
              const nextTab = REPO_TABS.find((value) => value === next[0]);
              if (nextTab) props.onSearchChange({ tab: nextTab });
            }}
          >
            {REPO_TABS.filter((value) => tabCounts[value] !== null || value === "all").map(
              (value) => (
                <Toggle key={value} value={value}>
                  {tabLabels[value]}
                  {tabCounts[value] !== null ? (
                    <span className="text-muted-foreground tabular-nums">{tabCounts[value]}</span>
                  ) : null}
                </Toggle>
              ),
            )}
          </ToggleGroup>
          <span className="min-w-0 flex-1" />
          <div className="w-56">
            <PullRequestSearchInput
              value={query}
              label={gt`Filter repository`}
              placeholder={gt`Filter…`}
              onChange={(q) => props.onSearchChange({ q: q.trim() ? q : undefined })}
              onSubmit={(q) => props.onSearchChange({ q: q.trim() ? q : undefined })}
            />
          </div>
        </>
      }
    >
      {shows("threads") ? (
        <RepoSection
          title={gt`Open threads`}
          columns="threads"
          count={openThreads.length}
          placeholder={openThreads.length === 0 ? gt`No open threads.` : null}
        >
          {openThreads.map((thread) => (
            <RepoThreadRow key={thread.id} thread={thread} onOpen={() => openThread(thread)} />
          ))}
        </RepoSection>
      ) : null}

      {pullRequestsSupported && shows("pull-requests") ? (
        tab === "pull-requests" && pullRequests.length > 0 ? (
          groupPullRequestsByInvolvement(pullRequests, pullRequestList.data?.viewers ?? {}).map(
            (group) => (
              <RepoSection
                key={group.key}
                title={resolve(group.label)}
                columns="pullRequests"
                count={group.entries.length}
              >
                {pullRequestRows(group.entries)}
              </RepoSection>
            ),
          )
        ) : (
          <RepoSection
            title={gt`Open pull requests`}
            columns="pullRequests"
            count={pullRequests.length}
            placeholder={listPlaceholder(
              { isPending: pullRequestList.isPending, error: pullRequestError },
              pullRequests.length,
              pullRequestList.retry,
              gt`No open pull requests.`,
            )}
          >
            {pullRequestRows(pullRequests)}
          </RepoSection>
        )
      ) : null}

      {pullRequestsSupported && shows("pipelines") ? (
        <RepoSection
          title={gt`CI/CD`}
          columns="pipelines"
          count={pipelineRuns.length}
          placeholder={listPlaceholder(
            pipelineQuery,
            pipelineRuns.length,
            pipelineQuery.refresh,
            gt`No pipeline runs.`,
          )}
        >
          {pipelineRuns.map((run) => (
            <RepoPipelineRow
              key={run.id}
              run={run}
              onOpen={() => void ensureLocalApi().shell.openExternal(run.url)}
              onRerun={
                canRerun && (run.status === "failure" || run.status === "cancelled")
                  ? () =>
                      void rerunPipelineRun({
                        environmentId,
                        input: { projectId: project.id, runId: run.id, failedOnly: true },
                      })
                  : undefined
              }
            />
          ))}
        </RepoSection>
      ) : null}

      {issuesSupported && shows("issues") ? (
        <RepoSection
          title={gt`Open issues`}
          columns="issues"
          count={issues.length}
          placeholder={listPlaceholder(
            issueList,
            issues.length,
            issueList.retry,
            gt`No open issues.`,
          )}
        >
          {issues.map((entry) => (
            <RepoIssueRow
              key={`${entry.host}:${entry.scope}:${entry.key}`}
              entry={entry}
              onOpen={(event) => {
                if (!openIssueLink(event, entry.url, environmentId)) {
                  void readLocalApi()?.shell.openExternal(entry.url);
                }
              }}
            />
          ))}
        </RepoSection>
      ) : null}

      {shows("threads") ? (
        <RepoSection
          title={gt`Finished threads`}
          columns="threads"
          count={finishedThreads.length}
          defaultOpen={tab === "threads"}
          placeholder={finishedThreads.length === 0 ? gt`No finished threads.` : null}
        >
          {finishedThreads.map((thread) => (
            <RepoThreadRow key={thread.id} thread={thread} onOpen={() => openThread(thread)} />
          ))}
        </RepoSection>
      ) : null}
    </RepoTableFrame>
  );
}
