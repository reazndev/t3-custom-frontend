import type { ServerProviderUsageWindow } from "@t3tools/contracts";
import { useAtomValue } from "@effect/atom-react";
import { normalizeProviderAccentColor } from "@t3tools/client-runtime/state/provider-instance-display";
import {
  collectLimitAccounts,
  remainingPercent,
  usageLimitDisplayPercent,
} from "@t3tools/shared/usageLimits";
import { formatDuration } from "@t3tools/shared/usageLimitsCopy";
import { T, useGT, useMessages } from "gt-react";
import { Fragment, useState } from "react";

import { useClientSettings } from "../../hooks/useSettings";
import { cn } from "../../lib/utils";
import { environmentPresentations } from "../../state/presentation";
import { ProviderInstanceIcon } from "../chat/ProviderInstanceIcon";
import { providerClients } from "../settings/providerDriverMeta";
import { barColor } from "../usage/UsageLimits";

const PRIMARY_KINDS = ["session", "weekly"] as const;

/**
 * The account-wide session and weekly windows. Scoped windows (Claude's per-model weekly, the
 * Claude/GPT group on Antigravity) carry a " · " label suffix or model ids, and Antigravity sorts
 * its Gemini group first, so the first unscoped match per kind is the main one.
 */
function primaryWindows(windows: ReadonlyArray<ServerProviderUsageWindow>) {
  return PRIMARY_KINDS.flatMap((kind) => {
    const candidates = windows.filter(
      (window) => window.kind === kind && !window.modelIds && !window.providerIds,
    );
    const main = candidates.find((window) => !window.label.includes(" · ")) ?? candidates[0];
    return main ? [{ kind, window: main }] : [];
  });
}

export function SidebarUsagePreview() {
  const presentations = useAtomValue(environmentPresentations.presentationsWithProvidersAtom);
  const showUsed = useClientSettings((settings) => settings.usageLimitsShowUsed);
  const gt = useGT();
  const m = useMessages();
  // The popup mounts on open, so this reads the clock once per hover without repainting.
  const [now] = useState(() => Date.now());
  const kindLabel = { session: gt`Session`, weekly: gt`Weekly` };
  const accounts = collectLimitAccounts(presentations)
    .map((account) => ({ account, windows: primaryWindows(account.limits.windows) }))
    .filter(({ windows }) => windows.length > 0);

  if (accounts.length === 0) {
    return (
      <p className="text-xs text-muted-foreground">
        <T>No provider reports usage limits.</T>
      </p>
    );
  }
  return (
    <div className="grid grid-cols-[auto_auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 text-xs">
      {accounts.map(({ account, windows }, index) => {
        const name =
          account.displayName ??
          providerClients.get(account.driver)?.label ??
          String(account.driver);
        const color = normalizeProviderAccentColor(account.accentColor) ?? barColor(account.driver);
        return (
          <Fragment key={account.key}>
            <div className={cn("col-span-4 flex min-w-0 items-center gap-2", index > 0 && "pt-2")}>
              <ProviderInstanceIcon
                driverKind={account.driver}
                displayName={name}
                accentColor={account.accentColor}
                className="size-4"
                iconClassName="size-4"
              />
              <span className="truncate font-medium text-foreground">{name}</span>
            </div>
            {windows.map(({ kind, window }) => {
              const percent = usageLimitDisplayPercent(remainingPercent(window), showUsed);
              return (
                <Fragment key={window.id}>
                  <span className="text-muted-foreground">{kindLabel[kind]}</span>
                  <span className="text-end font-medium text-foreground tabular-nums">
                    {percent}%
                  </span>
                  <div className="h-1 rounded-full bg-muted">
                    {percent > 0 ? (
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${percent}%`, backgroundColor: color }}
                      />
                    ) : null}
                  </div>
                  <span className="text-end text-muted-foreground tabular-nums">
                    {window.resetsAt ? formatDuration(Date.parse(window.resetsAt) - now, m) : ""}
                  </span>
                </Fragment>
              );
            })}
          </Fragment>
        );
      })}
    </div>
  );
}
