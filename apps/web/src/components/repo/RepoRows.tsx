import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { resolveThreadListRowStatus } from "@t3tools/client-runtime/state/thread-status";
import type { IssueListEntry, PullRequestChecksState } from "@t3tools/contracts";
import { useGT, useMessages } from "gt-react";
import { ChevronRightIcon, MessageSquareIcon } from "lucide-react";
import { useState, type MouseEvent, type ReactNode } from "react";

import { cn } from "~/lib/utils";
import { IssueStateGlyph } from "../issue/issuePresentation";
import type { EnvironmentPullRequestEntry } from "../pullRequest/pullRequestList.logic";
import { PullRequestRowGlyph } from "../pullRequest/PullRequestListRow";
import {
  PullRequestActorAvatar,
  PullRequestDiffStat,
  pullRequestChecksStatePresentation,
} from "../pullRequest/pullRequestPresentation";
import { RelativeTime } from "../RelativeTime";
import { TopStatusIcon } from "../sidebar/SidebarThreadRow";

/** A titled group of rows with its count; the header folds it. */
export function RepoSection(props: {
  readonly title: string;
  readonly count: number;
  readonly defaultOpen?: boolean;
  /** Shown in place of rows while loading, on an error, or when there is nothing. */
  readonly placeholder?: ReactNode;
  readonly children: ReactNode;
}) {
  const [open, setOpen] = useState(props.defaultOpen ?? true);
  return (
    <section className="flex flex-col overflow-hidden rounded-lg bg-foreground/[0.035]">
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
}) {
  return (
    <li className="border-b border-border/50 last:border-b-0">
      <button
        type="button"
        onClick={props.onOpen}
        className="flex w-full min-w-0 items-center gap-3 px-3 py-2.5 text-left hover:bg-foreground/[0.05] focus-visible:bg-foreground/[0.05] focus-visible:outline-none"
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
    </li>
  );
}

function MetaSeparator() {
  return <span aria-hidden>·</span>;
}

function Branch(props: { readonly name: string }) {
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
      trailing={<span className={cn("w-20", shown.className)}>{shown.label}</span>}
      updatedAt={thread.updatedAt}
      onOpen={props.onOpen}
    />
  );
}

function ChecksStatus(props: { readonly state: PullRequestChecksState }) {
  const gt = useGT();
  const resolve = useMessages();
  const presentation = pullRequestChecksStatePresentation(props.state, resolve);
  const label =
    props.state === "passing"
      ? gt({ context: "pull request checks" })`Passed`
      : props.state === "failing"
        ? gt({ context: "pull request checks" })`Failed`
        : gt({ context: "pull request checks" })`Running`;
  return (
    <span className="flex items-center gap-1.5 text-muted-foreground">
      <presentation.Icon aria-hidden className={cn("size-4", presentation.toneClassName)} />
      {label}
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
          <MetaSeparator />
          <Branch name={entry.headBranch} />
        </>
      }
      trailing={
        <>
          {props.stat ? <PullRequestDiffStat {...props.stat} /> : null}
          <span className="w-20">
            {entry.checksState ? <ChecksStatus state={entry.checksState} /> : null}
          </span>
          <PullRequestActorAvatar actor={entry.author} className="size-5" />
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
          {entry.labels.length > 0 ? (
            <>
              <MetaSeparator />
              <span className="truncate">{entry.labels.map((label) => label.name).join(", ")}</span>
            </>
          ) : null}
        </>
      }
      trailing={
        <>
          <span className="flex w-8 items-center gap-1 text-muted-foreground">
            {entry.commentCount > 0 ? (
              <>
                <MessageSquareIcon aria-hidden className="size-3.5" />
                {entry.commentCount}
              </>
            ) : null}
          </span>
          <span className="flex size-5 items-center justify-center">
            {assignee ? <PullRequestActorAvatar actor={assignee} className="size-5" /> : null}
          </span>
        </>
      }
      updatedAt={entry.updatedAt}
      onOpen={props.onOpen}
    />
  );
}
