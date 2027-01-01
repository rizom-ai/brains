import { describe, expect, it } from "bun:test";
import {
  createMockShell,
  createServicePluginContext,
  recordStudioWorkspaces,
  baseEntitySchema,
} from "@brains/plugins/test";
import {
  BaseEntityAdapter,
  type BaseEntity,
  type StudioWorkspaceActor,
} from "@brains/plugins";
import { z } from "@brains/utils/zod";
import { ProviderRegistry } from "../src/provider-registry";
import { PublicationQueueService } from "../src/publication-queue-service";
import { PublishExecutor } from "../src/publish-executor";
import { QueueManager } from "../src/queue-manager";
import { RetryTracker } from "../src/retry-tracker";
import { registerStudioWorkspace } from "../src/lib/studio-workspace";
import { pipelineRuntime } from "./pipeline-runtime";

class PostAdapter extends BaseEntityAdapter<BaseEntity> {
  constructor() {
    super({
      entityType: "post",
      purpose: "A post someone writes.",
      schema: baseEntitySchema,
      frontmatterSchema: z.object({}),
    });
  }

  public fromMarkdown(markdown: string): Partial<BaseEntity> {
    return { entityType: this.entityType, content: markdown };
  }
}

const admin: StudioWorkspaceActor = {
  interfaceType: "studio",
  userId: "operator",
  actor: { kind: "user", userId: "operator" },
  userPermissionLevel: "admin",
  visibilityScope: "restricted",
  isAnchor: true,
};

const boardSchema = z.object({
  view: z.object({
    blocks: z.array(
      z.looseObject({
        cells: z
          .array(
            z.object({
              id: z.string(),
              items: z.array(z.looseObject({ title: z.string() })),
            }),
          )
          .optional(),
      }),
    ),
  }),
});

/** The Publishing board of a brain holding one draft with this title. */
async function draftsOf(
  title: string,
): Promise<{ id: string; drafts: Record<string, unknown>[] }> {
  const shell = createMockShell();
  const context = createServicePluginContext(shell, "content-pipeline");
  context.entities.register("post", baseEntitySchema, new PostAdapter());
  // An entry is filed under its title.
  const id = title.toLowerCase().replaceAll(" ", "-");
  await context.entityService.createEntity({
    entity: {
      id,
      entityType: "post",
      content: title,
      visibility: "public",
      metadata: { status: "draft", title },
    },
  });
  const providerRegistry = ProviderRegistry.createFresh();
  providerRegistry.register("post", {
    name: "site",
    publish: async () => ({ id: "published" }),
  });
  const queueManager = QueueManager.createFresh();
  const studio = recordStudioWorkspaces(shell, {
    host: () => "/studio/workspaces/publishing",
  });
  await registerStudioWorkspace(
    (await pipelineRuntime(shell)).studio,
    context,
    {
      providerRegistry,
      queueManager,
      publicationQueueService: new PublicationQueueService(
        context,
        queueManager,
      ),
      retryTracker: RetryTracker.createFresh(),
      publishExecutor: new PublishExecutor({ context, providerRegistry }),
    },
  );
  const board = boardSchema.parse(
    await studio.registered.at(-1)?.dataProvider(admin),
  );
  return {
    id,
    drafts:
      board.view.blocks
        .flatMap((block) => block.cells ?? [])
        .find((cell) => cell.id === "drafts")?.items ?? [],
  };
}

describe("the Publishing page, however long a title is", () => {
  it("opens with a draft whose title is longer than 120 characters, and still opens that draft", async () => {
    const title = `${"How the harbor team plans its week ".repeat(4)}now`;
    expect(title.length).toBeGreaterThan(120);
    expect(title.length).toBeLessThanOrEqual(160);

    const { id, drafts } = await draftsOf(title);
    expect(drafts).toMatchObject([
      {
        title,
        link: { kind: "entity", entityType: "post", id },
      },
    ]);
  });

  it("shortens a title no row has room for, and keeps its link whole", async () => {
    const title = "How the harbor team plans its week ".repeat(15).trim();
    const { id, drafts } = await draftsOf(title);
    expect(drafts).toMatchObject([
      {
        title: `${title.slice(0, 499).trimEnd()}…`,
        link: { kind: "entity", entityType: "post", id },
      },
    ]);
  });
});
