import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { resolveThreadListRowStatus } from "@t3tools/client-runtime/state/thread-status";
import type {
  IssueListEntry,
  PipelineRun,
  PullRequestCheckStatus,
  PullRequestChecksState,
  PullRequestLabel,
} from "@t3tools/contracts";
import { useGT, useMessages } from "gt-react";
import { ChevronRightIcon, MessageSquareIcon, RotateCcwIcon } from "lucide-react";
import { useState, type MouseEvent, type ReactNode } from "react";

import { cn } from "~/lib/utils";
import { IssueStateGlyph } from "../issue/issuePresentation";
import type { EnvironmentPullRequestEntry } from "../pullRequest/pullRequestList.logic";
import { PullRequestRowGlyph } from "../pullRequest/PullRequestListRow";
import {
  PullRequestActorAvatar,
  PullRequestCheckStatusIcon,
  PullRequestDiffStat,
  PullRequestLabelChip,
  pullRequestCheckStatusLabel,
  pullRequestChecksStatePresentation,
} from "../pullRequest/pullRequestPresentation";
import { RelativeTime } from "../RelativeTime";
import { TopStatusIcon } from "../sidebar/SidebarThreadRow";
import { Button } from "../ui/button";

/**
 * Fixed widths, so the section header can label each right-hand column above its cells. A narrow
 * section, such as one in the split pane, drops the diff size to leave the title room.
 */
export const COLUMN = {
  status: "w-20",
  changes: "hidden w-24 justify-end @xl/section:flex",
  checks: "w-20",
  person: "w-14 justify-end",
  comments: "w-10",
  behind: "w-20",
  load: "w-28 justify-end",
} as const;

export type RepoColumns = "threads" | "pullRequests" | "issues" | "pipelines" | "deployments";

function useColumnLabels(columns: RepoColumns) {
  const gt = useGT();
  const status = { width: COLUMN.status, label: gt`Status` };
  switch (columns) {
    case "threads":
      return [status];
    case "pullRequests":
      return [
        { width: COLUMN.changes, label: gt`Changes` },
        { width: COLUMN.checks, label: gt`Checks` },
        { width: COLUMN.person, label: gt`Author` },
      ];
    case "issues":
      return [
        { width: COLUMN.comments, label: "" },
        { width: COLUMN.person, label: gt`Assignee` },
      ];
    case "pipelines":
      return [status, { width: COLUMN.person, label: gt`Started by` }];
    case "deployments":
      return [
        { width: COLUMN.behind, label: gt`Behind` },
        { width: COLUMN.load, label: gt`CPU` },
        { width: COLUMN.load, label: gt`Memory` },
      ];
  }
}

/** Labels the row's right-hand columns while the pointer or focus is in the section. */
function ColumnLabels(props: { readonly columns: RepoColumns }) {
  const gt = useGT();
  const labels = useColumnLabels(props.columns);
  return (
    <span
      aria-hidden
      className="ms-auto flex items-center gap-3 font-normal whitespace-nowrap text-muted-foreground opacity-0 transition-opacity group-focus-within/section:opacity-100 group-hover/section:opacity-100"
    >
      <span className="flex items-center gap-4">
        {labels.map((column) => (
          <span
            key={`${column.width}:${column.label}`}
            className={cn("flex shrink-0", column.width)}
          >
            {column.label}
          </span>
        ))}
      </span>
      <span className="w-14 shrink-0 text-right">
        {props.columns === "deployments" ? gt`Deployed` : gt`Updated`}
      </span>
      {props.columns === "pipelines" ? <span className="w-6 shrink-0" /> : null}
      {props.columns === "deployments" ? <span className="w-12 shrink-0" /> : null}
    </span>
  );
}

/** The repository page's column: its header, a row of controls, then its sections. */
export function RepoTableFrame(props: {
  readonly header: ReactNode;
  readonly controls: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-6 py-5">
      <header className="flex items-center gap-2">{props.header}</header>
      <div className="flex flex-wrap items-center gap-2">{props.controls}</div>
      {props.children}
    </div>
  );
}

/** A titled group of rows with its count; the header folds it. */
export function RepoSection(props: {
  readonly title: string;
  readonly count: number;
  readonly columns: RepoColumns;
  readonly defaultOpen?: boolean;
  /** Shown in place of rows while loading, on an error, or when there is nothing. */
  readonly placeholder?: ReactNode;
  readonly children: ReactNode;
}) {
  const [open, setOpen] = useState(props.defaultOpen ?? true);
  return (
    <section className="group/section @container/section flex flex-col overflow-hidden rounded-lg bg-foreground/[0.035]">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex h-9 items-center gap-1.5 bg-foreground/[0.09] px-3 text-left text-xs font-medium text-foreground hover:bg-foreground/[0.12]"
      >
        <ChevronRightIcon
          aria-hidden
          className={cn("size-3.5 text-muted-foreground transition-transform", open && "rotate-90")}
        />
        {props.title}
        <span className="text-muted-foreground tabular-nums">{props.count}</span>
        {open && !props.placeholder ? <ColumnLabels columns={props.columns} /> : null}
      </button>
      {open ? (
        props.placeholder ? (
          <p className="px-3 py-3 text-xs text-muted-foreground">{props.placeholder}</p>
        ) : (
          <ul className="flex flex-col">{props.children}</ul>
        )
      ) : null}
    </section>
  );
}

