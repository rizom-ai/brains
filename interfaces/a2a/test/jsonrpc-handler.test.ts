import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { TaskManager } from "../src/task-manager";
import { A2ATurnSupervisor } from "../src/turn-supervisor";
import {
  handleJsonRpc,
  handleStreamMessage,
  type JsonRpcResponse,
} from "../src/jsonrpc-handler";
import type {
  PublicAskAdmission,
  PublicAskAllowance,
  PublicAskCount,
  PublicAskHold,
} from "../src/public-asks";
import type { AgentNamespace, AgentResponse } from "@brains/plugins";
import type { Task } from "@a2a-js/sdk";
import { createMockLogger, waitUntil } from "@brains/test-utils";

const OK_USAGE = { promptTokens: 0, completionTokens: 0, totalTokens: 0 };
const OK_RESPONSE: AgentResponse = { text: "ok", usage: OK_USAGE };
const HOLD: PublicAskHold = {
  day: "2026-10-09",
  caller: "jo.example",
  tokens: 1_000,
};

function createMockAgentService(
  response?: Partial<AgentResponse>,
): AgentNamespace {
  const r: AgentResponse = {
    text: response?.text ?? "Hello from the agent",
    usage: response?.usage ?? {
      promptTokens: 10,
      completionTokens: 20,
      totalTokens: 30,
    },
    ...(response?.error !== undefined && { error: response.error }),
    ...(response?.toolResults ? { toolResults: response.toolResults } : {}),
    ...(response?.cards ? { cards: response.cards } : {}),
    ...(response?.pendingConfirmations
      ? { pendingConfirmations: response.pendingConfirmations }
      : {}),
  };
  return {
    chat: async () => r,
    confirmPendingAction: async () => r,
    invalidate: (): void => {},
  };
}

const PROVIDER_MESSAGE = "upstream model refused: quota exceeded for org-123";

/** An agent whose turn ends in an error without throwing, as a provider failure does. */
function createErroringAgentService(): AgentNamespace {
  return createCustomAgentService({
    chat: async () => ({
      error: PROVIDER_MESSAGE,
      text: `Error: ${PROVIDER_MESSAGE}`,
      usage: OK_USAGE,
    }),
  });
}

function createCustomAgentService(
  overrides: Partial<AgentNamespace>,
): AgentNamespace {
  const base = createMockAgentService();
  return { ...base, ...overrides };
}

/**
 * message/send returns as soon as the task is accepted and finishes the turn in
 * the background, so tests that read the outcome must wait for the task to leave
 * its in-flight states. Waiting on the state the assertion reads also reports
 * the state it got stuck in, where a sleep could only report "still working".
 */
async function waitForTaskState(
  taskManager: TaskManager,
  taskId: string,
  state: Task["status"]["state"],
): Promise<void> {
  await waitUntil(
    () => taskManager.getTask(taskId)?.task.status.state === state,
    `task ${taskId} to reach "${state}"`,
  );
}

/**
 * Assert response is a success and return the task result
 */
function expectSuccess(response: JsonRpcResponse): Task {
  expect(response.error).toBeUndefined();
  if (response.error) throw new Error("unreachable");
  return response.result;
}

/**
 * Assert response is an error and return the error object
 */
function expectError(response: JsonRpcResponse): {
  code: number;
  message: string;
} {
  expect(response.result).toBeUndefined();
  if (response.result) throw new Error("unreachable");
  return response.error;
}

/**
 * Extract text from the first text part of a task's status message
 */
function statusMessageText(task: Task): string {
  const msg = task.status.message;
  if (!msg) throw new Error("No status message");
  const parts = msg.parts;
  if (parts.length === 0) throw new Error("No parts in status message");
  const first = parts[0];
  if (!first) throw new Error("First part is undefined");
  if (first.kind !== "text") throw new Error("First part is not text");
  return first.text;
}

/**
 * Helper to build a valid JSON-RPC request
 */
function rpcRequest(
  method: string,
  params: Record<string, unknown>,
  id: string | number = 1,
): {
  jsonrpc: "2.0";
  id: string | number;
  method: string;
  params: Record<string, unknown>;
} {
  return { jsonrpc: "2.0", id, method, params };
}

/** Standard user message params */
function userMessage(
  text: string,
  extra?: Record<string, unknown>,
): Record<string, unknown> {
  return {
    message: {
      kind: "message",
      messageId: "msg-1",
      role: "user",
      parts: [{ kind: "text", text }],
      ...extra,
    },
  };
}

