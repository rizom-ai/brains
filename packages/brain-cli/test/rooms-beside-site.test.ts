import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { mkdir, mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport } from "@modelcontextprotocol/server";
import { createA2AInterface } from "@brains/a2a";
import { registerPackage, type App } from "@brains/app";
import { AuthService, authServiceOf } from "@brains/auth-service";
import { ENTITY_SHARING_EXTENSION_URI } from "@brains/contracts";
import { guestInterfaceType } from "@brains/contracts/chat";
import type { Shell } from "@brains/core";
import { keyFingerprint, signRequest } from "@brains/http-signatures";
import type { ToolContext } from "@brains/mcp-service";
import { instantiatePluginPackageDefinition } from "@brains/plugins";
import organizationSite from "@brains/site-organization";
import rizomTheme from "@brains/theme-rizom";
import { CallbackProgressReporter } from "@brains/utils/progress";
import { z } from "@brains/utils/zod";
import { createFullPresetApp } from "./helpers/full-preset-app";

/**
 * One whole brain that keeps a group's room beside a public site: its own
 * databases, accounts, Studio routes, tools, A2A endpoint and site build. What
 * two people keep for their group reaches them and nobody else.
 */

registerPackage("@brains/site-organization", organizationSite);
registerPackage("@brains/theme-rizom", rizomTheme);

const ORIGIN = "https://brain.test";
const PEER = "peer.example";

/** The publishing bundle is for posts: notes have no page or feed. */
const brainYaml = (directory: string): string => `brain: brain
bundleContract: capability-bundles-v1
anchor: team
kind: team
domain: brain.test
bundles: [core, media, automation, web, chat, site, publishing, team]
site:
  package: "@brains/site-organization"
  theme: "@brains/theme-rizom"
plugins:
  auth-service:
    issuer: ${ORIGIN}
  directory-sync:
    autoSync: false
    initialSync: false
    seedContent: false
  site-builder:
    autoRebuild: false
    sharedImagesDir: ${directory}/images
    workingDir: ${directory}/site-working
`;

/**
 * Words found in one record's title, text or address and nowhere else. Every
 * record also says COMMON, so one search could find them all.
 */
const COMMON = "harborside";
const WORDS = {
  publicNote: ["marigold", "tangerine"],
  publicPost: ["pemberton", "saffronwick"],
  sharedNote: ["lanternfish", "kelpworthy"],
  groupNote: ["quillwort", "zephyranthes"],
  groupPost: ["obsidianfern", "vellichor"],
};
const GROUP_WORDS = [...WORDS.groupNote, ...WORDS.groupPost];

const wordsIn = (text: string, words: readonly string[]): string[] =>
  words.filter((word) => text.toLowerCase().includes(word));

/** Nothing of the group's: no word of it, and not its address. */
function expectNoGroupRecord(text: string, where: string): void {
  expect(
    [
      ...wordsIn(text, GROUP_WORDS),
      ...[groupNoteId, groupPostId].filter((id) => text.includes(id)),
    ],
    `the group's record: ${where}`,
  ).toEqual([]);
}
/** Nothing of the group's or of what only people invited in read. */
function expectPublicOnly(text: string, where: string): void {
  expectNoGroupRecord(text, where);
  expect(wordsIn(text, WORDS.sharedNote), `not public: ${where}`).toEqual([]);
}
/** Whatever was asked did answer with this record: the path is a live one. */
function expectRecord(
  text: string,
  record: keyof typeof WORDS,
  where: string,
): void {
  expect(wordsIn(text, WORDS[record]), `${record}: ${where}`).not.toEqual([]);
}

let directory: string;
let app: App;
let shell: Shell;
let peer: AuthService;
/** In the group. */
let alice: string;
let bob: string;
/** Trusted, and in another group. */
let carol: string;
/** Signed in with a Public account. */
let guest: string;
/** The same, and in the group. */
let advisor: { cookie: string; personId: string; userId: string };
/** Ends the advisor's membership. */
let dismissAdvisor: () => Promise<unknown>;
let boardId: string;
let gardenId: string;
let groupNoteId: string;
let groupPostId: string;

const createdReply = z.object({ entityId: z.string() });

