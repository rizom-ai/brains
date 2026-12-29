import {
  afterEach,
  beforeEach,
  describe,
  expect,
  setSystemTime,
  test,
} from "bun:test";
import type { BaseEntity } from "../src/types";
import {
  setupEntityService,
  type EntityServiceTestContext,
} from "./helpers/setup-entity-service";
import { minimalTestAdapter, minimalTestSchema } from "./helpers/test-schemas";

const month = 30 * 24 * 60 * 60 * 1000;
const hour = 60 * 60 * 1000;
const now = Date.UTC(2026, 0, 1);
const noChat = async (): Promise<boolean> => false;

describe("failed generation retention", () => {
  let ctx: EntityServiceTestContext;
  beforeEach(async () => {
    ctx = await setupEntityService(
      [
        {
          name: "test",
          adapter: minimalTestAdapter,
          schema: minimalTestSchema,
        },
      ],
      { embeddingsEnabled: false },
    );
    setSystemTime(now);
  });
  afterEach(async () => {
    setSystemTime();
    await ctx.cleanup();
  });
  async function read(id: string): Promise<BaseEntity> {
    const entity = await ctx.entityService.getEntityRaw({
      entityType: "test",
      id,
      visibilityScope: "restricted",
    });
    if (!entity) throw new Error(`missing ${id}`);
    return entity;
  }
  async function allocate(
    id: string,
    options: {
      content?: string;
      tracked?: boolean;
      status?: string;
      upload?: boolean;
      groups?: string[];
    } = {},
  ): Promise<void> {
    await ctx.entityService.createEntity({
      entity: {
        entityType: "test",
        id,
        content: options.content ?? "",
        visibility: "restricted",
        ...(options.groups && { groups: options.groups }),
        metadata: {
          title: id,
          status: options.status ?? "generating",
          ...(options.upload && { sourceUploadId: "file" }),
        },
      },
      options: options.tracked === false ? {} : { generationStub: true },
    });
  }
  async function fail(id: string, generationFailure = true): Promise<void> {
    const entity = await read(id);
    await ctx.entityService.updateEntity({
      entity: {
        ...entity,
        metadata: {
          ...entity.metadata,
          status: "failed",
          error: "generation failed",
        },
      },
      options: generationFailure ? { generationFailure: true } : {},
    });
  }
  test("manual review waives only the clock and refuses stale proof, new links, chats and edits", async () => {
    const service = ctx.entityService;
    const id = "early-empty";
    const request = {
      entityType: "test",
      id,
      visibilityScope: "restricted",
    } as const;
    await allocate(id);
    await fail(id);
    expect(await service.expireGenerationStubs(noChat)).toBe(0);
    expect(
      await service.reviewArtifact(
        { ...request, visibilityScope: "public" },
        noChat,
      ),
    ).toBeNull();
    expect(await service.reviewArtifact(request, async () => true)).toBeNull();
    const review = await service.reviewArtifact(request, noChat);
    if (review?.kind !== "failed")
      throw new Error("expected a verified failure");
    const remove = (proof: string): Promise<boolean> =>
      service.deleteEntity({
        entityType: "test",
        id,
        options: { reviewedStub: proof },
      });
    expect(await remove("wrong")).toBe(false);
    await allocate("draft", { content: `link to ${id}`, tracked: false });
    expect(await remove(review.proof)).toBe(false);
    await service.deleteEntity({ entityType: "test", id: "draft" });
    expect(await remove(review.proof)).toBe(true);
    setSystemTime(now + 1);
    await allocate(id);
    await fail(id);
    expect(await remove(review.proof)).toBe(false);
    const retry = await service.reviewArtifact(request, noChat);
    if (retry?.kind !== "failed") throw new Error("expected new proof");
    await service.updateEntity({
      entity: { ...(await read(id)), content: "Hand-edited" },
    });
    expect(await remove(retry.proof)).toBe(false);
    expect(await service.reviewArtifact(request, noChat)).toBeNull();
  });
  test("a retry queued after review or the expiry scan protects the stub at deletion", async () => {
    const { entityService: service, jobQueueService: jobs } = ctx;
    const target = { entityType: "test", id: "late-retry" };
    await allocate(target.id);
    await fail(target.id);
    const review = await service.reviewArtifact(
      { ...target, visibilityScope: "restricted" },
      noChat,
    );
    if (review?.kind !== "failed") throw new Error("Missing failure proof");
    const enqueue = (): Promise<string> =>
      jobs.enqueue({ type: "test:generation", data: { entityId: target.id } });
    const job = await enqueue();
    expect(
      await service.deleteEntity({
        ...target,
        options: { reviewedStub: review.proof },
      }),
    ).toBe(false);
    await jobs.complete(job, {});
    setSystemTime(now + month);
    expect(
      await service.expireGenerationStubs(async () => {
        await enqueue();
        return false;
      }),
    ).toBe(0);
    expect(await read(target.id)).toBeDefined();
  });
  test("marks a placeholder no job will fill as failed, once a queue had time to take it", async () => {
    const { entityService: service, jobQueueService: jobs } = ctx;
    const statusOf = async (id: string): Promise<unknown> =>
      (await read(id)).metadata["status"];
    await allocate("lost");
    await allocate("unrendered", { status: "pending" });
    await allocate("queued");
    await allocate("untracked", { tracked: false });
    await jobs.enqueue({
      type: "test:generation",
      data: { entityId: "queued" },
    });

    setSystemTime(now + hour - 1);
    await service.expireGenerationStubs(noChat);
    expect(await statusOf("lost")).toBe("generating");

    setSystemTime(now + hour);
    await service.expireGenerationStubs(noChat);
    expect((await read("lost")).metadata).toMatchObject({
      status: "failed",
      error: expect.stringContaining("never started"),
    });
    expect((await read("unrendered")).metadata).toMatchObject({
      status: "failed",
      processingError: expect.stringContaining("never started"),
    });
    expect(await statusOf("queued")).toBe("generating");
    expect(await statusOf("untracked")).toBe("generating");

    // It then ages out as any other failure does.
    setSystemTime(now + hour + month);
    expect(await service.expireGenerationStubs(noChat)).toBe(2);
  });
  test("starts at failure, not allocation, and deletes through the export journal", async () => {
    const service = ctx.entityService;
    await allocate("late");
    setSystemTime(now + month);
    await fail("late");
    const failed = await read("late");
    expect(failed.metadata).toEqual({
      title: "late",
      status: "failed",
      error: "generation failed",
    });
    expect(failed).not.toHaveProperty("generationStub");
    setSystemTime(now + 2 * month - 1);
    expect(await service.expireGenerationStubs(noChat)).toBe(0);
    setSystemTime(now + 2 * month);
    expect(await service.expireGenerationStubs(noChat)).toBe(1);
    expect(
      await service.getEntityRaw({
        id: "late",
        entityType: "test",
        visibilityScope: "restricted",
      }),
    ).toBeNull();
    expect(await service.listPendingEntityExports()).toMatchObject([
      { entityId: "late", operation: "delete" },
    ]);
  });
  test("never infers permission to delete from a status, an error, or empty prose", async () => {
    await allocate("unfinished");
    await allocate("imported", { tracked: false });
    await fail("imported");
    await allocate("publication", {
      content: "A finished article",
      status: "draft",
    });
    await fail("publication", false);
    await allocate("empty-publication");
    await fail("empty-publication", false);
    await allocate("upload", { status: "pending", upload: true });
    await fail("upload");
    await allocate("authored", { content: "Never discard this text" });
    await fail("authored");
    await allocate("group-stub", { groups: ["Board"] });
    await fail("group-stub");
    await allocate("render", { status: "pending" });
    await fail("render");
    setSystemTime(now + month);
    for (const id of [
      "unfinished",
      "imported",
      "publication",
      "empty-publication",
      "upload",
      "authored",
      "group-stub",
    ])
      expect(
        await ctx.entityService.reviewArtifact(
          { id, entityType: "test", visibilityScope: "restricted" },
          noChat,
        ),
      ).toBeNull();
    const checked: string[] = [];
    expect(
      await ctx.entityService.expireGenerationStubs(async (id) => {
        checked.push(id);
        return false;
      }),
    ).toBe(1);
    expect(checked).toEqual(["render"]);
    expect((await read("publication")).content).toContain("finished article");
  });
  test("keeps edits made before failure, after failure, or between listing and deletion", async () => {
    const service = ctx.entityService;
    const edit = async (id: string, title: string): Promise<void> => {
      const entity = await read(id);
      await service.updateEntity({
        entity: { ...entity, metadata: { ...entity.metadata, title } },
      });
    };
    await allocate("early");
    await edit("early", "New title");
    await fail("early");
    await allocate("late");
    await fail("late");
    await edit("late", "Hand edit");
    await edit("late", "late");
    await allocate("race");
    await fail("race");
    setSystemTime(now + month);
    const checked: string[] = [];
    expect(
      await service.expireGenerationStubs(async (id) => {
        checked.push(id);
        await edit(id, "Edited");
        return false;
      }),
    ).toBe(0);
    expect(checked).toEqual(["race"]);
    expect((await read("race")).metadata["title"]).toBe("Edited");
  });
  test("keeps a queued retry and fails closed when chat cannot be checked", async () => {
    await allocate("retrying");
    await fail("retrying");
    await allocate("unverified");
    await fail("unverified");
    await ctx.jobQueueService.enqueue({
      type: "test:generation",
      data: { entityId: "retrying" },
    });
    expect(
      await ctx.entityService.reviewArtifact(
        { entityType: "test", id: "retrying", visibilityScope: "restricted" },
        async () => false,
      ),
    ).toBeNull();
    setSystemTime(now + month);
    const checked: string[] = [];
    await expect(
      ctx.entityService.expireGenerationStubs(async (id) => {
        checked.push(id);
        throw new Error("Chat unavailable");
      }),
    ).rejects.toThrow("Chat unavailable");
    expect(checked).toEqual(["unverified"]);
    expect(await read("retrying")).toBeDefined();
    expect(await read("unverified")).toBeDefined();
  });

  test("preserves shared and referenced stubs, including mentions outside the reader's visibility", async () => {
    const service = ctx.entityService;
    for (const id of ["in-chat", "mentioned", "shared"]) {
      await allocate(id);
      await fail(id);
    }
    await service.sharingTarget(await read("shared"), true);
    await allocate("private-draft", { content: "See [[test/mentioned]]" });
    setSystemTime(now + month);
    expect(
      await service.expireGenerationStubs(async (id) => id === "in-chat"),
    ).toBe(0);
    expect(await read("shared")).toBeDefined();
    expect(await read("mentioned")).toBeDefined();
    expect(await read("in-chat")).toBeDefined();
  });
});
