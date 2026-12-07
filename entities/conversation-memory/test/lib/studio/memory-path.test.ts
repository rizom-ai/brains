import { beforeEach, describe, expect, it } from "bun:test";
import { createActionItem } from "@brains/action-items";
import type {
  StudioWorkspaceActor,
  StudioWorkspaceRegistration,
} from "@brains/plugins";
import { createPluginHarness } from "@brains/plugins/test";
import { z } from "@brains/utils/zod";
import { installConversationMemory } from "../../conversation-memory-plugins";
import { registeredMemory } from "./registered-memory";

const CONVERSATION = "discord-product";
const SOURCE = {
  conversationId: CONVERSATION,
  channelId: "discord:guild:product",
  channelName: "product",
  interfaceType: "discord",
};

const mira: StudioWorkspaceActor = {
  interfaceType: "studio",
  userId: "usr_mira",
  actor: { kind: "user", userId: "usr_mira" },
  userPermissionLevel: "trusted",
  visibilityScope: "shared",
  isAnchor: false,
};

const itemSchema = z.looseObject({
  id: z.string(),
  title: z.string(),
  metadata: z.array(z.string()).optional(),
  badges: z.array(z.object({ label: z.string() }).loose()).optional(),
});
const pageSchema = z.object({
  view: z.looseObject({
    blocks: z.tuple([
      z.looseObject({ type: z.literal("query") }),
      z.looseObject({
        master: z.looseObject({ items: z.array(itemSchema) }),
        open: z
          .object({
            forId: z.string(),
            title: z.string(),
            blocks: z.array(
              z.looseObject({
                type: z.string(),
                id: z.string().optional(),
                label: z.string().optional(),
                blocks: z
                  .array(
                    z.looseObject({ items: z.array(itemSchema).optional() }),
                  )
                  .optional(),
              }),
            ),
          })
          .optional(),
      }),
    ]),
  }),
});

// How the team got to a decision: what else the brain picked up from the
// same stretch of the conversation, and the work that followed. An entry
// the pickup made says in its id which message it came from, so nothing
// more is stored to know this.
describe("how the team got to an entry", () => {
  let harness: ReturnType<typeof createPluginHarness>;
  let registration: StudioWorkspaceRegistration;

  async function claim(
    kind: "decision" | "insight",
    position: number,
    title: string,
    metadata: Record<string, unknown> = {},
    conversation = CONVERSATION,
  ): Promise<string> {
    const id = `${conversation}-${kind}-${position}-1`;
    await harness.getEntityService().createEntity({
      entity: {
        id,
        entityType: kind,
        visibility: "shared",
        content: `# ${title}\n\nAs said.`,
        metadata: {
          ...SOURCE,
          conversationId: conversation,
          status: "active",
          ...metadata,
        },
      },
    });
    return id;
  }

  async function card(position: number, title: string): Promise<string> {
    const id = `${CONVERSATION}-message-${position}-1`;
    await createActionItem(
      { entityService: harness.getEntityService(), visibility: "shared" },
      {
        id,
        projected: true,
        title,
        text: `${title}.`,
        actor: { kind: "user", userId: "usr_niels" },
        actorName: "Niels",
        assignee: { name: "Niels", id: "user:usr_niels" },
        origin: {
          kind: "conversation",
          conversationId: CONVERSATION,
          interfaceType: "discord",
          channelId: "discord:guild:product",
        },
      },
    );
    return id;
  }

  /** The entries shown beside an opened one, as "title [badge, …]". */
  async function alongside(id: string): Promise<string[] | undefined> {
    const { view } = pageSchema.parse(
      await registration.dataProvider(mira, { selected: id }),
    );
    const card_ = view.blocks[1].open?.blocks.find(
      (block) => block.id === "memory-entry-alongside",
    );
    if (!card_) return undefined;
    expect(card_).toMatchObject({
      type: "card",
      label: "From the same conversation",
    });
    return (card_.blocks?.[0]?.items ?? []).map(
      (item) =>
        `${item.title} [${(item.badges ?? []).map(({ label }) => label).join(", ")}]`,
    );
  }

  beforeEach(async () => {
    harness = createPluginHarness({ dataDir: "/tmp/test-memory-path" });
    await installConversationMemory(harness);
    registration = await registeredMemory(harness);
  });

  it("shows what was found and what was taken on in the same stretch of conversation", async () => {
    const insight = await claim(
      "insight",
      40,
      "The mail server dropped the sign-ups",
    );
    const decision = await claim("decision", 42, "Keep the company field");
    await card(43, "Fix bounce handling on the mail server");

    expect(await alongside(decision)).toEqual([
      "The mail server dropped the sign-ups [Insight]",
      "Fix bounce handling on the mail server [To do]",
    ]);
    expect(await alongside(insight)).toEqual([
      "Keep the company field [Decision]",
      "Fix bounce handling on the mail server [To do]",
    ]);
  });

  it("leaves out what was said long before or after, and in other conversations", async () => {
    const decision = await claim("decision", 42, "Keep the company field");
    await claim("insight", 5, "Teams that invite a second person stay");
    await claim("decision", 90, "Send the newsletter every two weeks");
    await claim("insight", 41, "The ops queue is too long", {}, "discord-ops");
    await card(120, "Book the offsite");

    expect(await alongside(decision)).toBeUndefined();
  });

  it("does not repeat what the entry replaced", async () => {
    const decision = await claim("decision", 42, "Keep the company field");
    await claim("decision", 38, "Drop the company field", {
      status: "superseded",
      supersededBy: decision,
    });

    expect(await alongside(decision)).toBeUndefined();
  });

  it("shows nothing beside an entry recorded by hand", async () => {
    await harness.getEntityService().createEntity({
      entity: {
        id: "no-discount-codes",
        entityType: "decision",
        visibility: "shared",
        content: "# No discount codes\n\nFounder rate instead.",
        metadata: { ...SOURCE, status: "active" },
      },
    });
    await claim("insight", 40, "The mail server dropped the sign-ups");

    expect(await alongside("no-discount-codes")).toBeUndefined();
  });

  it("says in the list what an entry replaced", async () => {
    const decision = await claim("decision", 42, "Keep the company field");
    await claim("decision", 38, "Drop the company field", {
      status: "superseded",
      supersededBy: decision,
    });

    const { view } = pageSchema.parse(
      await registration.dataProvider(mira, {}),
    );

    expect(view.blocks[1].master.items[0]?.metadata).toContain(
      "Overturns “Drop the company field”",
    );
  });
});
