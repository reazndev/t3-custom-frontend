import type { ScopedThreadRef } from "@t3tools/contracts";
import { contextMenuSourceOf } from "../../contextMenuSource";
import { sourceControlClients } from "@t3tools/client-runtime/source-control-clients";
import { T, useGT, select } from "gt-react";
import { ArrowLeftIcon, ChevronRightIcon, ExternalLinkIcon } from "lucide-react";
import type { MouseEvent as ReactMouseEvent, ReactNode } from "react";

import { useOpenLink } from "~/browser/useOpenLink";
import { cn } from "~/lib/utils";
import { textDirection } from "~/textDirection";
import { Button } from "../ui/button";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { openOnHostLabel, showPullRequestLinkContextMenu } from "./pullRequestLinkContextMenu";

import { changeRequestTermKind } from "./changeRequestTerm";

interface CrumbsPullRequest {
  readonly url: string;
  readonly provider: string;
  readonly number: number;
  readonly repository: string;
  readonly title: string;
}

const openNumberContextMenu = (event: ReactMouseEvent, detail: CrumbsPullRequest): void => {
  event.preventDefault();
  event.stopPropagation();
  void showPullRequestLinkContextMenu({
    url: detail.url,
    openLabel: openOnHostLabel(sourceControlClients.get(detail.provider)),
    position: { x: event.clientX, y: event.clientY },
    source: contextMenuSourceOf(event),
  });
};

const ROW_CLASS_NAME =
  "col-start-1 row-start-1 flex min-w-0 items-center gap-1 text-sm text-muted-foreground transition-[opacity,transform] ease-out motion-reduce:transform-none motion-reduce:transition-none sm:text-xs";

function BackButton({ onBack, focusable }: { onBack: () => void; focusable: boolean }) {
  const gt = useGT();
  return (
    <SharedTooltipTrigger
      render={
        <Button
          size="icon-micro"
          variant="ghost-muted"
          {...(focusable ? {} : { tabIndex: -1 })}
          onClick={onBack}
          className="-ml-1.5"
          aria-label={gt`Back to this thread's pull requests`}
        >
          <ArrowLeftIcon aria-hidden className="size-3.5" />
        </Button>
      }
      label={
        <>
          <T>Back to pull requests</T>
        </>
      }
    />
  );
}

function NumberLink({
  detail,
  threadRef,
  toneClassName,
  openOnHostText,
  focusable,
}: {
  detail: CrumbsPullRequest;
  threadRef: ScopedThreadRef | null;
  toneClassName: string;
  openOnHostText: string;
  focusable: boolean;
}) {
  const gt = useGT();
  const openLink = useOpenLink(threadRef);
  return (
    <SharedTooltipTrigger
      render={
        <button
          type="button"
          {...(focusable ? {} : { tabIndex: -1 })}
          onClick={(event) => void openLink(detail.url, { event }).catch(console.error)}
          onAuxClick={(event) => {
            if (event.button === 1) void openLink(detail.url, { event }).catch(console.error);
          }}
          onContextMenu={(event) => openNumberContextMenu(event, detail)}
          className={cn(
            "inline-flex shrink-0 cursor-pointer items-center gap-0.5 font-medium underline-offset-2 hover:underline",
            toneClassName,
          )}
          aria-label={gt`Open ${select(
            {
              term: changeRequestTermKind(sourceControlClients.get(detail.provider).changeRequest),
            },
            {
              mr: "merge request",
              cr: "change request",
              other: "pull request",
            },
          )} #${{ number: detail.number }} on host`}
        >
          #{detail.number}
          <ExternalLinkIcon aria-hidden className="size-2.5" />
        </button>
      }
      label={openOnHostText}
    />
  );
}

/**
 * The repository name opens its page in T3 Code when the pull request belongs to a project, with an
 * icon beside it for the host. Without a project the name itself opens the host.
 */
function RepositoryLink({
  detail,
  threadRef,
  repositoryUrl,
  onOpenRepository,
  focusable,
  className,
}: {
  detail: CrumbsPullRequest;
  threadRef: ScopedThreadRef | null;
  repositoryUrl: string | null;
  onOpenRepository: (() => void) | null;
  focusable: boolean;
  className: string;
}) {
  const gt = useGT();
  const openLink = useOpenLink(threadRef);
  const openOnHost = (event: ReactMouseEvent) => {
    if (repositoryUrl) void openLink(repositoryUrl, { event }).catch(console.error);
  };
  const repository = detail.repository;
  if (!onOpenRepository && !repositoryUrl) {
    return <span className={className}>{repository}</span>;
  }
  const tabIndex = focusable ? {} : { tabIndex: -1 };
  const hostLabel = openOnHostLabel(sourceControlClients.get(detail.provider));
  return (
    <>
      <SharedTooltipTrigger
        render={
          <button
            type="button"
            {...tabIndex}
            onClick={(event) => (onOpenRepository ? onOpenRepository() : openOnHost(event))}
            onAuxClick={(event) => {
              if (event.button === 1) openOnHost(event);
            }}
            className={cn(
              "cursor-pointer underline-offset-2 hover:text-foreground hover:underline",
              className,
            )}
          >
            {repository}
          </button>
        }
        label={onOpenRepository ? gt`Show ${{ repository }} in T3 Code` : hostLabel}
      />
      {onOpenRepository && repositoryUrl ? (
        <SharedTooltipTrigger
          render={
            <button
              type="button"
              {...tabIndex}
              onClick={openOnHost}
              aria-label={gt`Open ${{ repository }} in the browser`}
              className="inline-flex shrink-0 cursor-pointer items-center text-muted-foreground/70 hover:text-foreground"
            >
              <ExternalLinkIcon aria-hidden className="size-2.5" />
            </button>
          }
          label={hostLabel}
        />
      ) : null}
    </>
  );
}

