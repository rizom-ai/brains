import {
  automationPolicySchema,
  capabilityChangeSchema,
  capabilityPath,
  capabilityViewSchema,
  type AutomationPolicy,
  type CapabilityId,
  type CapabilityView,
} from "@brains/contracts/owner-capability";
import type { ServiceRuntime } from "../service/service-runtime";
import type { WebRouteDefinition } from "../types/web-routes";
import { ownerRoutes } from "./owner-connection";
import { hasOwnerSetting } from "./owner-setting";

interface Options {
  id: CapabilityId;
  /** Absence retains deployment authority, including when the Brain has an older saved switch. */
  policy: AutomationPolicy | undefined;
  scope: string;
  allowed?: boolean;
  prerequisite?: string | undefined;
}
export interface OwnerCapability {
  enabled(): Promise<boolean>;
  routes(): WebRouteDefinition[];
}

/** Admission at both ends of the queue; no process-local cache or plugin unloading. */
export function ownerCapability(
  runtime: Pick<ServiceRuntime, "ownerSetting" | "auth" | "classRuntimeState">,
  options: Options,
): OwnerCapability {
  const { policy, id, scope, prerequisite, allowed = true } = options;
  const key = `capability.${id}`;
  const store =
    policy && allowed
      ? runtime.ownerSetting(key, automationPolicySchema)
      : undefined;
  async function view(): Promise<CapabilityView> {
    const management =
      !policy || !allowed ? "operator" : !store ? "missing-key" : "owner";
    // With no key a fresh Brain still follows the operator's initial policy.
    // Never resume a previously paused operation just because the key was lost.
    const unknown =
      management === "missing-key" &&
      (await hasOwnerSetting(runtime.classRuntimeState, key));
    const saved = await store?.read();
    return {
      management,
      revision: saved?.revision ?? 0,
      enabled:
        allowed &&
        !unknown &&
        !prerequisite &&
        (saved?.value ?? policy) !== "paused",
      scope,
      prerequisite,
    };
  }
  return {
    enabled: async (): Promise<boolean> => {
      if (!policy || !allowed || prerequisite) return allowed && !prerequisite;
      try {
        return (await view()).enabled;
      } catch {
        // Undecryptable or unreadable settings suspend AI work without stopping other services.
        return false;
      }
    },
    routes: (): WebRouteDefinition[] => {
      if (!policy) return [];
      const path = capabilityPath(id);
      return ownerRoutes(runtime, path, async (actor, request) => {
        const headers = { "Cache-Control": "no-store" };
        const fail = (status: number): Response =>
          Response.json(
            { error: "Capability change refused." },
            { status, headers },
          );
        if (request.method === "POST") {
          if (!store) return fail(403);
          const change = capabilityChangeSchema.safeParse(
            await request.json().catch(() => null),
          );
          if (!change.success) return fail(400);
          const { action, revision } = change.data;
          if (action === "enable" && prerequisite) return fail(422);
          if (
            !(await store.replace(
              revision,
              actor,
              action === "pause" ? "paused" : "enabled",
            ))
          )
            return fail(409);
        }
        return Response.json(capabilityViewSchema.parse(await view()), {
          headers,
        });
      }).map((route) =>
        route.method === "GET"
          ? { ...route, role: `capability-${id}` as const }
          : route,
      );
    },
  };
}
