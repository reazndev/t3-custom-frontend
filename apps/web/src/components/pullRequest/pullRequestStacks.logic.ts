import type { PullRequestListEntry } from "@t3tools/contracts";
import { msg } from "gt-react";

type StackableEntry = Pick<
  PullRequestListEntry,
  | "host"
  | "repository"
  | "number"
  | "headBranch"
  | "baseBranch"
  | "state"
  | "isDraft"
  | "mergeability"
  | "checksState"
  | "reviewDecision"
  | "stack"
  | "updatedAt"
> & { readonly environmentId?: string };

export type PullRequestListItem<Entry> =
  | { readonly kind: "row"; readonly key: string; readonly entry: Entry }
  /** Layers run top first, so the one that merges next is last, nearest its base. */
  | { readonly kind: "stack"; readonly key: string; readonly layers: ReadonlyArray<Entry> };

// The web app targets ES2023, which has no Map.groupBy.
function groupBy<Item, Key>(items: ReadonlyArray<Item>, keyOf: (item: Item) => Key) {
  const groups = new Map<Key, Item[]>();
  for (const item of items) {
    const key = keyOf(item);
    const group = groups.get(key);
    if (group === undefined) groups.set(key, [item]);
    else group.push(item);
  }
  return groups;
}

const repositoryKey = (entry: StackableEntry) =>
  JSON.stringify([
    entry.environmentId ?? "",
    entry.host.toLowerCase(),
    entry.repository.toLowerCase(),
  ]);
const entryKey = (entry: StackableEntry) => `${repositoryKey(entry)}#${entry.number}`;

/**
 * Joins pull requests that build on each other: members of one native stack, or a branch whose
 * base is another listed pull request's head. Each stack takes the place of its first member, so
 * the list keeps its order.
 */
function stackPullRequests<Entry extends StackableEntry>(
  entries: ReadonlyArray<Entry>,
): ReadonlyArray<PullRequestListItem<Entry>> {
  const parent = new Map<string, string>();
  const find = (key: string): string => {
    const next = parent.get(key);
    if (next === undefined || next === key) return key;
    const root = find(next);
    parent.set(key, root);
    return root;
  };
  const join = (left: string, right: string) => parent.set(find(left), find(right));

  // A head branch only anchors a chain when exactly one open pull request uses it and it is not
  // also its own base, as with a fork's `main` opened against `main`.
  const heads = groupBy(
    entries.filter((entry) => entry.state === "open" && entry.headBranch !== entry.baseBranch),
    (entry) => `${repositoryKey(entry)}:${entry.headBranch}`,
  );
  const byNativeStack = new Map<string, Entry>();
  for (const entry of entries) parent.set(entryKey(entry), entryKey(entry));
  const below = new Map<string, Entry>();
  for (const entry of entries) {
    const candidates = heads.get(`${repositoryKey(entry)}:${entry.baseBranch}`);
    const base = candidates?.length === 1 ? candidates[0] : undefined;
    if (base !== undefined && base !== entry) {
      join(entryKey(entry), entryKey(base));
      below.set(entryKey(entry), base);
    }
    if (entry.stack !== undefined) {
      const stackKey = `${repositoryKey(entry)}:${entry.stack.number}`;
      const member = byNativeStack.get(stackKey);
      if (member === undefined) byNativeStack.set(stackKey, entry);
      else join(entryKey(entry), entryKey(member));
    }
  }

  const chainDepth = (entry: Entry): number => {
    let count = 0;
    const seen = new Set([entryKey(entry)]);
    for (let next = below.get(entryKey(entry)); next; next = below.get(entryKey(next))) {
      if (seen.has(entryKey(next))) break;
      seen.add(entryKey(next));
      count += 1;
    }
    return count;
  };

  const members = groupBy(entries, (entry) => find(entryKey(entry)));
  const placed = new Set<string>();
  return entries.flatMap((entry): ReadonlyArray<PullRequestListItem<Entry>> => {
    const root = find(entryKey(entry));
    const layers = members.get(root) ?? [entry];
    if (layers.length < 2) return [{ kind: "row", key: entryKey(entry), entry }];
    if (placed.has(root)) return [];
    placed.add(root);
    // Native positions only order a stack the host reported whole; a chain is ordered by its links.
    const native = layers.every((layer) => layer.stack !== undefined);
    const depth = (layer: Entry) =>
      native && layer.stack !== undefined ? layer.stack.position : chainDepth(layer);
    const ordered = layers.toSorted((left, right) => depth(right) - depth(left));
    // Keyed by its bottom layer, so the key holds however the list is ordered.
    const bottom = ordered.at(-1) ?? entry;
    return [{ kind: "stack", key: `stack:${entryKey(bottom)}`, layers: ordered }];
  });
}

export type PullRequestStatusKey = "ready" | "needsWork" | "open" | "draft" | "merged" | "closed";

const PULL_REQUEST_STATUS_ORDER: ReadonlyArray<PullRequestStatusKey> = [
  "ready",
  "needsWork",
  "open",
  "draft",
  "merged",
  "closed",
];

const PULL_REQUEST_STATUS_LABELS: Record<PullRequestStatusKey, string> = {
  ready: msg("Ready to merge"),
  needsWork: msg("Needs work"),
  open: msg("Open"),
  draft: msg("Draft"),
  merged: msg("Merged"),
  closed: msg("Closed"),
};

export function pullRequestStatus(entry: StackableEntry): PullRequestStatusKey {
  if (entry.state === "merged") return "merged";
  if (entry.state === "closed") return "closed";
  if (entry.isDraft) return "draft";
  if (
    entry.mergeability === "conflicting" ||
    entry.reviewDecision === "changes-requested" ||
    entry.checksState === "failing"
  ) {
    return "needsWork";
  }
  if (entry.reviewDecision === "approved" && entry.checksState !== "pending") return "ready";
  return "open";
}

/** A stack files under the layer that merges next: its lowest one still open. */
const itemStatus = <Entry extends StackableEntry>(item: PullRequestListItem<Entry>) => {
  if (item.kind === "row") return pullRequestStatus(item.entry);
  const next = item.layers.findLast((layer) => layer.state === "open") ?? item.layers.at(-1);
  return next === undefined ? "closed" : pullRequestStatus(next);
};

const lastUpdated = <Entry extends StackableEntry>(item: PullRequestListItem<Entry>) =>
  item.kind === "row"
    ? item.entry.updatedAt
    : (item.layers
        .map((layer) => layer.updatedAt)
        .toSorted()
        .at(-1) ?? "");

/** Groups run in status order, and each lists its most recently updated work first. */
export function groupPullRequestsByStatus<Entry extends StackableEntry>(
  entries: ReadonlyArray<Entry>,
) {
  const byStatus = groupBy(
    stackPullRequests(entries).toSorted((left, right) =>
      lastUpdated(right).localeCompare(lastUpdated(left)),
    ),
    itemStatus,
  );
  return PULL_REQUEST_STATUS_ORDER.flatMap((key) => {
    const items = byStatus.get(key);
    if (items === undefined) return [];
    const count = items.reduce(
      (total, item) => total + (item.kind === "row" ? 1 : item.layers.length),
      0,
    );
    return [{ key, label: PULL_REQUEST_STATUS_LABELS[key], items, count }];
  });
}