/** One row: glyph, number, title over its details, then right-aligned facts and the age. */
function RepoRow(props: {
  readonly glyph: ReactNode;
  readonly number?: string | undefined;
  readonly title: string;
  readonly meta: ReactNode;
  readonly trailing?: ReactNode;
  readonly updatedAt: string;
  readonly onOpen: (event: MouseEvent<HTMLButtonElement>) => void;
  /** A control beside the row, outside its button. */
  readonly action?: ReactNode;
}) {
  return (
    <li className="flex items-center border-b border-border/50 last:border-b-0 hover:bg-foreground/[0.05]">
      <button
        type="button"
        onClick={props.onOpen}
        className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5 text-left focus-visible:bg-foreground/[0.05] focus-visible:outline-none"
      >
        <span className="flex w-4 shrink-0 justify-center">{props.glyph}</span>
        {props.number ? (
          <span className="w-12 shrink-0 font-mono text-xs text-muted-foreground tabular-nums">
            {props.number}
          </span>
        ) : null}
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-sm text-foreground">{props.title}</span>
          <span className="flex min-w-0 items-center gap-1.5 truncate text-xs text-muted-foreground">
            {props.meta}
          </span>
        </span>
        {props.trailing ? (
          <span className="flex shrink-0 items-center gap-4 text-xs">{props.trailing}</span>
        ) : null}
        <span className="w-14 shrink-0 text-right text-xs whitespace-nowrap text-muted-foreground tabular-nums">
          <RelativeTime timestamp={props.updatedAt} compact />
        </span>
      </button>
      {props.action ? <span className="flex shrink-0 pe-3">{props.action}</span> : null}
    </li>
  );
}

/** A row's labels in their tracker colors, after the author. */
function LabelChips(props: {
  readonly labels: ReadonlyArray<Pick<PullRequestLabel, "name" | "color" | "description">>;
}) {
  if (props.labels.length === 0) return null;
  return (
    <span className="flex min-w-0 shrink gap-1 overflow-hidden">
      {props.labels.map((label) => (
        <PullRequestLabelChip key={label.name} label={label} />
      ))}
    </span>
  );
}

export function MetaSeparator() {
  return <span aria-hidden>·</span>;
}

export function Branch(props: { readonly name: string }) {
  return <span className="min-w-0 truncate font-mono">{props.name}</span>;
}

export function RepoThreadRow(props: {
  readonly thread: EnvironmentThreadShell;
  readonly onOpen: () => void;
}) {
  const gt = useGT();
  const { thread } = props;
  const status = resolveThreadListRowStatus(thread);
  const finished = thread.settledOverride === "settled";
  const shown =
    status === "preparing" || status === "working"
      ? {
          icon: "working" as const,
          label: gt({ context: "thread status" })`Working`,
          className: "text-info-foreground",
        }
      : status === "waiting"
        ? {
            icon: "waiting" as const,
            label: gt({ context: "thread status" })`Waiting`,
            className: "text-muted-foreground",
          }
        : status === "approval"
          ? {
              icon: "approval" as const,
              label: gt({ context: "thread status: needs approval" })`Approval`,
              className: "text-warning-foreground",
            }
          : status === "input"
            ? {
                icon: "input" as const,
                label: gt({ context: "thread status: needs user input" })`Input`,
                className: "text-indigo-600 dark:text-indigo-300",
              }
            : status === "request"
              ? {
                  icon: "request" as const,
                  label: gt({ context: "thread status: guest request" })`Request`,
                  className: "text-guest-foreground",
                }
              : status === "limited"
                ? {
                    icon: "failed" as const,
                    label: gt({ context: "thread status: usage limited" })`Limited`,
                    className: "text-warning-foreground",
                  }
                : status === "failed"
                  ? {
                      icon: "failed" as const,
                      label: gt({ context: "thread status" })`Failed`,
                      className: "text-error-foreground",
                    }
                  : {
                      icon: "done" as const,
                      label: gt({ context: "thread status" })`Done`,
                      className: finished ? "text-muted-foreground" : "text-success-foreground",
                    };
  return (
    <RepoRow
      glyph={<TopStatusIcon icon={shown.icon} className={cn("size-4", shown.className)} />}
      title={thread.title}
      meta={thread.branch ? <Branch name={thread.branch} /> : null}
      trailing={<span className={cn(COLUMN.status, shown.className)}>{shown.label}</span>}
      updatedAt={thread.updatedAt}
      onOpen={props.onOpen}
    />
  );
}

