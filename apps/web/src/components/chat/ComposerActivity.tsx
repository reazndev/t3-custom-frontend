import type { ScopedThreadRef } from "@t3tools/contracts";
import { n, part, plural, useGT } from "gt-react";
import { BotIcon } from "lucide-react";
import { useDiffPanelStore } from "~/diffPanelStore";
import { MAIN_BRANCH, resolveMainRef } from "~/lib/baseRefChoices";
import { useEnvironmentQuery } from "~/state/query";
import { vcsEnvironment } from "~/state/vcs";
import { resolveChangesTotals } from "../GitActionsControl.logic";
import { useBranchPreview } from "../useBranchPreview";
import { Button } from "../ui/button";
import { DiffStatLabel } from "./DiffStatLabel";

export function ComposerChanges({
  threadRef,
  cwd,
  workspaceMutationId,
  onOpen,
}: {
  threadRef: ScopedThreadRef;
  cwd: string;
  workspaceMutationId: string | null;
  onOpen: () => void;
}) {
  const gt = useGT();
  const { environmentId } = threadRef;
  const status = useEnvironmentQuery(vcsEnvironment.status({ environmentId, input: { cwd } }));
  const refs = useEnvironmentQuery(
    vcsEnvironment.listRefs({
      environmentId,
      input: { cwd, query: MAIN_BRANCH, includeMatchingRemoteRefs: true },
    }),
  );
  const baseRef = resolveMainRef(refs.data?.refs ?? []);
  const preview = useBranchPreview(
    environmentId,
    baseRef ? cwd : null,
    status.data,
    baseRef,
    workspaceMutationId,
  );
  // Never substitute uncommitted totals for a missing or incomplete main comparison.
  if (!baseRef || !preview?.files || preview.truncated || preview.baseRef !== baseRef) return null;
  const totals = resolveChangesTotals(null, preview);
  if (!totals || !(totals.insertions || totals.deletions)) return null;
  return (
    <Button
      type="button"
      variant="ghost-muted"
      size="xs"
      className="relative shrink-0"
      title={gt`vs ${{ ref: baseRef }}`}
      onClick={() => {
        const panel = useDiffPanelStore.getState();
        panel.selectGitRepository(threadRef, null);
        panel.selectBranchBaseRef(threadRef, baseRef);
        onOpen();
      }}
    >
      {/* The row's own font keeps the counts on its baseline; tabular digits keep them steady. */}
      <DiffStatLabel
        layout="inline"
        className="*:font-sans"
        additions={totals.insertions}
        deletions={totals.deletions}
      />
    </Button>
  );
}

export function ComposerSubagents({ count, onOpen }: { count: number; onOpen: () => void }) {
  const gt = useGT();
  const label =
    count > 0
      ? gt`${plural({ count }, { one: part`${n} subagent running`, other: part`${n} subagents running` })}`
      : gt`Subagents`;
  return (
    <Button
      type="button"
      variant="ghost-muted"
      size="xs"
      className="relative shrink-0"
      onClick={onOpen}
      aria-label={label}
      title={label}
    >
      <BotIcon className="size-3.5" aria-hidden />
      {count > 0 ? count : null}
    </Button>
  );
}
