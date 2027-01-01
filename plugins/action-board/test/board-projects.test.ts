import { afterEach, describe, expect, it, spyOn } from "bun:test";
import { EntityRegistry, EntityService } from "@brains/entity-service";
import { migrateEntities } from "@brains/entity-service/migrate";
import {
  createMockShell,
  createServicePluginContext,
  recordStudioWorkspaces,
  registerAll,
} from "@brains/plugins/test";
import type {
  StudioWorkspaceActor,
  StudioWorkspaceRegistration,
} from "@brains/plugins";
import { createSilentLogger, createTestDirectory } from "@brains/test-utils";
import { generateMarkdown } from "@brains/utils/markdown-frontmatter";
import { z } from "@brains/utils/zod";
import {
  actionItemAdapter,
  actionItemRevision,
  actionItemSchema,
  type ActionItemEntity,
  type ActionItemMetadata,
  type ActionItemStatus,
} from "@brains/action-items";
import { createBoardHandlers } from "../src/board-handlers";
import { registerBoardWorkspace } from "../src/board-workspace";
import { boardContextFor, createActionBoardPlugins } from "./board-plugins";
import {
  createRefusingEmbeddingService,
  createTestEntityAdapter,
} from "@brains/entity-service/test";
import { baseEntitySchema } from "@brains/contracts";

const NOW = new Date("2026-10-15T12:00:00.000Z");

const niels: StudioWorkspaceActor = {
  interfaceType: "studio",
  userId: "u-niels",
  displayName: "Niels Ward",
  actor: { kind: "user", userId: "u-niels" },
  userPermissionLevel: "trusted",
  visibilityScope: "shared",
  isAnchor: false,
};

interface Card {
  id: string;
  text: string;
  status: ActionItemStatus;
  projects?: string[];
  dueDate?: string;
}

/** A type the Board has never heard of. */
interface Permit {
  id: string;
  title: string;
  todo?: string;
  status?: "asked" | "granted";
  visibility?: "restricted" | "shared";
  projects?: string[];
}

function metadataFor(status: ActionItemStatus): ActionItemMetadata {
  return {
    conversationId: "conv-1",
    channelId: "events",
    channelName: "events",
    interfaceType: "discord",
    capturedAt: "2026-10-10T10:20:00.000Z",
    status,
  };
}

function contentFor(card: Card, field = "projects"): string {
  return generateMarkdown(
    {
      ...metadataFor(card.status),
      ...(card.dueDate ? { dueDate: card.dueDate } : {}),
      ...(card.projects ? { [field]: card.projects } : {}),
    },
    `# Action item: ${card.text}\n\n${card.text}\n`,
  );
}

let close: (() => Promise<void>) | undefined;
afterEach(async () => {
  await close?.();
  close = undefined;
});

interface Brain {
  handlers: ReturnType<typeof createBoardHandlers>;
  service: EntityService;
  registration: StudioWorkspaceRegistration;
}

/** A real entity database, so grouping memberships project and query as they do in a brain. */
async function brain(
  cards: Card[],
  options: {
    grouping?: string;
    defined?: boolean;
    values?: string[];
    multiple?: boolean;
    /** Permits, a type that declares its next step, and their projects. */
    permits?: Permit[];
    /** A project page for this value of the grouping. */
    brief?: string;
    phase?: "active" | "archived";
  } = {},
): Promise<Brain> {
  const directory = await createTestDirectory();
  const logger = createSilentLogger();
  const registry = EntityRegistry.createFresh(logger);
  const shell = createMockShell();
  const key = options.grouping ?? "projects";
  const dbConfig = { url: `file:${directory.dir}/entities.db` };
  await migrateEntities(dbConfig, logger);
  const service = EntityService.createFresh({
    dbConfig,
    embeddingDbConfig: { url: `file:${directory.dir}/embeddings.db` },
    entityRegistry: registry,
    logger,
    jobQueueService: shell.getJobQueueService(),
    embeddingsEnabled: false,
    embeddingService: createRefusingEmbeddingService(),
  });
  shell.getEntityService = (): EntityService => service;
  shell.getEntityRegistry = (): EntityRegistry => registry;
  registry.registerEntityType(
    "action-item",
    actionItemSchema,
    actionItemAdapter,
  );
  registry.registerEntityType(
    "permit",
    baseEntitySchema,
    createTestEntityAdapter("permit"),
    { nextStep: { field: "todo", statuses: ["asked"] } },
  );
  if (options.defined !== false)
    registry.registerGrouping({
      key,
      field: key,
      label: "Projects",
      values: options.values,
      multiple: options.multiple,
      types: ["action-item", "permit"],
    });
  if (options.brief)
    registry.registerEntityType(
      "project",
      baseEntitySchema,
      createTestEntityAdapter("project"),
    );
  await service.initialize();
  close = async (): Promise<void> => {
    service.close();
    await directory.cleanup();
  };
  for (const card of cards) {
    await service.createEntity({
      entity: {
        id: card.id,
        entityType: "action-item",
        visibility: "shared",
        content: contentFor(card, key),
        metadata: {
          ...metadataFor(card.status),
          ...(card.dueDate ? { dueDate: card.dueDate } : {}),
        },
      },
    });
  }
  for (const permit of options.permits ?? []) {
    const { id, status = "asked", visibility = "shared", projects } = permit;
    const metadata = { title: permit.title, status, todo: permit.todo };
    await service.createEntity({
      entity: {
        id,
        entityType: "permit",
        visibility,
        content: generateMarkdown(
          { ...metadata, ...(projects ? { [key]: projects } : {}) },
          "",
        ),
        metadata,
      },
    });
  }
  if (options.brief)
    await service.createEntity({
      entity: {
        id: "brief",
        entityType: "project",
        visibility: "shared",
        content: `# ${options.brief}`,
        metadata: {
          grouping: key,
          value: options.brief,
          phase: options.phase ?? "active",
        },
      },
    });

  const { registered } = recordStudioWorkspaces(shell);
  const boardContext = createServicePluginContext(shell, "action-board");
  await registerBoardWorkspace(boardContextFor(boardContext), {
    now: () => NOW,
    visibility: "shared",
    projectGrouping: key,
    projectPages: true,
    members: async () => [
      { id: "u-niels", name: "Niels Ward" },
      { id: "u-sam", name: "Sam Rivera" },
    ],
  });
  const registration = registered.at(-1);
  if (!registration) throw new Error("Board was not registered");
  return {
    service,
    registration,
    handlers: createBoardHandlers(boardContextFor(boardContext), {
      projectGrouping: key,
      visibility: "shared",
      projectPages: true,
    }),
  };
}

