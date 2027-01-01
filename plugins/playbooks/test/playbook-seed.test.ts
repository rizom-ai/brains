import { describe, expect, it } from "bun:test";
import { SYSTEM_CHANNELS } from "@brains/plugins";
import { agentContextContract, playbookSeedContract } from "@brains/contracts";
import {
  createPluginHarness,
  createServicePluginContext,
  createTempDataDir,
} from "@brains/plugins/test";
import { createPlaybookContent, parsePlaybookBody } from "../src";
import { playbookStatusResponseSchema } from "../src/lib/status";
import { playbookRunSchema, type PlaybookRun } from "../src/run-store";
import { createPlaybooksPlugins } from "./playbooks-plugins";

/**
 * The playbook type's steward plants a playbook another package bundles, as
 * onboarding bundles its own: only where no playbook with that id exists at
 * any visibility, so a seed never overwrites what an owner wrote.
 */

// A playbook as a package bundles it: valid markdown the playbook type reads.
const bundled = createPlaybookContent(
  {
    title: "Bundled Guide",
    status: "active",
    audience: "admin",
    completionMode: "agent-confirmed",
  },
  {
    purpose: "Guide a first step.",
    operatingRules: ["Ask one question at a time."],
    initialState: "welcome",
    states: [
      {
        id: "welcome",
        title: "Welcome",
        instructions: ["Say hello."],
        requiredDetails: [],
        doneWhen: ["Greeted."],
        transitions: [],
      },
    ],
    finalStates: ["welcome"],
    nextPrompts: [],
  },
);

async function installPlaybook(
  ...capabilities: string[]
): Promise<ReturnType<typeof createPluginHarness>> {
  const harness = createPluginHarness({
    dataDir: await createTempDataDir("brains-playbook-seed-"),
  });
  for (const capability of capabilities) {
    harness.getMockShell().registerPlugin({
      id: capability,
      type: "service",
      packageName: `@brains/${capability}`,
      version: "1.0.0",
      register: async () => ({
        tools: [],
        resources: [],
        commands: [],
        handlers: [],
      }),
    });
  }
  // The playbooks package stewards the type: both its plugins install.
  for (const plugin of createPlaybooksPlugins(
    {},
    {
      goalCheck: {
        evaluate: async () => ({ met: true, reason: "Review delivered" }),
      },
    },
  )) {
    await harness.installPlugin(plugin);
  }
  return harness;
}

