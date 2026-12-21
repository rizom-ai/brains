import { afterEach, describe, expect, it } from "bun:test";
import {
  EntityRegistry,
  EntityService,
  type BaseEntity,
} from "@brains/entity-service";
import { migrateEntities } from "@brains/entity-service/migrate";
import { createRefusingEmbeddingService } from "@brains/entity-service/test";
import type { Message } from "@brains/conversation-service";
import type { ToolContext } from "@brains/mcp-service";
import {
  defineEntity,
  defineEntityPackage,
  instantiatePluginPackageDefinition,
  storedDocumentCodec,
} from "@brains/plugins";
import { createMockShell, isDeclaredEntityType } from "@brains/plugins/test";
import { createSilentLogger, createTestDirectory } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import { createEntityUpdateTool } from "../../src/system/entity-update-tool";
import { createMockSystemServices } from "./mock-services";

/**
 * A schema marks the fields the brain owns as Studio's provenance or hidden
 * fields. An update leaves them as stored whatever operation it uses: one
 * that would change any of them is refused, and nothing is written.
 */

// A type read as its stored document: its header holds the record's origin
// and a sync cursor, its body a summary taken from its source.
const ledgerHeader = z.object({
  title: z.string(),
  origin: z.string().meta({ studioWidget: "provenance" }),
  cursor: z.string().optional().meta({ studioWidget: "hidden" }),
});
const ledgerBody = z.object({
  summary: z.string().meta({ studioWidget: "provenance" }),
  remarks: z.string().optional(),
});
const line = (body: string, label: string): string | undefined =>
  body
    .split("\n")
    .find((candidate) => candidate.startsWith(`${label}: `))
    ?.slice(label.length + 2);
const ledger = defineEntity({
  type: "ledger",
  purpose: "A record whose origin, cursor and summary the brain keeps.",
  metadata: ledgerHeader,
  markdown: storedDocumentCodec<typeof ledgerHeader, typeof ledgerHeader>({
    header: ledgerHeader,
    deriveMetadata: (header) => header,
    readAsWritten: true,
    bodyFields: {
      schema: ledgerBody,
      read: (body) =>
        Object.fromEntries(
          ["summary", "remarks"].flatMap((label) => {
            const value = line(body, label);
            return value === undefined ? [] : [[label, value]];
          }),
        ),
      write: (_body, values) =>
        ["summary", "remarks"]
          .flatMap((label) =>
            typeof values[label] === "string"
              ? [`${label}: ${values[label]}\n`]
              : [],
          )
          .join(""),
    },
  }),
});

// A type read as its body alone, its header its metadata.
const brief = defineEntity({
  type: "brief",
  purpose: "A brief whose origin the brain keeps.",
  metadata: z.object({
    title: z.string(),
    origin: z.string().meta({ studioWidget: "provenance" }),
    cursor: z.string().optional().meta({ studioWidget: "hidden" }),
  }),
});

// A type every field of which a caller may set.
const memo = defineEntity({
  type: "memo",
  purpose: "A memo with no field the brain keeps.",
  metadata: z.object({ title: z.string(), topic: z.string().optional() }),
});

const storedLedger =
  "---\ntitle: Ledger\norigin: the harbor office\ncursor: c-1\n---\nsummary: From its source\nremarks: Mine\n";

const context: ToolContext = {
  interfaceType: "test",
  actor: { kind: "user", userId: "editor" },
  conversationId: "conversation",
  userPermissionLevel: "admin",
};

let service: EntityService | undefined;
let cleanup: (() => Promise<void>) | undefined;
afterEach(async () => {
  service?.close();
  await cleanup?.();
});

type Update = (
  entityType: string,
  operation: Record<string, unknown>,
) => Promise<unknown>;