const CHECKS_STATE_STATUS = {
  passing: "success",
  failing: "failure",
  pending: "pending",
} as const satisfies Record<PullRequestChecksState, PullRequestCheckStatus>;

function ChecksStatus(props: { readonly state: PullRequestChecksState }) {
  const resolve = useMessages();
  const presentation = pullRequestChecksStatePresentation(props.state, resolve);
  return (
    <span className="flex items-center gap-1.5 text-muted-foreground">
      <presentation.Icon aria-hidden className={cn("size-4", presentation.toneClassName)} />
      {pullRequestCheckStatusLabel(
        { status: CHECKS_STATE_STATUS[props.state], url: null },
        resolve,
      )}
    </span>
  );
}

export function RepoPullRequestRow(props: {
  readonly entry: EnvironmentPullRequestEntry;
  readonly stat: { readonly additions: number; readonly deletions: number } | undefined;
  readonly onOpen: () => void;
}) {
  const { entry } = props;
  return (
    <RepoRow
      glyph={<PullRequestRowGlyph state={entry.state} isDraft={entry.isDraft} />}
      number={`#${entry.number}`}
      title={entry.title}
      meta={
        <>
          <span className="truncate">{entry.author?.name ?? entry.author?.login}</span>
          <LabelChips labels={entry.labels} />
          <MetaSeparator />
          <Branch name={entry.headBranch} />
        </>
      }
      trailing={
        <>
          <span className={cn("flex", COLUMN.changes)}>
            {props.stat ? <PullRequestDiffStat {...props.stat} /> : null}
          </span>
          <span className={COLUMN.checks}>
            {entry.checksState ? <ChecksStatus state={entry.checksState} /> : null}
          </span>
          <span className={cn("flex", COLUMN.person)}>
            <PullRequestActorAvatar actor={entry.author} className="size-5" />
          </span>
        </>
      }
      updatedAt={entry.updatedAt}
      onOpen={props.onOpen}
    />
  );
}

export function RepoIssueRow(props: {
  readonly entry: IssueListEntry;
  readonly onOpen: (event: MouseEvent<HTMLButtonElement>) => void;
}) {
  const { entry } = props;
  const assignee = entry.assignees[0] ?? null;
  return (
    <RepoRow
      glyph={<IssueStateGlyph state={entry.state} />}
      number={entry.displayKey}
      title={entry.title}
      meta={
        <>
          <span className="truncate">{entry.author?.name ?? entry.author?.login}</span>
          <LabelChips labels={entry.labels} />
        </>
      }
      trailing={
        <>
          <span className={cn("flex items-center gap-1 text-muted-foreground", COLUMN.comments)}>
            {entry.commentCount > 0 ? (
              <>
                <MessageSquareIcon aria-hidden className="size-3.5" />
                {entry.commentCount}
              </>
            ) : null}
          </span>
          <span className={cn("flex", COLUMN.person)}>
            {assignee ? <PullRequestActorAvatar actor={assignee} className="size-5" /> : null}
          </span>
        </>
      }
      updatedAt={entry.updatedAt}
      onOpen={props.onOpen}
    />
  );
}

export function RepoPipelineRow(props: {
  readonly run: PipelineRun;
  readonly onOpen: () => void;
  /** Shown for a finished run that did not pass, when the viewer may re-run it. */
  readonly onRerun?: (() => void) | undefined;
}) {
  const gt = useGT();
  const resolve = useMessages();
  const { run } = props;
  return (
    <RepoRow
      glyph={<PullRequestCheckStatusIcon status={run.status} />}
      number={`#${run.runNumber}`}
      title={run.workflow}
      meta={
        <>
          <span className="truncate">{run.title}</span>
          {run.branch ? (
            <>
              <MetaSeparator />
              <Branch name={run.branch} />
            </>
          ) : null}
          {run.event ? (
            <>
              <MetaSeparator />
              <span className="shrink-0">{run.event.replaceAll("_", " ")}</span>
            </>
          ) : null}
        </>
      }
      trailing={
        <>
          <span className={cn("text-muted-foreground", COLUMN.status)}>
            {pullRequestCheckStatusLabel({ status: run.status, url: null }, resolve)}
          </span>
          <span className={cn("flex", COLUMN.person)}>
            {run.actor ? <PullRequestActorAvatar actor={run.actor} className="size-5" /> : null}
          </span>
        </>
      }
      updatedAt={run.updatedAt}
      onOpen={props.onOpen}
      action={
        props.onRerun ? (
          <Button
            size="icon-xs"
            variant="ghost"
            aria-label={gt`Re-run failed jobs`}
            onClick={props.onRerun}
          >
            <RotateCcwIcon aria-hidden />
          </Button>
        ) : (
          <span className="size-6" />
        )
      }
    />
  );
}
