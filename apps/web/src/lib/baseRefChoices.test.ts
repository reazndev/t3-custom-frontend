import { describe, expect, it } from "vite-plus/test";

import { buildBaseRefChoices, filterBaseRefChoices, resolveMainRef } from "./baseRefChoices";

describe("filterBaseRefChoices", () => {
  it("finds a Greek branch when the uppercase query prefix ends in sigma", () => {
    const choices = buildBaseRefChoices(
      [
        {
          name: "feature/ΟΣΑ",
          isRemote: false,
          current: false,
          isDefault: false,
          worktreePath: null,
        },
      ],
      [],
    );
    for (const query of ["feature/ΟΣ", "feature/οσ"]) {
      expect(filterBaseRefChoices(choices, query).map((choice) => choice.label)).toEqual([
        "feature/ΟΣΑ",
      ]);
    }
  });
});

describe("resolveMainRef", () => {
  const local = { name: "main", current: false, isDefault: false, worktreePath: "/repo" };
  const remote = (remoteName: string) => ({
    ...local,
    name: remoteName + "/main",
    remoteName,
    isRemote: true,
    worktreePath: null,
  });
  it("uses local main even when checked out in another worktree", () => {
    expect(resolveMainRef([remote("origin"), local])).toBe("main");
  });
  it("prefers origin and supports an upstream-only checkout", () => {
    expect(resolveMainRef([remote("upstream"), remote("origin")])).toBe("origin/main");
    expect(resolveMainRef([remote("upstream")])).toBe("upstream/main");
  });
  it("does not guess between forks or use a similarly named branch", () => {
    expect(resolveMainRef([remote("fork"), remote("other")])).toBeNull();
    expect(
      resolveMainRef([
        { ...local, name: "maintenance" },
        { ...remote("origin"), name: "origin/fix/main" },
      ]),
    ).toBeNull();
  });
});
