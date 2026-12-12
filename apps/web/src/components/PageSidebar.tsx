import { createContext, use, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { isElectron } from "../env";
import { SidebarChromeFooter, SidebarChromeHeader } from "./sidebar/SidebarChrome";
import { SidebarContent } from "./ui/sidebar";

/** Pages that replace the thread list with their own sidebar. */
export function hasPageSidebar(pathname: string) {
  return /^\/(pull-requests|issues)\/?$/.test(pathname);
}

/**
 * The app sidebar's body on pages with their own sidebar. The page renders into it through
 * `PageSidebar`, so its list state stays with the page that reads it.
 */
export const PageSidebarSlotContext = createContext<HTMLElement | null>(null);

export function PageSidebar({ header, children }: { header: ReactNode; children: ReactNode }) {
  const slot = use(PageSidebarSlotContext);
  if (slot === null) return null;
  return createPortal(
    <>
      <SidebarChromeHeader isElectron={isElectron} />
      <SidebarContent
        className="min-h-full"
        fixedHeader={
          <div className="relative z-[1] flex w-full min-w-0 flex-col p-(--sidebar-content-inset) md:h-(--workspace-topbar-height) md:justify-center md:py-0 md:[-webkit-app-region:drag]">
            <div data-thread-toolbar="" className="flex min-w-0 items-center gap-1">
              {header}
            </div>
          </div>
        }
      >
        {children}
      </SidebarContent>
      <SidebarChromeFooter />
    </>,
    slot,
  );
}
