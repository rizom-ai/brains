import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type {
  ApiRouteDefinition,
  Plugin,
  WebRouteDefinition,
} from "@brains/plugins";
import {
  chatCanvasLimit,
  chatCanvasRequestSchema,
} from "@brains/contracts/chat";
import {
  DEFAULT_MAX_BODY_BYTES,
  ServerManager,
  type ServerManagerOptions,
} from "@brains/http-host";
import { createSilentLogger, waitUntil } from "@brains/test-utils";
import { canonicalBrain } from "../src/model/canonical-brain";
import {
  ENVELOPE_BYTES,
  JSON_BYTES_PER_CHARACTER,
  REQUEST_BODY_LIMITS,
} from "./helpers/request-body-limits";
import { refuseNetwork } from "./helpers/refuse-network";
import { resolveComposition } from "./helpers/route-composition";

type RoutePlugin = Plugin & {
  getWebRoutes?: () => WebRouteDefinition[];
  getApiRoutes?: () => ApiRouteDefinition[];
};

type Dispatch = (request: Request) => Response | Promise<Response>;

const REPO = join(import.meta.dir, "..", "..", "..");
const WITHOUT_BODY = new Set(["GET", "HEAD", "OPTIONS"]);

/** Every capability and interface, with each setting that adds routes. */
function everything(dataDir: string): string {
  const ids = [...canonicalBrain.capabilities, ...canonicalBrain.interfaces]
    .map(([id]) => id)
    .join(", ");
  return `brain: brain
bundleContract: capability-bundles-v1
anchor: organization
kind: organization
bundles: [core, web, chat, media, automation, site, publishing, federation, team]
add: [${ids}]
plugins:
  chat: { ownerDiscord: true, ownerSlack: true, ownerMatrix: { baseUrl: "https://matrix.example.com", userId: "@b:example.com" } }
  email: { ownerResend: true, ownerLettermint: true, ownerSmtp: { host: smtp.example.com } }
  newsletter: { ownerDelivery: true }
  content-pipeline: { ownerSchedule: true }
  topics: { ownerAutomation: enabled }
  faq: { ownerAutomation: enabled }
  conversation-memory: { ownerAutomation: enabled }
  directory-sync: { ownerGit: { repositories: [rizom-ai/content] } }
  matrix-server: { homeserverUrl: "http://homeserver:8008", serverName: example.com, publicBaseUrl: "https://example.com", dataDir: "${dataDir}" }
  linkedin-import: { oauth: { clientId: a, clientSecret: b, redirectUri: "https://example.com/linkedin/oauth/callback" } }
  oauth-broker: { publicUrl: "https://example.com", providers: { linkedin: { clientId: a, clientSecret: b } }, instances: [{ id: one, secret: "${"s".repeat(40)}", returnUris: { linkedin: "https://one.example.com/return" } }] }
  web-chat: { guest: { preset: local-test, origin: "http://localhost:8080" } }
`;
}

/** The newsletter with a provider in its config, instead of the owner's. */
function newsletters(): Plugin[] {
  const entry = canonicalBrain.capabilities.find(([id]) => id === "newsletter");
  if (!entry) throw new Error("No newsletter capability");
  return [
    { type: "buttondown", apiKey: "fixture-api-key" },
    {
      type: "resend",
      apiKey: "fixture-api-key",
      segmentId: "fixture-segment",
      from: "Newsletter <newsletter@example.com>",
    },
  ].flatMap((provider) => entry[1]({ provider }));
}

/** Each route that takes a body, and its own limit if it has one. */
function bodyRoutes(
  plugins: readonly RoutePlugin[],
): Map<string, number | null> {
  return new Map(
    plugins
      .flatMap((plugin) => [
        ...(plugin.getWebRoutes?.() ?? []).map(
          ({ method = "GET", path, match, maxBodyBytes }) =>
            [
              method,
              `${method} ${path}${match === "prefix" ? "*" : ""}`,
              maxBodyBytes ?? null,
            ] as const,
        ),
        // A tool route cannot ask for more than the default.
        ...(plugin.getApiRoutes?.() ?? []).map(
          ({ method, path }) =>
            [method, `${method} /api/${plugin.id}${path}`, null] as const,
        ),
      ])
      .filter(([method]) => !WITHOUT_BODY.has(method))
      .map(([, key, limit]) => [key, limit] as const),
  );
}

