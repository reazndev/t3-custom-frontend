import type { MouseEvent, ReactNode } from "react";
import { useGT } from "gt-react";
import { memo } from "react";
import { useLocation, useNavigate } from "@tanstack/react-router";

import { useEnvironmentIdentificationMode } from "../../hooks/useSettings";
import { useHiddenNavigationEntries } from "../../hooks/useHiddenNavigationEntries";
import { cn } from "../../lib/utils";
import { useIssuesSupported, usePullRequestsSupported } from "../../state/environments";
import { T3Wordmark } from "../T3Wordmark";
import {
  resolveEnvironmentIdentificationPillLabel,
  resolveSidebarStageBackdropVariant,
  SidebarStageBackdrop,
  useEnvironmentStageLabel,
} from "../SidebarStageBackdrop";
import { Badge } from "../ui/badge";
import {
  SidebarFooter,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarTrigger,
  useSidebarMobile,
} from "../ui/sidebar";
import { readPullRequestListPreferences } from "../pullRequest/pullRequestListPreferences";
import { readIssueListPreferences } from "../issue/issueListPreferences";
import { readLocalApi } from "../../localApi";
import {
  closeSplitPane,
  isInSplitPane,
  openSplitPane,
  type SplitTarget,
} from "../../splitPaneStore";
import { useNavigateToMainApp } from "./mainAppLocation";
import { SidebarThreadUndoNotice } from "./SidebarThreadUndoNotice";
import { SidebarHostPressureWarning } from "./SidebarHostPressureWarning";
import { SidebarProviderUpdatePill } from "./SidebarProviderUpdatePill";
import { SidebarUpdateArchitectureWarning, SidebarUpdatePill } from "./SidebarUpdatePill";
import { __iconNode as circleDot } from "lucide-react/dist/esm/icons/circle-dot.js";
import { __iconNode as folderGit } from "lucide-react/dist/esm/icons/folder-git-2.js";
import { __iconNode as gauge } from "lucide-react/dist/esm/icons/gauge.js";
import { __iconNode as gitPullRequestArrow } from "lucide-react/dist/esm/icons/git-pull-request-arrow.js";
import { __iconNode as messagesSquare } from "lucide-react/dist/esm/icons/messages-square.js";
import { __iconNode as settings } from "lucide-react/dist/esm/icons/settings.js";
import { duotoneIcon } from "../icons/duotoneIcon";
import { observeResize } from "~/lib/observeResize";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { PreviewCard, PreviewCardPopup, PreviewCardTrigger } from "../ui/preview-card";
import { SidebarUsagePreview } from "./SidebarUsagePreview";

const ChatSymbol = duotoneIcon(messagesSquare, [0]);
const PullRequestSymbol = duotoneIcon(gitPullRequestArrow, [1, 3, 4]);
const IssueSymbol = duotoneIcon(circleDot, [0]);
const RepoSymbol = duotoneIcon(folderGit, [1]);
const UsageSymbol = duotoneIcon(gauge, [1]);
const SettingsSymbol = duotoneIcon(settings, [0]);

export const SidebarChromeHeader = memo(function SidebarChromeHeader({
  isElectron,
}: {
  isElectron: boolean;
}) {
  const stageLabel = useEnvironmentStageLabel();
  const environmentIdentificationMode = useEnvironmentIdentificationMode();
  const gt = useGT();
  const backdropVariant = resolveSidebarStageBackdropVariant(
    stageLabel,
    environmentIdentificationMode,
  );
  const pillLabel =
    environmentIdentificationMode === "pill"
      ? resolveEnvironmentIdentificationPillLabel(stageLabel)
      : null;

  return (
    <div
      className={cn(
        "relative flex h-[var(--workspace-topbar-height)] shrink-0 flex-row items-center gap-2 pr-3 md:hidden",
        isElectron && "drag-region",
      )}
    >
      {backdropVariant ? <SidebarStageBackdrop variant={backdropVariant} /> : null}
      <div className="relative top-[calc(var(--workspace-controls-top)-env(safe-area-inset-top))] z-10 ml-[calc(var(--workspace-controls-left)-env(safe-area-inset-left))] flex shrink-0 items-center md:hidden">
        <SidebarTrigger
          variant={backdropVariant ? "media-navigation" : "ghost"}
          className="relative top-auto translate-y-0"
          aria-label={gt`Toggle main sidebar`}
        />
      </div>
      <div className="relative z-10 flex h-8 min-w-0 flex-1 flex-wrap content-start items-center gap-x-2 overflow-hidden py-0.5">
        {pillLabel ? (
          <div className="ml-1 flex h-7 items-center">
            <Badge data-environment-identification="pill" size="sm" variant="secondary">
              {pillLabel}
            </Badge>
          </div>
        ) : null}
      </div>
    </div>
  );
});