async function fixture(): Promise<{
  update: Update;
  /** Replaces the entity with text the user sent, by the source operation. */
  updateFromMessage: (
    entityType: string,
    text: string,
    boundaryMode?: "frontmatter",
  ) => Promise<unknown>;
  stored: (entityType: string) => Promise<BaseEntity>;
}> {
  const directory = await createTestDirectory();
  cleanup = directory.cleanup;
  const logger = createSilentLogger();
  const registry = EntityRegistry.createFresh(logger);
  for (const plugin of instantiatePluginPackageDefinition(
    defineEntityPackage({ id: "records", entities: [ledger, brief, memo] }),
    {},
    { name: "@fixture/records", version: "0.1.0" },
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
      id: "one",
      entityType: "ledger",
      content: storedLedger,
      metadata: {
        title: "Ledger",
        origin: "the harbor office",
        cursor: "c-1",
      },
    },
  });
  await created.createEntity({
    entity: {
      id: "one",
      entityType: "brief",
      content: "# The round\n\nThe proposal is EUR 500k.\n",
      metadata: { title: "The round", origin: "the board", cursor: "c-1" },
    },
  });
  await created.createEntity({
    entity: {
      id: "one",
      entityType: "memo",
      content: "# The memo\n\nAs it was.\n",
      metadata: { title: "The memo", topic: "water" },
    },
  });

  const messages: Message[] = [];
  const tool = createEntityUpdateTool(
    createMockSystemServices({
      entityRegistry: registry,
      entityService: created,
      conversationService: { getMessages: async () => messages },
    }),
  );
  const update: Update = async (entityType, operation) => {
    const proposed = await tool.handler(
      { entityType, id: "one", operation },
      context,
    );
    // A refused proposal is the answer: nothing was confirmed or written.
    const proposal = z
      .object({ args: z.record(z.string(), z.unknown()) })
      .safeParse(proposed);
    return proposal.success
      ? tool.handler(proposal.data.args, context)
      : proposed;
  };
  return {
    update,
    updateFromMessage: (entityType, text, boundaryMode): Promise<unknown> => {
      messages.splice(0, messages.length, {
        id: "sent",
        conversationId: "conversation",
        role: "user",
        content: text,
        timestamp: new Date(0).toISOString(),
        metadata: null,
      });
      return update(entityType, {
        source: { kind: "user-message", ...(boundaryMode && { boundaryMode }) },
      });
    },
    stored: async (entityType): Promise<BaseEntity> => {
      const entity = await created.getEntity({ entityType, id: "one" });
      if (!entity) throw new Error(`The ${entityType} is gone`);
      return entity;
    },
  };
}

function refusalNaming(...fields: string[]): {
  success: boolean;
  error: unknown;
} {
  return {
    success: false,
    error: expect.stringMatching(
      new RegExp(
        `^A ledger has no fields? ${fields.map((field) => `"${field}"`).join(", ")} a caller can set; its fields are title, remarks\\.`,
        "u",
      ),
    ),
  };
}

describe("an update that changes a provenance header field", () => {
  it("is refused as a whole document", async () => {
    const { update, stored } = await fixture();

    expect(
      await update("ledger", {
        document: storedLedger.replace("the harbor office", "elsewhere"),
      }),
    ).toMatchObject(refusalNaming("origin"));
    expect((await stored("ledger")).content).toBe(storedLedger);
  });

  it("is refused as edits", async () => {
    const { update, stored } = await fixture();

    expect(
      await update("ledger", {
        edits: [{ oldText: "the harbor office", newText: "elsewhere" }],
      }),
    ).toMatchObject(refusalNaming("origin"));
    expect((await stored("ledger")).content).toBe(storedLedger);
  });

  it("is refused as a document the user sent", async () => {
    const { updateFromMessage, stored } = await fixture();

    expect(
      await updateFromMessage(
        "ledger",
        storedLedger.replace("the harbor office", "elsewhere"),
        "frontmatter",
      ),
    ).toMatchObject(refusalNaming("origin"));
    expect((await stored("ledger")).content).toBe(storedLedger);
  });

  it("is refused when the document leaves the field out", async () => {
    const { update, stored } = await fixture();

    expect(
      await update("ledger", {
        document: storedLedger.replace("cursor: c-1\n", ""),
      }),
    ).toMatchObject(refusalNaming("cursor"));
    expect((await stored("ledger")).content).toBe(storedLedger);
  });

  it("is refused for a type read as its body, whose header is its metadata", async () => {
    const { update, stored } = await fixture();

    expect(
      await update("brief", {
        document:
          "---\ntitle: The round\norigin: someone else\ncursor: c-1\n---\n# The round\n\nThe proposal is EUR 500k.\n",
      }),
    ).toMatchObject({
      success: false,
      error: expect.stringContaining(
        'A brief has no field "origin" a caller can set; its fields are title.',
      ),
    });
    expect((await stored("brief")).metadata).toMatchObject({
      origin: "the board",
    });
  });
});

describe("an update that changes a hidden header field", () => {
  it("is refused as a whole document", async () => {
    const { update, stored } = await fixture();

    expect(
      await update("ledger", {
        document: storedLedger.replace("c-1", "c-2"),
      }),
    ).toMatchObject(refusalNaming("cursor"));
    expect((await stored("ledger")).content).toBe(storedLedger);
  });

  it("is refused as edits", async () => {
    const { update, stored } = await fixture();

    expect(
      await update("ledger", {
        edits: [{ oldText: "cursor: c-1", newText: "cursor: c-2" }],
      }),
    ).toMatchObject(refusalNaming("cursor"));
    expect((await stored("ledger")).content).toBe(storedLedger);
  });

  it("is refused as a document the user sent", async () => {
    const { updateFromMessage, stored } = await fixture();

    expect(
      await updateFromMessage(
        "ledger",
        storedLedger.replace("c-1", "c-2"),
        "frontmatter",
      ),
    ).toMatchObject(refusalNaming("cursor"));
    expect((await stored("ledger")).content).toBe(storedLedger);
  });

  it("names every field it would change", async () => {
    const { update } = await fixture();

    expect(
      await update("ledger", {
        document: storedLedger
          .replace("the harbor office", "elsewhere")
          .replace("c-1", "c-2")
          .replace("From its source", "Rewritten"),
      }),
    ).toMatchObject(refusalNaming("origin", "cursor", "summary"));
  });
});

