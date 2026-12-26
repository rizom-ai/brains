import { parseMarkdown } from "@brains/utils/markdown-frontmatter";
import { projectNoticesContract } from "@brains/contracts";
import { beforeEach, describe, expect, it, mock } from "bun:test";
import type { Conversation, Message } from "@brains/plugins";
import { createPluginHarness } from "@brains/plugins/test";
import {
  decisionSchema,
  insightSchema,
  type InsightEntity,
} from "../../../src";
import type { FoundClaim } from "../../../src/lib/channel-pickup/claim-extractor";
import {
  channelBookmarks,
  pickUpChannel,
  type ChannelPickupDeps,
} from "../../../src/lib/channel-pickup/pickup";
import { installConversationMemory } from "../../conversation-memory-plugins";

const CONVERSATION = "discord:1466";

const conversation: Conversation = {
  id: CONVERSATION,
  sessionId: CONVERSATION,
  interfaceType: "discord",
  channelId: "1466",
  channelName: "executive-room",
  startedAt: "2026-10-23T09:00:00.000Z",
  lastActiveAt: "2026-10-23T09:05:00.000Z",
  createdAt: "2026-10-23T09:00:00.000Z",
  updatedAt: "2026-10-23T09:05:00.000Z",
  metadata: {},
};

function message(position: number, name: string, content: string): Message {
  return {
    id: `m${position}`,
    conversationId: CONVERSATION,
    role: "user",
    content,
    timestamp: `2026-10-23T09:0${position}:00.000Z`,
    metadata: {
      actor: {
        identity: { kind: "user", userId: `usr_${name.toLowerCase()}` },
        interfaceType: "discord",
        role: "user",
        displayName: name,
      },
      source: { messageId: `discord-${position}`, fromTeam: true },
      spaceId: "discord:1466",
    },
  };
}

const channel: Message[] = [
  message(1, "Jo", "Sign-ups dropped again last week."),
  message(2, "Niels", "I looked: freelancers leave at the company field."),
  message(3, "Jo", "Right, they have no company name to give."),
];

/** A day later the finding turns out wrong. */
const later: Message[] = [
  ...channel,
  message(4, "Niels", "It was the mail server after all: mails bounced."),
];

function learned(
  position: number,
  title: string,
  messages: Message[] = channel,
): FoundClaim {
  const source = messages[position - 1];
  if (!source) throw new Error(`No message ${position}`);
  return {
    kind: "insight",
    title,
    text: `${title}.`,
    sourcePosition: position,
    source,
    by: [
      { identity: { kind: "user", userId: "usr_niels" }, displayName: "Niels" },
    ],
  };
}

