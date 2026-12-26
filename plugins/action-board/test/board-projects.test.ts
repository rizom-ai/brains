import { afterEach, describe, expect, it } from "bun:test";
import { EntityRegistry, EntityService } from "@brains/entity-service";
import { migrateEntities } from "@brains/entity-service/migrate";
import {
  createMockShell,
  createServicePluginContext,
  recordStudioWorkspaces,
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
import { registerBoardWorkspace } from "../src/board-workspace";
import { boardContextFor, createActionBoardPlugins } from "./board-plugins";
import { createRefusingEmbeddingService } from "@brains/entity-service/test";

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
  if (options.defined !== false)
    registry.registerGrouping({
      key,
      field: key,
      label: "Projects",
      values: options.values,
      multiple: options.multiple,
      types: ["action-item"],
    });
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
        metadata: metadataFor(card.status),
      },
    });
  }

  const { registered } = recordStudioWorkspaces(shell);
  const boardContext = createServicePluginContext(shell, "action-board");
  await registerBoardWorkspace(boardContextFor(boardContext), {
    now: () => NOW,
    visibility: "shared",
    projectGrouping: key,
    members: async () => [
      { id: "u-niels", name: "Niels Ward" },
      { id: "u-sam", name: "Sam Rivera" },
    ],
  });
  const registration = registered.at(-1);
  if (!registration) throw new Error("Board was not registered");
  return { service, registration };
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

const rollupSchema = z.looseObject({
  type: z.literal("card"),
  label: z.string(),
  blocks: z.array(z.looseObject({ type: z.string(), id: z.string() })),
});
const countsSchema = z.looseObject({
  type: z.literal("stats"),
  items: z.array(
    z.object({
      label: z.string(),
      value: z.number(),
      tone: z.string().optional(),
    }),
  ),
});
const blockedListSchema = z.looseObject({
  items: z.array(z.looseObject({ title: z.string() })),
});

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
        primaryAction: { label: `New card in ${project}`, input: { project } },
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
        (block) => block.id === "board-projects",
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

  it("rolls a project up into counts per column and its blocked cards", async () => {
    const { registration } = await brain(CARDS);

    const rollup = rollupSchema.parse(
      (await blocks(registration, { project: "Hub" })).find(
        (block) => block.id === "project-rollup",
      ),
    );

    expect(rollup.label).toBe("Hub");
    const counts = countsSchema.parse(
      rollup.blocks.find((block) => block.id === "project-counts"),
    );
    expect(counts.items).toEqual([
      { label: "To do", value: 2 },
      { label: "Doing", value: 0 },
      { label: "Blocked", value: 1, tone: "warn" },
      { label: "Done", value: 1 },
    ]);
    const blocked = blockedListSchema.parse(
      rollup.blocks.find((block) => block.id === "project-blocked"),
    );
    expect(blocked.items.map((item) => item.title)).toEqual(["Ask the city"]);
  });

  it("counts every finished card of a project, though its column shows the latest", async () => {
    const finished = Array.from({ length: 26 }, (_, index) => ({
      id: `done-${index}`,
      text: `Task ${index}`,
      status: "done" as const,
      projects: ["Hub"],
    }));
    const { registration } = await brain(finished);

    const rollup = rollupSchema.parse(
      (await blocks(registration, { project: "Hub" })).find(
        (block) => block.id === "project-rollup",
      ),
    );
    expect(
      countsSchema.parse(
        rollup.blocks.find((block) => block.id === "project-counts"),
      ).items,
    ).toContainEqual({ label: "Done", value: 26 });
    expect(
      (await boardTitles(registration, { project: "Hub" }))["done"],
    ).toHaveLength(20);
  });

  it("rolls up the whole project while the columns show only my cards", async () => {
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
    const rollup = rollupSchema.parse(
      (await blocks(registration, query)).find(
        (block) => block.id === "project-rollup",
      ),
    );
    expect(
      countsSchema
        .parse(rollup.blocks.find((block) => block.id === "project-counts"))
        .items.map(({ value }) => value),
    ).toEqual([2, 0, 1, 1]);
    expect(
      blockedListSchema
        .parse(rollup.blocks.find((block) => block.id === "project-blocked"))
        .items.map(({ title }) => title),
    ).toEqual(["Ask the city"]);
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
        (block) => block.id === "board-projects",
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
    expect(ids).not.toContain("board-projects");
    expect(ids).not.toContain("project-rollup");
    expect(await boardTitles(registration)).toEqual({
      open: ["Water the plants"],
      doing: [],
      blocked: [],
      done: [],
    });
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
    for (const plugin of createActionBoardPlugins({
      cardVisibility: "shared",
    })) {
      await plugin.register(shell);
      await plugin.ready?.();
    }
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