describe("an update that changes a body field the brain owns", () => {
  it("is refused as a whole document", async () => {
    const { update, stored } = await fixture();

    expect(
      await update("ledger", {
        document: storedLedger.replace("From its source", "Rewritten"),
      }),
    ).toMatchObject(refusalNaming("summary"));
    expect((await stored("ledger")).content).toBe(storedLedger);
  });

  it("is refused as a replacement body", async () => {
    const { update, stored } = await fixture();

    expect(
      await update("ledger", {
        content: "summary: Rewritten\nremarks: Mine\n",
      }),
    ).toMatchObject(refusalNaming("summary"));
    expect((await stored("ledger")).content).toBe(storedLedger);
  });

  it("is refused as edits", async () => {
    const { update, stored } = await fixture();

    expect(
      await update("ledger", {
        edits: [{ oldText: "From its source", newText: "Rewritten" }],
      }),
    ).toMatchObject(refusalNaming("summary"));
    expect((await stored("ledger")).content).toBe(storedLedger);
  });

  it("is refused as a body the user sent", async () => {
    const { updateFromMessage, stored } = await fixture();

    expect(
      await updateFromMessage("ledger", "summary: Rewritten\nremarks: Mine\n"),
    ).toMatchObject(refusalNaming("summary"));
    expect((await stored("ledger")).content).toBe(storedLedger);
  });
});

describe("an update that leaves the brain's fields as stored", () => {
  it("saves a whole document that changes an editable field and the owner's body field", async () => {
    const { update, stored } = await fixture();
    const document = storedLedger
      .replace("title: Ledger", "title: The ledger")
      .replace("remarks: Mine", "remarks: Still mine");

    expect(await update("ledger", { document })).toMatchObject({
      success: true,
    });
    expect((await stored("ledger")).content).toBe(document);
  });

  it("saves a replacement body that changes the owner's body field", async () => {
    const { update, stored } = await fixture();

    expect(
      await update("ledger", {
        content: "summary: From its source\nremarks: Still mine\n",
      }),
    ).toMatchObject({ success: true });
    expect((await stored("ledger")).content).toBe(
      storedLedger.replace("remarks: Mine", "remarks: Still mine"),
    );
  });

  it("saves edits that change the owner's body field", async () => {
    const { update, stored } = await fixture();

    expect(
      await update("ledger", {
        edits: [{ oldText: "remarks: Mine", newText: "remarks: Still mine" }],
      }),
    ).toMatchObject({ success: true });
    expect((await stored("ledger")).content).toBe(
      storedLedger.replace("remarks: Mine", "remarks: Still mine"),
    );
  });

  it("saves a body the user sent that changes the owner's body field", async () => {
    const { updateFromMessage, stored } = await fixture();

    expect(
      await updateFromMessage(
        "ledger",
        "summary: From its source\nremarks: Still mine\n",
      ),
    ).toMatchObject({ success: true });
    expect((await stored("ledger")).content).toContain("remarks: Still mine");
  });

  it("saves a document the user sent that changes an editable field", async () => {
    const { updateFromMessage, stored } = await fixture();
    const document = storedLedger.replace("title: Ledger", "title: The ledger");

    expect(
      await updateFromMessage("ledger", document, "frontmatter"),
    ).toMatchObject({ success: true });
    expect((await stored("ledger")).content).toBe(document);
  });

  it("saves a document that states the same values in another order and quoting", async () => {
    const { update, stored } = await fixture();
    const document =
      "---\ncursor: \"c-1\"\norigin:   'the harbor office'\ntitle: The ledger\n---\nsummary: From its source\nremarks: Mine\n";

    expect(await update("ledger", { document })).toMatchObject({
      success: true,
    });
    expect((await stored("ledger")).metadata).toMatchObject({
      title: "The ledger",
      origin: "the harbor office",
      cursor: "c-1",
    });
  });

  it("saves a document of a type read as its body that restates its header", async () => {
    const { update, stored } = await fixture();

    expect(
      await update("brief", {
        document:
          "---\ncursor: 'c-1'\norigin: the board\ntitle: The plan\n---\n# The plan\n\nNo round is open.\n",
      }),
    ).toMatchObject({ success: true });
    const replaced = await stored("brief");
    expect(replaced.content).toContain("No round is open.");
    expect(replaced.metadata).toMatchObject({
      title: "The plan",
      origin: "the board",
      cursor: "c-1",
    });
  });

  it("saves a body and edits of a type read as its body", async () => {
    const { update, stored } = await fixture();

    expect(
      await update("brief", { content: "# The round\n\nNo round is open.\n" }),
    ).toMatchObject({ success: true });
    expect(
      await update("brief", {
        edits: [{ oldText: "No round", newText: "One round" }],
      }),
    ).toMatchObject({ success: true });
    const replaced = await stored("brief");
    expect(replaced.content).toContain("One round is open.");
    expect(replaced.metadata).toMatchObject({
      origin: "the board",
      cursor: "c-1",
    });
  });
});