describe("request body limits", () => {
  refuseNetwork();
  let dir: string;
  let plugins: RoutePlugin[];

  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), "request-body-limits-"));
    plugins = [
      ...(await resolveComposition(everything(dir))),
      ...newsletters(),
    ];
    // Registering the homeserver starts writing its configuration.
    await waitUntil(
      () => existsSync(join(dir, "tuwunel.toml")),
      "the homeserver configuration",
    );
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  test("every route that takes a body has a limit someone decided on", () => {
    const recorded = Object.entries(REQUEST_BODY_LIMITS).map(
      ([key, { maxBodyBytes }]) => [key, maxBodyBytes ?? null] as const,
    );
    expect(Object.fromEntries(bodyRoutes(plugins))).toEqual(
      Object.fromEntries(recorded),
    );
  });

  test("every limit holds the characters its route allows, however JSON writes them", () => {
    const tooTight = Object.entries(REQUEST_BODY_LIMITS).filter(
      ([, { characters, maxBodyBytes = DEFAULT_MAX_BODY_BYTES }]) =>
        characters !== undefined &&
        characters * JSON_BYTES_PER_CHARACTER + ENVELOPE_BYTES > maxBodyBytes,
    );
    expect(tooTight.map(([route]) => route)).toEqual([]);
  });

  test.each([
    ["as UTF-8", (json: string): string => json],
    [
      "in ASCII only, as some clients write JSON",
      (json: string): string =>
        json.replace(
          /[\u007f-\uffff]/g,
          (unit) => `\\u${unit.charCodeAt(0).toString(16).padStart(4, "0")}`,
        ),
    ],
  ])("an open entry at its limit syncs, sent %s", async (_name, write) => {
    const route = plugins
      .flatMap((plugin) => plugin.getWebRoutes?.() ?? [])
      .find(
        ({ path, method }) =>
          path === "/api/chat/continuity" && method === "POST",
      );
    if (!route) throw new Error("No continuity route");
    let dispatch: Dispatch | undefined;
    const manager = new ServerManager({
      logger: createSilentLogger("request-body-limits"),
      productionDistDir: dir,
      sharedImagesDir: dir,
      productionPort: 0,
      serve: (
        options,
      ): ReturnType<NonNullable<ServerManagerOptions["serve"]>> => {
        dispatch = (request): Response | Promise<Response> =>
          options.fetch(request, { requestIP: () => null });
        return { port: 0, stop: (): void => {} };
      },
      getRoutes: (): ReturnType<
        NonNullable<ServerManagerOptions["getRoutes"]>
      > => [
        {
          kind: "handler",
          ownerPluginId: "web-chat",
          fullPath: route.path,
          method: "POST",
          match: "exact",
          sharedHostAdmission: "admit",
          ...(route.maxBodyBytes && { maxBodyBytes: route.maxBodyBytes }),
          // Reads what the route reads, without a signed-in person.
          handler: async (request): Promise<Response> => {
            const sent = chatCanvasRequestSchema.parse(await request.json());
            return Response.json(sent.canvas?.value?.body.length);
          },
        },
      ],
    });
    await manager.start();
    if (!dispatch) throw new Error("The host served nothing");
    const body = write(
      JSON.stringify({
        expectedUserId: "alice",
        session: "thread",
        canvas: {
          revision: "",
          value: {
            entityType: "note",
            id: "meeting",
            baseContentHash: "first",
            body: '😀😀\n"'.repeat(chatCanvasLimit / 6).padEnd(chatCanvasLimit),
            folded: false,
            cursor: 0,
          },
        },
      }),
    );
    const response = await dispatch(
      new Request(`http://localhost${route.path}`, { method: "POST", body }),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toBe(chatCanvasLimit);
    await manager.stop();
  });

  // A package outside this composition would have routes nobody reviewed.
  test("every package that registers routes is in the composition", () => {
    const composed = new Set(plugins.map(({ packageName }) => packageName));
    const registrar =
      /\b(withWebRoutes|withApiRoutes|defineRoute|getWebRoutes|getApiRoutes|ownerRoutes|ownerServiceRoutes)\b/;
    const elsewhere = [
      ...new Bun.Glob(
        "{plugins,interfaces,entities,shell,shared,sites,packages}/*/src/**/*.{ts,tsx}",
      ).scanSync(REPO),
    ]
      .filter((path) => !path.includes("/src/test/"))
      .filter((path) => registrar.test(readFileSync(join(REPO, path), "utf8")))
      .map((path) => path.split("/").slice(0, 2).join("/"))
      .filter((directory) => {
        const { name } = JSON.parse(
          readFileSync(join(REPO, directory, "package.json"), "utf8"),
        );
        return !composed.has(name);
      });

    expect([...new Set(elsewhere)].sort()).toEqual([
      // What `brain package create` writes into a new package.
      "packages/brain-cli",
      // The public names of the route contract.
      "packages/brain-sdk",
      // Serves the forms of contact, quiz and Paperstage, which are here.
      "shared/forms",
      // Its AI provider settings, held to the default in owner-models.test.ts.
      "shell/core",
      // The route contract itself.
      "shell/plugins",
    ]);
  });
});
