import { useGT } from "gt-react";
import { XIcon } from "lucide-react";
import type { ReactNode } from "react";

import { isElectron } from "~/env";

import { Button } from "./ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "./ui/empty";
import { WorkspacePageHeader } from "./WorkspacePageHeader";

/** Top bar of a full-page PR or issue: crumbs on the left, actions and close on the right. */
export function DetailPageHeader({
  children,
  actions,
  onClose,
}: {
  children?: ReactNode;
  actions?: ReactNode;
  onClose?: (() => void) | undefined;
}) {
  const gt = useGT();
  return (
    <WorkspacePageHeader electron={isElectron} className="gap-2" data-page-header>
      <div className="flex min-w-0 flex-1 items-center">{children}</div>
      <div className="flex shrink-0 items-center gap-1">
        {actions}
        {onClose ? (
          <Button size="icon-xs" variant="ghost" aria-label={gt`Close`} onClick={onClose}>
            <XIcon className="size-3.5" />
          </Button>
        ) : null}
      </div>
    </WorkspacePageHeader>
  );
}

/** What a list page shows beside its sidebar while nothing is selected. */
export function DetailPageEmpty({
  title,
  description,
  children,
}: {
  title: ReactNode;
  description: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <DetailPageHeader />
      {/* The card stays in flow so short windows scroll instead of overlapping the headline. */}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-6 pb-12">
        <Empty className="min-h-40 flex-1">
          <EmptyHeader>
            <EmptyTitle>{title}</EmptyTitle>
            <EmptyDescription>{description}</EmptyDescription>
          </EmptyHeader>
        </Empty>
        <div className="flex shrink-0 justify-center">{children}</div>
      </div>
    </div>
  );
}
