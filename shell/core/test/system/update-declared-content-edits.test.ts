import { afterEach, describe, expect, it } from "bun:test";
import {
  EntityRegistry,
  EntityService,
  parseMarkdownWithFrontmatter,
  type BaseEntity,
} from "@brains/entity-service";
import { migrateEntities } from "@brains/entity-service/migrate";
import {
  defineEntity,
  defineEntityPackage,
  instantiatePluginPackageDefinition,
} from "@brains/plugins";
import { createMockShell, isDeclaredEntityType } from "@brains/plugins/test";
import type { ToolContext } from "@brains/mcp-service";
import { createSilentLogger, createTestDirectory } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import { createEntityUpdateTool } from "../../src/system/entity-update-tool";
import { createEntityReadTools } from "../../src/system/entity-read-tools";
import { createMockSystemServices } from "./mock-services";
import { createRefusingEmbeddingService } from "@brains/entity-service/test";

// A declared type's metadata is its frontmatter, and reads hand back the
// body alone. This one, like a refined note, must state its title and a
// summary, so its body read on its own does not decode.
const brief = defineEntity({
  type: "brief",
  purpose: "A worked-out brief that states its title and summary.",
  metadata: z.object({
    title: z.string().trim().min(1),
    summary: z.string().trim().min(1),
  }),
});

let service: EntityService | undefined;
let cleanup: (() => Promise<void>) | undefined;
afterEach(async () => {
  service?.close();
  await cleanup?.();
});

async function fixture(): Promise<{
  service: EntityService;
  update: (operation: Record<string, unknown>) => Promise<unknown>;
  propose: (operation: Record<string, unknown>) => Promise<unknown>;
  /** The text system_get shows for the brief. */
  read: () => Promise<string>;
}> {
  const directory = await createTestDirectory();
  cleanup = directory.cleanup;
  const logger = createSilentLogger();
  const registry = EntityRegistry.createFresh(logger);
  for (const plugin of instantiatePluginPackageDefinition(
    defineEntityPackage({ id: "briefs", entities: [brief] }),
    {},
    { name: "@fixture/briefs", version: "0.1.0" },
  )) {
    if (!isDeclaredEntityType(plugin)) {
      throw new Error("A declared entity did not build an entity plugin");
    }
    registry.registerEntityType(
      plugin.entityType,
      plugin.schema,
      plugin.adapter,
    );
  }
  const dbConfig = { url: `file:${directory.dir}/entities.db` };
  await migrateEntities(dbConfig, logger);
  const created = EntityService.createFresh({
    dbConfig,
    embeddingDbConfig: { url: `file:${directory.dir}/embeddings.db` },
    entityRegistry: registry,
    logger,
    jobQueueService: createMockShell().getJobQueueService(),
    embeddingsEnabled: false,
    embeddingService: createRefusingEmbeddingService(),
  });
  service = created;
  await created.initialize();
  await created.createEntity({
    entity: {
      id: "round",
      entityType: "brief",
      content: "# The round\n\nThe current proposal is EUR 500k.\n",
      metadata: { title: "The round", summary: "What the round asks." },
    },
  });
  const services = createMockSystemServices({
    entityRegistry: registry,
    entityService: created,
  });
  const tool = createEntityUpdateTool(services);
  const get = createEntityReadTools(services).find(
    ({ name }) => name === "system_get",
  );
  if (!get) throw new Error("system_get is missing");
  const context: ToolContext = {
    interfaceType: "test",
    actor: { kind: "user", userId: "editor" },
    userPermissionLevel: "admin",
  };
  const exec = (input: Record<string, unknown>): Promise<unknown> =>
    tool.handler(input, context);
  return {
    service: created,
    propose: (operation): Promise<unknown> =>
      exec({ entityType: "brief", id: "round", operation }),
    read: async (): Promise<string> =>
      z
        .object({
          data: z.object({ entity: z.object({ content: z.string() }) }),
        })
        .parse(await get.handler({ entityType: "brief", id: "round" }, context))
        .data.entity.content,
    update: async (operation): Promise<unknown> => {
      const proposed = await exec({
        entityType: "brief",
        id: "round",
        operation,
      });
      // A refused proposal is the answer: nothing was confirmed or written.
      const proposal = z
        .object({ args: z.record(z.string(), z.unknown()) })
        .safeParse(proposed);
      return proposal.success ? exec(proposal.data.args) : proposed;
    },
  };
}

async function stored(current: EntityService): Promise<BaseEntity> {
  const entity = await current.getEntity({ entityType: "brief", id: "round" });
  if (!entity) throw new Error("The brief is gone");
  return entity;
}

