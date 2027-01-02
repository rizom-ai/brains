import { describe, expect, it } from "bun:test";
import {
  identityChangedChannel,
  instantiatePluginPackageDefinition,
  shuttingDownChannel,
  type Plugin,
  type WebRouteDefinition,
} from "@brains/plugins";
import {
  createMockAuthBackend,
  createMockShell,
  registerAll,
} from "@brains/plugins/test";
import {
  a2aPeerTrustChangedChannel,
  peopleChangedChannel,
  matrixBotCredentialsContract,
  roomsListContract,
  roomWaitContract,
  type AuthIdentityDetail,
  type AuthPrincipal,
  type ProvisionOAuthClientInput,
} from "@brains/contracts";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createMatrixServerPackage } from "../src";
import type { MatrixServerDeps } from "../src/matrix-server-config";
import type { DeviceProcess } from "../src/devices/device-client";
import type { OpenDevice, OpenedStatus } from "../src/devices/protocol";
import type { KeysDevice, KeysOutcome } from "../src/bot-keys";
import { readHomeserverSecrets } from "../src/homeserver-secrets";
import packageJson from "../package.json";
import { z } from "@brains/utils/zod";

const KEYS_SECRET = "a deployment secret of at least thirty-two chars";

/** A config with its own data directory, so no two tests share secrets. */
async function freshConfig(): Promise<{
  homeserverUrl: string;
  serverName: string;
  dataDir: string;
}> {
  return {
    homeserverUrl: "http://homeserver.internal:8008",
    serverName: "brain.example.com",
    dataDir: await mkdtemp(join(tmpdir(), "brains-matrix-server-")),
  };
}

type Fetch = (
  input: string | URL | Request,
  init?: RequestInit,
) => Promise<Response>;

/** The homeserver of a test, which has no admin room. */
const withoutAdminRoom =
  (answer: Fetch): Fetch =>
  async (input, init) =>
    decodeURIComponent(String(input)).includes("/directory/room/#admins:")
      ? Response.json({ errcode: "M_NOT_FOUND" }, { status: 404 })
      : answer(input, init);

