import { beforeEach, describe, expect, it } from "bun:test";
import {
  createBuiltInStudioWorkspaceRegistration,
  type StudioWorkspaceActor,
  type StudioWorkspaceRegistration,
} from "@brains/plugins";
import {
  createPluginHarness,
  createServicePluginContext,
} from "@brains/plugins/test";
import { z } from "@brains/utils/zod";
import { registerMemoryWorkspace } from "../../../src/lib/studio/memory-workspace";
import { installConversationMemory } from "../../conversation-memory-plugins";

const PRODUCT = {
  conversationId: "discord-product",
  channelId: "discord:guild:product",
  channelName: "product",
  interfaceType: "discord",
};
const OPS = {
  conversationId: "discord-ops",
  channelId: "discord:guild:ops",
  channelName: "ops",
  interfaceType: "discord",
};

function at(day: string): { start: string; end: string } {
  return { start: `${day}T14:00:00.000Z`, end: `${day}T14:02:00.000Z` };
}

const jo = {
  identity: { kind: "user" as const, userId: "usr_jo" },
  displayName: "Jo",
};
const niels = {
  identity: { kind: "user" as const, userId: "usr_niels" },
  displayName: "Niels",
};

/** A trusted member: reads what is shared, not what is restricted. */
const mira: StudioWorkspaceActor = {
  interfaceType: "studio",
  userId: "usr_mira",
  displayName: "Mira Okafor",
  actor: { kind: "user", userId: "usr_mira" },
  userPermissionLevel: "trusted",
  visibilityScope: "shared",
  isAnchor: false,
};

const itemSchema = z.looseObject({
  id: z.string(),
  title: z.string(),
  description: z.string().optional(),
  metadata: z.array(z.string()).optional(),
  at: z.string().optional(),
  badges: z
    .array(z.object({ label: z.string(), tone: z.string().optional() }))
    .optional(),
  link: z.unknown().optional(),
});
const controlSchema = z.looseObject({
  key: z.string(),
  value: z.string().optional(),
  allLabel: z.string().optional(),
  options: z.array(
    z.looseObject({
      value: z.string(),
      label: z.string(),
      count: z.number().optional(),
    }),
  ),
});
const pageSchema = z.object({
  view: z.looseObject({
    title: z.string(),
    blocks: z.tuple([
      z.looseObject({
        type: z.literal("query"),
        controls: z.array(controlSchema),
      }),
      z.looseObject({
        type: z.literal("detail"),
        queryKey: z.string(),
        master: z.looseObject({
          type: z.literal("list"),
          empty: z.string(),
          items: z.array(itemSchema),
        }),
        open: z
          .object({
            forId: z.string(),
            title: z.string(),
            blocks: z.array(z.looseObject({ type: z.string() })),
          })
          .optional(),
      }),
    ]),
  }),
});