describe("a type with no field the brain owns", () => {
  it("takes every operation as before", async () => {
    const { update, updateFromMessage, stored } = await fixture();

    expect(
      await update("memo", {
        document:
          "---\ntitle: The note\ntopic: land\n---\n# The note\n\nNew.\n",
      }),
    ).toMatchObject({ success: true });
    expect(
      await update("memo", { content: "# The note\n\nNewer.\n" }),
    ).toMatchObject({ success: true });
    expect(
      await update("memo", {
        edits: [{ oldText: "Newer", newText: "Newest" }],
      }),
    ).toMatchObject({ success: true });
    expect(
      await updateFromMessage("memo", "# The note\n\nFrom the user.\n"),
    ).toMatchObject({ success: true });
    const replaced = await stored("memo");
    expect(replaced.content).toContain("From the user.");
    expect(replaced.metadata).toMatchObject({ title: "The note" });
  });
});

describe("a type without a frontmatter schema", () => {
  // The registry double answers with no schema and no body fields for it.
  function rawUpdate(): {
    update: (operation: Record<string, unknown>) => Promise<unknown>;
    content: () => string | undefined;
  } {
    const services = createMockSystemServices();
    services.addEntities([
      {
        id: "one",
        entityType: "scrap",
        content: "---\norigin: anywhere\n---\nAs it was.\n",
        contentHash: "hash-scrap",
        metadata: {},
        created: new Date(0).toISOString(),
        updated: new Date(0).toISOString(),
      },
    ]);
    Object.assign(services.entityRegistry, {
      getEffectiveFrontmatterSchema: () => undefined,
      getEditableFieldsSchema: () => undefined,
    });
    const tool = createEntityUpdateTool(services);
    return {
      update: async (operation): Promise<unknown> => {
        const proposed = await tool.handler(
          { entityType: "scrap", id: "one", operation },
          context,
        );
        const proposal = z
          .object({ args: z.record(z.string(), z.unknown()) })
          .safeParse(proposed);
        return proposal.success
          ? tool.handler(proposal.data.args, context)
          : proposed;
      },
      content: (): string | undefined =>
        services.getEntities().get("one")?.content,
    };
  }

  it("takes a whole document, a body and edits as before", async () => {
    const { update, content } = rawUpdate();

    expect(
      await update({ document: "---\norigin: elsewhere\n---\nRewritten.\n" }),
    ).toMatchObject({ success: true });
    expect(content()).toBe("---\norigin: elsewhere\n---\nRewritten.\n");
    expect(
      await update({
        edits: [{ oldText: "origin: elsewhere", newText: "origin: nowhere" }],
      }),
    ).toMatchObject({ success: true });
    expect(content()).toBe("---\norigin: nowhere\n---\nRewritten.\n");
    expect(await update({ content: "A body.\n" })).toMatchObject({
      success: true,
    });
    expect(content()).toBe("---\norigin: nowhere\n---\nA body.\n");
  });
});

describe("a stored document whose header cannot be read", () => {
  // Nothing of the stored header can be compared, so the update is not held
  // to it: a broken file stays one a caller can repair.
  it("takes an update as before", async () => {
    const services = createMockSystemServices();
    services.registerEntityTypes(["record"], { record: ledgerHeader });
    services.addEntities([
      {
        id: "one",
        entityType: "record",
        content: "---\ntitle: [unclosed\norigin: here\n---\nBody.\n",
        contentHash: "hash-record",
        metadata: {},
        created: new Date(0).toISOString(),
        updated: new Date(0).toISOString(),
      },
    ]);
    const tool = createEntityUpdateTool(services);
    const document = "---\ntitle: Repaired\norigin: there\n---\nBody.\n";

    const proposed = await tool.handler(
      { entityType: "record", id: "one", operation: { document } },
      context,
    );
    const { args } = z
      .object({ args: z.record(z.string(), z.unknown()) })
      .parse(proposed);
    expect(await tool.handler(args, context)).toMatchObject({ success: true });
    expect(services.getEntities().get("one")?.content).toBe(document);
  });
});
