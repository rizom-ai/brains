import type { FetchLike } from "@brains/utils/fetch-like";
import { ApiError, apiErrorPayload } from "./api-errors";

/** Resolve an API path under the Studio mount the server rendered. */
export function studioApiPath(suffix: string, routePath: string): string {
  const base = routePath === "/" ? "" : routePath.replace(/\/+$/, "");
  return `${base}/api/${suffix.replace(/^\/+/, "")}`;
}

/**
 * What the client needs at runtime that is not a route: the Studio mount it
 * was served under, and the transport its requests go through. Production
 * leaves fetch unset and the client uses the global; a test hands in a fake
 * and reads the requests off it instead of reassigning globalThis.fetch.
 */
export interface StudioApiDeps {
  basePath: string;
  fetch?: FetchLike | undefined;
}

const globalFetch: FetchLike = (input, init) => fetch(input, init);

/** What a JSON write may set besides its body and headers. */
export type JsonWriteOptions = Omit<RequestInit, "body" | "headers">;

/**
 * A write with a JSON body, POST unless named. The server's same-origin
 * check refuses a write without the JSON content type, so it is set here,
 * never per call.
 */
export function jsonWrite(
  body: unknown,
  init: JsonWriteOptions = {},
): RequestInit {
  return {
    method: "POST",
    ...init,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}

/**
 * How the Studio client talks to its server: the mount its paths resolve
 * under, the transport, JSON writes and the API's errors. The clients of the
 * Studio API share one.
 */
export class StudioRequests {
  readonly basePath: string;
  readonly fetch: FetchLike;

  constructor(deps: StudioApiDeps) {
    this.basePath = deps.basePath;
    this.fetch = deps.fetch ?? globalFetch;
  }

  path(suffix: string): string {
    return studioApiPath(suffix, this.basePath);
  }

  /** A successful response; a failed one throws the API's error. */
  async request(path: string, init?: RequestInit): Promise<Response> {
    const response = await this.fetch(path, init);
    if (response.ok) return response;
    const details = apiErrorPayload(
      await response.json().catch(() => undefined),
    );
    throw new ApiError(
      response.status,
      details.error ?? response.statusText,
      details.issues,
      {
        code: details.code,
        acknowledgement: details.acknowledgement,
        conflictId: details.conflictId,
        retryAfterMs: response.headers.has("Retry-After")
          ? Number(response.headers.get("Retry-After")) * 1000
          : undefined,
      },
    );
  }

  async requestJson<T>(path: string, init?: RequestInit): Promise<T> {
    const response = await this.request(path, init);
    return response.json().catch(() => undefined);
  }

  /** A JSON write to the Studio API; a refusal throws the API's error. */
  async sendJson<T>(
    path: string,
    body: unknown,
    init: JsonWriteOptions = {},
  ): Promise<T> {
    return this.requestJson<T>(path, jsonWrite(body, init));
  }

  /**
   * A JSON write whose response the caller reads itself: an owner or
   * console endpoint with its own refusals, outside the Studio API's errors.
   */
  postJson(
    path: string,
    body: unknown,
    init: JsonWriteOptions = {},
  ): Promise<Response> {
    return this.fetch(path, jsonWrite(body, init));
  }
}
