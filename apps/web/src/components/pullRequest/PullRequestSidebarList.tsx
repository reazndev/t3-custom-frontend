import { useGT, useMessages } from "gt-react";
import { ChevronRightIcon, GitBranchIcon } from "lucide-react";
import { useState, type ReactNode } from "react";

import { ProjectFavicon, type ProjectFaviconProject } from "~/components/ProjectFavicon";
import { RelativeTime } from "~/components/RelativeTime";
import { cn } from "~/lib/utils";

import { pullRequestEntryKey, type EnvironmentPullRequestEntry } from "./pullRequestList.logic";
import { PullRequestRowGlyph } from "./PullRequestListRow";
import { PullRequestGlyph } from "./pullRequestIcons";
import { PullRequestTitleText } from "./PullRequestTitleText";
import {
  PULL_REQUEST_ATTENTION_LABELS,
  type PullRequestAttentionReason,
} from "./pullRequestAttention.logic";
import {
  pullRequestStatus,
  type groupPullRequestsByStatus,
  type PullRequestStatusKey,
} from "./pullRequestStacks.logic";

export type PullRequestRowTarget = Pick<
  EnvironmentPullRequestEntry,
  "environmentId" | "projectId" | "host" | "repository" | "number"
>;

const STATUS_TONE: Record<PullRequestStatusKey, string> = {
  ready: "text-success-foreground",
  needsWork: "text-error-foreground",
  open: "text-success-foreground",
  draft: "text-muted-foreground",
  merged: "text-violet-500 dark:text-violet-300",
  closed: "text-muted-foreground",
};

type Groups = ReturnType<typeof groupPullRequestsByStatus<EnvironmentPullRequestEntry>>;

interface Selection {
  readonly environmentId: string | undefined;
  readonly host: string | undefined;
  readonly repository: string;
  readonly number: number;
}

export const isSelectedPullRequest = (
  entry: EnvironmentPullRequestEntry,
  selected: Selection | null,
) =>
  selected !== null &&
  selected.environmentId === entry.environmentId &&
  (selected.host === undefined || selected.host.toLowerCase() === entry.host.toLowerCase()) &&
  selected.repository.toLowerCase() === entry.repository.toLowerCase() &&
  selected.number === entry.number;

const ROW_CLASS =
  "group/sidebar-pr flex h-8 w-full min-w-0 items-center gap-2 rounded-md px-2 text-left text-sm outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring";

function RowShell({
  selected,
  depth = 0,
  onClick,
  onIntent,
  label,
  expanded,
  children,
}: {
  selected: boolean;
  depth?: 0 | 1 | undefined;
  expanded?: boolean | undefined;
  onClick: () => void;
  onIntent?: ((active: boolean) => void) | undefined;
  label?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-current={selected ? "true" : undefined}
      aria-label={label}
      aria-expanded={expanded}
      onClick={onClick}
      onPointerEnter={() => onIntent?.(true)}
      onPointerLeave={() => onIntent?.(false)}
      onFocus={() => onIntent?.(true)}
      onBlur={(event) => {
        if (!event.currentTarget.matches(":hover")) onIntent?.(false);
      }}
      className={cn(
        ROW_CLASS,
        depth === 1 && "pl-7",
        selected
          ? "bg-sidebar-row-active text-sidebar-foreground"
          : "text-sidebar-foreground/90 hover:bg-sidebar-row-hover",
      )}
    >
      {children}
    </button>
  );
}

function Age({ timestamp }: { timestamp: string | undefined }) {
  if (timestamp === undefined) return null;
  return (
    <span className="ml-auto shrink-0 pl-1 text-xs tabular-nums text-muted-foreground">
      <RelativeTime timestamp={timestamp} compact />
    </span>
  );
}

