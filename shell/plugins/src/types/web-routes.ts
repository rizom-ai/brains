import type { WebRouteRole } from "@brains/contracts";

/**
 * The methods a handler route may declare. HEAD and the WebDAV methods
 * (RFC 4918) are here for a route that speaks WebDAV; tool routes and the
 * public route contract keep their own, shorter lists.
 */
export const WebRouteMethods = [
  "GET",
  "HEAD",
  "POST",
  "PUT",
  "DELETE",
  "OPTIONS",
  "PROPFIND",
  "PROPPATCH",
  "MKCOL",
  "COPY",
  "MOVE",
  "LOCK",
  "UNLOCK",
] as const;
export type WebRouteMethod = (typeof WebRouteMethods)[number];

/** Host-supplied transport metadata. */
export interface WebRouteTransportContext {
  /** The socket peer. Never derived from HTTP or forwarding headers; behind
   * the brain's proxy it is the proxy. */
  readonly remoteAddress?: string;
  /** The visitor's own address: the peer, or, behind the brain's own proxy
   * (a private peer), the address that proxy forwards. Use it to tell
   * visitors apart, never to trust one. */
  readonly visitorAddress?: string;
}

export type WebRouteHandler = (
  request: Request,
  transport?: WebRouteTransportContext,
) => Response | Promise<Response>;

export type WebRouteMatch = "exact" | "prefix" | "claim";

export interface WebRouteDefinition {
  /** Absolute mounted path (e.g. "/studio" or "/studio-config") */
  path: string;
  /**
   * Match only `path` (default), its descendants on a segment boundary
   * (`prefix`), or whatever `claims` says per request (`claim`): asked only
   * when no exact or prefix route matches, before the site's static pages,
   * so a plugin serves paths it learns after the routes are fixed. `path`
   * then only names the route.
   */
  match?: WebRouteMatch;
  /** For a `claim` route: whether it serves this request path right now. */
  claims?: (path: string) => boolean;
  /** HTTP method */
  method?: WebRouteMethod;
  /** Allow unauthenticated access */
  public?: boolean;
  /** Also serve on the preview host. Reachability only; admission checks still apply. */
  preview?: boolean;
  /**
   * The largest request body this route takes, in bytes. The host refuses a
   * larger one with 413. Declare it only where a request needs more than the
   * host's default of 1 MB: a file, a whole document.
   */
  maxBodyBytes?: number;
  /** The well-known route this is, for other plugins to find it by. */
  role?: WebRouteRole;
  /** Request handler */
  handler: WebRouteHandler;
}

/** The element in a generated site page that a route fills: `<div data-site-slot="name"></div>`. */
export const SITE_SLOT_ATTRIBUTE = "data-site-slot";

/** A route's markup for the slot of the same name in its generated site page. */
export interface SitePageSlot {
  name: string;
  html: string;
}

/**
 * An admitted public page whose presentation belongs to the installed site.
 * The host may use its generated page at the same path; this response is the
 * fallback for apps without that site page. Denials and redirects never delegate.
 * APIs and authenticated pages use ordinary Responses, not this opt-in.
 *
 * With a slot, the route renders per request inside the site's page: the host
 * fills the page's slot with the markup, whatever the method or status, and
 * falls back to this response where the page or its slot is missing.
 */
export class SitePageResponse extends Response {
  public readonly slot: SitePageSlot | undefined;

  constructor(
    body?: BodyInit | null,
    init: ResponseInit & { slot?: SitePageSlot } = {},
  ) {
    const { slot, ...responseInit } = init;
    super(body, responseInit);
    this.slot = slot;
  }
}

export interface JsonResponseInit {
  status?: number;
  headers?: Record<string, string>;
}

/**
 * Build a JSON Response for a web route handler.
 */
export function jsonResponse(
  payload: unknown,
  init: JsonResponseInit = {},
): Response {
  return new Response(JSON.stringify(payload), {
    status: init.status ?? 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...init.headers,
    },
  });
}

export interface RegisteredWebRoute {
  /** The plugin that registered this route */
  pluginId: string;
  /** The mounted path */
  fullPath: string;
  /** The original route definition */
  definition: WebRouteDefinition;
}

/** The route claiming `role`, the shortest path when several do. */
export function findRouteByRole<
  T extends Pick<RegisteredWebRoute, "fullPath" | "definition">,
>(routes: readonly T[], role: WebRouteRole): T | undefined {
  return routes
    .filter((route) => route.definition.role === role)
    .sort((left, right) => left.fullPath.length - right.fullPath.length)[0];
}
