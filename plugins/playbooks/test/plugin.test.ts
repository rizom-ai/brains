import { describe, expect, it, mock } from "bun:test";
import {
  agentActionContract,
  agentContextContract,
  replyDraftContract,
} from "@brains/contracts";
import {
  createPlaybookContent,
  parsePlaybookBody,
  type PlaybookBody,
  type PlaybookFrontmatter,
  type PlaybooksConfigInput,
  type PlaybooksPackageDeps,
} from "../src";
import type { PluginCapabilities } from "@brains/plugins";
import { computeContentHash } from "@brains/utils/hash";
import { createPlaybooksPlugins } from "./playbooks-plugins";
import { z } from "@brains/utils/zod";
import {
  createPluginHarness,
  createTempDataDir,
  expectError,
  expectSuccess,
} from "@brains/plugins/test";
import {
  lifecycleStarterRegistrationContract,
  playbookRunSchema,
  playbookManageOutputSchema,
  playbookStatusResponseSchema,
  type GoalCheck,
  type GoalCheckInput,
} from "../src";

/** The `playbooks:lifecycle-starters` answer, as the plugin builds it. */
const startersAnswerSchema = z.object({ starters: z.array(z.unknown()) });

async function tempStorageDir(): Promise<string> {
  return createTempDataDir("brains-playbooks-");
}

const welcomeState: PlaybookBody["states"][number] = {
  id: "welcome",
  title: "Welcome",
  prompt: "Welcome. Would you like to continue?",
  instructions: ["Explain the playbook."],
  requiredDetails: [],
  doneWhen: [],
  transitions: [
    {
      event: "NEXT",
      target: "seed",
      operatorAction: true,
      label: "Keep going",
      description: "Continue.",
      operatorDescription: "Continue to the first note.",
    },
    {
      event: "SKIP",
      target: "complete",
      operatorAction: true,
      label: "Skip",
      description: "Skip.",
      operatorDescription: "Skip this playbook.",
    },
  ],
};

const seedState: PlaybookBody["states"][number] = {
  id: "seed",
  title: "Seed",
  prompt: "What rough idea should Rover remember first?",
  instructions: ["Save a first note."],
  requiredDetails: [],
  doneWhen: [],
  transitions: [{ event: "NEXT", target: "complete" }],
};

const completeState: PlaybookBody["states"][number] = {
  id: "complete",
  title: "Complete",
  instructions: ["Complete the run."],
  requiredDetails: [],
  doneWhen: ["Run is complete."],
  transitions: [],
};

const playbookBody: PlaybookBody = {
  purpose: "Teach by doing.",
  operatingRules: ["Ask one question at a time."],
  initialState: "welcome",
  states: [welcomeState, seedState, completeState],
  finalStates: ["complete"],
  nextPrompts: ["Save this idea as a note..."],
};

type PluginHarness = ReturnType<typeof createPluginHarness>;

function addPlaybookEntity(
  harness: PluginHarness,
  body: PlaybookBody = playbookBody,
  id = "rover-onboarding",
  metadata: Partial<PlaybookFrontmatter> = {},
  fromBrains?: string[],
): void {
  const frontmatter: PlaybookFrontmatter = {
    title: "Rover Onboarding",
    status: "active" as const,
    audience: "admin" as const,
    completionMode: "agent-confirmed" as const,
    ...metadata,
  };
  const content = createPlaybookContent(frontmatter, body);
  harness.addEntities([
    {
      id,
      entityType: "playbook",
      content,
      metadata: frontmatter,
      // The stored document's hash, as the entity store keeps it.
      contentHash: computeContentHash(content),
      ...(fromBrains && { fromBrains }),
    },
  ]);
}

const runSummarySchema = z
  .object({
    id: z.string().min(1),
    currentState: z.string().min(1),
    status: z.string().optional(),
    lifecycle: z.string().optional(),
    conversationId: z.string().optional(),
    completedStates: z.array(z.string()).default([]),
    context: z.record(z.string(), z.unknown()).default({}),
    evidence: z
      .array(
        z
          .object({
            kind: z.string(),
            data: z.record(z.string(), z.unknown()).optional(),
          })
          .passthrough(),
      )
      .default([]),
    gateVerdicts: z
      .array(
        z
          .object({
            goal: z.array(z.string()),
            met: z.boolean(),
            reason: z.string(),
          })
          .passthrough(),
      )
      .default([]),
  })
  .passthrough();

const currentStateSchema = z
  .object({
    id: z.string().min(1),
    title: z.string().min(1).optional(),
  })
  .passthrough();

const playbookToolDataSchema = z
  .object({
    otherRuns: z
      .array(
        z
          .object({
            id: z.string().min(1),
            playbookId: z.string().min(1),
            currentState: z.string().min(1),
            status: z.string(),
          })
          .strict(),
      )
      .default([]),
    activeRun: runSummarySchema,
    currentState: currentStateSchema.optional(),
    validEvents: z.array(z.string()).default([]),
    operatorActions: z.array(z.string()).default([]),
    blockedEvents: z.array(z.string()).default([]),
    guidance: z.string().optional(),
    cards: z
      .array(
        z
          .object({
            kind: z.string(),
            actions: z.array(z.object({ event: z.string() }).passthrough()),
          })
          .passthrough(),
      )
      .default([]),
  })
  .passthrough();

function parsePlaybookToolData(
  input: unknown,
): z.output<typeof playbookToolDataSchema> {
  return playbookToolDataSchema.parse(
    playbookStatusResponseSchema.parse(input),
  );
}

function goalCheck(evaluate: GoalCheck["evaluate"]): {
  goalCheck: GoalCheck;
} {
  return { goalCheck: { evaluate } };
}

/**
 * The playbooks package, installed as the canonical brain composes it: the
 * playbook type, then the service, whose capabilities it answers.
 */
async function installPlaybooks(
  harness: PluginHarness,
  config: PlaybooksConfigInput = {},
  deps: PlaybooksPackageDeps = {},
): Promise<PluginCapabilities> {
  const capabilities: PluginCapabilities[] = [];
  for (const plugin of createPlaybooksPlugins(config, deps)) {
    capabilities.push(await harness.installPlugin(plugin));
  }
  const service = capabilities.at(-1);
  if (!service) throw new Error("The playbooks package installs nothing");
  return service;
}

async function installHarness(): Promise<PluginHarness> {
  const harness = createPluginHarness({ dataDir: await tempStorageDir() });
  await installPlaybooks(harness, {});
  addPlaybookEntity(harness);
  return harness;
}

async function startRun(
  harness: PluginHarness,
  conversationId: string,
  playbookId = "rover-onboarding",
): Promise<string> {
  const started = await harness.executeTool(
    "playbook_manage",
    { action: "start", playbookId, lifecycle: "onboarding" },
    { conversationId },
  );
  expectSuccess(started);
  return parsePlaybookToolData(started.data).activeRun.id;
}

