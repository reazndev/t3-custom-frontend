import { ProjectFavicon, type ProjectFaviconProject } from "~/components/ProjectFavicon";
import {
  issueTrackerKey,
  type EnvironmentIssueEntry,
  type groupIssues,
} from "@t3tools/client-runtime/issue-list";
import type { IssueTrackerKind } from "@t3tools/contracts";
import { issueTrackerDetailText } from "@t3tools/client-runtime/state/issue-trackers";
import { issueEntryKey } from "@t3tools/client-runtime/state/issues";
import { useGT, useMessages } from "gt-react";
import { ChevronRightIcon } from "lucide-react";
import { useState, type ReactNode } from "react";

import { RelativeTime } from "~/components/RelativeTime";
import { cn } from "~/lib/utils";

import { PullRequestTitleText } from "../pullRequest/PullRequestTitleText";
import { ISSUE_ATTENTION_LABELS, type IssueAttentionReason } from "./issueAttention.logic";
import { IssueStateGlyph, issueTrackerPresentation } from "./issuePresentation";

export type IssueRowTarget = Pick<
  EnvironmentIssueEntry,
  "environmentId" | "projectId" | "tracker" | "host" | "scope" | "key" | "url"
>;

type IssueGroup = ReturnType<typeof groupIssues>[number];
type IssueEntry = IssueGroup["rows"][number];

function IssueSidebarRow({
  entry,
  selected,
  onSelect,
  onIntent,
}: {
  entry: IssueEntry;
  selected: boolean;
  onSelect: (entry: IssueRowTarget) => void;
  onIntent: (entry: IssueRowTarget | null) => void;
}) {
  return (
    <button
      type="button"
      aria-current={selected ? "true" : undefined}
      onClick={() => onSelect(entry)}
      onPointerEnter={() => onIntent(entry)}
      onPointerLeave={(event) => {
        if (event.currentTarget !== document.activeElement) onIntent(null);
      }}
      onFocus={() => onIntent(entry)}
      onBlur={(event) => {
        if (!event.currentTarget.matches(":hover")) onIntent(null);
      }}
      className={cn(
        "flex h-8 w-full min-w-0 items-center gap-2 rounded-md px-2 text-left text-sm outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring",
        selected
          ? "bg-sidebar-row-active text-sidebar-foreground"
          : "text-sidebar-foreground/90 hover:bg-sidebar-row-hover",
      )}
    >
      <IssueStateGlyph state={entry.state} />
      <span className="min-w-0 truncate">
        <PullRequestTitleText title={entry.title} />
      </span>
      <span className="ml-auto shrink-0 pl-1 text-xs tabular-nums text-muted-foreground">
        <RelativeTime timestamp={entry.updatedAt} compact />
      </span>
    </button>
  );
}

