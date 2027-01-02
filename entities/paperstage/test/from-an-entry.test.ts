import { beforeEach, describe, expect, it } from "bun:test";
import { createTestEntity } from "@brains/entity-service/test";
import {
  instantiatePluginPackageDefinition,
  type ContentGenerationConfig,
} from "@brains/plugins";
import {
  createPluginHarness,
  isDeclaredEntityType,
} from "@brains/plugins/test";
import { createMockProgressReporter } from "@brains/test-utils";
import paperstagePackage from "../src";

describe("a paperstage made from another entry", () => {
  let harness: ReturnType<typeof createPluginHarness>;
  let configs: ContentGenerationConfig[];

  beforeEach(async () => {
    harness = createPluginHarness();
    const [plugin] = instantiatePluginPackageDefinition(
      paperstagePackage,
      {},
      { name: "@brains/paperstage", version: "0.0.0-test" },
      { pluginId: "paperstage" },
    );
    if (!isDeclaredEntityType(plugin)) {
      throw new Error("The paperstage package installs no entity plugin");
    }
    await harness.installPlugin(plugin);
    configs = [];
    harness.getMockShell().generateContent = async (
      config: ContentGenerationConfig,
    ): Promise<unknown> => {
      configs.push(config);
      return {
        title: "On slowness",
        description: "A talk about slowness.",
        content: "# On slowness\n\n## A craft\n\nNot a delay.",
      };
    };
    harness.getMockShell().addEntities([
      createTestEntity("note", {
        id: "on-slowness",
        content: "Slowness is a craft, not a delay.",
        metadata: { title: "On slowness" },
      }),
    ]);
  });

  /** As `system_generate` asks for it: the create route, then the job. */
  async function makeFrom(id: string): Promise<unknown> {
    const shell = harness.getMockShell();
    const route = harness
      .getEntityRegistry()
      .getCreateInterceptor("paperstage");
    if (!route) throw new Error("No paperstage create route");
    await route(
      {
        entityType: "paperstage",
        prompt: "Write a talk from my note",
        sourceEntityType: "note",
        sourceEntityId: id,
        sourceEntityIds: [id],
      },
      {
        interfaceType: "cli",
        userPermissionLevel: "admin",
        actor: { kind: "service", serviceId: "paperstage" },
      },
    );
    const jobs = shell.getJobQueueService();
    const [job] = await jobs.getRecentJobs(undefined, 1);
    const handler = jobs.getHandler("paperstage:generation");
    if (!job || !handler) throw new Error("No paperstage generation queued");
    return handler.process(
      handler.validateAndParse(JSON.parse(job.data)),
      job.id,
      createMockProgressReporter(),
      new AbortController().signal,
    );
  }

  it("is written from that entry's text", async () => {
    expect(await makeFrom("on-slowness")).toMatchObject({ success: true });
    expect(configs[0]?.prompt).toContain(
      "Write a talk from my note\n\nWrite the paperstage from this source material:\n\n## On slowness\n\nSlowness is a craft, not a delay.",
    );
  });

  it("fails when the entry is gone, before asking the AI", async () => {
    expect(await makeFrom("missing")).toMatchObject({
      success: false,
      error: "Source not found: note/missing",
    });
    expect(configs).toEqual([]);
  });
});
