import { normalizeGitRemoteUrl } from "@t3tools/shared/git";
import * as Clock from "effect/Clock";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Schedule from "effect/Schedule";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import { FetchHttpClient, HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http";
import { Atom } from "effect/reactivity";

/**
 * The repository page reads Komodo straight from this window, so the key stays on this device
 * and never reaches a T3 server. Komodo's host must allow this app's origin (CORS).
 */
export const KomodoConfig = Schema.Struct({
  url: Schema.String,
  apiKey: Schema.String,
  apiSecret: Schema.String,
  /** Off by default: a key that can redeploy can run anything a stack runs. */
  allowRedeploy: Schema.Boolean,
});
export type KomodoConfig = typeof KomodoConfig.Type;

export const KOMODO_STORAGE_KEY = "t3code:komodo:v1";
export const EMPTY_KOMODO_CONFIG: KomodoConfig = {
  url: "",
  apiKey: "",
  apiSecret: "",
  allowRedeploy: false,
};

export const isKomodoConfigured = (config: KomodoConfig) =>
  config.url.trim() !== "" && config.apiKey !== "" && config.apiSecret !== "";

export type DeploymentStackState =
  | "deploying"
  | "running"
  | "paused"
  | "stopped"
  | "created"
  | "restarting"
  | "dead"
  | "removing"
  | "unhealthy"
  | "down"
  | "unknown";

const STACK_STATES: ReadonlySet<string> = new Set<DeploymentStackState>([
  "deploying",
  "running",
  "paused",
  "stopped",
  "created",
  "restarting",
  "dead",
  "removing",
  "unhealthy",
  "down",
  "unknown",
]);

export interface DeploymentSample {
  readonly at: number;
  /** Percent of one core, so a busy stack can pass 100. */
  readonly cpu: number;
  readonly memoryBytes: number;
}

export interface DeploymentService {
  readonly name: string;
  readonly image: string;
  readonly state: string | null;
  /** Oldest first; the last one is the current load. */
  readonly samples: ReadonlyArray<DeploymentSample>;
}

export interface DeploymentStack {
  readonly id: string;
  readonly name: string;
  readonly state: DeploymentStackState;
  readonly branch: string;
  /** The branch has commits the stack does not run yet. */
  readonly behind: boolean;
  readonly url: string;
  readonly lastDeploy: { readonly at: string; readonly success: boolean } | null;
  readonly services: ReadonlyArray<DeploymentService>;
}

export class KomodoError extends Schema.TaggedError<KomodoError>()("KomodoError", {
  reason: Schema.Literals(["unreachable", "refused", "status", "invalid"]),
  status: Schema.optional(Schema.Number),
  cause: Schema.optional(Schema.Defect()),
}) {}

const KomodoStack = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  info: Schema.Struct({
    state: Schema.String,
    git_provider: Schema.optional(Schema.String),
    repo: Schema.optional(Schema.String),
    branch: Schema.optional(Schema.String),
    deployed_hash: Schema.optional(Schema.NullOr(Schema.String)),
    latest_hash: Schema.optional(Schema.NullOr(Schema.String)),
  }),
});
type KomodoStack = typeof KomodoStack.Type;

const KomodoStackService = Schema.Struct({
  service: Schema.String,
  image: Schema.optional(Schema.String),
  container: Schema.optional(
    Schema.NullOr(
      Schema.Struct({
        state: Schema.optional(Schema.String),
        stats: Schema.optional(
          Schema.NullOr(
            Schema.Struct({
              cpu_perc: Schema.optional(Schema.String),
              mem_usage: Schema.optional(Schema.String),
            }),
          ),
        ),
      }),
    ),
  ),
});
type KomodoStackService = typeof KomodoStackService.Type;

const KomodoUpdates = Schema.Struct({
  updates: Schema.Array(
    Schema.Struct({
      start_ts: Schema.Number,
      success: Schema.Boolean,
      target: Schema.Struct({ type: Schema.String, id: Schema.String }),
    }),
  ),
});

