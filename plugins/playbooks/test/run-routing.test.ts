import { describe, expect, it, mock } from "bun:test";
import {
  actionItemRevision,
  actionItemSchema,
  type ActionItemEntity,
} from "@brains/action-items";
import {
  agentActionContract,
  agentContextContract,
  type AgentContextItem,
} from "@brains/contracts";
import { SYSTEM_CHANNELS } from "@brains/plugins";
import {
  createPluginHarness,
  createTempDataDir,
  expectSuccess,
} from "@brains/plugins/test";
import { computeContentHash } from "@brains/utils/hash";
import {
  playbookStatusResponseSchema,
  type GoalCheckInput,
  type PlaybookStatusResponse,
} from "../src";
import { playbookRunSchema, type PlaybookRun } from "../src/run-store";
import { createPlaybooksPlugins } from "./playbooks-plugins";

/** Which run a turn, write, context request, progress view or call belongs to. */

type Level = "admin" | "trusted" | "public";
type Harness = ReturnType<typeof createPluginHarness>;
type ToolResult = Awaited<ReturnType<Harness["executeTool"]>>;

const chat = "chat";

const capture = `---
title: Capture
audience: admin
---

Keep one idea.

## Save it

Say: What's the idea?

Done when:

- Created: note

## Finish

Saved.
`;

interface Fixture {
  harness: Harness;
  runs: () => Promise<PlaybookRun[]>;
  runOf: (playbookId: string) => Promise<PlaybookRun>;
  manage: (
    input: Record<string, unknown>,
    caller?: { conversationId?: string; userPermissionLevel?: Level },
  ) => Promise<ToolResult>;
  start: (playbookId: string) => Promise<PlaybookStatusResponse>;
  context: (
    userPermissionLevel?: Level,
    phase?: "confirmation",
  ) => Promise<AgentContextItem[]>;
  reply: (options?: {
    level?: Level;
    retrieved?: { entityType: string; entityId: string; revision: string }[];
  }) => Promise<void>;
  created: (entityType: string, level?: Level) => Promise<void>;
  guide: (id: string, markdown: string) => void;
  editGuide: (id: string) => Promise<void>;
}

function data(result: ToolResult): PlaybookStatusResponse {
  expectSuccess(result);
  return playbookStatusResponseSchema.parse(result.data);
}

async function fixture(): Promise<Fixture> {
  const harness = createPluginHarness({
    dataDir: await createTempDataDir("brains-run-routing-"),
  });
  for (const id of ["action-board", "opportunity"]) {
    harness.getMockShell().registerPlugin({
      id,
      type: "service",
      packageName: `@brains/${id}`,
      version: "1.0.0",
      register: async () => ({
        tools: [],
        resources: [],
        commands: [],
        handlers: [],
      }),
    });
  }
  const evaluate = mock(async (_input: GoalCheckInput) => ({
    met: true,
    reason: "Delivered",
  }));
  for (const plugin of createPlaybooksPlugins(
    {},
    { goalCheck: { evaluate } },
  )) {
    await harness.installPlugin(plugin);
  }
  await harness.sendMessage(
    SYSTEM_CHANNELS.startupContentSettled,
    {},
    "shell",
    true,
  );
  const runs = async (): Promise<PlaybookRun[]> =>
    (
      await harness
        .getMockShell()
        .getRuntimeState()
        .scoped({ namespace: "playbooks.runs", schema: playbookRunSchema })
        .list()
    ).map(({ value }) => value);
  const manage: Fixture["manage"] = (
    input,
    caller = { conversationId: chat },
  ) => harness.executeTool("playbook_manage", input, caller);
  const guide = (id: string, content: string): void => {
    harness.addEntities([
      {
        id,
        entityType: "playbook",
        content,
        contentHash: computeContentHash(content),
        metadata: {
          title: "Capture",
          status: "active",
          audience: content.includes("audience: trusted") ? "trusted" : "admin",
          completionMode: "agent-confirmed",
        },
      },
    ]);
  };
  let messages = 0;
  return {
    harness,
    runs,
    runOf: async (playbookId): Promise<PlaybookRun> => {
      const run = (await runs()).find((item) => item.playbookId === playbookId);
      if (!run) throw new Error(`No run of ${playbookId}`);
      return run;
    },
    manage,
    start: async (playbookId): Promise<PlaybookStatusResponse> =>
      data(await manage({ action: "start", playbookId })),
    context: async (
      userPermissionLevel = "admin",
      phase,
    ): Promise<AgentContextItem[]> =>
      agentContextContract.response.parse(
        await harness.sendMessage(agentContextContract.name, {
          conversationId: chat,
          message: "What now?",
          interfaceType: "web-chat",
          userPermissionLevel,
          phase,
        }),
      ).items,
    reply: async ({ level = "admin", retrieved = [] } = {}): Promise<void> => {
      messages += 1;
      const timestamp = new Date(Date.now() + 1000).toISOString();
      await harness.sendMessage(
        "conversation:messageAdded",
        {
          conversationId: chat,
          messageId: `answer-${messages}`,
          role: "assistant",
          content: "Resolve room access first.",
          timestamp,
          metadata: {
            userPermissionLevel: level,
            assistantTurn: { startedAt: timestamp, retrieved },
          },
        },
        "conversation-service",
        true,
      );
    },
    created: async (entityType, level = "admin"): Promise<void> => {
      await harness.sendMessage(
        "entity:created",
        {
          entityType,
          entityId: "saved",
          conversationId: chat,
          userPermissionLevel: level,
        },
        "entity-service",
        true,
      );
    },
    guide,
    editGuide: async (id): Promise<void> => {
      const stored = await harness.getEntityService().getEntity({
        entityType: "playbook",
        id,
        visibilityScope: "restricted",
        source: true,
      });
      if (!stored) throw new Error(`No guide ${id}`);
      const content = `${stored.content}\nThanks for your time.\n`;
      harness.addEntities([
        { ...stored, content, contentHash: computeContentHash(content) },
      ]);
    },
  };
}

