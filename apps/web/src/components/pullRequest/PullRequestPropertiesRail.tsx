import type { ReactNode } from "react";

/**
 * The page's right rail: one labelled property per block, the way Linear lists an item's fields.
 * Below `lg` it becomes a capped strip under the content so narrow windows keep the properties.
 */
export function PullRequestPropertiesRail({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <aside
      aria-label={label}
      className="max-h-56 shrink-0 overflow-y-auto border-t border-border/60 px-5 py-4 lg:max-h-none lg:w-72 lg:border-t-0 lg:border-l lg:py-6"
    >
      <div className="grid grid-cols-[repeat(auto-fill,minmax(12rem,1fr))] gap-4 lg:flex lg:flex-col lg:gap-6">
        {children}
      </div>
    </aside>
  );
}

export function PullRequestProperty({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section aria-label={label} className="flex min-w-0 flex-col gap-2 text-xs">
      <h2 className="font-medium text-muted-foreground">{label}</h2>
      <div className="min-w-0 text-foreground">{children}</div>
    </section>
  );
}