describe("JSON-RPC Handler", () => {
  let taskManager: TaskManager;
  let turnSupervisor: A2ATurnSupervisor;
  let agentService: AgentNamespace;

  beforeEach(() => {
    taskManager = new TaskManager();
    turnSupervisor = new A2ATurnSupervisor();
    agentService = createMockAgentService();
  });

  afterEach(async () => {
    await turnSupervisor.close();
  });

  describe("message/send", () => {
    it("should pass message to AgentService with correct conversation ID", async () => {
      let capturedMessage = "";
      let capturedConversationId = "";

      const trackingService = createCustomAgentService({
        chat: async (message, conversationId) => {
          capturedMessage = message;
          capturedConversationId = conversationId;
          return OK_RESPONSE;
        },
      });

      const request = rpcRequest("message/send", userMessage("Hello agent"));
      await handleJsonRpc(request, {
        taskManager,
        turnSupervisor,
        agentService: trackingService,
        callerPermissionLevel: "public",
      });

      expect(capturedMessage).toBe("Hello agent");
      expect(capturedConversationId).toStartWith("a2a:");
    });

    it("should pass caller permission level to AgentService", async () => {
      let capturedLevel = "";

      const trackingService = createCustomAgentService({
        chat: async (_message, _conversationId, context) => {
          capturedLevel = context?.userPermissionLevel ?? "public";
          return OK_RESPONSE;
        },
      });

      const request = rpcRequest("message/send", userMessage("Hello"));
      await handleJsonRpc(request, {
        taskManager,
        turnSupervisor,
        agentService: trackingService,
        callerPermissionLevel: "trusted",
      });

      expect(capturedLevel).toBe("trusted");
    });

    it("should use contextId from message when provided", async () => {
      const request = rpcRequest(
        "message/send",
        userMessage("Hello", {
          contextId: "existing-context-123",
        }),
      );

      const response = await handleJsonRpc(request, {
        taskManager,
        turnSupervisor,
        agentService,
        callerPermissionLevel: "public",
      });

      const task = expectSuccess(response);
      expect(task.contextId).toBe("existing-context-123");
    });

    it("should concatenate multiple text parts", async () => {
      let capturedMessage = "";

      const trackingService = createCustomAgentService({
        chat: async (message) => {
          capturedMessage = message;
          return OK_RESPONSE;
        },
      });

      const request = rpcRequest("message/send", {
        message: {
          kind: "message",
          messageId: "msg-1",
          role: "user",
          parts: [
            { kind: "text", text: "First part." },
            { kind: "text", text: "Second part." },
          ],
        },
      });

      await handleJsonRpc(request, {
        taskManager,
        turnSupervisor,
        agentService: trackingService,
        callerPermissionLevel: "public",
      });

      expect(capturedMessage).toBe("First part.\nSecond part.");
    });

    it("should store the task for later retrieval", async () => {
      const request = rpcRequest("message/send", userMessage("Hello"));

      const response = await handleJsonRpc(request, {
        taskManager,
        turnSupervisor,
        agentService,
        callerPermissionLevel: "public",
      });

      const task = expectSuccess(response);
      expect(taskManager.getTask(task.id)).toMatchObject({ task });
    });

    it("attaches the answer's sources card as a task artifact", async () => {
      const citingService = createMockAgentService({
        text: "Cited answer",
        cards: [
          {
            kind: "sources",
            id: "sources-1",
            sources: [
              {
                id: "piece-1",
                title: "A piece",
                source: "yeehaa.io",
                url: "https://yeehaa.io/pieces/a-piece",
                brain: { name: "yeehaa", url: "https://yeehaa.io" },
              },
            ],
          },
        ],
      });

      const response = await handleJsonRpc(
        rpcRequest("message/send", userMessage("What do you know?")),
        {
          taskManager,
          turnSupervisor,
          agentService: citingService,
          callerPermissionLevel: "public",
        },
      );
      const task = expectSuccess(response);
      await waitForTaskState(taskManager, task.id, "completed");

      const completed = taskManager.getTask(task.id);
      expect(completed?.task.artifacts).toEqual([
        {
          artifactId: expect.any(String),
          name: "sources",
          parts: [
            {
              kind: "data",
              data: {
                sources: [
                  {
                    id: "piece-1",
                    title: "A piece",
                    source: "yeehaa.io",
                    url: "https://yeehaa.io/pieces/a-piece",
                    brain: { name: "yeehaa", url: "https://yeehaa.io" },
                  },
                ],
              },
            },
          ],
        },
      ]);
    });

    it("adds no artifact when the answer has no sources", async () => {
      const response = await handleJsonRpc(
        rpcRequest("message/send", userMessage("Hello")),
        {
          taskManager,
          turnSupervisor,
          agentService,
          callerPermissionLevel: "public",
        },
      );
      const task = expectSuccess(response);
      await waitForTaskState(taskManager, task.id, "completed");

      expect(taskManager.getTask(task.id)?.task.artifacts).toBeUndefined();
    });

    it("refuses a public caller over its allowance with a failed task, without a turn", async () => {
      let chats = 0;
      const service = createCustomAgentService({
        chat: async () => {
          chats += 1;
          return OK_RESPONSE;
        },
      });
      const response = await handleJsonRpc(
        rpcRequest("message/send", userMessage("Hello")),
        {
          taskManager,
          turnSupervisor,
          agentService: service,
          callerPermissionLevel: "public",
          callerDomain: "jo.example",
          publicAsks: {
            admit: async () => ({ ok: false, reason: "Over for today." }),
            count: async () => ({ ok: true }),
            settle: async () => {},
          },
        },
      );
      const task = expectSuccess(response);
      expect(task.status.state).toBe("failed");
      expect(statusMessageText(task)).toBe("Over for today.");
      expect(chats).toBe(0);
      // Nothing of a refused request is held: no task, no message text.
      expect(taskManager.size).toBe(0);
      expect(taskManager.getTask(task.id)).toBeUndefined();
      expect(JSON.stringify(task)).not.toContain("Hello");
    });

    it("answers busy, and admits no one, while the task store is full of tasks in flight", async () => {
      const full = new TaskManager(60 * 60 * 1000, 5 * 60 * 1000, 1);
      full.take(full.createTask("held").task.id, "start");
      let admits = 0;
      const response = await handleJsonRpc(
        rpcRequest("message/send", userMessage("Hello")),
        {
          taskManager: full,
          turnSupervisor,
          agentService,
          callerPermissionLevel: "public",
          publicAsks: {
            admit: async () => {
              admits += 1;
              return { ok: true, hold: HOLD };
            },
            count: async () => ({ ok: true }),
            settle: async () => {},
          },
        },
      );

      expect(expectError(response).code).toBe(-32000);
      expect(full.size).toBe(1);
      expect(admits).toBe(0);
    });

    it("settles an admitted public caller's answer tokens against its allowance", async () => {
      const calls: Array<[string, string | null, number?]> = [];
      const response = await handleJsonRpc(
        rpcRequest("message/send", userMessage("Hello")),
        {
          taskManager,
          turnSupervisor,
          agentService: createMockAgentService({
            usage: { promptTokens: 10, completionTokens: 20, totalTokens: 30 },
          }),
          callerPermissionLevel: "public",
          callerDomain: "jo.example",
          publicAsks: {
            admit: async (caller) => {
              calls.push(["admit", caller]);
              return { ok: true, hold: HOLD };
            },
            count: async () => ({ ok: true }),
            settle: async (hold, tokens) => {
              calls.push(["settle", hold.caller, tokens]);
            },
          },
        },
      );
      const task = expectSuccess(response);
      await waitForTaskState(taskManager, task.id, "completed");
      await waitUntil(() => calls.length === 2, "the answer to be settled");
      expect(calls).toEqual([
        ["admit", "jo.example"],
        ["settle", "jo.example", 30],
      ]);
    });

    it("releases an admitted public caller's hold when its turn fails without an answer", async () => {
      const settled: Array<[PublicAskHold, number]> = [];
      const response = await handleJsonRpc(
        rpcRequest("message/send", userMessage("Hello")),
        {
          taskManager,
          turnSupervisor,
          agentService: createCustomAgentService({
            chat: async () => {
              throw new Error("LLM provider unavailable");
            },
          }),
          callerPermissionLevel: "public",
          callerDomain: "jo.example",
          publicAsks: {
            admit: async () => ({ ok: true, hold: HOLD }),
            count: async () => ({ ok: true }),
            settle: async (hold, tokens) => {
              settled.push([hold, tokens]);
            },
          },
        },
      );
      const task = expectSuccess(response);
      await waitForTaskState(taskManager, task.id, "failed");
      await waitUntil(() => settled.length === 1, "the hold to be released");
      expect(settled).toEqual([[HOLD, 0]]);
    });

    it("releases the hold of a caller admitted just as the task store filled", async () => {
      const full = new TaskManager(60 * 60 * 1000, 5 * 60 * 1000, 1);
      const settled: Array<[PublicAskHold, number]> = [];
      const response = await handleJsonRpc(
        rpcRequest("message/send", userMessage("Hello")),
        {
          taskManager: full,
          turnSupervisor,
          agentService,
          callerPermissionLevel: "public",
          publicAsks: {
            admit: async () => {
              full.take(full.createTask("held").task.id, "start");
              return { ok: true, hold: HOLD };
            },
            count: async () => ({ ok: true }),
            settle: async (hold, tokens) => {
              settled.push([hold, tokens]);
            },
          },
        },
      );
      expect(expectError(response).code).toBe(-32000);
      expect(settled).toEqual([[HOLD, 0]]);
    });

    it("leaves trusted callers outside the public allowance", async () => {
      let admits = 0;
      const response = await handleJsonRpc(
        rpcRequest("message/send", userMessage("Hello")),
        {
          taskManager,
          turnSupervisor,
          agentService,
          callerPermissionLevel: "trusted",
          callerDomain: "jo.example",
          publicAsks: {
            admit: async () => {
              admits += 1;
              return { ok: false, reason: "never" };
            },
            count: async () => ({ ok: true }),
            settle: async () => {},
          },
        },
      );
      const task = expectSuccess(response);
      await waitForTaskState(taskManager, task.id, "completed");
      expect(admits).toBe(0);
    });

    it("fails an explicit agent error, without citing partial results or exposing diagnostics", async () => {
      const settled: number[] = [];
      const task = expectSuccess(
        await handleJsonRpc(
          rpcRequest("message/send", userMessage("Check this")),
          {
            taskManager,
            turnSupervisor,
            callerPermissionLevel: "public",
            agentService: createMockAgentService({
              text: "Try again later.",
              error: "internal diagnostic",
              cards: [
                {
                  kind: "sources",
                  id: "s",
                  sources: [{ id: "p", source: "partial" }],
                },
              ],
            }),
            publicAsks: {
              admit: async () => ({ ok: true, hold: HOLD }),
              count: async () => ({ ok: true }),
              settle: async (_, tokens) => {
                settled.push(tokens);
              },
            },
          },
        ),
      );
      await waitForTaskState(taskManager, task.id, "failed");
      const failed = taskManager.getTask(task.id)?.task;
      if (!failed) throw new Error("Missing task");
      expect(statusMessageText(failed)).toBe(
        "This brain could not answer the request.",
      );
      expect(failed.artifacts).toBeUndefined();
      expect(settled).toEqual([30]);
    });

    it("should return failed task when AgentService throws", async () => {
      const failingService = createCustomAgentService({
        chat: async () => {
          throw new Error("LLM provider unavailable");
        },
        confirmPendingAction: async () => {
          throw new Error("not implemented");
        },
      });

      const request = rpcRequest("message/send", userMessage("Hello"));

      const response = await handleJsonRpc(request, {
        taskManager,
        turnSupervisor,
        agentService: failingService,
        callerPermissionLevel: "public",
      });

      const task = expectSuccess(response);

      await waitForTaskState(taskManager, task.id, "failed");

      const failed = taskManager.getTask(task.id);
      expect(failed?.task.status.state).toBe("failed");
      expect(JSON.stringify(failed?.task)).not.toContain(
        "LLM provider unavailable",
      );
    });

    it("ends the task as failed when the agent's response carries an error, without the cause for a public caller", async () => {
      const response = await handleJsonRpc(
        rpcRequest("message/send", userMessage("Hello")),
        {
          taskManager,
          turnSupervisor,
          agentService: createErroringAgentService(),
          callerPermissionLevel: "public",
        },
      );
      const task = expectSuccess(response);
      await waitUntil(
        () => taskManager.getTask(task.id)?.task.status.state !== "working",
        "the turn to end",
      );

      const ended = taskManager.getTask(task.id)?.task;
      expect(ended?.status.state).toBe("failed");
      expect(JSON.stringify(ended)).not.toContain("quota exceeded");
      expect(JSON.stringify(ended)).not.toContain("org-123");
    });

    it("gives a trusted caller the agent's own reply about its failed turn", async () => {
      const response = await handleJsonRpc(
        rpcRequest("message/send", userMessage("Hello")),
        {
          taskManager,
          turnSupervisor,
          agentService: createMockAgentService({
            error: PROVIDER_MESSAGE,
            text: "Please try again.",
          }),
          callerPermissionLevel: "trusted",
          callerDomain: "jo.example",
        },
      );
      const task = expectSuccess(response);
      await waitUntil(
        () => taskManager.getTask(task.id)?.task.status.state !== "working",
        "the turn to end",
      );

      const ended = taskManager.getTask(task.id)?.task;
      if (!ended) throw new Error("Expected the task to be held");
      expect(ended.status.state).toBe("failed");
      expect(statusMessageText(ended)).toBe("Please try again.");
    });

    it.each(["public", "trusted"] as const)(
      "keeps a thrown error's text from a %s caller, and logs it once",
      async (callerPermissionLevel) => {
        const failure = new Error(PROVIDER_MESSAGE);
        const logger = createMockLogger();
        const response = await handleJsonRpc(
          rpcRequest("message/send", userMessage("Hello")),
          {
            taskManager,
            turnSupervisor,
            logger,
            agentService: createCustomAgentService({
              chat: async () => {
                throw failure;
              },
            }),
            callerPermissionLevel,
          },
        );
        const task = expectSuccess(response);
        await waitForTaskState(taskManager, task.id, "failed");

        const ended = taskManager.getTask(task.id)?.task;
        if (!ended) throw new Error("Expected the task to be held");
        expect(statusMessageText(ended)).toBe(
          "This brain could not answer the request.",
        );
        expect(logger.error).toHaveBeenCalledTimes(1);
        expect(logger.error).toHaveBeenCalledWith(
          "Peer turn failed",
          expect.objectContaining({ taskId: task.id, error: failure }),
        );
      },
    );

    it("should return error for missing message in params", async () => {
      const request = rpcRequest("message/send", {});

      const response = await handleJsonRpc(request, {
        taskManager,
        turnSupervisor,
        agentService,
        callerPermissionLevel: "public",
      });

      const error = expectError(response);
      expect(error.code).toBe(-32602);
    });

    it("should return error for message with no text parts", async () => {
      const request = rpcRequest("message/send", {
        message: {
          kind: "message",
          messageId: "msg-1",
          role: "user",
          parts: [{ kind: "data", data: { foo: "bar" } }],
        },
      });

      const response = await handleJsonRpc(request, {
        taskManager,
        turnSupervisor,
        agentService,
        callerPermissionLevel: "public",
      });

      const error = expectError(response);
      expect(error.code).toBe(-32602);
    });
  });

  describe("tasks/get", () => {
    it("should return an existing task to the verified caller that created it", async () => {
      // First create a task
      const sendResponse = await handleJsonRpc(
        rpcRequest("message/send", userMessage("Hello")),
        {
          taskManager,
          turnSupervisor,
          agentService,
          callerPermissionLevel: "trusted",
          callerDomain: "peer-a.example",
        },
      );
      const taskId = expectSuccess(sendResponse).id;

      await waitForTaskState(taskManager, taskId, "completed");

      // Then get it
      const getResponse = await handleJsonRpc(
        rpcRequest("tasks/get", { id: taskId }),
        {
          taskManager,
          turnSupervisor,
          agentService,
          callerPermissionLevel: "trusted",
          callerDomain: "peer-a.example",
        },
      );

      const task = expectSuccess(getResponse);
      expect(task.id).toBe(taskId);
      expect(task.status.state).toBe("completed");
    });

    it("should respect historyLength parameter for the verified caller", async () => {
      const sendResponse = await handleJsonRpc(
        rpcRequest("message/send", userMessage("Hello")),
        {
          taskManager,
          turnSupervisor,
          agentService,
          callerPermissionLevel: "trusted",
          callerDomain: "peer-a.example",
        },
      );
      const taskId = expectSuccess(sendResponse).id;
      await waitForTaskState(taskManager, taskId, "completed");

      const getResponse = await handleJsonRpc(
        rpcRequest("tasks/get", { id: taskId, historyLength: 1 }),
        {
          taskManager,
          turnSupervisor,
          agentService,
          callerPermissionLevel: "trusted",
          callerDomain: "peer-a.example",
        },
      );

      const task = expectSuccess(getResponse);
      expect(task.history).toHaveLength(1);
    });

    it("should return error for unknown task ID", async () => {
      const response = await handleJsonRpc(
        rpcRequest("tasks/get", { id: "nonexistent" }),
        {
          taskManager,
          turnSupervisor,
          agentService,
          callerPermissionLevel: "public",
        },
      );

      const error = expectError(response);
      expect(error.code).toBe(-32001);
    });

    it("should return error when id is missing", async () => {
      const response = await handleJsonRpc(rpcRequest("tasks/get", {}), {
        taskManager,
        turnSupervisor,
        agentService,
        callerPermissionLevel: "public",
      });

      const error = expectError(response);
      expect(error.code).toBe(-32602);
    });

    it("should hide public caller tasks from polling without a verified caller", async () => {
      const sendResponse = await handleJsonRpc(
        rpcRequest("message/send", userMessage("Hello")),
        {
          taskManager,
          turnSupervisor,
          agentService,
          callerPermissionLevel: "public",
        },
      );
      const taskId = expectSuccess(sendResponse).id;

      const getResponse = await handleJsonRpc(
        rpcRequest("tasks/get", { id: taskId }),
        {
          taskManager,
          turnSupervisor,
          agentService,
          callerPermissionLevel: "public",
        },
      );

      const error = expectError(getResponse);
      expect(error.code).toBe(-32001);
    });

    it("should hide verified caller tasks from other callers", async () => {
      const sendResponse = await handleJsonRpc(
        rpcRequest("message/send", userMessage("Hello")),
        {
          taskManager,
          turnSupervisor,
          agentService,
          callerPermissionLevel: "trusted",
          callerDomain: "peer-a.example",
        },
      );
      const taskId = expectSuccess(sendResponse).id;

      const getResponse = await handleJsonRpc(
        rpcRequest("tasks/get", { id: taskId }),
        {
          taskManager,
          turnSupervisor,
          agentService,
          callerPermissionLevel: "trusted",
          callerDomain: "peer-b.example",
        },
      );

      const error = expectError(getResponse);
      expect(error.code).toBe(-32001);
    });
  });

  describe("tasks/cancel", () => {
    it("should return error for unknown task ID", async () => {
      const response = await handleJsonRpc(
        rpcRequest("tasks/cancel", { id: "nonexistent" }),
        {
          taskManager,
          turnSupervisor,
          agentService,
          callerPermissionLevel: "public",
        },
      );

      const error = expectError(response);
      expect(error.code).toBe(-32001);
    });

    it("should return error for already completed task from the verified caller", async () => {
      const sendResponse = await handleJsonRpc(
        rpcRequest("message/send", userMessage("Hello")),
        {
          taskManager,
          turnSupervisor,
          agentService,
          callerPermissionLevel: "trusted",
          callerDomain: "peer-a.example",
        },
      );
      const taskId = expectSuccess(sendResponse).id;

      // Cancel only means something once the turn has actually landed
      await waitForTaskState(taskManager, taskId, "completed");

      const cancelResponse = await handleJsonRpc(
        rpcRequest("tasks/cancel", { id: taskId }),
        {
          taskManager,
          turnSupervisor,
          agentService,
          callerPermissionLevel: "trusted",
          callerDomain: "peer-a.example",
        },
      );

      const error = expectError(cancelResponse);
      expect(error.code).toBe(-32002);
    });

    it("should hide verified caller tasks from cancellation by other callers", async () => {
      const slowAgent = createCustomAgentService({
        chat: async () => new Promise<AgentResponse>(() => {}),
      });
      const sendResponse = await handleJsonRpc(
        rpcRequest("message/send", userMessage("Hello")),
        {
          taskManager,
          turnSupervisor,
          agentService: slowAgent,
          callerPermissionLevel: "trusted",
          callerDomain: "peer-a.example",
        },
      );
      const taskId = expectSuccess(sendResponse).id;

      const cancelResponse = await handleJsonRpc(
        rpcRequest("tasks/cancel", { id: taskId }),
        {
          taskManager,
          turnSupervisor,
          agentService,
          callerPermissionLevel: "trusted",
          callerDomain: "peer-b.example",
        },
      );

      const error = expectError(cancelResponse);
      expect(error.code).toBe(-32001);
    });
  });

  describe.each(["tasks/get", "tasks/cancel"])(
    "%s task lookup responses",
    (method) => {
      const owner = {
        callerPermissionLevel: "trusted" as const,
        callerDomain: "peer-a.example",
      };

      async function workingTask(): Promise<string> {
        const sendResponse = await handleJsonRpc(
          rpcRequest("message/send", userMessage("Hello")),
          {
            taskManager,
            turnSupervisor,
            agentService: createCustomAgentService({
              chat: async () => new Promise<AgentResponse>(() => {}),
            }),
            ...owner,
          },
        );
        return expectSuccess(sendResponse).id;
      }

      it("answers missing params with the request id and -32602", async () => {
        const response = await handleJsonRpc(rpcRequest(method, {}, 7), {
          taskManager,
          turnSupervisor,
          agentService,
          ...owner,
        });

        expect(response).toEqual({
          jsonrpc: "2.0",
          id: 7,
          error: {
            code: -32602,
            message: expect.stringMatching(/^Invalid params: .*"id"/s),
          },
        });
      });

      it("answers a mistyped id with -32602", async () => {
        const response = await handleJsonRpc(
          rpcRequest(method, { id: 42 }, 7),
          { taskManager, turnSupervisor, agentService, ...owner },
        );

        expect(expectError(response).code).toBe(-32602);
        expect(expectError(response).message).toStartWith("Invalid params: ");
      });

      it("answers an unknown task with its id in the message", async () => {
        const response = await handleJsonRpc(
          rpcRequest(method, { id: "nonexistent" }, "req-1"),
          { taskManager, turnSupervisor, agentService, ...owner },
        );

        expect(response).toEqual({
          jsonrpc: "2.0",
          id: "req-1",
          error: { code: -32001, message: "Task not found: nonexistent" },
        });
      });

      it("answers another caller exactly as for an unknown task", async () => {
        const taskId = await workingTask();

        const response = await handleJsonRpc(
          rpcRequest(method, { id: taskId }, "req-2"),
          {
            taskManager,
            turnSupervisor,
            agentService,
            callerPermissionLevel: "trusted",
            callerDomain: "peer-b.example",
          },
        );

        expect(response).toEqual({
          jsonrpc: "2.0",
          id: "req-2",
          error: { code: -32001, message: `Task not found: ${taskId}` },
        });
        expect(taskManager.getTask(taskId)?.task.status.state).toBe("working");
      });

      it("answers an anonymous caller exactly as for an unknown task", async () => {
        const taskId = await workingTask();

        const response = await handleJsonRpc(
          rpcRequest(method, { id: taskId }, "req-3"),
          {
            taskManager,
            turnSupervisor,
            agentService,
            callerPermissionLevel: "public",
          },
        );

        expect(response).toEqual({
          jsonrpc: "2.0",
          id: "req-3",
          error: { code: -32001, message: `Task not found: ${taskId}` },
        });
        expect(taskManager.getTask(taskId)?.task.status.state).toBe("working");
      });
    },
  );

  describe("task lookup successes", () => {
    it("tasks/get returns the owner's task trimmed to historyLength", async () => {
      const context = {
        taskManager,
        turnSupervisor,
        agentService,
        callerPermissionLevel: "trusted" as const,
        callerDomain: "peer-a.example",
      };
      const taskId = expectSuccess(
        await handleJsonRpc(
          rpcRequest("message/send", userMessage("Hello")),
          context,
        ),
      ).id;
      await waitForTaskState(taskManager, taskId, "completed");

      const response = await handleJsonRpc(
        rpcRequest("tasks/get", { id: taskId, historyLength: 1 }, 9),
        context,
      );

      expect<unknown>(response).toEqual({
        jsonrpc: "2.0",
        id: 9,
        result: taskManager.getTaskWithHistory(taskId, 1),
      });
    });

    it("tasks/cancel cancels the owner's working task", async () => {
      const context = {
        taskManager,
        turnSupervisor,
        callerPermissionLevel: "trusted" as const,
        callerDomain: "peer-a.example",
      };
      const taskId = expectSuccess(
        await handleJsonRpc(rpcRequest("message/send", userMessage("Hello")), {
          ...context,
          agentService: createCustomAgentService({
            chat: async () => new Promise<AgentResponse>(() => {}),
          }),
        }),
      ).id;

      const response = await handleJsonRpc(
        rpcRequest("tasks/cancel", { id: taskId }, 9),
        { ...context, agentService },
      );

      const task = expectSuccess(response);
      expect<unknown>(response).toEqual({
        jsonrpc: "2.0",
        id: 9,
        result: taskManager.getTask(taskId)?.task,
      });
      expect(task.status.state).toBe("canceled");
    });
  });

  describe("protocol errors", () => {
    it("should return method not found for unknown methods", async () => {
      const response = await handleJsonRpc(rpcRequest("unknown/method", {}), {
        taskManager,
        turnSupervisor,
        agentService,
        callerPermissionLevel: "public",
      });

      const error = expectError(response);
      expect(error.code).toBe(-32601);
      expect(error.message).toContain("unknown/method");
    });

    it("should preserve request id in error responses", async () => {
      const response = await handleJsonRpc(
        rpcRequest("unknown/method", {}, 42),
        {
          taskManager,
          turnSupervisor,
          agentService,
          callerPermissionLevel: "public",
        },
      );

      expect(response.id).toBe(42);
    });

    it("should preserve request id in success responses", async () => {
      const response = await handleJsonRpc(
        rpcRequest("message/send", userMessage("Hello"), "req-abc"),
        {
          taskManager,
          turnSupervisor,
          agentService,
          callerPermissionLevel: "public",
        },
      );

      expect(response.id).toBe("req-abc");
    });
  });

  describe("message/send (non-blocking)", () => {
    it("should return working task immediately without awaiting agent", async () => {
      // Agent that has not returned — non-blocking should NOT wait for it.
      // Gating on a promise rather than a 5s timer states "still running"
      // exactly, and leaves no timer outliving the test.
      let agentCalled = false;
      const agentGate = Promise.withResolvers<void>();
      const agentFinished = Promise.withResolvers<void>();
      const slowAgent = createCustomAgentService({
        chat: async () => {
          agentCalled = true;
          await agentGate.promise;
          agentFinished.resolve();
          return { text: "done", usage: OK_USAGE };
        },
      });

      const request = rpcRequest("message/send", userMessage("Hello"));
      const response = await handleJsonRpc(request, {
        taskManager,
        turnSupervisor,
        agentService: slowAgent,
        callerPermissionLevel: "public",
      });

      const task = expectSuccess(response);
      expect(task.status.state).toBe("working");
      // Agent was called (fire-and-forget), but we didn't wait for it
      expect(agentCalled).toBe(true);

      // Release it so the background turn unwinds before the test ends.
      agentGate.resolve();
      await agentFinished.promise;
    });

    it("should complete task in background after returning working", async () => {
      const agentDone = createMockAgentService({
        text: "Background result",
      });

      // Agent held open until the test releases it, so the task is guaranteed
      // to still be "working" when the response is checked below. A 50ms delay
      // only made that likely.
      const agentGate = Promise.withResolvers<void>();
      const delayedAgent: AgentNamespace = {
        chat: async (...args) => {
          await agentGate.promise;
          return agentDone.chat(...args);
        },
        confirmPendingAction: agentDone.confirmPendingAction,
        invalidate: (): void => {},
      };

      const request = rpcRequest("message/send", userMessage("Hello"));
      const response = await handleJsonRpc(request, {
        taskManager,
        turnSupervisor,
        agentService: delayedAgent,
        callerPermissionLevel: "public",
      });

      const task = expectSuccess(response);
      expect(task.status.state).toBe("working");

      // Let the agent answer, then wait for the background turn to land it
      agentGate.resolve();
      await waitForTaskState(taskManager, task.id, "completed");

      // Task should now be completed
      const completed = taskManager.getTask(task.id);
      expect(completed?.task.status.state).toBe("completed");
      if (!completed) throw new Error("Completed task not found");
      expect(statusMessageText(completed.task)).toBe("Background result");
    });

    it("should transition task to failed when agent throws in background", async () => {
      const failingAgent = createCustomAgentService({
        chat: async () => {
          throw new Error("Agent crashed");
        },
      });

      const request = rpcRequest("message/send", userMessage("Hello"));
      const response = await handleJsonRpc(request, {
        taskManager,
        turnSupervisor,
        agentService: failingAgent,
        callerPermissionLevel: "public",
      });

      const task = expectSuccess(response);

      // Background processing may complete before or after return, so wait for
      // the state itself rather than for a tick that assumes it is quick.
      await waitForTaskState(taskManager, task.id, "failed");

      const failed = taskManager.getTask(task.id);
      expect(failed?.task.status.state).toBe("failed");
    });

    it("should return the existing task for repeated message ids from the same caller", async () => {
      let calls = 0;
      const trackingService = createCustomAgentService({
        chat: async () => {
          calls++;
          return OK_RESPONSE;
        },
      });

      const request = rpcRequest("message/send", userMessage("Hello"));
      const first = await handleJsonRpc(request, {
        taskManager,
        turnSupervisor,
        agentService: trackingService,
        callerPermissionLevel: "trusted",
        callerDomain: "peer-a.example",
      });
      const second = await handleJsonRpc(request, {
        taskManager,
        turnSupervisor,
        agentService: trackingService,
        callerPermissionLevel: "trusted",
        callerDomain: "peer-a.example",
      });

      expect(expectSuccess(second).id).toBe(expectSuccess(first).id);
      expect(calls).toBe(1);
    });

    it("answers one message once when it is delivered twice at the same time", async () => {
      const admitted: string[] = [];
      const asked: string[] = [];
      const context = {
        taskManager,
        turnSupervisor,
        agentService: createCustomAgentService({
          chat: async (message: string): Promise<AgentResponse> => {
            asked.push(message);
            return OK_RESPONSE;
          },
        }),
        callerPermissionLevel: "public" as const,
        callerDomain: "jo.example",
        publicAsks: {
          admit: async (caller: string | null): Promise<PublicAskAdmission> => {
            await Bun.sleep(1);
            admitted.push(caller ?? "");
            return { ok: true, hold: HOLD };
          },
          count: async (): Promise<PublicAskCount> => ({ ok: true }),
          settle: async (): Promise<void> => {},
        },
      };
      const request = rpcRequest("message/send", userMessage("Hello"));
      const [first, second] = await Promise.all([
        handleJsonRpc(request, context),
        handleJsonRpc(request, context),
      ]);

      expect(expectSuccess(second).id).toBe(expectSuccess(first).id);
      expect(admitted).toEqual(["jo.example"]);
      expect(asked).toEqual(["Hello"]);
    });

    it("takes a message again once its first delivery was refused", async () => {
      const refusals = ["Ask again shortly."];
      const context = {
        taskManager,
        turnSupervisor,
        agentService,
        callerPermissionLevel: "public" as const,
        callerDomain: "jo.example",
        publicAsks: {
          admit: async (): Promise<PublicAskAdmission> => {
            const reason = refusals.shift();
            return reason === undefined
              ? { ok: true, hold: HOLD }
              : { ok: false, reason };
          },
          count: async (): Promise<PublicAskCount> => ({ ok: true }),
          settle: async (): Promise<void> => {},
        },
      };
      const request = rpcRequest("message/send", userMessage("Hello"));
      const refused = expectSuccess(await handleJsonRpc(request, context));
      expect(refused.status.state).toBe("failed");
      const taken = expectSuccess(await handleJsonRpc(request, context));
      expect(taken.id).not.toBe(refused.id);
      await waitForTaskState(taskManager, taken.id, "completed");
    });

    it("should not dedupe repeated anonymous message ids", async () => {
      const request = rpcRequest("message/send", userMessage("Hello"));
      const first = await handleJsonRpc(request, {
        taskManager,
        turnSupervisor,
        agentService,
        callerPermissionLevel: "public",
      });
      const second = await handleJsonRpc(request, {
        taskManager,
        turnSupervisor,
        agentService,
        callerPermissionLevel: "public",
      });

      expect(expectSuccess(second).id).not.toBe(expectSuccess(first).id);
    });
  });

  describe("message/stream (SSE)", () => {
    /** Collect all SSE events from a ReadableStream */
    async function collectEvents(
      stream: ReadableStream<Uint8Array>,
    ): Promise<Record<string, unknown>[]> {
      const reader = stream.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      const events: Record<string, unknown>[] = [];

      let chunk = await reader.read();
      while (!chunk.done) {
        buffer += decoder.decode(chunk.value, { stream: true });

        // Parse SSE events (data: {...}\n\n)
        const parts = buffer.split("\n\n");
        buffer = parts.pop() ?? "";
        for (const part of parts) {
          const dataLine = part.split("\n").find((l) => l.startsWith("data: "));
          if (dataLine) {
            events.push(JSON.parse(dataLine.slice(6)));
          }
        }
        chunk = await reader.read();
      }
      return events;
    }

    /** Assert a stream result (not a JSON-RPC error) and return it */
    function expectStream(
      result: Awaited<ReturnType<typeof handleStreamMessage>>,
    ): {
      taskId: string;
      stream: ReadableStream<Uint8Array>;
    } {
      if ("error" in result) {
        throw new Error(`Expected stream, got error: ${result.error.message}`);
      }
      return result;
    }

    it("should reject a message with no text parts with -32602", async () => {
      const result = await handleStreamMessage(
        1,
        { kind: "message", parts: [{ kind: "data", data: {} }] },
        {
          taskManager,
          turnSupervisor,
          agentService,
          callerPermissionLevel: "public",
        },
      );

      if (!("error" in result)) {
        throw new Error("Expected a JSON-RPC error");
      }
      expect(result.error.code).toBe(-32602);
      expect(result.error.message).toBe(
        "Message must contain at least one text part",
      );
      expect(result.id).toBe(1);
      expect(taskManager.size).toBe(0);
    });

    it("should stream status-update events with correct shape", async () => {
      agentService = createMockAgentService({ text: "Streamed result" });

      const result = expectStream(
        await handleStreamMessage(
          1,
          { kind: "message", parts: [{ kind: "text", text: "Hello" }] },
          {
            taskManager,
            turnSupervisor,
            agentService,
            callerPermissionLevel: "public",
          },
        ),
      );

      const events = await collectEvents(result.stream);

      // All events should be JSON-RPC envelopes with status-update result
      for (const event of events) {
        expect(event).toHaveProperty("jsonrpc", "2.0");
        expect(event).toHaveProperty("id", 1);
        expect(event).toHaveProperty("result.kind", "status-update");
        expect(event).toHaveProperty("result.taskId");
        expect(event).toHaveProperty("result.status");
        expect(event).toHaveProperty("result.final");
      }

      // First event: working, not final
      expect(events[0]).toHaveProperty("result.status.state", "working");
      expect(events[0]).toHaveProperty("result.final", false);

      // Last event: completed, final
      const last = events[events.length - 1];
      expect(last).toHaveProperty("result.status.state", "completed");
      expect(last).toHaveProperty("result.final", true);
    });

    it("streams the sources artifact before the final status event", async () => {
      const sources = [
        {
          id: "piece-1",
          title: "A piece",
          source: "yeehaa.io",
          brain: { name: "yeehaa", url: "https://yeehaa.io" },
        },
      ];
      agentService = createMockAgentService({
        text: "Cited answer",
        cards: [{ kind: "sources", id: "sources-1", sources }],
      });

      const result = expectStream(
        await handleStreamMessage(
          1,
          { kind: "message", parts: [{ kind: "text", text: "Hello" }] },
          {
            taskManager,
            turnSupervisor,
            agentService,
            callerPermissionLevel: "public",
          },
        ),
      );

      const events = await collectEvents(result.stream);
      expect(events.map((e) => e["result"])).toEqual([
        expect.objectContaining({ kind: "status-update", final: false }),
        {
          kind: "artifact-update",
          taskId: result.taskId,
          contextId: expect.any(String),
          artifact: {
            artifactId: expect.any(String),
            name: "sources",
            parts: [{ kind: "data", data: { sources } }],
          },
        },
        expect.objectContaining({ kind: "status-update", final: true }),
      ]);
    });

    it("ends a refused public caller's stream with a failed status", async () => {
      const result = expectStream(
        await handleStreamMessage(
          1,
          { kind: "message", parts: [{ kind: "text", text: "Hello" }] },
          {
            taskManager,
            turnSupervisor,
            agentService,
            callerPermissionLevel: "public",
            callerDomain: "jo.example",
            publicAsks: {
              admit: async () => ({ ok: false, reason: "Over for today." }),
              count: async () => ({ ok: true }),
              settle: async () => {},
            },
          },
        ),
      );
      const events = await collectEvents(result.stream);
      const last = events[events.length - 1];
      expect(last).toHaveProperty("result.final", true);
      expect(last).toHaveProperty("result.status.state", "failed");
      expect(last).toHaveProperty(
        "result.status.message.parts.0.text",
        "Over for today.",
      );
      expect(events).toHaveLength(1);
      expect(taskManager.size).toBe(0);
      expect(taskManager.getTask(result.taskId)).toBeUndefined();
    });

    it("settles a public caller streamed answer, and releases the hold of one that fails", async () => {
      const settled: Array<[PublicAskHold, number]> = [];
      const publicAsks: PublicAskAllowance = {
        admit: async () => ({ ok: true, hold: HOLD }),
        count: async () => ({ ok: true }),
        settle: async (hold, tokens) => {
          settled.push([hold, tokens]);
        },
      };
      const stream = async (service: AgentNamespace): Promise<void> => {
        const result = expectStream(
          await handleStreamMessage(
            1,
            { kind: "message", parts: [{ kind: "text", text: "Hello" }] },
            {
              taskManager,
              turnSupervisor,
              agentService: service,
              callerPermissionLevel: "public",
              callerDomain: "jo.example",
              publicAsks,
            },
          ),
        );
        await collectEvents(result.stream);
      };
      await stream(
        createMockAgentService({
          usage: { promptTokens: 10, completionTokens: 20, totalTokens: 30 },
        }),
      );
      await stream(
        createCustomAgentService({
          chat: async () => {
            throw new Error("LLM provider unavailable");
          },
        }),
      );
      await waitUntil(() => settled.length === 2, "both holds to be settled");
      expect(settled).toEqual([
        [HOLD, 30],
        [HOLD, 0],
      ]);
    });

    it("streams an explicit failure instead of a completed answer", async () => {
      const result = expectStream(
        await handleStreamMessage(
          1,
          { kind: "message", parts: [{ kind: "text", text: "Hello" }] },
          {
            taskManager,
            turnSupervisor,
            callerPermissionLevel: "trusted",
            agentService: createMockAgentService({
              text: "Please try again.",
              error: "internal diagnostic",
            }),
          },
        ),
      );
      const events = await collectEvents(result.stream);
      expect(events.at(-1)).toMatchObject({
        result: {
          final: true,
          status: {
            state: "failed",
            message: { parts: [{ text: "Please try again." }] },
          },
        },
      });
      expect(JSON.stringify(events)).not.toContain("internal diagnostic");
    });

    it.each(["public", "trusted"] as const)(
      "streams a failed status to a %s caller when the agent throws, and logs why once",
      async (callerPermissionLevel) => {
        const failure = new Error("Boom");
        const logger = createMockLogger();
        const failingAgent = createCustomAgentService({
          chat: async () => {
            throw failure;
          },
        });

        const result = expectStream(
          await handleStreamMessage(
            1,
            { kind: "message", parts: [{ kind: "text", text: "Hello" }] },
            {
              taskManager,
              turnSupervisor,
              agentService: failingAgent,
              logger,
              callerPermissionLevel,
            },
          ),
        );

        const events = await collectEvents(result.stream);

        const last = events[events.length - 1];
        expect(last).toHaveProperty("result.kind", "status-update");
        expect(last).toHaveProperty("result.status.state", "failed");
        expect(last).toHaveProperty("result.final", true);
        expect(JSON.stringify(events)).not.toContain("Boom");
        expect(logger.error).toHaveBeenCalledTimes(1);
        expect(logger.error).toHaveBeenCalledWith(
          "Peer turn failed",
          expect.objectContaining({ error: failure }),
        );
      },
    );

    it("streams a failed status when the agent's response carries an error, without the cause for a public caller", async () => {
      const result = expectStream(
        await handleStreamMessage(
          1,
          { kind: "message", parts: [{ kind: "text", text: "Hello" }] },
          {
            taskManager,
            turnSupervisor,
            agentService: createErroringAgentService(),
            callerPermissionLevel: "public",
          },
        ),
      );

      const events = await collectEvents(result.stream);

      const last = events[events.length - 1];
      expect(last).toHaveProperty("result.status.state", "failed");
      expect(last).toHaveProperty("result.final", true);
      expect(JSON.stringify(events)).not.toContain("quota exceeded");
      expect(taskManager.getTask(result.taskId)?.task.status.state).toBe(
        "failed",
      );
    });

    it("should return taskId with the stream", async () => {
      const result = expectStream(
        await handleStreamMessage(
          1,
          { kind: "message", parts: [{ kind: "text", text: "Hello" }] },
          {
            taskManager,
            turnSupervisor,
            agentService,
            callerPermissionLevel: "public",
          },
        ),
      );

      expect(result.taskId).toBeDefined();
      expect(typeof result.taskId).toBe("string");
    });

    it("should return an existing task stream for repeated message ids from the same caller", async () => {
      let calls = 0;
      const trackingService = createCustomAgentService({
        chat: async () => {
          calls++;
          return OK_RESPONSE;
        },
      });
      const message = {
        kind: "message",
        messageId: "stream-msg-1",
        parts: [{ kind: "text", text: "Hello" }],
      };

      const first = expectStream(
        await handleStreamMessage(1, message, {
          taskManager,
          turnSupervisor,
          agentService: trackingService,
          callerPermissionLevel: "trusted",
          callerDomain: "peer-a.example",
        }),
      );
      await collectEvents(first.stream);

      const second = expectStream(
        await handleStreamMessage(2, message, {
          taskManager,
          turnSupervisor,
          agentService: trackingService,
          callerPermissionLevel: "trusted",
          callerDomain: "peer-a.example",
        }),
      );
      const events = await collectEvents(second.stream);

      expect(second.taskId).toBe(first.taskId);
      expect(calls).toBe(1);
      expect(events[0]).toHaveProperty("result.taskId", first.taskId);
    });

    it("should emit SSE heartbeat comments while work is pending", async () => {
      const slowAgent = createCustomAgentService({
        chat: async () => new Promise<AgentResponse>(() => {}),
      });

      const result = expectStream(
        await handleStreamMessage(
          1,
          { kind: "message", parts: [{ kind: "text", text: "Hello" }] },
          {
            taskManager,
            turnSupervisor,
            agentService: slowAgent,
            callerPermissionLevel: "public",
          },
          { heartbeatIntervalMs: 5 },
        ),
      );

      const reader = result.stream.getReader();
      const decoder = new TextDecoder();
      await reader.read(); // initial working event
      const heartbeat = await reader.read();
      expect(heartbeat.done).toBe(false);
      expect(decoder.decode(heartbeat.value)).toBe(": heartbeat\n\n");
      await reader.cancel();
    });

    it("should not throw when consumer disconnects early", async () => {
      // Agent held open so the consumer is guaranteed to cancel mid-turn
      const agentGate = Promise.withResolvers<void>();
      const agentFinished = Promise.withResolvers<void>();
      const slowAgent = createCustomAgentService({
        chat: async () => {
          await agentGate.promise;
          agentFinished.resolve();
          return { text: "late", usage: OK_USAGE };
        },
      });

      const result = expectStream(
        await handleStreamMessage(
          1,
          { kind: "message", parts: [{ kind: "text", text: "Hello" }] },
          {
            taskManager,
            turnSupervisor,
            agentService: slowAgent,
            callerPermissionLevel: "public",
          },
        ),
      );

      // Read one event then cancel
      const reader = result.stream.getReader();
      await reader.read(); // get working event
      await reader.cancel(); // disconnect

      // Let the agent answer into a stream nobody is reading. Awaiting the turn
      // to actually finish is what proves it did not throw; a fixed tick only
      // proved that 50ms had passed, whether or not the turn had got there.
      agentGate.resolve();
      await agentFinished.promise;
    });
  });
});