async function http(
  method: "GET" | "POST",
  path: string,
  cookie?: string,
  body?: unknown,
  headers: HeadersInit = {},
): Promise<Response> {
  const url = new URL(path, ORIGIN);
  const route = shell
    .getPluginWebRoutes()
    .find(
      ({ fullPath, definition }) =>
        fullPath === url.pathname && (definition.method ?? "GET") === method,
    );
  if (!route) throw new Error(`Missing ${method} ${path}`);
  return route.definition.handler(
    new Request(url, {
      method,
      headers: {
        Origin: ORIGIN,
        "Content-Type": "application/json",
        ...(cookie && { Cookie: cookie }),
        ...Object.fromEntries(new Headers(headers)),
      },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    }),
  );
}

/** What a member writes for the group, as Studio's editor sends it. */
async function keepForBoard(
  cookie: string,
  entityType: string,
  frontmatter: Record<string, unknown>,
  body: string,
): Promise<string> {
  const response = await http("POST", "/studio/api/entities", cookie, {
    entityType,
    frontmatter: { ...frontmatter, forGroup: "Board" },
    body,
  });
  const reply = await response.text();
  expect(response.status, reply).toBe(201);
  return createdReply.parse(JSON.parse(reply)).entityId;
}

beforeAll(async () => {
  // Under the package, not the system temp dir: the site's stylesheet imports
  // Tailwind, which resolves from the build's own directory.
  const cache = join(import.meta.dir, "..", ".cache");
  await mkdir(cache, { recursive: true });
  directory = await mkdtemp(join(cache, "rooms-beside-site-"));
  peer = new AuthService({
    storageDir: join(directory, "peer-auth"),
    issuer: `https://${PEER}`,
  });
  const peerJwks = await peer.getJwks();
  app = createFullPresetApp(directory, brainYaml(directory), (config) => ({
    ...config,
    shellConfig: {
      ...config.shellConfig,
      // Searched by its words: no model is asked for a vector.
      embedding: { enabled: false },
      // This site names no address for posts of its own accord.
      entityDisplay: {
        ...config.shellConfig?.entityDisplay,
        post: { label: "Post" },
      },
    },
    // The peer's keys are read from here: its host is in no DNS.
    plugins: (config.plugins ?? []).flatMap((plugin) =>
      plugin.id === "a2a"
        ? instantiatePluginPackageDefinition(
            createA2AInterface({
              fetch: async (): Promise<Response> => Response.json(peerJwks),
              resolveHostname: async () => ["93.184.216.34"],
            }),
            {},
            { name: "@brains/a2a", version: "0.0.0-test" },
            { pluginId: "a2a" },
          )
        : [plugin],
    ),
  }));
  await app.migrate();
  await app.initialize(
    { mode: "startup-check" },
    { migrationsCompleted: true },
  );
  shell = app.getShell();

  const auth = authServiceOf(shell.getAuthRegistry());
  const admin = await auth.createAuthSession();
  const account = async (
    displayName: string,
    role: "trusted" | "public",
  ): Promise<{ cookie: string; personId: string; userId: string }> => {
    const user = await auth.createUser({ displayName, role, status: "active" });
    return {
      userId: user.userId,
      cookie: (await auth.createAuthSession(user.userId)).cookie,
      personId: user.personId,
    };
  };
  const [first, second, outsider, visitor] = [
    await account("Alice", "trusted"),
    await account("Bob", "trusted"),
    await account("Carol", "trusted"),
    await account("Guest", "public"),
  ];
  alice = first.cookie;
  bob = second.cookie;
  carol = outsider.cookie;
  guest = visitor.cookie;
  advisor = await account("Advisor", "public");
  const group = async (name: string, members: string[]): Promise<string> => {
    const { id } = await auth.peopleGroups.apply(admin.subject, {
      action: "create",
      name,
    });
    for (const personId of members)
      await auth.peopleGroups.apply(admin.subject, {
        action: "add-member",
        groupId: id,
        personId,
      });
    return id;
  };
  boardId = await group("Board", [
    first.personId,
    second.personId,
    advisor.personId,
  ]);
  dismissAdvisor = (): Promise<unknown> =>
    auth.peopleGroups.apply(admin.subject, {
      action: "remove-member",
      groupId: boardId,
      personId: advisor.personId,
    });
  gardenId = await group("Garden", [outsider.personId]);
  const peerKey = peerJwks.keys.find((key) => key.alg === "EdDSA");
  if (!peerKey) throw new Error("Expected the peer's A2A key");
  await auth.grantA2APeerTrust({
    domain: PEER,
    keyFingerprint: keyFingerprint(peerKey),
    grantedLevel: "trusted",
  });

  const entityService = shell.getEntityService();
  const published = "status: published\npublishedAt: 2026-01-02T00:00:00.000Z";
  for (const [entityType, id, markdown] of [
    [
      "note",
      "marigold-harvest",
      `---\ntitle: Marigold harvest\n---\nThe tangerine ledger, ${COMMON}.\n`,
    ],
    [
      "note",
      "lanternfish-rota",
      `---\ntitle: Lanternfish rota\nvisibility: shared\n---\nA kelpworthy week, ${COMMON}.\n`,
    ],
    [
      "post",
      "pemberton-almanac",
      `---\ntitle: Pemberton almanac\nslug: pemberton-almanac\n${published}\nexcerpt: A saffronwick year\nauthor: Team\n---\nThe saffronwick essay, ${COMMON}.\n`,
    ],
  ] as const)
    await entityService.createEntityFromMarkdown({
      input: { entityType, id, markdown },
    });
  groupNoteId = await keepForBoard(
    alice,
    "note",
    { title: "Quillwort minutes" },
    `The zephyranthes budget, ${COMMON}.`,
  );
  // Published in every way but who it is for. An Admin writes posts here.
  groupPostId = await keepForBoard(
    admin.cookie,
    "post",
    {
      title: "Obsidianfern essay",
      slug: "obsidianfern-essay",
      status: "published",
      publishedAt: "2026-01-03T00:00:00.000Z",
      excerpt: "A vellichor year",
      author: "Team",
    },
    `The vellichor essay, ${COMMON}.`,
  );
}, 120_000);