/** The frontmatter of the file the brain writes for the record. */
function frontmatter(
  current: EntityService,
  entity: BaseEntity,
): Record<string, unknown> {
  return parseMarkdownWithFrontmatter(
    current.serializeEntity(entity),
    z.record(z.string(), z.unknown()),
  ).metadata;
}

describe("changing the text of a declared type that states its title and summary", () => {
  it("saves an edit of the body under its stored title and summary", async () => {
    const { service: current, update } = await fixture();

    const outcome = await update({
      edits: [{ oldText: "EUR 500k", newText: "no round yet" }],
    });

    expect(outcome).toMatchObject({ success: true });
    const edited = await stored(current);
    expect(edited.content).toContain("The current proposal is no round yet.");
    expect(edited.metadata).toMatchObject({
      title: "The round",
      summary: "What the round asks.",
    });
    expect(frontmatter(current, edited)).toMatchObject({
      title: "The round",
      summary: "What the round asks.",
    });
  });

  it("saves a body written in full under its stored title and summary", async () => {
    const { service: current, update } = await fixture();

    const outcome = await update({
      content: "# The round\n\nNo round is open.\n",
    });

    expect(outcome).toMatchObject({ success: true });
    const replaced = await stored(current);
    expect(replaced.content).toContain("No round is open.");
    expect(replaced.metadata).toMatchObject({
      title: "The round",
      summary: "What the round asks.",
    });
  });

  it("takes the title and summary a replacement states", async () => {
    const { service: current, update } = await fixture();

    const outcome = await update({
      document:
        "---\ntitle: The plan\nsummary: What the plan is now.\n---\n# The plan\n\nNo round is open.\n",
    });

    expect(outcome).toMatchObject({ success: true });
    const replaced = await stored(current);
    expect(replaced.content).toContain("No round is open.");
    expect(replaced.metadata).toMatchObject({
      title: "The plan",
      summary: "What the plan is now.",
    });
  });

  it("keeps a replacement body that opens with a block of fields as body text", async () => {
    const { service: current, update } = await fixture();
    const body =
      "---\ntitle: Not a field\nsummary: Nor this.\n---\n# The round\n\nStill the body.";

    expect(await update({ content: body })).toMatchObject({ success: true });

    const replaced = await stored(current);
    expect(replaced.content).toBe(body);
    expect(replaced.metadata).toMatchObject({
      title: "The round",
      summary: "What the round asks.",
    });
  });
});

describe("edits quoting the text system_get shows", () => {
  it("adds a line after a last line quoted with its line break", async () => {
    const { service: current, update, read } = await fixture();
    const lastLine = "The current proposal is EUR 500k.\n";
    expect((await read()).endsWith(lastLine)).toBe(true);

    const outcome = await update({
      edits: [{ oldText: lastLine, newText: `${lastLine}\nSee also: plan.\n` }],
    });

    expect(outcome).toMatchObject({ success: true });
    expect((await stored(current)).content).toBe(
      "# The round\n\nThe current proposal is EUR 500k.\n\nSee also: plan.",
    );
    expect((await stored(current)).metadata).toMatchObject({
      title: "The round",
      summary: "What the round asks.",
    });
  });

  it("matches text that runs from the header into the body", async () => {
    const { service: current, update } = await fixture();

    const outcome = await update({
      edits: [
        { oldText: "---\n# The round", newText: "---\nIntro.\n\n# The round" },
      ],
    });

    expect(outcome).toMatchObject({ success: true });
    expect((await stored(current)).content).toStartWith(
      "Intro.\n\n# The round",
    );
  });

  it("changes a header field an edit quotes", async () => {
    const { service: current, update } = await fixture();

    const outcome = await update({
      edits: [
        {
          oldText: "summary: What the round asks.",
          newText: "summary: What it asks now.",
        },
      ],
    });

    expect(outcome).toMatchObject({ success: true });
    const edited = await stored(current);
    expect(edited.metadata["summary"]).toBe("What it asks now.");
    expect(edited.content).toContain("EUR 500k");
  });

  it("previews only the header line an edit changes", async () => {
    const { propose } = await fixture();

    expect(
      await propose({
        edits: [{ oldText: "What the round asks.", newText: "What it asks." }],
      }),
    ).toMatchObject({
      needsConfirmation: true,
      preview: "- summary: What the round asks.\n+ summary: What it asks.",
    });
  });

  it("names the text an edit did not find", async () => {
    const { update } = await fixture();

    expect(
      await update({ edits: [{ oldText: "EUR 900k", newText: "nothing" }] }),
    ).toMatchObject({
      success: false,
      error: expect.stringContaining('"EUR 900k"'),
    });
  });
});
