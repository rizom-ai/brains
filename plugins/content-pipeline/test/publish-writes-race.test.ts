import { describe, expect, it } from "bun:test";
import {
  baseEntitySchema,
  createMockShell,
  createServicePluginContext,
  createTestEntityAdapter,
  type BaseEntity,
} from "@brains/plugins/test";
import { readMarkdownFrontmatter } from "@brains/utils/markdown-frontmatter";
import { PublicationQueueService } from "../src/publication-queue-service";
import { markEntityPublished } from "../src/publish-state-updater";
import { QueueManager } from "../src/queue-manager";

type Context = ReturnType<typeof createServicePluginContext>;

async function createFixture(bodyRead = false): Promise<Context> {
  const context = createServicePluginContext(
    createMockShell(),
    "content-pipeline",
  );
  const adapter = createTestEntityAdapter("social-post");
  if (bodyRead) {
    // A type whose metadata is its frontmatter: it writes a body, and its
    // reads hand back the body alone, as a declared type's do.
    adapter.metadataFromFrontmatter = true;
    adapter.fromMarkdown = (markdown): Partial<BaseEntity> => ({
      content: readMarkdownFrontmatter(markdown).content,
    });
  }
  context.entities.register("social-post", baseEntitySchema, adapter);
  await context.entityService.createEntity({
    entity: {
      id: "first",
      entityType: "social-post",
      content: "---\ntitle: First post\nstatus: draft\n---\n\nFirst version",
      metadata: { title: "First post", status: "draft" },
    },
  });
  return context;
}

const stored = async (context: Context): Promise<string> =>
  (
    await context.entityService.getEntity({
      entityType: "social-post",
      id: "first",
    })
  )?.content ?? "";

/** Another writer edits the post just before the next update is applied. */
function editBeforeNextUpdate(context: Context): void {
  const update = context.entityService.updateEntity.bind(context.entityService);
  let raced = false;
  context.entityService.updateEntity = async (
    request,
  ): ReturnType<typeof update> => {
    if (!raced) {
      raced = true;
      const current = await context.entityService.getEntity({
        entityType: "social-post",
        id: "first",
      });
      if (!current) throw new Error("No post to edit");
      await update({
        entity: {
          ...current,
          content: current.content.replace("First version", "Edited in Studio"),
        },
      });
    }
    return update(request);
  };
}

describe("a body that opens with a block of fields", () => {
  it("records a publish only in metadata, not the body's example", async () => {
    const context = await createFixture(true);
    const post = await context.entityService.getEntity({
      entityType: "social-post",
      id: "first",
    });
    if (!post) throw new Error("No post");
    expect(post.content).toContain("status: draft");
    const publishedAt = "2026-11-18T12:00:00.000Z";
    const written = await markEntityPublished(
      context,
      post,
      { id: "platform-1" },
      { publishedAt },
    );
    expect(written.content).toBe(post.content);
    expect(written.metadata).toMatchObject({
      status: "published",
      publishedAt,
    });
    expect(await stored(context)).toBe(post.content);
  });

  it("keeps the block intact when marking a failed publish", async () => {
    const context = await createFixture(true);
    const body = await stored(context);
    const queue = new PublicationQueueService(
      context,
      QueueManager.createFresh(),
    );
    await queue.fail("social-post", "first", "Provider refused");
    expect(await stored(context)).toBe(body);
    const failed = await context.entityService.getEntity({
      entityType: "social-post",
      id: "first",
    });
    expect(failed?.metadata["status"]).toBe("failed");
  });
});

describe("publish bookkeeping over an entity that changed meanwhile", () => {
  it("records a completed publish on the current version, keeping the edit", async () => {
    const context = await createFixture();
    const read = await context.entityService.getEntity({
      entityType: "social-post",
      id: "first",
    });
    if (!read) throw new Error("No post");
    // The provider publishes; meanwhile the post is edited.
    editBeforeNextUpdate(context);

    const written = await markEntityPublished(
      context,
      read,
      { id: "platform-1" },
      { publishedAt: "2026-11-18T12:00:00.000Z" },
    );

    const content = await stored(context);
    expect(content).toContain("Edited in Studio");
    expect(content).toContain("status: published");
    expect(written.content).toContain("Edited in Studio");
    expect(written.metadata).toMatchObject({
      status: "published",
      platformId: "platform-1",
    });
  });

  it("does not queue an unreviewed edit that wins the status write", async () => {
    const context = await createFixture();
    const queue = QueueManager.createFresh();
    const service = new PublicationQueueService(context, queue);
    const read = await context.entityService.getEntity({
      entityType: "social-post",
      id: "first",
    });
    if (!read) throw new Error("No post");
    editBeforeNextUpdate(context);

    await expect(
      service.enqueue("social-post", "first", undefined, read.contentHash),
    ).rejects.toThrow("Reopen it");
    expect(await queue.list("social-post")).toEqual([]);
    const content = await stored(context);
    expect(content).toContain("Edited in Studio");
    expect(content).toContain("status: draft");
  });

  it("marks a failed publish on the current version, keeping the edit", async () => {
    const context = await createFixture();
    const service = new PublicationQueueService(
      context,
      QueueManager.createFresh(),
    );
    editBeforeNextUpdate(context);

    await service.fail("social-post", "first", "Provider refused");

    const content = await stored(context);
    expect(content).toContain("Edited in Studio");
    expect(content).toContain("status: failed");
  });
});
