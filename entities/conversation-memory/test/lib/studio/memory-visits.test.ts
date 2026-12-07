import { beforeEach, describe, expect, it } from "bun:test";
import type {
  StudioWorkspaceActor,
  StudioWorkspaceRegistration,
} from "@brains/plugins";
import { createPluginHarness } from "@brains/plugins/test";
import { z } from "@brains/utils/zod";
import { installConversationMemory } from "../../conversation-memory-plugins";
import { registeredMemory } from "./registered-memory";

function member(id: string, name: string): StudioWorkspaceActor {
  return {
    interfaceType: "studio",
    userId: id,
    displayName: name,
    actor: { kind: "user", userId: id },
    userPermissionLevel: "trusted",
    visibilityScope: "shared",
    isAnchor: false,
  };
}
const mira = member("usr_mira", "Mira");
const jo = member("usr_jo", "Jo");

const pageSchema = z.object({
  view: z.looseObject({
    status: z
      .object({
        label: z.string(),
        detail: z.string().optional(),
        tone: z.string().optional(),
      })
      .optional(),
    blocks: z.tuple([
      z.looseObject({ type: z.literal("query") }),
      z.looseObject({
        master: z.looseObject({
          items: z.array(
            z.looseObject({
              id: z.string(),
              badges: z.array(z.object({ label: z.string() })).optional(),
            }),
          ),
        }),
      }),
    ]),
  }),
});

const THURSDAY = "2026-11-26T09:00:00.000Z";
const FRIDAY = "2026-11-27T09:00:00.000Z";
const SATURDAY = "2026-11-28T09:00:00.000Z";

// The page opens on what is new since the reader was last there. A visit is
// a person opening the page; the navigation counting its badge is not one.
describe("what is new on the Memory page", () => {
  let harness: ReturnType<typeof createPluginHarness>;
  let registration: StudioWorkspaceRegistration;
  let clock: string;

  async function decided(id: string, created: string): Promise<void> {
    await harness.getEntityService().createEntity({
      entity: {
        id,
        entityType: "decision",
        visibility: "shared",
        content: `# ${id}\n\nSettled.`,
        metadata: {
          conversationId: "discord-product",
          channelId: "discord:guild:product",
          channelName: "product",
          interfaceType: "discord",
          status: "active",
        },
        created,
        updated: created,
      },
    });
  }

  /** Open the page; which entries it marks new, and what it says of them. */
  async function opened(
    reader: StudioWorkspaceActor = mira,
    query: Record<string, string> = {},
  ): Promise<{ fresh: string[]; status: string | undefined }> {
    const { view } = pageSchema.parse(
      await registration.dataProvider(reader, query),
    );
    return {
      fresh: view.blocks[1].master.items
        .filter((item) => item.badges?.some(({ label }) => label === "New"))
        .map((item) => item.id),
      status: view.status
        ? [view.status.label, view.status.detail].filter(Boolean).join(" ")
        : undefined,
    };
  }

  async function counted(reader: StudioWorkspaceActor = mira): Promise<number> {
    if (!registration.badgeProvider) throw new Error("Memory has no badge");
    return (await registration.badgeProvider(reader)) ?? 0;
  }

  beforeEach(async () => {
    harness = createPluginHarness({ dataDir: "/tmp/test-memory-visits" });
    await installConversationMemory(harness);
    clock = THURSDAY;
    registration = await registeredMemory(harness, {
      now: () => new Date(clock),
    });
    await decided("before-thursday", "2026-11-25T10:00:00.000Z");
  });

  it("marks nothing new on a first visit", async () => {
    expect(await counted()).toBe(0);
    expect(await opened()).toEqual({ fresh: [], status: undefined });
  });

  it("marks and counts what was recorded since the last visit", async () => {
    await opened();
    await decided("on-thursday-evening", "2026-11-26T18:00:00.000Z");
    await decided("on-friday", "2026-11-27T08:00:00.000Z");
    clock = SATURDAY;

    expect(await counted()).toBe(2);
    expect(await opened()).toEqual({
      fresh: ["on-friday", "on-thursday-evening"],
      status: "2 new since you were here on 26 Nov",
    });
  });

  it("keeps them marked while the reader looks around on the same visit", async () => {
    await opened();
    await decided("on-friday", "2026-11-27T08:00:00.000Z");
    clock = SATURDAY;
    await opened();
    clock = "2026-11-28T09:10:00.000Z";

    expect((await opened(mira, { kind: "decision" })).fresh).toEqual([
      "on-friday",
    ]);
    // Seen, so the navigation no longer counts it.
    expect(await counted()).toBe(0);
  });

  it("marks them no longer once the reader comes back another time", async () => {
    await opened();
    await decided("on-friday", "2026-11-27T08:00:00.000Z");
    clock = FRIDAY;
    await opened();
    clock = SATURDAY;

    expect(await opened()).toEqual({ fresh: [], status: undefined });
  });

  it("does not take the navigation's count for a visit", async () => {
    await opened();
    await decided("on-friday", "2026-11-27T08:00:00.000Z");
    clock = SATURDAY;

    expect(await counted()).toBe(1);
    expect(await counted()).toBe(1);
    expect((await opened()).fresh).toEqual(["on-friday"]);
  });

  it("remembers each member's visits apart", async () => {
    await opened(mira);
    await opened(jo);
    await decided("on-friday", "2026-11-27T08:00:00.000Z");
    clock = FRIDAY;
    await opened(jo);
    clock = SATURDAY;

    expect(await counted(jo)).toBe(0);
    expect(await counted(mira)).toBe(1);
  });

  it("counts only what still holds", async () => {
    await opened();
    await harness.getEntityService().createEntity({
      entity: {
        id: "overturned-on-friday",
        entityType: "decision",
        visibility: "shared",
        content: "# overturned-on-friday\n\nNo longer.",
        metadata: { status: "superseded" },
        created: "2026-11-27T08:00:00.000Z",
        updated: "2026-11-27T08:00:00.000Z",
      },
    });
    clock = SATURDAY;

    expect(await counted()).toBe(0);
  });
});
