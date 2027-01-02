import { afterEach, describe, expect, it, spyOn } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ImageGenerationResult } from "@brains/ai-service";
import { MigrationManager } from "@brains/app";
import bookPackage from "@brains/book";
import { Shell } from "@brains/core";
import documentPackage from "@brains/document-plugin";
import type { BaseEntity, ContentVisibility } from "@brains/entity-service";
import { OperationContext } from "@brains/operation-context";
import { paperstagePiecePackage } from "@brains/paperstage";
import {
  instantiatePluginPackageDefinition,
  type Plugin,
} from "@brains/plugins";
import { waitUntil } from "@brains/test-utils";
import { ConsoleLogger, LogLevel } from "@brains/utils/logger";
import {
  MOCK_LOAD_API_KEY,
  MOCK_LOAD_MODEL,
  MockLoadAIService,
  MockLoadEmbeddingService,
  MockLoadTracker,
} from "./helpers/mocked-ai-load-services";

/**
 * A file the brain makes again over itself, such as the EPUB of a public
 * book, stays with whoever a person chose to read it: on a brain with the
 * real types, listeners, store and queue.
 */

const SETTLE = { timeoutMs: 15_000, intervalMs: 25 };
const TEST_TIMEOUT_MS = 40_000;

type Readers = Partial<Pick<BaseEntity, "visibility" | "groups">>;

interface RunningBrain {
  service: ReturnType<Shell["getEntityService"]>;
  queue: ReturnType<Shell["getJobQueueService"]>;
  stored(entityType: string, id: string): Promise<BaseEntity | null>;
  /** Change a stored entry as a person does. */
  change(
    entityType: string,
    id: string,
    fields: Readers & Partial<Pick<BaseEntity, "content">>,
  ): Promise<void>;
  /** Wait until everything the brain does of itself is done. */
  settled(): Promise<void>;
}

/** A block of red on green, as an image model draws a piece. */
const DRAWN =
  "iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAARElEQVR4AaXBsQ3AIBQFsePpz0GfDdi/ygb0LEJ6RBOd3dhshCAFKUhBKg7v07kZc3ETpCAFqTiMufgjSEEKUpCCFKQPrVoHE6JtKIEAAAAASUVORK5CYII=";

/** An image model that is still drawing while something else happens. */
class Illustrator extends MockLoadAIService {
  meanwhile: (() => Promise<void>) | undefined;

  override canGenerateImages(): boolean {
    return true;
  }

  canEditImages(): boolean {
    return true;
  }

  async editImage(): Promise<ImageGenerationResult> {
    await this.meanwhile?.();
    return this.generateImage();
  }

  override async generateImage(): Promise<ImageGenerationResult> {
    return { base64: DRAWN, dataUrl: `data:image/png;base64,${DRAWN}` };
  }
}

const installed = (
  definition: Parameters<typeof instantiatePluginPackageDefinition>[0],
  name: string,
  binding: Parameters<typeof instantiatePluginPackageDefinition>[3],
): Plugin[] =>
  instantiatePluginPackageDefinition(
    definition,
    {},
    { name: `@brains/${name}`, version: "0.0.0-test" },
    binding,
  );

let root: string | undefined;
let shell: Shell | undefined;
let illustrator: Illustrator;

async function stop(): Promise<void> {
  await shell?.shutdown();
  shell = undefined;
}

afterEach(async () => {
  await stop();
  if (root) await rm(root, { recursive: true, force: true });
  root = undefined;
  ConsoleLogger.resetInstance();
});

