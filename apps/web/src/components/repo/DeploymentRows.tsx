import type { DeploymentSample, DeploymentService, DeploymentStack } from "~/lib/komodo";
import { part, plural, useGT } from "gt-react";
import { ChevronRightIcon, ExternalLinkIcon, RotateCcwIcon } from "lucide-react";
import { useState, type ReactNode } from "react";

import { formatBytes } from "~/lib/formatBytes";
import { cn } from "~/lib/utils";
import { RelativeTime } from "../RelativeTime";
import { Button } from "../ui/button";
import {
  type DeploymentTone,
  serviceTone,
  sortStacks,
  stackSamples,
  stackTone,
} from "./deploymentRows.logic";
import { Branch, COLUMN, MetaSeparator } from "./RepoRows";

const TONE_CLASS: Record<DeploymentTone, string> = {
  success: "text-success-foreground",
  info: "text-info-foreground",
  warning: "text-warning-foreground",
  error: "text-error-foreground",
  muted: "text-muted-foreground",
};

const SPARK_WIDTH = 48;
const SPARK_HEIGHT = 16;

function Sparkline(props: { readonly values: ReadonlyArray<number> }) {
  if (props.values.length < 2) return <span className="w-12 shrink-0" />;
  // Scaled to its own range, so a steady load still shows its changes; a flat one sits midway.
  const min = Math.min(...props.values);
  const range = Math.max(...props.values) - min;
  const step = SPARK_WIDTH / (props.values.length - 1);
  const y = (value: number) =>
    range === 0
      ? SPARK_HEIGHT / 2
      : SPARK_HEIGHT - 1 - ((value - min) / range) * (SPARK_HEIGHT - 2);
  const points = props.values.map((value, index) => `${index * step},${y(value)}`).join(" ");
  return (
    <svg
      aria-hidden
      width={SPARK_WIDTH}
      height={SPARK_HEIGHT}
      viewBox={`0 0 ${SPARK_WIDTH} ${SPARK_HEIGHT}`}
      className="shrink-0 overflow-visible text-muted-foreground/70"
    >
      <polyline
        points={points}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.25}
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Load over time with the current value beside it. */
function LoadCell(props: {
  readonly values: ReadonlyArray<number>;
  readonly format: (value: number) => string;
}) {
  const current = props.values.at(-1);
  return (
    <span className={cn("flex items-center gap-1.5", COLUMN.load)}>
      <Sparkline values={props.values} />
      <span className="w-14 shrink-0 text-right text-foreground/80 tabular-nums">
        {current === undefined ? "" : props.format(current)}
      </span>
    </span>
  );
}

const formatCpu = (value: number) => `${value.toFixed(value < 10 ? 1 : 0)}%`;

function LoadCells(props: { readonly samples: ReadonlyArray<DeploymentSample> }) {
  return (
    <>
      <LoadCell values={props.samples.map((sample) => sample.cpu)} format={formatCpu} />
      <LoadCell values={props.samples.map((sample) => sample.memoryBytes)} format={formatBytes} />
    </>
  );
}

function StatusDot(props: { readonly tone: DeploymentTone; readonly label: string }) {
  return (
    <span className={cn("flex w-4 shrink-0 justify-center", TONE_CLASS[props.tone])}>
      <span aria-hidden className="size-2 rounded-full bg-current" />
      <span className="sr-only">{props.label}</span>
    </span>
  );
}

function BehindCell(props: { readonly stack: DeploymentStack }) {
  const gt = useGT();
  return (
    <span className={cn("text-warning-foreground", COLUMN.behind)}>
      {props.stack.behind ? gt`Behind` : null}
    </span>
  );
}

function StackRow(props: {
  readonly stack: DeploymentStack;
  readonly expanded: boolean;
  readonly onToggle: () => void;
  readonly onRedeploy: (() => void) | undefined;
  readonly onOpen: () => void;
}) {
  const gt = useGT();
  const { stack } = props;
  const failed = stack.lastDeploy?.success === false;
  return (
    <li className="group/row flex items-center border-b border-border/50 last:border-b-0 hover:bg-foreground/[0.05]">
      <button
        type="button"
        aria-expanded={props.expanded}
        onClick={props.onToggle}
        className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5 text-left focus-visible:bg-foreground/[0.05] focus-visible:outline-none"
      >
        <StatusDot tone={stackTone(stack)} label={stack.state} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex min-w-0 items-center gap-1 text-sm text-foreground">
            <span className="truncate">{stack.name}</span>
            <ChevronRightIcon
              aria-hidden
              className={cn(
                "size-3.5 shrink-0 text-muted-foreground transition-transform",
                props.expanded && "rotate-90",
              )}
            />
          </span>
          <span className="flex min-w-0 items-center gap-1.5 truncate text-xs text-muted-foreground">
            {stack.branch ? <Branch name={stack.branch} /> : null}
            {stack.branch ? <MetaSeparator /> : null}
            <span className="shrink-0">
              {gt`${plural(
                { count: stack.services.length },
                {
                  one: part`${{ count: stack.services.length }} service`,
                  other: part`${{ count: stack.services.length }} services`,
                },
              )}`}
            </span>
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-4 text-xs">
          <BehindCell stack={stack} />
          <LoadCells samples={stackSamples(stack)} />
        </span>
        <span
          className={cn(
            "w-14 shrink-0 text-right text-xs whitespace-nowrap tabular-nums",
            failed ? "text-error-foreground" : "text-muted-foreground",
          )}
        >
          {stack.lastDeploy ? <RelativeTime timestamp={stack.lastDeploy.at} compact /> : null}
        </span>
      </button>
      <span className="flex shrink-0 items-center pe-3 opacity-0 group-focus-within/row:opacity-100 group-hover/row:opacity-100">
        <Button
          size="icon-xs"
          variant="ghost"
          aria-label={gt`Open in Komodo`}
          onClick={props.onOpen}
        >
          <ExternalLinkIcon aria-hidden />
        </Button>
        {props.onRedeploy ? (
          <Button
            size="icon-xs"
            variant="ghost"
            aria-label={gt`Redeploy stack`}
            onClick={props.onRedeploy}
          >
            <RotateCcwIcon aria-hidden />
          </Button>
        ) : (
          <span className="size-6" />
        )}
      </span>
    </li>
  );
}

function ServiceRow(props: { readonly service: DeploymentService }) {
  const { service } = props;
  return (
    <li className="flex items-center gap-3 border-b border-border/50 bg-foreground/[0.02] py-2 ps-10 pe-3 last:border-b-0">
      <StatusDot tone={serviceTone(service.state)} label={service.state ?? ""} />
      <span className="flex min-w-0 flex-1 items-baseline gap-2">
        <span className="max-w-[60%] shrink-0 truncate text-sm text-foreground">
          {service.name}
        </span>
        <span className="min-w-0 truncate font-mono text-xs text-muted-foreground">
          {service.image}
        </span>
      </span>
      <span className="flex shrink-0 items-center gap-4 text-xs">
        <span className={COLUMN.behind} />
        <LoadCells samples={service.samples} />
      </span>
      {/* The stack row's age and action columns. */}
      <span className="w-[7.25rem] shrink-0" />
    </li>
  );
}

/** The project's stacks, broken ones first; a stack folds out to its services. */
export function DeploymentStackRows(props: {
  readonly stacks: ReadonlyArray<DeploymentStack>;
  readonly onOpen: (stack: DeploymentStack) => void;
  readonly onRedeploy: ((stack: DeploymentStack) => void) | undefined;
}): ReactNode {
  const [toggled, setToggled] = useState<ReadonlyMap<string, boolean>>(new Map());
  // A project with one stack has nothing to choose between, so it starts open.
  const expanded = (stack: DeploymentStack) => toggled.get(stack.id) ?? props.stacks.length === 1;
  return sortStacks(props.stacks).map((stack) => (
    <StackGroup
      key={stack.id}
      stack={stack}
      expanded={expanded(stack)}
      onToggle={() => setToggled(new Map(toggled).set(stack.id, !expanded(stack)))}
      onOpen={() => props.onOpen(stack)}
      onRedeploy={props.onRedeploy ? () => props.onRedeploy?.(stack) : undefined}
    />
  ));
}

function StackGroup(props: {
  readonly stack: DeploymentStack;
  readonly expanded: boolean;
  readonly onToggle: () => void;
  readonly onOpen: () => void;
  readonly onRedeploy: (() => void) | undefined;
}) {
  return (
    <>
      <StackRow {...props} />
      {props.expanded
        ? props.stack.services.map((service) => <ServiceRow key={service.name} service={service} />)
        : null}
    </>
  );
}