const blockSchema = z.looseObject({ type: z.string(), id: z.string() });

async function blocks(
  registration: StudioWorkspaceRegistration,
  query?: Record<string, string>,
): Promise<z.output<typeof blockSchema>[]> {
  const { view } = z
    .object({ view: z.object({ blocks: z.array(blockSchema) }) })
    .parse(await registration.dataProvider(niels, query));
  return view.blocks;
}

const matrixSchema = z.looseObject({
  master: z.looseObject({
    cells: z.array(
      z.looseObject({
        id: z.string(),
        items: z.array(z.looseObject({ title: z.string() })),
      }),
    ),
  }),
});

async function boardTitles(
  registration: StudioWorkspaceRegistration,
  query?: Record<string, string>,
): Promise<Record<string, string[]>> {
  const detail = (await blocks(registration, query)).find(
    (block) => block.id === "board-detail",
  );
  return Object.fromEntries(
    matrixSchema.parse(detail).master.cells.map((cell) => [
      cell.id,
      // Cards written in the same millisecond have no defined order.
      cell.items.map((item) => item.title).sort(),
    ]),
  );
}

const projectControlSchema = z.looseObject({
  type: z.literal("query"),
  controls: z.array(
    z.looseObject({
      key: z.string(),
      label: z.string(),
      value: z.string().optional(),
      allLabel: z.string().optional(),
      options: z.array(
        z.looseObject({ value: z.string(), count: z.number().optional() }),
      ),
    }),
  ),
});

const columnSchema = z.looseObject({
  id: z.string(),
  count: z.number(),
  more: z.object({ label: z.string(), target: z.unknown() }).optional(),
});

async function columns(
  registration: StudioWorkspaceRegistration,
  query?: Record<string, string>,
): Promise<z.output<typeof columnSchema>[]> {
  const detail = (await blocks(registration, query)).find(
    (block) => block.id === "board-detail",
  );
  return z
    .looseObject({ master: z.looseObject({ cells: z.array(columnSchema) }) })
    .parse(detail).master.cells;
}

/** How many cards each column says it holds. */
async function columnCounts(
  registration: StudioWorkspaceRegistration,
  query?: Record<string, string>,
): Promise<Record<string, number>> {
  return Object.fromEntries(
    (await columns(registration, query)).map(({ id, count }) => [id, count]),
  );
}

const listSchema = z.looseObject({
  queryKey: z.string(),
  master: z.looseObject({
    type: z.literal("list"),
    items: z.array(
      z.looseObject({
        id: z.string(),
        title: z.string(),
        badges: z.array(z.looseObject({ label: z.string() })),
        actions: z.array(z.looseObject({ label: z.string() })),
      }),
    ),
  }),
  open: z.looseObject({ forId: z.string() }).optional(),
});

/** The Board read as a list. */
async function cardList(
  registration: StudioWorkspaceRegistration,
  query: Record<string, string> = {},
): Promise<z.output<typeof listSchema>> {
  return listSchema.parse(
    (await blocks(registration, { view: "list", ...query })).find(
      (block) => block.id === "board-detail",
    ),
  );
}

async function listTitles(
  registration: StudioWorkspaceRegistration,
  query?: Record<string, string>,
): Promise<string[]> {
  return (await cardList(registration, query)).master.items.map(
    ({ title }) => title,
  );
}

const CARDS: Card[] = [
  { id: "a", text: "Draft the hub brief", status: "open", projects: ["Hub"] },
  { id: "b", text: "Find a venue", status: "open", projects: ["Hub"] },
  { id: "c", text: "Ask the city", status: "blocked", projects: ["Hub"] },
  { id: "d", text: "Pick a date", status: "done", projects: ["Hub", "Fair"] },
  { id: "e", text: "Print posters", status: "doing", projects: ["Fair"] },
  { id: "f", text: "Water the plants", status: "open" },
];

