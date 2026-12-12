import type { DeploymentSample, DeploymentStack, DeploymentStackState } from "~/lib/komodo";

export type DeploymentTone = "success" | "info" | "warning" | "error" | "muted";

const STACK_TONE: Record<DeploymentStackState, DeploymentTone> = {
  running: "success",
  deploying: "info",
  restarting: "info",
  created: "info",
  removing: "info",
  paused: "muted",
  stopped: "muted",
  down: "muted",
  unknown: "muted",
  unhealthy: "error",
  dead: "error",
};

export const stackTone = (stack: DeploymentStack): DeploymentTone =>
  stack.lastDeploy?.success === false && stack.state !== "deploying"
    ? "error"
    : STACK_TONE[stack.state];

export const serviceTone = (state: string | null): DeploymentTone =>
  state === "running"
    ? "success"
    : state === "restarting" || state === "created"
      ? "info"
      : state === "exited" || state === "dead"
        ? "error"
        : "muted";

const TONE_RANK: Record<DeploymentTone, number> = {
  error: 0,
  warning: 1,
  info: 1,
  muted: 2,
  success: 3,
};

/** Stacks that need a look first: broken, then busy or behind, then healthy; by name within. */
export const sortStacks = (stacks: ReadonlyArray<DeploymentStack>) =>
  stacks.toSorted(
    (a, b) =>
      TONE_RANK[stackTone(a)] - TONE_RANK[stackTone(b)] ||
      Number(b.behind) - Number(a.behind) ||
      a.name.localeCompare(b.name),
  );

/** A stack's load over time: its services' samples summed per reading. */
export function stackSamples(stack: DeploymentStack): ReadonlyArray<DeploymentSample> {
  const byTime = new Map<number, DeploymentSample>();
  for (const sample of stack.services.flatMap((service) => service.samples)) {
    const total = byTime.get(sample.at);
    byTime.set(
      sample.at,
      total === undefined
        ? sample
        : {
            at: sample.at,
            cpu: total.cpu + sample.cpu,
            memoryBytes: total.memoryBytes + sample.memoryBytes,
          },
    );
  }
  return [...byTime.values()].toSorted((a, b) => a.at - b.at);
}
