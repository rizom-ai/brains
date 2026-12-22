import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import {
  EntityRegistry,
  EntityService,
  generateMarkdownWithFrontmatter,
} from "@brains/entity-service";
import { migrateEntities } from "@brains/entity-service/migrate";
import { createRefusingEmbeddingService } from "@brains/entity-service/test";
import { internalFullScope } from "@brains/plugins";
import { createMockShell } from "@brains/plugins/test";
import {
  createSilentLogger,
  createTestDirectory,
  type TestDirectory,
} from "@brains/test-utils";
import type { Logger } from "@brains/utils/logger";
import {
  faqDocument,
  faqMetadata,
  faqRecord,
  readFaq,
} from "../src/lib/faq-body";
import { followSourceRename } from "../src/lib/source-rename";
import {
  faqSchema,
  type FaqEntity,
  type FaqFrontmatter,
  type FaqSource,
} from "../src/schemas/faq";
import { faqType } from "./helpers/faq-type";

/**
 * A FAQ's answer is text, whatever it holds: rules, lines a rule underlines,
 * fenced blocks. It reads back as written, and a FAQ that cannot be read
 * does not stop work on the others.
 */

const fields: FaqFrontmatter = {
  question: "How do I steep tea?",
  status: "published",
  asked: 3,
};
const SCOPE = internalFullScope("FAQ answer round-trip test");
const SOURCES: FaqSource[] = [{ id: "note:tea", title: "Tea" }];

const ANSWERS: Record<string, string> = {
  "a block of fields": "---\nkey: value\n---\n\nText under an example.",
  "a block naming a title and a status":
    "---\ntitle: Example\nstatus: draft\n---\n\nText under an example.",
  "a rule, with a later rule and no YAML between":
    "---\n\nKey: value\nthen a line of prose\n\n---\n\nThe end.",
  "a block labeled js": "---js\nfoo\n---\n\nText under a code label.",
  "an empty block": "---\n---\n\nText under two rules.",
  "a line a rule of equals underlines": "Steeping\n===\n\nThree minutes.",
  "a fenced block holding headings and rules":
    "Run this:\n\n```md\n## Sources\n---\nkey: value\n---\n```\n\nThen wait.",
  "headings of the body's own names": "## Sources\n\n## Answer\n\nText.",
  "a line opening with an escaped hash": "\\# not a heading\n\nText.",
};

function open(directory: TestDirectory, logger: Logger): EntityService {
  const registry = EntityRegistry.createFresh(logger);
  const { schema, adapter } = faqType();
  registry.registerEntityType("faq", schema, adapter, {});
  return EntityService.createFresh({
    dbConfig: { url: `file:${directory.dir}/entities.db` },
    embeddingDbConfig: { url: `file:${directory.dir}/embeddings.db` },
    entityRegistry: registry,
    logger,
    jobQueueService: createMockShell().getJobQueueService(),
    embeddingsEnabled: false,
    embeddingService: createRefusingEmbeddingService(),
  });
}

