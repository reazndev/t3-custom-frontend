import { heldPullRequestListEntriesAtom } from "@t3tools/client-runtime/state/pull-requests";
import { AsyncResult, Atom } from "effect/reactivity";
import { sourceControlClients } from "@t3tools/client-runtime/source-control-clients";
import {
  applyPullRequestFilterChange,
  pullRequestMenuFilters,
} from "@t3tools/client-runtime/pull-request-query";
import { Spinner } from "~/components/ui/spinner";
import { sortProjectsByGroupOrder } from "@t3tools/client-runtime/state/project-grouping";
import { resolveEnvironmentMachineKind } from "@t3tools/contracts";
import type {
  EnvironmentId,
  ProjectId,
  PullRequestAction,
  PullRequestInvolvement,
  PullRequestListCursors,
  PullRequestListInput,
  PullRequestListResult,
  PullRequestSummary,
} from "@t3tools/contracts";
import { useAtomValue } from "@effect/atom-react";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { LayersIcon, Plug2Icon } from "lucide-react";
import { part, plural, T, useGT, useMessages } from "gt-react";

import {
  use,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";

import {
  collectPullRequestListFacets,
  narrowPullRequestsToFilters,
  mergePullRequestDiffStats,
  pullRequestDiffStatKey,
  pullRequestEntryKey,
  pullRequestListAnsweredEmpty,
  rankPullRequestMatches,
  pullRequestStatsRefreshBatches,
  type EnvironmentPullRequestEntry,
  type MergedPullRequestList,
  type PullRequestDiffStats,
  type PullRequestStatsBatch,
  type PullRequestStatsPolicy,
  type PullRequestStatsScope,
  type PullRequestPartitionsSnapshot,
  type PullRequestListOverride,
  pullRequestOverrideAfterAction,
  reusePullRequestEntries,
  settlePullRequestOverrides,
  comparePullRequestsByRecency,
  largestPullRequestReadCount,
  samePullRequestListCursors,
} from "./pullRequestList.logic";
import {
  pullRequestListPreferences,
  type PullRequestListPreferencePatch,
  writePullRequestListPreferences,
} from "./pullRequestListPreferences";
import { environmentMachineIcon } from "../EnvironmentMachineIcon";
import { PullRequestDetailPanel } from "./PullRequestDetailPanel";
import {
  PullRequestFiltersMenu,
  PullRequestSearchInput,
  pullRequestHostLabel,
  pullRequestProjectKey,
  type PullRequestFilterOption,
} from "./PullRequestListFilters";
import { INVOLVEMENT_TABS, resolveFilterOptions, STATE_TABS } from "./pullRequestListOptions";
import {
  isSelectedPullRequest,
  PullRequestAttentionCard,
  type PullRequestRowTarget,
  PullRequestSidebarList,
  PullRequestStackLayers,
} from "./PullRequestSidebarList";
import { groupPullRequestsByStatus } from "./pullRequestStacks.logic";
import { PullRequestProperty } from "./PullRequestPropertiesRail";
import { PULL_REQUEST_SAVED_VIEWS, pullRequestSavedViewPatch } from "./pullRequestSavedViews";
import { SavedViewsMenu } from "../SavedViewsMenu";
import { pullRequestsNeedingAttention } from "./pullRequestAttention.logic";
import { useNowMinute } from "~/hooks/useNowMinute";
import { PageSidebar } from "../PageSidebar";
import { RepoPullRequestRow, RepoSection, RepoTableFrame } from "../repo/RepoRows";
import { isKeyForView, SplitPanePageContext } from "../splitPanePage";
import { pullRequestsSearchFromUrl } from "./pullRequestsSearch.logic";
import { ProjectScopePicker } from "../ProjectScopePicker";
import { RefreshIcon } from "../ui/refresh-icon";
import { Toggle, ToggleGroup } from "../ui/toggle-group";
import { DetailPageEmpty } from "../DetailPage";
import { pullRequestPanelReference } from "./usePullRequestDetail";
import { usePullRequestIntentPrefetch } from "./usePullRequestIntentPrefetch";
import {
  usePullRequestDisplayGroups,
  usePullRequestQueryFilters,
  usePullRequestScope,
  type PullRequestsSearch,
} from "./usePullRequestListView";
import { pullRequestGroups, pullRequestListEntryId } from "./pullRequestListGroups.logic";
import { PullRequestListEmptyState } from "./PullRequestListEmptyState";
import { PullRequestListGhost } from "./PullRequestGhosts";
import { PullRequestsUnavailableState } from "./PullRequestsUnavailableState";
import { isCommandPaletteOpen } from "~/commandPaletteBus";
import { isElectron } from "~/env";
import { resolveShortcutCommand } from "~/keybindings";
import { isRightPanelShortcutBlockedByContextMenu } from "~/shortcuts/rightPanelShortcuts";
import { isTerminalFocused } from "~/lib/terminalFocus";
import { Button } from "../ui/button";
import { SidebarGroup, useCloseMobileSidebar } from "../ui/sidebar";
import { useLiveRefresh } from "~/hooks/useLiveRefresh";
import { useStableCallback } from "~/hooks/useStableCallback";
import { useActiveCopyReferenceReader } from "~/hooks/useActiveCopyReferenceTarget";
import { copyActiveReference } from "~/lib/copyThreadReference";
import {
  PULL_REQUESTS_PANEL_REF,
  selectActiveRightPanelSurface,
  selectSelectedRightPanelSurface,
  selectThreadRightPanelState,
  useRightPanelStore,
  type PullRequestSurface,
  type RightPanelSurface,
} from "~/rightPanelStore";
import { useSidebarProjectGroups } from "~/hooks/useSidebarProjectGroups";
import {
  pullRequestEnvironment,
  usePullRequestHostList,
  usePullRequestListStats,
  restoredPullRequestList,
  usePullRequestTurnRefreshes,
  useSharedPullRequestSummary,
  type EnvironmentQueryTarget,
} from "~/state/pullRequests";
import { useAtomCommand } from "~/state/use-atom-command";
import { primaryServerKeybindingsAtom } from "~/state/server";
import { getSourceControlPresentationForKind } from "~/sourceControlPresentation";
import {
  rememberPullRequestHosts,
  resetPullRequestHosts,
  type PullRequestHostRead,
} from "./pullRequestProjectAssignment.logic";

import { TYPE_TO_FOCUS_FLOATING_LAYER_SELECTOR } from "../chat/composerFocusRedirect";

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

/**
 * One whole page from the host and no more: every provider asks for one row beyond the page as
 * its "is there more" probe, and GitHub serves a hundred per request — so asking for ninety-nine
 * costs one round trip where a hundred costs two.
 */
const PAGE_SIZE = 99;
const MAX_PAGE_SIZE = 500;
const EMPTY_VIEWERS: PullRequestListResult["viewers"] = {};
const EMPTY_PARTITIONS: PullRequestPartitionsSnapshot = { authored: [], reviewing: [] };
const NO_LIST_TARGETS: ReadonlyArray<EnvironmentQueryTarget<PullRequestListInput>> = [];
const heldRowReaders = new WeakMap<
  EnvironmentPullRequestEntry,
  Map<string, ReturnType<typeof heldPullRequestListEntriesAtom<EnvironmentPullRequestEntry>>>
>();

function usePendingListEntries(
  input: PullRequestListInput,
  entries: ReadonlyArray<EnvironmentPullRequestEntry> | undefined,
) {
  const key = JSON.stringify(input);
  return useAtomValue(
    Atom.make((get) =>
      (entries ?? []).flatMap((entry) => {
        let readers = heldRowReaders.get(entry);
        if (readers === undefined) {
          readers = new Map();
          heldRowReaders.set(entry, readers);
        }
        let reader = readers.get(key);
        if (reader === undefined) {
          reader = heldPullRequestListEntriesAtom(entry.environmentId, input, [entry]);
          readers.set(key, reader);
        }
        return AsyncResult.getOrElse(get(reader), () => []);
      }),
    ),
  );
}

export function PullRequestsPage() {
  const gt = useGT();
  const resolve = useMessages();
  const splitPane = use(SplitPanePageContext);
  const routeSearch = useSearch({ from: "/_chat/pull-requests", shouldThrow: false });
  const search =
    splitPane === null && routeSearch !== undefined
      ? routeSearch
      : pullRequestsSearchFromUrl((splitPane?.search ?? {}) as Record<string, unknown>);
  const sort = search.sort ?? "ready";
  // The sidebar rows show no sizes and regroup by status, so stats load only where a row asks.
  const statsPolicy: PullRequestStatsPolicy = "visible";
  const navigate = useNavigate({ from: "/pull-requests" });
  const inSplitPane = splitPane !== null;
  const keybindings = useAtomValue(primaryServerKeybindingsAtom);
  const [hostReads, setHostReads] = useState<ReadonlyMap<EnvironmentId, PullRequestHostRead>>(
    () => new Map(),
  );
  const {
    capableEnvironments,
    scopedEnvironmentId,
    environmentKey,
    capabilityKnown,
    pullRequestsSupported,
    projects,
    environmentLabels,
    scopedProjectId,
    scopedProject,
    scopedProjects,
    pickerProjects,
    selectedProject,
    queryEnvironmentIds,
    environmentQueries,
    preferredEnvironmentQueries,
    assignmentKey,
    linkedSelection,
    expectedHosts,
    projectsKnown,
  } = usePullRequestScope(search, hostReads);
  const rightPanelRef = capableEnvironments.length === 0 ? null : PULL_REQUESTS_PANEL_REF;
  const readActiveCopyTarget = useActiveCopyReferenceReader({
    panelRef: rightPanelRef,
    thread: null,
  });
  const rightPanelState = useRightPanelStore((state) =>
    selectThreadRightPanelState(state.byThreadKey, rightPanelRef),
  );
  const selectedRightPanelSurface = useRightPanelStore((state) =>
    selectSelectedRightPanelSurface(state.byThreadKey, rightPanelRef),
  );
  const selectedPullRequestSurface =
    selectedRightPanelSurface?.kind === "pull-request" ? selectedRightPanelSurface : null;
  const activePullRequestSurface = rightPanelState.isOpen ? selectedPullRequestSurface : null;
  const renderedPullRequestSurface = activePullRequestSurface;
  const panelEnvironmentId =
    (renderedPullRequestSurface?.environmentId as EnvironmentId | undefined) ??
    selectedProject?.environmentId ??
    null;
  const panelSummary = useSharedPullRequestSummary(
    panelEnvironmentId,
    renderedPullRequestSurface === null
      ? null
      : {
          ...renderedPullRequestSurface,
          projectId: renderedPullRequestSurface.projectId as ProjectId,
        },
  );
  const writeSearch = (update: (previous: PullRequestsSearch) => PullRequestsSearch) => {
    if (splitPane === null) void navigate({ search: update, replace: true });
    else
      splitPane.updateSearch((previous) =>
        update(pullRequestsSearchFromUrl(previous as Record<string, unknown>)),
      );
  };
  const updateSearch = (patch: {
    [Key in keyof PullRequestsSearch]?: PullRequestsSearch[Key] | undefined;
  }) =>
    writeSearch((previous: PullRequestsSearch): PullRequestsSearch => {
      const next = { ...previous, ...patch };
      return {
        involvement: next.involvement ?? previous.involvement,
        state: next.state ?? previous.state,
        ...(next.sort && next.sort !== "ready" ? { sort: next.sort } : {}),
        ...(next.repository ? { repository: next.repository } : {}),
        ...(next.number ? { number: next.number } : {}),
        ...(next.projectId ? { projectId: next.projectId } : {}),
        ...(next.environmentId ? { environmentId: next.environmentId } : {}),
        ...(next.host ? { host: next.host } : {}),
        ...(next.selectedHost ? { selectedHost: next.selectedHost } : {}),
        ...(next.selectedProjectId ? { selectedProjectId: next.selectedProjectId } : {}),
        ...(next.selectedEnvironmentId
          ? { selectedEnvironmentId: next.selectedEnvironmentId }
          : {}),
        ...(next.q ? { q: next.q } : {}),
        ...(next.draft ? { draft: next.draft } : {}),
        ...(next.review ? { review: next.review } : {}),
        ...(next.checks ? { checks: next.checks } : {}),
        ...(next.author ? { author: next.author } : {}),
        ...(next.labels && next.labels.length > 0 ? { labels: next.labels } : {}),
      };
    });

  const clearedSelection = {
    repository: undefined,
    number: undefined,
    selectedProjectId: undefined,
    selectedEnvironmentId: undefined,
    selectedHost: undefined,
  };
  const updateListScope = (patch: PullRequestListPreferencePatch) => {
    const currentPreferences = pullRequestListPreferences({
      ...search,
      ...patch,
      involvement: patch.involvement ?? search.involvement,
      state: patch.state ?? search.state,
    });
    writePullRequestListPreferences(currentPreferences);
    updateSearch(patch);
  };

  const typedQuery = (search.q ?? "").trim();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const {
    sentQuery,
    submitQuery,
    querySettled,
    typedParsed,
    sentParsed,
    menuFilters,
    menuFiltered,
    filters,
    hasFilters,
    localFilters,
    hasLocalFilters,
  } = usePullRequestQueryFilters(search, typedQuery);
  const turnRefreshes = usePullRequestTurnRefreshes([
    ...new Set(environmentQueries.map(({ environmentId }) => environmentId)),
  ]);
  const turnRefreshToken = turnRefreshes
    .map(([environmentId, revision]) => `${environmentId}:${revision}`)
    .join("|");
  const scopeKey = `${environmentKey}:${assignmentKey}:${search.state}:${search.involvement}:${scopedProjectId ?? ""}:${search.host ?? ""}:${search.draft ?? ""}:${search.review ?? ""}:${search.checks ?? ""}:${search.author ?? ""}:${search.labels?.join("\u0000") ?? ""}`;
  const filterKey = `${scopeKey}:${sentQuery}`;
  const statsScope: PullRequestStatsScope = { key: filterKey, policy: statsPolicy };
  const [page, setPage] = useState<{
    key: string;
    size: number;
    cursors: Readonly<Record<string, PullRequestListCursors>> | null;
    /**
     * An environment can say it has more without saying where to carry on from — its provider has
     * no cursor to give — and a continuation naming only the others would strand its rows on the
     * host forever.
     */
    regrown: ReadonlyArray<string>;
    /** The turn refreshes a continuation was read under; a later turn makes its cursors stale. */
    turn: string;
    /** Reads that failed before this page, kept as they were asked so Retry can repeat them. */
    failed: ReadonlyArray<EnvironmentQueryTarget<PullRequestListInput>>;
  }>({
    key: filterKey,
    size: PAGE_SIZE,
    cursors: null,
    regrown: [],
    turn: turnRefreshToken,
    failed: [],
  });
  const pageSize = page.key === filterKey ? page.size : PAGE_SIZE;
  const sentCursors = page.key === filterKey ? page.cursors : null;
  const sentRegrown = page.key === filterKey ? page.regrown : [];
  const sentFailed = page.key === filterKey ? page.failed : [];

  if (page.key !== filterKey) {
    setPage({
      key: filterKey,
      size: PAGE_SIZE,
      cursors: null,
      regrown: [],
      turn: turnRefreshToken,
      failed: [],
    });
  }

  const listTargetsFor = (queries: typeof environmentQueries) =>
    queries.flatMap(({ environmentId, projectIds }) => {
      const cursors = sentCursors?.[environmentId];
      if (sentCursors !== null && cursors === undefined && !sentRegrown.includes(environmentId)) {
        return [];
      }
      return [
        {
          environmentId,
          input: {
            state: search.state,
            involvement: search.involvement,
            limit: pageSize,
            ...(scopedProjectId ? { projectId: scopedProjectId } : {}),
            ...(projectIds ? { projectIds } : {}),
            ...(search.host ? { host: search.host } : {}),
            ...(hasFilters ? { filters } : {}),
            ...(sentParsed.text ? { query: sentParsed.text } : {}),
            ...(cursors === undefined ? {} : { cursors }),
          } satisfies PullRequestListInput,
        },
      ];
    });
  const pagedTargets = listTargetsFor(environmentQueries);
  const pagedKeys = new Set(pagedTargets.map((target) => JSON.stringify(target)));
  const listTargets = [
    ...pagedTargets,
    ...sentFailed.filter((target) => !pagedKeys.has(JSON.stringify(target))),
  ];
  const listQuery = usePullRequestHostList(listTargets);

  /**
   * Kept as its own read rather than remembered from an earlier answer because an answer cannot
   * say which question it belongs to: mid-switch the text has already changed and the data has
   * not, and a search's answer would file itself under the workspace.
   */
  const baselineTargetsFor = (queries: typeof environmentQueries) =>
    queries.map(({ environmentId, projectIds }) => ({
      environmentId,
      input: {
        state: search.state,
        involvement: search.involvement,
        limit: PAGE_SIZE,
        ...(scopedProjectId ? { projectId: scopedProjectId } : {}),
        ...(projectIds ? { projectIds } : {}),
        ...(search.host ? { host: search.host } : {}),
        ...(menuFiltered ? { filters: menuFilters } : {}),
      } satisfies PullRequestListInput,
    }));
  const baselineTargets = baselineTargetsFor(environmentQueries);
  const baselineQuery = usePullRequestHostList(baselineTargets);
  const observedHosts = rememberPullRequestHosts(
    rememberPullRequestHosts(hostReads, baselineQuery.observations),
    listQuery.observations,
  );
  if (observedHosts !== hostReads) setHostReads(observedHosts);
  const baselineEmpty = pullRequestListAnsweredEmpty(baselineQuery);
  const facetTargets = (() => {
    if (!filtersOpen) return NO_LIST_TARGETS;
    return environmentQueries.map(({ environmentId, projectIds }) => ({
      environmentId,
      input: {
        state: "all",
        involvement: search.involvement,
        limit: PAGE_SIZE,
        ...(scopedProjectId ? { projectId: scopedProjectId } : {}),
        ...(projectIds ? { projectIds } : {}),
        ...(search.host ? { host: search.host } : {}),
      } satisfies PullRequestListInput,
    }));
  })();
  const facetQuery = usePullRequestHostList(facetTargets);
  const filterOptionScope = environmentQueries.map(({ environmentId, projectIds }) => ({
    environmentId,
    input: {
      ...(scopedProjectId ? { projectId: scopedProjectId } : {}),
      ...(projectIds ? { projectIds } : {}),
      ...(search.host ? { host: search.host } : {}),
    },
  }));
  const partitionsWanted = search.involvement === "all" && typedQuery.length === 0;
  const partitionTargets = (() => {
    // The main list goes first. Besides putting the visible rows on screen sooner, it proves
    // which repositories the host search indexes, so an empty partition does not trigger the
    // expensive per-repository fallback.
    if (
      !partitionsWanted ||
      baselineQuery.data === null ||
      baselineQuery.data.entries.length === 0
    ) {
      return { authored: NO_LIST_TARGETS, reviewing: NO_LIST_TARGETS };
    }
    const targetsFor = (involvement: PullRequestInvolvement) =>
      environmentQueries.map(({ environmentId, projectIds }) => ({
        environmentId,
        input: {
          state: search.state,
          involvement,
          limit: PAGE_SIZE,
          ...(scopedProjectId ? { projectId: scopedProjectId } : {}),
          ...(projectIds ? { projectIds } : {}),
          ...(search.host ? { host: search.host } : {}),
          ...(menuFiltered ? { filters: menuFilters } : {}),
        } satisfies PullRequestListInput,
      }));
    return { authored: targetsFor("authored"), reviewing: targetsFor("reviewing") };
  })();
  const authoredQuery = usePullRequestHostList(partitionTargets.authored);
  const reviewingQuery = usePullRequestHostList(partitionTargets.reviewing);
  const invalidate = useAtomCommand(pullRequestEnvironment.invalidate, { reportFailure: false });
  const [detailRefreshToken, setDetailRefreshToken] = useState(0);
  const [invalidating, setInvalidating] = useState(false);
  const refreshing = invalidating || listQuery.isPending;

  const [loaded, setLoaded] = useState<{
    environmentKey: string;
    scope: string;
    query: string;
    /** The answer this was built from, so a re-render with the same answer leaves it alone. */
    source: MergedPullRequestList | null;
    data: MergedPullRequestList;
    partitions?: PullRequestPartitionsSnapshot;
  } | null>(null);
  const [ordered, setOrdered] = useState<{
    key: string;
    source: MergedPullRequestList;
    entries: ReadonlyArray<EnvironmentPullRequestEntry>;
  } | null>(null);
  const [overrides, setOverrides] = useState<ReadonlyMap<string, PullRequestListOverride>>(
    () => new Map(),
  );
  const overrideToken = useRef(0);
  const overrideEntry = (
    entry: EnvironmentPullRequestEntry,
    action: PullRequestAction,
    reply?: PullRequestSummary,
  ): number | null => {
    const token = ++overrideToken.current;
    const override = pullRequestOverrideAfterAction(entry, action, new Date(), token, reply);
    if (override === null) return null;
    setOverrides((current) => new Map(current).set(pullRequestEntryKey(entry), override));
    return token;
  };
  const revertOverride = (key: string, token: number | null) => {
    if (token === null) return;
    setOverrides((current) => {
      if (current.get(key)?.token !== token) return current;
      const next = new Map(current);
      next.delete(key);
      return next;
    });
  };
  const detailOverrideTokens = useRef(new Map<string, number | null>());
  const [snapshotEnvironmentKey, setSnapshotEnvironmentKey] = useState("");
  if (environmentKey.length > 0 && snapshotEnvironmentKey !== environmentKey) {
    setSnapshotEnvironmentKey(environmentKey);
    if (loaded?.environmentKey !== environmentKey) {
      const restored = restoredPullRequestList(baselineTargets);
      const restoredPartition = (involvement: PullRequestInvolvement) =>
        restoredPullRequestList(
          baselineTargets.map((target) => ({ ...target, input: { ...target.input, involvement } })),
        )?.entries;
      const authored = partitionsWanted ? restoredPartition("authored") : undefined;
      const reviewing = partitionsWanted ? restoredPartition("reviewing") : undefined;
      setLoaded(
        restored === null
          ? null
          : {
              environmentKey,
              scope: scopeKey,
              query: "",
              source: null,
              data: restored,
              ...(authored === undefined || reviewing === undefined
                ? {}
                : { partitions: { authored, reviewing } }),
            },
      );
    }
  }
  const settledList = listQuery.data !== null && !listQuery.isPending ? listQuery.data : null;
  const answeredPartitions =
    partitionsWanted && baselineEmpty
      ? EMPTY_PARTITIONS
      : partitionsWanted && authoredQuery.data !== null && reviewingQuery.data !== null
        ? { authored: authoredQuery.data.entries, reviewing: reviewingQuery.data.entries }
        : null;
  const heldPartitions =
    loaded !== null && loaded.environmentKey === environmentKey && loaded.scope === scopeKey
      ? loaded.partitions
      : undefined;
  const nextPartitions = answeredPartitions ?? heldPartitions;
  const loadedEntries =
    settledList === null
      ? null
      : ordered?.key === filterKey
        ? ordered.entries
        : settledList.entries;
  if (
    settledList !== null &&
    loadedEntries !== null &&
    (loaded === null ||
      loaded.source !== settledList ||
      loaded.environmentKey !== environmentKey ||
      loaded.scope !== scopeKey ||
      loaded.query !== sentQuery ||
      loaded.data.entries !== loadedEntries ||
      loaded.partitions?.authored !== nextPartitions?.authored ||
      loaded.partitions?.reviewing !== nextPartitions?.reviewing)
  ) {
    setLoaded({
      environmentKey,
      scope: scopeKey,
      query: sentQuery,
      source: settledList,
      data: { ...settledList, entries: loadedEntries },
      ...(nextPartitions === undefined ? {} : { partitions: nextPartitions }),
    });
  }
  const narrowed = (() => {
    if (loaded === null || loaded.environmentKey !== environmentKey || loaded.scope === scopeKey) {
      return null;
    }
    const entries = narrowPullRequestsToFilters(loaded.data.entries, {
      state: search.state,
      projectId: scopedProjectId,
      host: search.host,
    });
    return entries.length === 0 ? null : { ...loaded.data, entries };
  })();
  // A grown page is read by the list and nothing else: the baseline always asks for one page, so
  // a host with no cursor to continue from — where "more" means asking for a longer page — would
  // have its extra rows thrown away for the ninety-nine the baseline keeps answering with.
  const activeQuery =
    sentQuery.length === 0 && sentCursors === null && pageSize === PAGE_SIZE
      ? baselineQuery
      : listQuery;
  const answered =
    activeQuery.data ??
    (loaded?.scope === scopeKey && loaded.query === sentQuery ? loaded.data : null);
  const carried =
    (sentQuery.length === 0 ? baselineQuery.data : undefined) ??
    (loaded?.scope === scopeKey ? loaded.data : null) ??
    narrowed;
  const listData = answered ?? carried;
  const showingCarried = answered === null && carried !== null;
  const loadingMore = listQuery.isPending && listData !== null;
  const firstLoad = listQuery.isPending && listData === null;

  if (
    answered !== null &&
    !listQuery.isPending &&
    !(listQuery.error && listQuery.data === null) &&
    (ordered === null || ordered.key !== filterKey || ordered.source !== answered)
  ) {
    if (ordered === null || ordered.key !== filterKey) {
      setOrdered({
        key: filterKey,
        source: answered,
        entries: rankPullRequestMatches(answered.entries, sentParsed.text),
      });
    } else if (sentCursors !== null) {
      const held = new Set(ordered.entries.map(pullRequestEntryKey));
      const arrived = answered.entries.filter((entry) => !held.has(pullRequestEntryKey(entry)));
      const appended = rankPullRequestMatches(
        arrived.toSorted(comparePullRequestsByRecency),
        sentParsed.text,
      );
      setOrdered({ key: filterKey, source: answered, entries: [...ordered.entries, ...appended] });
    } else {
      setOrdered({
        key: filterKey,
        source: answered,
        entries: reusePullRequestEntries(
          ordered.entries,
          rankPullRequestMatches(answered.entries, sentParsed.text),
          pullRequestEntryKey,
        ),
      });
    }
    const answeredEntries = answered.entries;
    setOverrides((current) =>
      settlePullRequestOverrides(current, answeredEntries, pullRequestEntryKey, Date.now()),
    );
  }

  // From this question's own answer, never from the rows being held while it travels: a
  // continuation is a boundary in one listing, and carrying one across a search would ask the new
  // question to start where the old one stopped — skipping its newest matches entirely.
  const nextCursors = answered?.nextCursors ?? {};
  const regrown = (answered?.truncatedEnvironments ?? []).filter(
    (environmentId) => nextCursors[environmentId] === undefined,
  );
  const canContinue = !showingCarried && Object.keys(nextCursors).length > 0;
  const loadMore = () => {
    if (
      canContinue &&
      regrown.length === 0 &&
      samePullRequestListCursors(nextCursors, sentCursors)
    ) {
      listQuery.refresh(listTargets);
      return;
    }
    if (canContinue) {
      setPage({
        key: filterKey,
        size: regrown.length === 0 ? pageSize : Math.min(pageSize + PAGE_SIZE, MAX_PAGE_SIZE),
        cursors: nextCursors,
        regrown,
        turn: turnRefreshToken,
        // A failed read has no next cursor; keeping it listed keeps its Retry and its later rows.
        failed: listQuery.failed,
      });
      return;
    }
    setPage({
      key: filterKey,
      size: Math.min(pageSize + PAGE_SIZE, MAX_PAGE_SIZE),
      cursors: null,
      regrown: [],
      turn: turnRefreshToken,
      failed: [],
    });
  };

  const collapsedPage = () => {
    const loadedCount =
      ordered?.key === filterKey ? largestPullRequestReadCount(ordered.entries) : pageSize;
    return {
      key: filterKey,
      regrown: [],
      size: Math.min(
        Math.max(pageSize, Math.ceil(loadedCount / PAGE_SIZE) * PAGE_SIZE),
        MAX_PAGE_SIZE,
      ),
      cursors: null,
      turn: turnRefreshToken,
      failed: [],
    };
  };
  // Every list read refetches itself when a turn completes, but a continuation would refetch only
  // its later page and strand the rows before it, so the whole loaded list is asked for again.
  if (sentCursors !== null && page.turn !== turnRefreshToken) setPage(collapsedPage());

  const refreshList = (includeRelated = false, actedEnvironmentId?: EnvironmentId) => {
    const related = (
      includeRelated
        ? [
            ...baselineTargets,
            ...facetTargets,
            ...partitionTargets.authored,
            ...partitionTargets.reviewing,
          ]
        : []
    ).filter(
      ({ environmentId }) =>
        actedEnvironmentId === undefined || environmentId === actedEnvironmentId,
    );
    if (sentCursors === null) {
      listQuery.refresh([
        ...listTargets.filter(
          ({ environmentId }) =>
            actedEnvironmentId === undefined || environmentId === actedEnvironmentId,
        ),
        ...related,
      ]);
      return;
    }
    if (related.length > 0) listQuery.refresh(related);
    setPage(collapsedPage());
  };

  useLiveRefresh(
    () => {
      refreshList(true);
    },
    { enabled: pullRequestsSupported },
  );

  const viewers = baselineQuery.data?.viewers ?? listData?.viewers ?? EMPTY_VIEWERS;
  const listErrors = baselineQuery.data?.errors ?? listData?.errors ?? [];
  const facets = collectPullRequestListFacets(
    [
      ...(facetQuery.data?.entries ?? []),
      ...(baselineQuery.data?.entries ?? listData?.entries ?? []),
    ],
    search.state,
  );

  const heldEntries = ordered?.key === filterKey ? ordered.entries : (listData?.entries ?? []);
  const overlayInput = { state: search.state, filters };
  const shownEntries = usePendingListEntries(overlayInput, heldEntries);
  const shownBaseline = usePendingListEntries(
    overlayInput,
    typedParsed.filters.checks === undefined ? baselineQuery.data?.entries : undefined,
  );
  const shownAuthored = usePendingListEntries(
    overlayInput,
    partitionsWanted ? authoredQuery.data?.entries : undefined,
  );
  const shownReviewing = usePendingListEntries(
    overlayInput,
    partitionsWanted ? reviewingQuery.data?.entries : undefined,
  );
  const shownHeldAuthored = usePendingListEntries(overlayInput, heldPartitions?.authored);
  const shownHeldReviewing = usePendingListEntries(overlayInput, heldPartitions?.reviewing);
  const { entries, groups, entriesByStatsKey, heldPullRequestsBySurface } = pullRequestGroups({
    known: shownEntries,
    // The baseline was read without typed qualifiers, and rows cannot be checked for `checks:`.
    baseline:
      typedParsed.filters.checks === undefined && baselineQuery.data !== null
        ? shownBaseline
        : undefined,
    providers: baselineQuery.data?.providers ?? listData?.providers ?? [],
    viewers,
    involvement: search.involvement,
    localFilters,
    hasLocalFilters,
    text: typedParsed.text,
    answeredLocally: querySettled && !showingCarried,
    baselineEmpty,
    held:
      heldPartitions === undefined
        ? undefined
        : {
            authored: shownHeldAuthored,
            reviewing: shownHeldReviewing,
          },
    authored: partitionsWanted && authoredQuery.data !== null ? shownAuthored : undefined,
    reviewing: partitionsWanted && reviewingQuery.data !== null ? shownReviewing : undefined,
    partitionsWanted,
  });

  const visibleStatsKeys = useRef({ key: filterKey, values: new Set<string>() });
  const [statsByRow, setStatsByRow] = useState<PullRequestDiffStats>(() => new Map());
  // A panel without a host could be showing the same repository on another host.
  if (
    panelEnvironmentId !== null &&
    renderedPullRequestSurface?.host !== undefined &&
    panelSummary?.additions !== undefined &&
    panelSummary.deletions !== undefined
  ) {
    const stat = {
      ...panelSummary,
      host: renderedPullRequestSurface?.host,
      environmentId: panelEnvironmentId,
      additions: panelSummary.additions,
      deletions: panelSummary.deletions,
    };
    const previous = statsByRow.get(pullRequestDiffStatKey(stat));
    if (previous?.additions !== stat.additions || previous.deletions !== stat.deletions) {
      setStatsByRow(mergePullRequestDiffStats(statsByRow, [stat]));
    }
  }
  const [statsTargetState, setStatsTargetState] = useState<{
    readonly key: string;
    readonly batches: ReadonlyArray<PullRequestStatsBatch>;
  }>({ key: filterKey, batches: [] });
  const statsBatches = statsTargetState.key === filterKey ? statsTargetState.batches : [];
  const statsTargets = statsBatches.map(({ environmentId, input }) => ({
    environmentId,
    input,
  }));
  const statsQuery = usePullRequestListStats(statsTargets);
  const [mergedStats, setMergedStats] = useState<typeof statsQuery.stats>(null);
  if (statsQuery.stats !== null && statsQuery.stats !== mergedStats) {
    const stats = statsQuery.stats;
    setMergedStats(stats);
    setStatsByRow((previous) => mergePullRequestDiffStats(previous, stats));
  }
  // Stable so a refresh that resumes after awaiting the host compares against the scope on screen
  // by then, not the one it started from.
  const refreshListAndStats = useStableCallback(
    (
      requestedStatsScope: PullRequestStatsScope = statsScope,
      actedEnvironmentId?: EnvironmentId,
    ) => {
      refreshList(true, actedEnvironmentId);
      const visible = visibleStatsKeys.current;
      const batches = pullRequestStatsRefreshBatches({
        requestedScope: requestedStatsScope,
        currentScope: statsScope,
        entriesByKey: entriesByStatsKey,
        candidateKeys: visible.key === requestedStatsScope.key ? visible.values : new Set(),
        statsByRow,
      });
      if (batches !== null) {
        setStatsTargetState({ key: requestedStatsScope.key, batches });
        statsQuery.refresh(
          batches
            .filter(({ environmentId }) =>
              actedEnvironmentId === undefined ? true : environmentId === actedEnvironmentId,
            )
            .map(({ environmentId, input }) => ({ environmentId, input })),
        );
      }
    },
  );
  const refreshFromHost = async () => {
    const requestedStatsScope = statsScope;
    setInvalidating(true);
    // Atom commands settle into results rather than throwing.
    await Promise.all(
      queryEnvironmentIds.map((environmentId) => invalidate({ environmentId, input: {} })),
    );
    listQuery.refresh([
      ...listTargetsFor(preferredEnvironmentQueries),
      ...baselineTargetsFor(preferredEnvironmentQueries),
    ]);
    setHostReads(resetPullRequestHosts);
    setInvalidating(false);
    refreshListAndStats(requestedStatsScope);
    setDetailRefreshToken((token) => token + 1);
  };
  const { hostEntries, displayGroups, shownCount, listedPullRequestsBySurface } =
    usePullRequestDisplayGroups({
      answered,
      allHostsAnswered:
        !sentCursors && !activeQuery.isPending && !activeQuery.error && activeQuery.data !== null,
      host: search.host,
      hostScopeKey: `${environmentKey}:${scopedProject ? pullRequestProjectKey(scopedProject) : (scopedProjectId ?? "")}`,
      expectedHosts,
      groups,
      statsByRow,
      overrides,
      state: search.state,
      localFilters,
      hasLocalFilters,
      viewers,
      sort,
      text: typedParsed.text,
      involvement: search.involvement,
    });
  const rightPanelAvailable = selectedPullRequestSurface !== null;
  // updateSearch leaves selectedUrl out, so a reload does not reveal the link again.
  const consumeLinkedUrl = useEffectEvent(() => updateSearch({}));
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- opens the URL-linked pull request in the right panel store
  useEffect(() => {
    if (!pullRequestsSupported || rightPanelRef === null || linkedSelection === null) return;
    useRightPanelStore.getState().openPullRequest(rightPanelRef, linkedSelection);
    if (linkedSelection.revealUrl !== undefined) consumeLinkedUrl();
  }, [linkedSelection, pullRequestsSupported, rightPanelRef]);

  const selected =
    rightPanelState.isOpen && activePullRequestSurface !== null
      ? {
          environmentId: panelEnvironmentId ?? undefined,
          repository: activePullRequestSurface.repository,
          number: activePullRequestSurface.number,
          projectId: activePullRequestSurface.projectId as ProjectId,
          host:
            activePullRequestSurface.host ??
            (selectedProject?.repositoryIdentity
              ? sourceControlClients.changeRequestHost(
                  selectedProject.repositoryIdentity,
                  selectedProject.repositoryIdentity.provider,
                )
              : undefined),
        }
      : null;

  const selectSurfaceInUrl = (surface: PullRequestSurface | null) =>
    updateSearch(
      surface === null
        ? clearedSelection
        : {
            repository: surface.repository,
            number: surface.number,
            selectedProjectId: surface.projectId as ProjectId,
            selectedHost: surface.host,
            ...(surface.environmentId === undefined
              ? {}
              : { selectedEnvironmentId: surface.environmentId as EnvironmentId }),
          },
    );

  const toggleRightPanel = () => {
    if (rightPanelRef === null) return;
    if (rightPanelState.isOpen) {
      useRightPanelStore.getState().close(rightPanelRef);
      updateSearch(clearedSelection);
      return;
    }
    if (selectedPullRequestSurface === null) return;
    useRightPanelStore.getState().show(rightPanelRef);
    selectSurfaceInUrl(selectedPullRequestSurface);
  };

  const unavailableProjects = new Map(
    listErrors.map(
      (error) =>
        [
          pullRequestProjectKey({ id: error.projectId, environmentId: error.environmentId }),
          error.message,
        ] as const,
    ),
  );

  const prefetchEntry = usePullRequestIntentPrefetch((entry) =>
    listedPullRequestsBySurface.has(pullRequestListEntryId(entry)),
  );
  const closeMobileSidebar = useCloseMobileSidebar();
  const selectEntry = (entry: PullRequestRowTarget) => {
    if (rightPanelRef === null) return;
    closeMobileSidebar();
    useRightPanelStore.getState().openPullRequest(rightPanelRef, entry);
    updateSearch({
      repository: entry.repository,
      number: entry.number,
      selectedProjectId: entry.projectId,
      selectedEnvironmentId: entry.environmentId,
      selectedHost: entry.host,
    });
  };

  const searchInput = (
    <PullRequestSearchInput
      value={search.q ?? ""}
      label={gt`Search pull requests`}
      placeholder={gt`Search pull requests, or label:bug`}
      busy={typedQuery.length > 0 && (!querySettled || showingCarried)}
      onChange={(query) => updateListScope({ q: query || undefined })}
      onSubmit={submitQuery}
    />
  );
  const listError = listQuery.error
    ? `${environmentLabels.get(listQuery.error.environmentId) || gt`Environment`}: ${listQuery.error.message}`
    : null;
  const carriedToNothing =
    shownCount === 0 &&
    typedQuery.length === 0 &&
    (!querySettled || (showingCarried && listQuery.isPending));
  const nowMinute = useNowMinute();
  const statusGroups = groupPullRequestsByStatus(
    uniqueBy(
      displayGroups.flatMap((group) => group.entries),
      pullRequestEntryKey,
    ),
  );
  const selectedStack = statusGroups
    .flatMap((group) => group.items)
    .flatMap((item) => (item.kind === "stack" ? [item.layers] : []))
    .find((layers) => layers.some((layer) => isSelectedPullRequest(layer, selected)));
  // The sidebar list and the split pane's table share every state but the rows themselves.
  const renderList = (rows: ReactNode) => (
    <>
      {!capabilityKnown ? (
        <PullRequestListGhost rows={7} caption={gt`Loading pull requests…`} />
      ) : !pullRequestsSupported ? (
        <PullRequestsUnavailableState
          title={gt`Pull requests unavailable`}
          error={gt`Update your T3 Code servers to browse pull requests.`}
        />
      ) : firstLoad ? (
        <PullRequestListGhost rows={7} caption={gt`Loading pull requests…`} />
      ) : listError && shownCount === 0 ? (
        <PullRequestsUnavailableState
          error={listError}
          refreshing={listQuery.isPending}
          onRetry={listQuery.retry}
        />
      ) : carriedToNothing ? (
        <PullRequestListGhost rows={7} />
      ) : shownCount === 0 ? (
        <PullRequestListEmptyState
          hasProjects={!projectsKnown || projects.length > 0}
          refreshing={refreshing}
          onRefresh={() => void refreshFromHost()}
          query={typedQuery}
          filtered={
            menuFiltered ||
            search.state !== "open" ||
            search.involvement !== "all" ||
            scopedProjectId !== undefined ||
            search.host !== undefined
          }
          searching={typedQuery.length > 0 && (!querySettled || showingCarried)}
          canLoadMore={listData?.truncated === true && (canContinue || pageSize < MAX_PAGE_SIZE)}
          loadingMore={loadingMore}
          onClearQuery={() => updateListScope({ q: undefined })}
          onLoadMore={loadMore}
        />
      ) : (
        rows
      )}

      {listError && shownCount > 0 ? (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-warning/30 bg-warning-surface px-3 py-2 text-xs">
          <span>{gt`${{ error: listError }} Showing the last pull requests loaded.`}</span>
          <Button size="xs" variant="outline" onClick={listQuery.retry}>
            <T>Retry</T>
          </Button>
        </div>
      ) : null}
      {listData?.truncated && entries.length > 0 ? (
        <div className="flex justify-center py-3 text-xs text-muted-foreground">
          {loadingMore ? (
            <span className="flex items-center gap-2">
              <Spinner aria-hidden size="sm" />
              {sentCursors === null ? gt`Updating pull requests` : gt`Loading more`}
            </span>
          ) : canContinue || pageSize < MAX_PAGE_SIZE ? (
            <Button
              size="sm"
              variant="outline"
              onClick={loadMore}
              disabled={listQuery.isPending || showingCarried}
            >
              <T>Load more pull requests</T>
            </Button>
          ) : (
            <span>
              <T>Narrow your search to find more pull requests.</T>
            </span>
          )}
        </div>
      ) : null}
    </>
  );
  const hostMenuOptions: ReadonlyArray<PullRequestFilterOption<string>> = [
    { value: "", label: gt({ context: "all hosts" })`All`, Icon: Plug2Icon },
    ...hostEntries.map((entry) => {
      const summary = "configured" in entry ? entry : undefined;
      return {
        value: entry.host,
        label: pullRequestHostLabel(hostEntries, entry),
        Icon: getSourceControlPresentationForKind(entry.kind).Icon,
        ...(summary === undefined || summary.configured
          ? {}
          : { unavailable: summary.detail ?? gt`This host could not be read.` }),
      };
    }),
  ];
  const serverMenuOptions: ReadonlyArray<PullRequestFilterOption<string>> = [
    { value: "", label: gt`All servers`, Icon: LayersIcon },
    ...capableEnvironments.map((environment) => ({
      value: environment.environmentId,
      label: environment.label,
      Icon: environmentMachineIcon(resolveEnvironmentMachineKind(environment.serverConfig)),
    })),
  ];
  const filtersMenu = (
    <PullRequestFiltersMenuInSidebarOrder
      compact
      onOpenChange={setFiltersOpen}
      state={search.state}
      stateOptions={resolveFilterOptions(STATE_TABS, resolve)}
      onState={(state) => updateListScope({ state })}
      involvement={search.involvement}
      involvementOptions={resolveFilterOptions(INVOLVEMENT_TABS, resolve)}
      onInvolvement={(involvement) => updateListScope({ involvement })}
      filters={pullRequestMenuFilters(typedParsed.filters, menuFilters)}
      onFilters={(value) => {
        const { query, filters: next } = applyPullRequestFilterChange(
          typedQuery,
          menuFilters,
          value,
        );
        updateListScope({
          ...(query === typedQuery ? {} : { q: query || undefined }),
          draft: next.draft,
          review: next.review,
          checks: next.checks,
          author: next.author,
          labels: next.labels?.flatMap((group) => group),
        });
      }}
      authorOptions={facets.authors}
      labelOptions={facets.labels}
      optionScope={filterOptionScope}
      host={search.host}
      hostOptions={hostMenuOptions}
      onHost={(host) => updateListScope({ host })}
      server={scopedEnvironmentId ?? undefined}
      serverOptions={serverMenuOptions}
      onServer={(server) => updateListScope({ environmentId: server, projectId: undefined })}
      projects={scopedProjects}
      projectId={scopedProjectId}
      projectEnvironmentId={scopedProject?.environmentId}
      unavailable={unavailableProjects}
      onProject={(projectId, environmentId) =>
        updateListScope(environmentId === undefined ? { projectId } : { projectId, environmentId })
      }
    />
  );
  const closeSurfaces = (surfaces: readonly RightPanelSurface[]) => {
    if (rightPanelRef === null) return;
    useRightPanelStore.getState().closeSurfaces(
      rightPanelRef,
      surfaces.map((surface) => surface.id),
    );
    const next = selectActiveRightPanelSurface(
      useRightPanelStore.getState().byThreadKey,
      rightPanelRef,
    );
    selectSurfaceInUrl(next?.kind === "pull-request" ? next : null);
  };

  const copyPullRequestFromShortcut = useEffectEvent((event: KeyboardEvent) => {
    const target = readActiveCopyTarget();
    if (target === null) return;
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) void copyActiveReference(target, { notifySuccess: true });
  });
  const closeActiveSurfaceFromShortcut = useEffectEvent((event: KeyboardEvent) => {
    if (activePullRequestSurface === null) return;
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) closeSurfaces([activePullRequestSurface]);
  });
  const toggleRightPanelFromShortcut = useEffectEvent((event: KeyboardEvent) => {
    if (!rightPanelAvailable) return;
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) toggleRightPanel();
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- document keydown listener for the right panel and copy-reference shortcuts
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || isCommandPaletteOpen() || !isKeyForView(event, inSplitPane))
        return;
      const command = resolveShortcutCommand(event, keybindings, {
        context: getShortcutContext(),
      });
      if (isRightPanelShortcutBlockedByContextMenu(command)) return;
      const isCloseOrToggle = command === "rightPanel.close" || command === "rightPanel.toggle";
      if (isCloseOrToggle && document.querySelector(TYPE_TO_FOCUS_FLOATING_LAYER_SELECTOR) !== null)
        return;
      if (command === "rightPanel.close") closeActiveSurfaceFromShortcut(event);
      if (command === "rightPanel.toggle") toggleRightPanelFromShortcut(event);
      if (command === "thread.copyReference") copyPullRequestFromShortcut(event);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [inSplitPane, keybindings]);

  const header = (
    <>
      <ProjectScopePicker
        label={gt`Pull request project`}
        projects={pickerProjects}
        value={scopedProject ?? null}
        onChange={(project) =>
          updateListScope({ projectId: project?.id, environmentId: project?.environmentId })
        }
      />
      <span className="min-w-0 flex-1" />
      <Button
        size="icon-sm"
        variant="ghost"
        aria-label={gt`Refresh pull requests`}
        onClick={() => void refreshFromHost()}
        disabled={refreshing}
        className="[-webkit-app-region:no-drag]"
      >
        <RefreshIcon size="md" refreshing={refreshing} />
      </Button>
    </>
  );
  const savedViewsMenu = (
    <SavedViewsMenu
      compact
      kind={PULL_REQUEST_SAVED_VIEWS}
      preferences={search}
      onApply={(preferences) => updateListScope(pullRequestSavedViewPatch(preferences))}
    />
  );
  const involvementTabs = (
    <PullRequestInvolvementTabs
      value={search.involvement}
      onChange={(involvement) => updateListScope({ involvement })}
    />
  );
  const showsDetail =
    pullRequestsSupported && activePullRequestSurface !== null && panelEnvironmentId !== null;
  // With nothing open, the split pane gives the whole width to the list, laid out as a table.
  if (inSplitPane && !showsDetail) {
    return (
      <div className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto">
        <RepoTableFrame
          header={header}
          controls={
            <>
              {involvementTabs}
              <span className="min-w-0 flex-1" />
              <div className="w-56">{searchInput}</div>
              {savedViewsMenu}
              {filtersMenu}
            </>
          }
        >
          {renderList(
            statusGroups.map((group) => (
              <RepoSection
                key={group.key}
                title={resolve(group.label)}
                count={group.count}
                columns="pullRequests"
              >
                {group.items
                  .flatMap((item) => (item.kind === "row" ? [item.entry] : item.layers))
                  .map((entry) => (
                    <RepoPullRequestRow
                      key={pullRequestEntryKey(entry)}
                      entry={entry}
                      stat={
                        entry.additions > 0 || entry.deletions > 0
                          ? entry
                          : statsByRow.get(pullRequestDiffStatKey(entry))
                      }
                      onOpen={() => selectEntry(entry)}
                    />
                  ))}
              </RepoSection>
            )),
          )}
        </RepoTableFrame>
      </div>
    );
  }

  return (
    <div className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      <PageSidebar header={header}>
        <SidebarGroup>
          <div className="flex flex-col gap-2">
            {involvementTabs}
            <div className="flex items-center gap-1">
              <div className="min-w-0 flex-1">{searchInput}</div>
              {savedViewsMenu}
              {filtersMenu}
            </div>
            {renderList(
              <PullRequestSidebarList
                groups={statusGroups}
                selected={selected}
                onSelect={selectEntry}
                onIntent={prefetchEntry}
              />,
            )}
          </div>
        </SidebarGroup>
      </PageSidebar>
      {showsDetail ? (
        <PullRequestDetailPanel
          getShortcutContext={getShortcutContext}
          shortcutsEnabled
          key={activePullRequestSurface.id}
          onClose={() => closeSurfaces([activePullRequestSurface])}
          revealUrl={activePullRequestSurface.revealUrl}
          onRevealSettled={(revealUrl) => {
            if (rightPanelRef === null) return;
            useRightPanelStore
              .getState()
              .settlePullRequestReveal(rightPanelRef, activePullRequestSurface.id, revealUrl);
          }}
          environmentId={panelEnvironmentId}
          onSelectPullRequest={(reference) => {
            if (rightPanelRef === null) return;
            useRightPanelStore.getState().openPullRequest(rightPanelRef, {
              projectId: reference.projectId,
              repository: reference.repository,
              number: reference.number,
              ...(reference.host ? { host: reference.host } : {}),
              environmentId: panelEnvironmentId,
            });
            updateSearch({
              repository: reference.repository,
              number: reference.number,
              selectedHost: reference.host,
              selectedProjectId: reference.projectId,
              selectedEnvironmentId: panelEnvironmentId,
            });
          }}
          reference={pullRequestPanelReference({
            ...activePullRequestSurface,
            projectId: activePullRequestSurface.projectId as ProjectId,
          })}
          listEntry={
            listedPullRequestsBySurface.get(pullRequestListEntryId(activePullRequestSurface)) ??
            null
          }
          refreshToken={detailRefreshToken}
          tabOnPage
          layout="page"
          properties={
            selectedStack === undefined ? undefined : (
              <PullRequestProperty label={gt`Stack`}>
                <PullRequestStackLayers
                  layers={selectedStack}
                  selected={selected}
                  onSelect={selectEntry}
                />
              </PullRequestProperty>
            )
          }
          onActed={(action, phase = "done", reply) => {
            // From every row held, not the ones on screen: a pull request closed from an open
            // list has left the screen, and reopening it has to find it anyway.
            const acted = heldPullRequestsBySurface.get(
              pullRequestListEntryId(activePullRequestSurface),
            );
            if (reply !== undefined) {
              if (acted !== undefined) {
                if (action !== undefined) overrideEntry(acted, action, reply);
                detailOverrideTokens.current.delete(pullRequestEntryKey(acted));
              }
              return;
            }
            const stateOnly =
              action !== undefined &&
              acted !== undefined &&
              pullRequestOverrideAfterAction(acted, action, new Date(), 0) !== null;
            if (stateOnly) {
              const key = pullRequestEntryKey(acted);
              if (phase === "sent" && action !== "merge") {
                detailOverrideTokens.current.set(key, overrideEntry(acted, action));
              }
              if (phase === "failed" && action !== "merge") {
                revertOverride(key, detailOverrideTokens.current.get(key) ?? null);
              }
              if (phase !== "sent") detailOverrideTokens.current.delete(key);
              if (phase === "done" && action === "merge") {
                overrideEntry(acted, action);
                refreshListAndStats(undefined, panelEnvironmentId);
              }
              return;
            }
            if (phase === "done") refreshListAndStats(undefined, panelEnvironmentId);
          }}
        />
      ) : (
        <PullRequestsEmptyDetail count={shownCount} loading={firstLoad}>
          <PullRequestAttentionCard
            items={pullRequestsNeedingAttention(
              // A single tab lists its rows as "others"; they are all reviews or all the viewer's.
              displayGroups.map((group) =>
                group.key !== "others" || search.involvement === "all"
                  ? group
                  : {
                      ...group,
                      key:
                        search.involvement === "reviewing"
                          ? ("reviewRequested" as const)
                          : ("authored" as const),
                    },
              ),
              Date.parse(nowMinute),
            )}
            projectOf={(entry) =>
              projects.find(
                (project) =>
                  project.id === entry.projectId && project.environmentId === entry.environmentId,
              )
            }
            onSelect={selectEntry}
          />
        </PullRequestsEmptyDetail>
      )}
    </div>
  );
}