/**
 * The repository and number above the title, swapped for the number and title once the reader has
 * scrolled the title away.
 */
export function PullRequestDetailCrumbs({
  detail,
  threadRef,
  toneClassName,
  condensed,
  repositoryUrl,
  openOnHostText,
  onBack,
  onOpenRepository,
}: {
  detail: CrumbsPullRequest | null;
  threadRef: ScopedThreadRef | null;
  toneClassName: string | null;
  condensed: boolean;
  repositoryUrl: string | null;
  openOnHostText: string;
  onBack: (() => void) | undefined;
  onOpenRepository: (() => void) | null;
}) {
  const ready = detail !== null && toneClassName !== null;
  return (
    <div className="pl-4 grid h-7 min-w-0 items-center overflow-hidden">
      <div
        aria-hidden={condensed}
        inert={condensed}
        data-workspace-scroll-swap
        className={cn(
          ROW_CLASS_NAME,
          condensed
            ? "pointer-events-none -translate-y-1 opacity-0 duration-100"
            : "translate-y-0 opacity-100 delay-50 duration-150",
        )}
      >
        {ready ? (
          <>
            {onBack ? <BackButton onBack={onBack} focusable /> : null}
            <RepositoryLink
              detail={detail}
              threadRef={threadRef}
              repositoryUrl={repositoryUrl}
              onOpenRepository={onOpenRepository}
              focusable
              className="min-w-0 truncate text-left font-medium text-muted-foreground"
            />
            <NumberLink
              detail={detail}
              threadRef={threadRef}
              toneClassName={toneClassName}
              openOnHostText={openOnHostText}
              focusable
            />
          </>
        ) : null}
      </div>
      <div
        aria-hidden={!condensed}
        inert={!condensed}
        data-workspace-scroll-swap
        className={cn(
          ROW_CLASS_NAME,
          condensed
            ? "translate-y-0 opacity-100 delay-50 duration-150"
            : "pointer-events-none translate-y-1 opacity-0 duration-100",
        )}
      >
        {ready ? (
          <>
            {onBack ? <BackButton onBack={onBack} focusable={condensed} /> : null}
            <NumberLink
              detail={detail}
              threadRef={threadRef}
              toneClassName={toneClassName}
              openOnHostText={openOnHostText}
              focusable={condensed}
            />
            <SharedTooltipTrigger
              render={
                <span
                  className="min-w-0 truncate font-medium text-foreground"
                  dir={textDirection(detail.title)}
                >
                  {detail.title}
                </span>
              }
              label={detail.title}
            />
          </>
        ) : null}
      </div>
    </div>
  );
}

/** The page's top bar: repository › number › title, which stays put while the tabs below change. */
export function PullRequestPageCrumbs({
  detail,
  toneClassName,
  repositoryUrl,
  openOnHostText,
  onOpenRepository,
  icon,
  children,
}: {
  detail: CrumbsPullRequest;
  onOpenRepository: (() => void) | null;
  icon?: ReactNode;
  toneClassName: string;
  repositoryUrl: string | null;
  openOnHostText: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-1.5 text-sm">
      {icon}
      <RepositoryLink
        detail={detail}
        threadRef={null}
        repositoryUrl={repositoryUrl}
        onOpenRepository={onOpenRepository}
        focusable
        className="max-w-48 shrink-0 truncate text-muted-foreground [-webkit-app-region:no-drag]"
      />
      <ChevronRightIcon aria-hidden className="size-3.5 shrink-0 text-muted-foreground/60" />
      <span className="flex shrink-0 [-webkit-app-region:no-drag]">
        <NumberLink
          detail={detail}
          threadRef={null}
          toneClassName={toneClassName}
          openOnHostText={openOnHostText}
          focusable
        />
      </span>
      <span
        className="min-w-0 truncate font-medium text-foreground"
        dir={textDirection(detail.title)}
      >
        {detail.title}
      </span>
      {children}
    </div>
  );
}