describe("a FAQ answer reads back as written", () => {
  let directory: TestDirectory;
  let service: EntityService;

  beforeEach(async () => {
    directory = await createTestDirectory("faq-answer-round-trip");
    const logger = createSilentLogger();
    await migrateEntities({ url: `file:${directory.dir}/entities.db` }, logger);
    service = open(directory, logger);
    await service.initialize();
  });

  afterEach(async () => {
    service.close();
    await directory.cleanup();
  });

  async function read(id: string): Promise<FaqEntity> {
    const entity = await service.getEntity(
      { entityType: "faq", id, visibilityScope: SCOPE },
      faqSchema,
    );
    if (!entity) throw new Error(`No FAQ ${id}`);
    return entity;
  }

  async function seed(id: string, answer = "Three minutes."): Promise<void> {
    await service.createEntity({
      entity: {
        id,
        entityType: "faq",
        content: faqDocument(fields, answer, [], SOURCES),
        metadata: faqMetadata(fields),
      },
      options: { contentForm: "document" },
    });
  }

  for (const [name, answer] of Object.entries(ANSWERS)) {
    it(`keeps ${name} written as a document`, async () => {
      await seed("steeping", answer);

      expect(readFaq(await read("steeping"), "body")).toMatchObject({
        answer,
        sources: SOURCES,
      });
    });

    it(`keeps ${name} written as a body`, async () => {
      await seed("steeping");
      const before = await read("steeping");

      await service.updateEntity({
        entity: {
          ...before,
          ...faqRecord(fields, answer, [{ answer }], SOURCES),
        },
      });

      expect(readFaq(await read("steeping"), "body")).toMatchObject({
        answer,
        alternatives: [{ answer }],
        sources: SOURCES,
      });
    });

    // A bare body that names the layout's own answer heading is read in
    // that layout, so it is no bare answer.
    if (!/^## Answer$/mu.test(answer))
      it(`keeps ${name} written as a bare answer`, async () => {
        await seed("steeping");
        const before = await read("steeping");

        await service.updateEntity({ entity: { ...before, content: answer } });

        expect(readFaq(await read("steeping"), "body").answer).toBe(answer);
      });
  }

  it("imports a hand-edited file whose headings are underlined, and writes them as headings", async () => {
    await service.createEntity({
      entity: {
        id: "steeping",
        entityType: "faq",
        content: generateMarkdownWithFrontmatter(
          "Answer\n------\n\nThree minutes.\n\nSources\n-------\n\n- [Tea](note:tea)\n",
          fields,
        ),
        metadata: faqMetadata(fields),
      },
      options: { contentForm: "document" },
    });

    const stored = await read("steeping");
    expect(readFaq(stored, "body")).toMatchObject({
      answer: "Three minutes.",
      sources: SOURCES,
    });
    expect(stored.content).toContain("## Answer");
    expect(stored.content).toContain("## Sources");
  });

  it("refuses an answer holding a line that names a section, underlined", async () => {
    await seed("steeping");
    const before = await read("steeping");
    // Read back, the line would open the Sources section.
    const answer = "Steep it.\n\nSources\n-------\n\nA lid helps.";

    expect(() => faqRecord(fields, answer, [], SOURCES)).toThrow(
      "would not read back as written",
    );
    await expect(
      service.updateEntity({
        entity: {
          ...before,
          content: `${answer}\n\n## Alternative answers\n\n### One\n\nLonger.`,
        },
      }),
    ).rejects.toThrow("would not read back as written");
    expect((await read("steeping")).content).toBe(before.content);
  });

  it("refuses a write whose body would not read back, and keeps the stored FAQ", async () => {
    await seed("steeping");
    const before = await read("steeping");
    // An unclosed fence runs to the end of the body: what follows it, the
    // sources or the alternatives, would read back as the answer.
    const answer = "Run this:\n\n```sh\nsteep --minutes 3";

    expect(() => faqRecord(fields, answer, [], SOURCES)).toThrow(
      "would not read back as written (its answer reads back otherwise)",
    );
    expect(() => faqDocument(fields, answer, [], SOURCES)).toThrow(
      "would not read back as written",
    );
    await expect(
      service.updateEntity({
        entity: {
          ...before,
          content: `${answer}\n\n## Alternative answers\n\n### One\n\nSteep it longer.`,
        },
      }),
    ).rejects.toThrow("would not read back as written");

    expect((await read("steeping")).content).toBe(before.content);
  });

  it("follows a rename past a FAQ that cannot be read, and says which", async () => {
    // A FAQ stored before its body was checked: a section the layout does
    // not name, as a hand edit once left one.
    service.close();
    const unreadable =
      "## Answer\n\nThree minutes.\n\n## Notes\n\nHand-written.\n\n## Sources\n\n- [Tea](note:tea)\n";
    const logger = createSilentLogger();
    const older = EntityRegistry.createFresh(logger);
    const { schema, adapter } = faqType();
    older.registerEntityType(
      "faq",
      schema,
      {
        ...adapter,
        toMarkdown: () => generateMarkdownWithFrontmatter(unreadable, fields),
      },
      {},
    );
    const writer = EntityService.createFresh({
      dbConfig: { url: `file:${directory.dir}/entities.db` },
      embeddingDbConfig: { url: `file:${directory.dir}/embeddings.db` },
      entityRegistry: older,
      logger,
      jobQueueService: createMockShell().getJobQueueService(),
      embeddingsEnabled: false,
      embeddingService: createRefusingEmbeddingService(),
    });
    await writer.initialize();
    await writer.createEntity({
      entity: {
        id: "broken",
        entityType: "faq",
        content: unreadable,
        metadata: faqMetadata(fields),
      },
    });
    writer.close();
    service = open(directory, logger);
    await service.initialize();
    await seed("steeping");
    const broken = await read("broken");
    expect(() => readFaq(broken, "body")).toThrow();
    const warnings: unknown[][] = [];

    const updated = await followSourceRename(
      {
        entityService: service,
        logger: { warn: (...args: unknown[]) => warnings.push(args) },
      },
      { entityType: "note", previousId: "tea", entityId: "green-tea" },
    );

    expect(updated).toEqual(["steeping"]);
    expect(readFaq(await read("steeping"), "body").sources).toEqual([
      { id: "note:green-tea", title: "Tea" },
    ]);
    expect(warnings).toHaveLength(1);
    expect(JSON.stringify(warnings[0])).toContain("broken");
  });
});
