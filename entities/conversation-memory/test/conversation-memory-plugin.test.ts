import { beforeEach, describe, expect, it, mock, spyOn } from "bun:test";
import {
  JOB_CHANNELS,
  spaceNoticeActionContract,
  spaceNoticeContract,
} from "@brains/contracts";
import { createActionItem } from "@brains/action-items";
import {
  SYSTEM_CHANNELS,
  CONVERSATION_MESSAGE_ADDED_CHANNEL,
} from "@brains/plugins";
import { channelBookmarks } from "../src/lib/channel-pickup/pickup";
import { channelPickupJob } from "../src/lib/channel-pickup/trigger";
import {
  createPluginHarness,
  type PluginTestHarness,
} from "@brains/plugins/test";
import { installConversationMemory } from "./conversation-memory-plugins";

describe("the conversation-memory package", () => {
  let harness: PluginTestHarness;

  beforeEach(() => {
    harness = createPluginHarness({ dataDir: "/tmp/test-datadir" });
  });

  it("registers memory entity readers without an automatic producer", async () => {
    const capabilities = await installConversationMemory(harness);

    expect(harness.getEntityService().getEntityTypes()).toContain("summary");
    expect(harness.getEntityService().getEntityTypes()).toContain("decision");
    expect(harness.getEntityService().getEntityTypes()).toContain(
      "action-item",
    );
    expect(capabilities.projectionRules).toBeUndefined();
    expect("projections" in capabilities).toBe(false);
  });

  it("retires the provenance fields decisions and action items no longer carry", async () => {
    await installConversationMemory(harness);
    const registry = harness.getEntityRegistry();
    const dropped = [
      "spaceId",
      "sourceSummaryId",
      "sourceMessageCount",
      "projectionVersion",
    ];

    expect(registry.getEntityTypeConfig("decision").retiredFields).toEqual(
      dropped,
    );
    // timeRange still reaches the parser, which makes its end capturedAt.
    expect(registry.getEntityTypeConfig("action-item")).toMatchObject({
      retiredFields: dropped,
      translatedFields: ["timeRange"],
    });
  });

  it("flattens stored action item and decision ids once startup content settles", async () => {
    await installConversationMemory(harness);
    const listSpy = spyOn(harness.getEntityService(), "listEntities");

    await harness.sendMessage(
      SYSTEM_CHANNELS.startupContentSettled,
      {},
      "shell",
      true,
    );

    const listed = listSpy.mock.calls.map((call) => call[0]);
    expect(listed).toContainEqual(
      expect.objectContaining({
        entityType: "action-item",
        options: { filter: { visibilityScope: "restricted" } },
      }),
    );
    expect(listed).toContainEqual(
      expect.objectContaining({
        entityType: "decision",
        options: { filter: { visibilityScope: "restricted" } },
      }),
    );
  });

  it("keeps action items out of system_create, so only a writer that sets their fields adds one", async () => {
    await installConversationMemory(harness);

    expect(
      harness.getEntityRegistry().getEntityTypeConfig("action-item")
        .actionPolicy,
    ).toEqual({ create: "never" });
  });

  it("registers the channel pickup job, which a brain with no spaces never queues", async () => {
    const queue = harness.getMockShell().getJobQueueService();
    const registerHandler = mock(queue.registerHandler);
    const enqueue = mock(queue.enqueue);
    harness.getMockShell().getJobQueueService = (): typeof queue => ({
      ...queue,
      registerHandler,
      enqueue,
    });
    await installConversationMemory(harness);

    await harness.sendMessage(
      SYSTEM_CHANNELS.startupContentSettled,
      {},
      "shell",
      true,
    );

    expect(registerHandler).toHaveBeenCalledWith(
      "conversation-memory:channel-action-items",
      expect.anything(),
      "conversation-memory",
    );
    expect(enqueue).not.toHaveBeenCalled();
  });

  it.each(["enabled", "paused"] as const)(
    "follows %s pickup policy without widening the operator's spaces",
    async (ownerAutomation) => {
      const shell = harness.getMockShell();
      shell.getSpaces = (): string[] => ["discord:1466"];
      await installConversationMemory(harness, { ownerAutomation });
      for (const spaceId of ["discord:1466", "discord:9999"]) {
        await harness.sendMessage(CONVERSATION_MESSAGE_ADDED_CHANNEL, {
          conversationId: spaceId,
          messageId: "m1",
          role: "user",
          content: "Plan a meetup",
          metadata: { spaceId },
          timestamp: new Date().toISOString(),
        });
      }
      const jobs = await shell.getJobQueueService().getActiveJobs();
      expect(
        jobs
          .filter((job) => job.type.endsWith("channel-action-items"))
          .map((job) => JSON.parse(job.data)),
      ).toEqual(
        ownerAutomation === "enabled"
          ? [{ conversationId: "discord:1466" }]
          : [],
      );
    },
  );

  describe("posting channel notices", () => {
    const ROOM = "discord-discord:guild-1:1466";
    // As the conversation service stores it.
    const room = {
      id: ROOM,
      sessionId: ROOM,
      interfaceType: "discord",
      channelId: "discord:guild-1:1466",
      personId: null,
      started: "2026-10-23T09:00:00.000Z",
      lastActive: "2026-10-23T09:00:00.000Z",
      created: "2026-10-23T09:00:00.000Z",
      updated: "2026-10-23T09:00:00.000Z",
      metadata: null,
    };
    const pending = {
      key: "1-5",
      cards: [{ id: "card-1", title: "Book the venue" }],
    };

    async function brainWithPendingNotice(): Promise<ReturnType<typeof mock>> {
      const shell = harness.getMockShell();
      const conversations = shell.getConversationService();
      shell.getConversationService = (): typeof conversations => ({
        ...conversations,
        getConversation: async (id) => (id === ROOM ? room : null),
        listConversations: async () => [room],
      });
      await channelBookmarks(shell.getRuntimeState()).set(ROOM, {
        processedThrough: 5,
        notices: [pending],
      });
      const posted = mock(() => ({
        success: true,
        data: { messageId: "notice-1" },
      }));
      harness.subscribe(spaceNoticeContract.name, posted);
      await installConversationMemory(harness);
      // The card the notice announces, still on the board.
      await createActionItem(
        { entityService: harness.getEntityService(), visibility: "shared" },
        {
          id: "card-1",
          title: "Book the venue",
          text: "Book the venue.",
          actor: { kind: "user", userId: "usr_jo" },
          origin: {
            kind: "conversation",
            conversationId: ROOM,
            interfaceType: "discord",
            channelId: "discord:guild-1:1466",
          },
        },
      );
      return posted;
    }

    async function notices(): Promise<unknown> {
      const bookmark = await channelBookmarks(
        harness.getMockShell().getRuntimeState(),
      ).get(ROOM);
      return bookmark?.notices;
    }

    it("posts a conversation's notices when its pickup finishes", async () => {
      const posted = await brainWithPendingNotice();

      await harness.sendMessage(
        JOB_CHANNELS.progress,
        {
          id: "job-1",
          type: "job",
          status: "completed",
          metadata: {
            rootJobId: "job-1",
            ...channelPickupJob(ROOM).options.metadata,
          },
          jobDetails: {
            jobType: "conversation-memory:channel-action-items",
            priority: 0,
            retryCount: 0,
          },
        },
        "job-progress-monitor",
        true,
      );

      expect(posted).toHaveBeenCalledTimes(1);
      expect(await notices()).toEqual([
        { ...pending, postedMessageId: "notice-1" },
      ]);
    });

    it("posts a notice of a decision that is still recorded, and none of one deleted since", async () => {
      const posted = await brainWithPendingNotice();
      await harness.getEntityService().createEntity({
        entity: {
          id: "decision-kept",
          entityType: "decision",
          visibility: "shared",
          content: "# Drop the company field\n\nThe form no longer asks.",
          metadata: {
            conversationId: ROOM,
            channelId: "discord:guild-1:1466",
            interfaceType: "discord",
            status: "active",
          },
        },
      });
      await channelBookmarks(harness.getMockShell().getRuntimeState()).set(
        ROOM,
        {
          processedThrough: 5,
          notices: [
            {
              key: "1-5",
              cards: [
                {
                  id: "decision-kept",
                  kind: "decision",
                  title: "Drop the company field",
                },
                {
                  id: "decision-deleted",
                  kind: "decision",
                  title: "Keep the email field",
                },
              ],
            },
          ],
        },
      );

      await harness.sendMessage(
        SYSTEM_CHANNELS.startupContentSettled,
        {},
        "shell",
        true,
      );

      expect(posted).toHaveBeenCalledTimes(1);
      expect(posted.mock.calls[0]?.[0]).toMatchObject({
        payload: {
          title: "Decision recorded",
          lines: ["Decision: Drop the company field"],
          actions: [
            { label: "Undo: Drop the company field", value: "decision-kept" },
          ],
        },
      });
    });

    it("answers an Undo on a notice it posted with the notice as it now reads", async () => {
      await brainWithPendingNotice();
      await harness.sendMessage(
        SYSTEM_CHANNELS.startupContentSettled,
        {},
        "shell",
        true,
      );

      const answer = await harness.sendMessage(
        spaceNoticeActionContract.name,
        {
          conversationId: ROOM,
          noticeMessageId: "notice-1",
          value: "card-1",
          by: "Mira",
        },
        "chat",
      );

      expect(answer).toEqual({
        title: "Added to the board",
        lines: ["~~Book the venue~~ · removed by Mira"],
        actions: [],
      });
    });

    it("posts notices a restart left pending", async () => {
      const posted = await brainWithPendingNotice();

      await harness.sendMessage(
        SYSTEM_CHANNELS.startupContentSettled,
        {},
        "shell",
        true,
      );

      expect(posted).toHaveBeenCalledTimes(1);
      expect(await notices()).toEqual([
        { ...pending, postedMessageId: "notice-1" },
      ]);
    });
  });

  it("keeps summaries out of entity projection", async () => {
    await installConversationMemory(harness);

    expect(
      harness.getEntityRegistry().getEntityTypeConfig("summary"),
    ).toMatchObject({
      projectionSource: false,
      projectionSourceRole: "excluded",
    });
  });

  it("registers Memory's read, plus templates and datasource", async () => {
    const capabilities = await installConversationMemory(harness);

    expect(capabilities.tools.map(({ name }) => name)).toEqual([
      "conversation-memory_list",
    ]);
    expect(
      Array.from(harness.getTemplates().keys()).some((name) =>
        name.includes("summary-list"),
      ),
    ).toBe(true);
    expect(
      Array.from(harness.getTemplates().keys()).some((name) =>
        name.includes("summary-detail"),
      ),
    ).toBe(true);
    expect(
      Array.from(harness.getDataSources().keys()).some((id) =>
        id.includes("conversation-memory"),
      ),
    ).toBe(true);
  });
});
