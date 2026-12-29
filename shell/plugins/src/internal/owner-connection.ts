import {
  connectionPath,
  connectionViewSchema,
  connectionChangeSchema,
  type ConnectionDetails,
  type ConnectionStatus,
  type ConnectionType,
  type OwnerSurface,
  ownerSurfaceSchema,
  type ConnectionView,
} from "@brains/contracts/owner-connection";
import type { AuthPrincipal } from "@brains/contracts";
import { z } from "@brains/utils/zod";
import { SerialQueue } from "@brains/utils/serial-queue";
import type { AuthBackend } from "../contracts/auth";
import {
  isLoopbackIssuer,
  issuerFromRequest,
  requireSameOriginJson,
} from "../http/same-origin";
import type {
  WebRouteDefinition,
  RegisteredWebRoute,
  WebRouteHandler,
} from "../types/web-routes";
import { modelsPath } from "@brains/contracts/owner-models";
import { capabilityPath } from "@brains/contracts/owner-capability";
import type { OpenOwnerSetting, OwnerSnapshot } from "./owner-setting";
import {
  ownerConnectionMachine,
  type OwnerConnectionState,
} from "./owner-connection-machine";

interface Runtime {
  ownerSetting: OpenOwnerSetting;
  auth(): AuthBackend | undefined;
}
interface ConnectionSpec<T, I> {
  surface: ConnectionType;
  delegated: boolean;
  /** Supplied by the operator, never a credential or a browser-defined destination. */
  prerequisite?: string | (() => string | undefined) | undefined;
  schema: z.ZodType<T>;
  input: z.ZodType<I>;
  prepare(input: I, saved: T | null): Promise<T>;
  describe(value: T): ConnectionDetails;
  /** A saved account outside current deployment policy may only be forgotten. */
  blocked?(value: T): string | undefined;
  /**
   * Why this Admin may not connect an account, or approve the saved one. They
   * may still pause or forget it.
   */
  refuses?(actor: AuthPrincipal, value: T | null): Promise<string | undefined>;
  /** Notes on an account that is saved or resumed who approved it. */
  approved?(value: T, actor: AuthPrincipal): T;
  /** How a saved account stands, when the service knows more than its state. */
  status?(value: T): Promise<ConnectionStatus | undefined>;
  /** Only listeners have an in-process lifecycle. Delivery reads durable state on every use. */
  listener?: { apply(value: T | null): Promise<void>; running(): boolean };
}
/**
 * A change refused by `prepare` for a reason the Admin may read: words of the
 * service itself, never a secret or what a provider answered.
 */
export class ConnectionRefusedError extends Error {}

interface Stored<T> {
  config: T;
  paused: boolean;
}
/** Whether this process runs the listener, and which revision it runs. */
type Serving =
  | { readonly status: "off" }
  | { readonly status: "unapplied" }
  | { readonly status: "applied"; readonly revision: number };