/** One collapsible section per tracker account, as the page groups its listing. */
export function IssueSidebarList({
  groups,
  selected,
  searching,
  onSelect,
  onIntent,
  footer,
}: {
  groups: ReadonlyArray<IssueGroup>;
  selected: IssueEntry | null;
  searching: boolean;
  onSelect: (entry: IssueRowTarget) => void;
  onIntent: (entry: IssueRowTarget | null) => void;
  /** The group's "Load more" controls, owned by the page that holds the cursors. */
  footer: (group: IssueGroup) => ReactNode;
}) {
  const gt = useGT();
  const resolve = useMessages();
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set());
  const toggle = (key: string) =>
    setCollapsed((current) => {
      const next = new Set(current);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  const note = "px-2 py-1 text-xs text-muted-foreground";
  return (
    <div className="flex flex-col gap-3">
      {groups.map((group) => {
        const key = issueTrackerKey(group.tracker);
        const open = !collapsed.has(key);
        const presentation = issueTrackerPresentation(group.tracker.tracker);
        const name = issueTrackerGroupName(group.tracker, groups.length);
        return (
          <section key={key} aria-label={name}>
            <button
              type="button"
              aria-expanded={open}
              onClick={() => toggle(key)}
              className="flex h-7 max-w-full items-center gap-1.5 rounded-md px-2 text-xs font-medium text-muted-foreground outline-none hover:text-sidebar-foreground focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring"
            >
              <presentation.Icon aria-hidden className="size-3.5 shrink-0" />
              <span className="truncate">{name}</span>
              <span className="tabular-nums text-muted-foreground/70">{group.rows.length}</span>
              <ChevronRightIcon
                aria-hidden
                className={cn("size-3 shrink-0 transition-transform", open && "rotate-90")}
              />
            </button>
            {open ? (
              <div className="flex flex-col gap-px">
                {!group.tracker.configured ? (
                  <p className={note}>
                    {group.tracker.detail === null
                      ? gt`This tracker cannot be read right now.`
                      : issueTrackerDetailText(group.tracker.detail, resolve)}
                  </p>
                ) : null}
                {group.errors.map((error) => (
                  <p
                    key={`${error.environmentId}:${error.projectTitle}`}
                    className="px-2 py-1 text-xs text-destructive"
                  >
                    {error.projectTitle}: {error.message}
                  </p>
                ))}
                {group.tracker.configured &&
                group.rows.length === 0 &&
                group.errors.length === 0 ? (
                  <p className={note}>
                    {searching ? gt`Nothing matches that.` : gt`No issues under these filters.`}
                  </p>
                ) : null}
                {group.rows.map((row) => (
                  <IssueSidebarRow
                    key={`${row.environmentId}:${issueEntryKey(row)}`}
                    entry={row}
                    selected={row === selected}
                    onSelect={onSelect}
                    onIntent={onIntent}
                  />
                ))}
                {footer(group)}
              </div>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}

/** A tracker's name over its group, with its host once several trackers are listed. */
export function issueTrackerGroupName(
  tracker: { readonly tracker: IssueTrackerKind; readonly host: string },
  groupCount: number,
) {
  const { providerName } = issueTrackerPresentation(tracker.tracker);
  return groupCount > 1 && providerName.toLowerCase() !== tracker.host
    ? `${providerName} · ${tracker.host}`
    : providerName;
}

/** A short list of issues worth a look, with why each one made the list. */
export function IssueAttentionCard({
  items,
  projectOf,
  onSelect,
}: {
  items: ReadonlyArray<{ readonly entry: IssueEntry; readonly reason: IssueAttentionReason }>;
  projectOf: (entry: IssueEntry) => ProjectFaviconProject | undefined;
  onSelect: (entry: IssueRowTarget) => void;
}) {
  const gt = useGT();
  const resolve = useMessages();
  if (items.length === 0) return null;
  return (
    <section
      aria-label={gt`Needs your attention`}
      className="flex w-full max-w-lg flex-col gap-px rounded-xl bg-muted/50 p-1.5 text-left"
    >
      {items.map(({ entry, reason }) => {
        const project = projectOf(entry);
        return (
          <button
            key={`${entry.environmentId}:${issueEntryKey(entry)}`}
            type="button"
            onClick={() => onSelect(entry)}
            className="flex w-full min-w-0 items-center gap-3 rounded-lg px-2.5 py-2 text-left outline-none hover:bg-accent focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring"
          >
            {project ? (
              <ProjectFavicon project={project} className="size-5 shrink-0" />
            ) : (
              <IssueStateGlyph state={entry.state} />
            )}
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-sm">
                <PullRequestTitleText title={entry.title} />
              </span>
              <span className="truncate text-xs text-muted-foreground">
                {entry.projectTitle} {entry.displayKey} ·{" "}
                <RelativeTime timestamp={entry.updatedAt} />
              </span>
            </span>
            <span
              className={cn(
                "shrink-0 text-xs",
                reason === "assigned" ? "font-medium text-foreground" : "text-muted-foreground",
              )}
            >
              {resolve(ISSUE_ATTENTION_LABELS[reason])}
            </span>
          </button>
        );
      })}
    </section>
  );
}