// Run ids are random and the store lists by id. Enough rounds that a pick by
// storage order cannot pass by luck.
const rounds = Array.from({ length: 8 }, (_, round) => round);

describe("a paused review beside another guide", () => {
  it.each(rounds)(
    "gives a write to the guide whose step it proves (%i)",
    async () => {
      const test = await fixture();
      test.guide("capture", capture);
      await test.start("board-review");
      await test.start("capture");
      await test.created("note");
      expect((await test.runOf("capture")).status).toBe("completed");
      expect(await test.runOf("board-review")).toMatchObject({
        status: "active",
        evidence: [],
      });
    },
  );

  it("credits a write that could prove two guides to neither", async () => {
    const test = await fixture();
    test.guide("capture", capture);
    test.guide("second", capture);
    await test.start("capture");
    await test.start("second");
    await test.created("note");
    expect((await test.runs()).map(({ status }) => status)).toEqual([
      "active",
      "active",
    ]);
  });

  it.each(rounds)(
    "gives the model both, and Studio the guide's progress (%i)",
    async () => {
      const test = await fixture();
      test.guide("capture", capture);
      await test.start("board-review");
      const { activeRun } = await test.start("capture");
      const items = await test.context();
      expect(items.map(({ title }) => title).sort()).toEqual([
        "Capture — state: Save it",
        "Task review",
      ]);
      const progress = await test.harness.sendMessage("playbooks:progress", {
        conversationId: chat,
        userPermissionLevel: "admin",
      });
      expect(progress).toMatchObject({ runId: activeRun?.id });
      const closed = agentActionContract.response.parse(
        await test.harness.sendMessage(agentActionContract.name, {
          conversationId: chat,
          interfaceType: "web-chat",
          channelName: "Web Chat",
          userPermissionLevel: "admin",
          isAnchor: true,
          action: {
            type: "event",
            event: "EXIT_PLAYBOOK",
            runId: activeRun?.id,
          },
        }),
      );
      expect(closed?.text).toContain("Playbook closed");
      expect((await test.runOf("board-review")).status).toBe("active");
    },
  );

  it("finds the run an event was issued from by its step", async () => {
    const test = await fixture();
    test.guide("capture", capture);
    await test.start("board-review");
    const { currentState } = await test.start("capture");
    const exited = await test.manage({
      action: "send-event",
      event: "EXIT_PLAYBOOK",
      fromState: currentState?.id,
    });
    expect(data(exited).activeRun).toMatchObject({
      playbookId: "capture",
      status: "dismissed",
    });
    expect((await test.runOf("board-review")).status).toBe("active");
  });
});