describe("PlaybooksPlugin", () => {
  it("stores runs in runtime state", async () => {
    const harness = createPluginHarness({ dataDir: await tempStorageDir() });
    await installPlaybooks(harness, {});
    addPlaybookEntity(harness);

    await startRun(harness, "conversation-uses-runtime-state");

    const records = await harness
      .getMockShell()
      .getRuntimeState()
      .scoped({ namespace: "playbooks.runs", schema: playbookRunSchema })
      .list();

    expect(records).toHaveLength(1);
    expect(records[0]?.value.conversationId).toBe(
      "conversation-uses-runtime-state",
    );
  });

  describe("assistant reply evidence", () => {
    const transformState: PlaybookBody["states"][number] = {
      id: "welcome",
      title: "Transform",
      instructions: ["Transform the retrieved note in chat."],
      requiredDetails: [],
      doneWhen: ["The saved note has been retrieved and transformed in chat."],
      provenBy: ["reply"],
      transitions: [{ event: "NEXT", target: "complete" }],
    };

    async function setup(
      state: PlaybookBody["states"][number] = transformState,
    ): Promise<{
      harness: PluginHarness;
      runId: string;
      evaluate: ReturnType<typeof mock<GoalCheck["evaluate"]>>;
    }> {
      const evaluate = mock<GoalCheck["evaluate"]>(async () => ({
        met: true,
        reason: "The outline was delivered in chat.",
      }));
      const harness = createPluginHarness({ dataDir: await tempStorageDir() });
      await installPlaybooks(harness, {}, goalCheck(evaluate));
      addPlaybookEntity(harness, {
        ...playbookBody,
        states: [state, completeState],
      });
      const runId = await startRun(harness, "reply-evidence");
      return { harness, runId, evaluate };
    }

    async function reply(
      harness: PluginHarness,
      options: {
        startedAt: string;
        content?: string;
        sender?: string;
        role?: string;
        assistantTurn?: boolean;
        retrieved?: {
          entityType: string;
          entityId: string;
          revision: string;
        }[];
        toolCalls?: { toolName: string; ok: boolean }[];
      },
    ): Promise<void> {
      await harness.sendMessage(
        "conversation:messageAdded",
        {
          conversationId: "reply-evidence",
          messageId: "reply-1",
          role: options.role ?? "assistant",
          content: options.content ?? "1. Problem\n2. Approach\n3. Next step",
          metadata:
            options.assistantTurn === false
              ? {}
              : {
                  userPermissionLevel: "admin",
                  assistantTurn: {
                    startedAt: options.startedAt,
                    toolCalls: options.toolCalls,
                    retrieved: options.retrieved ?? [
                      { entityType: "note", entityId: "seed" },
                    ],
                  },
                },
          timestamp: new Date().toISOString(),
        },
        options.sender ?? "conversation-service",
        true,
      );
    }

    async function runState(
      harness: PluginHarness,
      runId: string,
    ): Promise<z.output<typeof playbookRunSchema>> {
      const status = await harness.executeTool("playbook_manage", {
        action: "status",
        runId,
      });
      expectSuccess(status);
      return playbookRunSchema.parse(
        parsePlaybookToolData(status.data).activeRun,
      );
    }

    it("proves a reply-proven step with a later turn's saved reply", async () => {
      const { harness, runId, evaluate } = await setup();
      await reply(harness, {
        startedAt: new Date(Date.now() + 1000).toISOString(),
      });

      expect(evaluate).toHaveBeenCalledTimes(1);
      const evidence = evaluate.mock.calls[0]?.[0].evidence ?? [];
      expect(evidence).toHaveLength(1);
      expect(evidence[0]).toMatchObject({
        kind: "assistant_reply",
        stateId: "welcome",
        data: {
          conversationId: "reply-evidence",
          messageId: "reply-1",
          retrieved: [{ entityType: "note", entityId: "seed" }],
          reply: "1. Problem\n2. Approach\n3. Next step",
        },
      });
      const run = await runState(harness, runId);
      expect(run.currentState).toBe("complete");
      expect(run.evidence.map((item) => item.data)).toEqual([
        { messageId: "reply-1" },
      ]);
    });

    it("does not require a repeat reference for an ordinary guide", async () => {
      const { harness, runId } = await setup();
      await reply(harness, {
        startedAt: new Date(Date.now() + 1000).toISOString(),
      });
      expect((await runState(harness, runId)).status).toBe("completed");
      const next = await startRun(harness, "reply-evidence");
      expect(next).not.toBe(runId);
      expect((await runState(harness, next)).status).toBe("active");
    });

    it("checks the reply against outcomes, not advice about suggesting thresholds", async () => {
      const harness = createPluginHarness({ dataDir: await tempStorageDir() });
      const judge = mock(async (_input: { material: string }) => ({
        verdict: {
          met: true,
          reason: "The reply gives a test and a decision rule.",
        },
        usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
      }));
      Object.assign(harness.getMockShell(), { judge });
      await installPlaybooks(harness, {});
      const goal =
        "The reply gives a feasible test, a measure and a decision rule.";
      const advice =
        "Label any threshold you suggest as a proposal, not a fact.";
      addPlaybookEntity(harness, {
        ...playbookBody,
        states: [
          { ...transformState, instructions: [advice], doneWhen: [goal] },
          completeState,
        ],
      });
      const runId = await startRun(harness, "reply-evidence");
      const content =
        "Poll volunteers this week. Move to Friday if your minimum of three mechanics can commit; otherwise keep Saturday.";
      await reply(harness, {
        startedAt: new Date(Date.now() + 1000).toISOString(),
        content,
      });

      expect(judge).toHaveBeenCalledTimes(1);
      const material = judge.mock.calls[0]?.[0].material ?? "";
      expect(JSON.parse(material)).toEqual({
        outcomes: [goal],
        reply: content,
        retrieved: [{ entityType: "note", entityId: "seed" }],
        excerpts: [],
      });
      expect((await runState(harness, runId)).status).toBe("completed");
    });

    it("checks a review against only the request paired with the saved answer", async () => {
      const harness = createPluginHarness({ dataDir: await tempStorageDir() });
      const judge = mock(
        async (_input: { material: string; instruction: string }) => ({
          verdict: {
            requestScope: "separate_task",
            met: true,
            reason: "The reply recommends a first action.",
          },
          usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
        }),
      );
      const shell = harness.getMockShell();
      Object.assign(shell, { judge });
      const conversationId = "reply-evidence";
      const startedAt = new Date(Date.now() + 1000).toISOString();
      const request = "Unrelated: what should I pack first?";
      const content =
        "Pack your passport first because you'll need it to board.";
      const question = {
        id: "question",
        conversationId,
        role: "user",
        content: request,
        timestamp: startedAt,
        metadata: null,
      };
      const answer = { ...question, id: "reply-1", role: "assistant", content };
      const earlier = {
        ...question,
        id: "previous",
        timestamp: "2020-01-01T00:00:00.000Z",
        content: "Finish my review.",
      };
      let messages = [earlier, question, answer];
      const getMessages = mock(async (_id: string) => messages);
      Object.assign(shell.getConversationService(), { getMessages });
      await installPlaybooks(harness);
      addPlaybookEntity(
        harness,
        {
          ...playbookBody,
          states: [
            {
              ...transformState,
              doneWhen: ["Recommend the first action and why."],
            },
            completeState,
          ],
        },
        "board-review",
      );
      const runId = await startRun(harness, conversationId, "board-review");
      await reply(harness, {
        startedAt,
        content,
        toolCalls: [
          { toolName: "opportunity-agenda_list", ok: true },
          { toolName: "action-board_list", ok: false },
        ],
      });
      expect(getMessages).toHaveBeenCalledWith(conversationId, { limit: 3 });
      expect(judge).toHaveBeenCalledTimes(1);
      const material = judge.mock.calls[0]?.[0].material ?? "";
      expect(JSON.parse(material)).toMatchObject({
        review: { id: "board-review", request },
        reply: content,
      });
      expect(material).not.toContain(earlier.content);
      const first = judge.mock.calls[0]?.[0];
      if (!first) throw new Error("Missing review check");
      expect(first.instruction).not.toContain("live source was read");
      expect(first.instruction).not.toContain("review.statuses");
      harness.addEntities(
        ["current", "stale"].map((id) => ({
          entityType: "action-item",
          id,
          contentHash: "new",
          content: "Private card text",
          metadata: {
            status: "blocked",
            origin: "board",
            capturedAt: "2026-12-01T09:00:00.000Z",
            assignedTo: [{ name: "Private owner" }],
          },
        })),
      );
      await reply(harness, {
        startedAt,
        content,
        retrieved: [
          { entityType: "action-item", entityId: "current", revision: "new" },
          { entityType: "action-item", entityId: "stale", revision: "old" },
        ],
        toolCalls: [{ toolName: "action-board_list", ok: true }],
      });
      const next = judge.mock.calls[1]?.[0].material ?? "";
      expect(JSON.parse(next).review.statuses).toEqual([
        { entityId: "current", status: "blocked" },
      ]);
      expect(next).not.toContain("Private");
      expect(judge.mock.calls[1]?.[0].instruction).toContain(
        "Each entry in review.statuses verifies only that record's status",
      );
      expect(judge.mock.calls[1]?.[0].instruction).toContain(
        "live source was read",
      );
      const saved = await harness
        .getMockShell()
        .getRuntimeState()
        .scoped({ namespace: "playbooks.runs", schema: playbookRunSchema })
        .list();
      expect(saved).toHaveLength(1);
      expect(saved[0]?.value).toMatchObject({
        status: "active",
        gateVerdicts: [{ met: false }],
      });
      expect(JSON.stringify(saved)).not.toContain(request);
      for (messages of [
        [],
        [earlier, answer],
        [question, { ...answer, id: "wrong" }],
        [{ ...question, conversationId: "other" }, answer],
        [{ ...question, content: "x".repeat(8001) }, answer],
        [{ ...earlier, timestamp: startedAt }, question, answer],
      ]) {
        await reply(harness, { startedAt, content });
      }
      expect(getMessages).toHaveBeenCalledTimes(8);
      expect(judge).toHaveBeenCalledTimes(2);
      expect((await runState(harness, runId)).status).toBe("active");
    });

    it("says what a review still needs before the reply is sent, and records nothing", async () => {
      const harness = createPluginHarness({ dataDir: await tempStorageDir() });
      const verdict = {
        requestScope: "deliver_review",
        met: false,
        reason: "The reply lists blockers but recommends no first action.",
      };
      const judge = mock(async (_input: { material: string }) => ({
        verdict,
        usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
      }));
      Object.assign(harness.getMockShell(), { judge });
      await installPlaybooks(harness);
      addPlaybookEntity(
        harness,
        { ...playbookBody, states: [transformState, completeState] },
        "board-review",
      );
      const conversationId = "reply-evidence";
      const runId = await startRun(harness, conversationId, "board-review");
      const before = await runState(harness, runId);
      const question = "Now finish it. What is still blocking us?";
      const check = async (
        toolCalls = [
          { toolName: "playbook_manage", ok: true, checkedRunId: runId },
          { toolName: "action-board_list", ok: true },
        ],
        asked = question,
      ): Promise<unknown> =>
        replyDraftContract.response.parse(
          await harness.sendMessage(replyDraftContract.name, {
            conversationId,
            userPermissionLevel: "admin",
            question: asked,
            precedingMessage: "The review is still open.",
            reply: "The posters need a room number.",
            turn: {
              startedAt: new Date(Date.now() + 1000).toISOString(),
              retrieved: [],
              toolCalls,
            },
          }),
        ).missing;

      expect(await check()).toBe(verdict.reason);
      expect(
        JSON.parse(judge.mock.calls[0]?.[0].material ?? "{}").review,
      ).toMatchObject({
        request: question,
        precedingMessage: "The review is still open.",
      });
      verdict.requestScope = "partial_or_status";
      expect(await check()).toBeNull();
      verdict.requestScope = "deliver_review";
      verdict.met = true;
      expect(await check()).toBeNull();
      expect(judge).toHaveBeenCalledTimes(3);

      // A status question and an unreadable request never reach the judge.
      verdict.met = false;
      expect(
        await check([
          { toolName: "playbook_manage", ok: true, checkedRunId: runId },
        ]),
      ).toBeNull();
      expect(await check(undefined, "x".repeat(8001))).toBeNull();
      expect(judge).toHaveBeenCalledTimes(3);
      expect(await runState(harness, runId)).toEqual(before);
    });

    it.each([
      {
        before: "assistant",
        text: `${"x".repeat(3000)} Is the grant still open to you?`,
        shown: true,
      },
      { before: "user", text: "Someone else asked this.", shown: false },
    ])(
      "shows the check what a short answer replied to (after $before)",
      async ({ before, text, shown }) => {
        const harness = createPluginHarness({
          dataDir: await tempStorageDir(),
        });
        const judge = mock(
          async (_input: { material: string; instruction: string }) => ({
            verdict: {
              requestScope: "deliver_review",
              met: true,
              reason: "The reply recommends a first action.",
            },
            usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
          }),
        );
        const shell = harness.getMockShell();
        Object.assign(shell, { judge });
        const conversationId = "reply-evidence";
        const startedAt = new Date(Date.now() + 1000).toISOString();
        const message = { conversationId, metadata: null };
        Object.assign(shell.getConversationService(), {
          getMessages: async () => [
            {
              ...message,
              id: "previous",
              role: before,
              content: text,
              timestamp: "2020-01-01T00:00:00.000Z",
            },
            {
              ...message,
              id: "question",
              role: "user",
              content: "Yes, two days.",
              timestamp: startedAt,
            },
            {
              ...message,
              id: "reply-1",
              role: "assistant",
              content: "Ask the funder first.",
              timestamp: startedAt,
            },
          ],
        });
        await installPlaybooks(harness);
        addPlaybookEntity(
          harness,
          { ...playbookBody, states: [transformState, completeState] },
          "board-review",
        );
        const runId = await startRun(harness, conversationId, "board-review");
        await reply(harness, { startedAt, content: "Ask the funder first." });
        const { material, instruction } = judge.mock.calls[0]?.[0] ?? {};
        const { review } = z
          .object({
            review: z.object({
              request: z.string(),
              precedingMessage: z.string().optional(),
            }),
          })
          .parse(JSON.parse(material ?? "{}"));
        expect(review.request).toBe("Yes, two days.");
        if (shown) {
          expect(review.precedingMessage).toEndWith("still open to you?");
          expect(review.precedingMessage?.length).toBeLessThanOrEqual(2000);
          expect(instruction).toContain("precedingMessage");
        } else expect(review.precedingMessage).toBeUndefined();
        expect((await runState(harness, runId)).status).toBe("completed");
      },
    );

    it.each([
      { timestamp: "2020-01-01T00:00:00.000Z", paired: true },
      // Another question arrived in the same turn, so which one was answered is unclear.
      { timestamp: undefined, paired: false },
    ])(
      "tells the check what a guide's reply answers when that is clear ($paired)",
      async ({ timestamp, paired }) => {
        const harness = createPluginHarness({
          dataDir: await tempStorageDir(),
        });
        const judge = mock(
          async (_input: { material: string; instruction: string }) => ({
            verdict: { met: true, reason: "It argues for Saturday." },
            usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
          }),
        );
        const shell = harness.getMockShell();
        Object.assign(shell, { judge });
        const conversationId = "reply-evidence";
        const startedAt = new Date(Date.now() + 1000).toISOString();
        const message = { conversationId, metadata: null };
        Object.assign(shell.getConversationService(), {
          getMessages: async () => [
            {
              ...message,
              id: "previous",
              role: "assistant",
              content: "What are you leaning toward?",
              timestamp: timestamp ?? startedAt,
            },
            {
              ...message,
              id: "question",
              role: "user",
              content: "Friday, instead of Saturday.",
              timestamp: startedAt,
            },
            {
              ...message,
              id: "reply-1",
              role: "assistant",
              content: "Saturday may be stronger.",
              timestamp: startedAt,
            },
          ],
        });
        await installPlaybooks(harness);
        addPlaybookEntity(harness, {
          ...playbookBody,
          states: [transformState, completeState],
        });
        const runId = await startRun(harness, conversationId);
        await reply(harness, {
          startedAt,
          content: "Saturday may be stronger.",
        });
        const { material, instruction } = judge.mock.calls[0]?.[0] ?? {};
        const { answered } = z
          .object({ answered: z.unknown().optional() })
          .parse(JSON.parse(material ?? "{}"));
        if (paired)
          expect(answered).toEqual({
            request: "Friday, instead of Saturday.",
            precedingMessage: "What are you leaning toward?",
          });
        else expect(answered).toBeUndefined();
        expect(instruction?.includes("answered.request")).toBe(paired);
        expect((await runState(harness, runId)).status).toBe("completed");
      },
    );

    it("offers a skip but not the automatic advance on a reply step", async () => {
      const skip = {
        event: "SKIP",
        target: "complete",
        operatorAction: true,
        label: "Skip this step",
      };
      const { harness, runId } = await setup({
        ...transformState,
        transitions: [...transformState.transitions, skip],
      });
      const status = await harness.executeTool("playbook_manage", {
        action: "status",
        runId,
      });
      expectSuccess(status);
      const data = parsePlaybookToolData(status.data);
      expect(data.currentState?.["transitions"]).toEqual([skip]);
      expect(data.currentState).not.toHaveProperty("provenBy");
      expect(data.operatorActions).toEqual(["SKIP"]);
      expect(data.blockedEvents).toEqual([]);
      expect(data.validEvents).toEqual([]);
    });

    it("records when each step was entered", async () => {
      const { harness, runId } = await setup({
        ...transformState,
        provenBy: undefined,
        doneWhen: [],
      });
      const started = await runState(harness, runId);
      expect(started.stateEnteredAt).toBeDefined();
      const advanced = await harness.executeTool("playbook_manage", {
        action: "send-event",
        runId,
        event: "NEXT",
        fromState: "welcome",
      });
      expectSuccess(advanced);
      const completed = await runState(harness, runId);
      expect(completed.currentState).toBe("complete");
      expect(
        (completed.stateEnteredAt ?? "") >= (started.stateEnteredAt ?? ""),
      ).toBe(true);
      expect(completed.stateEnteredAt).not.toBe(started.stateEnteredAt);
    });

    it("grounds a transformation in the item the same run saved and retrieved", async () => {
      const harness = createPluginHarness({ dataDir: await tempStorageDir() });
      const judge = mock(async () => ({
        verdict: { met: true, reason: "Outline delivered." },
        usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
      }));
      Object.assign(harness.getMockShell(), { judge });
      await installPlaybooks(harness, {});
      addPlaybookEntity(harness, {
        ...playbookBody,
        states: [
          {
            id: "welcome",
            title: "Save",
            instructions: [],
            requiredDetails: [],
            doneWhen: ["Created: note"],
            provenBy: ["created:note:*"],
            transitions: [{ event: "NEXT", target: "transform" }],
          },
          { ...transformState, id: "transform" },
          completeState,
        ],
      });
      harness.addEntities([
        {
          entityType: "note",
          id: "seed",
          content: "Short feedback loops help small teams.",
          metadata: { title: "First thought" },
        },
      ]);
      const conversationId = "reply-evidence";
      const runId = await startRun(harness, conversationId);
      await harness.sendMessage(
        "entity:created",
        {
          entityType: "note",
          entityId: "seed",
          userPermissionLevel: "admin",
          conversationId,
        },
        "entity-service",
        true,
      );
      expect(judge).not.toHaveBeenCalled();
      await reply(harness, {
        startedAt: new Date(Date.now() + 1000).toISOString(),
      });
      expect(judge).toHaveBeenCalledWith(
        expect.objectContaining({
          material: expect.stringContaining(
            "note/seed: Short feedback loops help small teams.",
          ),
        }),
      );
      expect((await runState(harness, runId)).status).toBe("completed");
    });

    it("does not credit the reply of the turn that entered the step", async () => {
      const { harness, runId, evaluate } = await setup();
      await reply(harness, { startedAt: "2020-01-01T00:00:00.000Z" });
      expect(evaluate).not.toHaveBeenCalled();
      expect((await runState(harness, runId)).evidence).toEqual([]);
    });

    it("does not credit replies on steps that do not declare Proven by: reply", async () => {
      const { harness, runId, evaluate } = await setup({
        ...transformState,
        provenBy: undefined,
      });
      await reply(harness, {
        startedAt: new Date(Date.now() + 1000).toISOString(),
      });
      expect(evaluate).not.toHaveBeenCalled();
      expect((await runState(harness, runId)).evidence).toEqual([]);
    });

    it.each([{ sender: "test" }, { role: "user" }, { assistantTurn: false }])(
      "ignores a message that is not a host-recorded reply: %j",
      async (options) => {
        const { harness, runId, evaluate } = await setup();
        await reply(harness, {
          startedAt: new Date(Date.now() + 1000).toISOString(),
          ...options,
        });
        expect(evaluate).not.toHaveBeenCalled();
        expect((await runState(harness, runId)).evidence).toEqual([]);
      },
    );
  });

  it("registers a generic goalCheck eval handler", async () => {
    const harness = createPluginHarness({ dataDir: await tempStorageDir() });
    type RegisterEvalHandler = typeof harness.getMockShell extends () => infer T
      ? T extends { registerEvalHandler: infer TRegister }
        ? TRegister
        : never
      : never;
    type EvalHandler = Parameters<RegisterEvalHandler>[2];
    const handlers = new Map<string, EvalHandler>();
    harness.getMockShell().registerEvalHandler = (
      pluginId,
      handlerId,
      handler,
    ): void => {
      handlers.set(`${pluginId}:${handlerId}`, handler);
    };

    const evaluate = mock(async () => ({ met: true, reason: "goal met" }));
    await installPlaybooks(harness, {}, goalCheck(evaluate));

    const handler = handlers.get("playbooks:goalCheck");
    expect(handler).toBeDefined();
    if (!handler) throw new Error("Expected goalCheck eval handler");

    const output = await handler({
      run: {
        id: "run-1",
        playbookId: "rover-onboarding",
        playbookVersion: "v1",
        conversationId: "conversation-1",
        currentState: "profile",
        status: "active",
        startedAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
        completedStates: [],
        context: {},
        evidence: [],
        gateVerdicts: [],
      },
      state: {
        id: "profile",
        title: "Profile",
        instructions: ["Check the profile."],
        requiredDetails: [],
        doneWhen: ["The anchor profile is known."],
        transitions: [],
      },
      goal: ["The anchor profile is known."],
      evidence: [],
    });

    expect(output).toEqual({ met: true, reason: "goal met" });
    expect(evaluate).toHaveBeenCalled();
  });

  it("keeps conversation routing out of model-visible playbook tool schemas", async () => {
    const harness = createPluginHarness({ dataDir: await tempStorageDir() });
    const capabilities = await installPlaybooks(harness, {});

    for (const tool of capabilities.tools) {
      if (!tool.name.startsWith("playbook_")) continue;
      expect(Object.keys(tool.inputSchema)).not.toContain("conversationId");
    }
  });

  it("exposes only the small model-facing playbook tool surface", async () => {
    const harness = createPluginHarness({ dataDir: await tempStorageDir() });
    const capabilities = await installPlaybooks(harness, {});

    const toolNames = capabilities.tools
      .map((tool) => tool.name)
      .filter((name) => name.startsWith("playbook_"))
      .sort();

    expect(toolNames).toEqual(["playbook_manage"]);
  });

  it("instructs named status checks to include the playbook id", async () => {
    const harness = createPluginHarness({ dataDir: await tempStorageDir() });
    const capabilities = await installPlaybooks(harness, {});
    const manageTool = capabilities.tools.find(
      (tool) => tool.name === "playbook_manage",
    );

    expect(manageTool?.description).toContain(
      "Include playbookId whenever the request names a playbook",
    );
    expect(
      JSON.stringify(z.toJSONSchema(z.object(manageTool?.inputSchema ?? {}))),
    ).toContain(
      "REQUIRED whenever the user's request names a specific playbook",
    );
  });

  it("tells the model that start requires the playbook id", async () => {
    const harness = createPluginHarness({ dataDir: await tempStorageDir() });
    const capabilities = await installPlaybooks(harness, {});
    const manageTool = capabilities.tools.find(
      (tool) => tool.name === "playbook_manage",
    );

    expect(
      JSON.stringify(z.toJSONSchema(z.object(manageTool?.inputSchema ?? {}))),
    ).toContain("REQUIRED for action=start");
  });

  it("answers an action missing its required fields with a readable error", async () => {
    const harness = createPluginHarness({ dataDir: await tempStorageDir() });
    await installPlaybooks(harness, {});
    addPlaybookEntity(harness);

    const response = await harness.executeTool("playbook_manage", {
      action: "start",
      lifecycle: "rover-onboarding",
    });

    expect(response).toEqual({
      success: false,
      code: "invalid_input",
      error:
        "Invalid playbook_manage input: playbookId is required for action=start.",
    });
  });

  it("declares playbook tool visibility and side effects", async () => {
    const harness = createPluginHarness({ dataDir: await tempStorageDir() });
    const capabilities = await installPlaybooks(harness, {});

    const metadata = Object.fromEntries(
      capabilities.tools
        .filter((tool) => tool.name.startsWith("playbook_"))
        .map((tool) => [
          tool.name,
          { visibility: tool.visibility, sideEffects: tool.sideEffects },
        ]),
    );

    expect(metadata).toEqual({
      playbook_manage: { visibility: "admin", sideEffects: "writes" },
    });
  });

  it.each(["active", "draft", "archived"] as const)(
    "returns a definition summary without a run for an %s playbook",
    async (status) => {
      const harness = createPluginHarness({ dataDir: await tempStorageDir() });
      const capabilities = await installPlaybooks(harness, {});
      addPlaybookEntity(harness, playbookBody, "rover-onboarding", { status });
      const source = await harness
        .getEntityService()
        .getEntity({ entityType: "playbook", id: "rover-onboarding" });
      if (!source) throw new Error("Missing playbook fixture");

      const response = await harness.executeTool("playbook_manage", {
        action: "status",
        playbookId: "rover-onboarding",
      });
      expectSuccess(response);
      const data = playbookStatusResponseSchema.parse(response.data);
      expect(data.otherRuns).toBeUndefined();
      expect(data.activeRun).toBeUndefined();
      expect(data.currentState).toBeUndefined();
      expect(data.playbook).toEqual({
        id: "rover-onboarding",
        entityType: "playbook",
        title: "Rover Onboarding",
        status,
        audience: "admin",
        version: expect.any(String),
        initialState: { id: "welcome", title: "Welcome" },
      });
      expect(data).not.toHaveProperty("body");
      expect(data.playbook).not.toHaveProperty("content");
      expect(data.playbook).not.toHaveProperty("metadata");
      expect(data.playbook).not.toHaveProperty("states");
      expect(
        playbookStatusResponseSchema.safeParse({ ...data, body: playbookBody })
          .success,
      ).toBe(false);
      expect(
        playbookStatusResponseSchema.safeParse({
          ...data,
          playbook: { ...data.playbook, content: source.content },
        }).success,
      ).toBe(false);
      const manageTool = capabilities.tools.find(
        (tool) => tool.name === "playbook_manage",
      );
      // A declared tool advertises the data it answers; the envelope around
      // it is the runtime's.
      expect(manageTool?.outputSchema).toBe(playbookStatusResponseSchema);
      expect(playbookManageOutputSchema.safeParse(response).success).toBe(true);
      expect(manageTool?.description).toContain(
        "system_get with entityType=playbook",
      );
      expect(
        await harness
          .getEntityService()
          .getEntity({ entityType: "playbook", id: "rover-onboarding" }),
      ).toEqual(source);
    },
  );

  it("omits future definitions but retains them for execution and stored-source retrieval", async () => {
    const harness = await installHarness();
    const futureInstructions = "Future-step source must remain intact. "
      .repeat(400)
      .trim();
    const futureState = {
      ...completeState,
      instructions: [futureInstructions],
    };
    const body = {
      ...playbookBody,
      states: [welcomeState, seedState, futureState],
    };
    addPlaybookEntity(harness, body);
    const source = await harness
      .getEntityService()
      .getEntity({ entityType: "playbook", id: "rover-onboarding" });
    if (!source) throw new Error("Missing playbook fixture");
    expect(source.content.length).toBeGreaterThan(15000);

    const runId = await startRun(harness, "compact-full-engine");
    const status = await harness.executeTool("playbook_manage", {
      action: "status",
      runId,
    });
    expectSuccess(status);
    const data = playbookStatusResponseSchema.parse(status.data);
    expect(data.currentState).toEqual(welcomeState);
    expect(JSON.stringify(data)).not.toContain(
      "Future-step source must remain intact.",
    );
    expect(JSON.stringify(data).length).toBeLessThan(6000);

    for (const fromState of ["welcome", "seed"]) {
      const advanced = await harness.executeTool("playbook_manage", {
        action: "send-event",
        runId,
        event: "NEXT",
        fromState,
      });
      expectSuccess(advanced);
    }
    const completed = await harness.executeTool("playbook_manage", {
      action: "status",
      runId,
    });
    expectSuccess(completed);
    const completedData = playbookStatusResponseSchema.parse(completed.data);
    expect(completedData.activeRun?.status).toBe("completed");
    expect(completedData.currentState).toEqual(futureState);
    expect(completedData.currentState?.instructions).toEqual([
      futureInstructions,
    ]);
    expect(completedData.guidance).toBeUndefined();
    expect(
      await harness
        .getEntityService()
        .getEntity({ entityType: "playbook", id: "rover-onboarding" }),
    ).toEqual(source);
  });

  it("returns an absent definition rather than inventing an initial step", async () => {
    const harness = await installHarness();
    const response = await harness.executeTool("playbook_manage", {
      action: "status",
      playbookId: "missing-playbook",
    });
    expectSuccess(response);
    const data = playbookStatusResponseSchema.parse(response.data);
    expect(data.playbook).toBeUndefined();
    expect(data.activeRun).toBeUndefined();
    expect(data.currentState).toBeUndefined();
    expect(data.otherRuns).toBeUndefined();
  });

  it("routes status, start, and send-event through playbook_manage", async () => {
    const harness = createPluginHarness({ dataDir: await tempStorageDir() });
    await installPlaybooks(harness, {});
    addPlaybookEntity(harness);

    const started = await harness.executeTool(
      "playbook_manage",
      { action: "start", playbookId: "rover-onboarding" },
      { conversationId: "manage-conversation" },
    );
    expectSuccess(started);
    const startedData = parsePlaybookToolData(started.data);
    expect(startedData.activeRun.currentState).toBe("welcome");
    const startedSummary = playbookStatusResponseSchema.parse(started.data);
    expect(startedSummary.currentState).toEqual(welcomeState);
    expect(startedSummary.operatorActions).toEqual(["NEXT", "SKIP"]);
    expect(startedSummary.cards?.[0]?.actions).toEqual([
      expect.objectContaining({ event: "NEXT", fromState: "welcome" }),
      expect.objectContaining({ event: "SKIP", fromState: "welcome" }),
    ]);
    expect(startedSummary.playbook?.initialState).toEqual({
      id: "welcome",
      title: "Welcome",
    });

    const status = await harness.executeTool(
      "playbook_manage",
      { action: "status", runId: startedData.activeRun.id },
      { conversationId: "manage-conversation" },
    );
    expectSuccess(status);
    expect(parsePlaybookToolData(status.data).activeRun.id).toBe(
      startedData.activeRun.id,
    );

    const advanced = await harness.executeTool(
      "playbook_manage",
      {
        action: "send-event",
        runId: startedData.activeRun.id,
        event: "NEXT",
        fromState: "welcome",
      },
      { conversationId: "manage-conversation" },
    );
    expectSuccess(advanced);
    expect(parsePlaybookToolData(advanced.data).activeRun.currentState).toBe(
      "seed",
    );
    const advancedSummary = playbookStatusResponseSchema.parse(advanced.data);
    expect(advancedSummary.currentState).toEqual(seedState);
    expect(advancedSummary.validEvents).toEqual(["NEXT"]);
    expect(advancedSummary.cards).toBeUndefined();
    expect(advancedSummary.activeRun?.status).toBe("active");
    expect(advancedSummary.playbook?.version).toBe(
      startedSummary.playbook?.version,
    );
    for (const response of [started, status, advanced]) {
      expect(playbookManageOutputSchema.safeParse(response).success).toBe(true);
      expect(response.data).not.toHaveProperty("body");
      expect(JSON.stringify(response.data)).not.toContain("Teach by doing.");
    }
  });

  it("states each status fact once", async () => {
    const harness = createPluginHarness({ dataDir: await tempStorageDir() });
    await installPlaybooks(harness, {
      lifecycle: {
        onboarding: {
          trigger: "first-admin-web-chat",
          playbookId: "rover-onboarding",
          starterText: "Configured lifecycle starter text",
          starterPrompt: "Start the Rover onboarding playbook.",
        },
      },
    });
    addPlaybookEntity(harness);
    addPlaybookEntity(harness, playbookBody, "second-playbook", {
      title: "Second Playbook",
    });
    const conversationId = "status-facts-once";
    const runId = await startRun(harness, conversationId);
    const secondRunId = await startRun(
      harness,
      conversationId,
      "second-playbook",
    );

    const status = await harness.executeTool(
      "playbook_manage",
      { action: "status", playbookId: "rover-onboarding" },
      { conversationId },
    );
    expectSuccess(status);
    const data = playbookStatusResponseSchema.parse(status.data);
    const serialized = JSON.stringify(data);
    const occurrences = (text: string): number =>
      serialized.split(JSON.stringify(text).slice(1, -1)).length - 1;

    expect(Object.keys(data).sort()).toEqual([
      "activeRun",
      "cards",
      "currentState",
      "operatorActions",
      "otherRuns",
      "playbook",
    ]);
    expect(data.activeRun?.id).toBe(runId);
    expect(data.otherRuns).toEqual([
      {
        id: secondRunId,
        playbookId: "second-playbook",
        currentState: "welcome",
        status: "active",
      },
    ]);
    expect(data.currentState).toEqual(welcomeState);
    for (const instruction of welcomeState.instructions) {
      expect(occurrences(instruction)).toBe(1);
    }
    expect(occurrences(welcomeState.prompt ?? "")).toBe(1);
    expect(data.operatorActions).toEqual(["NEXT", "SKIP"]);
    expect(serialized).not.toContain("Configured lifecycle starter text");
  });

  it("does not give the assistant instructions to do the work just skipped", async () => {
    const harness = await installHarness();
    const runId = await startRun(harness, "skip-guidance");
    const skipped = await harness.executeTool("playbook_manage", {
      action: "send-event",
      runId,
      event: "SKIP",
      fromState: "welcome",
    });
    expectSuccess(skipped);
    const data = parsePlaybookToolData(skipped.data);
    expect(data.activeRun.status).toBe("completed");
    expect(data.guidance).toContain("Skipped");
    expect(data.guidance).not.toContain("Explain the playbook.");
  });

  it("names the selected operator action once after it advances the run", async () => {
    const harness = await installHarness();
    const conversationId = "operator-action-guidance";
    await startRun(harness, conversationId);

    const advanced = await harness.executeTool(
      "playbook_manage",
      { action: "send-event", event: "NEXT", fromState: "welcome" },
      { conversationId },
    );
    expectSuccess(advanced);
    const data = playbookStatusResponseSchema.parse(advanced.data);
    expect(data.currentState).toEqual(seedState);
    expect(data.validEvents).toEqual(["NEXT"]);
    expect(data.guidance).toContain("Selected operator action: Keep going");
    expect(data.guidance).toContain("- Explain the playbook.");
    expect(data.guidance).not.toContain("Save a first note.");
    expect(JSON.stringify(data).split("Save a first note.").length - 1).toBe(1);

    const refreshed = await harness.executeTool(
      "playbook_manage",
      { action: "status" },
      { conversationId },
    );
    expectSuccess(refreshed);
    expect(
      playbookStatusResponseSchema.parse(refreshed.data).guidance,
    ).toBeUndefined();
  });

  it("tells agents to avoid duplicate advances after evidence-backed progress", async () => {
    const harness = createPluginHarness({ dataDir: await tempStorageDir() });
    const capabilities = await installPlaybooks(harness, {});
    const manageTool = capabilities.tools.find(
      (tool) => tool.name === "playbook_manage",
    );
    if (!manageTool) throw new Error("playbook_manage not found");

    expect(manageTool.description).toContain(
      "whenever the user asks for a playbook's status",
    );
    expect(manageTool.description).toContain(
      "use the tool to verify instead of answering from memory",
    );
    expect(manageTool.description).toContain(
      "Do not send an extra NEXT after runtime evidence already advanced the run",
    );
    expect(manageTool.description).toContain(
      "Say it is finished only when activeRun.status is completed",
    );
    // The assistant repeats this description's words to the person.
    expect(manageTool.description).not.toContain("final state");
  });

  it("offers guide events only in a conversation with a guide open", async () => {
    const harness = createPluginHarness({ dataDir: await tempStorageDir() });
    const capabilities = await installPlaybooks(harness, {});
    addPlaybookEntity(harness);
    const tool = capabilities.tools.find(
      ({ name }) => name === "playbook_manage",
    );
    const offered = (
      conversationId: string,
    ):
      | ReturnType<NonNullable<NonNullable<typeof tool>["turnView"]>>
      | undefined => tool?.turnView?.({ conversationId, callerLevel: "admin" });

    const before = await offered("guide-chat");
    if (!before) throw new Error("Expected a view without events");
    expect(Object.keys(before.inputSchema)).toEqual([
      "action",
      "runId",
      "repeatAfter",
      "playbookId",
      "lifecycle",
    ]);
    const input = z.object(before.inputSchema);
    expect(input.safeParse({ action: "start" }).success).toBe(true);
    expect(input.safeParse({ action: "send-event" }).success).toBe(false);
    expect(before.description).toContain("start starts or resumes a run");
    expect(before.description).not.toContain("send-event");

    expectSuccess(
      await harness.executeTool(
        "playbook_manage",
        { action: "start", playbookId: "rover-onboarding" },
        { conversationId: "guide-chat" },
      ),
    );
    // The whole tool, events included.
    expect(await offered("guide-chat")).toBeUndefined();
    expect(await offered("another-chat")).toBeDefined();
  });

  it("preserves an active run lifecycle when playbook_manage start is called again", async () => {
    const harness = createPluginHarness({ dataDir: await tempStorageDir() });
    await installPlaybooks(harness, {});
    addPlaybookEntity(harness);

    const conversationId = "resume-preserve-lifecycle";
    const started = await harness.executeTool(
      "playbook_manage",
      {
        action: "start",
        playbookId: "rover-onboarding",
        lifecycle: "first-admin-web-chat",
      },
      { conversationId },
    );
    expectSuccess(started);
    const restarted = await harness.executeTool(
      "playbook_manage",
      {
        action: "start",
        playbookId: "rover-onboarding",
        lifecycle: "onboarding",
      },
      { conversationId },
    );
    expectSuccess(restarted);

    const data = parsePlaybookToolData(restarted.data);
    expect(data.activeRun.lifecycle).toBe("first-admin-web-chat");
  });

  it("doesn't replay a step's question when start is called again in its conversation", async () => {
    const harness = createPluginHarness({ dataDir: await tempStorageDir() });
    await installPlaybooks(harness, {});
    addPlaybookEntity(harness);
    const start = async (
      conversationId: string,
    ): Promise<z.output<typeof playbookStatusResponseSchema>> => {
      const result = await harness.executeTool(
        "playbook_manage",
        { action: "start", playbookId: "rover-onboarding" },
        { conversationId },
      );
      expectSuccess(result);
      return playbookStatusResponseSchema.parse(result.data);
    };

    const first = await start("answering");
    const question = first.currentState?.prompt;
    if (!question) throw new Error("Expected the first step to ask something");
    expect(first.guidance).toBeUndefined();

    // A prompt ends the turn word for word, so the answer would get no reply.
    const again = await start("answering");
    expect(again.activeRun?.id).toBe(first.activeRun?.id ?? "");
    expect(again.currentState?.id).toBe(first.currentState?.id ?? "");
    expect(again.currentState?.prompt).toBeUndefined();
    expect(again.guidance).toContain(question);
  });

  it("uses playbook metadata lifecycle over model-authored start lifecycle", async () => {
    const harness = createPluginHarness({ dataDir: await tempStorageDir() });
    await installPlaybooks(harness, {});
    addPlaybookEntity(harness, playbookBody, "rover-onboarding", {
      lifecycle: "onboarding",
    });

    const started = await harness.executeTool(
      "playbook_manage",
      { action: "start", playbookId: "rover-onboarding", lifecycle: "default" },
      { conversationId: "metadata-lifecycle" },
    );

    expectSuccess(started);
    expect(parsePlaybookToolData(started.data).activeRun.lifecycle).toBe(
      "onboarding",
    );
  });

  it("deduplicates concurrent playbook_manage start calls for the same conversation", async () => {
    const harness = createPluginHarness({ dataDir: await tempStorageDir() });
    await installPlaybooks(harness, {});
    addPlaybookEntity(harness);

    const conversationId = "concurrent-start-same-conversation";
    const results = await Promise.all(
      Array.from({ length: 4 }, () =>
        harness.executeTool(
          "playbook_manage",
          {
            action: "start",
            playbookId: "rover-onboarding",
            lifecycle: "first-admin-web-chat",
          },
          { conversationId },
        ),
      ),
    );
    const runIds = new Set<string>();
    for (const result of results) {
      if ("success" in result && result.success) {
        runIds.add(parsePlaybookToolData(result.data).activeRun.id);
      } else {
        expectSuccess(result);
        throw new Error("playbook_manage start failed");
      }
    }
    expect(runIds.size).toBe(1);

    const status = await harness.executeTool(
      "playbook_manage",
      { action: "status" },
      { conversationId },
    );
    expectSuccess(status);
    const statusData = parsePlaybookToolData(status.data);
    expect(runIds.has(statusData.activeRun.id)).toBe(true);
    expect(statusData.otherRuns).toEqual([]);
  });

  it("returns lifecycle starters for active admin web-chat playbooks", async () => {
    const harness = createPluginHarness({ dataDir: await tempStorageDir() });
    await installPlaybooks(harness, {
      lifecycle: {
        onboarding: {
          trigger: "first-admin-web-chat",
          playbookId: "rover-onboarding",
          once: true,
          starterText: "Set up Rover",
          description: "Learn Rover by doing real setup work.",
          starterPrompt: "Start the Rover onboarding playbook.",
        },
      },
    });
    addPlaybookEntity(harness);

    const response = startersAnswerSchema.parse(
      await harness.sendMessage("playbooks:lifecycle-starters", {
        lifecycle: "onboarding",
        interfaceType: "web-chat",
        userPermissionLevel: "admin",
      }),
    );

    expect(response.starters).toHaveLength(1);
    expect(response.starters[0]).toEqual({
      id: "onboarding",
      title: "Set up Rover",
      description: "Learn Rover by doing real setup work.",
      playbookId: "rover-onboarding",
      lifecycle: "onboarding",
      starterPrompt: "Start the Rover onboarding playbook.",
    });
  });

  it("offers no playbook written from what another brain shared", async () => {
    const harness = createPluginHarness({ dataDir: await tempStorageDir() });
    await installPlaybooks(harness, {
      triggers: { "first-admin-web-chat": true },
    });
    addPlaybookEntity(
      harness,
      playbookBody,
      "rover-onboarding",
      {
        trigger: "first-admin-web-chat",
        lifecycle: "onboarding",
        starterText: "Set up Rover",
        starterPrompt: "Start the Rover onboarding playbook.",
      },
      ["third.example"],
    );

    const response = startersAnswerSchema.parse(
      await harness.sendMessage("playbooks:lifecycle-starters", {
        lifecycle: "onboarding",
        interfaceType: "web-chat",
        userPermissionLevel: "admin",
      }),
    );

    expect(response.starters).toEqual([]);
  });

  it("does not return metadata-triggered starters unless the trigger is enabled", async () => {
    const harness = createPluginHarness({ dataDir: await tempStorageDir() });
    await installPlaybooks(harness, {});
    addPlaybookEntity(harness, playbookBody, "rover-onboarding", {
      trigger: "first-admin-web-chat",
      lifecycle: "onboarding",
      starterText: "Set up Rover",
      starterPrompt: "Start the Rover onboarding playbook.",
    });

    const response = startersAnswerSchema.parse(
      await harness.sendMessage("playbooks:lifecycle-starters", {
        lifecycle: "onboarding",
        interfaceType: "web-chat",
        userPermissionLevel: "admin",
      }),
    );

    expect(response.starters).toEqual([]);
  });

  it("returns registered lifecycle starters without trigger config", async () => {
    const harness = createPluginHarness({ dataDir: await tempStorageDir() });
    await installPlaybooks(harness, {});
    addPlaybookEntity(harness, playbookBody, "rover-onboarding", {
      trigger: "first-admin-web-chat",
      lifecycle: "onboarding",
      starterText: "Set up Rover",
      starterPrompt: "Start the Rover onboarding playbook.",
    });

    const registration = await harness.sendMessage(
      lifecycleStarterRegistrationContract.name,
      {
        id: "onboarding",
        trigger: "first-admin-web-chat",
        playbookId: "rover-onboarding",
        once: true,
        starterText: "Set up Rover",
        description: "Learn Rover by doing real setup work.",
        starterPrompt: "Start the Rover onboarding playbook.",
      },
      "rover-onboarding",
    );

    expect(registration).toEqual({ registered: true, id: "onboarding" });

    const response = startersAnswerSchema.parse(
      await harness.sendMessage("playbooks:lifecycle-starters", {
        lifecycle: "onboarding",
        interfaceType: "web-chat",
        userPermissionLevel: "admin",
      }),
    );

    expect(response.starters).toEqual([
      {
        id: "onboarding",
        title: "Set up Rover",
        description: "Learn Rover by doing real setup work.",
        playbookId: "rover-onboarding",
        lifecycle: "onboarding",
        starterPrompt: "Start the Rover onboarding playbook.",
      },
    ]);
  });

  it("treats duplicate lifecycle starter registration from the same source as idempotent", async () => {
    const harness = createPluginHarness({ dataDir: await tempStorageDir() });
    await installPlaybooks(harness, {});
    addPlaybookEntity(harness, playbookBody, "rover-onboarding", {
      trigger: "first-admin-web-chat",
      lifecycle: "onboarding",
      starterText: "Set up Rover",
      starterPrompt: "Start the Rover onboarding playbook.",
    });

    const payload = {
      id: "onboarding",
      trigger: "first-admin-web-chat",
      playbookId: "rover-onboarding",
      once: true,
      starterText: "Set up Rover",
      starterPrompt: "Start the Rover onboarding playbook.",
    };

    const first = lifecycleStarterRegistrationContract.response.parse(
      await harness.sendMessage(
        lifecycleStarterRegistrationContract.name,
        payload,
        "rover-onboarding",
      ),
    );
    const second = lifecycleStarterRegistrationContract.response.parse(
      await harness.sendMessage(
        lifecycleStarterRegistrationContract.name,
        payload,
        "rover-onboarding",
      ),
    );

    expect(first).toEqual({ registered: true, id: "onboarding" });
    expect(second).toEqual({ registered: true, id: "onboarding" });

    const response = startersAnswerSchema.parse(
      await harness.sendMessage("playbooks:lifecycle-starters", {
        lifecycle: "onboarding",
        interfaceType: "web-chat",
        userPermissionLevel: "admin",
      }),
    );

    expect(response.starters).toHaveLength(1);
  });

  it("ignores conflicting lifecycle starter registration for an existing id", async () => {
    const harness = createPluginHarness({ dataDir: await tempStorageDir() });
    await installPlaybooks(harness, {});
    addPlaybookEntity(harness, playbookBody, "rover-onboarding", {
      trigger: "first-admin-web-chat",
      lifecycle: "onboarding",
      starterText: "Set up Rover",
      starterPrompt: "Start the Rover onboarding playbook.",
    });

    const firstPayload = {
      id: "onboarding",
      trigger: "first-admin-web-chat",
      playbookId: "rover-onboarding",
      once: true,
      starterText: "Set up Rover",
      starterPrompt: "Start the Rover onboarding playbook.",
    };
    const conflictPayload = {
      ...firstPayload,
      starterText: "Conflicting starter",
      starterPrompt: "Start the conflicting playbook.",
    };

    await harness.sendMessage(
      lifecycleStarterRegistrationContract.name,
      firstPayload,
      "rover-onboarding",
    );
    const conflict = await harness.sendMessage(
      lifecycleStarterRegistrationContract.name,
      conflictPayload,
      "other-plugin",
    );

    expect(conflict).toEqual(
      expect.objectContaining({
        registered: false,
        id: "onboarding",
        ignored: true,
      }),
    );

    const response = startersAnswerSchema.parse(
      await harness.sendMessage("playbooks:lifecycle-starters", {
        lifecycle: "onboarding",
        interfaceType: "web-chat",
        userPermissionLevel: "admin",
      }),
    );

    expect(response.starters).toEqual([
      expect.objectContaining({
        title: "Set up Rover",
        starterPrompt: "Start the Rover onboarding playbook.",
      }),
    ]);
  });

  it("derives enabled lifecycle starters from active playbook metadata", async () => {
    const harness = createPluginHarness({ dataDir: await tempStorageDir() });
    await installPlaybooks(harness, {
      triggers: { "first-admin-web-chat": true },
    });
    addPlaybookEntity(harness, playbookBody, "rover-onboarding", {
      trigger: "first-admin-web-chat",
      lifecycle: "onboarding",
      starterText: "Set up Rover",
      starterPrompt: "Start the Rover onboarding playbook.",
    });

    const response = startersAnswerSchema.parse(
      await harness.sendMessage("playbooks:lifecycle-starters", {
        lifecycle: "onboarding",
        interfaceType: "web-chat",
        userPermissionLevel: "admin",
      }),
    );

    expect(response.starters).toEqual([
      {
        id: "onboarding",
        title: "Set up Rover",
        description: "Teach by doing.",
        playbookId: "rover-onboarding",
        lifecycle: "onboarding",
        starterPrompt: "Start the Rover onboarding playbook.",
      },
    ]);
  });

  it("fails loudly when a run's pinned playbook version no longer matches content", async () => {
    const harness = await installHarness();
    const runId = await startRun(harness, "web-stale-playbook");

    addPlaybookEntity(harness, {
      ...playbookBody,
      operatingRules: ["Changed after run start."],
    });

    const stale = await harness.executeTool("playbook_manage", {
      action: "send-event",
      runId,
      event: "NEXT",
    });

    expectError(stale);
    expect(stale.error).toContain("Playbook definition changed");
  });

  it("projects only operator choice events as structured action cards", async () => {
    const harness = await installHarness();

    const started = await harness.executeTool(
      "playbook_manage",
      {
        action: "start",
        playbookId: "rover-onboarding",
        lifecycle: "onboarding",
      },
      { conversationId: "web-action-card" },
    );
    expectSuccess(started);

    const data = parsePlaybookToolData(started.data);
    expect(data.cards).toEqual([
      {
        kind: "actions",
        id: `actions:playbook:${data.activeRun.id}`,
        title: "Rover Onboarding",
        defaultOpen: true,
        actions: [
          {
            type: "event",
            id: `playbook:${data.activeRun.id}:NEXT`,
            label: "Keep going",
            event: "NEXT",
            fromState: "welcome",
            description: "Continue to the first note.",
          },
          {
            type: "event",
            id: `playbook:${data.activeRun.id}:SKIP`,
            label: "Skip",
            event: "SKIP",
            fromState: "welcome",
            description: "Skip this playbook.",
          },
        ],
      },
    ]);
  });

  it("handles structured NEXT actions for the active conversation run", async () => {
    const harness = await installHarness();
    const runId = await startRun(harness, "web-action-next");

    const response = agentActionContract.response.parse(
      await harness.sendMessage(agentActionContract.name, {
        conversationId: "web-action-next",
        interfaceType: "web-chat",
        channelName: "Web Chat",
        userPermissionLevel: "admin",
        isAnchor: false,
        action: { type: "event", event: "NEXT" },
      }),
    );

    expect(response).toBeDefined();
    expect(response?.text).toBe("What rough idea should Rover remember first?");
    expect(response?.text).not.toContain("Next:");
    expect(response?.text).not.toContain("Continuing.");
    expect(response?.cards).toBeUndefined();
    expect(response?.toolResults).toEqual([
      {
        toolName: "playbook_manage",
        args: { action: "send-event", runId, event: "NEXT" },
        data: expect.objectContaining({
          activeRun: expect.objectContaining({ currentState: "seed" }),
        }),
      },
    ]);

    const status = await harness.executeTool(
      "playbook_manage",
      { action: "status" },
      { conversationId: "web-action-next" },
    );
    expectSuccess(status);
    expect(parsePlaybookToolData(status.data).activeRun.currentState).toBe(
      "seed",
    );
  });

  it("starts and reports runs within the current conversation", async () => {
    const harness = createPluginHarness({ dataDir: await tempStorageDir() });
    await installPlaybooks(harness, {});
    addPlaybookEntity(harness);

    const first = await harness.executeTool(
      "playbook_manage",
      {
        action: "start",
        playbookId: "rover-onboarding",
        lifecycle: "onboarding",
      },
      { conversationId: "conversation-one" },
    );
    expectSuccess(first);
    const firstRun = parsePlaybookToolData(first.data).activeRun;
    expect(firstRun.conversationId).toBe("conversation-one");

    const second = await harness.executeTool(
      "playbook_manage",
      {
        action: "start",
        playbookId: "rover-onboarding",
        lifecycle: "onboarding",
      },
      { conversationId: "conversation-two" },
    );
    expectSuccess(second);
    const secondRun = parsePlaybookToolData(second.data).activeRun;
    expect(secondRun.conversationId).toBe("conversation-two");
    expect(secondRun.id).not.toBe(firstRun.id);

    const status = await harness.executeTool(
      "playbook_manage",
      { action: "status", lifecycle: "onboarding" },
      { conversationId: "conversation-two" },
    );
    expectSuccess(status);
    const statusData = parsePlaybookToolData(status.data);
    expect(statusData.activeRun.id).toBe(secondRun.id);
    expect(statusData.otherRuns).toEqual([]);
  });

  it("lists no other conversation's run when a run starts or moves", async () => {
    const harness = createPluginHarness({ dataDir: await tempStorageDir() });
    await installPlaybooks(harness, {});
    addPlaybookEntity(harness);
    await startRun(harness, "someone-else", "rover-onboarding");

    const started = await harness.executeTool(
      "playbook_manage",
      {
        action: "start",
        playbookId: "rover-onboarding",
        lifecycle: "onboarding",
      },
      { conversationId: "mine" },
    );
    expectSuccess(started);
    const startedData = parsePlaybookToolData(started.data);
    expect(startedData.otherRuns).toEqual([]);

    const moved = await harness.executeTool(
      "playbook_manage",
      {
        action: "send-event",
        runId: startedData.activeRun.id,
        event: "NEXT",
        context: { operatorReady: true },
      },
      { conversationId: "mine" },
    );
    expectSuccess(moved);
    expect(parsePlaybookToolData(moved.data).otherRuns).toEqual([]);
  });

  it("tracks playbook transitions and completion", async () => {
    const harness = createPluginHarness({ dataDir: await tempStorageDir() });
    await installPlaybooks(harness, {});
    addPlaybookEntity(harness);

    const started = await harness.executeTool(
      "playbook_manage",
      {
        action: "start",
        playbookId: "rover-onboarding",
        lifecycle: "onboarding",
      },
      { conversationId: "web-1" },
    );
    expectSuccess(started);
    const startedData = parsePlaybookToolData(started.data);
    const runId = startedData.activeRun.id;
    expect(startedData.activeRun.currentState).toBe("welcome");
    expect(startedData.validEvents).toEqual([]);
    expect(startedData.operatorActions).toEqual(["NEXT", "SKIP"]);

    const transitioned = await harness.executeTool("playbook_manage", {
      action: "send-event",
      runId,
      event: "NEXT",
      context: { operatorReady: true },
    });
    expectSuccess(transitioned);
    const transitionedData = parsePlaybookToolData(transitioned.data);
    expect(transitionedData.activeRun.currentState).toBe("seed");
    expect(transitionedData.activeRun.completedStates).toEqual(["welcome"]);
    expect(transitionedData.activeRun.context).toEqual({ operatorReady: true });

    const invalid = await harness.executeTool("playbook_manage", {
      action: "send-event",
      runId,
      event: "SKIP",
    });
    expectError(invalid);

    const finalTransition = await harness.executeTool("playbook_manage", {
      action: "send-event",
      runId,
      event: "NEXT",
    });
    expectSuccess(finalTransition);
    const completedData = parsePlaybookToolData(finalTransition.data);
    expect(completedData.activeRun.status).toBe("completed");
    expect(completedData.activeRun.currentState).toBe("complete");
  });

  it("reports the latest completed conversation run when no active run remains", async () => {
    const harness = createPluginHarness({ dataDir: await tempStorageDir() });
    await installPlaybooks(harness, {});
    addPlaybookEntity(harness);

    const started = await harness.executeTool(
      "playbook_manage",
      {
        action: "start",
        playbookId: "rover-onboarding",
        lifecycle: "onboarding",
      },
      { conversationId: "web-completed-status" },
    );
    expectSuccess(started);
    const runId = parsePlaybookToolData(started.data).activeRun.id;

    expectSuccess(
      await harness.executeTool("playbook_manage", {
        action: "send-event",
        runId,
        event: "NEXT",
      }),
    );
    expectSuccess(
      await harness.executeTool("playbook_manage", {
        action: "send-event",
        runId,
        event: "NEXT",
      }),
    );

    const status = await harness.executeTool(
      "playbook_manage",
      { action: "status", playbookId: "rover-onboarding" },
      { conversationId: "web-completed-status" },
    );
    expectSuccess(status);
    const statusData = parsePlaybookToolData(status.data);
    expect(statusData.activeRun.id).toBe(runId);
    expect(statusData.activeRun.status).toBe("completed");
    expect(statusData.activeRun.currentState).toBe("complete");
    expect(statusData.currentState?.id).toBe("complete");

    const staleRunStatus = await harness.executeTool(
      "playbook_manage",
      {
        action: "status",
        runId: "rover-onboarding",
        playbookId: "rover-onboarding",
      },
      { conversationId: "web-completed-status" },
    );
    expectSuccess(staleRunStatus);
    expect(parsePlaybookToolData(staleRunStatus.data).activeRun.id).toBe(runId);
  });

  it("reports blocked gated NEXT with concise status guidance", async () => {
    const harness = createPluginHarness({ dataDir: await tempStorageDir() });
    await installPlaybooks(
      harness,
      {},
      goalCheck(async () => ({
        met: false,
        reason: "No matching evidence.",
      })),
    );
    addPlaybookEntity(harness, {
      ...playbookBody,
      states: [
        {
          id: "welcome",
          title: "Welcome",
          instructions: ["Ask whether to continue."],
          requiredDetails: [],
          doneWhen: [],
          transitions: [{ event: "NEXT", target: "identity" }],
        },
        {
          id: "identity",
          title: "Identity",
          instructions: ["Create or update the anchor profile."],
          requiredDetails: [],
          doneWhen: ["The anchor profile has been created or updated."],
          transitions: [
            { event: "NEXT", target: "seed" },
            { event: "SKIP", target: "seed" },
          ],
        },
        seedState,
        completeState,
      ],
    });

    const runId = await startRun(harness, "web-status-guidance");
    expectSuccess(
      await harness.executeTool("playbook_manage", {
        action: "send-event",
        runId,
        event: "NEXT",
      }),
    );
    expectError(
      await harness.executeTool("playbook_manage", {
        action: "send-event",
        runId,
        event: "NEXT",
      }),
    );

    const status = await harness.executeTool("playbook_manage", {
      action: "status",
      runId,
    });
    expectSuccess(status);
    const data = parsePlaybookToolData(status.data);
    expect(data.validEvents).toEqual(["SKIP"]);
    expect(data.operatorActions).toEqual([]);
    expect(data.blockedEvents).toEqual(["NEXT"]);
    expect(data.currentState?.id).toBe("identity");
    expect(data.activeRun.gateVerdicts).toEqual([
      expect.objectContaining({
        stateId: "identity",
        met: false,
        reason: "No matching evidence.",
      }),
    ]);
    expect(data.guidance).toBeUndefined();
  });

  it("uses context judge for production goal checks when no stub is injected", async () => {
    const harness = createPluginHarness({ dataDir: await tempStorageDir() });
    const judge = mock(async () => ({
      verdict: { met: true, reason: "The KB contains the requested outcome." },
      usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
    }));
    Object.assign(harness.getMockShell(), { judge });
    await installPlaybooks(harness, {});
    addPlaybookEntity(harness, {
      ...playbookBody,
      states: [
        {
          id: "welcome",
          title: "Welcome",
          instructions: ["Ask whether to continue."],
          requiredDetails: [],
          doneWhen: [],
          transitions: [{ event: "NEXT", target: "identity" }],
        },
        {
          id: "identity",
          title: "Identity",
          instructions: ["Capture the operator identity."],
          requiredDetails: [],
          doneWhen: ["The brain knows who the operator is."],
          transitions: [{ event: "NEXT", target: "complete" }],
        },
        completeState,
      ],
    });

    const runId = await startRun(harness, "web-context-judge");
    expectSuccess(
      await harness.executeTool("playbook_manage", {
        action: "send-event",
        runId,
        event: "NEXT",
      }),
    );
    const advanced = await harness.executeTool("playbook_manage", {
      action: "send-event",
      runId,
      event: "NEXT",
    });

    expectSuccess(advanced);
    expect(parsePlaybookToolData(advanced.data).activeRun.currentState).toBe(
      "complete",
    );
    expect(judge).toHaveBeenCalledWith(
      expect.objectContaining({
        instruction: expect.stringContaining("playbook goal"),
        material: expect.stringContaining(
          "The brain knows who the operator is.",
        ),
      }),
    );
  });

  it("records judge errors as blocking goal status", async () => {
    const harness = createPluginHarness({ dataDir: await tempStorageDir() });
    Object.assign(harness.getMockShell(), {
      judge: mock(async () => {
        throw new Error("judge unavailable");
      }),
    });
    await installPlaybooks(harness, {});
    addPlaybookEntity(harness, {
      ...playbookBody,
      states: [
        {
          id: "welcome",
          title: "Welcome",
          instructions: ["Ask whether to continue."],
          requiredDetails: [],
          doneWhen: [],
          transitions: [{ event: "NEXT", target: "identity" }],
        },
        {
          id: "identity",
          title: "Identity",
          instructions: ["Capture the operator identity."],
          requiredDetails: [],
          doneWhen: ["The brain knows who the operator is."],
          transitions: [{ event: "NEXT", target: "complete" }],
        },
        completeState,
      ],
    });

    const runId = await startRun(harness, "web-judge-error");
    expectSuccess(
      await harness.executeTool("playbook_manage", {
        action: "send-event",
        runId,
        event: "NEXT",
      }),
    );
    expectError(
      await harness.executeTool("playbook_manage", {
        action: "send-event",
        runId,
        event: "NEXT",
      }),
    );

    const status = await harness.executeTool("playbook_manage", {
      action: "status",
      runId,
    });
    expectSuccess(status);
    expect(
      parsePlaybookToolData(status.data).activeRun.gateVerdicts[0]?.reason,
    ).toContain("judge unavailable");
  });

  it("verifies only the current matching save, never a side note plus earlier evidence", async () => {
    const harness = createPluginHarness({ dataDir: await tempStorageDir() });
    const garden = "Buy potting soil and basil seeds.";
    const handoff = "Decision: two branches. Mina sends the rota by Thursday.";
    const materials: string[] = [];
    const judge = mock(async ({ material }: { material: string }) => {
      materials.push(material);
      return {
        verdict: { met: material.includes(handoff), reason: "Checked handoff" },
        usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
      };
    });
    Object.assign(harness.getMockShell(), { judge });
    await installPlaybooks(harness, {});
    const outcome =
      "The note records a decision and an action with an owner and deadline.";
    addPlaybookEntity(
      harness,
      parsePlaybookBody(`Prepare a handoff.

## Handoff

Save the decisions.

Done when:
- Saved: note
- ${outcome}

## Finish

Handoff ready.`),
    );
    const conversationId = "handoff-outcome";
    const runId = await startRun(harness, conversationId);
    const context = agentContextContract.response.parse(
      await harness.sendMessage(agentContextContract.name, {
        conversationId,
        message: "Save the handoff.",
        interfaceType: "web-chat",
        userPermissionLevel: "admin",
      }),
    );
    const offer = context.items[0]?.writeApproval;
    if (!offer) throw new Error("Expected an explicit approval choice");
    expect(offer.targets).toEqual([
      { toolName: "system_create", entityType: "note" },
      { toolName: "system_update", entityType: "note" },
    ]);
    expect(offer.label).toBe("Save for “Rover Onboarding”");
    const status = async (): Promise<z.output<typeof runSummarySchema>> => {
      const response = await harness.executeTool("playbook_manage", {
        action: "status",
        runId,
      });
      expectSuccess(response);
      return parsePlaybookToolData(response.data).activeRun;
    };
    const write = async (
      operation: "created" | "updated",
      entityType: string,
      id: string,
      content?: string,
      step: string | null = offer.step,
    ): Promise<void> => {
      await harness.sendMessage(
        `entity:${operation}`,
        {
          entityType,
          entityId: id,
          conversationId,
          userPermissionLevel: "admin",
          ...(step ? { playbookStep: step } : {}),
          ...(content
            ? {
                entity: {
                  id,
                  entityType,
                  content,
                  contentHash: computeContentHash(content),
                  created: "2026-11-07T00:00:00.000Z",
                  updated: "2026-11-07T00:00:00.000Z",
                  visibility: "restricted",
                  metadata: { title: "Meeting handoff" },
                },
              }
            : {}),
        },
        "entity-service",
        true,
      );
    };
    // Even a perfect handoff must not count on Save only or a stale choice.
    await write("created", "note", "separate", handoff, null);
    await write("created", "note", "old", handoff, "previous-visit");
    expect(judge).not.toHaveBeenCalled();
    expect(await status()).toMatchObject({ status: "active", evidence: [] });
    await write("created", "post", "other", handoff);
    await write("created", "note", "missing");
    await write("created", "note", "too-long", handoff + "x".repeat(8000));
    expect(judge).not.toHaveBeenCalled();
    expect((await status()).status).toBe("active");

    await write("created", "note", "garden", garden);
    expect((await status()).status).toBe("active");
    const receipt = agentContextContract.response.parse(
      await harness.sendMessage(agentContextContract.name, {
        conversationId,
        message: "Saved the garden note.",
        phase: "confirmation",
        interfaceType: "web-chat",
        userPermissionLevel: "admin",
      }),
    );
    expect(receipt.items[0]).toMatchObject({
      source: "playbook-receipt",
      id: offer.step,
      content: expect.stringContaining("still open"),
    });
    expectError(
      await harness.executeTool("playbook_manage", {
        action: "send-event",
        runId,
        event: "NEXT",
        fromState: "handoff",
      }),
    );
    expect(judge).toHaveBeenCalledTimes(1);

    await write("updated", "note", "minutes", handoff);
    expect(await status()).toMatchObject({
      status: "completed",
      currentState: "finish",
    });
    expect(materials.map((text) => JSON.parse(text))).toEqual(
      [garden, handoff].map((content) => ({
        outcomes: [outcome],
        record: { content, visibility: "restricted" },
      })),
    );
  });

  it("includes entity details in runtime evidence for generic goal checks", async () => {
    const evaluate = mock(async (input: GoalCheckInput) => {
      expect(input.evidence[0]?.data).toMatchObject({
        entityType: "note",
        entityId: "seed-note",
        operation: "created",
        title: "Seed note",
        contentPreview: "Rough idea worth remembering.",
      });
      return { met: true, reason: "The seed note was recorded." };
    });
    const harness = createPluginHarness({ dataDir: await tempStorageDir() });
    await installPlaybooks(harness, {}, goalCheck(evaluate));
    addPlaybookEntity(harness, {
      ...playbookBody,
      states: [
        {
          id: "welcome",
          title: "Welcome",
          instructions: ["Save a seed."],
          requiredDetails: [],
          doneWhen: ["A first knowledge seed has been saved."],
          transitions: [{ event: "NEXT", target: "complete" }],
        },
        completeState,
      ],
    });

    const conversationId = "web-runtime-evidence-details";
    const runId = await startRun(harness, conversationId);

    await harness.sendMessage(
      "entity:created",
      {
        entityType: "note",
        entityId: "seed-note",
        userPermissionLevel: "admin",
        conversationId,
        entity: {
          id: "seed-note",
          entityType: "note",
          content: "Rough idea worth remembering.",
          contentHash: "seed-hash",
          created: "2026-11-07T00:00:00.000Z",
          updated: "2026-11-07T00:00:00.000Z",
          visibility: "public",
          metadata: { title: "Seed note" },
        },
      },
      "entity-service",
      true,
    );

    const status = await harness.executeTool("playbook_manage", {
      action: "status",
      runId,
    });
    expectSuccess(status);
    const data = parsePlaybookToolData(status.data);
    expect(data.activeRun.currentState).toBe("complete");
    const visibleEvidenceData = data.activeRun.evidence[0]?.data;
    expect(visibleEvidenceData).toEqual({
      entityType: "note",
      entityId: "seed-note",
      operation: "created",
    });
    expect(evaluate).toHaveBeenCalledTimes(1);
  });

  it("records evidence from an entity the worker created for the run", async () => {
    const evaluate = mock(async () => ({
      met: true,
      reason: "The seed note was recorded.",
    }));
    const harness = createPluginHarness({ dataDir: await tempStorageDir() });
    await installPlaybooks(harness, {}, goalCheck(evaluate));
    addPlaybookEntity(harness, {
      ...playbookBody,
      states: [
        {
          id: "welcome",
          title: "Welcome",
          instructions: ["Save a seed."],
          requiredDetails: [],
          doneWhen: ["A first knowledge seed has been saved."],
          transitions: [{ event: "NEXT", target: "complete" }],
        },
        completeState,
      ],
    });
    const conversationId = "worker-runtime-evidence";
    const runId = await startRun(harness, conversationId);

    await harness.getMockShell().getMessageBus().deliverPeer("entity:created", {
      entityType: "note",
      entityId: "seed-note",
      userPermissionLevel: "admin",
      conversationId,
    });

    const status = await harness.executeTool("playbook_manage", {
      action: "status",
      runId,
    });
    expectSuccess(status);
    expect(parsePlaybookToolData(status.data).activeRun.evidence).toEqual([
      expect.objectContaining({
        data: {
          entityType: "note",
          entityId: "seed-note",
          operation: "created",
        },
      }),
    ]);
  });

  it("auto-advances a gated NEXT after runtime evidence satisfies it", async () => {
    const evaluate = mock(async (input) => {
      expect(input.evidence).toHaveLength(1);
      return {
        met: true,
        reason: "The profile update was recorded as runtime evidence.",
      };
    });
    const harness = createPluginHarness({ dataDir: await tempStorageDir() });
    await installPlaybooks(harness, {}, goalCheck(evaluate));
    addPlaybookEntity(harness, {
      ...playbookBody,
      states: [
        {
          id: "welcome",
          title: "Welcome",
          instructions: ["Ask whether to continue."],
          requiredDetails: [],
          doneWhen: [],
          transitions: [{ event: "NEXT", target: "identity" }],
        },
        {
          id: "identity",
          title: "Identity",
          instructions: ["Create or update the anchor profile."],
          requiredDetails: [],
          doneWhen: ["The anchor profile has been created or updated."],
          transitions: [{ event: "NEXT", target: "seed" }],
        },
        seedState,
        completeState,
      ],
    });

    const conversationId = "web-runtime-evidence-gate";
    const runId = await startRun(harness, conversationId);
    expectSuccess(
      await harness.executeTool("playbook_manage", {
        action: "send-event",
        runId,
        event: "NEXT",
      }),
    );

    await harness.sendMessage(
      "entity:updated",
      {
        entityType: "anchor-profile",
        entityId: "anchor-profile",
        userPermissionLevel: "admin",
        conversationId,
      },
      "entity-service",
      true,
    );

    const status = await harness.executeTool("playbook_manage", {
      action: "status",
      runId,
    });
    expectSuccess(status);
    const data = parsePlaybookToolData(status.data);
    expect(evaluate).toHaveBeenCalledTimes(1);
    expect(data.activeRun.currentState).toBe("seed");
    expect(data.activeRun.completedStates).toEqual(["welcome", "identity"]);
    expect(data.activeRun.gateVerdicts).toContainEqual(
      expect.objectContaining({
        goal: ["The anchor profile has been created or updated."],
        met: true,
        reason: "The profile update was recorded as runtime evidence.",
      }),
    );
  });

  it("blocks gated NEXT when the goal check returns not met", async () => {
    const harness = createPluginHarness({ dataDir: await tempStorageDir() });
    await installPlaybooks(
      harness,
      {},
      goalCheck(async () => ({
        met: false,
        reason: "No matching evidence.",
      })),
    );
    addPlaybookEntity(harness, {
      ...playbookBody,
      states: [
        {
          id: "welcome",
          title: "Welcome",
          instructions: ["Ask whether to continue."],
          requiredDetails: [],
          doneWhen: [],
          transitions: [{ event: "NEXT", target: "identity" }],
        },
        {
          id: "identity",
          title: "Identity",
          instructions: ["Create or update the anchor profile."],
          requiredDetails: [],
          doneWhen: ["The anchor profile has been created or updated."],
          transitions: [
            { event: "NEXT", target: "seed" },
            { event: "SKIP", target: "seed" },
          ],
        },
        seedState,
        completeState,
      ],
    });

    const runId = await startRun(harness, "web-unsatisfied-gate");
    expectSuccess(
      await harness.executeTool("playbook_manage", {
        action: "send-event",
        runId,
        event: "NEXT",
      }),
    );

    expectError(
      await harness.executeTool("playbook_manage", {
        action: "send-event",
        runId,
        event: "NEXT",
      }),
    );
    expectSuccess(
      await harness.executeTool("playbook_manage", {
        action: "send-event",
        runId,
        event: "SKIP",
      }),
    );
  });

  it("advances gated NEXT when the goal check returns met", async () => {
    const harness = createPluginHarness({ dataDir: await tempStorageDir() });
    await installPlaybooks(
      harness,
      {},
      goalCheck(async () => ({
        met: true,
        reason: "The profile exists in the KB.",
      })),
    );
    addPlaybookEntity(harness, {
      ...playbookBody,
      states: [
        {
          id: "welcome",
          title: "Welcome",
          instructions: ["Ask whether to continue."],
          requiredDetails: [],
          doneWhen: [],
          transitions: [{ event: "NEXT", target: "identity" }],
        },
        {
          id: "identity",
          title: "Identity",
          instructions: ["Create or update the anchor profile."],
          requiredDetails: [],
          doneWhen: ["The anchor profile has been created or updated."],
          transitions: [{ event: "NEXT", target: "seed" }],
        },
        seedState,
        completeState,
      ],
    });

    const runId = await startRun(harness, "web-met-gate");
    expectSuccess(
      await harness.executeTool("playbook_manage", {
        action: "send-event",
        runId,
        event: "NEXT",
      }),
    );

    const advanced = await harness.executeTool("playbook_manage", {
      action: "send-event",
      runId,
      event: "NEXT",
    });
    expectSuccess(advanced);
    const activeRun = parsePlaybookToolData(advanced.data).activeRun;
    expect(activeRun.currentState).toBe("seed");
    expect(activeRun.gateVerdicts).toContainEqual(
      expect.objectContaining({
        goal: ["The anchor profile has been created or updated."],
        met: true,
        reason: "The profile exists in the KB.",
      }),
    );
  });

  it("tolerates a corrupt legacy snapshot and derives machine state from currentState", async () => {
    const harness = await installHarness();
    const runId = await startRun(harness, "web-corrupt-snapshot");

    const store = harness
      .getMockShell()
      .getRuntimeState()
      .scoped({ namespace: "playbooks.runs", schema: playbookRunSchema });
    const stored = await store.get(runId);
    if (!stored) throw new Error("Expected stored run");
    await store.set(runId, { ...stored, snapshot: { bogus: true } });

    const transitioned = await harness.executeTool("playbook_manage", {
      action: "send-event",
      runId,
      event: "NEXT",
    });
    expectSuccess(transitioned);
    expect(
      parsePlaybookToolData(transitioned.data).activeRun.currentState,
    ).toBe("seed");
  });

  it("treats currentState as the source of truth when a legacy snapshot disagrees", async () => {
    const harness = await installHarness();
    const runId = await startRun(harness, "web-drifted-snapshot");

    const store = harness
      .getMockShell()
      .getRuntimeState()
      .scoped({ namespace: "playbooks.runs", schema: playbookRunSchema });
    const stored = await store.get(runId);
    if (!stored) throw new Error("Expected stored run");
    await store.set(runId, {
      ...stored,
      currentState: "seed",
      snapshot: { status: "active", value: "welcome" },
    });

    const transitioned = await harness.executeTool("playbook_manage", {
      action: "send-event",
      runId,
      event: "NEXT",
    });
    expectSuccess(transitioned);
    const data = parsePlaybookToolData(transitioned.data);
    expect(data.activeRun.currentState).toBe("complete");
    expect(data.activeRun.status).toBe("completed");
  });

  it("prefers the latest active run for global playbook and lifecycle lookups", async () => {
    const harness = await installHarness();

    const completedRunId = await startRun(harness, "conversation-completed");
    expectSuccess(
      await harness.executeTool("playbook_manage", {
        action: "send-event",
        runId: completedRunId,
        event: "NEXT",
      }),
    );
    expectSuccess(
      await harness.executeTool("playbook_manage", {
        action: "send-event",
        runId: completedRunId,
        event: "NEXT",
      }),
    );

    const activeRunId = await startRun(harness, "conversation-active");

    const byPlaybook = await harness.executeTool("playbook_manage", {
      action: "status",
      playbookId: "rover-onboarding",
    });
    expectSuccess(byPlaybook);
    expect(parsePlaybookToolData(byPlaybook.data).activeRun.id).toBe(
      activeRunId,
    );

    const byLifecycle = await harness.executeTool("playbook_manage", {
      action: "status",
      lifecycle: "onboarding",
    });
    expectSuccess(byLifecycle);
    expect(parsePlaybookToolData(byLifecycle.data).activeRun.id).toBe(
      activeRunId,
    );
  });

  it("rejects an event whose fromState no longer matches the current run state", async () => {
    const harness = await installHarness();
    const runId = await startRun(harness, "web-stale-from-state");

    expectSuccess(
      await harness.executeTool("playbook_manage", {
        action: "send-event",
        runId,
        event: "NEXT",
        fromState: "welcome",
      }),
    );

    const stale = await harness.executeTool("playbook_manage", {
      action: "send-event",
      runId,
      event: "NEXT",
      fromState: "welcome",
    });

    expectError(stale);
    expect(stale.error).toContain("Stale playbook event");
    expect(stale.error).toContain("seed");

    const status = await harness.executeTool("playbook_manage", {
      action: "status",
      runId,
    });
    expectSuccess(status);
    expect(parsePlaybookToolData(status.data).activeRun.currentState).toBe(
      "seed",
    );
  });

  it("applies exactly one of two concurrent duplicate events", async () => {
    const harness = await installHarness();
    const runId = await startRun(harness, "web-concurrent-duplicate");

    const results = await Promise.all([
      harness.executeTool("playbook_manage", {
        action: "send-event",
        runId,
        event: "NEXT",
        fromState: "welcome",
      }),
      harness.executeTool("playbook_manage", {
        action: "send-event",
        runId,
        event: "NEXT",
        fromState: "welcome",
      }),
    ]);

    const succeeded = results.filter(
      (result) => "success" in result && result.success,
    );
    expect(succeeded).toHaveLength(1);

    const status = await harness.executeTool("playbook_manage", {
      action: "status",
      runId,
    });
    expectSuccess(status);
    expect(parsePlaybookToolData(status.data).activeRun.currentState).toBe(
      "seed",
    );
  });

  it("serializes evidence auto-advance against operator events so neither update is lost", async () => {
    let resolveGoalCheck:
      ((result: { met: boolean; reason: string }) => void) | undefined;
    let signalGoalCheckStarted: (() => void) | undefined;
    const goalCheckStarted = new Promise<void>((resolve) => {
      signalGoalCheckStarted = resolve;
    });
    const evaluate = mock(async () => {
      signalGoalCheckStarted?.();
      return new Promise<{ met: boolean; reason: string }>((resolve) => {
        resolveGoalCheck = resolve;
      });
    });
    const harness = createPluginHarness({ dataDir: await tempStorageDir() });
    await installPlaybooks(harness, {}, goalCheck(evaluate));
    addPlaybookEntity(harness, {
      ...playbookBody,
      states: [
        {
          id: "welcome",
          title: "Welcome",
          instructions: ["Ask whether to continue."],
          requiredDetails: [],
          doneWhen: [],
          transitions: [{ event: "NEXT", target: "identity" }],
        },
        {
          id: "identity",
          title: "Identity",
          instructions: ["Create or update the anchor profile."],
          requiredDetails: [],
          doneWhen: ["The anchor profile has been created or updated."],
          transitions: [
            { event: "NEXT", target: "seed" },
            { event: "SKIP", target: "complete" },
          ],
        },
        seedState,
        completeState,
      ],
    });

    const conversationId = "web-evidence-operator-race";
    const runId = await startRun(harness, conversationId);
    expectSuccess(
      await harness.executeTool("playbook_manage", {
        action: "send-event",
        runId,
        event: "NEXT",
      }),
    );

    const evidencePromise = harness.sendMessage(
      "entity:updated",
      {
        entityType: "anchor-profile",
        entityId: "anchor-profile",
        userPermissionLevel: "admin",
        conversationId,
      },
      "entity-service",
      true,
    );
    await goalCheckStarted;

    const skipPromise = harness.executeTool("playbook_manage", {
      action: "send-event",
      runId,
      event: "SKIP",
      fromState: "identity",
    });
    resolveGoalCheck?.({ met: true, reason: "Profile updated." });
    await evidencePromise;
    const skip = await skipPromise;

    expectError(skip);
    expect(skip.error).toContain("Stale playbook event");

    const status = await harness.executeTool("playbook_manage", {
      action: "status",
      runId,
    });
    expectSuccess(status);
    const data = parsePlaybookToolData(status.data);
    expect(data.activeRun.currentState).toBe("seed");
    expect(data.activeRun.status).toBe("active");
    expect(data.activeRun.completedStates).toEqual(["welcome", "identity"]);
    expect(evaluate).toHaveBeenCalledTimes(1);
  });

  it("scopes the progress display and exit to the admin's conversation and exact run", async () => {
    const harness = await installHarness();
    const conversationId = "progress";
    const runId = await startRun(harness, conversationId);
    const progress = { conversationId, userPermissionLevel: "admin" };
    expect(
      await harness.sendMessage("playbooks:progress", {
        ...progress,
        userPermissionLevel: "trusted",
      }),
    ).toBeNull();
    expect(
      await harness.sendMessage("playbooks:progress", {
        ...progress,
        conversationId: "other",
      }),
    ).toBeNull();
    const action = {
      type: "event",
      event: "EXIT_PLAYBOOK",
      runId,
      fromState: "welcome",
    };
    const request = {
      ...progress,
      interfaceType: "web-chat",
      channelName: "Web Chat",
      isAnchor: true,
    };
    expect(
      await harness.sendMessage(agentActionContract.name, {
        ...request,
        action: { ...action, runId: "different" },
      }),
    ).toBeNull();
    expect(await harness.sendMessage("playbooks:progress", progress)).toEqual({
      runId,
      title: "Rover Onboarding",
      currentState: "welcome",
      canSkip: true,
      linear: false,
      completed: false,
      steps: [
        {
          id: "welcome",
          title: "Welcome",
          done: false,
          skipped: false,
          optional: true,
        },
      ],
    });
    expect(
      await harness.sendMessage(agentActionContract.name, {
        ...request,
        action,
      }),
    ).toMatchObject({ text: "Playbook closed. Your saved work is unchanged." });
    expect(
      await harness.sendMessage("playbooks:progress", progress),
    ).toBeNull();
  });

  it("rejects a stale structured action after the run advanced", async () => {
    const harness = await installHarness();
    const runId = await startRun(harness, "web-stale-action");
    expectSuccess(
      await harness.executeTool("playbook_manage", {
        action: "send-event",
        runId,
        event: "NEXT",
      }),
    );

    const response = agentActionContract.response.parse(
      await harness.sendMessage(agentActionContract.name, {
        conversationId: "web-stale-action",
        interfaceType: "web-chat",
        channelName: "Web Chat",
        userPermissionLevel: "admin",
        isAnchor: false,
        action: { type: "event", event: "NEXT", fromState: "welcome" },
      }),
    );

    expect(response?.text).toContain("I couldn't continue the playbook");
    expect(response?.text).toContain("Stale playbook event");

    const status = await harness.executeTool("playbook_manage", {
      action: "status",
      runId,
    });
    expectSuccess(status);
    expect(parsePlaybookToolData(status.data).activeRun.currentState).toBe(
      "seed",
    );
  });

  it("resolves run-scoped tools from the active conversation playbook when runId is omitted", async () => {
    const harness = await installHarness();
    await startRun(harness, "web-scoped-tools");

    const status = await harness.executeTool(
      "playbook_manage",
      { action: "status" },
      { conversationId: "web-scoped-tools" },
    );
    expectSuccess(status);
    expect(parsePlaybookToolData(status.data).activeRun.conversationId).toBe(
      "web-scoped-tools",
    );

    const transitioned = await harness.executeTool(
      "playbook_manage",
      { action: "send-event", event: "NEXT", context: { operatorReady: true } },
      { conversationId: "web-scoped-tools" },
    );
    expectSuccess(transitioned);
    expect(
      parsePlaybookToolData(transitioned.data).activeRun.currentState,
    ).toBe("seed");
  });

  it("ignores spoofed conversationId tool args and uses tool context for run inference", async () => {
    const harness = await installHarness();
    await startRun(harness, "real-conversation");

    const status = await harness.executeTool(
      "playbook_manage",
      { action: "status", conversationId: "fake-conversation" },
      { conversationId: "real-conversation" },
    );

    expectSuccess(status);
    expect(parsePlaybookToolData(status.data).activeRun.conversationId).toBe(
      "real-conversation",
    );
  });

  it("errors when run-scoped tools cannot infer exactly one active conversation playbook", async () => {
    const harness = await installHarness();

    const missing = await harness.executeTool(
      "playbook_manage",
      { action: "status" },
      { conversationId: "web-no-run" },
    );
    expectError(missing);

    addPlaybookEntity(harness, playbookBody, "rover-onboarding-alt");
    await startRun(harness, "web-ambiguous-run");
    await startRun(harness, "web-ambiguous-run", "rover-onboarding-alt");

    const ambiguous = await harness.executeTool(
      "playbook_manage",
      { action: "send-event", event: "NEXT" },
      { conversationId: "web-ambiguous-run" },
    );
    expectError(ambiguous);
  });

  it("offers the immediate choice on confirmation and restores execution instructions on the next turn", async () => {
    const harness = createPluginHarness({ dataDir: await tempStorageDir() });
    await installPlaybooks(harness, {});
    addPlaybookEntity(harness, {
      ...playbookBody,
      states: [
        {
          ...welcomeState,
          doneWhen: ["Saved: note"],
          provenBy: ["saved:note:*"],
        },
        {
          ...seedState,
          prompt: undefined,
          instructions: [
            "Offer a draft or an outline.",
            "Retrieve the note.",
            "After the result, offer personalization.",
          ],
        },
        completeState,
      ],
    });
    const conversationId = "receipt";
    await startRun(harness, conversationId);
    await harness.sendMessage(
      "entity:created",
      {
        entityType: "note",
        entityId: "first-idea",
        userPermissionLevel: "admin",
        conversationId,
      },
      "entity-service",
      true,
    );
    const request = {
      conversationId,
      message: "Approved",
      interfaceType: "web-chat",
      userPermissionLevel: "admin",
    };
    const receipt = agentContextContract.response.parse(
      await harness.sendMessage(agentContextContract.name, {
        ...request,
        phase: "confirmation",
      }),
    );
    expect(receipt.items[0]?.content).toBe("Offer a draft or an outline.");
    const next = agentContextContract.response.parse(
      await harness.sendMessage(agentContextContract.name, {
        ...request,
        message: "Make an outline",
      }),
    );
    expect(next.items[0]?.content).toContain("Retrieve the note.");
    expect(next.items[0]?.content).toContain(
      "After the result, offer personalization.",
    );
  });

  it("injects active playbook state as agent context", async () => {
    const harness = await installHarness();

    await startRun(harness, "web-agent-context");

    const response = agentContextContract.response.parse(
      await harness.sendMessage(agentContextContract.name, {
        conversationId: "web-agent-context",
        message: "what next?",
        interfaceType: "web-chat",
        channelId: "web-agent-context",
        channelName: "Web Chat",
        userPermissionLevel: "admin",
      }),
    );

    expect(response.items).toHaveLength(1);
    expect(response.items[0]?.source).toBe("active-playbook");
    expect(response.items[0]?.content).toContain(
      "Current state title: Welcome",
    );
    expect(response.items[0]?.content).toContain(
      "Current state id (tool use only): welcome",
    );
    expect(response.items[0]?.content).toContain(
      "Do not mention raw playbook state IDs to the operator",
    );
    expect(response.items[0]?.content).toContain(
      "pass fromState set to the current state id",
    );
    expect(response.items[0]?.content).toContain("NEXT -> seed");
  });

  it("injects completed playbook states as agent context", async () => {
    const harness = await installHarness();
    const runId = await startRun(harness, "web-agent-context-completed");
    expectSuccess(
      await harness.executeTool("playbook_manage", {
        action: "send-event",
        runId,
        event: "NEXT",
      }),
    );

    const response = agentContextContract.response.parse(
      await harness.sendMessage(agentContextContract.name, {
        conversationId: "web-agent-context-completed",
        message: "transform it now",
        interfaceType: "web-chat",
        channelId: "web-agent-context-completed",
        channelName: "Web Chat",
        userPermissionLevel: "admin",
      }),
    );

    const content = response.items[0]?.content ?? "";
    expect(response.items[0]?.source).toBe("active-playbook");
    expect(content).toContain("Current state title: Seed");
    expect(content).toContain("Current state id (tool use only): seed");
    expect(content).toContain("Completed states:");
    expect(content).toContain("- welcome");
  });

  it("injects actionable run identity, required details, and unsatisfied Done When gates as agent context", async () => {
    const harness = createPluginHarness({ dataDir: await tempStorageDir() });
    await installPlaybooks(harness, {});
    addPlaybookEntity(harness, {
      ...playbookBody,
      states: [
        {
          id: "welcome",
          title: "Welcome",
          instructions: ["Ask whether to continue."],
          requiredDetails: [],
          doneWhen: [],
          transitions: [{ event: "NEXT", target: "identity" }],
        },
        {
          id: "identity",
          title: "Identity",
          instructions: ["Create or update the anchor profile."],
          requiredDetails: ["name", "role", "audience"],
          doneWhen: ["The anchor profile has been created or updated."],
          transitions: [
            { event: "NEXT", target: "seed" },
            { event: "SKIP", target: "seed", label: "Skip for now" },
          ],
        },
        seedState,
        completeState,
      ],
    });

    const runId = await startRun(harness, "web-actionable-context");
    expectSuccess(
      await harness.executeTool("playbook_manage", {
        action: "send-event",
        runId,
        event: "NEXT",
      }),
    );

    const response = agentContextContract.response.parse(
      await harness.sendMessage(agentContextContract.name, {
        conversationId: "web-actionable-context",
        message: "what next?",
        interfaceType: "web-chat",
        channelId: "web-actionable-context",
        channelName: "Web Chat",
        userPermissionLevel: "admin",
      }),
    );

    expect(response.items).toHaveLength(1);
    const content = response.items[0]?.content ?? "";
    expect(content).toContain(`Run ID: ${runId}`);
    expect(content).toContain("Done when:");
    expect(content).toContain(
      "The anchor profile has been created or updated.",
    );
    expect(content).toContain("Goal status:");
    expect(content).toContain("Not yet met");
    expect(content).toContain("Valid continuation events:");
    expect(content).toContain("Available operator actions:");
    expect(content).toContain("SKIP -> seed: Skip for now");
    expect(content).toContain("Required details:");
    expect(content).toContain("- name");
    expect(content).toContain("- role");
    expect(content).toContain("- audience");
    expect(content).toContain("Blocked events:");
    expect(content).toContain("NEXT -> seed");
    expect(content).toContain(
      "do not call unrelated durable mutation tools such as system_create or system_update",
    );
  });
});
