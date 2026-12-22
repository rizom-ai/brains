import { describe, expect, it } from "bun:test";
import { SYSTEM_CHANNELS } from "@brains/plugins";
import { agentContextContract, playbookSeedContract } from "@brains/contracts";
import {
  createPluginHarness,
  createServicePluginContext,
  createTempDataDir,
} from "@brains/plugins/test";
import { createPlaybookContent, parsePlaybookBody } from "../src";
import { playbookRunSchema } from "../src/run-store";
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
      const finish = async (messageId: string): Promise<void> => {
        const timestamp = new Date(Date.now() + 1000).toISOString();
        await harness.sendMessage(
          "conversation:messageAdded",
          {
            conversationId,
            messageId,
            role: "assistant",
            content: "Resolve the dependency first.",
            timestamp,
            metadata: {
              assistantTurn: { startedAt: timestamp, retrieved: [] },
            },
          },
          "conversation-service",
          true,
        );
      };
      await start();
      await finish("first");
      const before = await store.list();
      const id = before[0]?.value.id;
      if (!id || before[0]?.value.status !== "completed")
        throw new Error("Missing completed review");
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
      expect(await start("wrong")).toMatchObject({ success: false });
      expect(await start(id, conversationId, otherReview)).toMatchObject({
        success: false,
      });
      expect(await store.list()).toEqual(before);
      await Promise.all([start(id), start(id)]);
      const runs = await store.list();
      expect(runs).toHaveLength(2);
      expect(runs.find((row) => row.value.id !== id)?.value.status).toBe(
        "active",
      );
      await finish("second");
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
    ).toEqual({ status: "answered", data: { created: true } });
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
    ).toEqual({ status: "answered", data: { created: false } });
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