describe("a review asked for where it cannot be delivered", () => {
  it("starts nothing without a conversation and says where to ask", async () => {
    const test = await fixture();
    await test.start("board-review");
    const refused = await test.manage(
      { action: "start", playbookId: "board-review" },
      {},
    );
    expect(refused).toMatchObject({
      success: false,
      error: expect.stringContaining("private chat"),
    });
    expect(await test.runs()).toHaveLength(1);
  });

  it("answers in a shared place itself, so the reason is not hidden there", async () => {
    const test = await fixture();
    const tool = test.harness
      .getCapabilities()
      .tools.find(({ name }) => name === "playbook_manage");
    expect(tool?.keepsToPlace).toBe(true);
    for (const input of [
      { action: "start", playbookId: "board-review" },
      { action: "status", playbookId: "board-review" },
    ]) {
      expect(
        await test.manage(input, {
          conversationId: chat,
          userPermissionLevel: "trusted",
        }),
      ).toMatchObject({
        success: false,
        error: expect.stringContaining("private chat"),
      });
    }
    expect(await test.runs()).toEqual([]);
  });

  it("does not hand an ordinary guide another conversation's run", async () => {
    const test = await fixture();
    test.guide("capture", capture);
    const mine = await test.start("capture");
    const other = data(
      await test.manage({ action: "start", playbookId: "capture" }, {}),
    );
    expect(other.activeRun?.id).not.toBe(mine.activeRun?.id);
  });
});

describe("a guide edited while its run is open", () => {
  it("says the guide changed instead of describing work that cannot count", async () => {
    const test = await fixture();
    await test.start("board-review");
    await test.editGuide("board-review");
    const status = data(
      await test.manage({ action: "status", playbookId: "board-review" }),
    );
    expect(status.activeRun?.status).toBe("active");
    expect(status.guidance).toContain("changed");
    expect(status.guidance).not.toContain("Not yet");
    expect(status.currentState).toBeUndefined();
    const [item] = await test.context();
    expect(item?.content).toContain("changed");
    expect(item?.content).not.toContain("Not yet");
  });

  it("starts over with the guide as it now is", async () => {
    const test = await fixture();
    const before = await test.start("board-review");
    await test.editGuide("board-review");
    const after = await test.start("board-review");
    expect(after.activeRun?.id).not.toBe(before.activeRun?.id);
    expect(after.guidance).toContain("changed");
    const runs = await test.runs();
    expect(runs.find(({ id }) => id === before.activeRun?.id)?.status).toBe(
      "dismissed",
    );
    await test.reply();
    const done = (await test.runs()).find(
      ({ id }) => id === after.activeRun?.id,
    );
    expect(done?.status).toBe("completed");
  });
});

describe("a card opened on the board", () => {
  const card = (
    status: "blocked" | "done",
    dueDate?: string,
  ): ActionItemEntity =>
    actionItemSchema.parse({
      id: "room",
      entityType: "action-item",
      visibility: "restricted",
      content: "# Action item: Confirm the room\n\nWaiting for the venue.",
      contentHash: computeContentHash(`${status} ${dueDate}`),
      created: "2026-12-01T09:00:00.000Z",
      updated: "2026-12-01T09:00:00.000Z",
      metadata: {
        status,
        origin: "board",
        capturedAt: "2026-12-01T09:00:00.000Z",
        ...(dueDate ? { dueDate } : {}),
      },
    });

  it("shows in the next review what changed on it since", async () => {
    const test = await fixture();
    const read = card("blocked");
    test.harness.addEntities([read]);
    await test.start("board-review");
    await test.reply({
      retrieved: [
        {
          entityType: "action-item",
          entityId: "room",
          revision: actionItemRevision(read),
        },
      ],
    });
    const { id } = await test.runOf("board-review");
    test.harness.addEntities([card("done", "2027-01-08")]);
    const again = await test.manage({
      action: "start",
      playbookId: "board-review",
      repeatAfter: id,
    });
    expect(data(again).sinceLastReview?.records).toEqual([
      {
        entityType: "action-item",
        entityId: "room",
        before: { status: "blocked" },
        now: { status: "done", dueDate: "2027-01-08" },
        changed: ["status", "dueDate"],
      },
    ]);
  });
});