afterAll(async () => {
  await app.stop();
  await rm(directory, { recursive: true, force: true });
});

describe("a group's record beside a public site", () => {
  it("is there: both members open it in Studio, and find it among what is shared with them", async () => {
    for (const cookie of [alice, bob]) {
      const note = await http(
        "GET",
        `/studio/api/entities?type=note&id=${groupNoteId}`,
        cookie,
      );
      expect(note.status).toBe(200);
      expect(await note.text()).toContain("zephyranthes budget");
      const post = await http(
        "GET",
        `/studio/api/entities?type=post&id=${groupPostId}`,
        cookie,
      );
      expect(post.status).toBe(200);
      expect(await post.text()).toContain("vellichor essay");
      const received = await (
        await http("GET", "/studio/api/shared-records", cookie)
      ).text();
      expectRecord(received, "groupNote", "shared-records");
      expectRecord(received, "groupPost", "shared-records");
    }
  });

  describe("read from the store", () => {
    it.each(["public", "shared"] as const)(
      "is in no read at %s scope",
      async (visibilityScope) => {
        const service = shell.getEntityService();
        const filter = { visibilityScope };
        for (const [entityType, id, open] of [
          ["note", groupNoteId, "marigold-harvest"],
          ["post", groupPostId, "pemberton-almanac"],
        ] as const) {
          for (const source of [true, false]) {
            const request = { entityType, visibilityScope, source };
            expect(await service.getEntity({ ...request, id })).toBeNull();
            expect(await service.getEntityRaw({ ...request, id })).toBeNull();
            expect(
              await service.getEntity({ ...request, id: open }),
            ).not.toBeNull();
          }
          const listed = await service.listEntities({
            entityType,
            options: { filter },
          });
          const ids = {
            note: {
              public: ["marigold-harvest"],
              shared: ["lanternfish-rota", "marigold-harvest"],
            },
            post: {
              public: ["pemberton-almanac"],
              shared: ["pemberton-almanac"],
            },
          }[entityType][visibilityScope];
          expect(listed.map((entity) => entity.id).sort()).toEqual(ids);
          expect(
            await service.countEntities({ entityType, options: { filter } }),
          ).toBe(ids.length);
          const tree = await service.queryEntityHierarchy({
            entityType,
            visibilityScope,
            includeDescendants: true,
            limit: 100,
            offset: 0,
          });
          expect(tree.totalEntities).toBe(ids.length);
          expect(tree.entities.map(({ entity }) => entity.id).sort()).toEqual(
            ids,
          );
        }
        for (const query of [COMMON, ...GROUP_WORDS]) {
          const text = JSON.stringify(
            await service.search({ query, options: { visibilityScope } }),
          );
          expectNoGroupRecord(text, `search ${query}`);
          if (query === COMMON) expectRecord(text, "publicNote", "search");
        }
      },
    );
  });

  describe("asked through the brain's own tools", () => {
    const caller = (context: Partial<ToolContext>): ToolContext => ({
      interfaceType: "test",
      actor: { kind: "user", userId: "outsider" },
      ...context,
    });
    const tool = async (
      name: string,
      input: Record<string, unknown>,
      context: ToolContext,
    ): Promise<string> => {
      const registered = shell
        .getMCPService()
        .listTools()
        .find((one) => one.tool.name === name);
      if (!registered) throw new Error(`No tool ${name}`);
      return JSON.stringify(await registered.tool.handler(input, context));
    };
    /** Every read tool, for every way of naming the record. */
    async function askAll(context: ToolContext): Promise<string> {
      const answers: string[] = [];
      for (const entityType of ["note", "post"])
        answers.push(await tool("system_list", { entityType }, context));
      for (const [entityType, id] of [
        ["note", groupNoteId],
        ["post", groupPostId],
        ["note", "Quillwort minutes"],
        ["post", "Obsidianfern essay"],
      ]) {
        const answer = await tool("system_get", { entityType, id }, context);
        expect(answer).toContain('"success":false');
        // It names what was asked for; what it holds is never told.
        expect(wordsIn(answer, ["zephyranthes", "vellichor"])).toEqual([]);
      }
      for (const query of [COMMON, ...GROUP_WORDS])
        for (const scope of [
          { kind: "all" },
          { kind: "type", entityType: "note" },
          { kind: "type", entityType: "post" },
        ])
          answers.push(
            await tool("system_search", { query, scope, minScore: 0 }, context),
          );
      return answers.join("\n");
    }

    it("is told to no public caller, a visitor's Ask included", async () => {
      for (const context of [
        caller({ userPermissionLevel: "public" }),
        caller({
          interfaceType: guestInterfaceType,
          actor: { kind: "agent", agentId: "brain-agent" },
          userPermissionLevel: "public",
          isAnchor: false,
        }),
      ]) {
        const answers = await askAll(context);
        expectPublicOnly(answers, context.interfaceType);
        expectRecord(answers, "publicNote", context.interfaceType);
        expectRecord(answers, "publicPost", context.interfaceType);
      }
      // Further reading under a visitor's answer searches this way.
      expectPublicOnly(
        JSON.stringify(
          await shell.getEntityService().search({
            query: COMMON,
            options: { visibilityScope: "public", publishedOnly: true },
          }),
        ),
        "further reading",
      );
    });

    it("is told to no trusted caller outside the group, in another group's room neither", async () => {
      for (const context of [
        caller({ userPermissionLevel: "trusted" }),
        caller({ userPermissionLevel: "trusted", readerGroupId: gardenId }),
      ]) {
        const answers = await askAll(context);
        expectNoGroupRecord(answers, String(context.readerGroupId));
        expectRecord(answers, "publicNote", "trusted");
        expectRecord(answers, "sharedNote", "trusted");
      }
    });

    it("is told in the group's own room", async () => {
      const room = caller({
        userPermissionLevel: "trusted",
        readerGroupId: boardId,
      });
      expect(
        await tool(
          "system_get",
          { entityType: "note", id: "Quillwort minutes" },
          room,
        ),
      ).toContain("zephyranthes budget");
    });

    it.each(["public", "trusted"] as const)(
      "is no MCP resource at %s level, where entries are none",
      async (level) => {
        const mcp = shell.getMCPService();
        mcp.setProtocolMode("debug");
        const server = mcp.createMcpServer(level);
        const client = new Client({ name: "outsider", version: "1.0.0" });
        const [clientEnd, serverEnd] = InMemoryTransport.createLinkedPair();
        await server.connect(serverEnd);
        await client.connect(clientEnd);
        try {
          for (const uri of [
            "entity://note",
            `entity://note/${groupNoteId}`,
            `entity://post/${groupPostId}`,
          ])
            await expect(client.readResource({ uri })).rejects.toThrow(
              "Method not found",
            );
        } finally {
          await client.close();
          await server.close();
        }
      },
    );
  });

  describe("in Studio", () => {
    const studio = async (
      path: string,
      cookie: string,
      body?: unknown,
    ): Promise<{ status: number; text: string }> => {
      const response = await http(
        body === undefined ? "GET" : "POST",
        `/studio/api/${path}`,
        cookie,
        body,
      );
      return { status: response.status, text: await response.text() };
    };

    it("is on no page of a trusted person outside the group", async () => {
      for (const path of [
        "entities?type=note",
        "entities?type=post",
        "hierarchy?type=note",
        "hierarchy?type=post",
        "types",
        "home",
        "shared-records",
        `palette?q=${COMMON}`,
        ...GROUP_WORDS.map((word) => `palette?q=${word}`),
        "published-records?type=note",
        "published-records?type=post",
      ]) {
        const { status, text } = await studio(path, carol);
        expect(status, path).toBe(200);
        expectNoGroupRecord(text, path);
        if (
          /^(entities|hierarchy|published-records)\?type=note|harborside/.test(
            path,
          )
        )
          expectRecord(text, "publicNote", path);
      }
      for (const [type, id] of [
        ["note", groupNoteId],
        ["post", groupPostId],
      ] as const) {
        // Asked for by its address, it answers as an entry that never was.
        for (const page of ["entities", "schema", "published-records"]) {
          const [kept, absent] = [
            await studio(`${page}?type=${type}&id=${id}`, carol),
            await studio(`${page}?type=${type}&id=never-was`, carol),
          ];
          // A refusal names the address asked for, and nothing else differs.
          expect(
            { ...kept, text: kept.text.replaceAll(id, "never-was") },
            page,
          ).toEqual(absent);
        }
        expect(
          (await studio(`entities?type=${type}&id=${id}`, carol)).status,
        ).toBe(404);
      }
      const related = await studio("related-entries", carol, { query: COMMON });
      expect(related.status).toBe(200);
      expectRecord(related.text, "sharedNote", "related-entries");
      expectNoGroupRecord(related.text, "related-entries");
    });

    it("is on no page of a Public account", async () => {
      for (const path of [
        "types",
        "shared-records",
        "published-records?type=note",
        "published-records?type=post",
      ]) {
        const { status, text } = await studio(path, guest);
        expect(status, path).toBe(200);
        expectPublicOnly(text, path);
      }
      expectRecord(
        (await studio("published-records?type=note", guest)).text,
        "publicNote",
        "published library",
      );
      for (const path of [
        `published-records?type=note&id=${groupNoteId}`,
        `published-records?type=post&id=${groupPostId}`,
      ])
        expect((await studio(path, guest)).status).toBe(404);
      for (const path of [
        "entities?type=note",
        `entities?type=note&id=${groupNoteId}`,
        "hierarchy?type=note",
        `palette?q=${COMMON}`,
      ])
        expect((await studio(path, guest)).status).toBe(403);
    });

    it("is found by a member searching what is shared with them, and by nobody else", async () => {
      const search = { query: COMMON, mode: "keyword" };
      expectRecord(
        (await studio("shared-search", bob, search)).text,
        "groupNote",
        "a member's search",
      );
      for (const cookie of [carol, guest])
        for (const query of [COMMON, ...GROUP_WORDS]) {
          const { status, text } = await studio("shared-search", cookie, {
            ...search,
            query,
          });
          expect(status).toBe(200);
          expect(JSON.parse(text)).toMatchObject({ records: [] });
        }
    });
  });

  it("is in no page the brain serves to a visitor, a Public account or a trusted outsider", async () => {
    const served: string[] = [];
    for (const { fullPath, definition } of shell.getPluginWebRoutes()) {
      if ((definition.method ?? "GET") !== "GET") continue;
      for (const [who, cookie] of [
        ["visitor", undefined],
        ["guest", guest],
        ["carol", carol],
      ] as const) {
        const response = await definition.handler(
          new Request(new URL(fullPath, ORIGIN), {
            headers: cookie ? { Cookie: cookie } : {},
          }),
        );
        if (response.headers.get("content-type")?.includes("event-stream")) {
          await response.body?.cancel();
          continue;
        }
        const text = await response.text();
        if (response.ok) served.push(`${who} ${fullPath}`);
        if (who === "carol") expectNoGroupRecord(text, `${who} ${fullPath}`);
        else expectPublicOnly(text, `${who} ${fullPath}`);
      }
    }
    // The pages that show entries did answer, so there was something to read.
    expect(served).toEqual(
      expect.arrayContaining([
        "visitor /dashboard",
        "visitor /.well-known/agent-card.json",
        "visitor /.well-known/agent-directory.json",
        "guest /studio/api/types",
        "carol /studio/api/home",
      ]),
    );
  });

  // Last of those that ask as people: the advisor's membership ends in it.
  describe("for a guest, a Public account in the group", () => {
    const tool = async (
      name: string,
      input: Record<string, unknown>,
      more: Partial<ToolContext> = {},
    ): Promise<string> => {
      // As the model of a Public caller's turn is offered it.
      const registered = shell
        .getMCPService()
        .listToolsForPermissionLevel("public")
        .find((one) => one.tool.name === name);
      if (!registered) throw new Error(`No tool ${name}`);
      return JSON.stringify(
        await registered.tool.handler(input, {
          interfaceType: "mcp",
          actor: { kind: "user", userId: advisor.userId },
          userPermissionLevel: "public",
          onlyAskerReads: true,
          noteGroupRecords: () => {},
          ...more,
        }),
      );
    };
    const everything = async (
      more: Partial<ToolContext> = {},
    ): Promise<string> =>
      (
        await Promise.all([
          tool("system_list", { entityType: "note" }, more),
          tool("system_list", { entityType: "post" }, more),
          tool(
            "system_search",
            { query: COMMON, scope: { kind: "all" }, minScore: 0 },
            more,
          ),
          tool(
            "system_get",
            { entityType: "note", id: "lanternfish-rota" },
            more,
          ).then((answer) => {
            expect(answer).toContain('"success":false');
            return "";
          }),
        ])
      ).join("\n");
    const page = async (
      path: string,
      body?: unknown,
    ): Promise<{ status: number; text: string }> => {
      const response = await http(
        body === undefined ? "GET" : "POST",
        `/studio/api/${path}`,
        advisor.cookie,
        body,
      );
      return { status: response.status, text: await response.text() };
    };
    const search = { query: COMMON, mode: "keyword" };

    it("is told in a conversation only they read, and nothing that is shared", async () => {
      const answers = await everything();
      for (const record of [
        "groupNote",
        "groupPost",
        "publicNote",
        "publicPost",
      ] as const)
        expectRecord(answers, record, "a guest's conversation");
      expect(wordsIn(answers, WORDS.sharedNote)).toEqual([]);
      expect(
        await tool("system_get", { entityType: "note", id: groupNoteId }),
      ).toContain("zephyranthes budget");
      // Where others read along it is anyone's Public answer.
      expectPublicOnly(
        await everything({ actorPermissionLevel: "public" }),
        "a guest among others",
      );
    });

    it("is offered them no tool that writes", () => {
      const offered = shell
        .getMCPService()
        .listToolsForPermissionLevel("public")
        .map(({ tool: { name } }) => name);
      expect(
        ["system_create", "system_update", "system_delete"].filter((name) =>
          offered.includes(name),
        ),
      ).toEqual([]);
    });

    it("is in Studio what is shared with them, whose other pages stay closed", async () => {
      const received = (await page("shared-records")).text;
      expectRecord(received, "groupNote", "shared-records");
      expect(wordsIn(received, WORDS.sharedNote)).toEqual([]);
      const found = (await page("shared-search", search)).text;
      expectRecord(found, "groupNote", "shared-search");
      expect(wordsIn(found, WORDS.sharedNote)).toEqual([]);
      for (const path of [
        "entities?type=note",
        `entities?type=note&id=${groupNoteId}`,
        "hierarchy?type=note",
        "home",
        `palette?q=${COMMON}`,
      ])
        expect((await page(path)).status, path).toBe(403);
      for (const path of [
        "types",
        "published-records?type=note",
        "published-records?type=post",
      ])
        expectPublicOnly((await page(path)).text, path);
    });

    it("ends with the next request once they leave", async () => {
      await dismissAdvisor();
      expectPublicOnly(await everything(), "after leaving");
      expectPublicOnly((await page("shared-records")).text, "after leaving");
      expectPublicOnly(
        (await page("shared-search", search)).text,
        "after leaving",
      );
    });
  });

  describe("on the built site", () => {
    /** Every file under a directory, by its path from there. */
    async function filesIn(root: string): Promise<Map<string, string>> {
      const entries = await readdir(root, {
        recursive: true,
        withFileTypes: true,
      });
      return new Map(
        await Promise.all(
          entries
            .filter((entry) => entry.isFile())
            .map(async (entry): Promise<[string, string]> => {
              const path = join(entry.parentPath, entry.name);
              return [
                path.slice(root.length + 1),
                await readFile(path, "utf8"),
              ];
            }),
        ),
      );
    }

    // A preview shows drafts, but only of what is public.
    it.each(["production", "preview"] as const)(
      "is in no file of the %s build",
      async (environment) => {
        const build = shell
          .getJobQueueService()
          .getHandler("site-builder:site-build");
        const progress = CallbackProgressReporter.from(async () => {});
        if (!build || !progress) throw new Error("No site build");
        const outputDir = join(directory, `site-${environment}`);
        expect(
          await build.process(
            {
              environment,
              outputDir,
              workingDir: join(directory, "site-working"),
            },
            `${environment}-build`,
            progress,
            new AbortController().signal,
          ),
        ).toMatchObject({ success: true });

        const files = await filesIn(outputDir);
        for (const [path, text] of files)
          expectPublicOnly(`${path}\n${text}`, path);
        for (const path of [
          "posts/index.html",
          "posts/pemberton-almanac/index.html",
          "feed.xml",
          "sitemap.xml",
        ])
          expectRecord(files.get(path) ?? "", "publicPost", path);
      },
      120_000,
    );
  });

  describe("asked by another brain", () => {
    async function ask(data: unknown, signed: boolean): Promise<string> {
      const body = JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "message/send",
        params: {
          message: {
            kind: "message",
            messageId: "msg-1",
            role: "user",
            parts: [{ kind: "data", data }],
          },
        },
      });
      const headers = new Headers({
        "Content-Type": "application/json",
        "X-A2A-Extensions": ENTITY_SHARING_EXTENSION_URI,
      });
      if (signed) {
        const key = await peer.getA2ASigningKey();
        await signRequest(
          { method: "POST", url: `${ORIGIN}/a2a`, headers, body },
          key.privateJwk,
          key.keyId,
        );
      }
      const route = shell
        .getPluginWebRoutes()
        .find(
          ({ fullPath, definition }) =>
            fullPath === "/a2a" && definition.method === "POST",
        );
      if (!route) throw new Error("No A2A endpoint");
      const response = await route.definition.handler(
        new Request(`${ORIGIN}/a2a`, { method: "POST", headers, body }),
      );
      return `${response.status} ${await response.text()}`;
    }
    const notFound = '404 {"error":"Not found"}';

    it("is not given to a peer this brain trusts", async () => {
      const listed = await ask({ op: "list" }, true);
      expectRecord(listed, "sharedNote", "list");
      expectNoGroupRecord(listed, "list");
      expectRecord(
        await ask(
          { op: "get", entityType: "note", id: "lanternfish-rota" },
          true,
        ),
        "sharedNote",
        "get",
      );
      for (const [entityType, id] of [
        ["note", groupNoteId],
        ["post", groupPostId],
      ]) {
        expect(await ask({ op: "get", entityType, id }, true)).toBe(notFound);
        expect(
          await ask({ op: "resolve", entityType, id, shared: true }, true),
        ).toBe(notFound);
      }
      for (const query of [COMMON, ...GROUP_WORDS]) {
        const found = await ask({ op: "search", query }, true);
        expect(found).toStartWith("200");
        expectNoGroupRecord(found, `search ${query}`);
        if (query === COMMON) expectRecord(found, "sharedNote", "search");
      }
    });

    it("is not given to a brain it does not know", async () => {
      expect(await ask({ op: "list" }, false)).toBe(notFound);
      for (const [entityType, id] of [
        ["note", groupNoteId],
        ["post", groupPostId],
      ]) {
        expect(await ask({ op: "get", entityType, id }, false)).toBe(notFound);
        expect(
          await ask({ op: "resolve", entityType, id, shared: true }, false),
        ).toBe(notFound);
      }
      expectRecord(
        await ask(
          { op: "resolve", entityType: "post", id: "pemberton-almanac" },
          false,
        ),
        "publicPost",
        "resolve",
      );
      const found = await ask({ op: "search", query: COMMON }, false);
      expectRecord(found, "publicNote", "search");
      expectPublicOnly(found, "search");
    });
  });
});
