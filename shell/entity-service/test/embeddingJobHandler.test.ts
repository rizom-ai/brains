import { createMockEntityService, createTestEntity } from "../src/test/index";
import { describe, expect, test, beforeEach, spyOn } from "bun:test";
import {
  createMockLogger,
  createMockProgressReporter,
} from "@brains/test-utils";
import { ConsoleLogger } from "@brains/utils/logger";
import { EmbeddingJobHandler } from "../src/handlers/embeddingJobHandler";
import type {
  EntityService as IEntityService,
  EmbeddingJobData,
  BaseEntity,
} from "../src/types";
import { computeContentHash } from "@brains/utils/hash";
import { mockEmbeddingService } from "./helpers/mock-services";

// The shared factory rather than a two-line stand-in: it stays in step with
// ProgressReporter and records what the handler reported.
const mockProgressReporter = createMockProgressReporter();

/**
 * The shared factory's members are recording spies, so `storeEmbedding` can be
 * asserted directly rather than through a hand-rolled call flag.
 */
function createEntityServiceStub(
  getEntity: () => Promise<BaseEntity | null>,
): IEntityService {
  return createMockEntityService({ getEntityImpl: getEntity });
}

describe("EmbeddingJobHandler", () => {
  beforeEach(() => {});

  describe("CREATE operation handling", () => {
    test("should skip when entity does not exist", async () => {
      const service = createEntityServiceStub(async () => null);

      const handler = EmbeddingJobHandler.createFresh(
        service,
        mockEmbeddingService,
      );

      const jobData: EmbeddingJobData = {
        id: "new-entity",
        entityType: "note",
        contentHash: computeContentHash("new entity content"),
        operation: "create",
      };

      await handler.process(jobData, "job-123", mockProgressReporter);

      expect(service.storeEmbedding).not.toHaveBeenCalled();
    });

    test("should process when entity exists and content matches", async () => {
      const content = "new entity content";
      const currentEntity = createTestEntity<BaseEntity>("note", {
        id: "new-entity",
        content,
        metadata: { coverImageId: "my-cover" },
      });

      const service = createEntityServiceStub(async () => currentEntity);

      const handler = EmbeddingJobHandler.createFresh(
        service,
        mockEmbeddingService,
      );

      const jobData: EmbeddingJobData = {
        id: "new-entity",
        entityType: "note",
        contentHash: currentEntity.contentHash,
        operation: "create",
      };

      await handler.process(jobData, "job-123", mockProgressReporter);

      expect(service.storeEmbedding).toHaveBeenCalled();
    });
  });

  describe("UPDATE operation - stale content handling", () => {
    test("should skip when entity content has changed since job creation", async () => {
      const currentEntity = createTestEntity<BaseEntity>("note", {
        id: "test-entity",
        content: "new content",
        metadata: { coverImageId: "should-be-preserved" },
      });

      const service = createEntityServiceStub(async () => currentEntity);

      const handler = EmbeddingJobHandler.createFresh(
        service,
        mockEmbeddingService,
      );

      const jobData: EmbeddingJobData = {
        id: "test-entity",
        entityType: "note",
        contentHash: computeContentHash("old content"),
        operation: "update",
      };

      await handler.process(jobData, "job-123", mockProgressReporter);

      expect(service.storeEmbedding).not.toHaveBeenCalled();
    });

    test("should process when entity content matches", async () => {
      const content = "same content";
      const currentEntity = createTestEntity<BaseEntity>("note", {
        id: "test-entity",
        content,
        metadata: { coverImageId: "preserved" },
      });

      const service = createEntityServiceStub(async () => currentEntity);

      const handler = EmbeddingJobHandler.createFresh(
        service,
        mockEmbeddingService,
      );

      const jobData: EmbeddingJobData = {
        id: "test-entity",
        entityType: "note",
        contentHash: currentEntity.contentHash,
        operation: "update",
      };

      await handler.process(jobData, "job-123", mockProgressReporter);

      expect(service.storeEmbedding).toHaveBeenCalled();
    });

    test("should skip when entity no longer exists", async () => {
      const service = createEntityServiceStub(async () => null);

      const handler = EmbeddingJobHandler.createFresh(
        service,
        mockEmbeddingService,
      );

      const jobData: EmbeddingJobData = {
        id: "deleted-entity",
        entityType: "note",
        contentHash: computeContentHash("some content"),
        operation: "update",
      };

      await handler.process(jobData, "job-123", mockProgressReporter);

      expect(service.storeEmbedding).not.toHaveBeenCalled();
    });
  });
});

describe("EmbeddingJobHandler usage", () => {
  test("logs usage under the embedding service's provider and model", async () => {
    const logger = createMockLogger();
    const child = spyOn(ConsoleLogger.getInstance(), "child").mockReturnValue(
      logger,
    );
    const currentEntity = createTestEntity<BaseEntity>("note", {
      id: "large",
      content: "content",
    });
    const handler = EmbeddingJobHandler.createFresh(
      createEntityServiceStub(async () => currentEntity),
      {
        ...mockEmbeddingService,
        identity: {
          model: "openai:text-embedding-3-large",
          dimensions: 3072,
          promptRevision: 0,
        },
      },
    );
    child.mockRestore();

    await handler.process(
      {
        id: "large",
        entityType: "note",
        contentHash: currentEntity.contentHash,
        operation: "create",
      },
      "job-usage",
      mockProgressReporter,
    );

    expect(logger.info).toHaveBeenCalledWith("ai:usage", {
      operation: "embedding",
      provider: "openai",
      model: "text-embedding-3-large",
      inputTokens: 10,
      outputTokens: 0,
    });
  });
});

