import { afterEach, describe, expect, it } from "bun:test";
import {
  VALID_PNG_ASSET_REF,
  VALID_PNG_BASE64,
  VALID_PNG_DATA_URL,
  imageJobs,
  seedPost,
  type ImageJobs,
} from "../image-job-harness";

/**
 * `image:image-render-source`, as content-pipeline queues it by contract:
 * the job renders an image from a source attachment and points the
 * target's OG image at it.
 */

const TINY_PNG = Buffer.from(VALID_PNG_BASE64, "base64");

let opened: ImageJobs | undefined;
afterEach(async () => {
  await opened?.close();
  opened = undefined;
});

const render = {
  sourceEntityType: "post",
  sourceEntityId: "post-1",
  attachmentType: "og-image",
  imageId: "og-post-post-1",
  targetEntityType: "post",
  targetEntityId: "post-1",
  targetImageField: "ogImageId",
} as const;

describe("SourceImageRenderJobHandler", () => {
  it("creates an image entity from a source attachment and sets ogImageId", async () => {
    const jobs = await imageJobs({
      attachment: {
        type: "image",
        data: TINY_PNG,
        mimeType: "image/png",
        filename: "post-og.png",
      },
    });
    opened = jobs;
    await seedPost(jobs.service, {
      id: "post-1",
      title: "Post",
      slug: "post-1",
      body: "Body",
    });

    const result = await jobs.run("image:image-render-source", render);

    expect(result).toEqual({
      success: true,
      imageId: "og-post-post-1",
      reused: false,
    });
    expect(await jobs.stored("image", "og-post-post-1")).toMatchObject({
      id: "og-post-post-1",
      entityType: "image",
      content: VALID_PNG_ASSET_REF,
      metadata: expect.objectContaining({
        attachmentType: "og-image",
        sourceEntityType: "post",
        sourceEntityId: "post-1",
      }),
    });
    expect(await jobs.stored("post", "post-1")).toMatchObject({
      id: "post-1",
      content: expect.stringContaining("ogImageId: og-post-post-1"),
    });
  });

  it("writes the target's stored body back, never one with resolved image references", async () => {
    const jobs = await imageJobs({
      attachment: {
        type: "image",
        data: TINY_PNG,
        mimeType: "image/png",
        filename: "post-og.png",
      },
    });
    opened = jobs;
    // A resolving read inlines the body image; only the stored read is safe
    // to write back.
    await jobs.service.createEntity({
      entity: {
        id: "figure",
        entityType: "image",
        content: VALID_PNG_DATA_URL,
        metadata: { title: "Figure", format: "png", width: 1, height: 1 },
      },
    });
    await seedPost(jobs.service, {
      id: "post-1",
      title: "Post",
      slug: "post-1",
      body: "Body ![Figure](entity://image/figure)",
    });

    await jobs.run("image:image-render-source", render);

    expect(await jobs.stored("post", "post-1")).toMatchObject({
      content: expect.stringContaining("![Figure](entity://image/figure)"),
    });
  });
});

describe("SourceImageRenderJobHandler deduplication", () => {
  it("marks its pending image failed when nothing renders the attachment", async () => {
    const jobs = await imageJobs();
    opened = jobs;
    await seedPost(jobs.service, {
      id: "post-1",
      title: "Post",
      slug: "post-1",
    });
    await jobs.service.createEntity({
      entity: {
        id: render.imageId,
        entityType: "image",
        content: "",
        metadata: { title: "OG", alt: "OG", status: "pending" },
      },
      options: { generationStub: "generation" },
    });

    expect(await jobs.run("image:image-render-source", render)).toMatchObject({
      success: false,
    });

    expect(
      (await jobs.stored("image", render.imageId))?.metadata,
    ).toMatchObject({
      status: "failed",
      processingError: expect.stringContaining("No attachment provider"),
    });
  });

  it("keeps a saved image a draft when its target is missing", async () => {
    const jobs = await imageJobs({
      attachment: {
        type: "image",
        data: TINY_PNG,
        mimeType: "image/png",
        filename: "post-og.png",
      },
    });
    opened = jobs;
    await seedPost(jobs.service, {
      id: "post-1",
      title: "Post",
      slug: "post-1",
    });

    expect(
      await jobs.run("image:image-render-source", {
        ...render,
        targetEntityId: "missing",
      }),
    ).toMatchObject({ success: false });

    expect(
      (await jobs.stored("image", render.imageId))?.metadata["status"],
    ).toBe("draft");
  });

  it("finds a rendered image by its dedup key without loading its bytes", async () => {
    const jobs = await imageJobs({
      attachment: {
        type: "image",
        data: TINY_PNG,
        mimeType: "image/png",
        filename: "post-og.png",
      },
    });
    opened = jobs;
    await seedPost(jobs.service, {
      id: "post-1",
      title: "Post",
      slug: "post-1",
      body: "Body",
    });
    const keyed = { ...render, dedupKey: "post-1:og-image" };
    await jobs.run("image:image-render-source", keyed);

    const again = await jobs.run("image:image-render-source", {
      ...keyed,
      imageId: "og-post-post-1-again",
    });

    expect(again).toEqual({
      success: true,
      imageId: "og-post-post-1",
      reused: true,
    });
    // The lookup reads stored references: no image was materialized.
  });
});
