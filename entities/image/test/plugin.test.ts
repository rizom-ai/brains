import { rm } from "node:fs/promises";
import { createTempDir } from "@brains/test-utils";
import { join } from "node:path";
import { describe, it, expect, beforeEach, afterEach, spyOn } from "bun:test";
import { imagePlugin, type ImageEntityPlugin } from "./image-plugin";
import {
  imageDescribeJobContract,
  imageGenerateJobContract,
  imageRenderSourceJobContract,
} from "@brains/contracts";
import { createPluginHarness } from "@brains/plugins/test";
import type { JobHandler } from "@brains/plugins";
import { CallbackProgressReporter } from "@brains/utils/progress";
import { computeAssetDigest, createAssetRef } from "@brains/plugins";
import { IMAGE_ASSET_MAX_BYTES } from "@brains/image";

describe("ImagePlugin", () => {
  let harness: ReturnType<typeof createPluginHarness>;
  let plugin: ImageEntityPlugin;
  let enqueuedJobs: Array<{ type: string; data: unknown; options?: unknown }>;
  let registeredHandlers: Map<string, JobHandler>;
  let capabilities: Awaited<ReturnType<typeof harness.installPlugin>>;

  beforeEach(async () => {
    enqueuedJobs = [];
    registeredHandlers = new Map();
    harness = createPluginHarness({
      dataDir: await createTempDir("test-image-"),
    });
    const shell = harness.getMockShell();
    const jobQueue = shell.getJobQueueService();
    shell.getJobQueueService = (): typeof jobQueue => ({
      ...jobQueue,
      enqueue: async (request): Promise<string> => {
        enqueuedJobs.push(request);
        return "queued-image-job";
      },
      registerHandler: (type, handler): void => {
        registeredHandlers.set(type, handler);
      },
      getHandler: (type) => registeredHandlers.get(type),
    });
    plugin = imagePlugin();
    capabilities = await harness.installPlugin(plugin);
  });

  afterEach(async () => {
    await harness.reset();
  });

  it("should register as entity plugin", () => {
    expect(plugin.id).toBe("image");
    expect(plugin.type).toBe("entity");
  });

  it("should register image entity type", () => {
    expect(harness.getEntityService().getEntityTypes()).toContain("image");
    expect(harness.getEntityRegistry().getEntityTypeConfig("image")).toEqual(
      expect.objectContaining({
        binaryStorage: "asset",
        fullTextSearchable: false,
      }),
    );
  });

  it("should return zero tools", () => {
    // A type has one registration, so the plugin installed once is the one read.
    expect(capabilities.tools).toHaveLength(0);
  });

  it("should register a create interceptor for image", () => {
    const interceptor = harness
      .getEntityRegistry()
      .getCreateInterceptor("image");
    expect(interceptor).toBeDefined();
  });

  it("registers each image job once, under its contract", () => {
    expect([...registeredHandlers.keys()].sort()).toEqual(
      [
        imageDescribeJobContract.type,
        imageGenerateJobContract.type,
        imageRenderSourceJobContract.type,
        "image:upload-promote",
      ].sort(),
    );
  });

  it("should register an image upload-save handler", () => {
    const registration = harness
      .getEntityRegistry()
      .getUploadSaveHandler("image/png");
    expect(registration?.entityType).toBe("image");
  });

  it("accepts uploads only of the raster types assets store", () => {
    const registry = harness.getEntityRegistry();
    for (const mediaType of [
      "image/png",
      "image/jpeg",
      "image/gif",
      "image/webp",
    ]) {
      expect(registry.getUploadSaveHandler(mediaType)?.entityType).toBe(
        "image",
      );
    }
    for (const mediaType of ["image/svg+xml", "image/avif", "image/bmp"]) {
      expect(registry.getUploadSaveHandler(mediaType)).toBeUndefined();
    }
  });

  async function runQueuedUploadPromotion(): Promise<void> {
    const handler = registeredHandlers.get("image:upload-promote");
    if (!handler) throw new Error("image:upload-promote handler missing");
    const job = enqueuedJobs[0];
    if (!job) throw new Error("upload promotion job not queued");
    const reporter = CallbackProgressReporter.from(async () => {});
    if (!reporter) throw new Error("progress reporter not created");
    await handler.process(
      job.data,
      "queued-image-job",
      reporter,
      new AbortController().signal,
    );
  }

  it("queues uploaded image promotion into a durable image entity", async () => {
    const store = harness
      .getMockShell()
      .getRuntimeUploadRegistry()
      .scoped({
        namespace: "upload",
        refKind: "upload",
        routePath: "/api/chat/uploads",
        createId: () => "upload-00000000-0000-4000-8000-000000000201",
      });
    const pngBytes = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
      "base64",
    );
    const record = await store.save({
      filename: "robot.png",
      mediaType: "image/png",
      content: pngBytes,
    });
    const createSpy = spyOn(harness.getEntityService(), "createEntity");
    const registration = harness
      .getEntityRegistry()
      .getUploadSaveHandler("image/png");
    if (!registration) throw new Error("Expected image upload handler");

    const result = await registration.handler(
      {
        title: "Robot",
        visibility: "shared",
        upload: { kind: "upload", id: record.ref.id },
      },
      {
        interfaceType: "web-chat",
        actor: { kind: "user", userId: "operator" },
      },
    );

    expect(result).toEqual({
      success: true,
      data: {
        entityId: "robot",
        status: "generating",
        jobId: "queued-image-job",
        attachment: {
          mediaType: "image/png",
          url: "/api/chat/attachments/image?id=robot",
          downloadUrl: "/api/chat/attachments/image?id=robot&download=1",
          filename: "robot.png",
          source: {
            entityType: "image",
            entityId: "robot",
            attachmentType: "uploaded",
          },
        },
      },
    });
    expect(enqueuedJobs[0]).toMatchObject({
      type: "image:upload-promote",
      data: { uploadId: record.ref.id, title: "Robot" },
      options: {
        source: "image",
        metadata: {
          operationType: "content_operations",
          interfaceType: "web-chat",
          requestedByActor: { kind: "user", userId: "operator" },
          requestedByUserId: "operator",
          requestedByInterface: "web-chat",
        },
      },
    });
    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        options: {
          deduplicateId: true,
          eventContext: {
            actor: { kind: "user", userId: "operator" },
            interfaceType: "web-chat",
          },
          generationStub: "upload",
        },
      }),
    );

    let entity = await harness.getEntityService().getEntity({
      entityType: "image",
      id: "robot",
      visibilityScope: "shared",
    });
    expect(entity?.metadata).toMatchObject({
      title: "Robot",
      alt: "Robot",
      status: "pending",
      sourceUploadId: record.ref.id,
      sourceFilename: "robot.png",
      sourceMediaType: "image/png",
      attachmentType: "uploaded",
    });
    // A pending image holds no payload and claims no format or size.
    expect(entity?.content).toBe("");
    expect(entity?.metadata).not.toHaveProperty("format");
    expect(entity?.metadata).not.toHaveProperty("width");
    expect(entity?.visibility).toBe("shared");

    await runQueuedUploadPromotion();

    entity = await harness.getEntityService().getEntity({
      entityType: "image",
      id: "robot",
      visibilityScope: "shared",
    });
    const ref = createAssetRef(computeAssetDigest(pngBytes));
    expect(entity?.content).toBe(ref);
    expect(
      Buffer.from(await harness.getEntityService().readAsset(ref)),
    ).toEqual(pngBytes);
    expect(entity?.metadata).toMatchObject({
      title: "Robot",
      alt: "Robot",
      format: "png",
      mediaType: "image/png",
      sizeBytes: pngBytes.byteLength,
      width: 1,
      height: 1,
      status: "draft",
      sourceUploadId: record.ref.id,
      sourceFilename: "robot.png",
      sourceMediaType: "image/png",
      attachmentType: "uploaded",
    });
    expect(entity?.visibility).toBe("shared");
  });

  it.each([
    [{ targetEntityType: "note", targetEntityId: "tea" }, "tea"],
    [{ targetEntityType: "note" }, undefined],
  ])(
    "says which entry an image was uploaded into, pending and with its bytes",
    async (target, sourceEntityId) => {
      const store = harness
        .getMockShell()
        .getRuntimeUploadRegistry()
        .scoped({
          namespace: "upload",
          refKind: "upload",
          routePath: "/studio/api/upload",
          createId: () => "upload-00000000-0000-4000-8000-000000000209",
        });
      const record = await store.save({
        filename: "scan.png",
        mediaType: "image/png",
        content: Buffer.from(
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
          "base64",
        ),
      });
      await harness
        .getEntityRegistry()
        .getUploadSaveHandler("image/png")
        ?.handler(
          { upload: { kind: "upload", id: record.ref.id }, ...target },
          {
            interfaceType: "studio",
            actor: { kind: "user", userId: "operator" },
          },
        );
      const said = async (): Promise<unknown[]> => {
        const image = await harness
          .getEntityService()
          .getEntity({ entityType: "image", id: "scan" });
        return [
          image?.metadata["status"],
          image?.metadata["sourceEntityType"],
          image?.metadata["sourceEntityId"],
        ];
      };
      expect(await said()).toEqual(["pending", "note", sourceEntityId]);
      await runQueuedUploadPromotion();
      expect(await said()).toEqual(["draft", "note", sourceEntityId]);
    },
  );

  it("does not recreate a deleted placeholder or fill a replacement with private bytes", async () => {
    const store = harness
      .getMockShell()
      .getRuntimeUploadRegistry()
      .scoped({
        namespace: "upload",
        refKind: "upload",
        routePath: "/studio/api/upload",
        createId: () => "upload-00000000-0000-4000-8000-000000000208",
      });
    const record = await store.save({
      filename: "private.png",
      mediaType: "image/png",
      content: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
        "base64",
      ),
    });
    const registration = harness
      .getEntityRegistry()
      .getUploadSaveHandler("image/png");
    if (!registration) throw new Error("Missing image handler");
    await registration.handler(
      {
        visibility: "restricted",
        upload: { kind: "upload", id: record.ref.id },
      },
      { interfaceType: "studio", actor: { kind: "user", userId: "operator" } },
    );
    const service = harness.getEntityService();
    const address = { entityType: "image", id: "private" };
    const read = (): ReturnType<typeof service.getEntity> =>
      service.getEntity({ ...address, visibilityScope: "restricted" });
    const pending = await read();
    if (!pending) throw new Error("Missing private placeholder");
    expect(pending.visibility).toBe("restricted");
    await service.deleteEntity(address);
    await runQueuedUploadPromotion();
    expect(await read()).toBeNull();
    await service.createEntity({
      entity: { ...pending, visibility: "public" },
    });
    await runQueuedUploadPromotion();
    expect(await read()).toMatchObject({
      visibility: "public",
      content: "",
      metadata: { status: "pending" },
    });
    await service.updateEntity({
      entity: {
        ...pending,
        metadata: { ...pending.metadata, sourceUploadId: "other-upload" },
      },
    });
    await runQueuedUploadPromotion();
    expect(await read()).toMatchObject({
      visibility: "restricted",
      content: "",
      metadata: { sourceUploadId: "other-upload", status: "pending" },
    });
  });

  it("marks a pending uploaded image failed when promotion processing fails", async () => {
    const store = harness
      .getMockShell()
      .getRuntimeUploadRegistry()
      .scoped({
        namespace: "upload",
        refKind: "upload",
        routePath: "/api/chat/uploads",
        createId: () => "upload-00000000-0000-4000-8000-000000000203",
      });
    const record = await store.save({
      filename: "broken.png",
      mediaType: "image/png",
      content: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
        "base64",
      ),
    });
    const interceptor = harness
      .getEntityRegistry()
      .getCreateInterceptor("image");
    if (!interceptor) throw new Error("Expected image create interceptor");

    await interceptor(
      {
        entityType: "image",
        title: "Broken",
        from: { kind: "upload", id: record.ref.id },
      },
      {
        interfaceType: "web-chat",
        actor: { kind: "user", userId: "operator" },
      },
    );
    await rm(join(store.getUploadDir(record.ref.id), "content"));

    const handler = registeredHandlers.get("image:upload-promote");
    if (!handler) throw new Error("image:upload-promote handler missing");
    const job = enqueuedJobs[0];
    if (!job) throw new Error("upload promotion job not queued");
    const reporter = CallbackProgressReporter.from(async () => {});
    if (!reporter) throw new Error("progress reporter not created");

    const result = await handler.process(
      job.data,
      "queued-image-job",
      reporter,
      new AbortController().signal,
    );

    expect(result).toMatchObject({ success: false });
    const entity = await harness.getEntityService().getEntity({
      entityType: "image",
      id: "broken",
    });
    expect(entity?.metadata).toMatchObject({
      status: "failed",
      processingError: expect.stringContaining("Upload not found"),
    });
  });

  it("fails promotion of an upload above the image asset limit", async () => {
    const store = harness
      .getMockShell()
      .getRuntimeUploadRegistry()
      .scoped({
        namespace: "upload",
        refKind: "upload",
        routePath: "/api/chat/uploads",
        createId: () => "upload-00000000-0000-4000-8000-000000000204",
      });
    const oversized = Buffer.alloc(IMAGE_ASSET_MAX_BYTES + 1);
    Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJ", "base64").copy(
      oversized,
    );
    const record = await store.save({
      filename: "huge.png",
      mediaType: "image/png",
      content: oversized,
    });
    const interceptor = harness
      .getEntityRegistry()
      .getCreateInterceptor("image");
    if (!interceptor) throw new Error("Expected image create interceptor");
    await interceptor(
      {
        entityType: "image",
        title: "Huge",
        from: { kind: "upload", id: record.ref.id },
      },
      {
        interfaceType: "web-chat",
        actor: { kind: "user", userId: "operator" },
      },
    );

    await runQueuedUploadPromotion();

    const entity = await harness.getEntityService().getEntity({
      entityType: "image",
      id: "huge",
    });
    expect(entity?.metadata).toMatchObject({
      status: "failed",
      processingError: expect.stringContaining(
        `Asset exceeds ${IMAGE_ASSET_MAX_BYTES}-byte limit`,
      ),
    });
  });

  it("should reject non-image upload promotion to image", async () => {
    const store = harness
      .getMockShell()
      .getRuntimeUploadRegistry()
      .scoped({
        namespace: "upload",
        refKind: "upload",
        routePath: "/api/chat/uploads",
        createId: () => "upload-00000000-0000-4000-8000-000000000202",
      });
    const record = await store.save({
      filename: "brief.pdf",
      mediaType: "application/pdf",
      content: Buffer.from("%PDF-1.4\n%EOF\n"),
    });
    const interceptor = harness
      .getEntityRegistry()
      .getCreateInterceptor("image");
    if (!interceptor) throw new Error("Expected image create interceptor");

    const result = await interceptor(
      {
        entityType: "image",
        from: { kind: "upload", id: record.ref.id },
      },
      {
        interfaceType: "web-chat",
        actor: { kind: "user", userId: "operator" },
      },
    );

    expect(result).toEqual({
      kind: "handled",
      result: {
        success: false,
        error: "Only image uploads can be promoted to image entities",
      },
    });
    expect(enqueuedJobs).toHaveLength(0);
  });

  it("should enqueue prompt-based image generation via interceptor", async () => {
    const interceptor = harness
      .getEntityRegistry()
      .getCreateInterceptor("image");
    if (!interceptor) throw new Error("Expected image create interceptor");

    const result = await interceptor(
      {
        entityType: "image",
        title: "Abstract cover",
        prompt: "Generate an abstract image",
      },
      {
        interfaceType: "test",
        actor: { kind: "user", userId: "test-user" },
      },
    );

    expect(result).toEqual({
      kind: "handled",
      result: {
        success: true,
        data: {
          entityId: "abstract-cover",
          status: "generating",
          jobId: "queued-image-job",
          attachment: {
            mediaType: "image/png",
            url: "/api/chat/attachments/image?id=abstract-cover",
            downloadUrl:
              "/api/chat/attachments/image?id=abstract-cover&download=1",
            filename: "abstract-cover.png",
            source: {
              entityType: "image",
              entityId: "abstract-cover",
              attachmentType: "generated",
            },
          },
        },
      },
    });
    expect(enqueuedJobs).toHaveLength(1);
    expect(enqueuedJobs[0]).toMatchObject({
      type: "image:image-generate",
      data: {
        prompt: "Generate an abstract image",
        title: "Abstract cover",
      },
    });
  });

  it("should treat empty target fields as standalone image generation", async () => {
    const interceptor = harness
      .getEntityRegistry()
      .getCreateInterceptor("image");
    if (!interceptor) throw new Error("Expected image create interceptor");

    const result = await interceptor(
      {
        entityType: "image",
        title: "Robot",
        prompt: "Can you generate an image of a robot for me?",
        content: "",
        targetEntityType: "",
        targetEntityId: "",
      },
      {
        interfaceType: "test",
        actor: { kind: "user", userId: "test-user" },
      },
    );

    expect(result.kind).toBe("handled");
    expect(enqueuedJobs).toHaveLength(1);
    expect(enqueuedJobs[0]).toMatchObject({
      type: "image:image-generate",
      data: {
        prompt: "Can you generate an image of a robot for me?",
        title: "Robot",
      },
    });
    expect(enqueuedJobs[0]?.data).not.toMatchObject({
      targetEntityType: expect.any(String),
    });
    expect(enqueuedJobs[0]?.data).not.toMatchObject({
      targetEntityId: expect.any(String),
    });
    expect(enqueuedJobs[0]?.data).not.toMatchObject({
      entityContent: expect.any(String),
    });
  });

  it("should treat image target fields as standalone image generation", async () => {
    const interceptor = harness
      .getEntityRegistry()
      .getCreateInterceptor("image");
    if (!interceptor) throw new Error("Expected image create interceptor");

    const result = await interceptor(
      {
        entityType: "image",
        prompt: "Can you generate an image of a robot for me?",
        targetEntityType: "image",
        targetEntityId: "robot",
      },
      {
        interfaceType: "test",
        actor: { kind: "user", userId: "test-user" },
      },
    );

    expect(result.kind).toBe("handled");
    expect(enqueuedJobs).toHaveLength(1);
    expect(enqueuedJobs[0]?.data).toMatchObject({
      prompt: "Can you generate an image of a robot for me?",
      title: "robot",
    });
    expect(enqueuedJobs[0]?.data).not.toMatchObject({
      targetEntityType: expect.any(String),
    });
    expect(enqueuedJobs[0]?.data).not.toMatchObject({
      targetEntityId: expect.any(String),
    });
    expect(enqueuedJobs[0]?.data).not.toMatchObject({
      entityContent: expect.any(String),
    });
  });

  it("should not enqueue generated image data for prompt distillation", async () => {
    harness.addEntities([
      {
        id: "pretty-robot",
        entityType: "image",
        content: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB",
        metadata: { title: "Pretty Robot" },
      },
    ]);

    const interceptor = harness
      .getEntityRegistry()
      .getCreateInterceptor("image");
    if (!interceptor) throw new Error("Expected image create interceptor");

    const result = await interceptor(
      {
        entityType: "image",
        title: "pretty robot",
        prompt:
          "A pretty robot, elegant and friendly, polished metallic design",
        targetEntityType: "image",
        targetEntityId: "pretty-robot",
      },
      {
        interfaceType: "test",
        actor: { kind: "user", userId: "test-user" },
      },
    );

    expect(result.kind).toBe("handled");
    expect(enqueuedJobs).toHaveLength(1);
    expect(enqueuedJobs[0]?.data).toMatchObject({
      prompt: "A pretty robot, elegant and friendly, polished metallic design",
      title: "pretty robot",
    });
    expect(enqueuedJobs[0]?.data).not.toMatchObject({
      targetEntityType: expect.any(String),
    });
    expect(enqueuedJobs[0]?.data).not.toMatchObject({
      targetEntityId: expect.any(String),
    });
    expect(enqueuedJobs[0]?.data).not.toMatchObject({
      entityContent: expect.any(String),
    });
  });

  it("does not sniff 'OG' from the prompt — a prompt with a target generates a cover image", async () => {
    // OG rendering is reachable only via the explicit `from: { attachmentType:
    // "og-image" }` path (see next test). A prompt that happens to mention "OG"
    // must NOT be special-cased into OG rendering; it is a normal cover request.
    harness.addEntities([
      {
        id: "my-blog-post",
        entityType: "post",
        content: "---\ntitle: My Blog Post\nslug: my-blog-post\n---\nContent",
        metadata: { title: "My Blog Post", slug: "my-blog-post" },
      },
    ]);

    const interceptor = harness
      .getEntityRegistry()
      .getCreateInterceptor("image");
    if (!interceptor) throw new Error("Expected image create interceptor");

    const result = await interceptor(
      {
        entityType: "image",
        prompt: "Generate an OG image for this post",
        targetEntityType: "post",
        targetEntityId: "My Blog Post",
      },
      {
        interfaceType: "test",
        actor: { kind: "user", userId: "test-user" },
      },
    );

    if (result.kind !== "handled") throw new Error("Expected handled result");
    if (!result.result.success) throw new Error(result.result.error);
    expect(result.result.data).toMatchObject({
      entityId: "cover-my-blog-post",
      status: "generating",
      jobId: "queued-image-job",
      attachment: {
        mediaType: "image/png",
        url: "/api/chat/attachments/image?id=cover-my-blog-post",
        source: {
          entityType: "image",
          entityId: "cover-my-blog-post",
          attachmentType: "generated",
        },
      },
    });
    expect(enqueuedJobs).toHaveLength(1);
    expect(enqueuedJobs[0]).toMatchObject({
      type: "image:image-generate",
      data: {
        prompt: "Generate an OG image for this post",
        targetEntityType: "post",
        targetEntityId: "my-blog-post",
      },
    });
  });

  it("should enqueue source-rendered image generation from explicit source", async () => {
    harness.addEntities([
      {
        id: "my-blog-post",
        entityType: "post",
        content: "---\ntitle: My Blog Post\nslug: my-blog-post\n---\nContent",
        metadata: { title: "My Blog Post", slug: "my-blog-post" },
      },
    ]);

    const interceptor = harness
      .getEntityRegistry()
      .getCreateInterceptor("image");
    if (!interceptor) throw new Error("Expected image create interceptor");

    const result = await interceptor(
      {
        entityType: "image",
        from: {
          kind: "entity-attachment",
          sourceEntityType: "post",
          sourceEntityId: "my-blog-post",
          attachmentType: "og-image",
        },
        targetEntityType: "post",
        targetEntityId: "my-blog-post",
      },
      {
        interfaceType: "test",
        actor: { kind: "user", userId: "test-user" },
      },
    );

    if (result.kind !== "handled") throw new Error("Expected handled result");
    if (!result.result.success) throw new Error(result.result.error);
    expect(result.result.data.entityId).toBe("og-post-my-blog-post");
    expect(enqueuedJobs[0]).toMatchObject({
      type: "image:image-render-source",
      data: {
        sourceEntityType: "post",
        sourceEntityId: "my-blog-post",
        attachmentType: "og-image",
        imageId: "og-post-my-blog-post",
      },
    });
  });

  it("should enqueue targeted cover image generation with canonical target id", async () => {
    harness.addEntities([
      {
        id: "my-blog-post",
        entityType: "post",
        content: "---\ntitle: My Blog Post\nslug: my-blog-post\n---\nContent",
        metadata: { title: "My Blog Post", slug: "my-blog-post" },
      },
    ]);

    const interceptor = harness
      .getEntityRegistry()
      .getCreateInterceptor("image");
    if (!interceptor) throw new Error("Expected image create interceptor");

    const result = await interceptor(
      {
        entityType: "image",
        prompt: "Generate a cover image",
        targetEntityType: "post",
        targetEntityId: "My Blog Post",
      },
      {
        interfaceType: "test",
        actor: { kind: "user", userId: "test-user" },
      },
    );

    expect(result).toEqual({
      kind: "handled",
      result: {
        success: true,
        data: {
          entityId: "cover-my-blog-post",
          status: "generating",
          jobId: "queued-image-job",
          attachment: {
            mediaType: "image/png",
            url: "/api/chat/attachments/image?id=cover-my-blog-post",
            downloadUrl:
              "/api/chat/attachments/image?id=cover-my-blog-post&download=1",
            filename: "cover-my-blog-post.png",
            source: {
              entityType: "image",
              entityId: "cover-my-blog-post",
              attachmentType: "generated",
            },
          },
        },
      },
    });
    expect(enqueuedJobs).toHaveLength(1);
    expect(enqueuedJobs[0]).toMatchObject({
      type: "image:image-generate",
      data: {
        prompt: "Generate a cover image",
        targetEntityType: "post",
        targetEntityId: "my-blog-post",
        entityTitle: "My Blog Post",
      },
    });
  });

  it("should treat non-image content as an image generation prompt for targeted cover requests", async () => {
    harness.addEntities([
      {
        id: "my-blog-post",
        entityType: "post",
        content: "---\ntitle: My Blog Post\nslug: my-blog-post\n---\nContent",
        metadata: { title: "My Blog Post", slug: "my-blog-post" },
      },
    ]);

    const interceptor = harness
      .getEntityRegistry()
      .getCreateInterceptor("image");
    if (!interceptor) throw new Error("Expected image create interceptor");

    const result = await interceptor(
      {
        entityType: "image",
        content: "Generate a cover image",
        targetEntityType: "post",
        targetEntityId: "My Blog Post",
      },
      {
        interfaceType: "test",
        actor: { kind: "user", userId: "test-user" },
      },
    );

    expect(result.kind).toBe("handled");
    expect(enqueuedJobs[0]?.data).toMatchObject({
      prompt: "Generate a cover image",
      targetEntityType: "post",
      targetEntityId: "my-blog-post",
    });
  });

  it("should return sync error when image target is missing", async () => {
    const interceptor = harness
      .getEntityRegistry()
      .getCreateInterceptor("image");
    if (!interceptor) throw new Error("Expected image create interceptor");

    const result = await interceptor(
      {
        entityType: "image",
        prompt: "Generate a cover image",
        targetEntityType: "post",
        targetEntityId: "missing-post",
      },
      {
        interfaceType: "test",
        actor: { kind: "user", userId: "test-user" },
      },
    );

    expect(result).toEqual({
      kind: "handled",
      result: {
        success: false,
        error: "Target entity not found: post/missing-post",
      },
    });
  });
});