describe("projects on the Board", () => {
  it("allows only the card owner to commit, checks revisions and refuses circular or foreign dependencies", async () => {
    const { registration, service } = await brain(CARDS);
    const run = registration.actionHandler;
    if (!run) throw new Error("No Board action");
    const read = async (id: string): Promise<ActionItemEntity> => {
      const item = await service.getEntity(
        { id, entityType: "action-item", visibilityScope: "shared" },
        actionItemSchema,
      );
      if (!item) throw new Error("missing");
      return item;
    };
    for (const id of ["a", "b"])
      await run({ actionId: "take", input: { id, project: "Hub" } }, niels);
    const plan = async (
      id: string,
      dependsOn: string[],
      // As the Board lists it; a project's own page names the stored version.
      versionOf: (card: ActionItemEntity) => string = actionItemRevision,
    ): Promise<{ actionId: string; input: Record<string, unknown> }> => ({
      actionId: "plan",
      input: {
        id,
        project: "Hub",
        revision: versionOf(await read(id)),
        commitment: true,
        dependsOn,
        milestone: "",
      },
    });
    const action = await plan("a", ["b"]);
    await expect(
      run(action, {
        ...niels,
        userId: "u-sam",
        actor: { kind: "user", userId: "u-sam" },
      }),
    ).rejects.toThrow();
    await expect(run(await plan("a", ["e"]), niels)).rejects.toThrow();
    expect(await run(action, niels)).toEqual({});
    expect(
      await run(await plan("a", ["b"], (card) => card.contentHash), niels),
    ).toEqual({});
    expect((await read("a")).metadata).toMatchObject({
      commitment: true,
      dependsOn: ["b"],
    });
    await expect(run(action, niels)).rejects.toThrow();
    await expect(run(await plan("b", ["a"]), niels)).rejects.toThrow();
  });
  it("resolves competing Take requests once, without handing a card to a stale claimant", async () => {
    const { registration, service } = await brain(CARDS);
    const run = registration.actionHandler;
    if (!run) throw new Error("No Board action");
    const sam: StudioWorkspaceActor = {
      ...niels,
      actor: { kind: "user", userId: "u-sam" },
      userId: "u-sam",
      displayName: "Sam Rivera",
    };
    const take = { actionId: "take", input: { id: "a", project: "Hub" } };
    const results = await Promise.allSettled([
      run(take, niels),
      run(take, sam),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.find((r) => r.status === "rejected")?.reason).toMatchObject({
      code: "conflict",
      publicMessage: expect.stringMatching(/taken/i),
    });
    const read = async (): Promise<ActionItemEntity | null> =>
      service.getEntity(
        { entityType: "action-item", id: "a", visibilityScope: "shared" },
        actionItemSchema,
      );
    const stored = await read();
    expect(stored?.metadata.assignedTo).toEqual([
      {
        name: results[0].status === "fulfilled" ? "Niels Ward" : "Sam Rivera",
        id: results[0].status === "fulfilled" ? "user:u-niels" : "user:u-sam",
      },
    ]);
    await expect(run(take, sam)).rejects.toMatchObject({ code: "conflict" });
    expect((await read())?.contentHash).toBe(stored?.contentHash);
    await expect(
      run({ ...take, input: { id: "b", project: "Fair" } }, niels),
    ).rejects.toMatchObject({ code: "conflict" });
    await expect(
      run({ ...take, input: { id: "d", project: "Hub" } }, niels),
    ).rejects.toMatchObject({ code: "conflict" });
  });
  it("keeps a launch into an empty project filtered, without inventing a brief", async () => {
    const { registration } = await brain(CARDS);
    const project = "New + empty";
    expect(await boardTitles(registration, { project })).toEqual({
      open: [],
      doing: [],
      blocked: [],
      done: [],
    });
    expect(await registration.dataProvider(niels, { project })).toMatchObject({
      view: {
        primaryAction: { label: `New task in ${project}`, input: { project } },
      },
    });
    expect((await boardTitles(registration))["open"]).toHaveLength(3);
  });

  it("creates under the configured filter and shows the project on the card", async () => {
    const { registration } = await brain([], { grouping: "initiatives" });
    expect(
      await registration.actionHandler?.(
        {
          actionId: "create",
          input: { title: "Check eligibility", project: "Harbor" },
        },
        niels,
      ),
    ).toEqual({});
    expect(
      (await boardTitles(registration, { project: "Harbor" }))["open"],
    ).toEqual(["Check eligibility"]);
    const data = await registration.dataProvider(niels, { project: "Harbor" });
    expect(data).toMatchObject({
      view: { primaryAction: { input: { project: "Harbor" } } },
    });
    expect(JSON.stringify(await blocks(registration))).toContain(
      '"badges":[{"label":"Harbor"}]',
    );
  });

  it("replaces only the selected membership and refuses a stale edit", async () => {
    const { service, registration } = await brain(CARDS);
    const card = await service.getEntity({
      entityType: "action-item",
      id: "d",
      visibilityScope: "shared",
    });
    if (!card || !registration.actionHandler)
      throw new Error("Missing card or action");
    const run = registration.actionHandler;
    const change = (project: string): Promise<unknown> =>
      run(
        {
          actionId: "project",
          input: {
            id: card.id,
            revision: card.contentHash,
            previousProject: "Hub",
            project,
          },
        },
        niels,
      );
    expect(await change("Harbor")).toEqual({});
    expect(
      (await boardTitles(registration, { project: "Hub" }))["done"],
    ).toEqual([]);
    for (const project of ["Fair", "Harbor"])
      expect((await boardTitles(registration, { project }))["done"]).toEqual([
        "Pick a date",
      ]);
    await expect(change("Other")).rejects.toMatchObject({ code: "conflict" });
  });

  it("rejects non-vocabulary values and a second membership on a single-project Board", async () => {
    const { registration, service } = await brain(CARDS.slice(0, 1), {
      values: ["Hub", "Fair"],
      multiple: false,
    });
    const run = registration.actionHandler;
    const card = await service.getEntity({
      entityType: "action-item",
      id: "a",
      visibilityScope: "shared",
    });
    if (!run || !card) throw new Error("Missing fixture");
    await expect(
      run(
        { actionId: "create", input: { title: "Invalid", project: "hub" } },
        niels,
      ),
    ).rejects.toMatchObject({ code: "invalid_input" });
    await expect(
      run(
        {
          actionId: "project",
          input: { id: "a", revision: card.contentHash, project: "Fair" },
        },
        niels,
      ),
    ).rejects.toMatchObject({ code: "invalid_input" });
    expect((await boardTitles(registration))["open"]).toEqual([
      "Draft the hub brief",
    ]);
  });

  it("refuses project writes without an admitted grouping", async () => {
    const { registration } = await brain([], { defined: false });
    if (!registration.actionHandler) throw new Error("No action");
    await expect(
      registration.actionHandler(
        {
          actionId: "create",
          input: { title: "Do not write", project: "Hub" },
        },
        niels,
      ),
    ).rejects.toMatchObject({ code: "invalid_input" });
    expect((await boardTitles(registration))["open"]).toEqual([]);
  });
  it("offers each project as a filter, with how many cards it holds", async () => {
    const { registration } = await brain(CARDS);

    const control = projectControlSchema.parse(
      (await blocks(registration)).find(
        (block) => block.id === "board-filters",
      ),
    ).controls[0];

    expect(control?.key).toBe("project");
    expect(control?.allLabel).toBe("All projects");
    expect(control?.options.map(({ value, count }) => [value, count])).toEqual([
      ["Fair", 2],
      ["Hub", 4],
    ]);
  });

  it("never opens a different project’s card or reinterprets another grouping", async () => {
    const { registration } = await brain(CARDS);
    const page = JSON.stringify(
      await registration.dataProvider(niels, { project: "Hub", card: "e" }),
    );
    expect(page).not.toContain("Print posters");
    expect(page).toContain("Draft the hub brief");
    await expect(
      registration.dataProvider(niels, {
        project: "Hub",
        projectKey: "projects",
      }),
    ).rejects.toThrow("data loader failed");
    await expect(
      registration.dataProvider(niels, {
        project: "Hub",
        projectKey: "initiatives",
      }),
    ).rejects.toThrow();
  });

  it("filters the board to a project's members", async () => {
    const { registration } = await brain(CARDS);

    expect(await boardTitles(registration, { project: "Hub" })).toEqual({
      open: ["Draft the hub brief", "Find a venue"],
      doing: [],
      blocked: ["Ask the city"],
      done: ["Pick a date"],
    });
    const all = await boardTitles(registration);
    expect(all["open"]).toContain("Water the plants");
  });

  it("tells the brain there is no such project, not that it has no tasks", async () => {
    const { handlers } = await brain(CARDS, {
      brief: "Quay",
      phase: "archived",
      permits: [
        {
          id: "p",
          title: "Permit",
          todo: "Ask the mayor",
          projects: ["Tower"],
        },
      ],
    });
    const read = (
      input: Parameters<typeof handlers.read>[1],
    ): ReturnType<typeof handlers.read> =>
      handlers.read(
        {
          actor: { id: "u-niels" },
          ref: niels.actor,
          permission: "trusted",
          isAnchor: false,
        },
        input,
      );
    // The name of a channel, which the brain takes for a project's.
    for (const narrowed of [{}, { status: "blocked" }, { card: "e" }] as const)
      await expect(
        read({ project: "fair-planning", ...narrowed }),
      ).rejects.toMatchObject({
        publicMessage: expect.stringContaining("Choose one of: Fair, Hub."),
      });
    // A project with no such task, one with only a next step, one archived.
    for (const known of [
      { project: "Hub", status: "dropped" },
      { project: "Tower", status: "blocked" },
      { project: "Quay" },
    ] as const)
      expect(await read(known)).toMatchObject({ cards: [], total: 0 });
  });

  it("refuses an incomplete project instead of reporting a partial total", async () => {
    const { service, registration } = await brain(CARDS);
    const read = service.queryGroupingMembers.bind(service);
    spyOn(service, "queryGroupingMembers").mockImplementation(
      async (request) => {
        const result = await read(request);
        return { ...result, total: result.total + 1 };
      },
    );
    await expect(
      registration.dataProvider(niels, { project: "Hub" }),
    ).rejects.toThrow();
  });
  it("counts every card of a column, though Done shows only the latest, and leads to the rest", async () => {
    const finished = Array.from({ length: 26 }, (_, index) => ({
      id: `done-${index}`,
      text: `Task ${index}`,
      status: "done" as const,
      projects: ["Hub"],
    }));
    const { registration } = await brain([...finished, ...CARDS]);

    expect(await columnCounts(registration)).toEqual({
      open: 3,
      doing: 1,
      blocked: 1,
      done: 27,
    });
    expect(await columnCounts(registration, { project: "Hub" })).toEqual({
      open: 2,
      doing: 0,
      blocked: 1,
      done: 27,
    });
    expect(
      (await boardTitles(registration, { project: "Hub" }))["done"],
    ).toHaveLength(20);
    const done = (await columns(registration)).at(-1);
    expect(done?.more).toEqual({
      label: "All 27 tasks",
      target: { kind: "query", query: { view: "list", status: "done" } },
    });
    expect((await columns(registration))[0]?.more).toBeUndefined();
  });

  it("counts my cards where only mine are shown", async () => {
    const { registration } = await brain(CARDS);
    await registration.actionHandler?.(
      { actionId: "take", input: { id: "a", project: "Hub" } },
      niels,
    );
    const query = { project: "Hub", assigned: "me" };

    expect(await boardTitles(registration, query)).toEqual({
      open: ["Draft the hub brief"],
      doing: [],
      blocked: [],
      done: [],
    });
    expect(await columnCounts(registration, query)).toEqual({
      open: 1,
      doing: 0,
      blocked: 0,
      done: 0,
    });
    expect(await columnCounts(registration, { assigned: "me" })).toEqual({
      open: 1,
      doing: 0,
      blocked: 0,
      done: 0,
    });
  });

  it("is a project's own tab without naming, picking or linking to that project again", async () => {
    const { registration, handlers } = await brain(CARDS, { brief: "Hub" });
    const within = { project: "Hub", projectKey: "projects" };
    const read = await handlers.read(
      {
        actor: { id: "u-niels" },
        ref: niels.actor,
        permission: "trusted",
        isAnchor: false,
      },
      { ...within, status: "blocked", present: true },
    );
    expect(read.pageView?.query).toEqual({
      ...within,
      status: "blocked",
      view: "list",
    });
    const tab = await blocks(registration, {
      project: "Hub",
      projectKey: "projects",
    });
    expect(tab.map((block) => block.id)).toEqual(["board-detail"]);
    expect(
      (await blocks(registration, { project: "Hub" })).map(({ id }) => id),
    ).toEqual(["board-filters", "project-page", "board-detail"]);
  });

  it("says nothing of when a card was finished where none is", async () => {
    const { registration } = await brain([]);
    const board = JSON.stringify(await blocks(registration));
    expect(board).toContain("Nothing finished yet.");
    expect(board).not.toContain("14 days");
  });

  it("keeps an item when its project is removed", async () => {
    const { service, registration } = await brain(CARDS);
    const stored = await service.getEntity({
      entityType: "action-item",
      id: "e",
      visibilityScope: "shared",
    });
    if (!stored) throw new Error("missing fixture");
    await service.updateEntity({
      entity: {
        ...stored,
        content: contentFor({
          id: "e",
          text: "Print posters",
          status: "doing",
          projects: [],
        }),
      },
    });

    expect(await boardTitles(registration, { project: "Fair" })).toEqual({
      open: [],
      doing: [],
      blocked: [],
      done: ["Pick a date"],
    });
    expect((await boardTitles(registration))["doing"]).toEqual([
      "Print posters",
    ]);
  });

  it("reads the grouping the brain configures", async () => {
    const { registration } = await brain(CARDS, { grouping: "initiatives" });

    const control = projectControlSchema.parse(
      (await blocks(registration)).find(
        (block) => block.id === "board-filters",
      ),
    ).controls[0];
    expect(control?.options.map(({ value }) => value)).toEqual(["Fair", "Hub"]);
    expect(await boardTitles(registration, { project: "Fair" })).toMatchObject({
      doing: ["Print posters"],
      done: ["Pick a date"],
    });
  });

  it("shows no project filter when the brain defines no project grouping", async () => {
    const { registration } = await brain(CARDS.slice(5), { defined: false });

    await expect(
      registration.dataProvider(niels, { project: "Hub" }),
    ).rejects.toThrow();
    const ids = (await blocks(registration)).map((block) => block.id);
    expect(ids).not.toContain("board-filters");
    expect(ids).not.toContain("project-page");
    expect(await boardTitles(registration)).toEqual({
      open: ["Water the plants"],
      doing: [],
      blocked: [],
      done: [],
    });
  });
});

describe("the Board as a list", () => {
  const LISTED: Card[] = [
    ...CARDS,
    { id: "g", text: "Rent a boat", status: "dropped", projects: ["Hub"] },
  ];

  it("is the same page, switched in its head, with the same moves on every card", async () => {
    const { registration } = await brain(LISTED);
    const view = async (query?: Record<string, string>): Promise<unknown> =>
      registration.dataProvider(niels, query);
    expect(await view()).toMatchObject({
      view: {
        viewQuery: {
          key: "view",
          label: "View",
          allLabel: "Board",
          allFirst: true,
          options: [{ value: "list", label: "List" }],
        },
      },
    });
    expect(await view({ view: "list" })).toMatchObject({
      view: { title: "Tasks", viewQuery: { value: "list" } },
    });
    const { items } = (await cardList(registration)).master;
    expect(
      items.find(({ id }) => id === "a")?.actions.map(({ label }) => label),
    ).toEqual(["Start", "Block", "Mark done", "Drop"]);
  });

  it("holds every card with where it stands, the dropped ones too", async () => {
    const { registration } = await brain(LISTED);
    const { items } = (await cardList(registration)).master;
    expect(
      Object.fromEntries(
        items.map(({ title, badges }) => [title, badges[0]?.label]),
      ),
    ).toEqual({
      "Draft the hub brief": "To do",
      "Find a venue": "To do",
      "Ask the city": "Blocked",
      "Pick a date": "Done",
      "Print posters": "Doing",
      "Water the plants": "To do",
      "Rent a boat": "Dropped",
    });
  });

  it.each([{}, { project: "Hub" }])(
    "finds cards by their words and by where they stand, with %p",
    async (within) => {
      const { registration } = await brain(LISTED);
      expect(
        await listTitles(registration, { ...within, q: "HUB brief" }),
      ).toEqual(["Draft the hub brief"]);
      expect(
        await listTitles(registration, { ...within, status: "dropped" }),
      ).toEqual(["Rent a boat"]);
      expect(
        await listTitles(registration, {
          ...within,
          status: "blocked",
          q: "boat",
        }),
      ).toEqual([]);
    },
  );

  it.each([{}, { project: "Hub" }])(
    "puts what is due first at the top when asked, what has no date last, with %p",
    async (within) => {
      const { registration } = await brain([
        { id: "x", text: "Someday", status: "open", projects: ["Hub"] },
        {
          id: "y",
          text: "Later",
          status: "open",
          projects: ["Hub"],
          dueDate: "2026-11-20",
        },
        {
          id: "z",
          text: "Soon",
          status: "open",
          projects: ["Hub"],
          dueDate: "2026-10-20",
        },
      ]);
      expect(
        await listTitles(registration, { ...within, sort: "due" }),
      ).toEqual(["Soon", "Later", "Someday"]);
    },
  );

  it.each([{}, { project: "Hub" }])(
    "pages through every finished card, with %p",
    async (within) => {
      const { registration } = await brain(
        Array.from({ length: 60 }, (_, index) => ({
          id: `done-${index}`,
          text: `Task ${index}`,
          status: "done" as const,
          projects: ["Hub"],
        })),
      );
      const query = { ...within, status: "done" };
      const first = await listTitles(registration, query);
      const next = await listTitles(registration, { ...query, offset: "50" });
      expect(first).toHaveLength(50);
      expect(next).toHaveLength(10);
      expect(new Set([...first, ...next]).size).toBe(60);
      expect(
        (await blocks(registration, { view: "list", ...query })).at(-1),
      ).toMatchObject({
        id: "board-pages",
        pagination: { offset: 0, limit: 50, total: 60 },
      });
    },
  );

  it("keeps the project, and opens a card beside the list as the Board does", async () => {
    const { registration } = await brain(LISTED, { brief: "Hub" });
    const inHub = { project: "Hub", projectKey: "projects" };
    const titles = await listTitles(registration, inHub);
    // The project's own tab says already where a new card goes.
    expect(await registration.dataProvider(niels, inHub)).toMatchObject({
      view: { primaryAction: { label: "New task", input: { project: "Hub" } } },
    });
    expect(titles).not.toContain("Print posters");
    expect(titles).toContain("Rent a boat");
    expect((await cardList(registration, { card: "e" })).open?.forId).toBe("e");
  });

  it("ignores a filter it does not know instead of refusing the page", async () => {
    const { registration } = await brain(LISTED);
    expect(
      await listTitles(registration, {
        status: "archived",
        sort: "color",
        offset: "-3",
      }),
    ).toHaveLength(7);
  });
});

describe("projects on the installed Board, by the caller's visibility", () => {
  it("reads a project at the caller's scope, and refuses a public caller", async () => {
    const { service } = await brain([]);
    const write = async (
      id: string,
      text: string,
      projects: string[],
      visibility: "public" | "shared" | "restricted",
    ): Promise<void> => {
      await service.createEntity({
        entity: {
          id,
          entityType: "action-item",
          visibility,
          content: contentFor({ id, text, status: "open", projects }),
          metadata: metadataFor("open"),
        },
      });
    };
    await write("p1", "Announce the fair", ["Fair"], "public");
    await write("p2", "Book the tent", ["Fair"], "shared");
    await write("p3", "Pay the deposit", ["Fair"], "restricted");
    await write("p4", "Plan the retreat", ["Retreat"], "shared");

    // The package as a brain installs it, on the same store and groupings.
    const shell = createMockShell();
    shell.getEntityService = (): EntityService => service;
    const registry = EntityRegistry.createFresh(createSilentLogger());
    registry.registerEntityType(
      "action-item",
      actionItemSchema,
      actionItemAdapter,
    );
    registry.registerGrouping({
      key: "projects",
      field: "projects",
      label: "Projects",
      types: ["action-item"],
    });
    shell.getEntityRegistry = (): EntityRegistry => registry;
    const { registered } = recordStudioWorkspaces(shell);
    const plugins = createActionBoardPlugins({ cardVisibility: "shared" });
    const capabilities = await registerAll(shell, plugins);
    for (const plugin of plugins) await plugin.ready?.();
    const tool = capabilities
      .flatMap((c) => c.tools)
      .find((t) => t.name === "action-board_list");
    if (!tool) throw new Error("Missing Board read");
    const caller = {
      interfaceType: "web-chat",
      actor: niels.actor,
      userPermissionLevel: niels.userPermissionLevel,
      displayName: "Niels Ward",
      conversationId: "web-chat:private",
      channelId: "private",
    };
    expect(
      await tool.handler({ project: "Fair", present: true }, caller),
    ).toMatchObject({
      data: {
        pageView: { query: { project: "Fair", view: "board" }, total: 2 },
      },
    });
    // The key only says whose page it is. One that is made up says nothing.
    const madeUp = { project: "Fair", projectKey: "wrong" };
    expect(await tool.handler(madeUp, caller)).toMatchObject({
      success: true,
      data: { total: 2 },
    });
    expect(
      await tool.handler({ ...madeUp, present: true }, caller),
    ).toHaveProperty("data.pageView.query", { project: "Fair", view: "board" });
    // Whoever asked for a name there is none of is told which there are.
    expect(
      JSON.stringify(
        await tool.handler({ project: "Fare", present: true }, caller),
      ),
    ).toContain("Fair");
    const outside = await tool.handler({ project: "Fair", card: "p4" }, caller);
    expect(outside).toMatchObject({ success: true, data: { total: 2 } });
    expect(outside).not.toHaveProperty("data.open");
    const registration = registered.at(-1);
    if (!registration) throw new Error("Board was not registered");

    const visitor: StudioWorkspaceActor = {
      ...niels,
      userPermissionLevel: "public",
      visibilityScope: "public",
    };
    const view = async (
      actor: StudioWorkspaceActor,
      query: Record<string, string>,
    ): Promise<{ projects: string[]; titles: string[] }> => {
      const { view: shown } = z
        .object({ view: z.object({ blocks: z.array(blockSchema) }) })
        .parse(await registration.dataProvider(actor, query));
      const control = projectControlSchema.safeParse(
        shown.blocks.find((block) => block.type === "query"),
      );
      const detail = matrixSchema.parse(
        shown.blocks.find((block) => block.id === "board-detail"),
      );
      return {
        projects: control.success
          ? (control.data.controls[0]?.options ?? []).map(({ value }) => value)
          : [],
        titles: detail.master.cells
          .flatMap((cell) => cell.items.map((item) => item.title))
          .sort(),
      };
    };

    // The Board is the team's: a public caller is refused before it reads.
    await expect(view(visitor, { project: "Fair" })).rejects.toThrow(
      "below its admission policy",
    );
    // A trusted member reads at the shared scope: no restricted card or
    // project, in the filter or under it.
    expect(await view(niels, { project: "Fair" })).toEqual({
      projects: ["Fair", "Retreat"],
      titles: ["Announce the fair", "Book the tent"],
    });
  });
});

describe("the next steps of other entries", () => {
  const rowSchema = z.looseObject({
    id: z.string(),
    title: z.string(),
    metadata: z.array(z.string()),
    badges: z.array(z.object({ label: z.string() })).optional(),
    link: z.unknown().optional(),
    actions: z.array(z.unknown()).optional(),
  });
  const detail = z.object({
    master: z.union([
      z.looseObject({ type: z.literal("list"), items: z.array(rowSchema) }),
      z.looseObject({
        type: z.literal("matrix"),
        cells: z.array(
          z.looseObject({
            id: z.string(),
            count: z.number(),
            items: z.array(rowSchema),
          }),
        ),
      }),
    ]),
  });
  /** What the page lists: under To do, or in the whole list. */
  async function shown(
    { registration }: Brain,
    query: Record<string, string> = {},
  ): Promise<{ rows: z.output<typeof rowSchema>[]; count?: number }> {
    const block = (await blocks(registration, query)).find(
      ({ type }) => type === "detail",
    );
    const { master } = detail.parse(block);
    if (master.type === "list") return { rows: master.items };
    const todo = master.cells.find(({ id }) => id === "open");
    return { rows: todo?.items ?? [], count: todo?.count ?? 0 };
  }
  const titles = async (
    of: Brain,
    query?: Record<string, string>,
  ): Promise<string[]> => (await shown(of, query)).rows.map((row) => row.title);

  const harbor: Permit = {
    id: "harbor",
    title: "Harbor permit",
    todo: "Send the drawings",
    projects: ["Harbor"],
  };
  const cards: Card[] = [
    { id: "a", text: "Book the choir", status: "open", projects: ["Harbor"] },
    { id: "b", text: "Print the maps", status: "done" },
  ];

  it("includes entry next steps in the presented Tasks total, also beyond a source batch", async () => {
    const permits = Array.from({ length: 501 }, (_, index) => ({
      ...harbor,
      id: `permit-${index}`,
    }));
    const team = await brain(cards, { permits });
    const caller = {
      actor: { id: "u-niels" },
      ref: niels.actor,
      permission: "trusted" as const,
      isAnchor: false,
    };
    for (const view of ["board", "list"] as const) {
      const result = await team.handlers.read(caller, {
        project: "Harbor",
        present: true,
        view,
      });
      expect(result.nextSteps).toHaveLength(25);
      expect(result.pageView?.total).toBe(502);
      expect(result.cards).toHaveLength(1);
    }
    expect((await shown(team, { project: "Harbor" })).count).toBe(502);
    // It writes every one of them, which takes a busy machine a while.
  }, 30_000);
  it("tell the brain which row of the page each task and step is", async () => {
    const team = await brain(
      [
        { id: "a", text: "Book the choir", status: "open" },
        { id: "b", text: "Print the maps", status: "done" },
        {
          id: "c",
          text: "Order lanterns",
          status: "open",
          dueDate: "2026-11-20",
        },
        { id: "d", text: "Paint the door", status: "open" },
      ],
      { permits: [harbor, { ...harbor, id: "second", todo: "Ask the mayor" }] },
    );
    const caller = {
      actor: { id: "u-niels" },
      ref: niels.actor,
      permission: "trusted" as const,
      isAnchor: false,
    };
    for (const query of [
      { view: "board" },
      { view: "list" },
      { view: "list", sort: "due" },
      { view: "list", status: "open" },
    ] as const) {
      const { cards: read, nextSteps = [] } = await team.handlers.read(
        caller,
        query,
      );
      const todo = [
        ...read
          .filter(({ status }) => query.view === "list" || status === "open")
          .map(({ row, title }) => ({ row, title })),
        ...nextSteps.map(({ row, nextStep }) => ({ row, title: nextStep })),
      ].sort((one, other) => (one.row ?? 0) - (other.row ?? 0));
      expect(todo).toEqual(
        (await titles(team, query)).map((title, index) => ({
          row: index + 1,
          title,
        })),
      );
    }
    // Nothing stands between the tasks here, so their own order says it.
    const { cards: done } = await team.handlers.read(caller, {
      status: "done",
    });
    expect(done.map(({ row, title }) => ({ row, title }))).toEqual([
      { row: undefined, title: "Print the maps" },
    ]);
  });

  it("stand in To do and lead to the entry they belong to, which is where they are done", async () => {
    const { rows, count } = await shown(
      await brain(cards, { permits: [harbor] }),
    );
    expect(count).toBe(2);
    const step = rows.find(({ title }) => title === "Send the drawings");
    expect(step).toMatchObject({
      metadata: ["Permit: Harbor permit"],
      badges: [{ label: "Harbor" }],
      link: { entityType: "permit", id: "harbor" },
    });
    expect(step?.actions).toBeUndefined();
  });

  it("are only those still to do, of entries this reader may read", async () => {
    const team = await brain(cards, {
      permits: [
        harbor,
        { id: "granted", title: "Granted", todo: "Old", status: "granted" },
        { id: "none", title: "Nothing to do" },
        {
          id: "secret",
          title: "Secret",
          todo: "Call the lawyer",
          visibility: "restricted",
        },
      ],
    });
    expect((await titles(team)).sort()).toEqual([
      "Book the choir",
      "Send the drawings",
    ]);
  });

  it("are in the list too, found by their own words or their entry's, never among finished or my own", async () => {
    const team = await brain(cards, { permits: [harbor] });
    const list = { view: "list" };
    expect(await titles(team, list)).toContain("Send the drawings");
    expect(await titles(team, { ...list, q: "drawings" })).toEqual([
      "Send the drawings",
    ]);
    expect(await titles(team, { ...list, q: "harbor permit" })).toEqual([
      "Send the drawings",
    ]);
    expect(await titles(team, { ...list, status: "done" })).toEqual([
      "Print the maps",
    ]);
    expect(await titles(team, { assigned: "me" })).toEqual([]);
  });

  it("follow the project the page is about", async () => {
    const team = await brain(cards, {
      permits: [
        harbor,
        { ...harbor, id: "other", todo: "Ask the mayor", projects: ["Tower"] },
      ],
    });
    expect((await titles(team, { project: "Harbor" })).sort()).toEqual([
      "Book the choir",
      "Send the drawings",
    ]);
  });

  it("shift no card from one page of the list to the next", async () => {
    const many = Array.from({ length: 54 }, (_, index): Card => ({
      id: `card-${index}`,
      text: `Task ${index}`,
      status: "open",
      ...(index % 2 ? { dueDate: `2026-11-${10 + (index % 18)}` } : {}),
    }));
    const team = await brain(many, {
      permits: [harbor, { ...harbor, id: "second", todo: "Ask the mayor" }],
    });
    for (const sort of ["due", "changed"]) {
      const list = { view: "list", sort };
      const [first, second] = await Promise.all([
        titles(team, list),
        titles(team, { ...list, offset: "50" }),
      ]);
      expect(first).toHaveLength(50);
      expect(second).toHaveLength(6);
      expect(new Set([...first, ...second]).size).toBe(56);
    }
  });
});