function PullRequestFiltersMenuInSidebarOrder(
  props: ComponentProps<typeof PullRequestFiltersMenu>,
) {
  const sidebarProjectGroups = useSidebarProjectGroups();
  const projects = sortProjectsByGroupOrder(props.projects, sidebarProjectGroups);
  return <PullRequestFiltersMenu {...props} projects={projects} />;
}

function uniqueBy<Item>(items: ReadonlyArray<Item>, keyOf: (item: Item) => string) {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = keyOf(item);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function PullRequestInvolvementTabs({
  value,
  onChange,
}: {
  value: PullRequestInvolvement;
  onChange: (value: PullRequestInvolvement) => void;
}) {
  const resolve = useMessages();
  return (
    <ToggleGroup
      size="segmented"
      variant="segmented"
      value={[value]}
      onValueChange={(next) => {
        const picked = INVOLVEMENT_TABS.find((tab) => tab.value === next[0]);
        if (picked) onChange(picked.value);
      }}
    >
      {INVOLVEMENT_TABS.map((tab) => (
        <Toggle key={tab.value} value={tab.value}>
          {resolve(tab.label)}
        </Toggle>
      ))}
    </ToggleGroup>
  );
}

function PullRequestsEmptyDetail({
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
          ? gt`Loading pull requests…`
          : gt`${plural(
              { count },
              {
                one: part`${{ count }} pull request`,
                other: part`${{ count }} pull requests`,
              },
            )}`
      }
      description={<T>Pick one from the list to see its overview and diff.</T>}
    >
      {children}
    </DetailPageEmpty>
  );
}