/** The brain of this test, started for the first time or again. */
async function start(): Promise<RunningBrain> {
  root ??= await mkdtemp(join(tmpdir(), "made-again-"));
  const directory = root;
  const logger = ConsoleLogger.getInstance({ level: LogLevel.NONE });
  const url = (name: string): string => `file:${join(directory, name)}`;
  await new MigrationManager(logger).runAllMigrations({
    database: url("brain.db"),
    jobQueueDatabase: url("jobs.db"),
    conversationDatabase: url("conversations.db"),
    runtimeStateDatabase: url("runtime-state.db"),
  });
  const tracker = new MockLoadTracker();
  illustrator = new Illustrator(tracker, { delayMs: 0 });
  const booted = Shell.createFresh(
    {
      name: "Files made again",
      version: "0.0.0-test",
      plugins: [
        ...installed(documentPackage, "document-plugin", {
          pluginId: "document",
        }),
        ...installed(bookPackage, "book", {
          pluginId: "book",
          ownedTypePluginId: "book-entity",
        }),
        ...installed(paperstagePiecePackage, "paperstage", {
          pluginId: "paperstage-piece",
        }),
      ],
      permissions: {},
      spaces: [],
      database: { url: url("brain.db") },
      jobQueueDatabase: { url: url("jobs.db") },
      conversationDatabase: { url: url("conversations.db") },
      runtimeStateDatabase: { url: url("runtime-state.db") },
      embeddingDatabase: { url: url("embeddings.db") },
      dataDir: join(directory, "brain-data"),
      ai: {
        providerKeys: { openai: MOCK_LOAD_API_KEY },
        model: MOCK_LOAD_MODEL,
      },
      embedding: { enabled: false },
      logging: { level: "error", context: "made-again" },
    },
    {
      logger,
      aiService: illustrator,
      embeddingService: new MockLoadEmbeddingService(tracker, {
        delayMs: 0,
        dimensions: 1536,
      }),
      operationContext: OperationContext.createFresh(),
    },
  );
  shell = booted;
  await booted.initialize();
  const service = booted.getEntityService();
  const queue = booted.getJobQueueService();
  const projections = service.getProjectionStore();
  const stored = (entityType: string, id: string): Promise<BaseEntity | null> =>
    service.getEntityRaw({
      entityType,
      id,
      visibilityScope: "restricted",
      source: true,
    });
  const settled = (): Promise<void> =>
    waitUntil(
      async () =>
        (await projections.listPendingInputs()).length === 0 &&
        (await queue.getActiveJobs()).length === 0,
      "the brain to be done",
      SETTLE,
    );
  await settled();
  return {
    service,
    queue,
    stored,
    settled,
    change: async (entityType, id, fields): Promise<void> => {
      const entity = await stored(entityType, id);
      if (!entity) throw new Error(`No ${entityType} ${id}`);
      await service.updateEntity({
        entity: { ...entity, ...fields },
        options: { contentForm: "document" },
      });
    },
  };
}

const PUBLIC: ContentVisibility = "public";

describe("the EPUB of a public book", () => {
  const EPUB = ["document", "harbor-epub"] as const;
  const BOOK = ["book", "harbor"] as const;
  const SECTION = ["book-section", "harbor:00001-quay"] as const;
  const book = (contents: string): string => `---
title: The harbor
source: https://example.org/harbor
author: Ada Example
year: 1888
kind: work
edition: First
license: public-domain
---

## Contents

${contents}
`;
  const quay = (words: string): string => `---
title: The quay
book: harbor
order: 1
section: S-1
page: null
source: https://example.org/harbor/1
headings: []
---

${words}
`;

  /** A brain with one public book of one section, its EPUB made. */
  async function withBook(): Promise<RunningBrain> {
    const brain = await start();
    const saved = async (
      entityType: string,
      id: string,
      content: string,
    ): Promise<void> => {
      await brain.service.createEntity({
        entity: {
          metadata: {},
          ...brain.service.deserializeEntity(content, entityType),
          id,
          entityType,
          content,
          visibility: PUBLIC,
        },
        options: { contentForm: "document" },
      });
    };
    await saved(...BOOK, book("None yet."));
    await saved(...SECTION, quay("Ships come in."));
    await brain.settled();
    expect(await brain.stored(...EPUB)).toMatchObject({ visibility: PUBLIC });
    return brain;
  }

  /** A person chooses who may read the EPUB, and the brain is done with it. */
  async function chosen(brain: RunningBrain, readers: Readers): Promise<void> {
    await brain.change(...EPUB, readers);
    await brain.settled();
  }

  /** The public can no longer read the book, or its one section. */
  async function hidden(
    brain: RunningBrain,
    entry: readonly [entityType: string, id: string],
  ): Promise<void> {
    await brain.change(...entry, { visibility: "restricted" });
    await brain.settled();
    expect(await brain.stored(...EPUB)).toMatchObject({
      visibility: "restricted",
    });
  }

  async function shown(
    brain: RunningBrain,
    entry: readonly [entityType: string, id: string],
  ): Promise<void> {
    await brain.change(...entry, { visibility: PUBLIC });
    await brain.settled();
  }

  /** The section gets other words; `meanwhile` happens while the EPUB is made again. */
  async function rewritten(
    brain: RunningBrain,
    words: string,
    meanwhile?: () => Promise<void>,
  ): Promise<void> {
    const before = await brain.stored(...EPUB);
    const stage = brain.service.stageAsset.bind(brain.service);
    const staging = spyOn(brain.service, "stageAsset").mockImplementation(
      async (...args) => {
        staging.mockRestore();
        await meanwhile?.();
        return stage(...args);
      },
    );
    await brain.change(...SECTION, { content: quay(words) });
    await brain.settled();
    // It was made again, whoever may read it.
    expect((await brain.stored(...EPUB))?.content).not.toBe(before?.content);
  }

  it(
    "stays private once a person made it so, when its book or a section changes",
    async () => {
      const first = await withBook();
      await chosen(first, { visibility: "restricted" });

      await rewritten(first, "Ships leave.");
      expect(await first.stored(...EPUB)).toMatchObject({
        visibility: "restricted",
      });
      await first.change(...BOOK, { content: book("The quay.") });
      await first.settled();
      expect(await first.stored(...EPUB)).toMatchObject({
        visibility: "restricted",
      });
    },
    TEST_TIMEOUT_MS,
  );

  it(
    "stays private once a person made it so, when the brain starts again",
    async () => {
      await chosen(await withBook(), { visibility: "restricted" });
      await stop();
      const second = await start();
      expect(await second.stored(...EPUB)).toMatchObject({
        visibility: "restricted",
      });
      expect(
        await second.service.getEntity({ entityType: EPUB[0], id: EPUB[1] }),
      ).toBeNull();
    },
    TEST_TIMEOUT_MS,
  );

  it(
    "stays as private as a person made it while it was being made again",
    async () => {
      const brain = await withBook();
      await rewritten(brain, "Ships leave.", () =>
        brain.change(...EPUB, { visibility: "restricted", groups: ["Board"] }),
      );
      expect(await brain.stored(...EPUB)).toMatchObject({
        visibility: "restricted",
        groups: ["Board"],
      });
    },
    TEST_TIMEOUT_MS,
  );

  it(
    "stays as open as a person made it while it was being made again",
    async () => {
      const brain = await withBook();
      await chosen(brain, { visibility: "restricted" });
      await rewritten(brain, "Ships leave.", () =>
        brain.change(...EPUB, { visibility: "shared" }),
      );
      expect(await brain.stored(...EPUB)).toMatchObject({
        visibility: "shared",
      });
    },
    TEST_TIMEOUT_MS,
  );

  it.each(["book", "section"] as const)(
    "is taken from the public with its %s, and given back with it",
    async (what) => {
      const brain = await withBook();
      const entry = what === "book" ? BOOK : SECTION;
      await hidden(brain, entry);
      await shown(brain, entry);
      expect(await brain.stored(...EPUB)).toMatchObject({
        visibility: PUBLIC,
      });
    },
    TEST_TIMEOUT_MS,
  );

  it(
    "stays private when its section comes back, once a person made it so",
    async () => {
      const brain = await withBook();
      await chosen(brain, { visibility: "restricted" });
      await hidden(brain, SECTION);
      await shown(brain, SECTION);
      expect(await brain.stored(...EPUB)).toMatchObject({
        visibility: "restricted",
      });
    },
    TEST_TIMEOUT_MS,
  );

  it.each<[string, Readers[], Readers]>([
    [
      "made it private",
      [{ visibility: "shared" }, { visibility: "restricted" }],
      { visibility: "restricted" },
    ],
    [
      "kept it for a group",
      [{ visibility: "restricted", groups: ["Board"] }],
      { visibility: "restricted", groups: ["Board"] },
    ],
  ])(
    "does not come back with its section once a person %s after it was taken away",
    async (_what, choices, readers) => {
      const brain = await withBook();
      await hidden(brain, SECTION);
      await choices.reduce(
        (before, choice) => before.then(() => chosen(brain, choice)),
        Promise.resolve(),
      );
      await shown(brain, SECTION);
      expect(await brain.stored(...EPUB)).toMatchObject(readers);
    },
    TEST_TIMEOUT_MS,
  );
});