/** Waits for the plugin's background work, up to half a second. */
async function until(done: () => boolean | Promise<boolean>): Promise<void> {
  for (const _ of Array.from({ length: 50 })) {
    if (await done()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

const keysDevice: KeysDevice = {
  stop: () => undefined,
  crossSign: async () => undefined,
};

/** The process with people's devices: each one that is opened runs. */
function deviceProcess(): { opened: OpenDevice[]; process: DeviceProcess } {
  const opened: OpenDevice[] = [];
  const unused = async (): Promise<never> => {
    throw new Error("Not part of this test");
  };
  return {
    opened,
    process: {
      status: async () =>
        opened.map(({ matrixUserId, deviceId }) => ({
          matrixUserId,
          deviceId,
          inSync: true,
        })),
      open: async (input): Promise<OpenedStatus> => {
        opened.push(input);
        return "running";
      },
      close: unused,
      remove: unused,
      approve: unused,
      send: unused,
      read: unused,
      find: unused,
      watch: (): never => {
        throw new Error("Not part of this test");
      },
    },
  };
}

async function installed(
  options: {
    brainName?: () => string;
    executionOnly?: boolean;
    fetch?: Fetch;
    auth?: Parameters<typeof createMockAuthBackend>[0];
    setUpBotKeys?: MatrixServerDeps["setUpBotKeys"];
    devices?: DeviceProcess;
    peerRoomsRoundMs?: number;
    /** The brain before a restart, whose state this one goes on with. */
    before?: ReturnType<typeof createMockShell>;
  } = {},
): Promise<{
  plugins: Plugin[];
  routes: WebRouteDefinition[];
  provisioned: ProvisionOAuthClientInput[];
  dataDir: string;
  shell: ReturnType<typeof createMockShell>;
}> {
  const CONFIG = await freshConfig();
  const shell = createMockShell({ encryptionKey: KEYS_SECRET });
  const { brainName, before } = options;
  if (before) {
    const state = before.getRuntimeState();
    shell.getRuntimeState = (): typeof state => state;
  }
  if (brainName) {
    const identity = shell.getIdentity();
    shell.getIdentity = (): typeof identity => ({
      ...identity,
      name: brainName(),
    });
  }
  const provisioned: ProvisionOAuthClientInput[] = [];
  shell.getAuthRegistry().bindBackend(
    createMockAuthBackend({
      provisionOAuthClient: async (input) => {
        provisioned.push(input);
      },
      recordSignInAccount: async () => undefined,
      ...options.auth,
    }),
  );
  const plugins = instantiatePluginPackageDefinition(
    createMatrixServerPackage({
      fetch: withoutAdminRoom(
        options.fetch ??
          (async (): Promise<Response> => Response.json({ access_token: "t" })),
      ),
      devices: options.devices,
      peerRoomsRoundMs: options.peerRoomsRoundMs,
      // Real key set-up needs a homeserver; by default the bot's keys belong
      // to another app, which ends the set-up at once.
      setUpBotKeys:
        options.setUpBotKeys ??
        (async (): Promise<{
          outcome: KeysOutcome;
          device: KeysDevice;
        }> => ({
          outcome: { status: "elsewhere" },
          device: keysDevice,
        })),
    }),
    CONFIG,
    { name: packageJson.name, version: packageJson.version },
    { pluginId: "matrix-server" },
  );
  await registerAll(shell, plugins, options);
  return {
    plugins,
    routes: plugins.flatMap((plugin) => plugin.getWebRoutes?.() ?? []),
    provisioned,
    dataDir: CONFIG.dataDir,
    shell,
  };
}

describe("the matrix-server plugin", () => {
  it("serves discovery and forwards the homeserver's paths, all public", async () => {
    const { routes } = await installed();

    expect(
      routes.map(
        ({ method, path, match, public: open }) =>
          `${method ?? "GET"} ${path} ${match ?? "exact"} ${String(open)}`,
      ),
    ).toEqual([
      "GET /.well-known/matrix/server exact true",
      "GET /.well-known/matrix/client exact true",
      "GET /matrix/link exact true",
      ...["/_matrix", "/_tuwunel/oidc", "/_tuwunel/sso"].flatMap((path) =>
        ["GET", "HEAD", "POST", "PUT", "DELETE", "OPTIONS"].map(
          (method) => `${method} ${path} prefix true`,
        ),
      ),
    ]);
  });

  it("says in the brain's health when the homeserver is down", async () => {
    let respond = async (): Promise<Response> => Response.json({});
    const { plugins, shell } = await installed({ fetch: () => respond() });
    await Promise.all(
      plugins.map((plugin) => plugin.ready?.() ?? Promise.resolve()),
    );
    const status = async (): Promise<string | undefined> =>
      (await shell.getOperationalHealthRegistry().getChecks()).find(
        ({ name }) => name.endsWith("matrix-homeserver"),
      )?.status;

    expect(await status()).toBe("healthy");
    respond = async (): Promise<Response> =>
      new Response("starting", { status: 503 });
    expect(await status()).toBe("degraded");
    respond = async (): Promise<Response> => {
      throw new TypeError("connection refused");
    };
    expect(await status()).toBe("degraded");
  });

  it("serves nothing in the job worker", async () => {
    const { routes } = await installed({ executionOnly: true });

    expect(routes).toEqual([]);
  });

  it("provisions the homeserver's sign-in client and checks the bot when the brain is ready", async () => {
    const requests: string[] = [];
    const { plugins, provisioned, dataDir } = await installed({
      fetch: async (input) => {
        requests.push(new URL(String(input)).pathname);
        return Response.json({ access_token: "t" });
      },
    });

    await Promise.all(
      plugins.map((plugin) => plugin.ready?.() ?? Promise.resolve()),
    );

    const held = await readHomeserverSecrets(dataDir);
    if (!held) throw new Error("Expected the homeserver configuration");
    expect(provisioned).toEqual([
      {
        clientId: "matrix-homeserver",
        clientSecret: held.oidcClientSecret,
        clientName: "Matrix homeserver",
        redirectUris: [
          "https://brain.example.com/_matrix/client/unstable/login/sso/callback/matrix-homeserver",
        ],
        identityClaim: {
          type: "matrix",
          subjectPrefix: "@",
          subjectSuffix: ":brain.example.com",
        },
      },
    ]);
    // The bot's account check comes first; its other work signs in after.
    expect(requests[0]).toBe("/_matrix/client/v3/login");
  });

  it("shows the bot under the brain's name, and follows a new one", async () => {
    let shown = "_brain 💕";
    const names: string[] = [];
    let brainName = "Team Brain";
    const { plugins, shell } = await installed({
      brainName: () => brainName,
      fetch: async (input, init) => {
        const path = decodeURIComponent(new URL(String(input)).pathname);
        if (
          path ===
          "/_matrix/client/v3/profile/@_brain:brain.example.com/displayname"
        ) {
          if (init?.method === "PUT") {
            shown = z
              .object({ displayname: z.string() })
              .parse(JSON.parse(String(init.body))).displayname;
            names.push(shown);
            return Response.json({});
          }
          return Response.json({ displayname: shown });
        }
        return Response.json({ access_token: "t" });
      },
    });

    await Promise.all(
      plugins.map((plugin) => plugin.ready?.() ?? Promise.resolve()),
    );
    await until(() => names.length === 1);
    brainName = "Renamed Brain";
    const changed = {
      type: identityChangedChannel.name,
      payload: { entityType: "brain-character" },
      sender: "shell",
      broadcast: true,
    };
    await shell.getMessageBus().send(changed);
    await until(() => names.length === 2);
    await shell.getMessageBus().send(changed);

    expect(names).toEqual(["Team Brain", "Renamed Brain"]);
  });
});

function person(
  userId: string,
  status: AuthPrincipal["status"],
): AuthPrincipal {
  return {
    userId,
    personId: `prs_${userId}`,
    displayName: userId,
    role: "trusted",
    status,
    permissionLevel: "trusted",
    isAnchor: false,
  };
}

describe("the brain's device on each person's account", () => {
  it("signs each active person in through the homeserver and sets up their keys when the brain is ready", async () => {
    const callback =
      "https://brain.example.com/_matrix/client/unstable/login/sso/callback/matrix-homeserver";
    const { opened, process: devices } = deviceProcess();
    const renamed: string[] = [];
    const { plugins } = await installed({
      fetch: async (input, init) => {
        const url = new URL(String(input));
        if (decodeURIComponent(url.pathname).includes("/profile/@ada:")) {
          if (init?.method !== "PUT") {
            return Response.json({ displayname: "usr_ada 💕" });
          }
          expect(new Headers(init.headers).get("authorization")).toBe(
            "Bearer AT",
          );
          renamed.push(String(init.body));
          return Response.json({});
        }
        if (url.pathname.endsWith("/login/sso/redirect/matrix-homeserver")) {
          return new Response(null, {
            status: 302,
            headers: {
              location: `https://brain.example.com/authorize?client_id=matrix-homeserver&redirect_uri=${encodeURIComponent(callback)}`,
            },
          });
        }
        if (String(init?.body ?? "").includes("m.login.password")) {
          return Response.json({
            user_id: "@_brain:brain.example.com",
            access_token: "bot",
            device_id: "brain-keys-1",
          });
        }
        if (url.pathname.endsWith("/sso/callback/matrix-homeserver")) {
          return new Response(
            `<a href="http://127.0.0.1:9/x?loginToken=LT">Continue</a>`,
          );
        }
        return Response.json({
          user_id: "@ada:brain.example.com",
          access_token: "AT",
          device_id: "DEV",
        });
      },
      auth: {
        listUsers: async () => [
          person("usr_ada", "active"),
          person("usr_bob", "suspended"),
        ],
        authorizeForUser: async ({ userId }) => {
          expect(userId).toBe("usr_ada");
          return `${callback}?code=C&state=S`;
        },
      },
      devices,
    });

    await Promise.all(
      plugins.map((plugin) => plugin.ready?.() ?? Promise.resolve()),
    );

    // The round runs in the background, so the brain is ready first.
    await until(() => opened.length > 0);
    expect(opened).toEqual([
      expect.objectContaining({
        homeserverUrl: "http://homeserver.internal:8008",
        matrixUserId: "@ada:brain.example.com",
        accessToken: "AT",
        deviceId: "DEV",
      }),
    ]);
    // The hearts the homeserver put after their name go.
    await until(() => renamed.length > 0);
    expect(renamed).toEqual(['{"displayname":"usr_ada"}']);
  });
});

type Shell = ReturnType<typeof createMockShell>;

describe("the account the homeserver gives a person", () => {
  const callback = "https://brain.example.com/callback";

  /** A homeserver where somebody had Ada's name before her. */
  const homeserver =
    (ended: string[]): Fetch =>
    async (input, init) => {
      const { pathname } = new URL(String(input));
      if (pathname.includes("/logout")) {
        ended.push(
          `${new Headers(init?.headers).get("authorization")} ${pathname}`,
        );
        return Response.json({});
      }
      if (pathname.includes("/login/sso/redirect/")) {
        return new Response(null, {
          status: 302,
          headers: { location: "https://brain.example.com/authorize" },
        });
      }
      if (pathname === "/callback") {
        return new Response(
          `<a href="http://127.0.0.1:9/x?loginToken=LT">Continue</a>`,
        );
      }
      if (String(init?.body ?? "").includes("m.login.token")) {
        return Response.json({
          user_id: "@k3v9:brain.example.com",
          access_token: "AT",
          device_id: "DEV",
        });
      }
      return Response.json({ access_token: "t" });
    };

  it("is told to the brain, which took it for the one their username names", async () => {
    const recorded: unknown[] = [];
    const { opened, process: devices } = deviceProcess();
    const start = async (before?: Shell): Promise<Shell> => {
      const { plugins, shell } = await installed({
        fetch: homeserver([]),
        auth: {
          listUsers: async () => [person("usr_ada", "active")],
          authorizeForUser: async () => callback,
          recordSignInAccount: async (input) => void recorded.push(input),
        },
        devices,
        ...(before && { before }),
      });
      await Promise.all(
        plugins.map((plugin) => plugin.ready?.() ?? Promise.resolve()),
      );
      return shell;
    };
    const account = {
      clientId: "matrix-homeserver",
      userId: "usr_ada",
      account: "@k3v9:brain.example.com",
    };

    const brain = await start();
    await until(() => opened.length > 0);
    expect(recorded).toEqual([account]);

    // Also one it was given before the brain asked.
    recorded.length = 0;
    await start(brain);
    expect(recorded).toEqual([account]);
  });

  it("is signed out everywhere once they are removed", async () => {
    const ended: string[] = [];
    const { opened, process } = deviceProcess();
    const start = async (
      people: AuthPrincipal[],
      before?: Shell,
    ): Promise<Shell> => {
      const { plugins, shell } = await installed({
        fetch: homeserver(ended),
        auth: {
          listUsers: async () => people,
          authorizeForUser: async () => callback,
          recordSignInAccount: async () => undefined,
        },
        devices: { ...process, remove: async () => undefined },
        ...(before && { before }),
      });
      await Promise.all(
        plugins.map((plugin) => plugin.ready?.() ?? Promise.resolve()),
      );
      return shell;
    };
    const brain = await start([person("usr_ada", "active")]);
    await until(() => opened.length > 0);

    await start([person("usr_eve", "suspended")], brain);
    await until(() => ended.length > 0);

    expect(ended).toEqual(["Bearer AT /_matrix/client/v3/logout/all"]);
  });
});

/** A Matrix account of Ada's, as sign-in keeps it. */
const attached = (
  id: string,
  label: string,
  subject?: string,
): AuthIdentityDetail => ({
  id,
  personId: "prs_usr_ada",
  userId: "usr_ada",
  type: "matrix",
  visibility: "private",
  evidence: [],
  label,
  ...(subject && { subject }),
  createdAt: 0,
});

describe("the team's room", () => {
  it("is made once the devices run, and the person's device joins it", async () => {
    const callback = "https://brain.example.com/callback";
    const [bot, ada] = ["@_brain:brain.example.com", "@ada:brain.example.com"];
    const members = new Map<string, string>();
    const asked: string[] = [];
    let adaStatus: "active" | "suspended" = "active";
    const { process: devices } = deviceProcess();
    const { plugins, shell } = await installed({
      fetch: async (input, init) => {
        const { pathname } = new URL(String(input));
        const as = new Headers(init?.headers).get("authorization") ?? "";
        const body = String(init?.body ?? "");
        if (pathname.includes("/login/sso/redirect/")) {
          return new Response(null, {
            status: 302,
            headers: { location: "https://brain.example.com/authorize" },
          });
        }
        if (pathname === "/callback") return new Response("?loginToken=LT");
        if (pathname.includes("/directory/room/")) {
          return asked.some((what) => what.startsWith("create"))
            ? Response.json({ room_id: "!team:brain.example.com" })
            : Response.json({ errcode: "M_NOT_FOUND" }, { status: 404 });
        }
        if (pathname.endsWith("/createRoom")) {
          asked.push(`create as ${as}`);
          return Response.json({ room_id: "!team:brain.example.com" });
        }
        if (pathname.endsWith("/state")) {
          return Response.json([
            { type: "m.room.create", state_key: "", sender: bot, content: {} },
          ]);
        }
        if (pathname.endsWith("/invite")) {
          members.set(
            z.object({ user_id: z.string() }).parse(JSON.parse(body)).user_id,
            "invite",
          );
          return Response.json({});
        }
        if (pathname.includes("/join/")) {
          asked.push(`join as ${as}`);
          return Response.json({ room_id: "!team:brain.example.com" });
        }
        const isBot = body.includes("m.login.password");
        return Response.json({
          user_id: isBot ? bot : ada,
          access_token: isBot ? "bot" : "ADA",
          device_id: "DEV",
        });
      },
      auth: {
        listUsers: async () => [
          person("usr_ada", adaStatus),
          person("usr_bob", "suspended"),
          // Someone outside the team, who sees only what is shared with them.
          { ...person("usr_cy", "active"), role: "public" },
        ],
        listUserIdentities: async (userId) =>
          userId === "usr_ada"
            ? [
                // As an admin attached them under People: one with a name of
                // their choosing, and one kept from before ids were shown.
                attached("idn_1", "Ada at work", "@ada:work.example"),
                attached("idn_2", "@ada:matrix.org"),
                attached("idn_3", "Ada's phone"),
              ]
            : userId === "usr_cy"
              ? [
                  {
                    id: "idn_cy",
                    personId: "prs_usr_cy",
                    userId,
                    type: "matrix",
                    visibility: "private",
                    evidence: [],
                    label: "@cy:matrix.org",
                    createdAt: 0,
                  },
                ]
              : [],
        authorizeForUser: async () => callback,
      },
      devices,
    });
    await Promise.all(
      plugins.map((plugin) => plugin.ready?.() ?? Promise.resolve()),
    );
    await until(() => asked.some((what) => what.startsWith("join")));
    expect(asked).toContain("create as Bearer bot");
    expect(asked).toContain("join as Bearer ADA");
    // Her other accounts need not wait for her device.
    expect([...members.keys()].sort()).toEqual([
      ada,
      "@ada:matrix.org",
      "@ada:work.example",
    ]);
    const roomsOf = async (userId: string): Promise<unknown> =>
      shell.getMessageBus().send({
        type: roomsListContract.name,
        payload: { userId },
        sender: "studio",
      });
    await until(async () =>
      JSON.stringify(await roomsOf("usr_ada")).includes("!team"),
    );
    expect(await roomsOf("usr_ada")).toMatchObject({
      data: {
        rooms: [
          { name: "Everyone", people: [{ id: bot }, { id: ada, is: "you" }] },
        ],
      },
    });
    expect(await roomsOf("usr_cy")).toMatchObject({ data: { rooms: [] } });

    // A page with the room open does not keep the brain from stopping.
    const news = async (seen?: string): Promise<unknown> =>
      shell.getMessageBus().send({
        type: roomWaitContract.name,
        payload: { userId: "usr_ada", roomId: "!team:brain.example.com", seen },
        sender: "studio",
      });
    const { seen } = z
      .object({ data: z.object({ seen: z.string() }) })
      .parse(await news()).data;
    const waiting = news(seen);
    await shell.getMessageBus().send({
      type: shuttingDownChannel.name,
      payload: { timestamp: new Date().toISOString() },
      sender: "shell",
      broadcast: true,
    });
    expect(await waiting).toMatchObject({ data: { seen } });

    // Someone who loses access is out at once, not a round later.
    adaStatus = "suspended";
    await shell.getMessageBus().send({
      type: peopleChangedChannel.name,
      payload: {},
      sender: "admin",
      broadcast: true,
    });
    await until(
      async () => !JSON.stringify(await roomsOf("usr_ada")).includes("!team"),
    );
  });
});

describe("the team's room without anyone's device", () => {
  it("is there from the start", async () => {
    const asked: string[] = [];
    const { process: devices } = deviceProcess();
    const { plugins } = await installed({
      fetch: async (input) => {
        const { pathname } = new URL(String(input));
        if (pathname.includes("/directory/room/")) {
          return Response.json({ errcode: "M_NOT_FOUND" }, { status: 404 });
        }
        if (pathname.endsWith("/createRoom")) asked.push("create");
        return Response.json({
          room_id: "!team:brain.example.com",
          user_id: "@_brain:brain.example.com",
          access_token: "bot",
          device_id: "DEV",
        });
      },
      auth: {
        listUsers: async () => [person("usr_ada", "active")],
        listUserIdentities: async () => [],
        // Her keys are in another app, so no device of hers ever starts.
        authorizeForUser: () => new Promise(() => undefined),
      },
      devices,
    });
    await Promise.all(
      plugins.map((plugin) => plugin.ready?.() ?? Promise.resolve()),
    );
    await until(() => asked.length > 0);
    expect(asked).toEqual(["create"]);
  });
});

describe("the ready-made chat with the bot", () => {
  /** A brain with Ada's device running, and what was asked for her account. */
  async function withAda(): Promise<{
    chatStarts: (directMessages: boolean) => Promise<void>;
    created: string[];
  }> {
    const callback = "https://brain.example.com/callback";
    const created: string[] = [];
    const { opened, process: devices } = deviceProcess();
    const { plugins, shell } = await installed({
      fetch: async (input, init) => {
        const { pathname } = new URL(String(input));
        if (pathname.includes("/login/sso/redirect/")) {
          return new Response(null, {
            status: 302,
            headers: { location: "https://brain.example.com/authorize" },
          });
        }
        if (pathname === "/callback") return new Response("?loginToken=LT");
        if (pathname.endsWith("/createRoom")) {
          created.push(new Headers(init?.headers).get("authorization") ?? "");
          return Response.json({ room_id: "!chat:brain.example.com" });
        }
        if (pathname.endsWith("/joined_rooms")) {
          return Response.json({ joined_rooms: [] });
        }
        if (pathname.endsWith("/m.direct")) return Response.json({});
        const bot = String(init?.body ?? "").includes("m.login.password");
        return Response.json({
          user_id: bot ? "@_brain:brain.example.com" : "@ada:brain.example.com",
          access_token: bot ? "bot" : "ADA",
          device_id: "DEV",
        });
      },
      auth: {
        listUsers: async () => [person("usr_ada", "active")],
        authorizeForUser: async () => callback,
      },
      devices,
    });
    await Promise.all(
      plugins.map((plugin) => plugin.ready?.() ?? Promise.resolve()),
    );
    await until(() => opened.length > 0);
    return {
      created,
      chatStarts: async (directMessages): Promise<void> => {
        await shell.getMessageBus().send({
          type: matrixBotCredentialsContract.name,
          payload: { purpose: "chat", directMessages },
          sender: "chat",
        });
        await until(() => created.length > 0);
      },
    };
  }

  it("is opened from the person's account once the chat answers direct messages", async () => {
    const { created, chatStarts } = await withAda();
    expect(created).toEqual([]);

    await chatStarts(true);
    expect(created).toEqual(["Bearer ADA"]);
  });

  it("is not opened when the bot would not join it", async () => {
    const { created, chatStarts } = await withAda();

    await chatStarts(false);
    expect(created).toEqual([]);
  });
});

describe("rooms for trusted peers, as the plugin hears them", () => {
  it("opens the peer's room when its trust is granted, and closes it on a revoke", async () => {
    const CONFIG = await freshConfig();
    const requests: string[] = [];
    const shell = createMockShell({ encryptionKey: KEYS_SECRET });
    shell
      .getAuthRegistry()
      .bindBackend(
        createMockAuthBackend({ provisionOAuthClient: async () => undefined }),
      );
    const plugins = instantiatePluginPackageDefinition(
      createMatrixServerPackage({
        fetch: async (input, init) => {
          const path = decodeURIComponent(new URL(String(input)).pathname);
          requests.push(`${init?.method ?? "GET"} ${path}`);
          if (path.includes("/directory/room/")) {
            return requests.some((request) => request.endsWith("/createRoom"))
              ? Response.json({ room_id: "!peer:brain.example.com" })
              : Response.json({ errcode: "M_NOT_FOUND" }, { status: 404 });
          }
          if (path.endsWith("/createRoom")) {
            return Response.json({ room_id: "!peer:brain.example.com" });
          }
          return Response.json({ access_token: "t" });
        },
      }),
      CONFIG,
      { name: packageJson.name, version: packageJson.version },
      { pluginId: "matrix-server" },
    );
    await registerAll(shell, plugins);
    const bus = shell.getMessageBus();

    await bus.send({
      type: a2aPeerTrustChangedChannel.name,
      payload: { domain: "team.rizom.ai", level: "trusted" },
      sender: "agent-discovery",
      broadcast: true,
    });
    await bus.send({
      type: a2aPeerTrustChangedChannel.name,
      payload: { domain: "team.rizom.ai", level: "public" },
      sender: "agent-discovery",
      broadcast: true,
    });

    expect(requests.filter((request) => !request.endsWith("/login"))).toEqual([
      "GET /_matrix/client/v3/directory/room/#team-rizom-ai:brain.example.com",
      "POST /_matrix/client/v3/createRoom",
      "POST /_matrix/client/v3/join/#brain-example-com:team.rizom.ai",
      "GET /_matrix/client/v3/directory/room/#team-rizom-ai:brain.example.com",
      "POST /_matrix/client/v3/rooms/!peer:brain.example.com/kick",
      "PUT /_matrix/client/v3/rooms/!peer:brain.example.com/state/m.room.server_acl/",
    ]);
  });
});

describe("a peer that is no longer trusted", () => {
  it("is out of its room once the homeserver is back, and the rounds stop there", async () => {
    let isAway = true;
    let isAdmitted = true;
    const done: string[] = [];
    const { shell, plugins } = await installed({
      peerRoomsRoundMs: 5,
      auth: { listA2APeerTrust: async () => [] },
      fetch: async (input, init) => {
        const path = decodeURIComponent(new URL(String(input)).pathname);
        if (path.endsWith("/joined_rooms"))
          return Response.json({ joined_rooms: ["!peer:brain.example.com"] });
        if (path.includes("/directory/room/"))
          return Response.json({ room_id: "!peer:brain.example.com" });
        if (path.endsWith("/state/m.room.canonical_alias/"))
          return Response.json({ alias: "#team-rizom-ai:brain.example.com" });
        if (path.endsWith("/state/m.room.server_acl/")) {
          if (init?.method === "PUT") {
            isAdmitted = false;
            done.push("closed");
          }
          return Response.json({
            allow: [
              "brain.example.com",
              ...(isAdmitted ? ["team.rizom.ai"] : []),
            ],
          });
        }
        if (path.endsWith("/kick")) {
          if (isAway) return new Response("Bad gateway", { status: 502 });
          done.push("removed");
        }
        return Response.json({ access_token: "t" });
      },
    });
    await Promise.all(
      plugins.map((plugin) => plugin.ready?.() ?? Promise.resolve()),
    );
    await shell.getMessageBus().send({
      type: a2aPeerTrustChangedChannel.name,
      payload: { domain: "team.rizom.ai", level: "public" },
      sender: "agent-discovery",
      broadcast: true,
    });
    expect(done).toEqual([]);

    isAway = false;
    await until(() => done.length > 1);
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(done).toEqual(["removed", "closed"]);
  });
});

describe("a room for a trusted peer from before those were encrypted", () => {
  it("is encrypted once both bots are seen to hold keys", async () => {
    let chatDevice = "";
    let theirDevices: Record<string, unknown> = {};
    let asked = 0;
    const turnedOn: string[] = [];
    const { shell, plugins } = await installed({
      peerRoomsRoundMs: 5,
      setUpBotKeys: async () => ({
        outcome: { status: "created" },
        device: keysDevice,
      }),
      auth: {
        listA2APeerTrust: async () => [
          {
            domain: "team.rizom.ai",
            keyFingerprint: "k1",
            grantedLevel: "trusted",
          },
          {
            domain: "other.example",
            keyFingerprint: "k2",
            grantedLevel: "public",
          },
        ],
      },
      fetch: async (input, init) => {
        const path = decodeURIComponent(new URL(String(input)).pathname);
        if (path.includes("/directory/room/")) {
          return Response.json({ room_id: `!${path.split("#")[1]}` });
        }
        if (path.endsWith("/keys/query")) {
          asked += 1;
          return Response.json({
            device_keys: {
              "@_brain:brain.example.com": { [chatDevice]: {} },
              "@_brain:team.rizom.ai": theirDevices,
            },
          });
        }
        if (path.endsWith("/state/m.room.encryption/")) {
          if (init?.method !== "PUT")
            return Response.json({ errcode: "M_NOT_FOUND" }, { status: 404 });
          turnedOn.push(path);
        }
        return Response.json({
          user_id: "@_brain:brain.example.com",
          access_token: "t",
          device_id: "brain-keys-1",
        });
      },
    });
    await Promise.all(
      plugins.map((plugin) => plugin.ready?.() ?? Promise.resolve()),
    );
    await until(async () => {
      const answer = await shell.getMessageBus().send({
        type: matrixBotCredentialsContract.name,
        payload: { purpose: "chat" },
        sender: "chat",
      });
      chatDevice =
        z.object({ data: z.object({ deviceId: z.string() }) }).safeParse(answer)
          .data?.data.deviceId ?? "";
      return chatDevice !== "";
    });

    const before = asked;
    await until(() => asked > before + 2);
    expect(asked).toBeGreaterThan(before + 2);
    expect(turnedOn).toEqual([]);

    theirDevices = { "brain-chat-9": {} };
    await until(() => turnedOn.length > 0);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(turnedOn).toEqual([
      "/_matrix/client/v3/rooms/!team-rizom-ai:brain.example.com/state/m.room.encryption/",
    ]);
  });
});

describe("a homeserver that starts after the brain", () => {
  it("still gives the bot its encryption, once its account can be made", async () => {
    const CONFIG = await freshConfig();
    const shell = createMockShell({ encryptionKey: KEYS_SECRET });
    let up = false;
    let setUps = 0;
    let recoveryKey = "not made yet";
    const plugins = instantiatePluginPackageDefinition(
      createMatrixServerPackage({
        botRetryDelayMs: 5,
        fetch: withoutAdminRoom(async () => {
          if (!up) throw new Error("ECONNREFUSED");
          return Response.json({
            user_id: "@_brain:brain.example.com",
            access_token: "t",
            device_id: "brain-keys-1",
          });
        }),
        setUpBotKeys: async (input) => {
          setUps += 1;
          recoveryKey = input.recoveryKey;
          return {
            outcome: { status: "created" },
            device: keysDevice,
          };
        },
      }),
      CONFIG,
      { name: packageJson.name, version: packageJson.version },
      { pluginId: "matrix-server" },
    );
    await registerAll(shell, plugins);
    await Promise.all(
      plugins.map((plugin) => plugin.ready?.() ?? Promise.resolve()),
    );
    const ask = async (): Promise<string> =>
      JSON.stringify(
        await shell.getMessageBus().send({
          type: matrixBotCredentialsContract.name,
          payload: { purpose: "chat" },
          sender: "chat",
        }),
      );
    await new Promise((resolve) => setTimeout(resolve, 20));
    // Undecided, so the chat asks again instead of starting without it.
    expect(await ask()).toContain('"success":false');

    up = true;
    let answer = "";
    for (const _ of Array.from({ length: 50 })) {
      answer = await ask();
      if (answer.includes(recoveryKey)) break;
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    expect(answer).toContain(recoveryKey);
    expect(setUps).toBe(1);
  });
});

describe("the bot's credentials", () => {
  it("are answered in the main process and in the job worker alike", async () => {
    let recoveryKey = "not made yet";
    const CONFIG = await freshConfig();
    const main = createMockShell({ encryptionKey: KEYS_SECRET });
    const mainPlugins = instantiatePluginPackageDefinition(
      createMatrixServerPackage({
        fetch: withoutAdminRoom(async () =>
          Response.json({
            user_id: "@_brain:brain.example.com",
            access_token: "t",
            device_id: "brain-keys-1",
          }),
        ),
        setUpBotKeys: async (input) => {
          recoveryKey = input.recoveryKey;
          return { outcome: { status: "created" }, device: keysDevice };
        },
      }),
      CONFIG,
      { name: packageJson.name, version: packageJson.version },
      { pluginId: "matrix-server" },
    );
    await registerAll(main, mainPlugins);
    await Promise.all(
      mainPlugins.map((plugin) => plugin.ready?.() ?? Promise.resolve()),
    );
    // The bot's keys are set up in the background; the chat asks until
    // they are decided.
    const askForChat = (): Promise<unknown> =>
      main.getMessageBus().send({
        type: matrixBotCredentialsContract.name,
        payload: { purpose: "chat" },
        sender: "chat",
      });
    for (const _ of Array.from({ length: 50 })) {
      if (JSON.stringify(await askForChat()).includes(recoveryKey)) break;
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    const fromMain = await askForChat();
    const worker = createMockShell({ encryptionKey: KEYS_SECRET });
    await registerAll(
      worker,
      instantiatePluginPackageDefinition(
        createMatrixServerPackage(),
        CONFIG,
        { name: packageJson.name, version: packageJson.version },
        { pluginId: "matrix-server" },
      ),
      { executionOnly: true },
    );
    const fromWorker = await worker.getMessageBus().send({
      type: matrixBotCredentialsContract.name,
      payload: {},
      sender: "chat",
    });

    const expected = {
      userId: "@_brain:brain.example.com",
      password: (await readHomeserverSecrets(CONFIG.dataDir))?.botPassword,
    };
    // The main process hands the chat this start's device and the bot's
    // recovery key; the job worker delivers without encryption.
    expect(fromMain).toMatchObject({
      success: true,
      data: {
        ...expected,
        deviceId: expect.stringMatching(/^brain-chat-/),
        recoveryKey,
      },
    });
    expect(fromWorker).toEqual({ success: true, data: expected });
    // What the brain stored holds the bot's recovery key encrypted.
    const stored = await main
      .getRuntimeState()
      .scoped({ namespace: "matrix-server.bot", schema: z.unknown() })
      .get("bot");
    expect(JSON.stringify(stored)).toContain("keysAccessToken");
    expect(JSON.stringify(stored)).not.toContain(recoveryKey);
  });

  it("get their encryption back where the keys a brain made were called someone else's", async () => {
    let mayReplace: boolean | undefined;
    const { plugins, shell } = await installed({
      fetch: async (input) =>
        Response.json(
          String(input).endsWith("/keys/query")
            ? {
                master_keys: {
                  "@_brain:brain.example.com": {
                    signatures: {
                      "@_brain:brain.example.com": {
                        "ed25519:brain-keys-gone": "signature",
                      },
                    },
                  },
                },
              }
            : {
                user_id: "@_brain:brain.example.com",
                access_token: "t",
                device_id: "brain-keys-1",
              },
        ),
      setUpBotKeys: async (input) => {
        mayReplace = input.mayReplace;
        return { outcome: { status: "created" }, device: keysDevice };
      },
    });
    const kept = shell
      .getRuntimeState()
      .scoped({ namespace: "matrix-server.bot", schema: z.unknown() });
    await kept.set("bot", { keys: "elsewhere" });
    await Promise.all(
      plugins.map((plugin) => plugin.ready?.() ?? Promise.resolve()),
    );
    await until(async () =>
      JSON.stringify(await kept.get("bot")).includes("held"),
    );
    expect(mayReplace).toBe(true);
  });

  it("hold no keys without the deployment's encryption secret", async () => {
    const CONFIG = await freshConfig();
    const main = createMockShell(); // no encryption key
    let keysSetUp = 0;
    const plugins = instantiatePluginPackageDefinition(
      createMatrixServerPackage({
        fetch: withoutAdminRoom(async () =>
          Response.json({
            user_id: "@_brain:brain.example.com",
            access_token: "t",
            device_id: "brain-keys-1",
          }),
        ),
        setUpBotKeys: async () => {
          keysSetUp += 1;
          return {
            outcome: { status: "created" as const },
            device: keysDevice,
          };
        },
      }),
      CONFIG,
      { name: packageJson.name, version: packageJson.version },
      { pluginId: "matrix-server" },
    );
    await registerAll(main, plugins);
    await Promise.all(
      plugins.map((plugin) => plugin.ready?.() ?? Promise.resolve()),
    );
    const askForChat = (): Promise<unknown> =>
      main.getMessageBus().send({
        type: matrixBotCredentialsContract.name,
        payload: { purpose: "chat" },
        sender: "chat",
      });
    for (const _ of Array.from({ length: 50 })) {
      if (JSON.stringify(await askForChat()).includes('"success":true')) break;
      await new Promise((resolve) => setTimeout(resolve, 10));
    }

    // The chat runs, without encryption, and no keys were set up.
    const answer = await askForChat();
    expect(answer).toMatchObject({ success: true });
    expect(JSON.stringify(answer)).not.toContain("recoveryKey");
    expect(keysSetUp).toBe(0);
  });

  it("answers delivery at once, but refuses the chat until the bot's encryption is decided", async () => {
    const CONFIG = await freshConfig();
    const main = createMockShell({ encryptionKey: KEYS_SECRET });
    let release: () => void = () => undefined;
    const keysReady = new Promise<void>((resolve) => {
      release = resolve;
    });
    let recoveryKey = "not made yet";
    const plugins = instantiatePluginPackageDefinition(
      createMatrixServerPackage({
        fetch: withoutAdminRoom(async () =>
          Response.json({
            user_id: "@_brain:brain.example.com",
            access_token: "t",
            device_id: "brain-keys-1",
          }),
        ),
        setUpBotKeys: async (input) => {
          await keysReady;
          recoveryKey = input.recoveryKey;
          return {
            outcome: { status: "created" as const },
            device: keysDevice,
          };
        },
      }),
      CONFIG,
      { name: packageJson.name, version: packageJson.version },
      { pluginId: "matrix-server" },
    );
    await registerAll(main, plugins);
    // The brain is ready while the bot's keys are still being set up.
    await Promise.all(
      plugins.map((plugin) => plugin.ready?.() ?? Promise.resolve()),
    );
    const ask = (purpose?: "chat"): Promise<unknown> =>
      main.getMessageBus().send({
        type: matrixBotCredentialsContract.name,
        payload: purpose ? { purpose } : {},
        sender: "chat",
      });

    expect(await ask()).toMatchObject({ success: true });
    expect(await ask("chat")).toMatchObject({ success: false });

    release();
    for (const _ of Array.from({ length: 50 })) {
      const answer = await ask("chat");
      if (JSON.stringify(answer).includes(recoveryKey)) break;
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    expect(await ask("chat")).toMatchObject({
      success: true,
      data: {
        recoveryKey,
        deviceId: expect.stringMatching(/^brain-chat-/),
      },
    });
  });
});
