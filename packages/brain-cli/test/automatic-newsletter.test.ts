import { afterEach, describe, expect, it } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import blogPackage from "@brains/blog";
import contentPipelinePackage from "@brains/content-pipeline";
import { Shell } from "@brains/core";
import { MigrationManager } from "@brains/app";
import type { ToolContext } from "@brains/mcp-service";
import newsletterPackage, { createButtondownPackage } from "@brains/newsletter";
import {
  instantiatePluginPackageDefinition,
  type BaseEntity,
  type Plugin,
  type PluginPackageDefinition,
} from "@brains/plugins";
import { createSilentLogger, waitUntil } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import {
  MOCK_LOAD_API_KEY,
  MOCK_LOAD_MODEL,
  MockLoadAIService,
  MockLoadEmbeddingService,
  MockLoadTracker,
} from "./helpers/mocked-ai-load-services";
import { refuseNetwork } from "./helpers/refuse-network";

/**
 * One whole brain that mails its subscribers each post it publishes, over
 * its own databases and its own clock: what goes out, how often, and what
 * the owner sees of it. Buttondown is faked; nothing is mailed.
 */

const operator: ToolContext = {
  interfaceType: "mcp",
  actor: { kind: "user", userId: "operator" },
  userPermissionLevel: "admin",
};

refuseNetwork();

const shells: Shell[] = [];
const directories: string[] = [];
afterEach(async () => {
  for (const shell of shells.splice(0)) await shell.shutdown();
  for (const directory of directories.splice(0))
    await rm(directory, { recursive: true, force: true });
});

type Answer = () => Promise<Response>;

const sent: Answer = async () =>
  Response.json(
    { id: crypto.randomUUID(), subject: "s", status: "about_to_send" },
    { status: 201 },
  );
const dropped: Answer = () =>
  Promise.reject(new Error("The socket connection was closed unexpectedly"));
const timedOut: Answer = () =>
  Promise.reject(new DOMException("The operation timed out.", "TimeoutError"));
const refused: Answer = async () =>
  Response.json({ detail: "Invalid token." }, { status: 401 });

/** Buttondown as every brain of a test reaches it: each call to send, by its subject. */
interface Buttondown {
  mailed: string[];
  /** The mail each send was of, by its subject. */
  bodies: Map<string, string>;
  /** What it answers the sends under a subject with; it takes any other. */
  answers: Map<string, Answer>;
}

const buttondown = (answers: Array<[string, Answer]> = []): Buttondown => ({
  mailed: [],
  bodies: new Map(),
  answers: new Map(answers),
});

async function newDirectory(): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), "automatic-newsletter-"));
  directories.push(directory);
  return directory;
}

function installed(
  definition: PluginPackageDefinition,
  pluginId: string,
  config: unknown = {},
): Plugin[] {
  return instantiatePluginPackageDefinition(
    definition,
    config,
    { name: `@brains/${pluginId}`, version: "0.0.0-test" },
    { pluginId },
  );
}

const mailSchema = z.object({ subject: z.string(), body: z.string() });

