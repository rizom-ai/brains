import { beforeEach, describe, expect, it } from "bun:test";
import type {
  StudioWorkspaceActor,
  StudioWorkspaceRegistration,
} from "@brains/plugins";
import { createPluginHarness } from "@brains/plugins/test";
import { z } from "@brains/utils/zod";
import { registeredMemory } from "./registered-memory";
import { installConversationMemory } from "../../conversation-memory-plugins";

const mira: StudioWorkspaceActor = {
  interfaceType: "studio",
  userId: "usr_mira",
  displayName: "Mira Okafor",
  actor: { kind: "user", userId: "usr_mira" },
  userPermissionLevel: "trusted",
  visibilityScope: "shared",
  isAnchor: false,
};

const pageSchema = z.object({
  view: z.object({
    blocks: z.array(
      z.looseObject({
        type: z.string(),
        text: z.string().optional(),
        pagination: z
          .object({
            offset: z.number(),
            limit: z.number(),
            total: z.number(),
          })
          .optional(),
        master: z
          .object({ items: z.array(z.object({ id: z.string() })) })
          .optional(),
      }),
    ),
  }),
});

describe("the Memory page of a brain that remembers a lot", () => {
  let harness: ReturnType<typeof createPluginHarness>;
  let registration: StudioWorkspaceRegistration;

  beforeEach(async () => {
    harness = createPluginHarness({ dataDir: "/tmp/test-memory-crowded" });
    await installConversationMemory(harness);
    registration = await registeredMemory(harness);
  });

  /** Memories of a kind, each a minute after the one before. */
  async function remember(
    kind: "decision" | "insight",
    count: number,
  ): Promise<string[]> {
    const made = Array.from({ length: count }, (_, index) => {
      const day = new Date(Date.UTC(2026, 0, 1, 0, index)).toISOString();
      return { id: `${kind}-${index}`, day };
    });
    await Promise.all(
      made.map(({ id, day }) =>
        harness.getEntityService().createEntity({
          entity: {
            id,
            entityType: kind,
            visibility: "shared",
            content: `# ${id}\n\nWhat was said.`,
            metadata: { status: "active", timeRange: { start: day, end: day } },
            created: day,
            updated: day,
          },
        }),
      ),
    );
    return made.map(({ id }) => id);
  }

  async function page(query: Record<string, string> = {}): Promise<{
    ids: string[];
    pagination: { offset: number; limit: number; total: number } | undefined;
    notices: string[];
  }> {
    const { view } = pageSchema.parse(
      await registration.dataProvider(mira, query),
    );
    return {
      ids: view.blocks.flatMap(
        (block) => block.master?.items.map(({ id }) => id) ?? [],
      ),
      pagination: view.blocks.find((block) => block.pagination)?.pagination,
      notices: view.blocks.flatMap(({ type, text }) =>
        type === "notice" && text ? [text] : [],
      ),
    };
  }

  it("opens with more than two hundred decisions and insights, and reaches every one", async () => {
    const made = [
      ...(await remember("decision", 150)),
      ...(await remember("insight", 51)),
    ];

    const first = await page();
    expect(first.pagination).toEqual({ offset: 0, limit: 100, total: 201 });
    const rest = [await page({ offset: "100" }), await page({ offset: "200" })];
    expect(first.ids).toHaveLength(100);
    expect([...first.ids, ...rest.flatMap(({ ids }) => ids)].sort()).toEqual(
      made.sort(),
    );
  });

  it("says so when it holds more than it lists, and only then", async () => {
    await remember("decision", 200);
    expect((await page()).notices).toEqual([]);

    await remember("insight", 201);
    const shown = await page();
    expect(shown.pagination?.total).toBe(400);
    expect(shown.notices).toEqual([
      "Only the newest 200 of each kind are listed. Search finds older ones.",
    ]);
  });
});
