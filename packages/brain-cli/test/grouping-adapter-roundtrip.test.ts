import { asJustOpened } from "./helpers/just-opened";
import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { createClient } from "@libsql/client";
import { generateMarkdown } from "@brains/utils/markdown-frontmatter";
import { computeContentHash } from "@brains/utils/hash";
import { PermissionService } from "@brains/templates";
import { projectId, studioContextOn, studioPlugin } from "@brains/studio/test";
import { DirectorySync, type ImportResult } from "@brains/directory-sync";
import {
  authServiceOf,
  authServicePlugin,
  type AuthService,
} from "@brains/auth-service";
import { z } from "@brains/utils/zod";

const editorEntitySchema = z.object({
  entity: z.object({
    frontmatter: z.record(z.string(), z.unknown()),
    body: z.string(),
    contentHash: z.string(),
  }),
});
import { mkdir, readFile, writeFile } from "node:fs/promises";
import {
  EntityRegistry,
  EntityService,
  ProjectionJsonObjectSchema,
  type ProjectionWriteIntent,
} from "@brains/entity-service";
import { migrateEntities } from "@brains/entity-service/migrate";
import opportunityPackage from "@brains/opportunity";
import notePackage, { noteSchema } from "@brains/note";
import { declaredType } from "./helpers/declared-type";
import blogPackage, { blogPostSchema } from "@brains/blog";
import calendarPackage from "@brains/calendar";
import conversationMemoryPackage from "@brains/conversation-memory";
import { createActionBoardPlugins } from "./helpers/action-board-plugins";
import { instantiatePluginPackageDefinition } from "@brains/plugins";
import {
  createMockShell,
  isDeclaredEntityType,
  registerAll,
} from "@brains/plugins/test";
import webdavPackage from "@brains/webdav";
import {
  createSilentLogger,
  createTestDirectory,
  createMockProgressReporter,
} from "@brains/test-utils";
import { createRefusingEmbeddingService } from "@brains/entity-service/test";

const clients = {
  key: "clients",
  label: "Clients",
  field: "clients",
  types: ["note", "post"],
};
const query = { grouping: "clients", entityTypes: ["note", "post"] };
const contributors = [...clients.types, "review", "assignment", "milestone"];

type GroupActions = NonNullable<
  ConstructorParameters<typeof PermissionService>[0]
>["groupActions"];

/** The brain's drive on the same shell, signed in to as one of its people. */
async function openDrive(
  shell: ReturnType<typeof createMockShell>,
  auth: AuthService,
  userId: string,
): Promise<(method: string, file: string, body: string) => Promise<Response>> {
  const { cookie } = await auth.createAuthSession(userId);
  const issued = await auth.handleRequest(
    new Request("https://studio.test/auth/account/mutations", {
      method: "POST",
      headers: {
        Cookie: cookie,
        Origin: "https://studio.test",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        action: "createAppPassword",
        confirmation: "createAppPassword",
        label: "Laptop",
        access: "write",
      }),
    }),
  );
  const { username, password } = z
    .looseObject({
      appPassword: z.object({ username: z.string(), password: z.string() }),
    })
    .parse(await issued.json()).appPassword;
  const plugins = instantiatePluginPackageDefinition(
    webdavPackage,
    {},
    { name: "@brains/webdav", version: "0.0.0" },
    { pluginId: "webdav" },
  );
  await registerAll(shell, plugins);
  const routes = plugins.flatMap((plugin) => plugin.getWebRoutes?.() ?? []);
  return async (method, file, body) => {
    const route = routes.find((one) => one.method === method);
    if (!route) throw new Error(`No ${method} route`);
    return route.handler(
      new Request(`https://studio.test/dav/${file}`, {
        method,
        headers: { authorization: `Basic ${btoa(`${username}:${password}`)}` },
        body,
      }),
    );
  };
}