describe("EmbeddingJobHandler documents", () => {
  async function embeddedDocuments(
    entity: BaseEntity,
    searchText?: (entity: BaseEntity) => Promise<string | undefined>,
  ): Promise<unknown[]> {
    const embedDocuments = spyOn(mockEmbeddingService, "embedDocuments");
    try {
      const service = createEntityServiceStub(async () => entity);
      if (searchText) service.searchTextOf = searchText;
      const handler = EmbeddingJobHandler.createFresh(
        service,
        mockEmbeddingService,
      );
      await handler.process(
        {
          id: entity.id,
          entityType: entity.entityType,
          contentHash: entity.contentHash,
          operation: "update",
        },
        "job-documents",
        mockProgressReporter,
      );
      return embedDocuments.mock.calls.map(([documents]) => documents);
    } finally {
      embedDocuments.mockRestore();
    }
  }

  test("embeds the entity as a document titled with its title", async () => {
    const entity = createTestEntity<BaseEntity>("note", {
      id: "titled",
      content: "Body of the note",
      metadata: { title: "Principles" },
    });
    expect(await embeddedDocuments(entity)).toEqual([
      [{ title: "Principles", content: "Body of the note" }],
    ]);
  });

  test("embeds an untitled entity without a title", async () => {
    const entity = createTestEntity<BaseEntity>("note", {
      id: "untitled",
      content: "Body of the note",
      metadata: {},
    });
    expect(await embeddedDocuments(entity)).toEqual([
      [{ content: "Body of the note" }],
    ]);
  });

  // A type read as its body: its fields are its metadata, whatever it opens with.
  test.each([
    ["a block of key: value lines", "---\nkey: value\n---\nAfter the block."],
    [
      "a block naming a title and a status",
      "---\ntitle: Smuggled\nstatus: published\n---\nAfter the block.",
    ],
    [
      "a horizontal rule and a later rule",
      "---\n\nPart one.\n\n---\n\nPart two.",
    ],
    ["a ---js line", "---js\nconsole.log(1)\n---\nAfter."],
    ["an empty block", "---\n---\nAfter the empty block."],
  ])(
    "embeds an untitled body that opens with %s without a title",
    async (_case, body) => {
      const entity = createTestEntity<BaseEntity>("note", {
        id: "untitled-body",
        content: body,
        metadata: {},
      });
      const embedDocuments = spyOn(mockEmbeddingService, "embedDocuments");
      try {
        const service = createEntityServiceStub(async () => entity);
        service.getEntityReadForm = (): "body" => "body";
        await EmbeddingJobHandler.createFresh(
          service,
          mockEmbeddingService,
        ).process(
          {
            id: entity.id,
            entityType: entity.entityType,
            contentHash: entity.contentHash,
            operation: "update",
          },
          "job-body",
          mockProgressReporter,
        );
        expect(
          embedDocuments.mock.calls.map(([documents]) => documents),
        ).toEqual([[{ content: body }]]);
      } finally {
        embedDocuments.mockRestore();
      }
    },
  );

  test("embeds an entry found by its file's text from that text", async () => {
    const entity = createTestEntity<BaseEntity>("document", {
      id: "survey",
      content: "asset://sha256/" + "a".repeat(64),
      metadata: { title: "Harbor survey" },
    });
    expect(
      await embeddedDocuments(entity, async () => "Readings at dawn"),
    ).toEqual([[{ title: "Harbor survey", content: "Readings at dawn" }]]);
  });

  test("embeds nothing for an entry whose file has no text yet", async () => {
    const entity = createTestEntity<BaseEntity>("document", {
      id: "unread",
      content: "asset://sha256/" + "b".repeat(64),
      metadata: {},
    });
    expect(await embeddedDocuments(entity, async () => undefined)).toEqual([]);
  });
});

describe("the ready event of a restatement's embedding", () => {
  async function readyPayloads(restated: boolean): Promise<unknown[]> {
    const entity = createTestEntity<BaseEntity>("note", {
      id: "one",
      content: "Body",
    });
    const sent: unknown[] = [];
    const handler = EmbeddingJobHandler.createFresh(
      createEntityServiceStub(async () => entity),
      mockEmbeddingService,
      {
        send: async (request): Promise<{ success: true }> => {
          sent.push(request.payload);
          return { success: true };
        },
      },
    );
    await handler.process(
      {
        id: "one",
        entityType: "note",
        contentHash: entity.contentHash,
        operation: "update",
        ...(restated && { restated: true }),
      },
      "job-1",
      mockProgressReporter,
    );
    return sent;
  }

  // A quiet rewrite's embedding is fresh, the entity was findable before:
  // a listener that acts once an entity first becomes findable skips it.
  test("says the entity was restated", async () => {
    expect((await readyPayloads(true))[0]).toMatchObject({ restated: true });
  });

  test("says nothing of a restatement for an ordinary update", async () => {
    expect((await readyPayloads(false))[0]).not.toHaveProperty("restated");
  });
});
