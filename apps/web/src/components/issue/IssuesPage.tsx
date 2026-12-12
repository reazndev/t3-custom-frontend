import { useAtom, useAtomValue } from "@effect/atom-react";
import {
  applyIssueContinuations,
  groupIssues,
  holdIssuePages,
  issueCursorsForHost,
  issueMoreFailureForHost,
  issueFilterScopes,
  issueTrackerKey,
  createIssuePageRereader,
  type HeldIssuePage,
} from "@t3tools/client-runtime/issue-list";
import { issueTrackerDetailText } from "@t3tools/client-runtime/state/issue-trackers";
import { issueEntryKey } from "@t3tools/client-runtime/state/issues";
import type {
  EnvironmentId,
  IssueInvolvement,
  IssueListCursors,
  IssueListInput,
  IssueListSort,
  IssueListState,
  IssueTrackerKind,
  IssueTrackerSummary,
  ProjectId,
} from "@t3tools/contracts";
import { useNavigate, useSearch } from "@tanstack/react-router";
import {
  AtSignIcon,
  CalendarArrowDownIcon,
  CircleCheckIcon,
  ClockIcon,
  LayersIcon,
  PenLineIcon,
  Plug2Icon,
  UserCheckIcon,
  UsersIcon,
} from "lucide-react";
import { Atom } from "effect/reactivity";
import { msg, part, plural, T, useGT, useMessages, Var } from "gt-react";
import {
  Fragment,
  use,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { RefreshIcon } from "~/components/ui/refresh-icon";
import { IssueDetailPanel } from "~/components/issue/IssueDetailPanel";
import {
  IssueAttentionCard,
  IssueSidebarList,
  issueTrackerGroupName,
  type IssueRowTarget,
} from "~/components/issue/IssueSidebarList";
import { RepoIssueRow, RepoSection, RepoTableFrame } from "~/components/repo/RepoRows";
import { issuesNeedingAttention } from "~/components/issue/issueAttention.logic";
import {
  issuePanelReference,
  useIssueIntentPrefetch,
} from "~/components/issue/useIssueIntentPrefetch";
import {
  issueListPreferences,
  writeIssueListPreferences,
  type IssueListPreferences,
} from "~/components/issue/issueListPreferences";
import { IssueGlyph, issueTrackerPresentation } from "~/components/issue/issuePresentation";
import { PullRequestDetailPanel } from "~/components/pullRequest/PullRequestDetailPanel";
import { PullRequestMarkdownPanelContext } from "~/components/pullRequest/PullRequestMarkdown";
import { PullRequestListGhost } from "~/components/pullRequest/PullRequestGhosts";
import {
  pullRequestProjectKey,
  PullRequestSearchInput,
  type PullRequestFilterOption,
} from "~/components/pullRequest/PullRequestListFilters";
import { m, type MessageResolver, type Unresolved } from "~/i18n/messages";
import { resolveFilterOptions } from "../pullRequest/pullRequestListOptions";
import { IssueFiltersMenu } from "./IssueListFilterPickers";
import { issueFilterProjects, issueListTargets, issueProjectKeys } from "./issuesSearch.logic";
import { ISSUE_SAVED_VIEWS } from "./issueSavedViews";
import { SavedViewsMenu } from "~/components/SavedViewsMenu";
import { PageSidebar } from "~/components/PageSidebar";
import { isKeyForView, SplitPanePageContext } from "~/components/splitPanePage";
import { issuesSearchFromUrl } from "./issuesSearch.logic";
import { ProjectScopePicker } from "~/components/ProjectScopePicker";
import { PullRequestsUnavailableState } from "~/components/pullRequest/PullRequestsUnavailableState";
import { Button } from "~/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "~/components/ui/empty";
import { DetailPageEmpty } from "~/components/DetailPage";
import { SidebarGroup, useCloseMobileSidebar } from "~/components/ui/sidebar";
import { Toggle, ToggleGroup } from "~/components/ui/toggle-group";
import { isCommandPaletteOpen } from "~/commandPaletteBus";
import { isElectron } from "~/env";
import { useActiveCopyReferenceReader } from "~/hooks/useActiveCopyReferenceTarget";
import { useNowMinute } from "~/hooks/useNowMinute";
import { useLiveRefresh } from "~/hooks/useLiveRefresh";
import { copyActiveReference } from "~/lib/copyThreadReference";
import { resolveShortcutCommand } from "~/keybindings";
import { isRightPanelShortcutBlockedByContextMenu } from "~/shortcuts/rightPanelShortcuts";
import { isTerminalFocused } from "~/lib/terminalFocus";
import { workspaceAreaProps } from "~/lib/workspaceFocus";
import {
  ISSUES_PANEL_REF,
  selectActiveRightPanelSurface,
  selectSelectedRightPanelSurface,
  selectThreadRightPanelState,
  useRightPanelStore,
  type PullRequestSurface,
  type RightPanelSurface,
} from "~/rightPanelStore";
import { useAtomCommand } from "~/state/use-atom-command";
import { squashAtomCommandFailure } from "@t3tools/client-runtime/state/runtime";
import { useProjects } from "~/state/entities";
import { useEnvironments, useIssuesSupported } from "~/state/environments";
import { issueEnvironment, useIssueList } from "~/state/issues";
import { useDebouncedValue } from "~/state/queries";
import { primaryServerKeybindingsAtom } from "~/state/server";
import { TYPE_TO_FOCUS_FLOATING_LAYER_SELECTOR } from "~/components/chat/composerFocusRedirect";

export interface IssuesSearch extends IssueListPreferences {
  readonly selectedEnvironmentId?: EnvironmentId | undefined;
  readonly selectedProjectId?: ProjectId | undefined;
  /** Part of the panel tab's identity, so a link reopens the tab a row press opened. */
  readonly selectedHost?: string | undefined;
  readonly tracker?: string | undefined;
  readonly scope?: string | undefined;
  readonly key?: string | undefined;
}

const STATE_TABS = [
  { value: "open", label: msg({ context: "issue state" })`Open`, Icon: IssueGlyph.issue },
  { value: "closed", label: msg({ context: "issue state" })`Closed`, Icon: CircleCheckIcon },
  { value: "all", label: msg({ context: "issue filter" })`All`, Icon: LayersIcon },
] as const satisfies ReadonlyArray<Unresolved<PullRequestFilterOption<IssueListState>>>;

const INVOLVEMENT_TABS = [
  { value: "all", label: msg({ context: "issue filter" })`Everyone`, Icon: UsersIcon },
  { value: "assigned", label: msg("Assigned to me"), Icon: UserCheckIcon },
  { value: "authored", label: msg("Opened by me"), Icon: PenLineIcon },
  { value: "mentioned", label: msg("Mentioning me"), Icon: AtSignIcon },
] as const satisfies ReadonlyArray<Unresolved<PullRequestFilterOption<IssueInvolvement>>>;

const SORT_OPTIONS = [
  { value: "updated", label: msg("Recently updated"), Icon: ClockIcon },
  {
    value: "created",
    label: msg({ context: "sort order" })`Newest`,
    Icon: CalendarArrowDownIcon,
  },
] as const satisfies ReadonlyArray<Unresolved<PullRequestFilterOption<IssueListSort>>>;

const PAGE_SIZE = 50;

function getShortcutContext() {
  return {
    terminalFocus: isTerminalFocused(),
    terminalOpen: false,
    previewFocus: false,
    previewOpen: false,
    modelPickerOpen: false,
    isWeb: !isElectron,
    isDesktop: isElectron,
  };
}

function hostOptionsFor(
  trackers: ReadonlyArray<IssueTrackerSummary>,
  chosen: string | undefined,
  resolve: MessageResolver,
) {
  const hosts = new Map<string, IssueTrackerSummary>();
  const ordered = [...trackers].sort((a, b) =>
    issueTrackerKey(a).localeCompare(issueTrackerKey(b)),
  );
  for (const tracker of ordered) {
    const existing = hosts.get(tracker.host);
    if (existing === undefined || (!existing.configured && tracker.configured))
      hosts.set(tracker.host, tracker);
  }
  return [
    { value: "", label: resolve(msg({ context: "issue filter" })`All`), Icon: Plug2Icon },
    // A remembered host no project is on any more stays listed, so the filter can be taken off.
    ...(chosen !== undefined && !hosts.has(chosen)
      ? [{ value: chosen, label: chosen, Icon: Plug2Icon }]
      : []),
    ...[...hosts.values()].map((tracker) => ({
      value: tracker.host,
      label:
        hosts.size > 1 && issueTrackerPresentation(tracker.tracker).providerName === tracker.host
          ? tracker.host
          : `${issueTrackerPresentation(tracker.tracker).providerName} (${tracker.host})`,
      Icon: issueTrackerPresentation(tracker.tracker).Icon,
      ...(tracker.configured
        ? {}
        : {
            unavailable:
              tracker.detail === null
                ? resolve(msg("Unavailable"))
                : issueTrackerDetailText(tracker.detail, resolve),
          }),
    })),
  ];
}

export function IssuesPage() {
  const gt = useGT();
  const resolve = useMessages();
  const navigate = useNavigate({ from: "/issues" });
  const splitPane = use(SplitPanePageContext);
  const inSplitPane = splitPane !== null;
  const routeSearch = useSearch({ from: "/_chat/issues", shouldThrow: false });
  const search =
    splitPane === null && routeSearch !== undefined
      ? routeSearch
      : issuesSearchFromUrl((splitPane?.search ?? {}) as Record<string, unknown>);
  const { environments } = useEnvironments();
  const projects = useProjects();
  const issuesSupported = useIssuesSupported();
  const keybindings = useAtomValue(primaryServerKeybindingsAtom);

  const capableEnvironments = environments.filter(
    (environment) => environment.serverConfig?.environment.capabilities.issues === true,
  );
  const environmentLabels = new Map(environments.map((e) => [e.environmentId, e.label] as const));
  const filterProjects = issueFilterProjects(
    projects.filter((project) =>
      capableEnvironments.some((e) => e.environmentId === project.environmentId),
    ),
    environmentLabels,
  );
  const hiddenProjects = issueProjectKeys(search.hideProjects);

  const debouncedQuery = useDebouncedValue(search.q ?? "", 300);
  const listInput: IssueListInput = {
    state: search.status,
    involvement: search.who,
    limit: PAGE_SIZE,
    ...(search.host ? { host: search.host } : {}),
    ...(debouncedQuery ? { query: debouncedQuery } : {}),
    ...(search.label?.length ? { labels: search.label } : {}),
    ...(search.assignee ? { assignee: search.assignee } : {}),
    ...(search.order ? { sort: search.order } : {}),
  };
  const everyProjectHidden =
    filterProjects.length > 0 &&
    filterProjects.every((project) => hiddenProjects.has(pullRequestProjectKey(project)));
  const targets = everyProjectHidden
    ? []
    : issueListTargets(
        capableEnvironments.map((e) => e.environmentId),
        filterProjects,
        search.hideProjects,
        listInput,
      );
  const list = useIssueList(targets);
  // Refreshing a list still loading would cancel it and start over, losing the scopes already read.
  useLiveRefresh(
    () => {
      if (!list.isPending) list.reload();
    },
    { key: JSON.stringify(targets) },
  );

  const [pagesAtom] = useState(() =>
    Atom.make<ReadonlyMap<EnvironmentId, HeldIssuePage>>(new Map()),
  );
  const [pages, setPages] = useAtom(pagesAtom);
  const listKey = JSON.stringify(targets);
  const held = holdIssuePages(list.answers, pages, listKey);
  const activeListKey = useRef<string | null>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Tracks which listing is mounted when a continuation settles.
  useLayoutEffect(() => {
    activeListKey.current = listKey;
    return () => {
      activeListKey.current = null;
    };
  }, [listKey]);
  const loadPage = useAtomCommand(issueEnvironment.listPage, { reportFailure: false });
  const readPage = async (environmentId: EnvironmentId, cursors: IssueListCursors) => {
    const input = targets.find((target) => target.environmentId === environmentId)?.input;
    if (!input) return { failure: m(msg("The next page failed.")) };
    const result = await loadPage({ environmentId, input: { ...input, cursors } });
    if (result._tag !== "Failure") return result.value;
    const failure = squashAtomCommandFailure(result);
    return {
      failure: failure instanceof Error ? failure.message : m(msg("The next page failed.")),
    };
  };
  const [rereadPages] = useState(createIssuePageRereader);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- A refreshed first page reads the pages "Load more" had reached again from the server, so they show what changed.
  useEffect(() => {
    rereadPages(held, readPage, (environmentId, next) =>
      setPages((current) => new Map(current).set(environmentId, next)),
    );
  });
  const [loadingMore, setLoadingMore] = useState<string | null>(null);
  // One tracker group's button carries on that tracker's scopes only.
  const loadMore = async (environmentId: EnvironmentId, host: string) => {
    const page = held.get(environmentId);
    const cursors = page ? issueCursorsForHost(page.nextCursors, host) : {};
    if (!page || page.rereading || Object.keys(cursors).length === 0 || loadingMore !== null)
      return;
    setLoadingMore(`${environmentId} ${host}`);
    const result = await readPage(environmentId, cursors);
    setLoadingMore(null);
    if (activeListKey.current !== listKey) return;
    setPages((current) =>
      applyIssueContinuations(current, list.readAnswers(), listKey, [
        { environmentId, page, result, cursors },
      ]),
    );
  };

  // Rows grouped per tracker account, so a tracker that cannot be read says so where its rows
  // would be, and each tracker's rows carry on from their own cursors.
  // The server names every tracker so the menu can switch hosts, but reads only the chosen one.
  const chosenHost = search.host?.toLowerCase();
  // A server older than `excludeProjectIds` still answers for hidden projects.
  const shown =
    chosenHost || hiddenProjects.size > 0
      ? new Map(
          [...held].map(([environmentId, page]) => [
            environmentId,
            {
              ...page,
              entries: page.entries.filter(
                (entry) =>
                  !hiddenProjects.has(
                    pullRequestProjectKey({ environmentId, id: entry.projectId }),
                  ),
              ),
              errors: page.errors.filter(
                (error) =>
                  !hiddenProjects.has(
                    pullRequestProjectKey({ environmentId, id: error.projectId }),
                  ),
              ),
              answer: {
                ...page.answer,
                scopes: page.answer.scopes?.filter(
                  (scope) =>
                    !hiddenProjects.has(
                      pullRequestProjectKey({ environmentId, id: scope.projectId }),
                    ),
                ),
                trackers: chosenHost
                  ? page.answer.trackers.filter(
                      (tracker) => tracker.host.toLowerCase() === chosenHost,
                    )
                  : page.answer.trackers,
              },
            },
          ]),
        )
      : held;
  const groups = groupIssues(shown, debouncedQuery, projects, search.order ?? "updated");
  // A listing names the viewer per host only under an involvement filter.
  const viewers = new Map(
    [...held.values()].flatMap((page) =>
      Object.entries(page.answer.viewers).map(
        ([host, login]) => [host.toLowerCase(), login.toLowerCase()] as const,
      ),
    ),
  );
  const nowMinute = useNowMinute();
  const filterScopes = issueFilterScopes(
    shown,
    projects.filter((project) => !hiddenProjects.has(pullRequestProjectKey(project))),
  );

  const hostOptions = hostOptionsFor(
    [...held.values()].flatMap((page) => page.answer.trackers),
    search.host,
    resolve,
  );

  const updateSearch = (patch: { [Key in keyof IssuesSearch]?: IssuesSearch[Key] | undefined }) => {
    const merged = { ...search, ...patch };
    const next: IssuesSearch = {
      who: merged.who ?? search.who,
      status: merged.status ?? search.status,
      ...(merged.hideProjects?.length ? { hideProjects: merged.hideProjects } : {}),
      ...(merged.host ? { host: merged.host } : {}),
      q: merged.q || undefined,
      ...(merged.label?.length ? { label: merged.label } : {}),
      ...(merged.assignee ? { assignee: merged.assignee } : {}),
      ...(merged.order ? { order: merged.order } : {}),
      ...(merged.selectedEnvironmentId
        ? { selectedEnvironmentId: merged.selectedEnvironmentId }
        : {}),
      ...(merged.selectedProjectId ? { selectedProjectId: merged.selectedProjectId } : {}),
      ...(merged.selectedHost ? { selectedHost: merged.selectedHost } : {}),
      ...(merged.tracker ? { tracker: merged.tracker } : {}),
      ...(merged.scope ? { scope: merged.scope } : {}),
      ...(merged.key ? { key: merged.key } : {}),
    };
    writeIssueListPreferences(issueListPreferences(next));
    if (splitPane === null) void navigate({ search: next });
    else splitPane.updateSearch(() => next);
  };
  const clearedSelection = {
    selectedEnvironmentId: undefined,
    selectedProjectId: undefined,
    selectedHost: undefined,
    tracker: undefined,
    scope: undefined,
    key: undefined,
  } as const;

  // One shared panel for the page, with a fixed sentinel ref, as the pull-request page does.
  const rightPanelRef = capableEnvironments.length === 0 ? null : ISSUES_PANEL_REF;
  const rightPanelState = useRightPanelStore((state) =>
    selectThreadRightPanelState(state.byThreadKey, rightPanelRef),
  );
  const selectedSurface = useRightPanelStore((state) =>
    selectSelectedRightPanelSurface(state.byThreadKey, rightPanelRef),
  );
  const panelSurface =
    selectedSurface?.kind === "issue" || selectedSurface?.kind === "pull-request"
      ? selectedSurface
      : null;
  // The page shows one surface at a time; the store still holds the others, so closing one
  // returns to the one opened before it.
  const renderedSurface = rightPanelState.isOpen ? panelSurface : null;
  const panelEnvironmentId =
    (renderedSurface?.environmentId as EnvironmentId | undefined) ??
    capableEnvironments[0]?.environmentId ??
    null;

  const panelListEntry =
    renderedSurface?.kind === "issue"
      ? (groups
          .flatMap((group) => group.rows)
          .find(
            (row) =>
              row.environmentId === panelEnvironmentId &&
              issueEntryKey(row) ===
                issueEntryKey({
                  ...renderedSurface,
                  host: renderedSurface.host ?? row.host,
                  projectId: renderedSurface.projectId as ProjectId,
                }),
          ) ?? null)
      : null;

  const selectSurfaceInUrl = (surface: RightPanelSurface | null) =>
    updateSearch(
      surface?.kind === "issue"
        ? {
            selectedEnvironmentId: surface.environmentId as EnvironmentId | undefined,
            selectedProjectId: surface.projectId as ProjectId,
            selectedHost: surface.host,
            tracker: surface.tracker,
            scope: surface.scope,
            key: surface.key,
          }
        : clearedSelection,
    );

  const prefetchEntry = useIssueIntentPrefetch((target) =>
    groups.some((group) =>
      group.rows.some(
        (row) =>
          row.environmentId === target.environmentId &&
          issueEntryKey(row) === issueEntryKey(target),
      ),
    ),
  );
  const closeMobileSidebar = useCloseMobileSidebar();
  const selectEntry = (entry: Omit<IssueRowTarget, "host"> & { readonly host?: string }) => {
    if (rightPanelRef === null) return;
    closeMobileSidebar();
    useRightPanelStore.getState().openIssue(rightPanelRef, entry);
    updateSearch({
      selectedEnvironmentId: entry.environmentId,
      selectedProjectId: entry.projectId,
      selectedHost: entry.host,
      tracker: entry.tracker,
      scope: entry.scope,
      key: entry.key,
    });
  };

  // A link into the page names an issue before any row was pressed.
  const urlNamedIssueRef = useRef(false);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- mirrors the URL-linked issue into the right panel store, hiding it when history clears the selection
  useEffect(() => {
    const wasNamed = urlNamedIssueRef.current;
    urlNamedIssueRef.current = false;
    if (rightPanelRef === null) return;
    if (!search.tracker || !search.scope || !search.key || !search.selectedProjectId) {
      // Back past the first selection: hide the issue, keeping its tab and any open pull request.
      const store = useRightPanelStore.getState();
      const active = selectActiveRightPanelSurface(store.byThreadKey, rightPanelRef);
      if (wasNamed && active?.kind === "issue") store.close(rightPanelRef);
      return;
    }
    urlNamedIssueRef.current = true;
    useRightPanelStore.getState().openIssue(rightPanelRef, {
      ...(search.selectedEnvironmentId === undefined
        ? {}
        : { environmentId: search.selectedEnvironmentId }),
      projectId: search.selectedProjectId,
      ...(search.selectedHost === undefined ? {} : { host: search.selectedHost }),
      tracker: search.tracker,
      scope: search.scope,
      key: search.key,
    });
  }, [
    rightPanelRef,
    search.tracker,
    search.scope,
    search.key,
    search.selectedProjectId,
    search.selectedHost,
    search.selectedEnvironmentId,
  ]);

  const closeSurfaces = (surfaces: readonly RightPanelSurface[]) => {
    if (rightPanelRef === null) return;
    useRightPanelStore.getState().closeSurfaces(
      rightPanelRef,
      surfaces.map((surface) => surface.id),
    );
    selectSurfaceInUrl(
      selectActiveRightPanelSurface(useRightPanelStore.getState().byThreadKey, rightPanelRef),
    );
  };
  const toggleRightPanel = () => {
    if (rightPanelRef === null) return;
    if (rightPanelState.isOpen) {
      useRightPanelStore.getState().close(rightPanelRef);
      updateSearch(clearedSelection);
      return;
    }
    if (panelSurface === null) return;
    useRightPanelStore.getState().show(rightPanelRef);
    selectSurfaceInUrl(panelSurface);
  };

  const readActiveCopyTarget = useActiveCopyReferenceReader({
    panelRef: rightPanelRef,
    fallbackEnvironmentId: panelEnvironmentId,
    fallbackIssueUrl: panelListEntry?.url ?? null,
    thread: null,
  });

  const onRightPanelKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (
      event.defaultPrevented ||
      isCommandPaletteOpen() ||
      panelSurface === null ||
      !isKeyForView(event, inSplitPane)
    )
      return;
    const command = resolveShortcutCommand(event, keybindings, {
      context: { ...getShortcutContext(), rightPanelOpen: rightPanelState.isOpen },
    });
    if (command === "thread.copyReference") {
      const target = readActiveCopyTarget();
      if (target === null) return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) void copyActiveReference(target, { notifySuccess: true });
      return;
    }
    if (command === "rightPanel.close" && !rightPanelState.isOpen) return;
    if (command !== "rightPanel.toggle" && command !== "rightPanel.close") return;
    if (isRightPanelShortcutBlockedByContextMenu(command)) return;
    if (document.querySelector(TYPE_TO_FOCUS_FLOATING_LAYER_SELECTOR) !== null) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.repeat) return;
    if (command === "rightPanel.close") closeSurfaces([panelSurface]);
    else toggleRightPanel();
  });

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- subscribes to the document right panel shortcut
  useEffect(() => {
    document.addEventListener("keydown", onRightPanelKeyDown);
    return () => document.removeEventListener("keydown", onRightPanelKeyDown);
  }, []);

  const noneAnswered = list.answers.length === 0;
  const loading = noneAnswered && list.isPending;
  const shownCount = groups.reduce((total, group) => total + group.rows.length, 0);
  const visibleProjects = filterProjects.filter(
    (project) => !hiddenProjects.has(pullRequestProjectKey(project)),
  );

  const moreFooter = (group: (typeof groups)[number]) =>
    group.more.map((environmentId) => {
      const page = held.get(environmentId);
      const moreFailure = page ? issueMoreFailureForHost(page, group.tracker.host) : null;
      return (
        <Fragment key={environmentId}>
          {moreFailure === null ? null : (
            <p className="px-2 py-1 text-xs text-destructive">{moreFailure}</p>
          )}
          <Button
            size="xs"
            variant="ghost-muted"
            className="self-start"
            disabled={loadingMore !== null}
            onClick={() => void loadMore(environmentId, group.tracker.host)}
          >
            {loadingMore === `${environmentId} ${group.tracker.host}` ? (
              <T>Loading…</T>
            ) : moreFailure === null ? (
              <T>Load more</T>
            ) : (
              <T>Retry</T>
            )}
          </Button>
        </Fragment>
      );
    });
  // The sidebar list and the split pane's table share every state but the rows themselves.
  const renderList = (rows: ReactNode): ReactNode =>
    !issuesSupported ? (
      <PullRequestsUnavailableState
        title={gt`Issues unavailable`}
        error={gt`Update this environment's T3 Code server to browse issues.`}
      />
    ) : loading ? (
      <PullRequestListGhost rows={7} caption={gt`Loading issues…`} />
    ) : noneAnswered && list.error ? (
      <PullRequestsUnavailableState
        error={list.error}
        onRetry={list.retry}
        refreshing={list.isPending}
      />
    ) : everyProjectHidden ? (
      <Empty>
        <EmptyMedia variant="icon">
          <IssueGlyph.issue />
        </EmptyMedia>
        <EmptyHeader>
          <EmptyTitle>
            <T>Every project is hidden</T>
          </EmptyTitle>
        </EmptyHeader>
        <EmptyContent>
          <Button variant="outline" onClick={() => updateSearch({ hideProjects: undefined })}>
            <T>Show all projects</T>
          </Button>
        </EmptyContent>
      </Empty>
    ) : groups.length === 0 ? (
      <Empty>
        <EmptyMedia variant="icon">
          <IssueGlyph.issue />
        </EmptyMedia>
        <EmptyHeader>
          <EmptyTitle>
            <T>No trackers to read</T>
          </EmptyTitle>
          <EmptyDescription>
            <T>Add a project whose remote is on a supported tracker.</T>
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    ) : (
      <>
        {list.error ? (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-warning/30 bg-warning-surface px-3 py-2 text-xs">
            <span>
              <T>
                <Var>{list.error}</Var> Showing the issues that loaded.
              </T>
            </span>
            <Button size="xs" variant="outline" onClick={list.retry}>
              <T>Retry</T>
            </Button>
          </div>
        ) : null}
        {rows}
      </>
    );

  const header = (
    <>
      <ProjectScopePicker
        label={gt`Issue project`}
        projects={filterProjects}
        value={visibleProjects.length === 1 ? (visibleProjects[0] ?? null) : null}
        partial={
          visibleProjects.length === 1 || visibleProjects.length === filterProjects.length
            ? undefined
            : gt`${plural(
                { count: visibleProjects.length },
                {
                  one: part`${{ count: visibleProjects.length }} project`,
                  other: part`${{ count: visibleProjects.length }} projects`,
                },
              )}`
        }
        onChange={(project) =>
          updateSearch({
            hideProjects:
              project === null
                ? undefined
                : filterProjects
                    .filter(
                      (other) => pullRequestProjectKey(other) !== pullRequestProjectKey(project),
                    )
                    .map((other) => [other.environmentId, other.id] as const),
          })
        }
      />
      <span className="min-w-0 flex-1" />
      <Button
        size="icon-sm"
        variant="ghost"
        aria-label={gt`Refresh issues`}
        onClick={list.refresh}
        disabled={list.isPending}
        className="[-webkit-app-region:no-drag]"
      >
        <RefreshIcon size="md" refreshing={list.isPending} />
      </Button>
    </>
  );
  const stateTabs = (
    <IssueStateTabs value={search.status} onChange={(status) => updateSearch({ status })} />
  );
  const listMenus = (
    <>
      <SavedViewsMenu
        compact
        kind={ISSUE_SAVED_VIEWS}
        preferences={search}
        onApply={(view) =>
          // Explicit clears replace the old list scope; the selected issue stays open.
          updateSearch({
            who: view.who,
            status: view.status,
            hideProjects: view.hideProjects,
            host: view.host,
            q: view.q,
            label: view.label,
            assignee: view.assignee,
            order: view.order,
          })
        }
      />
      <IssueFiltersMenu
        sort={search.order ?? "updated"}
        sortOptions={resolveFilterOptions(SORT_OPTIONS, resolve)}
        onSort={(order) => updateSearch({ order: order === "created" ? "created" : undefined })}
        host={search.host ?? ""}
        hostOptions={hostOptions}
        onHost={(host) => updateSearch({ host: host || undefined })}
        state={search.status}
        stateOptions={resolveFilterOptions(STATE_TABS, resolve)}
        onState={(status) => updateSearch({ status })}
        involvement={search.who}
        involvementOptions={resolveFilterOptions(INVOLVEMENT_TABS, resolve)}
        onInvolvement={(who) => updateSearch({ who })}
        scopes={filterScopes}
        labels={search.label ?? []}
        onLabels={(label) => updateSearch({ label })}
        assignee={search.assignee}
        onAssignee={(assignee) => updateSearch({ assignee })}
        projects={filterProjects}
        hiddenProjects={hiddenProjects}
        onHiddenProjects={(hideProjects) => updateSearch({ hideProjects })}
      />
    </>
  );
  const searchInput = (
    <PullRequestSearchInput
      value={search.q ?? ""}
      label={gt`Search issues`}
      placeholder={gt`Search issues`}
      busy={(search.q ?? "") !== debouncedQuery || (debouncedQuery.length > 0 && list.isPending)}
      onChange={(q) => updateSearch({ q: q || undefined })}
      onSubmit={(q) => updateSearch({ q: q || undefined })}
    />
  );
  const showsDetail = renderedSurface && panelEnvironmentId !== null && rightPanelRef !== null;
  // With nothing open, the split pane gives the whole width to the list, laid out as a table.
  if (inSplitPane && !showsDetail) {
    return (
      <div
        {...workspaceAreaProps("issues", 1)}
        className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto"
      >
        <RepoTableFrame
          header={header}
          controls={
            <>
              {stateTabs}
              <span className="min-w-0 flex-1" />
              <div className="w-56">{searchInput}</div>
              {listMenus}
            </>
          }
        >
          {renderList(
            groups.map((group) => (
              <RepoSection
                key={issueTrackerKey(group.tracker)}
                title={issueTrackerGroupName(group.tracker, groups.length)}
                count={group.rows.length}
                columns="issues"
                placeholder={
                  group.rows.length > 0
                    ? undefined
                    : !group.tracker.configured
                      ? group.tracker.detail === null
                        ? gt`This tracker cannot be read right now.`
                        : issueTrackerDetailText(group.tracker.detail, resolve)
                      : (group.errors[0]?.message ??
                        (debouncedQuery.length > 0
                          ? gt`Nothing matches that.`
                          : gt`No issues under these filters.`))
                }
              >
                {group.rows.map((row) => (
                  <RepoIssueRow
                    key={`${row.environmentId}:${issueEntryKey(row)}`}
                    entry={row}
                    onOpen={() => selectEntry(row)}
                  />
                ))}
                {group.more.length > 0 ? (
                  <li className="flex flex-col gap-1 px-3 py-2">{moreFooter(group)}</li>
                ) : null}
              </RepoSection>
            )),
          )}
        </RepoTableFrame>
      </div>
    );
  }

  return (
    <div
      {...workspaceAreaProps("issues", 1)}
      className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
    >
      <PageSidebar header={header}>
        <SidebarGroup>
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-1">
              {stateTabs}
              <span className="min-w-0 flex-1" />
              {listMenus}
            </div>
            {searchInput}
            {renderList(
              <IssueSidebarList
                groups={groups}
                selected={panelListEntry}
                searching={debouncedQuery.length > 0}
                onSelect={selectEntry}
                onIntent={prefetchEntry}
                footer={moreFooter}
              />,
            )}
          </div>
        </SidebarGroup>
      </PageSidebar>

      <div className="flex min-h-0 flex-1 flex-col bg-background">
        <div className="min-h-0 flex-1">
          {renderedSurface && panelEnvironmentId !== null && rightPanelRef !== null ? (
            <PullRequestMarkdownPanelContext value={rightPanelRef}>
              {renderedSurface.kind === "issue" ? (
                <IssueDetailPanel
                  key={`${panelEnvironmentId}:${renderedSurface.id}`}
                  layout="page"
                  onClose={() => closeSurfaces([renderedSurface])}
                  environmentId={panelEnvironmentId}
                  listEntry={panelListEntry}
                  reference={issuePanelReference({
                    projectId: renderedSurface.projectId as ProjectId,
                    tracker: renderedSurface.tracker as IssueTrackerKind,
                    host: renderedSurface.host,
                    scope: renderedSurface.scope,
                    key: renderedSurface.key,
                  })}
                  onSelectPullRequest={(reference) => {
                    useRightPanelStore.getState().openPullRequest(rightPanelRef, {
                      projectId: reference.projectId,
                      repository: reference.repository,
                      number: reference.number,
                      ...(reference.host === undefined ? {} : { host: reference.host }),
                      environmentId: panelEnvironmentId,
                    });
                  }}
                  onSelectIssue={({ host, ...reference }) =>
                    selectEntry({
                      ...reference,
                      ...(host === undefined ? {} : { host }),
                      environmentId: panelEnvironmentId,
                    })
                  }
                />
              ) : (
                <PullRequestDetailPanel
                  key={renderedSurface.id}
                  layout="page"
                  onClose={() => closeSurfaces([renderedSurface])}
                  getShortcutContext={getShortcutContext}
                  shortcutsEnabled
                  environmentId={panelEnvironmentId}
                  reference={{
                    projectId: (renderedSurface as PullRequestSurface).projectId as ProjectId,
                    repository: (renderedSurface as PullRequestSurface).repository,
                    number: (renderedSurface as PullRequestSurface).number,
                    ...((renderedSurface as PullRequestSurface).host
                      ? { host: (renderedSurface as PullRequestSurface).host }
                      : {}),
                  }}
                />
              )}
            </PullRequestMarkdownPanelContext>
          ) : (
            <IssuesEmptyDetail count={shownCount} loading={loading}>
              <IssueAttentionCard
                items={issuesNeedingAttention(
                  groups.flatMap((group) => group.rows),
                  viewers,
                  Date.parse(nowMinute),
                )}
                projectOf={(entry) =>
                  projects.find(
                    (project) =>
                      project.id === entry.projectId &&
                      project.environmentId === entry.environmentId,
                  )
                }
                onSelect={selectEntry}
              />
            </IssuesEmptyDetail>
          )}
        </div>
      </div>
    </div>
  );
}

function IssueStateTabs({
  value,
  onChange,
}: {
  value: IssueListState;
  onChange: (value: IssueListState) => void;
}) {
  const resolve = useMessages();
  return (
    <ToggleGroup
      size="segmented"
      variant="segmented"
      value={[value]}
      onValueChange={(next) => {
        const picked = STATE_TABS.find((tab) => tab.value === next[0]);
        if (picked) onChange(picked.value);
      }}
    >
      {STATE_TABS.map((tab) => (
        <Toggle key={tab.value} value={tab.value}>
          {resolve(tab.label)}
        </Toggle>
      ))}
    </ToggleGroup>
  );
}

function IssuesEmptyDetail({
  count,
  loading,
  children,
}: {
  count: number;
  loading: boolean;
  children: ReactNode;
}) {
  const gt = useGT();
  return (
    <DetailPageEmpty
      title={
        loading
          ? gt`Loading issues…`
          : gt`${plural(
              { count },
              {
                one: part`${{ count }} issue`,
                other: part`${{ count }} issues`,
              },
            )}`
      }
      description={<T>Pick one from the list to see its details.</T>}
    >
      {children}
    </DetailPageEmpty>
  );
}
