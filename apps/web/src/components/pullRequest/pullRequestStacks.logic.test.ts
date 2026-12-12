import { describe, expect, it } from "vite-plus/test";

import { groupPullRequestsByStatus } from "./pullRequestStacks.logic";

const entry = (number: number, headBranch: string, baseBranch: string, overrides = {}) => ({
  host: "github.com",
  repository: "acme/app",
  number,
  headBranch,
  baseBranch,
  state: "open" as const,
  isDraft: false,
  mergeability: "mergeable" as const,
  updatedAt: `2026-12-01T00:00:${String(number).padStart(2, "0")}Z`,
  ...overrides,
});

const shape = (groups: ReturnType<typeof groupPullRequestsByStatus<ReturnType<typeof entry>>>) =>
  groups.map((group) => ({
    key: group.key,
    count: group.count,
    items: group.items.map((item) =>
      item.kind === "row" ? item.entry.number : item.layers.map((layer) => layer.number),
    ),
  }));

describe("groupPullRequestsByStatus", () => {
  it("joins a branch chain into one stack, top layer first, filed under the layer that merges next", () => {
    const groups = groupPullRequestsByStatus([
      entry(1, "feat/a", "main", { checksState: "failing" }),
      entry(2, "feat/b", "feat/a"),
      entry(3, "feat/c", "feat/b"),
      entry(4, "fix/solo", "main"),
    ]);
    expect(shape(groups)).toEqual([
      { key: "needsWork", count: 3, items: [[3, 2, 1]] },
      { key: "open", count: 1, items: [4] },
    ]);
  });

  it("keeps same-named branches in other repositories apart and survives a branch cycle", () => {
    const groups = groupPullRequestsByStatus([
      entry(1, "feat/a", "feat/b"),
      entry(2, "feat/b", "feat/a"),
      entry(3, "feat/c", "feat/a", { repository: "acme/other" }),
    ]);
    expect(shape(groups)).toEqual([{ key: "open", count: 3, items: [3, [1, 2]] }]);
  });

  it("does not chain pull requests through a fork's branch named like its base", () => {
    const groups = groupPullRequestsByStatus([
      entry(1, "main", "main"),
      entry(2, "fix/a", "main"),
      entry(3, "fix/b", "main"),
    ]);
    expect(shape(groups)).toEqual([{ key: "open", count: 3, items: [3, 2, 1] }]);
  });

  it("only calls an approved pull request with settled checks ready to merge", () => {
    const groups = groupPullRequestsByStatus([
      entry(1, "a", "main", { reviewDecision: "approved", checksState: "passing" }),
      entry(2, "b", "main", { reviewDecision: "approved", checksState: "pending" }),
      entry(3, "c", "main", { isDraft: true }),
    ]);
    expect(shape(groups)).toEqual([
      { key: "ready", count: 1, items: [1] },
      { key: "open", count: 1, items: [2] },
      { key: "draft", count: 1, items: [3] },
    ]);
  });
});