describe("picking up a channel's insights", () => {
  let harness: ReturnType<typeof createPluginHarness>;
  let found: FoundClaim[];
  let extract: ReturnType<typeof mock>;
  let deps: ChannelPickupDeps;
  let said: Message[];

  async function insights(): Promise<InsightEntity[]> {
    return harness.getEntityService().listEntities(
      {
        entityType: "insight",
        options: { filter: { visibilityScope: "restricted" } },
      },
      insightSchema,
    );
  }

  function pickup(capture: boolean): ChannelPickupDeps {
    return { ...deps, claims: { extractor: { extract }, insights: capture } };
  }

  beforeEach(async () => {
    harness = createPluginHarness({ dataDir: "/tmp/test-insight-pickup" });
    await installConversationMemory(harness);
    found = [];
    said = channel;
    extract = mock(async () => ({ claims: found }));
    const base: ChannelPickupDeps = {
      conversations: {
        get: async (id) => (id === CONVERSATION ? conversation : null),
        countMessages: async () => said.length,
        getMessages: async (_id, options) =>
          said.slice(
            (options?.range?.start ?? 1) - 1,
            options?.range?.end ?? said.length,
          ),
      },
      bookmarks: channelBookmarks(harness.getMockShell().getRuntimeState()),
      extractor: {
        extract: async () => ({ items: [], updates: [], withdrawals: [] }),
      },
      entityService: harness.getEntityService(),
      visibility: "shared",
      group: async () => undefined,
      members: async () => [],
      contextSize: 2,
    };
    deps = base;
  });

  it("scopes a project's insight and task to the posted Matrix notice and undoes only the selected record", async () => {
    const roomId = "!harbor:team.example";
    const channelId = `matrix:${encodeURIComponent(roomId)}`;
    const id = `matrix-${channelId}`;
    said = channel.map((m) => ({
      ...m,
      conversationId: id,
      metadata: { ...m.metadata, keptRoom: true, projectPickupId: "work-h" },
    }));
    const insight = learned(3, "Most applicants work alone", said);
    found = [insight];
    const result = await pickUpChannel(
      {
        ...pickup(true),
        conversations: {
          ...deps.conversations,
          get: async () => ({
            ...conversation,
            id,
            sessionId: id,
            interfaceType: "matrix",
            channelId,
          }),
        },
        project: async () => ({
          field: "projects",
          value: "Harbor #2",
          types: ["action-item", "insight"],
        }),
        extractor: {
          extract: async () => ({
            items: [
              {
                source: insight.source,
                sourcePosition: 3,
                title: "Review form",
                text: "Review form.",
              },
            ],
            updates: [],
            withdrawals: [],
          }),
        },
      },
      id,
      "job-1",
    );
    expect(result.status).toBe("processed");
    const bookmark = await deps.bookmarks.get(id);
    const notice = bookmark?.notices?.[0];
    if (!bookmark || !notice) throw new Error("Missing project room receipt");
    expect(notice.projectRoom).toBe(true);
    expect(notice.cards).toHaveLength(2);
    for (const card of notice.cards) {
      const source = await deps.entityService.getEntity({
        id: card.id,
        entityType: card.kind ?? "action-item",
        source: true,
        visibilityScope: "shared",
      });
      expect(
        parseMarkdown(source?.content ?? "").frontmatter["projects"],
      ).toEqual(["Harbor #2"]);
    }
    await deps.bookmarks.set(id, {
      ...bookmark,
      notices: [{ ...notice, postedMessageId: "$event" }],
    });
    const value = notice.cards.find((card) => card.kind === "insight")?.id;
    const request = {
      roomId,
      messageIds: ["$event"],
      undo: { value, by: "Jo" },
    };
    expect(
      await harness.sendMessage(
        projectNoticesContract.name,
        { ...request, roomId: "!other:team.example" },
        "studio",
      ),
    ).toEqual([]);
    expect(await insights()).toHaveLength(1);
    expect(
      await harness.sendMessage(projectNoticesContract.name, request, "studio"),
    ).toMatchObject([
      { id: "$event", notice: { actions: [{ label: "Undo: Review form" }] } },
    ]);
    expect(await insights()).toEqual([]);
    expect(
      await harness.sendMessage(projectNoticesContract.name, request, "studio"),
    ).toEqual([]);
  });

  it("stores a shared, active insight named by its message, by who stated it, and announces it", async () => {
    found = [learned(3, "Freelancers leave at the company field")];

    const result = await pickUpChannel(pickup(true), CONVERSATION, "job-1");

    expect(result).toEqual({
      status: "processed",
      through: 3,
      created: [],
      decisions: [],
      insights: ["discord-1466-insight-3-1"],
    });
    const [stored, ...rest] = await insights();
    expect(rest).toEqual([]);
    expect(stored?.id).toBe("discord-1466-insight-3-1");
    expect(stored?.visibility).toBe("shared");
    expect(stored?.content).toContain(
      "# Freelancers leave at the company field",
    );
    expect(stored?.metadata).toMatchObject({
      conversationId: CONVERSATION,
      interfaceType: "discord",
      channelId: "1466",
      channelName: "executive-room",
      status: "active",
      statedBy: [
        {
          identity: { kind: "user", userId: "usr_niels" },
          displayName: "Niels",
        },
      ],
      mentionedBy: [
        { identity: { kind: "user", userId: "usr_jo" }, displayName: "Jo" },
      ],
    });
    expect(await deps.bookmarks.get(CONVERSATION)).toEqual({
      processedThrough: 3,
      notices: [
        {
          key: "1-3",
          cards: [
            {
              id: "discord-1466-insight-3-1",
              kind: "insight",
              title: "Freelancers leave at the company field",
              sourceMessageId: "discord-3",
            },
          ],
        },
      ],
      own: { "discord-1466-insight-3-1": stored?.contentHash ?? "" },
    });
  });

  /** The channel, its first messages said while it was a group's room. */
  function groupFirst(ofGroup: number): Message[] {
    return channel.map((one, index) =>
      index < ofGroup
        ? { ...one, metadata: { ...Object(one.metadata), groupId: "grp_1" } }
        : one,
    );
  }

  it("keeps what a group's room reaches for that group alone", async () => {
    said = groupFirst(3);
    found = [learned(3, "Freelancers leave at the company field")];
    const shared: unknown[] = [];
    const group = mock(async (): ReturnType<ChannelPickupDeps["group"]> => ({
      userIds: new Set(["usr_jo"]),
      share: async (record: unknown): Promise<undefined> => {
        shared.push(record);
      },
    }));

    await pickUpChannel({ ...pickup(true), group }, CONVERSATION, "job-1");

    expect(group).toHaveBeenCalledWith("grp_1");
    const [stored] = await insights();
    expect(stored?.visibility).toBe("restricted");
    expect(stored?.id).toBe("discord-1466-group-insight-3-1");
    expect(shared).toEqual([{ entityType: "insight", id: stored?.id }]);
    const bookmark = await deps.bookmarks.get(CONVERSATION);
    expect(bookmark?.notices?.[0]).toMatchObject({
      forGroup: true,
      groupId: "grp_1",
    });
  });

  it("keeps every record of a group with nobody left in it for that group alone", async () => {
    said = groupFirst(3);
    const insight = learned(3, "Freelancers leave at the company field");
    found = [
      insight,
      { ...insight, kind: "decision", title: "Drop the field" },
    ];
    const shared: { entityType: string; id: string }[] = [];

    await pickUpChannel(
      {
        ...pickup(true),
        extractor: {
          extract: async () => ({
            items: [
              {
                source: insight.source,
                sourcePosition: 3,
                title: "Change the form",
                text: "Change the form.",
              },
            ],
            updates: [],
            withdrawals: [],
          }),
        },
        group: async () => ({
          userIds: new Set(),
          share: async (record): Promise<undefined> => {
            shared.push(record);
          },
        }),
      },
      CONVERSATION,
      "job-1",
    );

    expect(shared.map(({ entityType }) => entityType).sort()).toEqual([
      "action-item",
      "decision",
      "insight",
    ]);
    const records = await Promise.all(
      shared.map(({ entityType, id }) =>
        deps.entityService.getEntity({
          entityType,
          id,
          visibilityScope: "restricted",
        }),
      ),
    );
    expect(records.map((record) => record?.visibility)).toEqual([
      "restricted",
      "restricted",
      "restricted",
    ]);
  });

  it("still knows what it wrote as its own once the record names the group", async () => {
    said = groupFirst(3);
    found = [learned(3, "Freelancers leave at the company field")];
    const share = async ({
      id,
    }: {
      id: string;
    }): Promise<{ replaced: string; hash: string }> => {
      const [stored] = await insights();
      if (stored?.id !== id) throw new Error("Not the insight");
      return { replaced: stored.contentHash, hash: "named" };
    };
    await pickUpChannel(
      { ...pickup(true), group: async () => ({ userIds: new Set(), share }) },
      CONVERSATION,
      "job-1",
    );
    const [stored] = await insights();
    expect((await deps.bookmarks.get(CONVERSATION))?.own).toEqual({
      [stored?.id ?? ""]: "named",
    });
  });

  it("counts a group's batch as done only once it is shared", async () => {
    said = groupFirst(3);
    found = [learned(3, "Freelancers leave at the company field")];
    const share = mock(async (): Promise<undefined> => {
      throw new Error("away");
    });
    const group = async (): ReturnType<ChannelPickupDeps["group"]> => ({
      userIds: new Set(),
      share,
    });
    const run = { ...pickup(true), group, claimTimeoutMs: 0 };
    await expect(pickUpChannel(run, CONVERSATION, "job-1")).rejects.toThrow(
      "away",
    );
    const bookmark = await deps.bookmarks.get(CONVERSATION);
    expect(bookmark?.processedThrough).toBe(0);

    share.mockImplementation(async () => undefined);
    await pickUpChannel(run, CONVERSATION, "job-2");
    expect(share).toHaveBeenCalledTimes(2);
    expect(await insights()).toHaveLength(1);
  });

  it("reads a room that changed hands as two, and neither sees the other's", async () => {
    said = groupFirst(2);
    const group = async (): ReturnType<ChannelPickupDeps["group"]> => ({
      userIds: new Set(),
      share: async (): Promise<undefined> => undefined,
    });

    await pickUpChannel({ ...pickup(true), group }, CONVERSATION, "job-1");

    const [first, second, ...rest] = extract.mock.calls.map((call) =>
      JSON.stringify(call),
    );
    expect(rest).toEqual([]);
    expect(first).toContain("Sign-ups dropped");
    expect(first).not.toContain("no company name to give");
    expect(second).toContain("no company name to give");
    expect(second).not.toContain("Sign-ups dropped");
    const bookmark = await deps.bookmarks.get(CONVERSATION);
    expect(bookmark?.processedThrough).toBe(3);
  });

  it("uses each audience's own channel name and reports the whole catch-up", async () => {
    said = groupFirst(2).map((one, index) => ({
      ...one,
      metadata: {
        ...one.metadata,
        source: {
          messageId: one.id,
          channelName: index < 2 ? "Board" : "Team",
        },
      },
    }));
    extract.mockResolvedValueOnce({
      claims: [learned(2, "Board finding", said)],
    });
    extract.mockResolvedValueOnce({
      claims: [learned(3, "Team finding", said)],
    });
    const share = mock(async (): Promise<undefined> => undefined);
    const result = await pickUpChannel(
      {
        ...pickup(true),
        group: async () => ({ userIds: new Set(), share }),
      },
      CONVERSATION,
      "job-1",
    );

    const stored = await insights();
    expect(
      stored.find((item) => item.visibility === "restricted")?.metadata
        .channelName,
    ).toBe("Board");
    expect(
      stored.find((item) => item.visibility === "shared")?.metadata.channelName,
    ).toBe("Team");
    expect(share).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({
      status: "processed",
      through: 3,
      insights: ["discord-1466-group-insight-2-1", "discord-1466-insight-3-1"],
    });
  });

  it("does not use a former group's room name as the team's fallback", async () => {
    said = groupFirst(2);
    await deps.bookmarks.set(CONVERSATION, { processedThrough: 2 });
    found = [learned(3, "Team finding", said)];
    await pickUpChannel(
      { ...pickup(true), contextSize: 0 },
      CONVERSATION,
      "job-1",
    );
    const [stored] = await insights();
    expect(stored?.visibility).toBe("shared");
    expect(stored?.metadata.channelName).toBeUndefined();
  });

  it("discards a late insight when another run has taken over", async () => {
    const held = {
      processedThrough: 0,
      claim: { through: 3, jobId: "job-2", at: new Date().toISOString() },
    };
    extract.mockImplementation(async () => {
      await deps.bookmarks.set(CONVERSATION, held);
      return { claims: [learned(3, "Late finding")] };
    });
    expect(await pickUpChannel(pickup(true), CONVERSATION, "job-1")).toEqual({
      status: "claimed-elsewhere",
    });
    expect(await insights()).toEqual([]);
    expect(await deps.bookmarks.get(CONVERSATION)).toEqual(held);
  });

  it("keeps nothing for a group that is gone", async () => {
    said = groupFirst(3);
    found = [learned(3, "Freelancers leave at the company field")];
    await pickUpChannel(pickup(true), CONVERSATION, "job-1");
    expect(extract).not.toHaveBeenCalled();
    expect(await insights()).toEqual([]);
    expect(await deps.bookmarks.get(CONVERSATION)).toMatchObject({
      processedThrough: 3,
      notices: [],
    });
  });

  it("asks for insights only when they are picked up, and writes none otherwise", async () => {
    found = [learned(3, "Freelancers leave at the company field")];

    const result = await pickUpChannel(pickup(false), CONVERSATION, "job-1");

    const [input] = extract.mock.calls[0] ?? [];
    expect(input.insights).toBe(false);
    expect(result).toEqual({
      status: "processed",
      through: 3,
      created: [],
      decisions: [],
    });
    expect(await insights()).toEqual([]);
  });

  it("numbers a decision and an insight from one message apart", async () => {
    const insight = learned(3, "Freelancers leave at the company field");
    found = [
      insight,
      { ...insight, kind: "decision", title: "Drop the field" },
    ];

    await pickUpChannel(pickup(true), CONVERSATION, "job-1");

    expect((await insights()).map(({ id }) => id)).toEqual([
      "discord-1466-insight-3-1",
    ]);
    const decisions = await harness.getEntityService().listEntities(
      {
        entityType: "decision",
        options: { filter: { visibilityScope: "restricted" } },
      },
      decisionSchema,
    );
    expect(decisions.map(({ id }) => id)).toEqual([
      "discord-1466-decision-3-1",
    ]);
  });

  it("supersedes its own insight when a later finding overturns it", async () => {
    const OLD = "discord-1466-insight-3-1";
    const NEW = "discord-1466-insight-4-1";
    found = [learned(3, "Freelancers leave at the company field")];
    await pickUpChannel(pickup(true), CONVERSATION, "job-1");
    said = later;
    found = [
      {
        ...learned(4, "The mail server dropped the sign-ups", later),
        replaces: { id: OLD, kind: "insight" },
      },
    ];

    await pickUpChannel(pickup(true), CONVERSATION, "job-2");

    const [input] = extract.mock.calls[1] ?? [];
    expect(input.recorded).toEqual([
      expect.objectContaining({ id: OLD, kind: "insight" }),
    ]);
    const stored = await insights();
    expect(stored.find(({ id }) => id === OLD)?.metadata).toMatchObject({
      status: "superseded",
      supersededBy: NEW,
    });
    expect(stored.find(({ id }) => id === NEW)?.metadata.status).toBe("active");
    expect(
      (await deps.bookmarks.get(CONVERSATION))?.notices?.at(-1)?.cards,
    ).toEqual([
      {
        id: NEW,
        kind: "insight",
        title: "The mail server dropped the sign-ups",
        sourceMessageId: "discord-4",
      },
      {
        id: OLD,
        kind: "insight",
        title: "Freelancers leave at the company field",
        sourceMessageId: "discord-4",
        change: "superseded",
      },
    ]);
  });
});