function error(message: string, status: number): Response {
  return Response.json(
    { error: message },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

// Only paired, host-created handlers on the same plugin can advertise a form.
// A public route, workspace, or lookalike path alone cannot collect credentials.
const declarations = new WeakMap<
  WebRouteHandler,
  { surface: OwnerSurface; path: string; post: WebRouteHandler }
>();
export function ownerSurfaces(
  routes: readonly RegisteredWebRoute[],
): OwnerSurface[] {
  const result: OwnerSurface[] = [];
  for (const { pluginId, definition, fullPath } of routes) {
    const pair = declarations.get(definition.handler);
    if (!pair || definition.method !== "GET" || pair.path !== fullPath)
      continue;
    if (
      routes.some(
        (r) =>
          r.pluginId === pluginId &&
          r.fullPath === fullPath &&
          r.definition.method === "POST" &&
          r.definition.handler === pair.post,
      )
    )
      result.push(pair.surface);
  }
  return result;
}

/** The only mutation surface for shared credentials is an authenticated browser.
 * Keep validation, transport errors and request bodies out of responses and logs. */
export function ownerRoutes(
  runtime: Pick<Runtime, "auth">,
  declaration: OwnerSurface,
  handle: (
    userId: string,
    request: Request,
    principal: AuthPrincipal,
  ) => Promise<Response>,
): WebRouteDefinition[] {
  const surface = ownerSurfaceSchema.parse(declaration);
  const path =
    surface.kind === "connection"
      ? connectionPath(surface.id)
      : surface.kind === "models"
        ? modelsPath
        : capabilityPath(surface.id);
  const routes = (["GET", "POST"] as const).map((method) => ({
    path,
    method,
    public: true,
    handler: async (request: Request): Promise<Response> => {
      try {
        const principal = await runtime.auth()?.resolveSession(request);
        if (principal?.permissionLevel !== "admin")
          return error("Admin session required.", 403);
        if (request.method !== method) return error("Method not allowed.", 405);
        if (method === "POST") {
          const denied = requireSameOriginJson(request);
          if (denied) return denied;
          const origin = issuerFromRequest(request);
          if (!origin.startsWith("https://") && !isLoopbackIssuer(origin))
            return error("Use HTTPS for connections.", 403);
        }
        const result = await handle(principal.userId, request, principal);
        if (!result.ok || surface.kind !== "connection") return result;
        // No secret or undeclared fields can be round-tripped as editable defaults.
        const view = connectionViewSchema.parse(await result.json());
        for (const { values } of view.instances) {
          const variant = surface.variants?.find(
            (v) => v.id === values["provider"],
          );
          const allowed = new Set(
            [...surface.fields, ...(variant?.fields ?? [])]
              .filter(
                (field) => field.kind !== "secret" && field.kind !== "password",
              )
              .map((field) => field.key),
          );
          if (variant) allowed.add("provider");
          if (Object.keys(values).some((key) => !allowed.has(key)))
            throw new Error("Unexpected connection fields");
        }
        return Response.json(view, {
          headers: { "Cache-Control": "no-store" },
        });
      } catch {
        // The outcome may be ambiguous after a provider, storage or activation failure.
        return error(
          "Connection unavailable. Reload to check the saved settings and encryption key.",
          503,
        );
      }
    },
  }));
  const [get, post] = routes;
  if (get && post)
    declarations.set(get.handler, { surface, path, post: post.handler });
  return routes;
}

/** One shared account. Providers with parallel listeners own their collection and use ownerRoutes directly. */
export class OwnerConnection<T, I> {
  private readonly runtime: Runtime;
  private readonly spec: ConnectionSpec<T, I>;
  private readonly store;
  private readonly queue = new SerialQueue();
  private serving: Serving = { status: "off" };
  private leftStopped: (() => void) | undefined;

  constructor(runtime: Runtime, spec: ConnectionSpec<T, I>) {
    this.runtime = runtime;
    if (spec.surface.limit !== 1)
      throw new Error("Single-account connection requires a limit of one");
    this.spec = spec;
    this.store = spec.delegated
      ? runtime.ownerSetting(
          `connection.${spec.surface.id}`,
          z.strictObject({ config: spec.schema, paused: z.boolean() }),
        )
      : undefined;
  }

  private async snapshot(): Promise<OwnerSnapshot<Stored<T>>> {
    const row = (await this.store?.read()) ?? {
      revision: 0,
      value: null,
      history: [],
    };
    return row;
  }

  /** No listeners, cache or subscriptions in a sending worker. */
  async active(): Promise<T | null> {
    try {
      const { value } = await this.snapshot();
      return value && !value.paused && !this.spec.blocked?.(value.config)
        ? value.config
        : null;
    } catch {
      // Undecryptable state disables delivery, not unrelated workers or site builds.
      // The admin route reads the snapshot directly and reports the failure.
      return null;
    }
  }

  ready(): boolean {
    return this.serving.status === "applied";
  }
  /**
   * Called when a change failed and the settings it went back to could not be
   * started either: they are stored, and nothing listens with them.
   */
  onLeftStopped(notify: () => void): void {
    this.leftStopped = notify;
  }
  start(): Promise<void> {
    return this.queue.run(async () => {
      if (this.serving.status !== "off") return;
      this.serving = { status: "unapplied" };
      const row = await this.snapshot();
      await this.apply(row);
    });
  }
  stop(): Promise<void> {
    return this.queue.run(async () => {
      this.serving = { status: "off" };
      await this.spec.listener?.apply(null);
    });
  }
  private async apply(row: OwnerSnapshot<Stored<T>>): Promise<void> {
    const serves = this.serving.status !== "off";
    if (serves) this.serving = { status: "unapplied" };
    await this.spec.listener?.apply(
      row.value && !row.value.paused && !this.spec.blocked?.(row.value.config)
        ? row.value.config
        : null,
    );
    if (serves) this.serving = { status: "applied", revision: row.revision };
  }
  private state({
    value,
    revision,
  }: OwnerSnapshot<Stored<T>>): OwnerConnectionState {
    const { blocked, listener } = this.spec;
    if (!value) return "empty";
    if (blocked?.(value.config)) return "blocked";
    if (value.paused) return "paused";
    if (!listener) return "saved";
    return this.serving.status === "applied" &&
      this.serving.revision === revision &&
      listener.running()
      ? "started"
      : "stopped";
  }
  private async view(
    asked: OwnerSnapshot<Stored<T>>,
    actor: AuthPrincipal,
    verified?: string,
  ): Promise<Response> {
    const { spec, store } = this;
    const status = asked.value
      ? await spec.status?.(asked.value.config)
      : undefined;
    // Asking may have paused it.
    const row = status ? await this.snapshot() : asked;
    const { value, revision } = row;
    const state = this.state(row);
    const blocked = value && spec.blocked?.(value.config);
    const refusal = await spec.refuses?.(actor, value?.config ?? null);
    const { prerequisite } = spec;
    const body: ConnectionView = {
      revision,
      management: !spec.delegated
        ? "operator"
        : !store
          ? "missing-key"
          : refusal && !value
            ? "operator"
            : "owner",
      instances:
        value && state !== "empty"
          ? [
              {
                ...spec.describe(value.config),
                ...(blocked ? { values: {} } : {}),
                id: "primary",
                state,
                ...(status ? { status } : {}),
              },
            ]
          : [],
      prerequisite:
        blocked ??
        refusal ??
        (typeof prerequisite === "function" ? prerequisite() : prerequisite),
      verified,
    };
    return Response.json(body);
  }
  routes(): WebRouteDefinition[] {
    const { spec } = this;
    const refused = (reason: string): Response =>
      Response.json(
        { reason },
        { status: 422, headers: { "Cache-Control": "no-store" } },
      );
    return ownerRoutes(
      this.runtime,
      spec.surface,
      async (actor, request, principal) => {
        const change =
          request.method === "POST"
            ? connectionChangeSchema.safeParse(
                await request.json().catch(() => null),
              )
            : undefined;
        return this.queue.run(async () => {
          const row = await this.snapshot();
          if (!change) return this.view(row, principal);
          if (!change.success) return error("Invalid connection request.", 400);
          if (!this.store || (spec.listener && this.serving.status === "off"))
            return error("This connection cannot be changed here.", 403);
          const input = change.data;
          const conflict = (): Response =>
            error("Connection changed. Reload before editing.", 409);
          if (
            row.revision !== input.revision ||
            input.instanceId !== (row.value ? "primary" : undefined)
          )
            return conflict();
          const state = this.state(row);
          const step =
            "input" in input
              ? state === "paused"
                ? "revise"
                : "save"
              : input.action;
          const to = ownerConnectionMachine.next(state, step);
          if (to === undefined)
            return state === "blocked"
              ? error("Account outside deployment policy.", 403)
              : conflict();
          if ("input" in input || step === "resume") {
            const refusal = await spec.refuses?.(
              principal,
              row.value?.config ?? null,
            );
            if (refusal) return refused(refusal);
          }
          const approved = (config: T): T =>
            spec.approved?.(config, principal) ?? config;
          const paused = to === "paused";
          let next: Stored<T> | null;
          if ("input" in input) {
            const parsed = spec.input.safeParse(input.input);
            if (!parsed.success)
              return error("Check the fields and try again.", 400);
            let config: T;
            try {
              config = spec.schema.parse(
                await spec.prepare(parsed.data, row.value?.config ?? null),
              );
            } catch (cause) {
              if (cause instanceof ConnectionRefusedError)
                return refused(cause.message);
              return error(
                "Could not verify these settings. Check credentials, identity and permissions.",
                422,
              );
            }
            if (spec.blocked?.(config))
              return error("Account outside deployment policy.", 403);
            if (input.action === "test")
              return this.view(row, principal, spec.describe(config).identity);
            next = { config: approved(config), paused };
          } else {
            next =
              to === "empty" || !row.value
                ? null
                : {
                    config: paused
                      ? row.value.config
                      : approved(row.value.config),
                    paused,
                  };
          }
          const saved = await this.store.replace(row.revision, actor, next);
          if (!saved) return conflict();
          try {
            await this.apply(saved);
          } catch {
            // Never resurrect a paused or removed connection. Roll back a failed
            // activation only if this write still owns the latest revision.
            if (next && !next.paused) {
              const restored = await this.store.replace(
                saved.revision,
                actor,
                row.value,
              );
              try {
                if (restored) await this.apply(restored);
              } catch {
                this.leftStopped?.();
              }
            }
            return error(
              "Could not apply the connection. Reload to check the current settings.",
              503,
            );
          }
          return this.view(saved, principal);
        });
      },
    );
  }
}
