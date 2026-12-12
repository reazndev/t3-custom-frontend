import type { EnvironmentId } from "@t3tools/contracts";
import type { EnvironmentProject } from "@t3tools/client-runtime/state/shell";
import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import { T, useGT } from "gt-react";
import { ChevronDownIcon, PlusIcon, ScaleIcon } from "lucide-react";

import { openAddProjectToMachine } from "../AddProjectToMachineDialog";
import { EnvironmentMachineIcon } from "../EnvironmentMachineIcon";
import { WorkspaceBreadcrumbSeparator } from "../WorkspaceBreadcrumb";
import {
  Menu,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuPopup,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuTrigger,
} from "../ui/menu";
import { useAddProjectTargets } from "../../hooks/useAddProjectTargets";
import { useNewThreadHandler } from "../../hooks/useHandleNewThread";
import { useLogicalProjectEnvironments } from "../../hooks/useLogicalProjectEnvironments";

const AUTO_VALUE = "auto";

/**
 * The thread's machine as the first breadcrumb segment of the title bar. An unsent draft moves to
 * the chosen machine; a started thread cannot move, so choosing a machine starts a new thread there.
 */
export function HeaderEnvironmentSelector(props: {
  project: EnvironmentProject | null;
  isScratchProject: boolean;
  environmentId: EnvironmentId;
  onEnvironmentChange?: ((environmentId: EnvironmentId) => void) | undefined;
  autoEnvironmentLabel?: string | undefined;
  onAutoEnvironment?: (() => void) | undefined;
}) {
  const gt = useGT();
  const handleNewThread = useNewThreadHandler();
  const environments = useLogicalProjectEnvironments(props.project, props.isScratchProject);
  const addTargets = useAddProjectTargets(props.project, environments);
  const active = environments.find((option) => option.environmentId === props.environmentId);
  if (!active || !props.project) return null;
  const project = props.project;
  const movesDraft = props.onEnvironmentChange !== undefined;

  const choose = (value: string) => {
    if (value === AUTO_VALUE) return props.onAutoEnvironment?.();
    const target = environments.find((option) => option.environmentId === value);
    if (!target || target.environmentId === props.environmentId) return;
    if (props.onEnvironmentChange) return props.onEnvironmentChange(target.environmentId);
    if (target.projectId) {
      void handleNewThread(scopeProjectRef(target.environmentId, target.projectId));
    }
  };

  return (
    <div className="flex shrink-0 items-center gap-2 pe-2 text-sm sm:gap-3 sm:pe-3 [-webkit-app-region:no-drag]">
      <Menu>
        <MenuTrigger
          className="-mx-1.5 flex min-w-0 max-w-48 cursor-pointer items-center gap-1.5 rounded-md px-1.5 py-1 font-medium text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-popup-open:bg-accent data-popup-open:text-foreground"
          aria-label={gt`Machine: ${{ machine: props.autoEnvironmentLabel ?? active.label }}`}
        >
          {props.autoEnvironmentLabel ? (
            <ScaleIcon className="size-3.5 shrink-0" aria-hidden />
          ) : (
            <EnvironmentMachineIcon kind={active.machine} className="size-3.5 shrink-0" />
          )}
          <span className="min-w-0 truncate">{props.autoEnvironmentLabel ?? active.label}</span>
          <ChevronDownIcon className="size-3 shrink-0 opacity-60" aria-hidden />
        </MenuTrigger>
        <MenuPopup align="start" side="bottom">
          <MenuGroup>
            <MenuGroupLabel>{movesDraft ? <T>Run on</T> : <T>New thread on</T>}</MenuGroupLabel>
            <MenuRadioGroup
              value={props.autoEnvironmentLabel ? AUTO_VALUE : props.environmentId}
              onValueChange={(value) => choose(String(value))}
            >
              {props.onAutoEnvironment ? (
                <MenuRadioItem value={AUTO_VALUE} closeOnClick>
                  <span className="flex min-w-0 items-center gap-1.5">
                    <ScaleIcon className="size-3 shrink-0" aria-hidden />
                    <span className="min-w-0 truncate">
                      {props.autoEnvironmentLabel ?? gt`Auto balance`}
                    </span>
                  </span>
                </MenuRadioItem>
              ) : null}
              {environments.map((option) => (
                <MenuRadioItem
                  key={option.environmentId}
                  value={option.environmentId}
                  // A machine without this project's folder has nowhere to start a thread.
                  disabled={!movesDraft && option.projectId === null}
                  closeOnClick
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    <EnvironmentMachineIcon kind={option.machine} className="size-3 shrink-0" />
                    <span className="min-w-0 truncate">{option.label}</span>
                  </span>
                </MenuRadioItem>
              ))}
            </MenuRadioGroup>
          </MenuGroup>
          {addTargets.length > 0 ? (
            <>
              <MenuSeparator />
              <MenuItem
                onClick={() =>
                  openAddProjectToMachine({
                    projectRef: scopeProjectRef(project.environmentId, project.id),
                    targetEnvironmentId: null,
                  })
                }
              >
                <PlusIcon className="size-3.5" aria-hidden />
                <T>Add to another machine…</T>
              </MenuItem>
            </>
          ) : null}
        </MenuPopup>
      </Menu>
      <WorkspaceBreadcrumbSeparator />
    </div>
  );
}
