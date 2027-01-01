import { describe, expect, it } from "bun:test";
import { ensureBotAccount } from "../src/bot-account";
import { z } from "@brains/utils/zod";
import {
  forwardingRoutes,
  forwardToHomeserver,
  wellKnownRoutes,
} from "../src/routes";
import { renderHomeserverConfig } from "../src/homeserver-config";

const HOMESERVER = "http://homeserver.internal:8008";

type Fetch = (
  input: string | URL | Request,
  init?: RequestInit,
) => Promise<Response>;

/** A homeserver that knows the bot only after it registers with the token. */
function fakeHomeserver(token = "registration-token"): {
  fetch: Fetch;
  registrations: Array<Record<string, unknown>>;
} {
  const registrations: Array<Record<string, unknown>> = [];
  let registered = false;
  const fetch: Fetch = async (input, init) => {
    const url = new URL(typeof input === "string" ? input : input.toString());
    const body: Record<string, unknown> =
      typeof init?.body === "string" ? JSON.parse(init.body) : {};
    if (url.pathname === "/_matrix/client/v3/login") {
      return registered && body["password"] === "bot-password"
        ? Response.json({
            access_token: "token",
            user_id: "@_brain:brain.example.com",
          })
        : Response.json({ errcode: "M_FORBIDDEN" }, { status: 403 });
    }
    if (url.pathname === "/_matrix/client/v3/register") {
      registrations.push(body);
      const auth = body["auth"];
      const given =
        typeof auth === "object" && auth !== null && "token" in auth
          ? auth.token
          : undefined;
      if (given === undefined) {
        return Response.json(
          {
            flows: [{ stages: ["m.login.registration_token"] }],
            session: "s1",
          },
          { status: 401 },
        );
      }
      if (given !== token) {
        return Response.json(
          { errcode: "M_FORBIDDEN", error: "Invalid registration token." },
          { status: 401 },
        );
      }
      registered = true;
      return Response.json({ user_id: "@_brain:brain.example.com" });
    }
    return Response.json({ errcode: "M_UNRECOGNIZED" }, { status: 404 });
  };
  return { fetch, registrations };
}

const BOT = {
  homeserverUrl: HOMESERVER,
  userId: "@_brain:brain.example.com",
  password: "bot-password",
  registrationToken: "registration-token",
};

describe("the bot account", () => {
  it("registers the bot with the registration token on first start", async () => {
    const server = fakeHomeserver();

    expect(await ensureBotAccount({ ...BOT, fetch: server.fetch })).toBe(
      "registered",
    );
    expect(server.registrations.at(-1)).toEqual({
      username: "_brain",
      password: "bot-password",
      inhibit_login: true,
      auth: {
        type: "m.login.registration_token",
        token: "registration-token",
        session: "s1",
      },
    });
  });

  it("only logs in on later starts", async () => {
    const server = fakeHomeserver();
    await ensureBotAccount({ ...BOT, fetch: server.fetch });
    const registrations = server.registrations.length;

    expect(await ensureBotAccount({ ...BOT, fetch: server.fetch })).toBe(
      "exists",
    );
    expect(server.registrations).toHaveLength(registrations);
  });

  it("fails with the homeserver's reason when the token is refused", async () => {
    const server = fakeHomeserver("another-token");

    await expect(
      ensureBotAccount({ ...BOT, fetch: server.fetch }),
    ).rejects.toThrow("M_FORBIDDEN");
  });
});

describe("the homeserver's configuration", () => {
  it("names the server, closes registration behind the token, and signs people in with the brain", () => {
    const config = renderHomeserverConfig({
      serverName: "brain.example.com",
      publicBaseUrl: "https://brain.example.com",
      registrationToken: "registration-token",
      oidcClientSecret: "client-secret",
      databasePath: "/var/lib/tuwunel",
      backupPath: "/var/lib/tuwunel/backup",
      port: 8008,
    });

    expect(config).toBe(`[global]
server_name = "brain.example.com"
database_path = "/var/lib/tuwunel"
address = ["0.0.0.0"]
port = 8008
allow_registration = true
registration_token = "registration-token"

[global.well_known]
client = "https://brain.example.com"
server = "brain.example.com:443"

[global.database.backup]
path = "/var/lib/tuwunel/backup"

[global.admin]
signal_execute = ["server backup-database"]

[global.rate_limiting.login.account]
burst_count = 20
per_second = 0.05

[global.registration]
displayname_suffix = ""
grant_admin_to_first_user = false

[[global.identity_provider]]
brand = "brain"
name = "your brain"
client_id = "matrix-homeserver"
client_secret = "client-secret"
issuer_url = "https://brain.example.com"
callback_url = "https://brain.example.com/_matrix/client/unstable/login/sso/callback/matrix-homeserver"
userid_claims = ["preferred_username"]
default = true
`);
  });

  it("escapes quotes in values", () => {
    expect(
      renderHomeserverConfig({
        serverName: "brain.example.com",
        publicBaseUrl: "https://brain.example.com",
        registrationToken: 'with "quotes" \\ and a backslash',
        oidcClientSecret: "client-secret",
        databasePath: "/var/lib/tuwunel",
        backupPath: "/var/lib/tuwunel/backup",
        port: 8008,
      }),
    ).toContain(
      'registration_token = "with \\"quotes\\" \\\\ and a backslash"',
    );
  });
});