const BYTE_UNITS: Record<string, number> = {
  b: 1,
  kb: 1e3,
  mb: 1e6,
  gb: 1e9,
  tb: 1e12,
  kib: 1024,
  mib: 1024 ** 2,
  gib: 1024 ** 3,
  tib: 1024 ** 4,
};

/** Bytes from the used half of Docker's `120.5MiB / 7.6GiB`. */
export function parseMemoryUsage(value: string | undefined): number | null {
  const match = /^\s*([\d.]+)\s*([a-z]+)/i.exec(value ?? "");
  const unit = match?.[2] === undefined ? undefined : BYTE_UNITS[match[2].toLowerCase()];
  return match?.[1] === undefined || unit === undefined ? null : Number(match[1]) * unit;
}

const parsePercent = (value: string | undefined): number | null => {
  const parsed = Number.parseFloat(value ?? "");
  return Number.isFinite(parsed) ? parsed : null;
};

const SAMPLE_EVERY_MS = 60_000;
const MAX_SAMPLES = 60;
// Komodo keeps no load history per container, so this window keeps what it saw this session.
const samples = new Map<string, ReadonlyArray<DeploymentSample>>();

function record(stackId: string, services: ReadonlyArray<KomodoStackService>, at: number) {
  for (const service of services) {
    const cpu = parsePercent(service.container?.stats?.cpu_perc);
    const memoryBytes = parseMemoryUsage(service.container?.stats?.mem_usage);
    if (cpu === null || memoryBytes === null) continue;
    const key = `${stackId}/${service.service}`;
    const history = samples.get(key) ?? [];
    const last = history.at(-1);
    if (last !== undefined && at - last.at < SAMPLE_EVERY_MS / 2) continue;
    samples.set(key, [...history, { at, cpu, memoryBytes }].slice(-MAX_SAMPLES));
  }
}

const baseUrl = (config: KomodoConfig) => config.url.trim().replace(/\/+$/, "");

const call = Effect.fn("Komodo.call")(function* <
  S extends Schema.Top & { readonly DecodingServices: never },
>(config: KomodoConfig, path: string, params: unknown, schema: S) {
  const http = yield* HttpClient.HttpClient;
  const request = yield* HttpClientRequest.post(`${baseUrl(config)}${path}`).pipe(
    HttpClientRequest.setHeaders({ "x-api-key": config.apiKey, "x-api-secret": config.apiSecret }),
    HttpClientRequest.bodyJson(params),
    Effect.mapError((cause) => new KomodoError({ reason: "invalid", cause })),
  );
  // A CORS refusal and an unreachable host look the same from here.
  const response = yield* http
    .execute(request)
    .pipe(Effect.mapError((cause) => new KomodoError({ reason: "unreachable", cause })));
  if (response.status === 401 || response.status === 403) {
    return yield* new KomodoError({ reason: "refused", status: response.status });
  }
  if (response.status < 200 || response.status >= 300) {
    return yield* new KomodoError({ reason: "status", status: response.status });
  }
  const decoded: S["Type"] = yield* HttpClientResponse.schemaBodyJson(schema)(response).pipe(
    Effect.mapError((cause) => new KomodoError({ reason: "invalid", cause })),
  );
  return decoded;
});

const matchesRepository = (stack: KomodoStack, repositoryKey: string) =>
  stack.info.repo !== undefined &&
  stack.info.repo !== "" &&
  normalizeGitRemoteUrl(`https://${stack.info.git_provider || "github.com"}/${stack.info.repo}`) ===
    repositoryKey;

const readProjectStacks = Effect.fn("Komodo.readProjectStacks")(function* (
  config: KomodoConfig,
  repositoryKey: string,
) {
  const stacks = yield* call(config, "/read/ListStacks", {}, Schema.Array(KomodoStack));
  return stacks.filter((stack) => matchesRepository(stack, repositoryKey));
});