export function SidebarBrandWidthProbe({
  isElectron,
  onWidthChange,
}: {
  isElectron: boolean;
  onWidthChange: (width: number) => void;
}) {
  const observeWidth = (probe: HTMLDivElement) => {
    return observeResize(probe, ([entry]) => {
      if (entry) onWidthChange(entry.borderBoxSize[0]?.inlineSize ?? probe.offsetWidth);
    });
  };

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none invisible fixed top-0 left-0 flex w-max border-r border-transparent pr-3"
      ref={observeWidth}
    >
      <div className="ml-[var(--workspace-titlebar-content-left)] flex gap-1">
        <SidebarBrandMark onBackdrop={false} />
        {isElectron ? <div className="w-[calc(2*var(--workspace-titlebar-control-size))]" /> : null}
      </div>
    </div>
  );
}

function SidebarBrandMark({ onBackdrop }: { onBackdrop: boolean }) {
  return (
    <span className="inline-flex min-w-0 items-baseline gap-1 text-sm font-medium tracking-tight">
      <T3Wordmark aria-label="T3" className="h-[1cap] w-auto shrink-0" />
      <span
        className={cn(
          "truncate [text-box:trim-both_cap_alphabetic] supports-[text-box:trim-both_cap_alphabetic]:py-1",
          onBackdrop ? "text-white/70" : "text-muted-foreground",
        )}
      >
        {/* oxlint-disable-next-line t3code/no-untranslated-copy -- product wordmark */}
        {"Code"}
      </span>
    </span>
  );
}

function SidebarUtilityItem({
  icon,
  label,
  isActive = false,
  onClick,
  onContextMenu,
  preview,
}: {
  icon: ReactNode;
  label: string;
  isActive?: boolean;
  onClick: () => void;
  onContextMenu?: ((event: MouseEvent) => void) | undefined;
  /** Hover card shown in place of the label tooltip. */
  preview?: ReactNode;
}) {
  const button = (
    <SidebarMenuButton
      aria-label={label}
      aria-current={isActive ? "page" : undefined}
      isActive={isActive}
      onClick={onClick}
      onContextMenu={onContextMenu}
      size="icon"
    >
      {icon}
    </SidebarMenuButton>
  );
  return (
    <SidebarMenuItem className="shrink-0">
      {preview ? (
        <PreviewCard>
          <PreviewCardTrigger render={button} delay={250} closeDelay={120} />
          <PreviewCardPopup side="top" align="end" className="w-80 max-w-[calc(100vw-2rem)]">
            <div className="p-3">{preview}</div>
          </PreviewCardPopup>
        </PreviewCard>
      ) : (
        <SharedTooltipTrigger render={button} label={label} />
      )}
    </SidebarMenuItem>
  );
}

type SidebarSection = "chat" | "repo" | "pullRequests" | "issues" | "usage" | "settings";

function resolveSidebarSection(pathname: string): SidebarSection {
  if (/^\/pull-requests(\/|$)/.test(pathname)) return "pullRequests";
  if (/^\/issues(\/|$)/.test(pathname)) return "issues";
  if (/^\/repo(\/|$)/.test(pathname)) return "repo";
  if (/^\/usage(\/|$)/.test(pathname)) return "usage";
  if (/^\/settings(\/|$)/.test(pathname)) return "settings";
  return "chat";
}

