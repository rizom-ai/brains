import {
  connectionPath,
  connectionViewSchema,
  connectionChangeSchema,
  type ConnectionDetails,
  type ConnectionId,
  type ConnectionView,
} from "@brains/contracts/owner-connection";
import { z } from "@brains/utils/zod";
import { SerialQueue } from "@brains/utils/serial-queue";
import type { AuthBackend } from "../contracts/auth";
import {
  isLoopbackIssuer,
  issuerFromRequest,
  requireSameOriginJson,
} from "../http/same-origin";
import type { WebRouteDefinition } from "../types/web-routes";
import type { OpenOwnerSetting, OwnerSnapshot } from "./owner-setting";

interface Runtime {
  ownerSetting: OpenOwnerSetting;
  auth(): AuthBackend | undefined;
}
interface ConnectionSpec<T, I> {
  id: ConnectionId;
  delegated: boolean;
  /** Supplied by the operator, never a credential or a browser-defined destination. */
  prerequisite?: string | undefined;
  schema: z.ZodType<T>;
  input: z.ZodType<I>;
  prepare(input: I, saved: T | null): Promise<T>;
  describe(value: T): ConnectionDetails;
  /** Only listeners have an in-process lifecycle. Delivery reads durable state on every use. */
  listener?: { apply(value: T | null): Promise<void>; running(): boolean };
  initial?: T;
}
interface Stored<T> {
  config: T;
  paused: boolean;
}

function error(message: string, status: number): Response {
  return Response.json(
    { error: message },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

/** The only mutation surface for shared credentials is an authenticated browser.
 * Keep validation, transport errors and request bodies out of responses and logs. */
export function ownerRoutes(
  runtime: Pick<Runtime, "auth">,
  path: string,
  handle: (userId: string, request: Request) => Promise<Response>,
): WebRouteDefinition[] {
  return (["GET", "POST"] as const).map((method) => ({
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
        return await handle(principal.userId, request);
      } catch {
        // The outcome may be ambiguous after a provider, storage or activation failure.
        return error(
          "Connection unavailable. Reload to check the saved settings and encryption key.",
          503,
        );
      }
    },
  }));
}

export class OwnerConnection<T, I> {
  private readonly runtime: Runtime;
  private readonly spec: ConnectionSpec<T, I>;
  private readonly store;
  private readonly queue = new SerialQueue();
  private serving = false;
  private applied: number | undefined;

  constructor(runtime: Runtime, spec: ConnectionSpec<T, I>) {
    this.runtime = runtime;
    this.spec = spec;
    this.store = spec.delegated
      ? runtime.ownerSetting(
          `connection.${spec.id}`,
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
    if (!row.revision && this.spec.initial !== undefined && this.store)
      return { ...row, value: { config: this.spec.initial, paused: false } };
    return row;
  }

  /** No listeners, cache or subscriptions in a sending worker. */
  async active(): Promise<T | null> {
    try {
      const { value } = await this.snapshot();
      return value && !value.paused ? value.config : null;
    } catch {
      // Undecryptable state disables delivery, not unrelated workers or site builds.
      // The admin route reads the snapshot directly and reports the failure.
      return null;
    }
  }

  ready(): boolean {
    return this.serving && this.applied !== undefined;
  }
  start(): Promise<void> {
    return this.queue.run(async () => {
      if (this.serving) return;
      this.serving = true;
      const row = await this.snapshot();
      await this.apply(row);
    });
  }
  stop(): Promise<void> {
    return this.queue.run(async () => {
      this.serving = false;
      this.applied = undefined;
      await this.spec.listener?.apply(null);
    });
  }
  private async apply(row: OwnerSnapshot<Stored<T>>): Promise<void> {
    this.applied = undefined;
    await this.spec.listener?.apply(
      row.value && !row.value.paused ? row.value.config : null,
    );
    this.applied = row.revision;
  }
  private view(row: OwnerSnapshot<Stored<T>>, verified?: string): Response {
    const { spec, store } = this;
    const { value, revision } = row;
    const body: ConnectionView = {
      revision,
      management: !spec.delegated
        ? "operator"
        : !store
          ? "missing-key"
          : "owner",
      details: value ? spec.describe(value.config) : null,
      state: !value
        ? "empty"
        : value.paused
          ? "paused"
          : !spec.listener
            ? "saved"
            : this.applied === revision && spec.listener.running()
              ? "started"
              : "stopped",
      prerequisite: spec.prerequisite,
      verified,
    };
    return Response.json(connectionViewSchema.parse(body), {
      headers: { "Cache-Control": "no-store" },
    });
  }
  routes(): WebRouteDefinition[] {
    const { spec } = this;
    const routes = ownerRoutes(
      this.runtime,
      connectionPath(spec.id),
      async (actor, request) => {
        const change =
          request.method === "POST"
            ? connectionChangeSchema.safeParse(
                await request.json().catch(() => null),
              )
            : undefined;
        return this.queue.run(async () => {
          const row = await this.snapshot();
          if (!change) return this.view(row);
          if (!change.success) return error("Invalid connection request.", 400);
          if (!this.store || (spec.listener && !this.serving))
            return error("This connection cannot be changed here.", 403);
          const input = change.data;
          const conflict = (): Response =>
            error("Connection changed. Reload before editing.", 409);
          if (row.revision !== input.revision) return conflict();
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
            } catch {
              return error(
                "Could not verify these settings. Check credentials, identity and permissions.",
                422,
              );
            }
            if (input.action === "test")
              return this.view(row, spec.describe(config).identity);
            next = { config, paused: row.value?.paused ?? false };
          } else {
            if (
              !row.value ||
              (spec.initial !== undefined && input.action === "disconnect")
            )
              return conflict();
            next =
              input.action === "disconnect"
                ? null
                : { ...row.value, paused: input.action === "pause" };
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
              if (restored) await this.apply(restored);
            }
            return error(
              "Could not apply the connection. Reload to check the current settings.",
              503,
            );
          }
          return this.view(saved);
        });
      },
    );
    return routes.map((route) =>
      route.method === "GET"
        ? { ...route, role: `connection-${spec.id}` as const }
        : route,
    );
  }
}