describe("the Memory page", () => {
  let harness: ReturnType<typeof createPluginHarness>;
  let registration: StudioWorkspaceRegistration | undefined;

  async function stored(entity: {
    id: string;
    entityType: "decision" | "insight";
    title: string;
    text: string;
    visibility?: "shared" | "restricted";
    metadata: Record<string, unknown>;
  }): Promise<void> {
    await harness.getEntityService().createEntity({
      entity: {
        id: entity.id,
        entityType: entity.entityType,
        visibility: entity.visibility ?? "shared",
        content: `# ${entity.title}\n\n${entity.text}`,
        metadata: entity.metadata,
      },
    });
  }

  /** The page as Studio asks for it, with the query in its URL. */
  async function page(query: Record<string, string> = {}): Promise<{
    filters: z.output<typeof controlSchema>[];
    items: z.output<typeof itemSchema>[];
    empty: string;
    open: z.output<typeof pageSchema>["view"]["blocks"][1]["open"];
  }> {
    if (!registration) throw new Error("Memory was not registered");
    const { view } = pageSchema.parse(
      await registration.dataProvider(mira, query),
    );
    const [filters, detail] = view.blocks;
    return {
      filters: filters.controls,
      items: detail.master.items,
      empty: detail.master.empty,
      open: detail.open,
    };
  }

  async function ids(query: Record<string, string> = {}): Promise<string[]> {
    return (await page(query)).items.map((item) => item.id);
  }

  beforeEach(async () => {
    harness = createPluginHarness({ dataDir: "/tmp/test-memory-workspace" });
    await installConversationMemory(harness);
    const context = createServicePluginContext(
      harness.getMockShell(),
      "conversation-memory",
    );
    registration = undefined;
    await registerMemoryWorkspace(
      {
        studio: {
          isAvailable: () => true,
          source: (input) =>
            createBuiltInStudioWorkspaceRegistration({ ...input, context }),
          register: async (registered): Promise<string> => {
            registration = { ...registered, pluginId: "conversation-memory" };
            return "/studio/workspaces/conversation-memory%3Amemory";
          },
          unregister: async () => true,
        },
      },
      { entityService: harness.getEntityService() },
    );
  });

  describe("with what a team decided and found", () => {
    beforeEach(async () => {
      await stored({
        id: "drop-the-field",
        entityType: "decision",
        title: "Drop the company field",
        text: "Freelancers have no company name to give.",
        metadata: {
          ...PRODUCT,
          timeRange: at("2026-11-24"),
          status: "superseded",
          supersededBy: "keep-the-field",
          decidedBy: [jo, niels],
        },
      });
      await stored({
        id: "keep-the-field",
        entityType: "decision",
        title: "Keep the company field",
        text: "Invoicing needs the company name. More follows.",
        metadata: {
          ...PRODUCT,
          timeRange: at("2026-11-28"),
          status: "active",
          decidedBy: [jo, niels],
        },
      });
      await stored({
        id: "mail-server",
        entityType: "insight",
        title: "The mail server dropped the sign-ups",
        text: "Confirmation mails bounced all week.",
        metadata: {
          ...PRODUCT,
          timeRange: at("2026-11-27"),
          status: "active",
          statedBy: [niels],
        },
      });
      await stored({
        id: "rotate-keys",
        entityType: "decision",
        title: "Rotate the deploy keys monthly",
        text: "After the leak in October.",
        metadata: { ...OPS, timeRange: at("2026-11-26"), status: "active" },
      });
      await stored({
        id: "no-discount-codes",
        entityType: "decision",
        title: "No discount codes before the launch",
        text: "Early sign-ups get the founder rate.",
        metadata: { status: "active" },
      });
      await stored({
        id: "board-only",
        entityType: "decision",
        title: "Change the cap table",
        text: "For the board.",
        visibility: "restricted",
        metadata: { ...OPS, timeRange: at("2026-11-29"), status: "active" },
      });
    });

    it("is Memory, for trusted members", () => {
      expect(registration).toMatchObject({
        id: "conversation-memory:memory",
        label: "Memory",
        permission: "trusted",
        section: "home",
      });
    });

    it("lists what holds, newest first, each by what it says, with its kind, people and channel", async () => {
      const items = (await page()).items.filter(
        (item) => item.id !== "no-discount-codes",
      );

      expect(items).toEqual([
        {
          id: "keep-the-field",
          title: "Keep the company field",
          description: "Invoicing needs the company name.",
          metadata: ["Decided by Jo and Niels", "#product", "Nov 28"],
          at: "2026-11-28T14:02:00.000Z",
          badges: [{ label: "Decision", tone: "warn" }],
          link: { kind: "detail", itemId: "keep-the-field" },
        },
        {
          id: "mail-server",
          title: "The mail server dropped the sign-ups",
          description: "Confirmation mails bounced all week.",
          metadata: ["Stated by Niels", "#product", "Nov 27"],
          at: "2026-11-27T14:02:00.000Z",
          badges: [{ label: "Insight", tone: "neutral" }],
          link: { kind: "detail", itemId: "mail-server" },
        },
        {
          id: "rotate-keys",
          title: "Rotate the deploy keys monthly",
          description: "After the leak in October.",
          metadata: ["#ops", "Nov 26"],
          at: "2026-11-26T14:02:00.000Z",
          badges: [{ label: "Decision", tone: "warn" }],
          link: { kind: "detail", itemId: "rotate-keys" },
        },
      ]);
    });

    it("says a decision with no channel was recorded by hand", async () => {
      const byHand = (await page()).items.find(
        (item) => item.id === "no-discount-codes",
      );

      expect(byHand?.metadata?.[0]).toBe("Recorded by hand");
      expect(Date.parse(byHand?.at ?? "")).not.toBeNaN();
    });

    it("shows only what the reader may see", async () => {
      expect(await ids()).not.toContain("board-only");
      expect((await page({ selected: "board-only" })).open).toBeUndefined();
    });

    it("offers kind, channel and standing as filters, counting what holds", async () => {
      expect((await page()).filters).toMatchObject([
        {
          key: "kind",
          allLabel: "Decisions and insights",
          options: [
            { value: "decision", label: "Decisions", count: 3 },
            { value: "insight", label: "Insights", count: 1 },
          ],
        },
        {
          key: "channel",
          allLabel: "All channels",
          options: [
            { value: "discord:guild:ops", label: "#ops", count: 1 },
            { value: "discord:guild:product", label: "#product", count: 2 },
          ],
        },
        {
          key: "standing",
          value: "holds",
          options: [
            { value: "holds", label: "Still holds" },
            { value: "all", label: "Everything" },
          ],
        },
      ]);
    });

    it("narrows to a kind and to a channel", async () => {
      expect(await ids({ kind: "insight" })).toEqual(["mail-server"]);
      expect(await ids({ channel: "discord:guild:ops" })).toEqual([
        "rotate-keys",
      ]);
    });

    it("includes what was overturned only when asked for everything", async () => {
      expect(await ids()).not.toContain("drop-the-field");

      const everything = await page({ standing: "all" });
      expect(
        everything.items.find((item) => item.id === "drop-the-field")?.badges,
      ).toEqual([
        { label: "Decision", tone: "warn" },
        { label: "Overturned", tone: "neutral" },
      ]);
    });

    it("opens an entry on what it says, then where it stands and what it replaced", async () => {
      const { open } = await page({ selected: "keep-the-field" });

      expect(open?.forId).toBe("keep-the-field");
      expect(open?.title).toBe("Keep the company field");
      expect(open?.blocks).toMatchObject([
        {
          type: "notice",
          text: "Invoicing needs the company name. More follows.",
        },
        {
          type: "key-values",
          items: [
            { label: "Standing", value: "Holds" },
            { label: "Decision", value: "Decided by Jo and Niels" },
            { label: "Came from", value: "#product" },
            { label: "When", value: "Nov 28, 2026" },
          ],
        },
        {
          type: "list",
          items: [
            {
              id: "drop-the-field",
              title: "Drop the company field",
              badges: [{ label: "Replaced", tone: "neutral" }],
            },
          ],
        },
        { type: "links", items: [{ label: "Edit" }] },
      ]);
    });

    it("opens an overturned entry with what overturned it, whatever the filters", async () => {
      const { open } = await page({
        selected: "drop-the-field",
        kind: "insight",
      });

      expect(open?.blocks).toMatchObject([
        { type: "notice" },
        {
          type: "key-values",
          items: [
            {
              label: "Standing",
              value: "Overturned by “Keep the company field”",
            },
            { label: "Decision", value: "Decided by Jo and Niels" },
            { label: "Came from", value: "#product" },
            { label: "When", value: "Nov 24, 2026" },
          ],
        },
        {
          type: "links",
          items: [
            { label: "Edit" },
            { label: "Open “Keep the company field”" },
          ],
        },
      ]);
    });
  });

  it("says so when nothing has been decided or found yet", async () => {
    const empty = await page();

    expect(empty.items).toEqual([]);
    expect(empty.empty).toBe(
      "Nothing here yet. Decisions and insights appear as your channels reach them.",
    );
  });
});
