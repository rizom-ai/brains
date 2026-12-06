import { z } from "@brains/utils/zod";
import { HOMESERVER_CLIENT_ID } from "./homeserver-config";
import type { MatrixFetch } from "./bot-account";

/** Where the homeserver is told to send the login token; never visited. */
const TOKEN_LANDING = "http://127.0.0.1:9/brain-sign-in";

const loginSchema = z.object({
  user_id: z.string().min(1),
  access_token: z.string().min(1),
  device_id: z.string().min(1),
});

export interface PersonSession {
  /** The person's full Matrix user id. */
  userId: string;
  accessToken: string;
  deviceId: string;
}

export interface SignInAsPersonOptions {
  /** Where the brain reaches its homeserver, inside the deploy. */
  homeserverUrl: string;
  /** The brain's id for the person. */
  userId: string;
  /** The brain's approval: an authorize URL in, the callback with a code out. */
  authorize: (input: {
    authorizeUrl: string;
    userId: string;
  }) => Promise<string>;
  /** The name the new device carries in the person's device list. */
  deviceName: string;
  fetch?: MatrixFetch;
}

/**
 * Sign the person in to the brain's homeserver as a device of their own,
 * through the same sign-in their Matrix app uses: the homeserver sends to
 * the brain's authorize page, the brain approves for the person, and the
 * homeserver hands back a login token. Going through this sign-in, rather
 * than registering the account, keeps it the one their app signs in to.
 */
export async function signInAsPerson(
  options: SignInAsPersonOptions,
): Promise<PersonSession> {
  const fetchFn = options.fetch ?? fetch;
  const base = options.homeserverUrl.replace(/\/+$/, "");

  const redirect = await fetchFn(
    `${base}/_matrix/client/v3/login/sso/redirect/${HOMESERVER_CLIENT_ID}?redirectUrl=${encodeURIComponent(TOKEN_LANDING)}`,
    { redirect: "manual" },
  );
  const authorizeUrl = redirect.headers.get("location");
  if (!authorizeUrl) {
    throw new Error(
      `The homeserver did not start a sign-in: ${redirect.status}`,
    );
  }
  // The homeserver ties its callback to the sign-in it started by a cookie.
  const grant = grantCookie(redirect.headers);

  const callback = new URL(
    await options.authorize({ authorizeUrl, userId: options.userId }),
  );
  const answer = await fetchFn(
    `${base}${callback.pathname}${callback.search}`,
    {
      redirect: "manual",
      headers: grant ? { cookie: grant } : {},
    },
  );
  const loginToken =
    tokenIn(answer.headers.get("location")) ?? tokenIn(await answer.text());
  if (!loginToken) {
    throw new Error(`The homeserver returned no login token: ${answer.status}`);
  }

  const login = await fetchFn(`${base}/_matrix/client/v3/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      type: "m.login.token",
      token: loginToken,
      initial_device_display_name: options.deviceName,
    }),
  });
  const session = loginSchema.parse(await login.json());
  return {
    userId: session.user_id,
    accessToken: session.access_token,
    deviceId: session.device_id,
  };
}

/** The cookies a response set, as a request's cookie header. */
function grantCookie(headers: Headers): string | undefined {
  const cookies = headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0]?.trim())
    .filter((cookie): cookie is string => Boolean(cookie));
  return cookies.length > 0 ? cookies.join("; ") : undefined;
}

function tokenIn(text: string | null): string | undefined {
  if (!text) return undefined;
  const match = /[?&]loginToken=([^&"'\s<>]+)/.exec(text);
  return match?.[1] ? decodeURIComponent(match[1]) : undefined;
}
