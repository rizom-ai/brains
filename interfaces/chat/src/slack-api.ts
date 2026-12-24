import type { FetchLike } from "@brains/utils/fetch-like";
import { z } from "@brains/utils/zod";

const API = "https://slack.com/api/";
const TRIES = 4;
/** The longest to wait where Slack asks to slow down. */
const SLOW_DOWN_CAP_MS = 5_000;

const answerSchema = z.looseObject({
  ok: z.boolean(),
  error: z.string().optional(),
});

/** Slack said no; `code` is its own word for why. */
export class SlackError extends Error {
  readonly code: string;
  constructor(method: string, code: string) {
    super(`Slack refused ${method} (${code})`);
    this.code = code;
  }
}
export const isSlackError = (error: unknown, ...codes: string[]): boolean =>
  error instanceof SlackError && codes.includes(error.code);

/** What may be different a moment later, or once an admin saw to it. */
const PASSING = [
  "ratelimited",
  "rate_limited",
  "internal_error",
  "fatal_error",
  "service_unavailable",
  "request_timeout",
  "unknown_error",
  "invalid_auth",
  "not_authed",
  "account_inactive",
  "token_revoked",
  "token_expired",
  "org_login_required",
  "ekm_access_denied",
  "team_added_to_org",
  "missing_scope",
];
/** Whether Slack will not do what it is asked, however often. */
export const isRefusedBySlack = (error: unknown): boolean =>
  error instanceof SlackError &&
  !error.code.startsWith("http_") &&
  !PASSING.includes(error.code);

export interface SlackApiDeps {
  fetch: FetchLike;
  wait(ms: number): Promise<void>;
}
type Values = Record<string, string | number | boolean | undefined>;

/** Slack's web API, as one app's bot. */
export class SlackApi {
  private readonly deps: SlackApiDeps;
  constructor(deps: SlackApiDeps) {
    this.deps = deps;
  }

  async call(token: string, method: string, values: Values): Promise<unknown> {
    return (await this.ask(token, method, values)).body;
  }

  /** What the app may do in the workspace; unknown where Slack does not say. */
  async scopes(token: string): Promise<Set<string> | undefined> {
    const { headers } = await this.ask(token, "auth.test", {});
    const scopes = headers.get("x-oauth-scopes");
    return scopes === null
      ? undefined
      : new Set(scopes.split(",").map((scope) => scope.trim()));
  }

  private async ask(
    token: string,
    method: string,
    values: Values,
    triesLeft = TRIES,
  ): Promise<{ body: unknown; headers: Headers }> {
    const form = new URLSearchParams(
      Object.entries(values).flatMap(([key, value]) =>
        value === undefined ? [] : [[key, String(value)]],
      ),
    );
    const response = await this.deps.fetch(`${API}${method}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: form,
      redirect: "error",
    });
    if (response.status === 429 && triesLeft > 1) {
      const asked = Number(response.headers.get("retry-after") ?? 1) * 1000;
      await this.deps.wait(Math.min(asked || 1000, SLOW_DOWN_CAP_MS));
      return this.ask(token, method, values, triesLeft - 1);
    }
    if (!response.ok) throw new SlackError(method, `http_${response.status}`);
    const body = answerSchema.parse(await response.json());
    if (!body.ok) throw new SlackError(method, body.error ?? "unknown_error");
    return { body, headers: response.headers };
  }
}