const SidebarUtilityMenu = memo(function SidebarUtilityMenu() {
  const navigate = useNavigate();
  const navigateToMainApp = useNavigateToMainApp();
  const gt = useGT();
  const { isMobile, setOpenMobile } = useSidebarMobile();
  const section = useLocation({
    select: (location) => resolveSidebarSection(location.pathname),
  });
  const pullRequestsSupported = usePullRequestsSupported();
  const issuesSupported = useIssuesSupported();
  const [hiddenEntries] = useHiddenNavigationEntries();
  const go = (open: () => unknown) => () => {
    if (isMobile) setOpenMobile(false);
    void open();
  };
  // The split pane only shows on wide screens, and never beside the page itself.
  const splitMenu = (targetOf: () => SplitTarget, isActive: boolean) =>
    isMobile || isActive
      ? undefined
      : (event: MouseEvent) => {
          const api = readLocalApi();
          if (!api) return;
          event.preventDefault();
          const target = targetOf();
          const wasInSplit = isInSplitPane(target);
          void api.contextMenu
            .show(
              [
                {
                  id: "split" as const,
                  label: wasInSplit ? gt`Close split view` : gt`Open in split view`,
                },
              ],
              { x: event.clientX, y: event.clientY },
              "mouse",
            )
            .then((clicked) => {
              if (clicked !== "split") return;
              if (wasInSplit) closeSplitPane();
              else openSplitPane(target);
            });
        };

  return (
    <SidebarMenu className="flex-row items-center">
      <SidebarUtilityItem
        icon={<ChatSymbol className="size-4.5" />}
        label={gt`Chat`}
        isActive={section === "chat"}
        onClick={go(navigateToMainApp)}
      />
      <SidebarUtilityItem
        icon={<RepoSymbol className="size-4.5" />}
        label={gt`Repository`}
        isActive={section === "repo"}
        onClick={go(() => navigate({ to: "/repo", search: { tab: "all" } }))}
        onContextMenu={splitMenu(
          () => ({ kind: "page", page: "repo", search: { tab: "all" } }),
          section === "repo",
        )}
      />
      {pullRequestsSupported && !hiddenEntries.includes("pullRequests") ? (
        <SidebarUtilityItem
          icon={<PullRequestSymbol className="size-4.5" />}
          label={gt`Pull requests`}
          isActive={section === "pullRequests"}
          onClick={go(() =>
            navigate({ to: "/pull-requests", search: readPullRequestListPreferences() }),
          )}
          onContextMenu={splitMenu(
            () => ({
              kind: "page",
              page: "pull-requests",
              search: readPullRequestListPreferences(),
            }),
            section === "pullRequests",
          )}
        />
      ) : null}
      {issuesSupported && !hiddenEntries.includes("issues") ? (
        <SidebarUtilityItem
          icon={<IssueSymbol className="size-4.5" />}
          label={gt({ context: "sidebar link to the list of issues" })`Issues`}
          isActive={section === "issues"}
          onClick={go(() => navigate({ to: "/issues", search: readIssueListPreferences() }))}
          onContextMenu={splitMenu(
            () => ({ kind: "page", page: "issues", search: readIssueListPreferences() }),
            section === "issues",
          )}
        />
      ) : null}
      <div className="flex min-w-0 flex-1 items-center justify-end">
        <SidebarThreadUndoNotice />
        <SidebarUpdatePill />
      </div>
      {!hiddenEntries.includes("usage") ? (
        <SidebarUtilityItem
          icon={<UsageSymbol className="size-4.5" />}
          label={gt`Usage`}
          isActive={section === "usage"}
          onClick={go(() => navigate({ to: "/usage" }))}
          preview={isMobile ? undefined : <SidebarUsagePreview />}
        />
      ) : null}
      <SidebarUtilityItem
        icon={<SettingsSymbol className="size-4.5" />}
        label={gt`Settings`}
        isActive={section === "settings"}
        onClick={go(() => navigate({ to: "/settings" }))}
      />
    </SidebarMenu>
  );
});

export const SidebarChromeFooter = memo(function SidebarChromeFooter() {
  return (
    <SidebarFooter>
      {/* Half the footer's gap: the icon buttons below already have space above their icons. */}
      <div className="-mb-1 flex flex-col gap-2 empty:hidden">
        <SidebarHostPressureWarning />
        <SidebarProviderUpdatePill />
        <SidebarUpdateArchitectureWarning />
      </div>
      <SidebarUtilityMenu />
    </SidebarFooter>
  );
});
