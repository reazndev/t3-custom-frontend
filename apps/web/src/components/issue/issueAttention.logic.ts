import type { IssueListEntry } from "@t3tools/contracts";
import { msg } from "gt-react";

export type IssueAttentionReason = "assigned" | "new" | "active";

export const ISSUE_ATTENTION_LABELS: Record<IssueAttentionReason, string> = {
  assigned: msg("Assigned to you"),
  new: msg("New"),
  active: msg("Recent activity"),
};

const REASON_ORDER: ReadonlyArray<IssueAttentionReason> = ["assigned", "new", "active"];
const NEW_WITHIN_MS = 24 * 60 * 60 * 1000;
const ACTIVE_WITHIN_MS = 60 * 60 * 1000;

type AttentionEntry = Pick<
  IssueListEntry,
  "state" | "host" | "assignees" | "createdAt" | "updatedAt"
>;

function reasonFor(
  entry: AttentionEntry,
  viewers: ReadonlyMap<string, string>,
  now: number,
): IssueAttentionReason | null {
  if (entry.state.category !== "open") return null;
  const viewer = viewers.get(entry.host.toLowerCase());
  if (
    viewer !== undefined &&
    entry.assignees.some((assignee) => assignee.login.toLowerCase() === viewer)
  ) {
    return "assigned";
  }
  if (now - Date.parse(entry.createdAt) < NEW_WITHIN_MS) return "new";
  if (now - Date.parse(entry.updatedAt) < ACTIVE_WITHIN_MS) return "active";
  return null;
}

/**
 * The few open issues worth a look now: ones assigned to the viewer first, then new ones, then
 * ones with recent activity. `viewers` maps a lowercased host to the viewer's lowercased login,
 * which a listing reports only under an involvement filter; without it, nothing reads as assigned.
 */
export function issuesNeedingAttention<Entry extends AttentionEntry>(
  entries: ReadonlyArray<Entry>,
  viewers: ReadonlyMap<string, string>,
  now: number,
  limit = 4,
) {
  return entries
    .flatMap((entry) => {
      const reason = reasonFor(entry, viewers, now);
      return reason === null ? [] : [{ entry, reason }];
    })
    .toSorted(
      (left, right) =>
        REASON_ORDER.indexOf(left.reason) - REASON_ORDER.indexOf(right.reason) ||
        right.entry.updatedAt.localeCompare(left.entry.updatedAt),
    )
    .slice(0, limit);
}
