import { describe, expect, it } from "bun:test";
import { confirmAsPerson, signInAsPerson } from "../src/person-sign-in";

const HOMESERVER = "http://homeserver:6167";
const PUBLIC = "https://brain.example.com";
const CALLBACK = `${PUBLIC}/_matrix/client/unstable/login/sso/callback/matrix-homeserver`;

interface Seen {
  callbackCookie?: string | null;
  callbackOrigin?: string;
  redirectUrl?: string | null;
  login?: unknown;
}

/**
 * A homeserver that signs people in through the brain the way Tuwunel does:
 * the SSO redirect sends to the brain's authorize page and sets a grant
 * cookie, and the callback, given that cookie, answers with a page whose
 * continue link carries the login token.
 */
function fakeHomeserver(options: { callbackRedirects?: boolean } = {}): {
  fetch: (
    input: string | URL | Request,
    init?: RequestInit,
  ) => Promise<Response>;
  seen: Seen;
} {
  const seen: Seen = {};
  const fetch = async (
    input: string | URL | Request,
    init?: RequestInit,
  ): Promise<Response> => {
    const url = new URL(String(input));
    const headers = new Headers(init?.headers);
    if (
      url.pathname === "/_matrix/client/v3/login/sso/redirect/matrix-homeserver"
    ) {
      seen.redirectUrl = url.searchParams.get("redirectUrl");
      const authorize = new URL(`${PUBLIC}/authorize`);
      authorize.searchParams.set("client_id", "matrix-homeserver");
      authorize.searchParams.set("state", "S1");
      authorize.searchParams.set("redirect_uri", CALLBACK);
      return new Response(null, {
        status: 302,
        headers: {
          location: authorize.toString(),
          "set-cookie":
            "tuwunel_grant_session=state%3DS1; HttpOnly; SameSite=None",
        },
      });
    }
    if (
      url.pathname ===
      "/_matrix/client/unstable/login/sso/callback/matrix-homeserver"
    ) {
      seen.callbackCookie = headers.get("cookie");
      seen.callbackOrigin = url.origin;
      if (
        url.searchParams.get("code") !== "C1" ||
        !seen.callbackCookie?.includes("state%3DS1")
      ) {
        return new Response("bad grant", { status: 400 });
      }
      const confirmed = /^uiaa:(.+)$/.exec(seen.redirectUrl ?? "")?.[1];
      if (confirmed) {
        return new Response(null, {
          status: 302,
          headers: {
            location: `/_matrix/client/v3/auth/m.login.sso/fallback/web?session=${confirmed}`,
          },
        });
      }
      const done = "http://127.0.0.1:9/done?loginToken=LT1";
      return options.callbackRedirects
        ? new Response(null, { status: 302, headers: { location: done } })
        : new Response(
            `<p>Continue sign-in</p><a href="${done}">Continue</a>`,
            {
              headers: { "content-type": "text/html" },
            },
          );
    }
    if (url.pathname === "/_matrix/client/v3/login") {
      seen.login = JSON.parse(String(init?.body));
      return Response.json({
        user_id: "@ada:brain.example.com",
        access_token: "AT1",
        device_id: "DEV1",
      });
    }
    return new Response("not found", { status: 404 });
  };
  return { fetch, seen };
}

/** The brain's side: approve the authorize URL for the person. */
const authorize = async (input: {
  authorizeUrl: string;
  userId: string;
}): Promise<string> => {
  const url = new URL(input.authorizeUrl);
  expect(input.userId).toBe("usr_ada");
  const callback = new URL(url.searchParams.get("redirect_uri") ?? "");
  callback.searchParams.set("code", "C1");
  callback.searchParams.set("state", url.searchParams.get("state") ?? "");
  return callback.toString();
};

describe("signInAsPerson", () => {
  it("signs in through the homeserver's own sign-in, as a device named for the brain", async () => {
    const homeserver = fakeHomeserver();

    const session = await signInAsPerson({
      homeserverUrl: HOMESERVER,
      userId: "usr_ada",
      authorize,
      deviceName: "your brain",
      fetch: homeserver.fetch,
    });

    expect(session).toEqual({
      userId: "@ada:brain.example.com",
      accessToken: "AT1",
      deviceId: "DEV1",
    });
    // The callback goes to the homeserver directly, with the grant cookie.
    expect(homeserver.seen.callbackOrigin).toBe(HOMESERVER);
    expect(homeserver.seen.callbackCookie).toContain("tuwunel_grant_session=");
    expect(homeserver.seen.login).toEqual({
      type: "m.login.token",
      token: "LT1",
      initial_device_display_name: "your brain",
    });
  });

  it("takes the login token from a redirect as well as from the continue page", async () => {
    const homeserver = fakeHomeserver({ callbackRedirects: true });

    const session = await signInAsPerson({
      homeserverUrl: HOMESERVER,
      userId: "usr_ada",
      authorize,
      deviceName: "your brain",
      fetch: homeserver.fetch,
    });

    expect(session.accessToken).toBe("AT1");
  });

  it("fails plainly when the homeserver refuses the callback", async () => {
    const homeserver = fakeHomeserver();
    const wrongCode = async (input: {
      authorizeUrl: string;
      userId: string;
    }): Promise<string> =>
      (await authorize(input)).replace("code=C1", "code=WRONG");

    const outcome = await signInAsPerson({
      homeserverUrl: HOMESERVER,
      userId: "usr_ada",
      authorize: wrongCode,
      deviceName: "your brain",
      fetch: homeserver.fetch,
    }).then(
      () => "resolved",
      (error: unknown) =>
        error instanceof Error ? error.message : String(error),
    );

    expect(outcome).toContain("no login token");
  });
});

describe("confirmAsPerson", () => {
  const confirm = (
    fetch: ReturnType<typeof fakeHomeserver>["fetch"],
    approve = authorize,
  ): Promise<{ session: string }> =>
    confirmAsPerson({
      homeserverUrl: HOMESERVER,
      userId: "usr_ada",
      authorize: approve,
      uiaSession: "U1",
      fetch,
    });

  it("answers what the homeserver asks about through the same sign-in, without a new device", async () => {
    const homeserver = fakeHomeserver();
    expect(await confirm(homeserver.fetch)).toEqual({ session: "U1" });
    expect(homeserver.seen.redirectUrl).toBe("uiaa:U1");
    expect(homeserver.seen.callbackCookie).toContain("tuwunel_grant_session=");
    expect(homeserver.seen.login).toBeUndefined();
  });

  it("fails when the homeserver does not take it", async () => {
    const homeserver = fakeHomeserver();
    const refused = confirm(homeserver.fetch, async (input) =>
      (await authorize(input)).replace("code=C1", "code=WRONG"),
    );
    await expect(refused).rejects.toThrow("did not take the confirmation");
  });
});