describe("operational reviews", () => {
  const reviews = [
    ["unified-inbox", "inbox-review"],
    ["opportunity", "opportunity-review"],
    ["action-board", "board-review"],
  ] as const;

  it.each(["startedRunId", "checkedRunId"] as const)(
    "routes overlapping reviews by %s, never storage order",
    async (field) => {
      const harness = await installPlaybook("action-board", "opportunity");
      await harness.sendMessage(
        SYSTEM_CHANNELS.startupContentSettled,
        {},
        "shell",
        true,
      );
      const store = harness
        .getMockShell()
        .getRuntimeState()
        .scoped({ namespace: "playbooks.runs", schema: playbookRunSchema });
      const conversationId = "overlap";
      for (const playbookId of ["opportunity-review", "board-review"]) {
        await harness.executeTool(
          "playbook_manage",
          { action: "start", playbookId },
          { conversationId },
        );
      }
      const active = async (): Promise<PlaybookRun[]> =>
        (await store.list()).map((row) => row.value);
      const [first, second] = await active();
      if (!first || !second) throw new Error("Missing concurrent runs");
      const reply = async (
        messageId: string,
        tools: { ok: boolean; startedRunId?: string; checkedRunId?: string }[],
        work = true,
      ): Promise<void> => {
        const timestamp = new Date(Date.now() + 1000).toISOString();
        await harness.sendMessage(
          "conversation:messageAdded",
          {
            conversationId,
            messageId,
            role: "assistant",
            content: "A priority.",
            timestamp,
            metadata: {
              userPermissionLevel: "admin",
              assistantTurn: {
                startedAt: timestamp,
                retrieved: [],
                toolCalls: [
                  ...tools.map((t) => ({ toolName: "playbook_manage", ...t })),
                  ...(work ? [{ toolName: "system_get", ok: true }] : []),
                ],
              },
            },
          },
          "conversation-service",
          true,
        );
      };
      const target = { ok: true, checkedRunId: second.id };
      await reply("untargeted", []);
      await reply("ambiguous", [target, { ok: true, checkedRunId: first.id }]);
      await reply("foreign", [{ ok: true, startedRunId: "foreign" }]);
      await reply("failed", [{ ok: false, startedRunId: second.id }]);
      await reply("progress", [target], false);
      expect((await active()).map((run) => run.evidence.length)).toEqual([
        0, 0,
      ]);
      await reply("resumed", [{ ok: true, [field]: second.id }]);
      expect(
        (await active()).find((run) => run.id === second.id),
      ).toMatchObject({
        status: "completed",
        evidence: [{ data: { messageId: "resumed" } }],
      });
      await reply("stale", [target]);
      expect((await active()).find((run) => run.id === first.id)).toMatchObject(
        {
          status: "active",
          evidence: [],
        },
      );
      await reply("started", [{ ok: true, startedRunId: first.id }]);
      expect((await active()).find((run) => run.id === first.id)).toMatchObject(
        {
          status: "completed",
          evidence: [{ data: { messageId: "started" } }],
        },
      );
    },
  );

  for (const [pluginId, playbookId] of reviews) {
    it(`reuses a completed ${playbookId} until a fresh review names that completion`, async () => {
      const [otherPlugin, otherReview] =
        pluginId === "action-board" ? reviews[0] : reviews[2];
      const harness = await installPlaybook(pluginId, otherPlugin);
      await harness.sendMessage(
        SYSTEM_CHANNELS.startupContentSettled,
        {},
        "shell",
        true,
      );
      const store = harness
        .getMockShell()
        .getRuntimeState()
        .scoped({ namespace: "playbooks.runs", schema: playbookRunSchema });
      const conversationId = "review";
      const start = (
        repeatAfter?: string,
        conversation = conversationId,
        guide = playbookId,
      ): ReturnType<typeof harness.executeTool> =>
        harness.executeTool(
          "playbook_manage",
          {
            action: "start",
            playbookId: guide,
            ...(repeatAfter ? { repeatAfter } : {}),
          },
          { conversationId: conversation },
        );
      const reply = async (
        messageId: string,
        tools: string[] = [],
        content = "Resolve the dependency first.",
      ): Promise<void> => {
        const timestamp = new Date(Date.now() + 1000).toISOString();
        await harness.sendMessage(
          "conversation:messageAdded",
          {
            conversationId,
            messageId,
            role: "assistant",
            content,
            timestamp,
            metadata: {
              userPermissionLevel: "admin",
              assistantTurn: {
                startedAt: timestamp,
                retrieved: [],
                toolCalls: tools.map((toolName) => ({ toolName, ok: true })),
              },
            },
          },
          "conversation-service",
          true,
        );
      };
      const status = (): ReturnType<typeof harness.executeTool> =>
        harness.executeTool(
          "playbook_manage",
          { action: "status", playbookId },
          { conversationId },
        );
      const unstarted = await status();
      expect(unstarted).toMatchObject({
        success: true,
        data: {
          playbook: { id: playbookId, status: "active" },
          guidance: expect.stringContaining("no record of this review"),
        },
      });
      expect(unstarted).not.toHaveProperty("data.activeRun");
      const started = await start();
      const active = await status();
      const pendingCheck = expect.stringContaining("checked after you reply");
      for (const result of [started, active]) {
        expect(result).toMatchObject({ data: { guidance: pendingCheck } });
      }
      expect(started).toMatchObject({
        data: {
          guidance: expect.stringContaining(
            "Never send an event to record a read",
          ),
        },
      });
      expect(active).toMatchObject({
        success: true,
        data: {
          activeRun: { status: "active" },
          guidance: expect.stringContaining("concrete next action"),
        },
      });
      // Even an always-positive judge must not close a review on a status check.
      await reply(
        "progress",
        ["playbook_manage"],
        "Not yet. We still need to check what's blocked to choose a priority.",
      );
      expect(await status()).toMatchObject({
        data: { activeRun: { status: "active", evidence: [] } },
      });
      await reply("first", ["playbook_manage", "system_get"]);
      const before = await store.list();
      const id = before[0]?.value.id;
      if (!id || before[0]?.value.status !== "completed")
        throw new Error("Missing completed review");
      expect(await status()).toMatchObject({
        success: true,
        data: {
          activeRun: { id, status: "completed" },
          guidance: expect.stringContaining("review is complete"),
        },
      });
      const context = async (
        userPermissionLevel: string,
        conversation = conversationId,
        phase?: "confirmation",
      ): Promise<string[]> => {
        const response = agentContextContract.response.parse(
          await harness.sendMessage(agentContextContract.name, {
            conversationId: conversation,
            message: "What if we changed it?",
            interfaceType: "web-chat",
            userPermissionLevel,
            phase,
          }),
        );
        return response.items.map((item) => item.content);
      };
      const handoff = await context("admin");
      expect(handoff[0]).toContain(playbookId);
      expect(handoff[0]).not.toContain("Resolve the dependency");
      // The guide's own text is out of sight once the review is finished: what
      // it asks of a follow-up has to be said here.
      expect(handoff[0]?.includes("Name the task and its owner")).toBe(
        playbookId === "board-review",
      );
      // Nothing makes the brain return on a day: "I'll check back on Thursday"
      // left someone waiting for a message that never comes.
      expect(handoff[0]?.includes("Never say you will check back")).toBe(
        playbookId === "board-review",
      );
      expect(await context("trusted")).toEqual([]);
      expect(await context("admin", "unrelated")).toEqual([]);
      expect(await context("admin", conversationId, "confirmation")).toEqual(
        [],
      );
      const reused = await start();
      expect(reused).not.toHaveProperty("data.currentState");
      expect(reused).not.toHaveProperty("data.activeRun");
      expect(reused).not.toHaveProperty("data.completedReview.evidence");
      expect(reused).toMatchObject({
        success: true,
        data: {
          completedReview: { id, playbookId, status: "completed" },
          guidance: expect.stringContaining("repeatAfter"),
        },
      });
      expect(await start(id, "unrelated")).toMatchObject({ success: false });
      expect(await start("wrong")).toMatchObject({
        success: false,
        code: "invalid_input",
      });
      expect(await start(id, conversationId, otherReview)).toMatchObject({
        success: false,
      });
      expect(await store.list()).toEqual(before);
      await Promise.all([start(id), start(id)]);
      const runs = await store.list();
      expect(runs).toHaveLength(2);
      const resumed = runs.find((row) => row.value.id !== id)?.value;
      if (!resumed) throw new Error("Missing repeated review");
      expect(resumed.status).toBe("active");
      // The agent can pick the procedure back up, but it isn't a standing
      // instruction to read records on unrelated turns.
      const [pending] = await context("admin");
      expect(pending).toContain("Not yet. We still need to");
      expect(pending).toContain("instructions from status");
      expect(pending).toEqual(pendingCheck);
      expect(pending).not.toContain("State instructions:");
      expect(pending).not.toContain("Goal status:");
      const current = await status();
      if (!("data" in current)) throw new Error("Missing review status");
      const { currentState } = playbookStatusResponseSchema.parse(current.data);
      if (!currentState) throw new Error("Missing review step");
      expect(currentState.doneWhen.length).toBeGreaterThan(0);
      for (const outcome of currentState.doneWhen) {
        expect(pending).toContain(outcome);
      }
      expect(current).toMatchObject({
        data: {
          activeRun: { id: resumed.id, playbookId },
          currentState: {
            instructions: expect.arrayContaining([expect.any(String)]),
          },
        },
      });
      await reply("second");
      expect(await start(id)).toMatchObject({ success: false });
      expect(await store.list()).toHaveLength(2);
      expect(await start(undefined, conversationId, otherReview)).toMatchObject(
        {
          success: true,
          data: { activeRun: { playbookId: otherReview, status: "active" } },
        },
      );
      expect(await start(undefined, "unrelated")).toMatchObject({
        success: true,
        data: { activeRun: { status: "active" } },
      });
    });

    it(`checks intent only for a proposed repeat of ${playbookId} in chat`, async () => {
      const harness = await installPlaybook(pluginId);
      const check = harness
        .getCapabilities()
        .tools.find((t) => t.name === "playbook_manage")?.agentRequest;
      if (!check) throw new Error("Missing repeat request check");
      const start = { action: "start", playbookId };
      expect(check(start)).toBeUndefined();
      const repeat = { ...start, repeatAfter: "playbook_run_prior" };
      expect(check(repeat)).toContain(playbookId.replace("-", " "));
      expect(check({ ...repeat, repeatAfter: "other" })).toEqual(check(repeat));
      expect(check({ ...repeat, action: "status" })).toBeUndefined();
      expect(check({ ...repeat, playbookId: "onboarding" })).toBeUndefined();
    });

    it(`seeds only ${playbookId} when only ${pluginId} is installed`, async () => {
      const harness = await installPlaybook(pluginId);
      const manage = harness
        .getCapabilities()
        .tools.find((tool) => tool.name === "playbook_manage");
      expect(manage?.description).toContain(
        `${playbookId.replace("-", " ")} → playbookId=${playbookId}`,
      );
      for (const [other, id] of reviews) {
        if (other !== pluginId) expect(manage?.description).not.toContain(id);
      }
      const service = harness.getEntityService();
      const read = (id: string): ReturnType<typeof service.getEntity> =>
        service.getEntity({
          entityType: "playbook",
          id,
          visibilityScope: "restricted",
        });
      expect(await read(playbookId)).toBeNull();
      await harness.sendMessage(
        SYSTEM_CHANNELS.startupContentSettled,
        {},
        "shell",
        true,
      );
      for (const [, id] of reviews) {
        const record = await read(id);
        if (id !== playbookId) {
          expect(record).toBeNull();
          continue;
        }
        expect(record?.metadata).toMatchObject({
          audience: "admin",
          status: "active",
        });
        const body = parsePlaybookBody(record?.content ?? "");
        expect(body.states[0]?.provenBy).toEqual(["reply"]);
        expect(body.states[0]?.doneWhen).toHaveLength(1);
      }
    });
  }

  for (const [capability, playbookId] of reviews) {
    it(`compares only records actually opened in the last ${playbookId}`, async () => {
      const harness = await installPlaybook(capability);
      await harness.sendMessage(
        SYSTEM_CHANNELS.startupContentSettled,
        {},
        "shell",
        true,
      );
      const opportunity = capability === "opportunity";
      const entityType = opportunity ? "opportunity" : "action-item";
      const onBoard = {
        origin: "board",
        capturedAt: "2026-12-01T09:00:00.000Z",
      };
      const conversationId = "weekly";
      const record = (changed: boolean): void =>
        harness.addEntities([
          {
            id: "one",
            entityType,
            visibility: "restricted",
            contentHash: changed ? "next" : "first",
            content: changed ? "# Work\n\n## Notes\nPrivate update" : "# Work",
            metadata: opportunity
              ? {
                  status: changed ? "passed" : "watch",
                  passedReason: "Private reason",
                }
              : {
                  ...onBoard,
                  status: changed ? "done" : "blocked",
                  assignedTo: [{ name: changed ? "Bo" : "Mo" }],
                  ...(changed ? { dueDate: "2027-01-07" } : {}),
                },
          },
          {
            id: "stale",
            entityType,
            contentHash: "modified",
            metadata: opportunity
              ? { status: "watch" }
              : { ...onBoard, status: "blocked" },
            content: "stale",
          },
        ]);
      const start = (
        repeatAfter?: string,
      ): ReturnType<typeof harness.executeTool> =>
        harness.executeTool(
          "playbook_manage",
          {
            action: "start",
            playbookId,
            ...(repeatAfter ? { repeatAfter } : {}),
          },
          { conversationId, userPermissionLevel: "admin" },
        );
      const finish = async (revision: string): Promise<string> => {
        const timestamp = new Date(Date.now() + 1000).toISOString();
        await harness.sendMessage(
          "conversation:messageAdded",
          {
            conversationId,
            messageId: revision,
            role: "assistant",
            content: "Advice only: consider postponing until February.",
            timestamp,
            metadata: {
              userPermissionLevel: "admin",
              assistantTurn: {
                startedAt: timestamp,
                retrieved: [
                  { entityType, entityId: "one", revision },
                  { entityType, entityId: "stale", revision: "old" },
                  { entityType, entityId: "missing", revision },
                ],
              },
            },
          },
          "conversation-service",
          true,
        );
        const rows = await harness
          .getMockShell()
          .getRuntimeState()
          .scoped({ namespace: "playbooks.runs", schema: playbookRunSchema })
          .list();
        const run = rows.find(
          ({ value }) => value.evidence.at(-1)?.data["messageId"] === revision,
        )?.value;
        if (run?.status !== "completed") throw new Error("Not completed");
        return run.id;
      };
      record(false);
      harness.addEntities([
        {
          id: "missing",
          entityType,
          contentHash: "first",
          content: "No longer available",
          metadata: opportunity
            ? { status: "watch" }
            : { ...onBoard, status: "blocked" },
        },
      ]);
      expect(await start()).not.toHaveProperty("data.sinceLastReview");
      const first = await finish("first");
      await harness
        .getEntityService()
        .deleteEntity({ entityType, id: "missing" });
      record(true);
      expect(await start()).not.toHaveProperty("data.sinceLastReview");
      const fresh = await start(first);
      expect(fresh).toMatchObject({
        success: true,
        data: {
          sinceLastReview: {
            records: [
              {
                entityId: "one",
                entityType,
                before: { status: opportunity ? "watch" : "blocked" },
                now: opportunity
                  ? { status: "passed" }
                  : { status: "done", dueDate: "2027-01-07" },
                changed: opportunity
                  ? ["status"]
                  : ["status", "dueDate", "owner", "notes"],
              },
            ],
          },
        },
      });
      expect(fresh).toHaveProperty("data.sinceLastReview.records.length", 1);
      expect(fresh).toMatchObject({
        data: {
          guidance: expect.stringContaining(
            capability === "action-board" ? "action-board_list" : "system_get",
          ),
        },
      });
      expect(JSON.stringify(fresh)).not.toMatch(
        /Private|February|notesHash|ownerHash/,
      );
      const second = await finish("next");
      if (opportunity) {
        harness.addEntities([
          {
            id: "one",
            entityType,
            visibility: "restricted",
            contentHash: "regenerated",
            content: "# Work",
            metadata: {
              status: "passed",
              suggestion: { reason: "Generated advice changed" },
            },
          },
        ]);
      }
      const again = await start(second);
      expect(again).not.toMatchObject({
        data: {
          guidance: expect.stringMatching(/action-board_list|system_get/),
        },
      });
      expect(again).toHaveProperty(
        "data.sinceLastReview.records.0.changed",
        [],
      );
    });
  }

  it("keeps the owner's restricted review when startup content settles", async () => {
    const harness = await installPlaybook("unified-inbox");
    harness.addEntities([
      {
        id: "inbox-review",
        entityType: "playbook",
        visibility: "restricted",
        content: bundled,
        metadata: { title: "Bundled Guide" },
      },
    ]);
    await harness.sendMessage(
      SYSTEM_CHANNELS.startupContentSettled,
      {},
      "shell",
      true,
    );
    const record = await harness.getEntityService().getEntity({
      entityType: "playbook",
      id: "inbox-review",
      visibilityScope: "restricted",
      source: true,
    });
    expect(record?.content).toBe(bundled);
  });
});