describe("Clients through the real Note and BlogPost adapters", () => {
  const services: EntityService[] = [];
  const registries = new Map<EntityService, EntityRegistry>();
  const cleanups: Array<() => Promise<void>> = [];
  afterEach(async () => {
    for (const service of services.splice(0)) service.close();
    registries.clear();
    for (const cleanup of cleanups.splice(0)) await cleanup();
  });
  async function open(
    directory: string,
    enabled: boolean,
  ): Promise<EntityService> {
    const dbConfig = { url: `file:${directory}/entities.db` };
    await migrateEntities(dbConfig, createSilentLogger());
    const registry = EntityRegistry.createFresh(createSilentLogger());
    {
      // The declared note, as the canonical brain installs it.
      const note = declaredType(notePackage, "@brains/note", "note");
      registry.registerEntityType("note", note.schema, note.adapter);
    }
    // The declared post, as the canonical brain installs it.
    const post = declaredType(blogPackage, "@brains/blog", "blog");
    registry.registerEntityType("post", post.schema, post.adapter);
    if (enabled) registry.registerGrouping(clients);
    const service = EntityService.createFresh({
      dbConfig,
      embeddingDbConfig: { url: `file:${directory}/embeddings.db` },
      entityRegistry: registry,
      logger: createSilentLogger(),
      jobQueueService: createMockShell().getJobQueueService(),
      embeddingsEnabled: false,
      embeddingService: createRefusingEmbeddingService(),
    });
    registries.set(service, registry);
    services.push(service);
    await service.initialize();
    return service;
  }
  async function editor(
    service: EntityService,
    adminWrites = false,
    onSession?: (
      auth: AuthService,
      role: "admin" | "trusted" | "public",
      userId: string,
    ) => void,
    chat = false,
    onShell?: (shell: ReturnType<typeof createMockShell>) => void,
    groupActions?: GroupActions,
  ): Promise<
    (
      method: string,
      path: string,
      body?: unknown,
      role?: "admin" | "trusted" | "public" | null,
    ) => Promise<Response>
  > {
    const levels = new Map<string, "admin" | "trusted" | "public">();
    const shell = createMockShell({
      entityService: service,
      // Who is signed in, as the runtime looks an account up.
      resolvePrincipal: async (actor) => {
        const level =
          actor.kind === "user" ? levels.get(actor.userId) : undefined;
        return actor.kind === "user" && level
          ? { userId: actor.userId, permissionLevel: level }
          : null;
      },
    });
    onShell?.(shell);
    if (chat)
      spyOn(shell, "hasPlugin").mockImplementation((id) => id === "web-chat");
    const registry = registries.get(service);
    if (!registry) throw new Error("Missing registry");
    spyOn(shell, "getEntityRegistry").mockReturnValue(registry);
    spyOn(shell, "getPermissionService").mockReturnValue(
      new PermissionService({
        entityActions: {
          "grouping-definitions": {
            create: "admin",
            update: "admin",
            delete: "admin",
            publish: "never",
          },
          "*": {
            create: adminWrites ? "admin" : "trusted",
            update: adminWrites ? "admin" : "trusted",
            delete: adminWrites ? "admin" : "trusted",
            extract: "never",
            publish: "admin",
          },
        },
        ...(groupActions && { groupActions }),
      }),
    );
    const authDirectory = await createTestDirectory();
    const auth = authServicePlugin({ storageDir: authDirectory.dir });
    await auth.register(shell);
    cleanups.push(async (): Promise<void> => {
      await auth.shutdown?.();
      await authDirectory.cleanup();
    });
    const sessions = new Map<string, string>();
    const accounts = new Map<string, string>();
    for (const role of ["admin", "trusted", "public"] as const) {
      const user = await authServiceOf(shell.getAuthRegistry()).createUser({
        displayName: `${role} editor`,
        role,
      });
      const session = await authServiceOf(
        shell.getAuthRegistry(),
      ).createAuthSession(user.userId);
      sessions.set(role, session.cookie);
      accounts.set(role, user.userId);
      levels.set(user.userId, role);
      onSession?.(authServiceOf(shell.getAuthRegistry()), role, user.userId);
    }
    // Core-only cases use static declarations. UI cases instead author a
    // definitions document as fixture setup, before making any Studio requests.
    const declarations = registry.getGroupings();
    registry.replaceGroupings([]);
    const plugin = studioPlugin();
    await plugin.register(shell);
    await plugin.finalizeRegistration();
    if (
      declarations.length &&
      !(await service.getEntityRaw({
        source: true,
        entityType: "grouping-definitions",
        id: "grouping-definitions",
        visibilityScope: "shared",
      }))
    ) {
      await service.createEntityFromMarkdown({
        input: {
          entityType: "grouping-definitions",
          id: "grouping-definitions",
          markdown: generateMarkdown(
            {
              visibility: "shared",
              groupings: Object.fromEntries(
                declarations.map(({ key, label }) => [
                  key,
                  { label, multiple: true },
                ]),
              ),
            },
            "",
          ),
        },
      });
    }
    await service.reprojectRegisteredGroupings();
    const routes = plugin.getWebRoutes();
    return async (method, path, sent, role = "trusted"): Promise<Response> => {
      const body = await asJustOpened(service, method, path, sent);
      const route = routes.find(
        (entry) =>
          entry.method === method &&
          entry.path === `/studio/api/${path.split("?")[0]}`,
      );
      if (!route) throw new Error(`Missing route ${path}`);
      return route.handler(
        new Request(`https://studio.test/studio/api/${path}`, {
          method,
          headers: {
            Cookie: role === null ? "" : (sessions.get(role) ?? ""),
            // As Studio's pages send it: who the page was drawn for.
            ...(role !== null && {
              "X-Studio-Principal": accounts.get(role) ?? "",
            }),
            "Content-Type": "application/json",
            Origin: "https://studio.test",
          },
          ...(body !== undefined && { body: JSON.stringify(body) }),
        }),
      );
    };
  }
  test("starting a project moves a restricted opportunity into play and indexes the exact value without widening access", async () => {
    const directory = await createTestDirectory();
    cleanups.push(directory.cleanup);
    const service = await open(directory.dir, false);
    const entry = declaredType(
      opportunityPackage,
      "@brains/opportunity",
      "opportunity",
    );
    registries
      .get(service)
      ?.registerEntityType("opportunity", entry.schema, entry.adapter);
    const request = await editor(service, false, undefined, true);
    const id = "harbor-call";
    const value = "Harbor + #2";
    await service.createEntityFromMarkdown({
      input: {
        entityType: "opportunity",
        id,
        markdown: generateMarkdown(
          {
            title: "Different title",
            status: "watch",
            kind: "grant",
            applicant: "foundation",
            visibility: "restricted",
            nextStep: "Read the terms",
          },
          "Keep the terms.",
        ),
      },
    });
    const path = `entities?type=opportunity&id=${id}`;
    const { entity } = editorEntitySchema.parse(
      await (await request("GET", path, undefined, "admin")).json(),
    );
    const change = await request(
      "PUT",
      "entities",
      {
        entityType: "opportunity",
        id,
        baseContentHash: entity.contentHash,
        body: entity.body,
        frontmatter: { ...entity.frontmatter, status: "in", projects: [value] },
      },
      "admin",
    );
    expect(change.status).toBe(200);
    expect(
      await (await request("GET", path, undefined, "admin")).json(),
    ).toMatchObject({
      entity: {
        frontmatter: {
          status: "in",
          projects: [value],
          nextStep: "Read the terms",
        },
        body: expect.stringContaining("Keep the terms."),
      },
    });
    for (const visibilityScope of ["shared", "restricted"] as const) {
      const members = await service.queryGroupingMembers({
        grouping: "projects",
        entityTypes: ["opportunity"],
        value,
        visibilityScope,
      });
      expect(members.total).toBe(visibilityScope === "restricted" ? 1 : 0);
    }
  });
  test("Home lists only readable briefs and carries one without losing its next step or instructions", async () => {
    const directory = await createTestDirectory();
    cleanups.push(directory.cleanup);
    const service = await open(directory.dir, false);
    let user = "";
    const request = await editor(
      service,
      false,
      (_auth, role, id) => {
        if (role === "trusted") user = id;
      },
      true,
    );
    expect(await (await request("GET", "types")).json()).toMatchObject({
      workspaces: expect.arrayContaining([
        expect.objectContaining({ id: "studio:projects", section: "work" }),
      ]),
    });
    const saved = {
      goal: "Submit",
      grouping: "projects",
      phase: "active",
      nextStep: "Check dates",
    };
    for (const visibility of ["shared", "restricted"] as const) {
      const response = await request(
        "POST",
        "entities",
        {
          entityType: "project",
          frontmatter: {
            ...saved,
            visibility,
            value: visibility,
            title: visibility,
          },
          body: "Keep the terms.",
        },
        "admin",
      );
      expect(response.status).toBe(201);
    }
    const list = await request(
      "GET",
      "hierarchy?type=project&scope=collection&limit=100",
    );
    const summary = await list.json();
    expect(summary).toMatchObject({
      total: 1,
      entities: [{ frontmatter: { ...saved, value: "shared" } }],
    });
    const id = z
      .object({ entities: z.array(z.object({ id: z.string() })) })
      .parse(summary).entities[0]?.id;
    if (!id) throw new Error("Missing project");
    const path = `entities?type=project&id=${id}`;
    const { entity } = z
      .object({
        entity: z.object({
          contentHash: z.string(),
          frontmatter: z.record(z.string(), z.unknown()),
          body: z.string(),
        }),
      })
      .parse(await (await request("GET", path)).json());
    const carry = (member: string): Promise<Response> =>
      request(
        "POST",
        "project-carrier",
        { id, action: "assign", member },
        "admin",
      );
    expect(entity.frontmatter["carrier"]).toBeUndefined();
    expect((await carry("user:missing")).status).toBe(400);
    expect((await carry(`user:${user}`)).status).toBe(200);
    expect(await (await request("GET", path)).json()).toMatchObject({
      entity: {
        frontmatter: { ...saved, carrier: [`user:${user}`] },
        body: expect.stringContaining("Keep the terms."),
      },
    });
  });
  test("a team member asks to carry a project and an admin decides from the Inbox", async () => {
    const directory = await createTestDirectory();
    cleanups.push(directory.cleanup);
    const service = await open(directory.dir, false);
    const users = new Map<string, string>();
    let shell: ReturnType<typeof createMockShell> | undefined;
    const request = await editor(
      service,
      false,
      (_auth, role, id) => {
        users.set(role, `user:${id}`);
      },
      true,
      (mock) => {
        shell = mock;
      },
    );
    const member = users.get("trusted");
    const admin = users.get("admin");
    const brief = {
      goal: "Submit",
      grouping: "projects",
      phase: "active",
      visibility: "shared",
    };
    const create = (
      value: string,
      role: "admin" | "trusted",
      carrier?: string,
    ): Promise<Response> =>
      request(
        "POST",
        "entities",
        {
          entityType: "project",
          frontmatter: {
            ...brief,
            value,
            title: value,
            ...(carrier ? { carrier: [carrier] } : {}),
          },
          body: "Keep the terms.",
        },
        role,
      );
    const created = await create("letters", "admin");
    expect(created.status).toBe(201);
    const { entityId: id } = z
      .object({ entityId: z.string() })
      .parse(await created.json());
    const path = `entities?type=project&id=${id}`;
    const read = async (): Promise<
      z.infer<typeof editorEntitySchema>["entity"]
    > =>
      editorEntitySchema.parse(await (await request("GET", path)).json())
        .entity;
    const act = async (
      action: string,
      role: "admin" | "trusted" = "trusted",
      to?: string,
    ): Promise<number> =>
      (
        await request(
          "POST",
          "project-carrier",
          { id, action, ...(to ? { member: to } : {}) },
          role,
        )
      ).status;
    const held = async (): Promise<unknown[]> => {
      const { frontmatter } = await read();
      return [frontmatter["carrier"], frontmatter["carrierRequest"]];
    };
    shell?.getInboxRegistry().finalize();
    const inbox = shell
      ?.getInboxRegistry()
      .listSources()
      .find((source) => source.sourceId === "project-carriers");
    if (!inbox) throw new Error("Missing project carrier inbox source");
    const decide = async (action: string): Promise<void> => {
      const item = (await inbox.list())[0];
      if (!item) throw new Error("Missing carry request");
      await inbox.act(item.id, action, { permissionLevel: "admin" });
    };

    // A save of the brief is not a way to claim or to ask.
    const opened = await read();
    await request("PUT", "entities", {
      entityType: "project",
      id,
      baseContentHash: opened.contentHash,
      body: opened.body,
      frontmatter: {
        ...opened.frontmatter,
        carrier: [member],
        carrierRequest: [member],
      },
    });
    expect(await held()).toEqual([undefined, undefined]);

    // Only an admin assigns or decides.
    expect(await act("assign")).toBe(403);
    expect(await act("approve")).toBe(403);
    expect(await act("decline")).toBe(403);
    expect(await inbox.list()).toEqual([]);

    expect(await act("ask")).toBe(200);
    expect(await held()).toEqual([undefined, [member]]);
    expect(await act("ask")).toBe(409);
    // The Projects list shows who asked, to everyone who reads the brief.
    expect(
      await (
        await request(
          "GET",
          "hierarchy?type=project&scope=collection&limit=100",
        )
      ).json(),
    ).toMatchObject({
      entities: [{ id, frontmatter: { carrierRequest: [member] } }],
    });
    expect(await inbox.list()).toMatchObject([
      {
        title: "trusted editor asks to carry letters",
        entityRef: { entityType: "project", entityId: id },
        actions: [
          { id: "approve", label: "Approve" },
          { id: "decline", label: "Decline" },
        ],
      },
    ]);

    await decide("decline");
    expect(await held()).toEqual([undefined, undefined]);
    expect(await inbox.list()).toEqual([]);

    expect(await act("ask")).toBe(200);
    expect(await act("withdraw", "admin")).toBe(409);
    expect(await act("withdraw")).toBe(200);
    expect(await held()).toEqual([undefined, undefined]);

    expect(await act("ask")).toBe(200);
    await decide("approve");
    expect(await held()).toEqual([[member], undefined]);
    expect(await inbox.list()).toEqual([]);
    expect((await read()).body).toContain("Keep the terms.");

    // The carrier lets go; nobody else's project is theirs to release.
    expect(await act("release")).toBe(200);
    expect(await held()).toEqual([undefined, undefined]);
    expect(await act("ask")).toBe(200);
    expect(await act("assign", "admin")).toBe(200);
    expect(await held()).toEqual([[admin], undefined]);
    expect(await act("release")).toBe(403);
    expect(await act("ask")).toBe(409);
    expect(await act("assign", "admin", "user:missing")).toBe(400);
    expect(await act("assign", "admin", member)).toBe(200);
    expect(await held()).toEqual([[member], undefined]);
    expect(await act("release", "admin")).toBe(200);
    expect(await held()).toEqual([undefined, undefined]);

    // A new brief names a carrier only when an admin writes it.
    expect((await create("posters", "trusted", member)).status).toBe(403);
    expect((await create("posters", "admin", "user:missing")).status).toBe(400);
    expect((await create("posters", "admin", member)).status).toBe(201);
  });
  test("no save sets who carries a project, from the drive or a new file, and its own file restores it", async () => {
    const directory = await createTestDirectory();
    cleanups.push(directory.cleanup);
    const service = await open(directory.dir, false);
    const users = new Map<string, string>();
    let shell: ReturnType<typeof createMockShell> | undefined;
    let auth: AuthService | undefined;
    const request = await editor(
      service,
      false,
      (opened, role, id) => {
        auth = opened;
        users.set(role, id);
      },
      true,
      (mock) => {
        shell = mock;
      },
    );
    if (!shell || !auth) throw new Error("No brain");
    const member = `user:${users.get("trusted")}`;
    const admin = `user:${users.get("admin")}`;
    const drive = await openDrive(shell, auth, users.get("trusted") ?? "");
    const created = await request(
      "POST",
      "entities",
      {
        entityType: "project",
        frontmatter: {
          title: "Harbor",
          goal: "Submit",
          grouping: "projects",
          value: "harbor",
          phase: "active",
          visibility: "shared",
          carrier: [admin],
        },
        body: "Keep the terms.",
      },
      "admin",
    );
    expect(created.status).toBe(201);
    const { entityId: id } = z
      .object({ entityId: z.string() })
      .parse(await created.json());
    const stored = async (
      projectId: string,
    ): Promise<{ metadata: Record<string, unknown>; content: string }> => {
      const found = await service.getEntityRaw({
        entityType: "project",
        id: projectId,
        visibilityScope: "shared",
        source: true,
      });
      if (!found) throw new Error("No project");
      return found;
    };

    const file = (await stored(id)).content;
    expect(file).toContain(admin);
    const claimed = await drive(
      "PUT",
      `project/${id}.md`,
      file.replace(admin, member).replace("Keep the terms.", "New terms."),
    );
    expect(claimed.status).toBeLessThan(300);
    // The client reads the file again: what it sent is not what was saved.
    expect(claimed.headers.get("etag")).toBeNull();
    const saved = await stored(id);
    expect(saved.metadata["carrier"]).toEqual([admin]);
    expect(saved.content).toContain("New terms.");
    expect(saved.content).not.toContain(member);

    const fresh = projectId({ grouping: "projects", value: "posters" });
    const made = await drive(
      "PUT",
      `project/${fresh}.md`,
      generateMarkdown(
        {
          title: "Posters",
          goal: "Print",
          grouping: "projects",
          value: "posters",
          phase: "active",
          visibility: "shared",
          carrier: [member],
          carrierRequest: [member],
        },
        "Terms.",
      ),
    );
    expect(made.status).toBe(201);
    const poster = await stored(fresh);
    expect(poster.metadata).not.toHaveProperty("carrier");
    expect(poster.metadata).not.toHaveProperty("carrierRequest");
    expect(poster.content).not.toContain(member);

    // The file is the durable record: a brain restored from it keeps both.
    const sync = new DirectorySync({
      syncPath: directory.dir,
      entityService: service,
      logger: createSilentLogger(),
    });
    await mkdir(`${directory.dir}/project`, { recursive: true });
    await writeFile(`${directory.dir}/project/${id}.md`, saved.content);
    await service.deleteEntity({ entityType: "project", id });
    expect((await sync.importEntities([`project/${id}.md`])).imported).toBe(1);
    expect((await stored(id)).metadata["carrier"]).toEqual([admin]);
  });
  describe("a shared project with a card kept for a group", () => {
    /** A Trusted member of Board and one outside it, over the real Board. */
    async function kept(
      adminWrites: boolean,
      groupActions?: GroupActions,
      ownerText = "",
    ): Promise<{
      id: string;
      member: string;
      send(path: string, body?: unknown): Promise<Response>;
      /** The Board page on the project, with the card open. */
      board(): Promise<string>;
      /** What the agent's own Board tool lists for the member. */
      listed(): Promise<string>;
      /** The Calendar page of the card's month, on its project when asked. */
      calendar(project?: string): Promise<string>;
      /** What the agent's own Calendar tool lists for the member. */
      due(): Promise<string>;
      leave(): Promise<void>;
      rows(): Promise<Record<string, unknown>[]>;
      card(): Promise<{ assignedTo?: unknown; visibility: string }>;
    }> {
      const directory = await createTestDirectory();
      cleanups.push(directory.cleanup);
      const service = await open(directory.dir, false);
      const item = declaredType(
        conversationMemoryPackage,
        "@brains/conversation-memory",
        "conversation-memory",
        "action-item",
      );
      registries
        .get(service)
        ?.registerEntityType("action-item", item.schema, item.adapter, {
          dates: [{ field: "dueDate", label: "Due" }],
        });
      const event = declaredType(
        calendarPackage,
        "@brains/calendar",
        "calendar",
        "event",
      );
      registries
        .get(service)
        ?.registerEntityType("event", event.schema, event.adapter);
      const users = new Map<string, string>();
      let shell: ReturnType<typeof createMockShell> | undefined;
      let auth: AuthService | undefined;
      const request = await editor(
        service,
        adminWrites,
        (opened, role, id) => {
          auth = opened;
          users.set(role, id);
        },
        true,
        (mock) => {
          shell = mock;
        },
        groupActions,
      );
      if (!shell || !auth) throw new Error("No brain");
      const board = createActionBoardPlugins();
      const list = (await registerAll(shell, board))
        .flatMap(({ tools }) => tools)
        .find(({ name }) => name === "action-board_list");
      if (!list) throw new Error("No Board tool");
      for (const plugin of board) await plugin.ready?.();
      const calendar = instantiatePluginPackageDefinition(
        calendarPackage,
        {},
        { name: "@brains/calendar", version: "0.0.0-test" },
        { pluginId: "calendar" },
      ).filter((plugin) => !isDeclaredEntityType(plugin));
      const days = (await registerAll(shell, calendar))
        .flatMap(({ tools }) => tools)
        .find(({ name }) => name === "calendar_list");
      if (!days) throw new Error("No Calendar tool");
      for (const plugin of calendar) await plugin.finalizeRegistration?.();
      const adminId = users.get("admin") ?? "";
      const memberId = users.get("trusted") ?? "";
      const people = await auth.listUsers();
      const personId = people.find((one) => one.userId === memberId)?.personId;
      const boss = people.find((one) => one.userId === adminId);
      if (!personId || !boss) throw new Error("No accounts");
      const groupId = (
        await auth.peopleGroups.apply(adminId, {
          action: "create",
          name: "Board",
        })
      ).id;
      await auth.peopleGroups.apply(adminId, {
        action: "add-member",
        groupId,
        personId,
      });
      const made = await request(
        "POST",
        "entities",
        {
          entityType: "project",
          frontmatter: {
            title: "Harbor",
            goal: "Submit",
            grouping: "projects",
            value: "Harbor",
            phase: "active",
            visibility: "shared",
          },
          body: "Terms.",
        },
        "admin",
      );
      expect(made.status).toBe(201);
      const id = projectId({ grouping: "projects", value: "Harbor" });
      await service.createEntityFromMarkdown({
        input: {
          entityType: "action-item",
          id: "terms",
          markdown: generateMarkdown(
            {
              origin: "board",
              capturedAt: "2026-12-01T00:00:00.000Z",
              status: "open",
              projects: ["Harbor"],
              dueDate: "2027-03-18",
              visibility: "restricted",
            },
            `# Action item: Read the terms\n\nRead the terms\n${ownerText}`,
          ),
        },
      });
      const studio = await studioContextOn(shell);
      // A brief is never one group's: only what belongs to it can be.
      expect(studio.entitySharing().readable("project")).toBe(false);
      await studio
        .entitySharing()
        .keep(boss, { entityType: "action-item", id: "terms" }, groupId);
      return {
        id,
        member: `user:${memberId}`,
        send: (path, body) => request(body ? "POST" : "GET", path, body),
        board: async (): Promise<string> => {
          const page = await request(
            "GET",
            "workspace?id=action-board:board&project=Harbor&card=terms",
          );
          expect(page.status).toBe(200);
          return page.text();
        },
        calendar: async (project): Promise<string> => {
          const page = await request(
            "GET",
            `workspace?id=calendar:calendar&month=2027-03${project ? `&projectScope=${project}` : ""}`,
          );
          expect(page.status).toBe(200);
          return page.text();
        },
        due: async (): Promise<string> =>
          JSON.stringify(
            await days.handler(
              { month: "2027-03" },
              {
                interfaceType: "mcp",
                actor: { kind: "user", userId: memberId },
                userPermissionLevel: "trusted",
              },
            ),
          ),
        // An MCP client: no conversation, and nobody says who reads along.
        listed: async (): Promise<string> =>
          JSON.stringify(
            await list.handler(
              { card: "terms" },
              {
                interfaceType: "mcp",
                actor: { kind: "user", userId: memberId },
                userPermissionLevel: "trusted",
              },
            ),
          ),
        leave: async (): Promise<void> => {
          await auth?.peopleGroups.apply(adminId, {
            action: "remove-member",
            groupId,
            personId,
          });
        },
        rows: async () =>
          z
            .object({
              entities: z.array(
                z.object({ frontmatter: z.record(z.string(), z.unknown()) }),
              ),
            })
            .parse(
              await (
                await request(
                  "GET",
                  "groups/members?grouping=projects&value=Harbor&limit=100",
                )
              ).json(),
            )
            .entities.map(({ frontmatter }) => frontmatter),
        card: async (): Promise<{
          assignedTo?: unknown;
          visibility: string;
        }> => {
          const found = await service.getEntity({
            entityType: "action-item",
            id: "terms",
            visibilityScope: "restricted",
          });
          if (!found) throw new Error("No card");
          return { ...found.metadata, visibility: found.visibility };
        },
      };
    }
    const take = {
      id: "action-board:board",
      action: { actionId: "take", input: { id: "terms", project: "Harbor" } },
    };
    const canUpdate = async (
      send: (path: string) => Promise<Response>,
      type: string,
    ): Promise<boolean | undefined> =>
      z
        .object({
          types: z.array(
            z.object({
              entityType: z.string(),
              capabilities: z.object({ canUpdate: z.boolean() }),
            }),
          ),
        })
        .parse(await (await send("types")).json())
        .types.find(({ entityType }) => entityType === type)?.capabilities
        .canUpdate;

    test("a member takes the card they read on the project's page", async () => {
      const { member, send, rows, card } = await kept(false);
      expect(await rows()).toHaveLength(1);
      expect(await canUpdate(send, "action-item")).toBe(true);
      expect((await send("workspace", take)).status).toBe(200);
      // Theirs now, and still the group's alone.
      expect(await card()).toMatchObject({
        assignedTo: [{ id: member }],
        visibility: "restricted",
      });
      expect(await rows()).toHaveLength(1);
      expect((await send("workspace", take)).status).toBe(409);
    });

    const act = (
      actionId: string,
      input: Record<string, unknown>,
    ): Record<string, unknown> => ({
      id: "action-board:board",
      action: { actionId, input },
    });
    const start = act("start", {
      entityType: "action-item",
      entityId: "terms",
    });
    const revisionIn = (page: string): string =>
      /"revision":"([^"]+)"/.exec(page)?.[1] ?? "";

    test("a member commits to the group's card they took", async () => {
      const { send, board, card, leave } = await kept(false);
      const plan = async (
        revision: Promise<string> | string = board().then(revisionIn),
      ): Promise<Response> =>
        send(
          "workspace",
          act("plan", {
            id: "terms",
            project: "Harbor",
            revision: await revision,
            commitment: true,
            dependsOn: [],
            milestone: "",
          }),
        );
      expect((await plan()).status).toBe(409);
      expect((await send("workspace", take)).status).toBe(200);
      expect((await plan()).status).toBe(200);
      expect(await card()).toMatchObject({
        commitment: true,
        visibility: "restricted",
      });
      const known = revisionIn(await board());
      await leave();
      expect((await plan(known)).status).toBe(409);
    });

    test("a member finds the card on the Board, opens it there and works it", async () => {
      const { send, board, card } = await kept(false);
      const page = await board();
      expect(page).toContain('"forId":"terms"');
      expect(page).toContain('"label":"To do","count":1');
      expect(page).toContain('"value":"Harbor","label":"Harbor","count":1');
      expect(page).toContain('"label":"Take"');

      expect((await send("workspace", start)).status).toBe(200);
      expect(await card()).toMatchObject({
        status: "doing",
        visibility: "restricted",
      });
      expect(
        (
          await send(
            "workspace",
            act("note", { id: "terms", text: "Read half." }),
          )
        ).status,
      ).toBe(200);
      const noted = await board();
      expect(noted).toContain("Read half.");
      expect(noted).toContain('"label":"Doing","count":1');
      expect(
        (
          await send(
            "workspace",
            act("project", {
              id: "terms",
              revision: revisionIn(noted),
              previousProject: "Harbor",
              project: "Pier",
            }),
          )
        ).status,
      ).toBe(200);
      expect(await board()).toContain('"label":"Doing","count":0');
    });

    test("the Board, its counts and its tool show the card to nobody outside the group", async () => {
      const { send, board, listed, leave, card } = await kept(false);
      // A tool's answer may be read by others, so it goes by level alone.
      expect(await listed()).not.toContain("terms");
      await leave();
      // Asked for by its id, it is answered as a card that never was.
      const page = (await board()).replace('"forId":"terms"', "");
      expect(page).toContain("not here, or it is not yours to read");
      expect(page).not.toContain("terms");
      expect(page).toContain('"label":"To do","count":0');
      expect(page).toContain('"value":"Harbor","label":"Harbor","count":0');
      expect((await send("workspace", start)).status).not.toBe(200);
      expect(await card()).toMatchObject({ status: "open" });
    });

    test("the Calendar shows when the card is due to the group alone, and only on the page", async () => {
      const { id, calendar, due, leave } = await kept(false);
      expect(await calendar()).toContain('"label":"Due"');
      expect(await calendar()).toContain("Read the terms");
      expect(await calendar(id)).toContain("Read the terms");
      const listed = await due();
      expect(listed).toContain('"dates":[]');
      expect(listed).not.toContain("terms");
      await leave();
      expect(await calendar()).not.toContain("terms");
      expect(await calendar(id)).not.toContain("terms");
    });

    test("a member who may not update cards reads it on the Board, with nothing to change", async () => {
      const { send, board, card } = await kept(true);
      const page = await board();
      expect(page).toContain('"forId":"terms"');
      expect(page).not.toContain('"entityId":"terms"');
      expect(page).not.toContain('"label":"Take"');
      expect(page).not.toContain('"label":"Add a note"');
      expect(page).not.toContain('"label":"Change Harbor"');
      expect(await (await send("workspace", start)).text()).not.toBe(
        '{"result":{}}',
      );
      expect(await card()).toMatchObject({ status: "open" });
    });

    test("a card held by someone without an account says so to the page, and is not taken", async () => {
      const { send, rows, card } = await kept(
        false,
        undefined,
        "\n## People\n\n### Assigned to\n\n- Jan\n",
      );
      expect(await rows()).toMatchObject([{ assignedTo: [{ name: "Jan" }] }]);
      expect((await send("workspace", take)).status).toBe(409);
      expect((await card()).assignedTo).toEqual([{ name: "Jan" }]);
    });

    test("nobody outside the group takes it", async () => {
      const { send, leave, rows, card } = await kept(false);
      await leave();
      expect(await rows()).toEqual([]);
      expect((await send("workspace", take)).status).toBe(409);
      expect((await card()).assignedTo).toBeUndefined();
    });

    test("where only a group's right lets them update, a member takes and asks to carry by it, and is neither offered nor given it without", async () => {
      const granted = await kept(true, {
        Board: { "action-item": ["update"], project: ["update"] },
      });
      expect(await canUpdate(granted.send, "action-item")).toBe(true);
      expect(await canUpdate(granted.send, "project")).toBe(true);
      expect((await granted.send("workspace", take)).status).toBe(200);
      expect(
        (
          await granted.send("project-carrier", {
            id: granted.id,
            action: "ask",
          })
        ).status,
      ).toBe(200);

      const refused = await kept(true, { Board: { note: ["update"] } });
      expect(await canUpdate(refused.send, "action-item")).toBe(false);
      expect(await canUpdate(refused.send, "project")).toBe(false);
      expect((await refused.send("workspace", take)).status).toBe(403);
      expect((await refused.card()).assignedTo).toBeUndefined();
      expect(
        (
          await refused.send("project-carrier", {
            id: refused.id,
            action: "ask",
          })
        ).status,
      ).toBe(403);
    });
  });
  test("Chat offers Projects immediately without writing admin settings or creating a brief", async () => {
    const directory = await createTestDirectory();
    cleanups.push(directory.cleanup);
    const service = await open(directory.dir, false);
    const request = await editor(service, false, undefined, true);
    const settings = async (): Promise<unknown> =>
      (await request("GET", "types")).json();
    expect(await settings()).toMatchObject({ projectGrouping: "projects" });
    expect(
      await service.getEntityRaw({
        entityType: "grouping-definitions",
        id: "grouping-definitions",
        visibilityScope: "shared",
      }),
    ).toBeNull();
    expect(await service.countEntities({ entityType: "project" })).toBe(0);
    expect(
      (
        await request("POST", "entities", {
          entityType: "project",
          frontmatter: {
            title: "Launch",
            goal: "Open the harbour",
            grouping: "projects",
            value: "Harbour",
            phase: "planned",
            visibility: "shared",
          },
        })
      ).status,
    ).toBe(201);
    const setup = {
      entityType: "grouping-definitions",
      idPath: ["grouping-definitions"],
      frontmatter: {
        visibility: "shared",
        groupings: { projects: { label: "Projects", multiple: true } },
      },
    };
    expect((await request("POST", "entities", setup)).status).toBe(403);
    expect((await request("POST", "entities", setup, "admin")).status).toBe(
      201,
    );
    expect(await settings()).toMatchObject({ projectGrouping: "projects" });
    expect(
      (
        await request(
          "POST",
          "entities",
          { ...setup, frontmatter: { groupings: {} } },
          "admin",
        )
      ).status,
    ).toBe(409);
    expect(await settings()).toMatchObject({ projectGrouping: "projects" });
  });
  test("work projects bind one brief to an exact grouping value without claiming its members", async () => {
    const directory = await createTestDirectory();
    cleanups.push(directory.cleanup);
    const service = await open(directory.dir, false);
    const request = await editor(service);
    const frontmatter = {
      title: "Light",
      goal: "Ship",
      phase: "planned",
      grouping: "projects",
      value: "Lighthouse",
      visibility: "shared",
    };
    const create = (): Promise<Response> =>
      request("POST", "entities", {
        entityType: "project",
        frontmatter,
        body: "Check the brief first.",
      });
    expect((await create()).status).toBe(400);
    const definitions = {
      projects: {
        label: "Initiatives",
        multiple: true,
        values: ["Lighthouse", "lighthouse"],
      },
    };
    expect(
      (
        await request(
          "POST",
          "entities",
          {
            entityType: "grouping-definitions",
            frontmatter: { groupings: definitions },
          },
          "admin",
        )
      ).status,
    ).toBe(201);
    expect(await (await request("GET", "types")).json()).toMatchObject({
      projectGrouping: "projects",
    });
    const members = "groups/members?grouping=projects&value=Lighthouse";
    expect(await (await request("GET", members)).json()).toMatchObject({
      total: 0,
    });
    for (const visibility of ["shared", "restricted"]) {
      await service.createEntityFromMarkdown({
        input: {
          entityType: "note",
          id: `note-${visibility}`,
          markdown: generateMarkdown(
            {
              title: "Existing note",
              projects: ["Lighthouse", "lighthouse"],
              visibility,
            },
            "Keep this text.",
          ),
        },
      });
    }
    expect(await (await request("GET", members)).json()).toMatchObject({
      total: 1,
      entities: [{ id: "note-shared" }],
    });
    expect(
      await (await request("GET", members, undefined, "admin")).json(),
    ).toMatchObject({ total: 2 });
    const results = await Promise.all([create(), create()]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    const result = results.find((r) => r.status === 201);
    if (!result) throw new Error("Project was not created");
    const { entityId: id } = z
      .object({ entityId: z.string() })
      .parse(await result.json());
    expect(id).toMatch(/^work-[a-f0-9]{64}$/);
    const update = (fields: Record<string, string>): Promise<Response> =>
      request("PUT", "entities", {
        entityType: "project",
        id,
        frontmatter: { ...frontmatter, ...fields },
        body: "Check the brief first.",
      });
    expect((await update({ title: "New name", phase: "active" })).status).toBe(
      200,
    );
    expect((await update({ value: "lighthouse" })).status).toBe(400);
    expect(
      (
        await request("POST", "entities", {
          entityType: "project",
          frontmatter: { ...frontmatter, value: "Other" },
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await request("POST", "entities", {
          entityType: "project",
          frontmatter: { ...frontmatter, value: "lighthouse" },
        })
      ).status,
    ).toBe(201);
    expect(
      (
        await request(
          "POST",
          "entities",
          { entityType: "project", frontmatter },
          "public",
        )
      ).status,
    ).toBe(403);
    expect((await update({ visibility: "public" })).status).toBe(403);
    expect((await update({ phase: "completed" })).status).toBe(200);
    expect((await update({ phase: "archived" })).status).toBe(200);
    expect(await (await request("GET", members)).json()).toMatchObject({
      total: 1,
      entities: [
        {
          id: "note-shared",
          frontmatter: { projects: ["Lighthouse", "lighthouse"] },
        },
      ],
    });
    expect(
      (
        await request(
          "PUT",
          "entities",
          {
            entityType: "grouping-definitions",
            id: "grouping-definitions",
            frontmatter: { groupings: {} },
          },
          "admin",
        )
      ).status,
    ).toBe(200);
    expect((await request("GET", members)).status).toBe(404);
    expect(await (await request("GET", "types")).json()).not.toHaveProperty(
      "projectGrouping",
    );
    expect((await create()).status).toBe(400);
    const raw = await service.getEntityRaw({
      entityType: "project",
      id,
      visibilityScope: "shared",
    });
    expect(raw?.metadata).toMatchObject({
      title: "Light",
      phase: "archived",
      value: "Lighthouse",
    });
    expect(raw?.content).toContain("Check the brief first.");
  });
  test("runtime replacement updates Studio schemas and preserves real Note/Post memberships without restarting", async () => {
    const directory = await createTestDirectory();
    cleanups.push(directory.cleanup);
    const service = await open(directory.dir, false);
    const registry = registries.get(service);
    if (!registry) throw new Error("Missing registry");
    const request = await editor(service);
    const declaration = {
      key: "areas",
      label: "Areas",
      field: "areas",
      types: contributors,
    };
    const catalog = { grouping: "areas", entityTypes: ["note", "post"] };
    const originals = new Map<string, string>();
    for (const entityType of ["note", "post"]) {
      const content = `---\ntitle: Existing ${entityType}\n${entityType === "post" ? "status: draft\nslug: runtime-entry\nexcerpt: Example\nauthor: Tester\n" : ""}areas: [Field notes]\nunclaimed: keep\n---\n\nBody`;
      const parsed = service.deserializeEntity(content, entityType);
      await service.createEntity({
        entity: {
          ...parsed,
          metadata: parsed.metadata ?? {},
          content,
          entityType,
          id: "runtime-entry",
        },
        options: { contentForm: "document" },
      });
      const stored = await service.getEntity({
        source: true,
        entityType,
        id: "runtime-entry",
      });
      if (!stored) throw new Error("Missing entity");
      originals.set(entityType, stored.content);
    }
    expect(
      await (await request("GET", "schema?type=note")).json(),
    ).toMatchObject({ format: "raw" });

    const definitions = {
      areas: {
        label: declaration.label,
        multiple: true,
      },
    };
    expect(
      (
        await request(
          "POST",
          "entities",
          {
            entityType: "grouping-definitions",
            frontmatter: { groupings: definitions },
          },
          "admin",
        )
      ).status,
    ).toBe(201);
    expect(
      await (await request("GET", "schema?type=note")).json(),
    ).toMatchObject({
      format: "frontmatter",
      fields: expect.arrayContaining([
        expect.objectContaining({ name: "areas", widget: "list" }),
      ]),
    });
    expect(await (await request("GET", "types")).json()).toMatchObject({
      groupings: [declaration],
    });
    expect((await service.queryGroupingCatalog(catalog)).values).toEqual([
      { value: "Field notes", count: 2 },
    ]);
    for (const entityType of ["note", "post"]) {
      expect(
        (
          await service.getEntity({
            source: true,
            entityType,
            id: "runtime-entry",
          })
        )?.content,
      ).toBe(originals.get(entityType));
    }

    expect(
      (
        await request(
          "PUT",
          "entities",
          {
            entityType: "grouping-definitions",
            id: "grouping-definitions",
            frontmatter: { groupings: {} },
          },
          "admin",
        )
      ).status,
    ).toBe(200);
    expect(await (await request("GET", "types")).json()).toMatchObject({
      groupings: [],
    });
    expect(
      await (await request("GET", "schema?type=note")).json(),
    ).toMatchObject({ format: "raw" });
    expect((await request("GET", "groups/catalog?grouping=areas")).status).toBe(
      404,
    );
    for (const entityType of ["note", "post"]) {
      const stored = await service.getEntity({
        source: true,
        entityType,
        id: "runtime-entry",
      });
      if (!stored) throw new Error("Missing entity after removal");
      const original = originals.get(entityType);
      if (original === undefined) throw new Error("Missing original source");
      expect(stored.content).toBe(original);
      await service.updateEntity({
        entity: {
          ...stored,
          content: `${stored.content}\nEdited while unclaimed`,
        },
        options: { contentForm: "document" },
      });
      const updated = await service.getEntity({
        source: true,
        entityType,
        id: "runtime-entry",
      });
      if (!updated) throw new Error("Missing updated entity");
      const exported = service.serializeEntity(updated);
      expect(exported).toContain("Field notes");
      expect(exported).toContain("unclaimed: keep");
    }

    expect(
      (
        await request(
          "PUT",
          "entities",
          {
            entityType: "grouping-definitions",
            id: "grouping-definitions",
            frontmatter: { groupings: definitions },
          },
          "admin",
        )
      ).status,
    ).toBe(200);
    expect((await service.queryGroupingCatalog(catalog)).values).toEqual([
      { value: "Field notes", count: 2 },
    ]);
  });
  test.each(["role", "suspension", "revocation"] as const)(
    "an existing session loses grouping access after %s without changing its cookie",
    async (change) => {
      const directory = await createTestDirectory();
      cleanups.push(directory.cleanup);
      const service = await open(directory.dir, true);
      const content =
        "---\ntitle: Private brief\nclients: [Acme]\nvisibility: shared\n---\n\nBody";
      const parsed = service.deserializeEntity(content, "note");
      await service.createEntity({
        entity: {
          ...parsed,
          metadata: parsed.metadata ?? {},
          content,
          entityType: "note",
          id: "session-member",
        },
        options: { contentForm: "document" },
      });
      await service.reprojectRegisteredGroupings();
      const controls: Array<() => Promise<void>> = [];
      const request = await editor(
        service,
        false,
        (auth, role, userId): void => {
          if (role !== "trusted") return;
          controls.push(async (): Promise<void> => {
            if (change === "role") await auth.updateUserRole(userId, "public");
            else if (change === "suspension") await auth.suspendUser(userId);
            else await auth.revokeUserSessionsAndRefreshTokens(userId);
          });
        },
      );
      const catalog = "groups/catalog?grouping=clients";
      expect(await (await request("GET", catalog)).json()).toMatchObject({
        values: [{ value: "Acme", count: 1 }],
        total: 1,
      });
      const revoke = controls[0];
      if (!revoke) throw new Error("Missing session mutation fixture");
      await revoke();
      for (const path of [
        "types",
        catalog,
        "groups/members?grouping=clients&value=Acme",
      ])
        expect((await request("GET", path)).status).toBe(401);
      expect(
        (
          await request("DELETE", "entities?type=note&id=session-member", {
            confirmed: true,
          })
        ).status,
      ).toBe(401);
      expect(
        await service.getEntity({
          source: true,
          entityType: "note",
          id: "session-member",
          visibilityScope: "restricted",
        }),
      ).not.toBeNull();
    },
  );
  test("session switches scope descriptors, values, counts and deep links; deletion removes only the selected identity", async () => {
    const directory = await createTestDirectory();
    cleanups.push(directory.cleanup);
    const service = await open(directory.dir, true);
    for (const entityType of ["note", "post"]) {
      const content = `---\ntitle: ${entityType}\n${entityType === "post" ? "status: draft\nslug: secret\nexcerpt: Secret\nauthor: Tester\nvisibility: restricted\n" : ""}clients: [${entityType === "post" ? "Hidden client" : "Visible client"}]\n---\n\nBody`;
      const parsed = service.deserializeEntity(content, entityType);
      await service.createEntity({
        entity: {
          ...parsed,
          metadata: parsed.metadata ?? {},
          content,
          entityType,
          id: "same",
        },
        options: { contentForm: "document" },
      });
    }
    await service.reprojectRegisteredGroupings();
    const request = await editor(service, true);
    const catalog = "groups/catalog?grouping=clients";
    expect(
      await (await request("GET", catalog, undefined, "admin")).json(),
    ).toMatchObject({
      values: [
        { value: "Hidden client", count: 1 },
        { value: "Visible client", count: 1 },
      ],
      total: 2,
    });
    expect(
      await (await request("GET", catalog, undefined, "trusted")).json(),
    ).toEqual({
      grouping: { ...clients, types: ["note"], rules: { multiple: true } },
      values: [{ value: "Visible client", count: 1 }],
      total: 1,
    });
    expect(
      await (await request("GET", "types", undefined, "trusted")).json(),
    ).toMatchObject({ groupings: [{ ...clients, types: ["note"] }] });
    for (const value of ["Hidden client", "Unknown client"]) {
      expect(
        await (
          await request(
            "GET",
            `groups/members?grouping=clients&value=${encodeURIComponent(value)}`,
            undefined,
            "trusted",
          )
        ).json(),
      ).toEqual({
        grouping: { ...clients, types: ["note"], rules: { multiple: true } },
        entities: [],
        total: 0,
      });
    }
    for (const role of ["public", null] as const)
      expect((await request("GET", catalog, undefined, role)).status).toBe(
        role === null ? 401 : 403,
      );
    expect(
      (
        await request(
          "DELETE",
          "entities?type=post&id=same",
          { confirmed: true },
          "trusted",
        )
      ).status,
    ).toBe(404);
    expect(
      (
        await request(
          "DELETE",
          "entities?type=post&id=same",
          { confirmed: true },
          "admin",
        )
      ).status,
    ).toBe(200);
    expect(
      await (await request("GET", catalog, undefined, "admin")).json(),
    ).toEqual({
      grouping: { ...clients, types: contributors, rules: { multiple: true } },
      values: [{ value: "Visible client", count: 1 }],
      total: 1,
    });
    expect(
      await service.getEntity({ source: true, entityType: "note", id: "same" }),
    ).not.toBeNull();
  });
  test.each(["note", "post"])(
    "closed vocabularies govern real %s writes without rewriting old content",
    async (entityType) => {
      const directory = await createTestDirectory();
      cleanups.push(directory.cleanup);
      const service = await open(directory.dir, true);
      const request = await editor(service);
      const frontmatter = {
        title: "Example",
        clients: ["Gamma"],
        ...(entityType === "post" && {
          status: "draft",
          slug: "example",
          excerpt: "Example",
          author: "Tester",
        }),
      };
      expect(
        (
          await request(
            "POST",
            "entities",
            { entityType, idPath: ["old"], frontmatter, body: "Body" },
            "admin",
          )
        ).status,
      ).toBe(201);
      const original = await service.getEntity({
        source: true,
        entityType,
        id: "old",
      });
      if (!original) throw new Error("Missing original");
      const vocabulary = {
        groupings: {
          clients: {
            label: "Clients",
            multiple: true,
            values: ["Acme", "Beta"],
          },
        },
        visibility: "shared",
      };
      expect(
        (
          await request(
            "PUT",
            "entities",
            {
              entityType: "grouping-definitions",
              id: "grouping-definitions",
              frontmatter: vocabulary,
            },
            "trusted",
          )
        ).status,
      ).toBe(403);
      const created = await request(
        "PUT",
        "entities",
        {
          entityType: "grouping-definitions",
          id: "grouping-definitions",
          frontmatter: vocabulary,
        },
        "admin",
      );
      expect(created.status).toBe(200);
      expect(await created.json()).toMatchObject({
        entityId: "grouping-definitions",
      });
      expect(await (await request("GET", "types")).json()).toMatchObject({
        groupings: [
          {
            ...clients,
            types: contributors,
            rules: {
              multiple: vocabulary.groupings.clients.multiple,
              values: vocabulary.groupings.clients.values,
            },
          },
        ],
      });
      expect(
        await service.getEntity({ source: true, entityType, id: "old" }),
      ).toEqual(original);
      await service.reprojectRegisteredGroupings();
      expect((await service.queryGroupingCatalog(query)).values).toEqual([
        { value: "Gamma", count: 1 },
      ]);
      expect(
        (
          await request(
            "GET",
            "entities?type=grouping-definitions&id=grouping-definitions",
            undefined,
            "public",
          )
        ).status,
      ).toBe(403);
      expect(await (await request("GET", "types")).json()).toMatchObject({
        types: expect.arrayContaining([
          expect.objectContaining({
            entityType: "grouping-definitions",
            isSingleton: true,
            capabilities: expect.objectContaining({
              canRead: true,
              canCreate: false,
              canUpdate: false,
              canDelete: false,
              canPublish: false,
            }),
          }),
        ]),
      });
      const deniedUpdate = await request("PUT", "entities", {
        entityType,
        id: "old",
        frontmatter,
        body: "Changed",
      });
      expect(deniedUpdate.status).toBe(400);
      expect(await deniedUpdate.json()).toMatchObject({
        issues: expect.arrayContaining([
          expect.objectContaining({ path: ["clients"] }),
        ]),
      });
      const deniedCreate = await request("POST", "entities", {
        entityType,
        idPath: ["new"],
        frontmatter,
        body: "Body",
      });
      expect(deniedCreate.status).toBe(400);
      expect(await deniedCreate.json()).toMatchObject({
        issues: expect.arrayContaining([
          expect.objectContaining({ path: ["clients"] }),
        ]),
      });
      const persistError = await service
        .updateEntity({
          entity: { ...original, content: original.content + "\nChanged" },
          options: { contentForm: "document" },
        })
        .catch((cause: unknown) => cause);
      expect(persistError).toMatchObject({
        message: expect.stringContaining("Clients"),
      });
      expect(
        await service.getEntity({ source: true, entityType, id: "old" }),
      ).toEqual(original);
      expect(
        (
          await request("PUT", "entities", {
            entityType,
            id: "old",
            frontmatter: { ...frontmatter, clients: ["Acme", "Beta"] },
            body: "Changed",
          })
        ).status,
      ).toBe(200);
      expect(
        (
          await request(
            "PUT",
            "entities",
            {
              entityType: "grouping-definitions",
              id: "grouping-definitions",
              frontmatter: vocabulary,
            },
            "trusted",
          )
        ).status,
      ).toBe(403);
      const beforeCardinality = await service.getEntity({
        source: true,
        entityType,
        id: "old",
      });
      const single = {
        groupings: {
          clients: {
            label: "Clients",
            multiple: false,
            values: ["Acme", "Beta"],
          },
        },
      };
      // A list the constrained editors cannot read would refuse their saves
      // while showing them nothing to choose from, so it is refused outright.
      const hidden = await request(
        "PUT",
        "entities",
        {
          entityType: "grouping-definitions",
          id: "grouping-definitions",
          frontmatter: { ...single, visibility: "restricted" },
        },
        "admin",
      );
      expect(hidden.status).toBe(400);
      expect(await hidden.json()).toMatchObject({
        issues: expect.arrayContaining([
          expect.objectContaining({ path: ["visibility"] }),
        ]),
      });
      expect(
        (
          await request(
            "PUT",
            "entities",
            {
              entityType: "grouping-definitions",
              id: "grouping-definitions",
              frontmatter: { ...single, visibility: "shared" },
            },
            "admin",
          )
        ).status,
      ).toBe(200);
      expect(
        await service.getEntity({ source: true, entityType, id: "old" }),
      ).toEqual(beforeCardinality);
      // The editors a vocabulary constrains can always read it.
      expect(await (await request("GET", "types")).json()).toMatchObject({
        groupings: [
          {
            ...clients,
            types: contributors,
            rules: {
              multiple: single.groupings.clients.multiple,
              values: single.groupings.clients.values,
            },
          },
        ],
      });
      const cardinality = await request("PUT", "entities", {
        entityType,
        id: "old",
        frontmatter: { ...frontmatter, clients: ["Acme", "Beta"] },
        body: "Changed again",
      });
      expect(cardinality.status).toBe(400);
      expect(await cardinality.json()).toMatchObject({
        issues: [
          {
            path: ["clients"],
            message: expect.stringContaining("at most one"),
          },
        ],
      });
      expect(
        (
          await request("PUT", "entities", {
            entityType,
            id: "old",
            frontmatter: { ...frontmatter, clients: ["Acme"] },
            body: "One value",
          })
        ).status,
      ).toBe(200);
      const internalRefusal = await request("PUT", "entities", {
        entityType,
        id: "old",
        frontmatter,
        body: "Invalid",
      });
      expect(internalRefusal.status).toBe(400);
      expect(
        (
          await request(
            "PUT",
            "entities",
            {
              entityType: "grouping-definitions",
              id: "grouping-definitions",
              frontmatter: {
                groupings: {
                  clients: {
                    label: "Clients",
                    multiple: true,
                  },
                },
                visibility: "shared",
              },
            },
            "admin",
          )
        ).status,
      ).toBe(200);
      expect(
        (
          await request("PUT", "entities", {
            entityType,
            id: "old",
            frontmatter,
            body: "Entry removed",
          })
        ).status,
      ).toBe(200);
      expect(
        (
          await request(
            "DELETE",
            "entities?type=grouping-definitions&id=grouping-definitions",
            { confirmed: true },
            "admin",
          )
        ).status,
      ).toBe(200);
      const reopened = editorEntitySchema.parse(
        await (
          await request("GET", `entities?type=${entityType}&id=old`)
        ).json(),
      ).entity;
      expect(
        (
          await request("PUT", "entities", {
            entityType,
            id: "old",
            frontmatter: reopened.frontmatter,
            body: `${reopened.body}\nReopened`,
          })
        ).status,
      ).toBe(200);
    },
  );

  test("prototype-named definitions cannot shadow fields or alter existing rules", async () => {
    const directory = await createTestDirectory();
    cleanups.push(directory.cleanup);
    const service = await open(directory.dir, true);
    const request = await editor(service);
    const before = await service.getEntityRaw({
      source: true,
      entityType: "grouping-definitions",
      id: "grouping-definitions",
      visibilityScope: "shared",
    });
    const refused = await request(
      "PUT",
      "entities",
      {
        entityType: "grouping-definitions",
        id: "grouping-definitions",
        frontmatter: {
          groupings: {
            constructor: {
              label: "Projects",
              excludeTypes: ["post"],
              multiple: true,
              values: ["Launch"],
            },
          },
        },
      },
      "admin",
    );
    expect(refused.status).toBe(400);
    expect(await refused.json()).toMatchObject({
      issues: expect.arrayContaining([
        expect.objectContaining({ path: ["groupings", "constructor"] }),
      ]),
    });
    expect(
      await service.getEntityRaw({
        source: true,
        entityType: "grouping-definitions",
        id: "grouping-definitions",
        visibilityScope: "shared",
      }),
    ).toEqual(before);
    expect(
      (
        await request("POST", "entities", {
          entityType: "note",
          frontmatter: { title: "Open", clients: ["Other"] },
          body: "Body",
        })
      ).status,
    ).toBe(201);
  });

  test("a vocabulary hidden from editors cannot constrain them", async () => {
    const directory = await createTestDirectory();
    cleanups.push(directory.cleanup);
    const service = await open(directory.dir, true);
    const request = await editor(service);
    // Restricted would let an admin enforce a list trusted editors cannot read.
    const response = await request(
      "PUT",
      "entities",
      {
        entityType: "grouping-definitions",
        id: "grouping-definitions",
        frontmatter: {
          groupings: {
            clients: {
              label: "Clients",
              multiple: true,
              values: ["Acme"],
            },
          },
          visibility: "restricted",
        },
      },
      "admin",
    );
    expect(response.status).toBe(400);
    expect(
      await service.getEntity({
        source: true,
        entityType: "grouping-definitions",
        id: "grouping-definitions",
        visibilityScope: "restricted",
      }),
    ).toMatchObject({ visibility: "shared" });
  });

  test("malformed stored definitions stay repairable without erasing unclaimed membership", async () => {
    const directory = await createTestDirectory();
    cleanups.push(directory.cleanup);
    const service = await open(directory.dir, true);
    const request = await editor(service);
    expect(
      (
        await request(
          "PUT",
          "entities",
          {
            entityType: "grouping-definitions",
            id: "grouping-definitions",
            frontmatter: {
              groupings: {
                clients: {
                  label: "Clients",
                  multiple: true,
                  values: ["Acme"],
                },
              },
            },
          },
          "admin",
        )
      ).status,
    ).toBe(200);
    // Corrupt the stored row directly: every write path validates, so this
    // stands in for a hand-edited file or a schema change under stored data.
    // Content and hash always move together, so corrupt both: a stale hash
    // would make the repair look like a no-op for reasons unrelated to this.
    const corrupt = "---\ngroupings: 42\n---\n";
    const db = createClient({ url: `file:${directory.dir}/entities.db` });
    try {
      await db.execute({
        sql: "UPDATE entities SET content = ?, contentHash = ? WHERE entityType = 'grouping-definitions' AND id = 'grouping-definitions'",
        args: [corrupt, computeContentHash(corrupt)],
      });
    } finally {
      db.close();
    }
    // Malformed content reopens the grouping rather than refusing every
    // membership write behind a document nobody could reach.
    expect(
      (
        await request("POST", "entities", {
          entityType: "note",
          idPath: ["unlisted"],
          frontmatter: {},
          body: "---\ntitle: Brief\nclients: [Gamma]\n---\n\nBody",
        })
      ).status,
    ).toBe(201);
    expect(await (await request("GET", "types")).json()).toMatchObject({
      groupings: [],
    });
    expect(
      await (
        await request(
          "GET",
          "schema?type=grouping-definitions",
          undefined,
          "admin",
        )
      ).json(),
    ).toMatchObject({
      groupingDefinitions: {
        issues: expect.arrayContaining([
          expect.objectContaining({ path: ["groupings"] }),
        ]),
      },
    });
    // A document whose whole purpose is to be edited must stay openable, or
    // the only way to repair it is outside the application.
    const opened = await request(
      "GET",
      "entities?type=grouping-definitions&id=grouping-definitions",
      undefined,
      "admin",
    );
    expect(opened.status).toBe(200);
    expect(JSON.stringify(await opened.json())).toContain("42");
    expect(
      (
        await request(
          "PUT",
          "entities",
          {
            entityType: "grouping-definitions",
            id: "grouping-definitions",
            frontmatter: {
              groupings: {
                clients: {
                  label: "Clients",
                  multiple: true,
                  values: ["Acme"],
                },
              },
            },
          },
          "admin",
        )
      ).status,
    ).toBe(200);
    // Repaired: the grouping closes again on the next write.
    expect(
      (
        await request("POST", "entities", {
          entityType: "note",
          idPath: ["still-unlisted"],
          frontmatter: { title: "Brief", clients: ["Gamma"] },
          body: "Body",
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await request("POST", "entities", {
          entityType: "note",
          idPath: ["listed"],
          frontmatter: { title: "Brief", clients: ["Acme"] },
          body: "Body",
        })
      ).status,
    ).toBe(201);
  });

  test("definition saves reject mismatched fields, duplicate exclusions, duplicate or empty values and empty lists", async () => {
    const directory = await createTestDirectory();
    cleanups.push(directory.cleanup);
    const service = await open(directory.dir, true);
    const request = await editor(service);
    const before = await service.getEntityRaw({
      source: true,
      entityType: "grouping-definitions",
      id: "grouping-definitions",
      visibilityScope: "shared",
    });
    for (const groupings of [
      {
        clients: {
          label: "Clients",
          excludeTypes: ["post"],
          multiple: true,
          field: "other",
        },
      },
      {
        clients: {
          label: "Clients",
          excludeTypes: ["post", "post"],
          multiple: true,
        },
      },
      {
        clients: {
          label: "Clients",
          multiple: true,
          values: ["Acme", "Acme"],
        },
      },
      {
        clients: {
          label: "Clients",
          multiple: true,
          values: [""],
        },
      },
      {
        clients: {
          label: "Clients",
          multiple: true,
          values: [],
        },
      },
    ]) {
      const response = await request(
        "PUT",
        "entities",
        {
          entityType: "grouping-definitions",
          id: "grouping-definitions",
          frontmatter: { groupings, visibility: "shared" },
        },
        "admin",
      );
      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({
        issues: expect.any(Array),
      });
    }
    expect(
      await service.getEntity({
        source: true,
        entityType: "grouping-definitions",
        id: "grouping-definitions",
        visibilityScope: "restricted",
      }),
    ).toEqual(before);
  });

  test("Studio enables multiple Properties on every participating Note and preserves fields across disable/re-enable", async () => {
    const directory = await createTestDirectory();
    cleanups.push(directory.cleanup);
    let service = await open(directory.dir, true);
    registries.get(service)?.registerGrouping({
      ...clients,
      key: "projects",
      label: "Projects",
      field: "projects",
    });
    let request = await editor(service);
    expect(
      await (await request("GET", "schema?type=note")).json(),
    ).toMatchObject({
      format: "frontmatter",
      fields: expect.arrayContaining([
        {
          name: "clients",
          label: "Clients",
          widget: "list",
          required: false,
          field: { name: "clients", label: "Clients", widget: "string" },
        },
        {
          name: "projects",
          label: "Projects",
          widget: "list",
          required: false,
          field: { name: "projects", label: "Projects", widget: "string" },
        },
      ]),
    });
    for (const entityType of ["note", "post"]) {
      const source = `---\ntitle: Example\n${entityType === "post" ? "status: draft\nslug: example\nexcerpt: Example\nauthor: Tester\n" : ""}clients: [Acme]\nprojects: [Launch]\nunclaimed: retained\nnullable: null\n---\n\n# Example\n\nBody`;
      const parsed = service.deserializeEntity(source, entityType);
      await service.createEntity({
        entity: {
          ...parsed,
          metadata: parsed.metadata ?? {},
          entityType,
          id: "entry",
          content: source,
        },
        options: { contentForm: "document" },
      });
      const response = await request(
        "GET",
        `entities?type=${entityType}&id=entry`,
      );
      const { entity } = editorEntitySchema.parse(await response.json());
      expect(entity.frontmatter["clients"]).toEqual(["Acme"]);
      expect(entity.body).not.toContain("clients:");
      const saved = await request("PUT", "entities", {
        entityType,
        id: "entry",
        frontmatter: {
          ...entity.frontmatter,
          clients: ["Beta", " Acme "],
          projects: ["Launch", "Website"],
          unclaimed: "ATTACK",
          injected: "NEW",
        },
        body: entity.body + "\nEdited",
        baseContentHash: entity.contentHash,
      });
      expect(saved.status).toBe(200);
      const stored = await service.getEntity({
        source: true,
        entityType,
        id: "entry",
      });
      if (!stored) throw new Error("Missing saved entity");
      expect(stored.content).toContain("unclaimed: retained");
      expect(stored.content).toContain("nullable: null");
      expect(stored.content).not.toContain("ATTACK");
      expect(stored.content).not.toContain("injected:");
    }
    expect((await service.queryGroupingCatalog(query)).values).toEqual([
      { value: " Acme ", count: 2 },
      { value: "Beta", count: 2 },
    ]);
    expect(
      (await service.queryGroupingCatalog({ ...query, grouping: "projects" }))
        .values,
    ).toEqual([
      { value: "Launch", count: 2 },
      { value: "Website", count: 2 },
    ]);
    expect(
      (
        await request(
          "PUT",
          "entities",
          {
            entityType: "grouping-definitions",
            id: "grouping-definitions",
            frontmatter: { groupings: {} },
          },
          "admin",
        )
      ).status,
    ).toBe(200);
    service.close();
    services.splice(services.indexOf(service), 1);
    service = await open(directory.dir, false);
    request = await editor(service);
    expect(
      await (await request("GET", "schema?type=note")).json(),
    ).toMatchObject({
      format: "raw",
      fields: [
        {
          name: "visibility",
          label: "Visibility",
          widget: "select",
          required: true,
          // Publishing a note is not this Trusted person's.
          default: "shared",
          options: ["shared"],
        },
      ],
    });
    for (const entityType of ["note", "post"]) {
      const { entity } = editorEntitySchema.parse(
        await (
          await request("GET", `entities?type=${entityType}&id=entry`)
        ).json(),
      );
      expect(
        (
          await request("PUT", "entities", {
            entityType,
            id: "entry",
            frontmatter:
              entityType === "note"
                ? entity.frontmatter
                : { ...entity.frontmatter, clients: ["ATTACK"] },
            body: entity.body + "\nDisabled edit",
          })
        ).status,
      ).toBe(200);
      const stored = await service.getEntity({
        source: true,
        entityType,
        id: "entry",
      });
      if (!stored) throw new Error("Missing disabled entity");
      expect(service.serializeEntity(stored)).toContain("clients:");
      expect(stored.content).not.toContain("ATTACK");
      expect(stored.content).toContain("nullable: null");
    }
    service.close();
    services.splice(services.indexOf(service), 1);
    service = await open(directory.dir, false);
    request = await editor(service);
    expect(
      (
        await request(
          "PUT",
          "entities",
          {
            entityType: "grouping-definitions",
            id: "grouping-definitions",
            frontmatter: {
              groupings: {
                clients: {
                  label: "Clients",
                  multiple: true,
                },
              },
            },
          },
          "admin",
        )
      ).status,
    ).toBe(200);
    expect((await service.queryGroupingCatalog(query)).values).toEqual([
      { value: " Acme ", count: 2 },
      { value: "Beta", count: 2 },
    ]);
    const { entity } = editorEntitySchema.parse(
      await (await request("GET", "entities?type=note&id=entry")).json(),
    );
    delete entity.frontmatter["clients"];
    expect(
      (
        await request("PUT", "entities", {
          entityType: "note",
          id: "entry",
          frontmatter: entity.frontmatter,
          body: entity.body,
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await service.queryGroupingMembers({ ...query, value: "Beta" })
      ).entities.map((entry) => entry.entityType),
    ).toEqual(["post"]);
    expect(
      (
        await request("POST", "entities", {
          entityType: "note",
          idPath: ["created"],
          frontmatter: { clients: ["New client"] },
          body: "# Created",
        })
      ).status,
    ).toBe(201);
    expect(
      (
        await service.queryGroupingMembers({
          ...query,
          value: "New client",
          visibilityScope: "shared",
        })
      ).total,
    ).toBe(1);
  });
  test.each(["note", "post"])(
    "projection writes enforce live vocabularies atomically for %s",
    async (entityType) => {
      const directory = await createTestDirectory();
      cleanups.push(directory.cleanup);
      const service = await open(directory.dir, true);
      const request = await editor(service);
      async function vocabulary(
        values: string[],
        method: "POST" | "PUT",
      ): Promise<void> {
        const response = await request(
          method,
          "entities",
          {
            entityType: "grouping-definitions",
            id: "grouping-definitions",
            frontmatter: {
              visibility: "shared",
              groupings: {
                clients: {
                  label: "Clients",
                  multiple: false,
                  values,
                },
              },
            },
          },
          "admin",
        );
        expect(response.status).toBe(method === "POST" ? 201 : 200);
      }
      await vocabulary(["Acme"], "PUT");
      const store = service.getProjectionStore();
      async function wave(waveId: string): Promise<void> {
        await store.markDirty({
          sourceType: "note",
          sourceId: "source",
          revision: waveId,
          operation: "upsert",
          markedAt: Date.now(),
        });
        await store.claimPendingWave({
          waveId,
          graphFingerprint: "test-graph",
          startedAt: Date.now(),
        });
        await store.putWaveRules(waveId, [
          { ruleId: "test-rule", targetType: entityType, level: 0 },
        ]);
      }
      function intent(id: string, values: string[]): ProjectionWriteIntent {
        const content = `---\ntitle: ${id}\n${entityType === "post" ? `status: draft\nslug: ${id}\nexcerpt: Projection\nauthor: Fixture\n` : ""}clients: ${JSON.stringify(values)}\n---\n\nBody`;
        const metadata: Record<string, unknown> = {
          ...service.deserializeEntity(content, entityType).metadata,
          clients: ["Acme"],
        };
        return {
          operation: "upsert",
          entity: {
            id,
            entityType,
            content,
            visibility: "shared",
            // Deliberately disagree with source: projection metadata is not
            // authority for grouping membership or vocabulary admission.
            metadata: ProjectionJsonObjectSchema.parse(
              Object.fromEntries(
                Object.entries(metadata).filter(
                  ([, value]) => value !== undefined,
                ),
              ),
            ),
          },
        };
      }
      await wave("vocabulary-wave");
      const input = {
        waveId: "vocabulary-wave",
        ruleId: "test-rule",
        ruleVersion: "1",
        inputFingerprint: "input-1",
        completedAt: Date.now(),
        writeIntents: [
          intent("projected-valid", ["Acme"]),
          intent("projected-stray", ["Gamma"]),
        ],
      };
      expect(
        await store.applyRuleResult(input).catch((error: unknown) => error),
      ).toMatchObject({
        name: "EntityValidationError",
        phase: "persist",
      });
      for (const id of ["projected-valid", "projected-stray"]) {
        expect(
          await service.getEntity({
            source: true,
            entityType,
            id,
            visibilityScope: "shared",
          }),
        ).toBeNull();
        expect(await store.isProjectionOwnedEntity({ entityType, id })).toBe(
          false,
        );
      }
      expect(
        await store.getRuleMemo({
          ruleId: input.ruleId,
          ruleVersion: input.ruleVersion,
          inputFingerprint: input.inputFingerprint,
        }),
      ).toBeNull();
      expect(
        (await service.listPendingEntityExports()).filter(
          (entry) => entry.entityType === entityType,
        ),
      ).toEqual([]);
      expect(await store.getWaveRule(input.waveId, input.ruleId)).toMatchObject(
        { status: "pending" },
      );
      await vocabulary(["Acme", "Gamma"], "PUT");
      expect(await store.applyRuleResult(input)).toMatchObject({
        status: "completed",
      });
      expect(
        (
          await service.queryGroupingCatalog({
            ...query,
            visibilityScope: "shared",
          })
        ).values,
      ).toEqual([
        { value: "Acme", count: 1 },
        { value: "Gamma", count: 1 },
      ]);
      const before = await service.getEntity({
        source: true,
        entityType,
        id: "projected-stray",
        visibilityScope: "shared",
      });
      expect(before).not.toBeNull();
      await vocabulary(["Acme"], "PUT");
      // Completed reports remain idempotent; they do not try to persist again.
      expect(await store.applyRuleResult(input)).toMatchObject({
        status: "completed",
      });
      await store.completeWave(input.waveId, Date.now());
      await wave("vocabulary-update");
      const update = {
        ...input,
        waveId: "vocabulary-update",
        inputFingerprint: "input-2",
        writeIntents: [intent("projected-stray", ["Gamma"])],
      };
      expect(
        await store.applyRuleResult(update).catch((error: unknown) => error),
      ).toMatchObject({
        phase: "persist",
      });
      expect(
        await service.getEntity({
          source: true,
          entityType,
          id: "projected-stray",
          visibilityScope: "shared",
        }),
      ).toEqual(before);
      await vocabulary(["Acme", "Gamma"], "PUT");
      expect(
        await store
          .applyRuleResult({
            ...update,
            writeIntents: [intent("projected-stray", ["Acme", "Gamma"])],
          })
          .catch((error: unknown) => error),
      ).toMatchObject({
        phase: "persist",
        message: expect.stringContaining("choose at most one value"),
      });
      expect(
        await service.getEntity({
          source: true,
          entityType,
          id: "projected-stray",
          visibilityScope: "shared",
        }),
      ).toEqual(before);
      expect(
        await store.getRuleMemo({
          ruleId: update.ruleId,
          ruleVersion: update.ruleVersion,
          inputFingerprint: update.inputFingerprint,
        }),
      ).toBeNull();
    },
  );

  test("directory-sync refuses an unlisted imported value and succeeds after reopening", async () => {
    const source = await createTestDirectory();
    const target = await createTestDirectory();
    cleanups.push(source.cleanup, target.cleanup);
    const original = await open(source.dir, true);
    const syncPath = `${source.dir}/content`;
    const exporter = new DirectorySync({
      syncPath,
      entityService: original,
      logger: createSilentLogger(),
      autoSync: false,
    });
    await exporter.initialize();
    const content = "---\ntitle: Imported\nclients: [Gamma]\n---\n\nBody";
    await original.createEntity({
      entity: {
        ...original.deserializeEntity(content, "note"),
        entityType: "note",
        id: "imported",
        content,
        metadata: { title: "Imported" },
      },
      options: { contentForm: "document" },
    });
    const entity = await original.getEntity({
      source: true,
      entityType: "note",
      id: "imported",
    });
    if (!entity) throw new Error("Missing export entity");
    await exporter.fileOps.writeEntity(entity);
    const service = await open(target.dir, true);
    const request = await editor(service);
    expect(
      (
        await request(
          "PUT",
          "entities",
          {
            entityType: "grouping-definitions",
            id: "grouping-definitions",
            frontmatter: {
              groupings: {
                clients: {
                  label: "Clients",
                  multiple: true,
                  values: ["Acme"],
                },
              },
              visibility: "shared",
            },
          },
          "admin",
        )
      ).status,
    ).toBe(200);
    const importer = new DirectorySync({
      syncPath,
      entityService: service,
      logger: createSilentLogger(),
      autoSync: false,
      deleteOnFileRemoval: false,
    });
    async function queuedImport(operationId: string): Promise<ImportResult> {
      const batch = {
        operationId,
        rootJobId: operationId,
        expectedChildren: 2,
      };
      await service.prepareDurableBulkMutation({
        source: "directory-sync",
        ...batch,
      });
      await service.finalizeDurableBulkMutationEnqueue(operationId);
      const importRef = { ...batch, childKey: "0:directory-import" };
      const imported = await service.runDurableBulkMutationChild(
        {
          source: "directory-sync",
          ...importRef,
          jobId: `${operationId}:import`,
        },
        () =>
          importer.importEntitiesWithProgress(
            undefined,
            createMockProgressReporter(),
            100,
            importRef,
          ),
      );
      await service.settleDurableBulkMutationChild({
        operationId,
        childKey: importRef.childKey,
        jobId: `${operationId}:import`,
        outcome: "completed",
      });
      const cleanupRef = { ...batch, childKey: "1:directory-cleanup" };
      await service.runDurableBulkMutationChild(
        {
          source: "directory-sync",
          ...cleanupRef,
          jobId: `${operationId}:cleanup`,
        },
        () => importer.removeOrphanedEntities(cleanupRef),
      );
      await service.settleDurableBulkMutationChild({
        operationId,
        childKey: cleanupRef.childKey,
        jobId: `${operationId}:cleanup`,
        outcome: "completed",
      });
      expect(
        await service.getProjectionStore().getProjectionBatchDiagnostics(),
      ).toMatchObject({ preparing: 0, open: 0 });
      return imported;
    }
    const refused = await queuedImport("refused-import");
    expect(refused).toMatchObject({ imported: 0, failed: 1 });
    expect(JSON.stringify(refused.errors)).toContain("Clients");
    expect(
      await service.getEntity({
        source: true,
        entityType: "note",
        id: "imported",
      }),
    ).toBeNull();
    expect(
      (
        await request(
          "PUT",
          "entities",
          {
            entityType: "grouping-definitions",
            id: "grouping-definitions",
            frontmatter: {
              groupings: {
                clients: {
                  label: "Clients",
                  multiple: true,
                },
              },
            },
          },
          "admin",
        )
      ).status,
    ).toBe(200);
    expect(await queuedImport("reopened-import")).toMatchObject({
      imported: 1,
      failed: 0,
    });
    expect((await service.queryGroupingCatalog(query)).values).toEqual([
      { value: "Gamma", count: 1 },
    ]);
  });

  test("real directory-sync exports one file per identity and reimports exact multi-membership", async () => {
    const source = await createTestDirectory();
    cleanups.push(source.cleanup);
    const target = await createTestDirectory();
    cleanups.push(target.cleanup);
    const original = await open(source.dir, true);
    const syncPath = `${source.dir}/content`;
    const exporter = new DirectorySync({
      syncPath,
      entityService: original,
      logger: createSilentLogger(),
      autoSync: false,
    });
    await exporter.initialize();
    for (const entityType of ["note", "post"]) {
      const content = `---\ntitle: Shared\n${entityType === "post" ? "status: draft\nslug: shared\nexcerpt: Shared\nauthor: Tester\n" : ""}clients: [Acme, Beta]\nunclaimed: null\n---\n\n# Shared\n\nBody`;
      const parsed = original.deserializeEntity(content, entityType);
      await original.createEntity({
        entity: {
          ...parsed,
          metadata: parsed.metadata ?? {},
          content,
          entityType,
          id: "shared",
        },
        options: { contentForm: "document" },
      });
    }
    for (const entityType of ["note", "post"]) {
      const entity = await original.getEntity({
        source: true,
        entityType,
        id: "shared",
      });
      if (!entity) throw new Error("Missing export entity");
      await exporter.fileOps.writeEntity(entity);
    }
    const paths = (await exporter.getAllMarkdownFiles()).sort();
    expect(paths).toHaveLength(2);
    for (const path of paths) {
      const text = await readFile(`${syncPath}/${path}`, "utf8");
      expect(text).toContain("clients:");
      expect(text).toContain("unclaimed: null");
    }
    const imported = await open(target.dir, true);
    const importer = new DirectorySync({
      syncPath,
      entityService: imported,
      logger: createSilentLogger(),
      autoSync: false,
    });
    expect(await importer.importEntities()).toMatchObject({ imported: 2 });
    expect((await imported.queryGroupingCatalog(query)).values).toEqual([
      { value: "Acme", count: 2 },
      { value: "Beta", count: 2 },
    ]);
    const note = await original.getEntity({
      source: true,
      entityType: "note",
      id: "shared",
    });
    if (!note) throw new Error("Missing note");
    await original.updateEntity({
      entity: { ...note, content: note.content.replace("Acme", "Gamma") },
      options: { contentForm: "document" },
    });
    const updated = await original.getEntity({
      source: true,
      entityType: "note",
      id: "shared",
    });
    if (!updated) throw new Error("Missing updated note");
    await exporter.fileOps.writeEntity(updated);
    expect((await exporter.getAllMarkdownFiles()).sort()).toEqual(paths);
    expect(await importer.importEntities()).toMatchObject({
      imported: 1,
      skipped: 1,
    });
    expect(
      (
        await imported.queryGroupingMembers({ ...query, value: "Acme" })
      ).entities.map((entity) => [entity.entityType, entity.id]),
    ).toEqual([["post", "shared"]]);
    expect(
      (
        await imported.queryGroupingMembers({ ...query, value: "Gamma" })
      ).entities.map((entity) => [entity.entityType, entity.id]),
    ).toEqual([["note", "shared"]]);
  });
  test("creates, updates, exports/reimports, disables, and re-enables without losing source membership", async () => {
    const directory = await createTestDirectory();
    cleanups.push(directory.cleanup);
    let service = await open(directory.dir, true);
    for (const type of ["note", "post"]) {
      const source = `---\ntitle: Example\n${type === "post" ? "status: draft\n" : ""}slug: example\nexcerpt: Example\nauthor: Tester\nclients: [Acme, Beta]\nunclaimed: retained\n---\n\nBody`;
      const parsed = service.deserializeEntity(source, type);
      await service.createEntity({
        entity: {
          ...parsed,
          metadata: parsed.metadata ?? {},
          entityType: type,
          id: "legacy:entry",
          content: source,
        },
        options: { contentForm: "document" },
      });
    }
    expect((await service.queryGroupingCatalog(query)).values).toEqual([
      { value: "Acme", count: 2 },
      { value: "Beta", count: 2 },
    ]);
    const note = await service.getEntity(
      { source: true, entityType: "note", id: "legacy:entry" },
      noteSchema,
    );
    if (!note) throw new Error("Missing note");
    expect(note.metadata).not.toHaveProperty("clients");
    await service.updateEntity({
      entity: { ...note, content: note.content.replace("Body", "Edited body") },
      options: { contentForm: "document" },
    });
    const post = await service.getEntity(
      { source: true, entityType: "post", id: "legacy:entry" },
      blogPostSchema,
    );
    if (!post) throw new Error("Missing post");
    expect(post.metadata).not.toHaveProperty("clients");
    const path = `${directory.dir}/post.md`;
    await writeFile(path, service.serializeEntity(post));
    const exported = await readFile(path, "utf8");
    expect(
      service.deserializeEntity(exported, "post").metadata?.["clients"],
    ).toEqual(["Acme", "Beta"]);
    const fresh = await createTestDirectory();
    cleanups.push(fresh.cleanup);
    const imported = await open(fresh.dir, true);
    const parsedImport = imported.deserializeEntity(exported, "post");
    await imported.createEntity({
      entity: {
        ...parsedImport,
        metadata: parsedImport.metadata ?? {},
        entityType: "post",
        id: post.id,
        content: exported,
      },
      options: { contentForm: "document" },
    });
    expect(
      (
        await imported.queryGroupingMembers({ ...query, value: "Acme" })
      ).entities.map((entity) => entity.id),
    ).toEqual(["legacy:entry"]);
    service.close();
    services.splice(services.indexOf(service), 1);
    service = await open(directory.dir, false);
    const inactive = await service.getEntity(
      { source: true, entityType: "post", id: post.id },
      blogPostSchema,
    );
    if (!inactive) throw new Error("Missing inactive post");
    await service.updateEntity({
      entity: {
        ...inactive,
        content: inactive.content.replace("Body", "Unrelated body edit"),
      },
      options: { contentForm: "document" },
    });
    const saved = await service.getEntity({
      source: true,
      entityType: "post",
      id: post.id,
    });
    if (!saved) throw new Error("Missing saved post");
    expect(service.serializeEntity(saved)).toContain("clients:");
    expect(service.serializeEntity(saved)).toContain("unclaimed: retained");
    service.close();
    services.splice(services.indexOf(service), 1);
    service = await open(directory.dir, true);
    await service.reprojectRegisteredGroupings();
    expect((await service.queryGroupingCatalog(query)).values).toEqual([
      { value: "Acme", count: 2 },
      { value: "Beta", count: 2 },
    ]);
  });
});