const readStacks = Effect.fn("Komodo.readStacks")(function* (
  config: KomodoConfig,
  repositoryKey: string,
) {
  const found = yield* readProjectStacks(config, repositoryKey);
  if (found.length === 0) return [];
  const { updates } = yield* call(
    config,
    "/read/ListUpdates",
    {
      query: {
        operation: "DeployStack",
        "target.type": "Stack",
        "target.id": { $in: found.map((stack) => stack.id) },
      },
    },
    KomodoUpdates,
  );
  const lastDeploys = new Map(
    updates
      .toSorted((a, b) => a.start_ts - b.start_ts)
      .map((update) => [update.target.id, update] as const),
  );
  const now = yield* Clock.currentTimeMillis;
  return yield* Effect.forEach(
    found,
    (stack) =>
      call(
        config,
        "/read/ListStackServices",
        { stack: stack.id },
        Schema.Array(KomodoStackService),
      ).pipe(
        Effect.orElseSucceed((): ReadonlyArray<KomodoStackService> => []),
        Effect.map((services): DeploymentStack => {
          record(stack.id, services, now);
          const deployed = stack.info.deployed_hash ?? null;
          const latest = stack.info.latest_hash ?? null;
          const last = lastDeploys.get(stack.id);
          return {
            id: stack.id,
            name: stack.name,
            state: STACK_STATES.has(stack.info.state)
              ? (stack.info.state as DeploymentStackState)
              : "unknown",
            branch: stack.info.branch ?? "",
            behind: deployed !== null && latest !== null && deployed !== latest,
            url: `${baseUrl(config)}/stacks/${encodeURIComponent(stack.id)}`,
            lastDeploy:
              last === undefined
                ? null
                : {
                    at: DateTime.formatIso(DateTime.makeUnsafe(last.start_ts)),
                    success: last.success,
                  },
            services: services.map((service) => ({
              name: service.service,
              image: service.image ?? "",
              state: service.container?.state ?? null,
              samples: samples.get(`${stack.id}/${service.service}`) ?? [],
            })),
          };
        }),
      ),
    { concurrency: 4 },
  );
});

// Komodo's CORS rules allow only its own headers, so trace headers would fail the preflight.
const withKomodoClient = <A, E>(effect: Effect.Effect<A, E, HttpClient.HttpClient>) =>
  effect.pipe(
    Effect.provide(FetchHttpClient.layer),
    Effect.provideService(HttpClient.TracerPropagationEnabled, false),
  );

/**
 * The project's stacks, read again every minute while something shows them. Keyed by the
 * config and the project's repository, so a changed key or project starts a fresh read.
 */
export const komodoStacksAtom = Atom.family((key: string) => {
  const { config, repositoryKey } = JSON.parse(key) as {
    readonly config: KomodoConfig;
    readonly repositoryKey: string;
  };
  return Atom.make(
    Stream.fromEffectSchedule(
      withKomodoClient(readStacks(config, repositoryKey)),
      Schedule.spaced(SAMPLE_EVERY_MS),
    ),
  );
});

export const komodoStacksKey = (config: KomodoConfig, repositoryKey: string) =>
  JSON.stringify({ config, repositoryKey });

/** Deploys the whole stack again, if it is one of the project's own. */
export const redeployKomodoStack = (
  config: KomodoConfig,
  repositoryKey: string,
  stackId: string,
): Promise<void> =>
  Effect.runPromise(
    withKomodoClient(
      Effect.gen(function* () {
        const found = yield* readProjectStacks(config, repositoryKey);
        if (!found.some((stack) => stack.id === stackId)) {
          return yield* new KomodoError({ reason: "refused" });
        }
        yield* call(config, "/execute/DeployStack", { stack: stackId }, Schema.Unknown);
      }),
    ),
  );