describe("discovery", () => {
  it("points federation and clients at the brain's own origin", async () => {
    const routes = wellKnownRoutes({
      serverName: "brain.example.com",
      publicBaseUrl: "https://brain.example.com",
    });
    const serve = async (path: string): Promise<unknown> => {
      const route = routes.find((candidate) => candidate.path === path);
      if (!route) throw new Error(`No route for ${path}`);
      const response = await route.handler(
        new Request(`https://brain.example.com${path}`),
      );
      expect(response.headers.get("access-control-allow-origin")).toBe("*");
      return response.json();
    };

    expect(await serve("/.well-known/matrix/server")).toEqual({
      "m.server": "brain.example.com:443",
    });
    expect(await serve("/.well-known/matrix/client")).toEqual({
      "m.homeserver": { base_url: "https://brain.example.com" },
    });
  });
});

describe("forwarding", () => {
  it("leaves the size of an upload to the homeserver", () => {
    const routes = forwardingRoutes({
      homeserverUrl: "http://homeserver",
      botPassword: async () => undefined,
    });
    expect(routes.map(({ maxBodyBytes }) => maxBodyBytes)).toEqual(
      routes.map(() => 128 * 1024 * 1024),
    );
  });

  it("forwards a request to the homeserver with its path, query, method, headers and body", async () => {
    const seen: Request[] = [];
    const response = await forwardToHomeserver(
      new Request(
        "https://brain.example.com/_matrix/client/v3/rooms/!r/send/m.room.message/t1?x=1",
        {
          method: "PUT",
          headers: {
            authorization: "Bearer user-token",
            "content-type": "application/json",
            "x-forwarded-for": "203.0.113.9",
          },
          body: JSON.stringify({ body: "hi" }),
        },
      ),
      {
        homeserverUrl: HOMESERVER,
        botPassword: async () => "bot-password",
        fetch: async (input) => {
          seen.push(input instanceof Request ? input : new Request(input));
          return Response.json({ event_id: "$e" }, { status: 200 });
        },
      },
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ event_id: "$e" });
    const [forwarded] = seen;
    expect(forwarded?.url).toBe(
      `${HOMESERVER}/_matrix/client/v3/rooms/!r/send/m.room.message/t1?x=1`,
    );
    expect(forwarded?.method).toBe("PUT");
    expect(forwarded?.headers.get("authorization")).toBe("Bearer user-token");
    expect(forwarded?.headers.get("x-forwarded-for")).toBe("203.0.113.9");
    expect(forwarded?.headers.get("x-forwarded-host")).toBe(
      "brain.example.com",
    );
    expect(forwarded?.headers.get("x-forwarded-proto")).toBe("https");
    expect(await forwarded?.text()).toBe(JSON.stringify({ body: "hi" }));
  });

  /** What the brain answers a sign-in from outside, and what it passed on. */
  async function signInFromOutside(
    body: string,
    path = "/_matrix/client/v3/login",
  ): Promise<{
    status: number;
    errcode?: string | undefined;
    passedOn: unknown[];
  }> {
    const passedOn: unknown[] = [];
    const response = await forwardToHomeserver(
      new Request(`https://brain.example.com${path}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body,
      }),
      {
        homeserverUrl: HOMESERVER,
        botPassword: async () => "bot-password",
        fetch: async (input) => {
          passedOn.push(await new Request(input).json());
          return Response.json({ access_token: "t" });
        },
      },
    );
    return {
      status: response.status,
      ...z
        .object({ errcode: z.string().optional() })
        .parse(await response.json()),
      passedOn,
    };
  }
  const passwordLogin = (password: string): Record<string, unknown> => ({
    type: "m.login.password",
    identifier: { type: "m.id.user", user: "_brain" },
    password,
  });

  it("keeps wrong passwords from the homeserver, which would lock the brain's own sign-in out", async () => {
    const refused = { status: 403, errcode: "M_FORBIDDEN", passedOn: [] };
    const wrong = JSON.stringify(passwordLogin("wrong"));

    expect(await signInFromOutside(wrong)).toEqual(refused);
    expect(await signInFromOutside(wrong, "/_matrix/client/r0/login")).toEqual(
      refused,
    );
    // No password at all is a wrong one too.
    expect(
      await signInFromOutside(JSON.stringify({ type: "m.login.password" })),
    ).toEqual(refused);
  });

  it("passes on what it read of a sign-in, not what else the request held", async () => {
    const token = { type: "m.login.token", token: "one-time" };
    expect(await signInFromOutside(JSON.stringify(token))).toEqual({
      status: 200,
      passedOn: [token],
    });
    // Two types in one body: the homeserver gets the one that was looked at.
    expect(
      await signInFromOutside(
        '{"type":"m.login.password","type":"m.login.token","token":"x"}',
      ),
    ).toEqual({
      status: 200,
      passedOn: [{ type: "m.login.token", token: "x" }],
    });
  });

  it("refuses a sign-in it cannot read, or one far too large", async () => {
    const refused = { status: 400, errcode: "M_BAD_JSON", passedOn: [] };
    expect(await signInFromOutside("not json")).toEqual(refused);
    expect(await signInFromOutside('{"password":"x"}')).toEqual(refused);
    expect(
      await signInFromOutside(
        JSON.stringify({ type: "m.login.token", token: "x".repeat(100_000) }),
      ),
    ).toEqual({ status: 413, errcode: "M_TOO_LARGE", passedOn: [] });
  });

  it("stops reading a sign-in that names no length once it is too large", async () => {
    let read = 0;
    const endless = new ReadableStream<Uint8Array>({
      pull(controller): void {
        read += 16_384;
        if (read > 4_000_000) controller.close();
        else controller.enqueue(new Uint8Array(16_384));
      },
    });
    const response = await forwardToHomeserver(
      new Request("https://brain.example.com/_matrix/client/v3/login", {
        method: "POST",
        body: endless,
      }),
      {
        homeserverUrl: HOMESERVER,
        botPassword: async () => "bot-password",
        fetch: async () => Response.json({}),
      },
    );
    expect(response.status).toBe(413);
    expect(read).toBeLessThan(200_000);
  });

  it("lets the brain's own bot sign in through its public address", async () => {
    const login = { ...passwordLogin("bot-password"), device_id: "chat" };
    expect(await signInFromOutside(JSON.stringify(login))).toEqual({
      status: 200,
      passedOn: [login],
    });
  });

  /** What the brain answers an app that asks how it can sign in. */
  async function askSignIns(
    answer: Response,
    path = "/_matrix/client/v3/login",
  ): Promise<Response> {
    return forwardToHomeserver(
      new Request(`https://brain.example.com${path}`),
      {
        homeserverUrl: HOMESERVER,
        botPassword: async () => "bot-password",
        fetch: async () => answer,
      },
    );
  }

  it("does not offer apps a password sign-in, which works for nobody", async () => {
    const sso = {
      type: "m.login.sso",
      identity_providers: [{ id: "brain", name: "your brain" }],
    };
    const token = { type: "m.login.token", get_login_token: true };
    const offered = (): Response =>
      Response.json(
        { flows: [{ type: "m.login.password" }, sso, token] },
        { headers: { "access-control-allow-origin": "*" } },
      );

    const v3 = await askSignIns(offered());
    expect(v3.status).toBe(200);
    expect(v3.headers.get("access-control-allow-origin")).toBe("*");
    expect(v3.headers.get("content-type")).toContain("application/json");
    expect(await v3.json()).toEqual({ flows: [sso, token] });
    const r0 = await askSignIns(offered(), "/_matrix/client/r0/login");
    expect(await r0.json()).toEqual({ flows: [sso, token] });
  });

  it("passes on an answer about sign-ins that lists none", async () => {
    const limited = { errcode: "M_LIMIT_EXCEEDED", retry_after_ms: 100 };
    const refused = await askSignIns(Response.json(limited, { status: 429 }));
    expect(refused.status).toBe(429);
    expect(await refused.json()).toEqual(limited);

    const starting = await askSignIns(
      new Response("starting", { status: 503 }),
    );
    expect(starting.status).toBe(503);
    expect(await starting.text()).toBe("starting");
  });

  it("passes the homeserver's redirects back unfollowed", async () => {
    const response = await forwardToHomeserver(
      new Request(
        "https://brain.example.com/_matrix/client/v3/login/sso/redirect/x",
      ),
      {
        homeserverUrl: HOMESERVER,
        botPassword: async () => "bot-password",
        fetch: async () =>
          new Response(null, {
            status: 302,
            headers: { location: "https://brain.example.com/authorize?x=1" },
          }),
      },
    );

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe(
      "https://brain.example.com/authorize?x=1",
    );
  });

  it("answers 502 when the homeserver cannot be reached", async () => {
    const response = await forwardToHomeserver(
      new Request("https://brain.example.com/_matrix/client/versions"),
      {
        homeserverUrl: HOMESERVER,
        botPassword: async () => "bot-password",
        fetch: async () => {
          throw new Error("connect ECONNREFUSED");
        },
      },
    );

    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({
      errcode: "M_UNKNOWN",
      error: "The homeserver is not reachable",
    });
  });
});
