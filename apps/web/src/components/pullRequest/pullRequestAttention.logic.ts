import type { PullRequestListEntry } from "@t3tools/contracts";
import { msg } from "gt-react";

import type { PullRequestGroupKey } from "./pullRequestList.logic";
import { pullRequestStatus } from "./pullRequestStacks.logic";

export type PullRequestAttentionReason = "review" | "needsWork" | "new" | "active";

export const PULL_REQUEST_ATTENTION_LABELS: Record<PullRequestAttentionReason, string> = {
  review: msg("Review requested"),
  needsWork: msg("Needs work"),
  new: msg("New"),
  active: msg("Recent activity"),
};

const REASON_ORDER: ReadonlyArray<PullRequestAttentionReason> = [
  "review",
  "needsWork",
  "new",
  "active",
];
const NEW_WITHIN_MS = 24 * 60 * 60 * 1000;
const ACTIVE_WITHIN_MS = 60 * 60 * 1000;

type AttentionEntry = Pick<
  PullRequestListEntry,
  | "state"
  | "isDraft"
  | "mergeability"
  | "checksState"
  | "reviewDecision"
  | "createdAt"
  | "updatedAt"
  | "host"
  | "repository"
  | "number"
  | "headBranch"
  | "baseBranch"
  | "stack"
>;

function reasonFor(
  entry: AttentionEntry,
  group: PullRequestGroupKey,
  now: number,
): PullRequestAttentionReason | null {
  if (entry.state !== "open") return null;
  if (group === "reviewRequested" && !entry.isDraft) return "review";
  if (group === "authored" && pullRequestStatus(entry) === "needsWork") return "needsWork";
  if (now - Date.parse(entry.createdAt) < NEW_WITHIN_MS) return "new";
  if (now - Date.parse(entry.updatedAt) < ACTIVE_WITHIN_MS) return "active";
  return null;
}

/**
 * The few open pull requests worth a look now: review requests first, then the viewer's own that
 * need work, then new ones and ones with recent activity. A pull request listed in several groups
 * keeps its most urgent reason.
 */
export function pullRequestsNeedingAttention<Entry extends AttentionEntry>(
  groups: ReadonlyArray<{
    readonly key: PullRequestGroupKey;
    readonly entries: ReadonlyArray<Entry>;
  }>,
  now: number,
  limit = 4,
) {
  const seen = new Set<string>();
  return groups
    .flatMap((group) =>
      group.entries.flatMap((entry) => {
        const reason = reasonFor(entry, group.key, now);
        return reason === null ? [] : [{ entry, reason }];
      }),
    )
    .toSorted(
      (left, right) =>
        REASON_ORDER.indexOf(left.reason) - REASON_ORDER.indexOf(right.reason) ||
        right.entry.updatedAt.localeCompare(left.entry.updatedAt),
    )
    .filter(({ entry }) => {
      const key = `${entry.host}/${entry.repository}#${entry.number}`.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, limit);
}