describe("a piece drawn again", () => {
  const PIECE = "drawn-a1b2c3d4e5f6";
  const PRINT = ["paperstage-piece", `${PIECE}--print`] as const;

  const drawn = async (
    brain: RunningBrain,
    step: "draw" | "redraw",
  ): Promise<void> => {
    await brain.queue.enqueue({
      type: `paperstage-piece:${step}`,
      data:
        step === "draw"
          ? { id: PIECE, prompt: "a lighthouse in a storm", stage: "paper" }
          : { from: PIECE, family: "print" },
    });
    await brain.settled();
  };

  async function withPrint(): Promise<RunningBrain> {
    const brain = await start();
    await drawn(brain, "draw");
    await drawn(brain, "redraw");
    expect(await brain.stored(...PRINT)).toMatchObject({ visibility: PUBLIC });
    return brain;
  }

  it(
    "stays private once a person made it so, also while it is drawn",
    async () => {
      const brain = await withPrint();
      illustrator.meanwhile = (): Promise<void> =>
        brain.change(...PRINT, { visibility: "restricted" });
      await drawn(brain, "redraw");
      expect(await brain.stored(...PRINT)).toMatchObject({
        visibility: "restricted",
      });

      illustrator.meanwhile = undefined;
      await drawn(brain, "redraw");
      expect(await brain.stored(...PRINT)).toMatchObject({
        visibility: "restricted",
      });
    },
    TEST_TIMEOUT_MS,
  );

  it(
    "stays as open as a person made it while it is drawn",
    async () => {
      const brain = await withPrint();
      await brain.change(...PRINT, { visibility: "restricted" });
      illustrator.meanwhile = (): Promise<void> =>
        brain.change(...PRINT, { visibility: "shared" });
      await drawn(brain, "redraw");
      expect(await brain.stored(...PRINT)).toMatchObject({
        visibility: "shared",
      });
    },
    TEST_TIMEOUT_MS,
  );
});