describe("seeding a bundled playbook", () => {
  it("creates the playbook where none exists", async () => {
    const harness = await installPlaybook();
    const asker = createServicePluginContext(
      harness.getMockShell(),
      "onboarding",
    );

    expect(
      await asker.messaging.request(playbookSeedContract, {
        id: "bundled-guide",
        markdown: bundled,
      }),
    ).toEqual({ status: "answered", data: { created: true, updated: false } });
    const stored = await harness.getEntityService().getEntity({
      entityType: "playbook",
      id: "bundled-guide",
      visibilityScope: "restricted",
    });
    expect(stored?.metadata).toMatchObject({ title: "Bundled Guide" });
  });

  it("leaves a playbook an owner wrote, even one only they can see", async () => {
    const owned = bundled.replace("title: Bundled Guide", "title: Mine");
    expect(owned).not.toBe(bundled);
    const harness = await installPlaybook();
    harness.addEntities([
      {
        id: "bundled-guide",
        entityType: "playbook",
        content: owned,
        metadata: { title: "Mine" },
        visibility: "restricted",
      },
    ]);
    const asker = createServicePluginContext(
      harness.getMockShell(),
      "onboarding",
    );

    expect(
      await asker.messaging.request(playbookSeedContract, {
        id: "bundled-guide",
        markdown: bundled,
      }),
    ).toEqual({ status: "answered", data: { created: false, updated: false } });
    const stored = await harness.getEntityService().getEntity({
      entityType: "playbook",
      id: "bundled-guide",
      visibilityScope: "restricted",
      // As stored: a declared type reads back its body alone.
      source: true,
    });
    expect(stored?.content).toBe(owned);
  });
});
