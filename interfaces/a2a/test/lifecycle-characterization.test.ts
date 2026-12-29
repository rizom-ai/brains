import { describe, expect, it } from "bun:test";
import type { AgentNamespace, AgentResponse } from "@brains/plugins";
import {
  handleJsonRpc,
  handleStreamMessage,
  type JsonRpcHandlerContext,
} from "../src/jsonrpc-handler";
import type { PublicAskHold } from "../src/public-asks";
import { TaskManager } from "../src/task-manager";
import { A2ATurnSupervisor } from "../src/turn-supervisor";
import { deferred, type Deferred } from "@brains/utils/deferred";
import { waitUntil } from "@brains/test-utils";

const usage = { promptTokens: 0, completionTokens: 0, totalTokens: 0 };

function slowAgent(
  started: Deferred,
  release: Deferred,
  captureSignal: (signal: AbortSignal | undefined) => void,
): AgentNamespace {
  return {
    chat: async (
      _message,
      _conversationId,
      _context,
      signal,
    ): Promise<AgentResponse> => {
      captureSignal(signal);
      started.resolve();
      await release.promise;
      return { text: "late response", usage };
    },
    confirmPendingAction: async () => ({ text: "unused", usage }),
    invalidate: (): void => {},
  };
}

describe("A2A lifecycle characterization", () => {
  it("cancels a streaming turn when its consumer disconnects", async () => {
    const taskManager = new TaskManager();
    const turnSupervisor = new A2ATurnSupervisor();
    const started = deferred();
    const release = deferred();
    let receivedSignal: AbortSignal | undefined;
    const result = await handleStreamMessage(
      1,
      { kind: "message", parts: [{ kind: "text", text: "Hello" }] },
      {
        taskManager,
        turnSupervisor,
        agentService: slowAgent(started, release, (signal) => {
          receivedSignal = signal;
        }),
        callerPermissionLevel: "public",
      },
    );
    if ("error" in result) throw new Error(result.error.message);

    const reader = result.stream.getReader();
    await reader.read();
    await started.promise;
    await reader.cancel();
    expect(receivedSignal?.aborted).toBe(true);
    expect(taskManager.getTask(result.taskId)?.task.status.state).toBe(
      "canceled",
    );

    release.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(taskManager.getTask(result.taskId)?.task.status.state).toBe(
      "canceled",
    );
    await turnSupervisor.close();
  });

  it("preserves a completed task when a cancel fires after the turn finished", async () => {
    const taskManager = new TaskManager();
    const turnSupervisor = new A2ATurnSupervisor();
    const started = deferred();
    const release = deferred();
    const result = await handleStreamMessage(
      1,
      { kind: "message", parts: [{ kind: "text", text: "Hello" }] },
      {
        taskManager,
        turnSupervisor,
        agentService: slowAgent(started, release, () => {}),
        callerPermissionLevel: "public",
      },
    );
    if ("error" in result) throw new Error(result.error.message);

    const reader = result.stream.getReader();
    await reader.read();
    await started.promise;
    release.resolve();
    // Observe completion before the supervisor's fiber teardown deregisters
    // the turn — the window where a late cancel used to clobber the state.
    while (
      taskManager.getTask(result.taskId)?.task.status.state !== "completed"
    ) {
      await Promise.resolve();
    }

    turnSupervisor.cancel(result.taskId, new Error("late cancel"));
    expect(taskManager.getTask(result.taskId)?.task.status.state).toBe(
      "completed",
    );
    await reader.cancel();
    expect(taskManager.getTask(result.taskId)?.task.status.state).toBe(
      "completed",
    );
    await turnSupervisor.close();
  });

  it("stops a turn past its time, and keeps its task failed when an answer still comes", async () => {
    const taskManager = new TaskManager(60_000, 0);
    const turnSupervisor = new A2ATurnSupervisor();
    const started = deferred();
    const release = deferred();
    const signals: AbortSignal[] = [];
    const context = {
      taskManager,
      turnSupervisor,
      agentService: slowAgent(started, release, (signal) => {
        if (signal) signals.push(signal);
      }),
      callerPermissionLevel: "trusted" as const,
      callerDomain: "peer.example",
    };
    const streamed = await handleStreamMessage(
      1,
      {
        kind: "message",
        messageId: "message-1",
        parts: [{ kind: "text", text: "Hello" }],
      },
      context,
    );
    if (!("stream" in streamed)) throw new Error("Expected a stream");
    await started.promise;

    // Asking for the task is what finds it overdue.
    const polled = await handleJsonRpc(
      {
        jsonrpc: "2.0",
        id: 2,
        method: "tasks/get",
        params: { id: streamed.taskId },
      },
      context,
    );
    expect(polled.result?.status.state).toBe("failed");

    release.resolve();
    const events = await new Response(streamed.stream).text();
    expect(events).toContain('"state":"failed"');
    expect(events).not.toContain('"state":"completed"');
    expect(taskManager.getTask(streamed.taskId)?.task.status.state).toBe(
      "failed",
    );
    expect(signals.map((signal) => signal.aborted)).toEqual([true]);
    await turnSupervisor.close();
  });

  it("interrupts a polling turn when its task is canceled", async () => {
    const taskManager = new TaskManager();
    const turnSupervisor = new A2ATurnSupervisor();
    const started = deferred();
    const release = deferred();
    let receivedSignal: AbortSignal | undefined;
    const context = {
      taskManager,
      turnSupervisor,
      agentService: slowAgent(started, release, (signal) => {
        receivedSignal = signal;
      }),
      callerPermissionLevel: "trusted" as const,
      callerDomain: "peer.example",
    };
    const sent = await handleJsonRpc(
      {
        jsonrpc: "2.0",
        id: 1,
        method: "message/send",
        params: {
          message: {
            kind: "message",
            messageId: "message-1",
            role: "user",
            parts: [{ kind: "text", text: "Hello" }],
          },
        },
      },
      context,
    );
    if (sent.error) throw new Error(sent.error.message);
    await started.promise;

    await handleJsonRpc(
      {
        jsonrpc: "2.0",
        id: 2,
        method: "tasks/cancel",
        params: { id: sent.result.id },
      },
      context,
    );
    expect(receivedSignal?.aborted).toBe(true);
    expect(taskManager.getTask(sent.result.id)?.task.status.state).toBe(
      "canceled",
    );

    release.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(taskManager.getTask(sent.result.id)?.task.status.state).toBe(
      "canceled",
    );
    await turnSupervisor.close();
  });

  describe("what a stopped public turn counts", () => {
    const HOLD: PublicAskHold = {
      day: "2026-10-09",
      caller: "peer.example",
      tokens: 1_000,
    };
    const message = {
      kind: "message" as const,
      messageId: "message-1",
      role: "user" as const,
      parts: [{ kind: "text", text: "Hello" }],
    };

    /** Open a public task by one of both paths, and stop it by asking for `method`. */
    async function stopTurn(
      path: "polling" | "streaming",
      method: "tasks/get" | "tasks/cancel",
      taskManager: TaskManager,
    ): Promise<{ state: string | undefined; settled: number[] }> {
      const turnSupervisor = new A2ATurnSupervisor();
      const started = deferred();
      const settled: number[] = [];
      const context: JsonRpcHandlerContext = {
        taskManager,
        turnSupervisor,
        agentService: {
          // A turn that ends without an answer as soon as it is aborted.
          chat: (_message, _conversationId, _context, signal) =>
            new Promise<AgentResponse>((_resolve, reject) => {
              signal?.addEventListener("abort", () => reject(signal.reason));
              started.resolve();
            }),
        },
        callerPermissionLevel: "public",
        callerDomain: HOLD.caller,
        publicAsks: {
          admit: async () => ({ ok: true, hold: HOLD }),
          count: async () => ({ ok: true }),
          settle: async (_hold, tokens) => {
            settled.push(tokens);
          },
        },
      };

      const open = async (): Promise<string> => {
        if (path === "streaming") {
          const streamed = await handleStreamMessage(1, message, context);
          if ("error" in streamed) throw new Error(streamed.error.message);
          return streamed.taskId;
        }
        const sent = await handleJsonRpc(
          {
            jsonrpc: "2.0",
            id: 1,
            method: "message/send",
            params: { message },
          },
          context,
        );
        if (sent.error) throw new Error(sent.error.message);
        return sent.result.id;
      };
      const id = await open();
      await started.promise;

      const stopped = await handleJsonRpc(
        { jsonrpc: "2.0", id: 2, method, params: { id } },
        context,
      );
      await waitUntil(() => settled.length > 0, "the hold to be settled");
      await turnSupervisor.close();
      return { state: stopped.result?.status.state, settled };
    }

    it.each(["polling", "streaming"] as const)(
      "counts the whole hold of a %s turn that ran out of time",
      async (path) => {
        expect(
          await stopTurn(path, "tasks/get", new TaskManager(60_000, 0)),
        ).toEqual({ state: "failed", settled: [HOLD.tokens] });
      },
    );

    it.each(["polling", "streaming"] as const)(
      "releases the hold of a %s turn its caller cancels",
      async (path) => {
        expect(await stopTurn(path, "tasks/cancel", new TaskManager())).toEqual(
          { state: "canceled", settled: [0] },
        );
      },
    );
  });
});