async function boot(provider: Buttondown, directory: string): Promise<Shell> {
  const logger = createSilentLogger("automatic-newsletter");
  const url = (name: string): string => `file:${join(directory, name)}`;
  await new MigrationManager(logger).runAllMigrations({
    database: url("brain.db"),
    jobQueueDatabase: url("jobs.db"),
    conversationDatabase: url("conversations.db"),
    runtimeStateDatabase: url("runtime-state.db"),
  });
  const tracker = new MockLoadTracker();
  const shell = Shell.createFresh(
    {
      name: "Automatic newsletter",
      version: "0.0.0-test",
      plugins: [
        ...installed(blogPackage, "blog"),
        ...installed(newsletterPackage, "newsletter"),
        ...installed(
          createButtondownPackage({
            fetch: async (_url, init) => {
              // Asked what it has before an issue is sent again.
              if (init.method !== "POST")
                return Response.json({ results: [], count: 0 });
              const { subject, body } = mailSchema.parse(
                JSON.parse(String(init.body)),
              );
              provider.mailed.push(subject);
              provider.bodies.set(subject, body);
              return (provider.answers.get(subject) ?? sent)();
            },
          }),
          "buttondown",
          { apiKey: "test-key", autoSendOnPublish: true },
        ),
        ...installed(contentPipelinePackage, "content-pipeline"),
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
      logging: { level: "error", context: "automatic-newsletter" },
    },
    {
      logger,
      aiService: new MockLoadAIService(tracker, { delayMs: 0 }),
      embeddingService: new MockLoadEmbeddingService(tracker, {
        delayMs: 0,
        dimensions: 1536,
      }),
    },
  );
  shells.push(shell);
  await shell.initialize();
  return shell;
}

/** The same brain, started again over what it has on disk. */
async function restart(
  provider: Buttondown,
  directory: string,
): Promise<Shell> {
  for (const shell of shells.splice(0)) await shell.shutdown();
  return boot(provider, directory);
}

/** A file as directory sync imports it into a brain. */
async function importFile(
  shell: Shell,
  entityType: string,
  id: string,
  markdown: string,
): Promise<void> {
  await shell
    .getEntityService()
    .createEntityFromMarkdown({ input: { entityType, id, markdown } });
}

const postFile = (title: string, status: string, more = ""): string =>
  `---\ntitle: ${title}\nslug: ${title.toLowerCase().replaceAll(" ", "-")}\nstatus: ${status}\n${more}excerpt: About it.\nauthor: Alex\n---\nThe body of ${title}.\n`;

/** A new brain from nothing but the files of another. */
async function rebuild(
  from: Shell,
  provider: Buttondown,
  entityTypes: string[],
): Promise<Shell> {
  const entities = from.getEntityService();
  const files = (
    await Promise.all(
      entityTypes.map((entityType) =>
        entities.listEntities({
          entityType,
          options: { filter: { visibilityScope: "restricted" }, source: true },
        }),
      ),
    )
  )
    .flat()
    .map((entity) => ({
      entityType: entity.entityType,
      id: entity.id,
      markdown: entities.serializeEntity(entity),
    }));
  const rebuilt = await restart(provider, await newDirectory());
  for (const { entityType, id, markdown } of files)
    await importFile(rebuilt, entityType, id, markdown);
  return rebuilt;
}

async function entry(
  shell: Shell,
  entityType: string,
  id: string,
): Promise<BaseEntity> {
  const found = await shell
    .getEntityService()
    .getEntity({ entityType, id, visibilityScope: "restricted" });
  if (!found) throw new Error(`No ${entityType} ${id}`);
  return found;
}

/** Change an entry as an edit in Studio or Chat does. */
async function edit(
  shell: Shell,
  id: string,
  change: { status?: string; body?: string },
): Promise<void> {
  const post = await entry(shell, "post", id);
  await shell.getEntityService().updateEntity({
    entity: {
      ...post,
      content: change.body ?? post.content,
      metadata: {
        ...post.metadata,
        ...(change.status && { status: change.status }),
      },
    },
  });
}

async function call(
  shell: Shell,
  name: string,
  input: Record<string, unknown>,
): Promise<unknown> {
  const registered = shell
    .getMCPService()
    .listTools()
    .find(({ tool }) => tool.name === name);
  if (!registered) throw new Error(`No tool ${name}`);
  return registered.tool.handler(input, operator);
}

const act = (
  shell: Shell,
  action: string,
  entityType: string,
  entityId: string,
): Promise<unknown> =>
  call(shell, "content-pipeline_act", {
    action,
    items: [{ entityType, entityId }],
  });

const askedSchema = z.object({
  needsConfirmation: z.literal(true),
  args: z.record(z.string(), z.unknown()),
});
const doneSchema = z.looseObject({ success: z.literal(true) });

const published = (shell: Shell, id: string): Promise<void> =>
  waitUntil(
    async () =>
      (await entry(shell, "post", id)).metadata["status"] === "published",
    `${id} to be published`,
    { timeoutMs: 10_000, intervalMs: 50 },
  );

/** Publish a post through the queue, in its turn. */
async function publishInTurn(shell: Shell, id: string): Promise<void> {
  doneSchema.parse(await act(shell, "queue", "post", id));
  await published(shell, id);
}

/** Publish a post now, as a person who confirmed it. */
async function publishNow(shell: Shell, id: string): Promise<void> {
  const { args } = askedSchema.parse(await act(shell, "publish", "post", id));
  doneSchema.parse(await call(shell, "content-pipeline_act", args));
  await published(shell, id);
}

/** Once another post's mail went out, whatever came before it had its turn. */
async function everyMailHadItsTurn(
  shell: Shell,
  provider: Buttondown,
): Promise<void> {
  const title = `Later ${crypto.randomUUID()}`;
  await importFile(shell, "post", title, postFile(title, "draft"));
  await publishInTurn(shell, title);
  await waitUntil(
    () => provider.mailed.includes(title),
    "the later post to be mailed",
    { timeoutMs: 10_000, intervalMs: 50 },
  );
}

const mails = (provider: Buttondown, subject: string): number =>
  provider.mailed.filter((mailed) => mailed === subject).length;

const boardSchema = z.object({
  data: z.object({
    failures: z.array(z.looseObject({ entityId: z.string() })),
    unconfirmed: z.array(z.looseObject({ entityId: z.string() })),
  }),
});
type Board = z.output<typeof boardSchema>["data"];
const board = async (shell: Shell): Promise<Board> =>
  boardSchema.parse(
    await call(shell, "content-pipeline_list", { entityType: "newsletter" }),
  ).data;

async function newsletters(shell: Shell): Promise<BaseEntity[]> {
  return shell.getEntityService().listEntities({
    entityType: "newsletter",
    options: { filter: { visibilityScope: "restricted" } },
  });
}

/** The newsletter of a post, once it stands where its turn left it. */
async function newsletterThatIs(
  shell: Shell,
  status: string,
): Promise<BaseEntity> {
  const found = async (): Promise<BaseEntity | undefined> =>
    (await newsletters(shell)).find(
      ({ metadata }) => metadata["status"] === status,
    );
  await waitUntil(
    async () => (await found()) !== undefined,
    `a newsletter to be ${status}`,
    { timeoutMs: 10_000, intervalMs: 50 },
  );
  const newsletter = await found();
  if (!newsletter) throw new Error(`No ${status} newsletter`);
  return newsletter;
}

describe("the newsletter a published post sends by itself", () => {
  it.each([
    ["the connection dropped", dropped],
    ["the call timed out", timedOut],
  ])(
    "may have gone out, and nothing sends it again: %s",
    async (_what, lost) => {
      const provider = buttondown([["Lost", lost]]);
      const directory = await newDirectory();
      const shell = await boot(provider, directory);
      await importFile(shell, "post", "lost", postFile("Lost", "draft"));
      await publishInTurn(shell, "lost");

      // The owner sees it where every other send in doubt stands.
      const newsletter = await newsletterThatIs(shell, "unconfirmed");
      expect(newsletter.metadata).toMatchObject({
        subject: "Lost",
        entityIds: ["lost"],
        sourceEntityType: "post",
      });
      expect(await board(shell)).toMatchObject({
        failures: [],
        unconfirmed: [
          {
            entityId: newsletter.id,
            title: "Lost",
            destination: "buttondown",
            reason: expect.stringContaining("may already have gone out"),
          },
        ],
      });

      // No retry, no place in the queue and no publish sends it.
      await act(shell, "retry", "newsletter", newsletter.id);
      await act(shell, "queue", "newsletter", newsletter.id);
      await act(shell, "publish", "newsletter", newsletter.id);
      // Nor does its post, corrected and published again.
      await edit(shell, "lost", { status: "draft", body: "Corrected." });
      await publishInTurn(shell, "lost");
      await everyMailHadItsTurn(shell, provider);
      expect(mails(provider, "Lost")).toBe(1);

      const restarted = await restart(provider, directory);
      await edit(restarted, "lost", { status: "draft" });
      await publishNow(restarted, "lost");
      await everyMailHadItsTurn(restarted, provider);
      expect(mails(provider, "Lost")).toBe(1);

      const rebuilt = await rebuild(restarted, provider, [
        "post",
        "newsletter",
      ]);
      await edit(rebuilt, "lost", { status: "draft" });
      await publishInTurn(rebuilt, "lost");
      await everyMailHadItsTurn(rebuilt, provider);
      expect(mails(provider, "Lost")).toBe(1);
      expect(
        (await entry(rebuilt, "newsletter", newsletter.id)).metadata,
      ).toMatchObject({ status: "unconfirmed" });
    },
    120_000,
  );

  it("goes out once, whichever way its post is published, and however often", async () => {
    const provider = buttondown();
    const directory = await newDirectory();
    const shell = await boot(provider, directory);
    await importFile(shell, "post", "now", postFile("Now", "draft"));
    await importFile(shell, "post", "in-turn", postFile("In turn", "draft"));

    await publishNow(shell, "now");
    await publishInTurn(shell, "in-turn");
    await everyMailHadItsTurn(shell, provider);
    expect(mails(provider, "Now")).toBe(1);
    expect(mails(provider, "In turn")).toBe(1);
    // The mail is the post's words alone, and nothing of its frontmatter.
    expect(provider.bodies.get("Now")).toMatch(
      /<main class="content"><p>[^<]+<\/p>\n<\/main>/,
    );

    // An edit while it is published, and a correction by way of a draft.
    await edit(shell, "now", { body: "A word changed." });
    await edit(shell, "now", { status: "draft", body: "Corrected." });
    await publishInTurn(shell, "now");
    await edit(shell, "in-turn", { status: "draft", body: "Corrected." });
    await publishNow(shell, "in-turn");
    await everyMailHadItsTurn(shell, provider);

    const restarted = await restart(provider, directory);
    await everyMailHadItsTurn(restarted, provider);
    expect(mails(provider, "Now")).toBe(1);
    expect(mails(provider, "In turn")).toBe(1);
  }, 120_000);

  it("is not sent for a post that arrives published, nor again by a brain rebuilt from its files", async () => {
    const provider = buttondown();
    const shell = await boot(provider, await newDirectory());
    const since = "publishedAt: '2026-01-01T00:00:00.000Z'\n";
    await importFile(shell, "post", "old", postFile("Old", "published", since));
    await importFile(shell, "post", "new", postFile("New", "draft"));
    await publishNow(shell, "new");
    await everyMailHadItsTurn(shell, provider);
    expect(mails(provider, "Old")).toBe(0);
    expect(mails(provider, "New")).toBe(1);

    // An earlier release mailed a post and kept no newsletter of it.
    const rebuilt = await rebuild(shell, provider, ["post"]);
    await edit(rebuilt, "new", { status: "draft", body: "Corrected." });
    await publishInTurn(rebuilt, "new");
    await edit(rebuilt, "old", { status: "draft", body: "Corrected." });
    await publishNow(rebuilt, "old");
    await everyMailHadItsTurn(rebuilt, provider);
    expect(mails(provider, "Old")).toBe(0);
    expect(mails(provider, "New")).toBe(1);
  }, 120_000);

  it("is not sent again once its owner deleted it", async () => {
    const provider = buttondown();
    const shell = await boot(provider, await newDirectory());
    await importFile(shell, "post", "kept", postFile("Kept", "draft"));
    await publishNow(shell, "kept");
    const newsletter = await newsletterThatIs(shell, "published");
    await shell
      .getEntityService()
      .deleteEntity({ entityType: "newsletter", id: newsletter.id });

    await edit(shell, "kept", { status: "draft", body: "Corrected." });
    await publishInTurn(shell, "kept");
    await everyMailHadItsTurn(shell, provider);

    expect(mails(provider, "Kept")).toBe(1);
  }, 120_000);

  it("is a failure the owner can retry when the provider refused it", async () => {
    const provider = buttondown([["Refused", refused]]);
    const shell = await boot(provider, await newDirectory());
    await importFile(shell, "post", "refused", postFile("Refused", "draft"));
    await publishNow(shell, "refused");

    const { id } = await newsletterThatIs(shell, "failed");
    expect(await board(shell)).toMatchObject({
      failures: [{ entityId: id, title: "Refused" }],
      unconfirmed: [],
    });

    provider.answers.delete("Refused");
    doneSchema.parse(await act(shell, "retry", "newsletter", id));
    expect((await newsletterThatIs(shell, "published")).id).toBe(id);
    expect(mails(provider, "Refused")).toBe(2);
  }, 120_000);
});
