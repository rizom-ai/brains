import { beforeEach, describe, expect, it, spyOn } from "bun:test";
import type {
  StudioWorkspaceActor,
  StudioWorkspaceRegistration,
} from "@brains/plugins";
import { createPluginHarness } from "@brains/plugins/test";
import { z } from "@brains/utils/zod";
import { registeredMemory } from "./registered-memory";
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
    status: z
      .object({ label: z.string(), detail: z.string().optional() })
      .loose()
      .optional(),
    blocks: z
      .tuple([
        z.looseObject({
          type: z.literal("query"),
          search: z
            .object({
              key: z.string(),
              label: z.string(),
              value: z.string().optional(),
              placeholder: z.string().optional(),
            })
            .optional(),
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
      ])
      .rest(
        z.looseObject({
          type: z.literal("links"),
          items: z.array(z.object({ label: z.string(), target: z.unknown() })),
        }),
      ),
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
    search: z.output<typeof pageSchema>["view"]["blocks"][0]["search"];
    /** What the page offers after its answer. */
    after: Array<{ label: string; target: unknown }>;
    status: string | undefined;
    items: z.output<typeof itemSchema>[];
    empty: string;
    open: z.output<typeof pageSchema>["view"]["blocks"][1]["open"];
  }> {
    if (!registration) throw new Error("Memory was not registered");
    const { view } = pageSchema.parse(
      await registration.dataProvider(mira, query),
    );
    const [filters, detail, ...rest] = view.blocks;
    return {
      after: rest.flatMap((block) => block.items),
      filters: filters.controls,
      search: filters.search,
      status: view.status
        ? [view.status.label, view.status.detail].filter(Boolean).join(" ")
        : undefined,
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
    registration = await registeredMemory(harness);
  });

  it("filters exact project memberships and names them on an opened memory without exposing hidden projects", async () => {
    const group = {
      key: "initiatives",
      field: "initiatives",
      types: ["decision", "insight"],
      label: "Projects",
      multiple: true,
    };
    const service = harness.getEntityService();
    spyOn(service, "queryGroupingCatalog").mockImplementation(
      async (request) => {
        expect(request.visibilityScope).toBe("shared");
        expect(request.grouping).toBe("initiatives");
        return {
          values: [
            { value: "H", count: 1 },
            { value: "H + 2", count: 1 },
          ],
          total: 2,
        };
      },
    );
    spyOn(service, "queryGroupingMembers").mockImplementation(
      async (request) => {
        expect(request.visibilityScope).toBe("shared");
        const entities = (
          await Promise.all(
            request.entityTypes.map((entityType) =>
              service.listEntities({
                entityType,
                options: {
                  filter: { visibilityScope: request.visibilityScope },
                },
              }),
            ),
          )
        )
          .flat()
          .filter((entry) => entry.content.includes(`["${request.value}"]`));
        return { entities, total: entities.length };
      },
    );
    registration = await registeredMemory(harness, { projectKey: group.key });
    for (const [id, value] of [
      ["first", "H + 2"],
      ["second", "H"],
      ["secret", "Hidden"],
    ] as const) {
      await harness.getEntityService().createEntity({
        entity: {
          id,
          entityType: id === "second" ? "insight" : "decision",
          visibility: id === "secret" ? "restricted" : "shared",
          metadata: { status: "active" },
          content: `---\ninitiatives: ["${value}"]\n---\n\n# Harbor\n\nTerms`,
        },
      });
    }
    const shown = await page({ project: "H + 2", selected: "first" });
    expect(shown.items.map((item) => item.id)).toEqual(["first"]);
    expect(
      shown.filters
        .find((control) => control.key === "project")
        ?.options.map((item) => item.value)
        .sort(),
    ).toEqual(["H", "H + 2"]);
    expect(JSON.stringify(shown.open)).toContain("H + 2");
    expect(await ids({ project: "Hidden" })).toEqual([]);
    expect(await ids({ project: "H", kind: "decision" })).toEqual([]);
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

    it("is the agent's read too, holding what the page holds for a trusted member", async () => {
      const read = (input: Record<string, unknown>): Promise<unknown> =>
        harness.executeTool("conversation-memory_list", input, {
          interfaceType: "mcp",
          actor: { kind: "user", userId: "usr_mira" },
          userPermissionLevel: "trusted",
        });
      const listed = z
        .object({
          success: z.literal(true),
          data: z.object({ entries: z.array(z.object({ id: z.string() })) }),
        })
        .parse(await read({}));
      expect(listed.data.entries.map(({ id }) => id)).toEqual(await ids());
      expect(listed.data.entries.map(({ id }) => id)).not.toContain(
        "board-only",
      );
      const decisions = z
        .object({
          data: z.object({ entries: z.array(z.object({ kind: z.string() })) }),
        })
        .parse(await read({ kind: "decision" }));
      expect(
        decisions.data.entries.every(({ kind }) => kind === "decision"),
      ).toBe(true);
    });

    it("is Memory, for trusted members", () => {
      expect(registration).toMatchObject({
        id: "conversation-memory:memory",
        label: "Memory",
        permission: "trusted",
        section: "brain",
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
          metadata: [
            "Decided by Jo and Niels",
            "#product",
            "28 Nov",
            "Overturns “Drop the company field”",
          ],
          at: "2026-11-28T14:02:00.000Z",
          badges: [{ label: "Decision", tone: "warn" }],
          link: { kind: "detail", itemId: "keep-the-field" },
        },
        {
          id: "mail-server",
          title: "The mail server dropped the sign-ups",
          description: "Confirmation mails bounced all week.",
          metadata: ["Stated by Niels", "#product", "27 Nov"],
          at: "2026-11-27T14:02:00.000Z",
          badges: [{ label: "Insight", tone: "neutral" }],
          link: { kind: "detail", itemId: "mail-server" },
        },
        {
          id: "rotate-keys",
          title: "Rotate the deploy keys monthly",
          description: "After the leak in October.",
          metadata: ["#ops", "26 Nov"],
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

    it("names the member who recorded a decision by hand", async () => {
      await harness.getEntityService().createEntity({
        entity: {
          id: "intergov",
          entityType: "decision",
          visibility: "shared",
          content: "# Niels takes the intergov round\n\nFrom January.",
          metadata: { status: "active" },
        },
        options: { eventContext: { actor: niels.identity } },
      });

      const listed = (await page()).items.find(
        (item) => item.id === "intergov",
      );
      const { open } = await page({ selected: "intergov" });

      expect(listed?.metadata?.[0]).toBe("Recorded by Niels");
      expect(JSON.stringify(open?.blocks)).toContain("Recorded by Niels");
    });

    it("says by hand of a decision recorded by somebody who is no longer a member", async () => {
      await harness.getEntityService().createEntity({
        entity: {
          id: "old-rule",
          entityType: "decision",
          visibility: "shared",
          content: "# Ship on Thursdays\n\nNot Fridays.",
          metadata: { status: "active" },
        },
        options: {
          eventContext: { actor: { kind: "user", userId: "usr_gone" } },
        },
      });

      const listed = (await page()).items.find(
        (item) => item.id === "old-rule",
      );

      expect(listed?.metadata?.[0]).toBe("Recorded by hand");
    });

    it("shows only what the reader may see", async () => {
      expect(await ids()).not.toContain("board-only");
      expect((await page({ selected: "board-only" })).open).toBeUndefined();
    });

    it("offers kind, channel and standing as filters, counting what holds", async () => {
      expect((await page()).filters).toMatchObject([
        {
          key: "kind",
          allLabel: "All kinds",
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
            { value: "holds", label: "Holds" },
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
            { label: "When", value: "28 Nov 2026" },
          ],
        },
        {
          type: "list",
          items: [
            {
              id: "drop-the-field",
              title: "Drop the company field",
              badges: [{ label: "Overturned", tone: "neutral" }],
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
            { label: "When", value: "24 Nov 2026" },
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

  describe("looking something up", () => {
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
        },
      });
      await stored({
        id: "keep-the-field",
        entityType: "decision",
        title: "Keep the company field",
        text: "Invoicing needs the company name.",
        metadata: { ...PRODUCT, timeRange: at("2026-11-28"), status: "active" },
      });
      await stored({
        id: "mail-server",
        entityType: "insight",
        title: "The mail server dropped the sign-ups",
        text: "Confirmation mails bounced all week.",
        metadata: { ...OPS, timeRange: at("2026-11-27"), status: "active" },
      });
    });

    /** What the brain's search finds, best match first. */
    async function finding(
      ...ids: string[]
    ): Promise<ReturnType<typeof spyOn>> {
      const service = harness.getEntityService();
      const everything = [
        ...(await service.listEntities({
          entityType: "decision",
          options: { filter: { visibilityScope: "restricted" } },
        })),
        ...(await service.listEntities({
          entityType: "insight",
          options: { filter: { visibilityScope: "restricted" } },
        })),
      ];
      return spyOn(service, "search").mockResolvedValue(
        ids.flatMap((id, index) => {
          const entity = everything.find((candidate) => candidate.id === id);
          return entity ? [{ entity, score: 1 - index / 10, excerpt: "" }] : [];
        }),
      );
    }

    it("offers a search for what was decided or found", async () => {
      expect((await page()).search).toEqual({
        key: "q",
        label: "Search",
        placeholder: "What did we decide about…",
      });
      expect((await page({ q: "company field" })).search?.value).toBe(
        "company field",
      );
    });

    it("answers with what holds first, then what no longer holds", async () => {
      const search = await finding(
        "drop-the-field",
        "mail-server",
        "keep-the-field",
      );

      const answer = await page({ q: "company field" });

      expect(search).toHaveBeenCalledWith(
        {
          query: "company field",
          options: {
            types: ["decision", "insight"],
            limit: 50,
            visibilityScope: "shared",
          },
        },
        expect.anything(),
      );
      expect(answer.items.map((item) => item.id)).toEqual([
        "mail-server",
        "keep-the-field",
        "drop-the-field",
      ]);
      expect(answer.items.at(-1)?.badges).toEqual([
        { label: "Decision", tone: "warn" },
        { label: "Overturned", tone: "neutral" },
      ]);
      expect(answer.status).toBe("2 hold and 1 no longer does");
      // It shows both, so it offers no choice between them.
      expect(answer.filters.map((filter) => filter.key)).toEqual([
        "kind",
        "channel",
      ]);
    });

    it("keeps the kind and channel a search is narrowed to", async () => {
      await finding("drop-the-field", "mail-server", "keep-the-field");

      expect(await ids({ q: "sign-ups", kind: "insight" })).toEqual([
        "mail-server",
      ]);
      expect(
        await ids({ q: "sign-ups", channel: "discord:guild:product" }),
      ).toEqual(["keep-the-field", "drop-the-field"]);
    });

    it("offers to ask the brain what a search cannot answer", async () => {
      await finding("keep-the-field");

      expect((await page({ q: " company field " })).after).toEqual([
        {
          label: "Ask the brain about this",
          target: {
            kind: "launch",
            launch: { target: "ask-in-chat", question: "company field" },
          },
        },
      ]);
      expect((await page()).after).toEqual([]);
    });

    it("says so when nothing was decided or found about it", async () => {
      await finding();

      const answer = await page({ q: "holiday rota" });

      expect(answer.items).toEqual([]);
      expect(answer.empty).toBe(
        "Nothing was decided or found about “holiday rota”.",
      );
      expect(answer.status).toBeUndefined();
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
