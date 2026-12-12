import { Menu as MenuPrimitive } from "@base-ui/react/menu";
import type { EnvironmentId, ProjectId } from "@t3tools/contracts";
import { T, useGT } from "gt-react";
import { ChevronDownIcon, LayersIcon } from "lucide-react";
import { Fragment, useState } from "react";

import { ProjectFavicon, type ProjectFaviconProject } from "./ProjectFavicon";
import {
  Menu,
  MenuItem,
  MenuPopup,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSearchInput,
  MenuSeparator,
  MenuTrigger,
} from "./ui/menu";

export interface ScopeProject extends ProjectFaviconProject {
  readonly id: ProjectId;
  readonly environmentId: EnvironmentId;
}

const ALL = "";
const SOME = "some";
const FILTER_FROM = 8;
const projectValue = (project: ScopeProject) => JSON.stringify([project.environmentId, project.id]);

/** The sidebar header's scope: every project, or one. */
export function ProjectScopePicker<Project extends ScopeProject>({
  projects,
  value,
  onChange,
  label,
  partial,
  allowAll = true,
}: {
  projects: ReadonlyArray<Project>;
  /** Null shows every project, or the `partial` subset when one is given. */
  value: Project | null;
  onChange: (project: Project | null) => void;
  label: string;
  /** Names a scope of several projects but not all, such as "3 projects". */
  partial?: string | undefined;
  /** False for a view that always shows one project, which offers no "All projects". */
  allowAll?: boolean;
}) {
  const gt = useGT();
  const [filter, setFilter] = useState("");
  const needle = filter.trim().toLowerCase();
  const filterable = projects.length >= FILTER_FROM;
  const Items = filterable ? MenuPrimitive.List : Fragment;
  const shown = needle
    ? projects.filter((project) => project.title.toLowerCase().includes(needle))
    : projects;
  const menu = (
    <Menu onOpenChange={(open) => !open && setFilter("")}>
      <MenuTrigger
        aria-label={label}
        render={
          <button
            type="button"
            className="flex h-8 min-w-0 items-center gap-2 rounded-md px-2 text-sm font-semibold text-sidebar-foreground outline-none hover:bg-sidebar-row-hover focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring/70 data-popup-open:bg-sidebar-row-hover [-webkit-app-region:no-drag]"
          />
        }
      >
        {value === null ? (
          <LayersIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        ) : (
          <ProjectFavicon project={value} className="size-4" />
        )}
        <span className="truncate">
          {value !== null ? (
            value.title
          ) : partial !== undefined ? (
            partial
          ) : (
            <T context="project scope">All projects</T>
          )}
        </span>
        <ChevronDownIcon aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
      </MenuTrigger>
      <MenuPopup align="start" className="max-h-[min(28rem,var(--available-height))] min-w-56">
        {filterable ? (
          <MenuSearchInput
            autoFocus
            render={<MenuPrimitive.Input />}
            value={filter}
            onChange={(event) => setFilter(event.currentTarget.value)}
            placeholder={gt`Filter projects`}
            aria-label={gt`Filter projects`}
          />
        ) : null}
        <Items>
          <MenuRadioGroup
            value={value !== null ? projectValue(value) : partial !== undefined ? SOME : ALL}
            onValueChange={(next: string) =>
              onChange(
                next === ALL ? null : (projects.find((p) => projectValue(p) === next) ?? null),
              )
            }
          >
            {needle || !allowAll ? null : (
              <>
                <MenuRadioItem value={ALL}>
                  <span className="flex items-center gap-2">
                    <LayersIcon aria-hidden className="size-4 text-muted-foreground" />
                    <T context="project scope">All projects</T>
                  </span>
                </MenuRadioItem>
                {projects.length > 0 ? <MenuSeparator /> : null}
              </>
            )}
            {shown.map((project) => (
              <MenuRadioItem key={projectValue(project)} value={projectValue(project)}>
                <span className="flex min-w-0 items-center gap-2">
                  <ProjectFavicon project={project} className="size-4" />
                  <span className="truncate">{project.title}</span>
                </span>
              </MenuRadioItem>
            ))}
          </MenuRadioGroup>
        </Items>
        {needle && shown.length === 0 ? (
          <MenuItem disabled>
            <T>No projects match</T>
          </MenuItem>
        ) : null}
      </MenuPopup>
    </Menu>
  );
  return filterable ? (
    <MenuPrimitive.FilterProvider filter={null}>{menu}</MenuPrimitive.FilterProvider>
  ) : (
    menu
  );
}
