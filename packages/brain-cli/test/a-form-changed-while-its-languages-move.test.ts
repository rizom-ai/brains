import { afterEach, describe, expect, it, spyOn } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MigrationManager } from "@brains/app";
import { Shell } from "@brains/core";
import type { BaseEntity } from "@brains/entity-service";
import formPackage from "@brains/form";
import notificationsPackage from "@brains/notifications";
import { OperationContext } from "@brains/operation-context";
import {
  instantiatePluginPackageDefinition,
  type Plugin,
} from "@brains/plugins";
import quizPackage from "@brains/quiz";
import studioPackage from "@brains/studio";
import { waitUntil } from "@brains/test-utils";
import { translationPackage } from "@brains/translation";
import unifiedInboxPackage from "@brains/unified-inbox";
import { ConsoleLogger, LogLevel } from "@brains/utils/logger";
import { parseMarkdown } from "@brains/utils/markdown-frontmatter";
import {
  MOCK_LOAD_API_KEY,
  MOCK_LOAD_MODEL,
  MockLoadAIService,
  MockLoadEmbeddingService,
  MockLoadTracker,
} from "./helpers/mocked-ai-load-services";

/**
 * A form written with its languages in one block has them moved to language
 * versions of their own. What a person changes in the form meanwhile, who
 * may read it among them, is what stays: on a brain with the real types,
 * the quizzes that serve forms, and its store.
 */

const SETTLE = { timeoutMs: 15_000, intervalMs: 25 };
const TEST_TIMEOUT_MS = 40_000;
const FORM = { entityType: "form", id: "brand-test" };
const VERSION = { entityType: "translation", id: "form:brand-test:nl" };

const quiz = (title: string, block: boolean): string => `---
target: quiz-result
path: /brand-test
title: ${title}
thanks:
  title: Your result
steps:
  - id: identity
    title: Identity
    fields:
      - kind: text
        id: name
        label: Who are you?
${
  block
    ? `translations:
  nl:
    title: Merktest
    thanks:
      title: Je uitslag
    fields:
      name:
        label: Wie ben je?
`
    : ""
}---

One question about your brand.
`;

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

afterEach(async () => {
  await shell?.shutdown();
  shell = undefined;
  if (root) await rm(root, { recursive: true, force: true });
  root = undefined;
  ConsoleLogger.resetInstance();
});

async function start(): Promise<ReturnType<Shell["getEntityService"]>> {
  const directory = await mkdtemp(join(tmpdir(), "form-languages-"));
  root = directory;
  const logger = ConsoleLogger.getInstance({ level: LogLevel.NONE });
  const url = (name: string): string => `file:${join(directory, name)}`;
  await new MigrationManager(logger).runAllMigrations({
    database: url("brain.db"),
    jobQueueDatabase: url("jobs.db"),
    conversationDatabase: url("conversations.db"),
    runtimeStateDatabase: url("runtime-state.db"),
  });
  const tracker = new MockLoadTracker();
  shell = Shell.createFresh(
    {
      name: "Form languages",
      siteBaseUrl: "brain.test",
      version: "0.0.0-test",
      plugins: [
        ...installed(formPackage, "form", { pluginId: "form" }),
        ...installed(translationPackage, "translation", {
          pluginId: "translation",
        }),
        ...installed(notificationsPackage, "notifications", {
          pluginId: "notifications",
        }),
        // Forms are served only where their answers can be read.
        ...installed(studioPackage, "studio", { pluginId: "studio" }),
        ...installed(unifiedInboxPackage, "unified-inbox", {
          pluginId: "unified-inbox",
        }),
        ...installed(quizPackage, "quiz", {
          pluginId: "quiz",
          ownedTypePluginId: "quiz-result",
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
      logging: { level: "error", context: "form-languages" },
    },
    {
      logger,
      aiService: new MockLoadAIService(tracker, { delayMs: 0 }),
      embeddingService: new MockLoadEmbeddingService(tracker, {
        delayMs: 0,
        dimensions: 1536,
      }),
      operationContext: OperationContext.createFresh(),
    },
  );
  await shell.initialize();
  return shell.getEntityService();
}

type Service = Awaited<ReturnType<typeof start>>;
type Changed = Partial<Pick<BaseEntity, "visibility" | "groups" | "content">>;

const stored = (
  service: Service,
  address: typeof FORM,
): Promise<BaseEntity | null> =>
  service.getEntityRaw({
    ...address,
    visibilityScope: "restricted",
    source: true,
  });

const header = async (service: Service): Promise<Record<string, unknown>> =>
  parseMarkdown((await stored(service, FORM))?.content ?? "").frontmatter;

/** The form is added, and a person changes it while its languages move. */
async function changedMeanwhile(changed: Changed): Promise<Service> {
  const service = await start();
  const create = service.createEntity.bind(service);
  const update = service.updateEntity.bind(service);
  let moved = false;
  spyOn(service, "createEntity").mockImplementation(async (request) => {
    const created = await create(request);
    if (request.entity.entityType !== VERSION.entityType) return created;
    const form = await stored(service, FORM);
    if (!form) throw new Error("No form");
    await update({
      entity: { ...form, ...changed },
      options: { contentForm: "document" },
    });
    return created;
  });
  // The move ends with its own write of the form, whatever that does.
  spyOn(service, "updateEntity").mockImplementation(async (request) => {
    const written = await update(request);
    if (request.entity.entityType === FORM.entityType) moved = true;
    return written;
  });
  const content = quiz("Brand test", true);
  await create({
    entity: {
      metadata: {},
      ...service.deserializeEntity(content, FORM.entityType),
      ...FORM,
      content,
      visibility: "public",
    },
    options: { contentForm: "document" },
  });
  await waitUntil(() => moved, "the languages to be moved", SETTLE);
  expect(await stored(service, VERSION)).not.toBeNull();
  return service;
}

describe("a form whose languages are moved", () => {
  it(
    "keeps the readers and the words a person gave it meanwhile",
    async () => {
      const service = await changedMeanwhile({
        visibility: "restricted",
        content: quiz("Our brand test", true),
      });
      expect((await stored(service, FORM))?.visibility).toBe("restricted");
      expect((await header(service))["title"]).toBe("Our brand test");
    },
    TEST_TIMEOUT_MS,
  );

  it(
    "is moved all the same once a person changed only its words",
    async () => {
      const service = await changedMeanwhile({
        content: quiz("Our brand test", true),
      });
      await waitUntil(
        async () =>
          !("translations" in (await header(service))) &&
          (await header(service))["title"] === "Our brand test",
        "the changed form to be moved",
        SETTLE,
      );
      expect((await stored(service, FORM))?.visibility).toBe("public");
    },
    TEST_TIMEOUT_MS,
  );
});
