import { useFilesystemReadAccess } from "~/state/filesystem";
import { reviewEnvironment } from "~/state/review";
import {
  branchChangesStatusRevision,
  revisionedQuery,
} from "@t3tools/client-runtime/state/revisionedQuery";
import type { EnvironmentId, VcsStatusResult } from "@t3tools/contracts";
import { useMessages } from "gt-react";
import { useEnvironmentQuery } from "~/state/query";
import { useDiffPanelSessionStore } from "~/diffPanelStore";
import { useClientSettings } from "~/hooks/useSettings";

export function useBranchPreview(
  activeEnvironmentId: EnvironmentId | null,
  gitCwd: string | null,
  gitStatusForActions: VcsStatusResult | null,
  changesBaseRef: string | null,
  workspaceMutationId: string | null,
) {
  const messages = useMessages();
  const ignoreWhitespaceSetting = useClientSettings((settings) => settings.diffIgnoreWhitespace);
  const ignoreWhitespace =
    useDiffPanelSessionStore((state) => state.ignoreWhitespace) ?? ignoreWhitespaceSetting;
  const { canReadFiles } = useFilesystemReadAccess(activeEnvironmentId, messages);
  // Same input and workspace revision as the Diff panel's branch query, so both read one
  // cached result, under the same status detail.
  const changesStatusRevision = branchChangesStatusRevision(gitStatusForActions) ?? null;
  const changesPreview = useEnvironmentQuery(
    gitStatusForActions?.isRepo &&
      canReadFiles &&
      changesStatusRevision !== null &&
      activeEnvironmentId !== null &&
      gitCwd !== null
      ? revisionedQuery(
          reviewEnvironment.diffPreview({
            environmentId: activeEnvironmentId,
            input: {
              cwd: gitCwd,
              ...(changesBaseRef ? { baseRef: changesBaseRef } : {}),
              ignoreWhitespace,
              metadataOnly: true,
              sourceKind: "branch-range",
            },
          }),
          workspaceMutationId,
          { detail: changesStatusRevision },
        )
      : null,
  );
  return changesPreview.data?.sources.find((source) => source.kind === "branch-range");
}
