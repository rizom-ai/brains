import { afterEach, describe, expect, it } from "bun:test";
import { spyOnEntityGet } from "@brains/entity-service/test";
import { createMockLogger } from "@brains/test-utils";
import type { BaseEntity } from "@brains/plugins";
import {
  createPluginHarness,
  type PluginTestHarness,
} from "@brains/plugins/test";
import type { PublishCompletedPayload } from "@brains/contracts";
import {
  createButtondownPlugin,
  createNewsletterEntityPlugin,
} from "./newsletter-plugins";

/**
 * With `autoSendOnPublish`, a post that is published for the first time gets
 * a newsletter in the publishing queue. The publish pipeline sends it from
 * there, so nothing here may reach the provider.
 */
describe("the newsletter of a published post", () => {
  const harnesses: PluginTestHarness[] = [];
  afterEach(async () => {
    for (const harness of harnesses.splice(0)) await harness.reset();
  });

  interface Installed {
    harness: PluginTestHarness;
    logger: ReturnType<typeof createMockLogger>;
    publish: (
      entityId: string,
      more?: Partial<PublishCompletedPayload>,
    ) => Promise<void>;
    newsletters: () => Promise<BaseEntity[]>;
  }

  async function installed(): Promise<Installed> {
    const logger = createMockLogger();
    const harness = createPluginHarness({ logger });
    harnesses.push(harness);
    await harness.installPlugin(createNewsletterEntityPlugin());
    await harness.installPlugin(
      createButtondownPlugin(
        { apiKey: "test-key", autoSendOnPublish: true },
        {
          fetch: () => {
            throw new Error("The provider was called beside the pipeline");
          },
        },
      ),
    );
    addPost(harness, "City Notes");
    return {
      harness,
      logger,
      publish: async (entityId, more = {}): Promise<void> => {
        await harness.sendMessage(
          "publish:completed",
          {
            entityType: "post",
            entityId,
            result: { id: "internal" },
            ...more,
          },
          "content-pipeline",
          true,
        );
      },
      newsletters: async () =>
        harness.getEntityService().listEntities({
          entityType: "newsletter",
          options: { filter: { visibilityScope: "restricted" } },
        }),
    };
  }

  function addPost(
    harness: PluginTestHarness,
    id: string,
    visibility: "public" | "shared" = "public",
  ): void {
    harness.addEntities([
      {
        id,
        entityType: "post",
        content: "## City\n\nThe **city** at dusk.",
        visibility,
        metadata: { title: id, slug: "city-notes", status: "published" },
      },
    ]);
  }

  it("waits in the publishing queue, as an issue of its own", async () => {
    const { publish, newsletters } = await installed();

    await publish("City Notes");

    expect(await newsletters()).toMatchObject([
      {
        id: expect.stringMatching(/^city-notes-[0-9a-f]{8}$/),
        content: "## City\n\nThe **city** at dusk.",
        visibility: "public",
        metadata: {
          subject: "City Notes",
          status: "queued",
          entityIds: ["City Notes"],
          sourceEntityType: "post",
        },
      },
    ]);
  });

  it("shows the post's pictures as the post does, without their bytes", async () => {
    const { harness, publish, newsletters } = await installed();
    const post = {
      entityType: "post",
      content: "![The city](entity://image/city)",
      visibility: "public" as const,
      metadata: { title: "Dusk", slug: "dusk", status: "published" },
    };
    harness.addEntities([{ ...post, id: "Dusk" }]);
    // An ordinary read of a real store puts the picture's bytes in the text.
    const service = harness.getEntityService();
    const stored = await service.getEntity({ entityType: "post", id: "Dusk" });
    spyOnEntityGet(service).mockImplementation(async ({ entityType }) =>
      stored && entityType === "post"
        ? { ...stored, content: "![The city](data:image/png;base64,AAAA)" }
        : null,
    );

    await publish("Dusk");

    expect(await newsletters()).toMatchObject([{ content: post.content }]);
  });

  it("is written once when its post is announced twice at the same time", async () => {
    const { publish, newsletters, logger } = await installed();

    await Promise.all([publish("City Notes"), publish("City Notes")]);

    expect(await newsletters()).toHaveLength(1);
    expect(logger.error).not.toHaveBeenCalled();
  });

  it.each(["draft", "published", "failed", "unconfirmed"])(
    "is left alone when it is %s and its post is published again",
    async (status) => {
      const { harness, publish, newsletters } = await installed();
      await publish("City Notes");
      const [first] = await newsletters();
      if (!first) throw new Error("No newsletter");
      const stands = { ...first.metadata, status };
      await harness
        .getEntityService()
        .updateEntity({ entity: { ...first, metadata: stands } });

      await publish("City Notes");

      expect(await newsletters()).toMatchObject([
        { id: first.id, metadata: stands },
      ]);
    },
  );

  it("is not written for a post that was published before", async () => {
    const { publish, newsletters } = await installed();

    await publish("City Notes", { republished: true });

    expect(await newsletters()).toEqual([]);
  });

  it("is each post's own, when two have the same slug", async () => {
    const { harness, publish, newsletters } = await installed();
    addPost(harness, "City Notes!");

    await publish("City Notes");
    await publish("City Notes!");

    expect(
      (await newsletters()).map(({ metadata }) => metadata["subject"]).sort(),
    ).toEqual(["City Notes", "City Notes!"]);
  });

  it("is for posts alone", async () => {
    const { publish, newsletters, logger } = await installed();

    await publish("City Notes", { entityType: "deck" });

    expect(await newsletters()).toEqual([]);
    expect(logger.error).not.toHaveBeenCalled();
  });

  it.each([
    ["is gone", "missing-post"],
    ["is not public", "private-post"],
  ])(
    "is not written for a post that %s, and the log says so",
    async (_what, id) => {
      const { harness, publish, newsletters, logger } = await installed();
      addPost(harness, "private-post", "shared");

      await publish(id);

      expect(await newsletters()).toEqual([]);
      expect(logger.error).toHaveBeenCalledWith(
        "Newsletter auto-send failed",
        expect.objectContaining({
          entityId: id,
          error: `Post ${id} not found`,
        }),
      );
    },
  );

  it("refuses a publish event without its entity instead of looking up undefined", async () => {
    const { harness } = await installed();

    const response = await harness
      .getMockShell()
      .getMessageBus()
      .send({
        type: "publish:completed",
        payload: { entityType: "post", result: { id: "remote" } },
        sender: "test",
      });

    expect(response).toEqual({
      success: false,
      error: "Invalid publish:completed payload",
    });
  });
});
