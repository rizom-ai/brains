import { z } from "@brains/utils/zod";
import { HOMESERVER_CLIENT_ID } from "./homeserver-config";
import type { MatrixFetch } from "./bot-account";

/** Where the homeserver is told to send the login token; never visited. */
const TOKEN_LANDING = "http://127.0.0.1:9/brain-sign-in";
/** The page that says a confirmation is done. */
const CONFIRMED_PATH = "/auth/m.login.sso/fallback/web";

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

interface AsPersonOptions {
  /** Where the brain reaches its homeserver, inside the deploy. */
  homeserverUrl: string;
  /** The brain's id for the person. */
  userId: string;
  /** The brain's approval: an authorize URL in, the callback with a code out. */
  authorize: (input: {
    authorizeUrl: string;
    userId: string;
  }) => Promise<string>;
  fetch?: MatrixFetch;
}

export interface SignInAsPersonOptions extends AsPersonOptions {
  /** The name the new device carries in the person's device list. */
  deviceName: string;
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
  const answer = await approveAsPerson(options, TOKEN_LANDING);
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

/**
 * Confirm as the person what the homeserver asks about before it does it,
 * such as replacing their account's keys. It is asked and answered the way a
 * sign-in is. The session then goes along with the request that was refused.
 */
export async function confirmAsPerson(
  options: AsPersonOptions & { uiaSession: string },
): Promise<{ session: string }> {
  const { uiaSession: session } = options;
  const answer = await approveAsPerson(options, `uiaa:${session}`);
  const landing = answer.headers.get("location") ?? "";
  if (!landing.includes(CONFIRMED_PATH) || !landing.includes(session)) {
    throw new Error(
      `The homeserver did not take the confirmation: ${answer.status}`,
    );
  }
  return { session };
}

/** Go through the homeserver's sign-in; resolves with what it ends in. */
async function approveAsPerson(
  options: AsPersonOptions,
  redirectUrl: string,
): Promise<Response> {
  const fetchFn = options.fetch ?? fetch;
  const base = options.homeserverUrl.replace(/\/+$/, "");
  const redirect = await fetchFn(
    `${base}/_matrix/client/v3/login/sso/redirect/${HOMESERVER_CLIENT_ID}?redirectUrl=${encodeURIComponent(redirectUrl)}`,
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
  return fetchFn(`${base}${callback.pathname}${callback.search}`, {
    redirect: "manual",
    headers: grant ? { cookie: grant } : {},
  });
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