function PullRequestSidebarRow({
  entry,
  selected,
  depth,
  onSelect,
  onIntent,
}: {
  entry: EnvironmentPullRequestEntry;
  selected: boolean;
  depth?: 0 | 1;
  onSelect: (entry: PullRequestRowTarget) => void;
  onIntent: (entry: PullRequestRowTarget | null) => void;
}) {
  return (
    <RowShell
      selected={selected}
      depth={depth}
      onClick={() => onSelect(entry)}
      onIntent={(active) => onIntent(active ? entry : null)}
    >
      <PullRequestRowGlyph
        state={entry.state}
        isDraft={entry.isDraft}
        mergeability={entry.mergeability}
        baseBranch={entry.baseBranch}
      />
      <span className="min-w-0 truncate">
        <PullRequestTitleText title={entry.title} />
      </span>
      <Age timestamp={entry.updatedAt} />
    </RowShell>
  );
}

function PullRequestSidebarStack({
  layers,
  selected,
  onSelect,
  onIntent,
}: {
  layers: ReadonlyArray<EnvironmentPullRequestEntry>;
  selected: Selection | null;
  onSelect: (entry: PullRequestRowTarget) => void;
  onIntent: (entry: PullRequestRowTarget | null) => void;
}) {
  const gt = useGT();
  const holdsSelection = layers.some((layer) => isSelectedPullRequest(layer, selected));
  const [open, setOpen] = useState(holdsSelection);
  // Selecting a layer from elsewhere, such as the detail's stack list, opens its stack.
  const [seenSelection, setSeenSelection] = useState(holdsSelection);
  if (holdsSelection !== seenSelection) {
    setSeenSelection(holdsSelection);
    if (holdsSelection) setOpen(true);
  }
  const top = layers[0];
  const next = layers.findLast((layer) => layer.state === "open") ?? layers.at(-1);
  if (top === undefined || next === undefined) return null;
  const tone = STATUS_TONE[pullRequestStatus(next)];
  return (
    <div>
      <RowShell
        selected={!open && holdsSelection}
        expanded={open}
        onClick={() => setOpen((value) => !value)}
        label={gt`Stack of ${{ count: layers.length }}: ${{ title: top.title }}`}
      >
        <PullRequestGlyph.stack aria-hidden className={cn("size-4 shrink-0", tone)} />
        <span className="min-w-0 truncate">
          <PullRequestTitleText title={top.title} />
        </span>
        <span className="ml-auto flex shrink-0 items-center gap-0.5 pl-1 text-xs tabular-nums text-muted-foreground">
          {layers.length}
          <ChevronRightIcon
            aria-hidden
            className={cn("size-3.5 transition-transform", open && "rotate-90")}
          />
        </span>
      </RowShell>
      {open ? (
        <div className="relative">
          <span
            aria-hidden
            className="absolute top-1 bottom-1 left-[15px] w-px bg-sidebar-border"
          />
          {layers.map((layer) => (
            <PullRequestSidebarRow
              key={pullRequestEntryKey(layer)}
              entry={layer}
              depth={1}
              selected={isSelectedPullRequest(layer, selected)}
              onSelect={onSelect}
              onIntent={onIntent}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function PullRequestSidebarList({
  groups,
  selected,
  onSelect,
  onIntent,
}: {
  groups: Groups;
  selected: Selection | null;
  onSelect: (entry: PullRequestRowTarget) => void;
  onIntent: (entry: PullRequestRowTarget | null) => void;
}) {
  const resolve = useMessages();
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set());
  const toggle = (key: string) =>
    setCollapsed((current) => {
      const next = new Set(current);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  return (
    <div className="flex flex-col gap-3">
      {groups.map((group) => {
        const open = !collapsed.has(group.key);
        return (
          <section key={group.key} aria-label={resolve(group.label)}>
            <button
              type="button"
              aria-expanded={open}
              onClick={() => toggle(group.key)}
              className="flex h-7 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-muted-foreground outline-none hover:text-sidebar-foreground focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring"
            >
              {resolve(group.label)}
              <span className="tabular-nums text-muted-foreground/70">{group.count}</span>
              <ChevronRightIcon
                aria-hidden
                className={cn("size-3 transition-transform", open && "rotate-90")}
              />
            </button>
            {open ? (
              <div className="flex flex-col gap-px">
                {group.items.map((item) =>
                  item.kind === "row" ? (
                    <PullRequestSidebarRow
                      key={item.key}
                      entry={item.entry}
                      selected={isSelectedPullRequest(item.entry, selected)}
                      onSelect={onSelect}
                      onIntent={onIntent}
                    />
                  ) : (
                    <PullRequestSidebarStack
                      key={item.key}
                      layers={item.layers}
                      selected={selected}
                      onSelect={onSelect}
                      onIntent={onIntent}
                    />
                  ),
                )}
              </div>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}

/** A stack's layers top first, ending at the branch the bottom layer merges into. */
export function PullRequestStackLayers({
  layers,
  selected,
  onSelect,
}: {
  layers: ReadonlyArray<EnvironmentPullRequestEntry>;
  selected: Selection | null;
  onSelect: (entry: PullRequestRowTarget) => void;
}) {
  const base = layers.at(-1)?.baseBranch;
  return (
    <ol className="-mx-1.5 flex flex-col">
      {layers.map((layer) => {
        const current = isSelectedPullRequest(layer, selected);
        return (
          <li key={pullRequestEntryKey(layer)}>
            <button
              type="button"
              aria-current={current ? "true" : undefined}
              onClick={() => onSelect(layer)}
              className={cn(
                "flex h-7 w-full min-w-0 items-center gap-2 rounded-md px-1.5 text-left outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring",
                current ? "bg-accent text-foreground" : "text-muted-foreground hover:bg-accent/60",
              )}
            >
              <PullRequestRowGlyph
                state={layer.state}
                isDraft={layer.isDraft}
                mergeability={layer.mergeability}
                baseBranch={layer.baseBranch}
              />
              <span className="min-w-0 flex-1 truncate">
                <PullRequestTitleText title={layer.title} />
              </span>
              <span className="shrink-0 tabular-nums text-muted-foreground">#{layer.number}</span>
            </button>
          </li>
        );
      })}
      {base === undefined ? null : (
        <li className="flex h-7 min-w-0 items-center gap-2 px-1.5 text-muted-foreground">
          <GitBranchIcon aria-hidden className="size-4 shrink-0" />
          <code className="truncate">{base}</code>
        </li>
      )}
    </ol>
  );
}

/** A short list of pull requests worth a look, with why each one made the list. */
export function PullRequestAttentionCard({
  items,
  projectOf,
  onSelect,
}: {
  items: ReadonlyArray<{
    readonly entry: EnvironmentPullRequestEntry;
    readonly reason: PullRequestAttentionReason;
  }>;
  projectOf: (entry: EnvironmentPullRequestEntry) => ProjectFaviconProject | undefined;
  onSelect: (entry: PullRequestRowTarget) => void;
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
            key={pullRequestEntryKey(entry)}
            type="button"
            onClick={() => onSelect(entry)}
            className="flex w-full min-w-0 items-center gap-3 rounded-lg px-2.5 py-2 text-left outline-none hover:bg-accent focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring"
          >
            {project ? (
              <ProjectFavicon project={project} className="size-5 shrink-0" />
            ) : (
              <PullRequestRowGlyph state={entry.state} isDraft={entry.isDraft} />
            )}
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-sm">
                <PullRequestTitleText title={entry.title} />
              </span>
              <span className="truncate text-xs text-muted-foreground">
                {entry.projectTitle} #{entry.number} · <RelativeTime timestamp={entry.updatedAt} />
              </span>
            </span>
            <span
              className={cn(
                "shrink-0 text-xs",
                reason === "review" || reason === "needsWork"
                  ? "font-medium text-foreground"
                  : "text-muted-foreground",
              )}
            >
              {resolve(PULL_REQUEST_ATTENTION_LABELS[reason])}
            </span>
          </button>
        );
      })}
    </section>
  );
}