describe("a repeat review that was abandoned", () => {
  const retrieved = [
    { entityType: "action-item", entityId: "room", revision: "first" },
  ];

  it("still compares the next one with the last completed review", async () => {
    const test = await fixture();
    test.harness.addEntities([
      {
        id: "room",
        entityType: "action-item",
        contentHash: "first",
        content: "Room access",
        metadata: {
          status: "blocked",
          origin: "board",
          capturedAt: "2026-12-01T09:00:00.000Z",
        },
      },
    ]);
    await test.start("board-review");
    await test.reply({ retrieved });
    const completed = await test.runOf("board-review");
    expect(completed.status).toBe("completed");
    const abandon = async (): Promise<void> => {
      expectSuccess(
        await test.manage({ action: "send-event", event: "EXIT_PLAYBOOK" }),
      );
    };
    const repeat = {
      action: "start",
      playbookId: "board-review",
      repeatAfter: completed.id,
    };
    const compared = {
      completedAt: completed.completedAt,
      records: [{ entityId: "room", changed: [] }],
    };
    expect(data(await test.manage(repeat)).sinceLastReview).toMatchObject(
      compared,
    );
    await abandon();
    expect(data(await test.manage(repeat)).sinceLastReview).toMatchObject(
      compared,
    );
    await abandon();
    expect((await test.start("board-review")).sinceLastReview).toMatchObject(
      compared,
    );
  });

  it("names the review a wrong repeat should have named", async () => {
    const test = await fixture();
    await test.start("board-review");
    await test.reply();
    const { id } = await test.runOf("board-review");
    expect(
      await test.manage({
        action: "start",
        playbookId: "board-review",
        repeatAfter: "wrong",
      }),
    ).toMatchObject({
      success: false,
      code: "invalid_input",
      error: expect.stringContaining(id),
    });
  });

  it("takes the review's own name as its last completed run", async () => {
    const test = await fixture();
    await test.start("board-review");
    await test.reply();
    const first = await test.runOf("board-review");
    const again = async (): Promise<PlaybookStatusResponse["activeRun"]> =>
      data(
        await test.manage({
          action: "start",
          playbookId: "board-review",
          repeatAfter: "board-review",
        }),
      ).activeRun;
    const second = await again();
    expect(second).toMatchObject({ status: "active" });
    expect(second?.id).not.toBe(first.id);

    // Sent twice, it continues the repeat rather than starting a third.
    expect((await again())?.id).toBe(second?.id ?? "");
  });
});

describe("a status call for a run that does not exist", () => {
  it.each([
    ["alone", {}],
    ["with its guide", { playbookId: "capture" }],
    ["with a lifecycle", { lifecycle: "onboarding" }],
  ])("says so instead of answering with another run, %s", async (_, scope) => {
    const test = await fixture();
    test.guide("capture", capture);
    await test.start("capture");
    expect(
      await test.manage({ action: "status", runId: "gone", ...scope }),
    ).toMatchObject({
      success: false,
      error: "Playbook run not found: gone",
    });
  });

  it("says the same outside every conversation", async () => {
    const test = await fixture();
    expect(
      await test.manage({ action: "status", runId: "gone" }, {}),
    ).toMatchObject({
      success: false,
      error: "Playbook run not found: gone",
    });
  });

  it("does not tell a run they may not read from one that is not there", async () => {
    const test = await fixture();
    test.guide("capture", capture);
    const { activeRun } = await test.start("capture");
    expect(
      await test.manage(
        { action: "status", runId: activeRun?.id },
        { conversationId: chat, userPermissionLevel: "trusted" },
      ),
    ).toMatchObject({
      success: false,
      error: `Playbook run not found: ${activeRun?.id}`,
    });
  });

  it("takes a guide's own name as that guide's run, not another's", async () => {
    const test = await fixture();
    test.guide("capture", capture);
    test.guide("second", capture);
    const { activeRun } = await test.start("capture");
    await test.start("second");
    const status = data(
      await test.manage({ action: "status", runId: "capture" }),
    );
    expect(status.activeRun?.id).toBe(activeRun?.id);
  });
});

describe("a caller below a guide's audience", () => {
  it.each(["trusted", "public"] as const)(
    "neither hears of nor advances an admin's runs at %s level",
    async (level) => {
      const test = await fixture();
      test.guide("capture", capture);
      await test.start("board-review");
      await test.start("capture");
      expect(await test.context(level)).toEqual([]);
      await test.reply({ level });
      await test.created("note", level);
      const status = await test.manage(
        { action: "status" },
        { conversationId: chat, userPermissionLevel: level },
      );
      expect(status).toMatchObject({ success: false });
      expect(JSON.stringify(status)).not.toContain("capture");
      for (const run of await test.runs()) {
        expect(run).toMatchObject({ status: "active", evidence: [] });
      }
    },
  );

  it("may follow a guide written for their level", async () => {
    const test = await fixture();
    test.guide(
      "capture",
      capture.replace("audience: admin", "audience: trusted"),
    );
    await test.start("capture");
    expect(await test.context("trusted")).toHaveLength(1);
    expect(await test.context("public")).toEqual([]);
    await test.created("note", "trusted");
    expect((await test.runOf("capture")).status).toBe("completed");
  });
});
