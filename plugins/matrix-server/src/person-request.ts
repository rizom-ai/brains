import type { MatrixFetch } from "./bot-account";
import type { BotSession } from "./bot-session";
import type { PersonSession } from "./person-sign-in";

/**
 * JSON requests on a person's Matrix account, with the session the brain's
 * device already has there.
 */
export function personRequest(options: {
  homeserverUrl: string;
  session: Pick<PersonSession, "accessToken">;
  fetch: MatrixFetch;
}): BotSession["request"] {
  const base = `${options.homeserverUrl.replace(/\/+$/, "")}/_matrix/client/v3`;
  return async (method, path, body, allowedStatuses = []): Promise<unknown> => {
    const response = await options.fetch(`${base}${path}`, {
      method,
      headers: {
        authorization: `Bearer ${options.session.accessToken}`,
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    if (allowedStatuses.includes(response.status)) return undefined;
    if (!response.ok) {
      throw new Error(`Matrix ${method} ${path} failed: ${response.status}`);
    }
    return response.json();
  };
}
