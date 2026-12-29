import {
  requireSameOriginJson,
  requireSameOriginRequest,
  type WebRouteDefinition,
} from "@brains/sdk/internal/interface-runtime";
import {
  requireAdminCapability,
  requireTrustedCapability,
} from "./editor-access";
import type { StudioRequestAccess } from "./editor-contracts";

/** Who may call a Studio API route, and where its request must come from. */
export interface RouteGuard {
  /** `active`: any active session; `trusted`: not Public; `admin`: Admin only. */
  level: "active" | "trusted" | "admin";
  /** A write must come from Studio's own origin, with a JSON body or any body. */
  sameOrigin?: "json" | "request";
  /** The largest body it takes, where that is more than the host's default. */
  maxBodyBytes?: number;
}

export type RequireAccess = (
  request: Request,
) => Promise<StudioRequestAccess | Response>;

export type GuardedHandler = (
  request: Request,
  access: StudioRequestAccess,
) => Promise<Response> | Response;

export type ApiRoute = (
  method: NonNullable<WebRouteDefinition["method"]>,
  suffix: string,
  guard: RouteGuard,
  handler: GuardedHandler,
) => WebRouteDefinition;

/**
 * The checks every Studio API route runs before its handler, in order: an
 * active session (401), the route's capability floor (403), then the
 * request's origin (403).
 */
export function studioRouteGuards(
  requireAccess: RequireAccess,
  apiPath: (suffix: string) => string,
): { api: ApiRoute; requireTrustedAccess: RequireAccess } {
  const requireTrustedAccess: RequireAccess = async (request) => {
    const access = await requireAccess(request);
    if (access instanceof Response) return access;
    return requireTrustedCapability(access) ?? access;
  };
  const sameOrigin = (
    request: Request,
    rule: RouteGuard["sameOrigin"],
  ): Response | undefined =>
    rule === "json"
      ? requireSameOriginJson(request)
      : rule === "request"
        ? requireSameOriginRequest(request)
        : undefined;
  const guarded =
    (guard: RouteGuard, handler: GuardedHandler) =>
    async (request: Request): Promise<Response> => {
      const access = await (
        guard.level === "trusted" ? requireTrustedAccess : requireAccess
      )(request);
      if (access instanceof Response) return access;
      const denied =
        (guard.level === "admin" ? requireAdminCapability(access) : null) ??
        sameOrigin(request, guard.sameOrigin);
      return denied ?? handler(request, access);
    };
  const api: ApiRoute = (method, suffix, guard, handler) => ({
    path: apiPath(suffix),
    method,
    public: true,
    ...(guard.maxBodyBytes ? { maxBodyBytes: guard.maxBodyBytes } : {}),
    handler: guarded(guard, handler),
  });
  return { api, requireTrustedAccess };
}
