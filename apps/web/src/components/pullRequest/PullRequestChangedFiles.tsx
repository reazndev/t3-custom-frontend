import type { EnvironmentId, PullRequestRef } from "@t3tools/contracts";
import { type ChangedFileKind, classifyChangedFile } from "@t3tools/shared/changedFileKind";
import { plural, part, useGT, useMessages, type Msg } from "gt-react";
import { ChevronRightIcon } from "lucide-react";
import { useState } from "react";

import { cn } from "~/lib/utils";
import { pullRequestEnvironment } from "~/state/pullRequests";
import { useEnvironmentQuery } from "~/state/query";

import { CHANGED_FILE_KIND_LABELS } from "./ChangeBreakdownGrid";
import { PullRequestDiffStat } from "./pullRequestPresentation";

const FILES_BEFORE_MORE = 10;

type FileStat = { readonly path: string; readonly additions: number; readonly deletions: number };

/**
 * The change split by kind of file, each kind opening onto its files. Servers that send no
 * per-file counts still get the totals, without the files beneath them.
 */
export function PullRequestChangedFiles({
  environmentId,
  reference,
  onOpenFile,
}: {
  environmentId: EnvironmentId;
  reference: PullRequestRef;
  onOpenFile: (path: string) => void;
}) {
  const query = useEnvironmentQuery(
    pullRequestEnvironment.changeBreakdown({ environmentId, input: reference }),
  );
  const breakdown = query.data;
  if (!breakdown) return null;
  const filesByKind = groupFilesByKind(breakdown.files);
  return (
    <div className="flex flex-col gap-0.5">
      {(Object.keys(CHANGED_FILE_KIND_LABELS) as ChangedFileKind[])
        .filter((kind) => breakdown[kind].additions > 0 || breakdown[kind].deletions > 0)
        .map((kind) => (
          <ChangedFileKindGroup
            key={kind}
            label={CHANGED_FILE_KIND_LABELS[kind]}
            totals={breakdown[kind]}
            files={filesByKind?.get(kind) ?? null}
            onOpenFile={onOpenFile}
          />
        ))}
    </div>
  );
}

function groupFilesByKind(files: ReadonlyArray<FileStat> | undefined) {
  if (files === undefined) return null;
  return files.reduce((groups, file) => {
    const kind = classifyChangedFile(file.path);
    return groups.set(kind, [...(groups.get(kind) ?? []), file]);
  }, new Map<ChangedFileKind, FileStat[]>());
}

function ChangedFileKindGroup({
  label,
  totals,
  files,
  onOpenFile,
}: {
  label: string | Msg;
  totals: { additions: number; deletions: number };
  files: ReadonlyArray<FileStat> | null;
  onOpenFile: (path: string) => void;
}) {
  const gt = useGT();
  const resolve = useMessages();
  const [open, setOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const expandable = files !== null && files.length > 0;
  const shown = files === null ? [] : showAll ? files : files.slice(0, FILES_BEFORE_MORE);
  const hidden = (files?.length ?? 0) - shown.length;
  const row = (
    <>
      <span className="flex min-w-0 items-center gap-1.5">
        <span className="truncate text-foreground">{resolve(label)}</span>
        {expandable ? (
          <>
            <span className="text-muted-foreground tabular-nums">{files.length}</span>
            <ChevronRightIcon
              aria-hidden
              className={cn("size-3 shrink-0 text-muted-foreground", open && "rotate-90")}
            />
          </>
        ) : null}
      </span>
      <PullRequestDiffStat
        additions={totals.additions}
        deletions={totals.deletions}
        className="ml-auto shrink-0 font-mono"
      />
    </>
  );
  return (
    <div className="flex flex-col">
      {expandable ? (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="-mx-2 flex h-7 cursor-pointer items-center gap-2 rounded-md px-2 text-left outline-none hover:bg-accent focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring"
        >
          {row}
        </button>
      ) : (
        <div className="flex h-7 items-center gap-2">{row}</div>
      )}
      {open && expandable ? (
        <ul className="ml-1 flex flex-col border-l border-border/60 py-0.5 pl-2.5">
          {shown.map((file) => (
            <li key={file.path}>
              <ChangedFileRow file={file} onOpen={() => onOpenFile(file.path)} />
            </li>
          ))}
          {hidden > 0 ? (
            <li>
              <button
                type="button"
                onClick={() => setShowAll(true)}
                className="-mx-2 flex h-6 w-full cursor-pointer items-center rounded-md px-2 text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring"
              >
                {gt`${plural(
                  { count: hidden },
                  {
                    one: part`${{ count: hidden }} more file`,
                    other: part`${{ count: hidden }} more files`,
                  },
                )}`}
              </button>
            </li>
          ) : null}
        </ul>
      ) : null}
    </div>
  );
}

function ChangedFileRow({ file, onOpen }: { file: FileStat; onOpen: () => void }) {
  const gt = useGT();
  const slash = file.path.lastIndexOf("/");
  const name = file.path.slice(slash + 1);
  const directory = slash > 0 ? file.path.slice(0, slash) : "";
  return (
    <button
      type="button"
      aria-label={gt`Open ${{ path: file.path }} in the diff`}
      onClick={onOpen}
      className="-mx-2 flex h-6 w-full min-w-0 cursor-pointer items-center gap-1.5 rounded-md px-2 text-left outline-none hover:bg-accent focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring"
    >
      <span className="max-w-full shrink-0 truncate text-foreground">{name}</span>
      <span className="min-w-0 truncate text-muted-foreground">{directory}</span>
    </button>
  );
}
