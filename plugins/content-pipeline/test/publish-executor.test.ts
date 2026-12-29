import { describe, expect, it, mock } from "bun:test";
import { z } from "@brains/utils/zod";
import {
  baseEntitySchema,
  createMockShell,
  createServicePluginContext,
  createTestEntityAdapter,
} from "@brains/plugins/test";
import { ProviderRegistry } from "../src/provider-registry";
import { PublishExecutor } from "../src/publish-executor";

describe("PublishExecutor", () => {
  it("stores configured provider result ID field", async () => {
    const shell = createMockShell();
    shell
      .getEntityRegistry()
      .registerEntityType(
        "social-post",
        baseEntitySchema.partial().passthrough(),
        createTestEntityAdapter("social-post"),
      );
    const context = createServicePluginContext(shell, "content-pipeline");
    const providerRegistry = ProviderRegistry.createFresh();
    providerRegistry.register(
      "social-post",
      {
        name: "linkedin",
        publish: mock(async () => ({ id: "urn:li:share:123" })),
      },
      { publishResultIdField: "platformPostId" },
    );
    await context.entityService.createEntity({
      entity: {
        id: "post-1",
        entityType: "social-post",
        visibility: "public",
        content: `---
title: Test Post
status: draft
platform: linkedin
---
Body`,
        metadata: { status: "draft", platform: "linkedin" },
      },
    });
    const executor = new PublishExecutor({ context, providerRegistry });

    const result = await executor.publish({
      entityType: "social-post",
      id: "post-1",
    });

    expect("error" in result).toBe(false);
    const updated = await context.entityService.getEntity({
      entityType: "social-post",
      id: "post-1",
    });
    expect(updated?.metadata["platformId"]).toBe("urn:li:share:123");
    expect(updated?.metadata["platformPostId"]).toBe("urn:li:share:123");
    expect(updated?.content).toContain("platformPostId: 'urn:li:share:123'");
  });

  it("publishes nothing written from another brain's content until its owner clears it", async () => {
    const context = createServicePluginContext(createMockShell(), "test");
    const publish = mock(async () => ({ id: "sent" }));
    const providerRegistry = ProviderRegistry.createFresh();
    providerRegistry.register("post", { name: "mock-provider", publish });
    const entity = {
      id: "post-1",
      entityType: "post",
      visibility: "public" as const,
      content: "---\ntitle: Test Post\nstatus: draft\n---\nBody",
      metadata: { status: "draft", slug: "post-1" },
    };
    await context.entityService.createEntity({
      entity: { ...entity, fromBrains: ["third.example"] },
    });
    const executor = new PublishExecutor({ context, providerRegistry });

    expect(
      await executor.publish({ entityType: "post", id: "post-1" }),
    ).toEqual({
      error: expect.stringContaining("third.example shared with this brain"),
    });
    expect(publish).not.toHaveBeenCalled();
  });

  it("preserves an existing publishedAt when republishing a draft", async () => {
    const shell = createMockShell();
    shell
      .getEntityRegistry()
      .registerEntityType("post", z.any(), createTestEntityAdapter("post"));
    const context = createServicePluginContext(shell, "content-pipeline");
    const providerRegistry = ProviderRegistry.createFresh();
    providerRegistry.register("post", {
      name: "internal",
      publish: mock(async () => ({ id: "post-1" })),
    });
    await context.entityService.createEntity({
      entity: {
        id: "post-1",
        entityType: "post",
        visibility: "public",
        content: `---
title: Test Post
status: draft
publishedAt: '2025-01-03T10:00:00.000Z'
---
Body`,
        metadata: {
          status: "draft",
          slug: "post-1",
          publishedAt: "2025-01-03T10:00:00.000Z",
        },
      },
    });
    const executor = new PublishExecutor({ context, providerRegistry });

    const result = await executor.publish({ entityType: "post", id: "post-1" });

    expect("error" in result).toBe(false);
    const updated = await context.entityService.getEntity({
      entityType: "post",
      id: "post-1",
    });
    expect(updated?.metadata["publishedAt"]).toBe("2025-01-03T10:00:00.000Z");
    expect(updated?.content).toContain(
      "publishedAt: '2025-01-03T10:00:00.000Z'",
    );
  });

  it("runs publish asset preflight after publish state is updated", async () => {
    const shell = createMockShell();
    shell
      .getEntityRegistry()
      .registerEntityType(
        "post",
        baseEntitySchema.partial().passthrough(),
        createTestEntityAdapter("post"),
      );
    const context = createServicePluginContext(shell, "content-pipeline");
    const providerRegistry = ProviderRegistry.createFresh();
    providerRegistry.register("post", {
      name: "internal",
      publish: mock(async () => ({ id: "post-1" })),
    });
    await context.entityService.createEntity({
      entity: {
        id: "post-1",
        entityType: "post",
        visibility: "public",
        content: `---
title: Test Post
status: draft
---
Body`,
        metadata: { status: "draft", slug: "post-1" },
      },
    });
    const ensureOrRetry = mock(async () => undefined);
    const executor = new PublishExecutor({
      context,
      providerRegistry,
      publishAssetPreflight: { ensureOrRetry },
    });

    const result = await executor.publish({ entityType: "post", id: "post-1" });

    expect("error" in result).toBe(false);
    expect(ensureOrRetry).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "post-1",
        metadata: expect.objectContaining({ status: "published" }),
        content: expect.stringContaining("status: published"),
      }),
    );
  });
});
