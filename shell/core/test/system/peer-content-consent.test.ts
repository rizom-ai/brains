import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { EntityRegistry, EntityService } from "@brains/entity-service";
import { migrateEntities } from "@brains/entity-service/migrate";
import {
  createRefusingEmbeddingService,
  createTestEntityAdapter,
} from "@brains/entity-service/test";
import { AnchorProfileAdapter } from "@brains/identity-service";
import {
  trackPeerContent,
  type PeerContentAsk,
} from "@brains/operation-context";
import { createMockShell } from "@brains/plugins/test";
import type { Tool, ToolResponse } from "@brains/mcp-service";
import { baseEntitySchema, type BaseEntity } from "@brains/entity-service";
import { createSilentLogger, createTestDirectory } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import { createEntityCreateTool } from "../../src/system/entity-create-tool";
import { createEntityUpdateTool } from "../../src/system/entity-update-tool";
import { createMockSystemServices } from "./mock-services";

/**
 * What a write is told of the other brains' words it is made from, in a chat
 * that asks for approval and in a direct call that says so itself.
 */
const PEER = "third.example";

const confirmation = z.object({
  needsConfirmation: z.literal(true),
  summary: z.string(),
  preview: z.string(),
  args: z.record(z.string(), z.unknown()),
});
const failure = z.object({ success: z.literal(false), error: z.string() });

let service: EntityService;
let cleanup: () => Promise<void>;
let update: Tool;
let create: Tool;

beforeEach(async () => {
  const directory = await createTestDirectory();
  cleanup = directory.cleanup;
  const logger = createSilentLogger();
  const registry = EntityRegistry.createFresh(logger);
  const profile = new AnchorProfileAdapter();
  registry.registerEntityType(profile.entityType, profile.schema, profile, {
    ownWordsOnly: true,
  });
  registry.registerEntityType(
    "note",
    baseEntitySchema,
    createTestEntityAdapter("note"),
  );
  const dbConfig = { url: `file:${directory.dir}/entities.db` };
  await migrateEntities(dbConfig, logger);
  service = EntityService.createFresh({
    dbConfig,
    embeddingDbConfig: { url: `file:${directory.dir}/embeddings.db` },
    entityRegistry: registry,
    logger,
    jobQueueService: createMockShell().getJobQueueService(),
    embeddingsEnabled: false,
    embeddingService: createRefusingEmbeddingService(),
  });
  await service.initialize();
  await service.createEntity({
    entity: { id: "page", entityType: "note", content: "Own", metadata: {} },
  });
  await service.createEntity({
    entity: {
      id: "anchor-profile",
      entityType: "anchor-profile",
      content: "---\nname: Mira\n---\nHello\n",
      metadata: {},
    },
  });
  const services = createMockSystemServices({
    entityRegistry: registry,
    entityService: service,
  });
  update = createEntityUpdateTool(services);
  create = createEntityCreateTool(services);
});

afterEach(async () => {
  service.close();
  await cleanup();
});

const read = (
  id: string,
  visibilityScope: "public" | "restricted" = "restricted",
  entityType = "note",
): Promise<BaseEntity | null> =>
  service.getEntity({ entityType, id, visibilityScope });

/** A call made after its caller read what the peer shared, or did not. */
const call = (
  tool: Tool,
  input: Record<string, unknown>,
  asks: PeerContentAsk,
  brains: string[] = [PEER],
): Promise<ToolResponse> =>
  trackPeerContent(
    async () =>
      tool.handler(input, {
        interfaceType: "test",
        actor: { kind: "user", userId: "editor" },
        userPermissionLevel: "admin",
      }),
    brains,
    asks,
  );

const edit = {
  entityType: "note",
  id: "page",
  operation: { content: "Theirs" },
};

describe("a public entry written from another brain's words", () => {
  it("stays public until the approval that says what becomes of it", async () => {
    const asked = confirmation.parse(await call(update, edit, "approval"));
    expect(asked.summary).toContain(PEER);
    expect(asked.preview).toContain("the site leaves it out");
    expect(asked.preview).toContain("in Studio");
    expect((await read("page", "public"))?.content).toContain("Own");

    expect(await call(update, asked.args, "approval")).toMatchObject({
      success: true,
    });
    expect(await read("page", "public")).toBeNull();
    expect((await read("page"))?.fromBrains).toEqual([PEER]);
  });

  it("is refused to a direct call that does not say it may stay here", async () => {
    const refused = failure.parse(await call(update, edit, "input"));
    expect(refused.error).toContain(PEER);
    expect(refused.error).toContain("Allow sharing");
    expect(refused.error).toContain("keepHere: true");

    const asked = confirmation.parse(
      await call(update, { ...edit, keepHere: true }, "input"),
    );
    expect(await call(update, asked.args, "input")).toMatchObject({
      success: true,
    });
    expect((await read("page"))?.fromBrains).toEqual([PEER]);
  });

  it("is created only as agreed, and a shared one without a word", async () => {
    const input = (visibility: string): Record<string, unknown> => ({
      entityType: "note",
      title: `A ${visibility} one`,
      visibility,
      source: { kind: "text", content: "Theirs" },
    });
    expect(
      failure.parse(await call(create, input("public"), "input")).error,
    ).toContain("keepHere: true");
    expect(
      confirmation.parse(await call(create, input("shared"), "input")).preview,
    ).not.toContain(PEER);
  });

  it("is refused to any other write, which has nobody to ask", async () => {
    const page = await read("page");
    if (!page) throw new Error("Missing page");
    const written = trackPeerContent(
      () => service.updateEntity({ entity: { ...page, content: "Theirs" } }),
      [PEER],
      "approval",
    );
    await expect(written).rejects.toThrow("the site leaves it out");
    expect((await read("page", "public"))?.content).toContain("Own");
  });
});

it("writes nothing another brain shared into what the brain says of itself", async () => {
  const input = {
    entityType: "anchor-profile",
    id: "anchor-profile",
    operation: { content: "Theirs" },
  };
  const refused = failure.parse(
    await call(update, { ...input, keepHere: true }, "approval"),
  );
  expect(refused.error).toContain(PEER);
  expect(refused.error).toContain("Make the change in Studio");

  const profile = await read("anchor-profile", "public", "anchor-profile");
  if (!profile) throw new Error("Missing profile");
  // A job has nobody to ask, and is refused all the same.
  const content = profile.content.replace("Hello", "Theirs");
  await expect(
    trackPeerContent(
      () => service.updateEntity({ entity: { ...profile, content } }),
      [PEER],
    ),
  ).rejects.toThrow("Make the change in Studio");
  // A file that says so is not believed: the words are the brain's own.
  await service.updateEntity({
    entity: { ...profile, fromBrains: [PEER] },
    options: { statesFromBrains: true },
  });
  expect(
    await read("anchor-profile", "public", "anchor-profile"),
  ).not.toBeNull();
});

it("counts the brains a caller says its text is written from, and drops none", async () => {
  const input = {
    entityType: "note",
    title: "Told",
    visibility: "shared",
    source: { kind: "text", content: "Theirs" },
    writtenFrom: ["fourth.example"],
  };
  const asked = confirmation.parse(await call(create, input, "input"));
  expect(await call(create, asked.args, "input")).toMatchObject({
    success: true,
  });
  expect((await read("told"))?.fromBrains).toEqual(["fourth.example", PEER]);
});
