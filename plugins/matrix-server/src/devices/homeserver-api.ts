import { z } from "@brains/utils/zod";

/** The longest a request may take, beyond what it asked the server to wait. */
const REQUEST_LIMIT_MS = 60_000;

const errorSchema = z.object({
  errcode: z.string().optional().catch(undefined),
});

/** The homeserver refused a request. Carries nothing the request held. */
export class HomeserverError extends Error {
  readonly status: number;
  readonly code: string | undefined;

  constructor(method: string, status: number, code: string | undefined) {
    super(
      `The homeserver refused a ${method} request: ${status} ${code ?? ""}`,
    );
    this.status = status;
    this.code = code;
  }

  /** The device was signed out, or removed. */
  get signedOut(): boolean {
    return this.status === 401 && this.code === "M_UNKNOWN_TOKEN";
  }
}

export interface HomeserverApiOptions {
  homeserverUrl: string;
  accessToken: string;
}

type Query = Record<string, string | undefined>;

/** Requests on a person's Matrix account, as the brain's device there. */
export class HomeserverApi {
  private readonly base: string;
  private readonly accessToken: string;

  constructor(options: HomeserverApiOptions) {
    this.base = `${options.homeserverUrl.replace(/\/+$/, "")}/_matrix/client/v3`;
    this.accessToken = options.accessToken;
  }

  /** `path` holds its parts unescaped: ["rooms", roomId, "messages"]. */
  async request(
    method: "GET" | "POST" | "PUT",
    path: readonly string[],
    options: {
      query?: Query | undefined;
      /** An object, or JSON the crypto library made. */
      body?: unknown;
      signal?: AbortSignal;
      limitMs?: number;
    } = {},
  ): Promise<unknown> {
    const query = new URLSearchParams(
      Object.entries(options.query ?? {}).flatMap(([name, value]) =>
        value === undefined ? [] : [[name, value]],
      ),
    );
    const { body, signal } = options;
    const limit = AbortSignal.timeout(options.limitMs ?? REQUEST_LIMIT_MS);
    const response = await fetch(
      `${this.base}/${path.map(encodeURIComponent).join("/")}?${query}`,
      {
        method,
        signal: signal ? AbortSignal.any([signal, limit]) : limit,
        headers: {
          authorization: `Bearer ${this.accessToken}`,
          "content-type": "application/json",
        },
        ...(body === undefined
          ? {}
          : { body: typeof body === "string" ? body : JSON.stringify(body) }),
      },
    );
    const answer: unknown = await response.json().catch(() => undefined);
    if (response.ok) return answer;
    const { errcode } = errorSchema.catch({}).parse(answer);
    throw new HomeserverError(method, response.status, errcode);
  }

  /** As a GET, but undefined for what does not exist. */
  async find(path: readonly string[], query: Query = {}): Promise<unknown> {
    try {
      return await this.request("GET", path, { query });
    } catch (error) {
      if (error instanceof HomeserverError && error.status === 404) {
        return undefined;
      }
      throw error;
    }
  }
}
