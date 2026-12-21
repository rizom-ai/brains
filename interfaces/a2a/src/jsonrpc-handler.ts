import type { UserPermissionLevel } from "@brains/sdk/interfaces";
import { z } from "@brains/utils/zod";
import type { AgentResponse } from "@brains/contracts";
import type { InterfaceRuntime } from "@brains/sdk/internal/interface-runtime";
import type { Artifact, Task } from "@a2a-js/sdk";
import {
  SOURCES_ARTIFACT_NAME,
  TERMINAL_STATES,
  TaskCapacityError,
  refusedTask,
  type TaskManager,
  type TaskRecord,
} from "./task-manager";
import type { A2ATurnSupervisor } from "./turn-supervisor";
import type { PublicAskAllowance, PublicAskHold } from "./public-asks";
import { getErrorMessage } from "@brains/utils/error";

const SSE_HEARTBEAT_INTERVAL_MS = 15_000;

/**
 * Attach the answer's sources card to the task as a data artifact so a calling
 * brain can attribute what it was told. Returns the artifact, or undefined when
 * the answer cites nothing.
 */
function attachSourcesArtifact(
  taskId: string,
  agentResponse: AgentResponse,
  taskManager: TaskManager,
): Artifact | undefined {
  const sources = (agentResponse.cards ?? []).flatMap((card) =>
    card.kind === "sources" ? card.sources : [],
  );
  if (sources.length === 0) return undefined;
  const record = taskManager.addArtifact(taskId, SOURCES_ARTIFACT_NAME, [
    { kind: "data", data: { sources } },
  ]);
  return record?.task.artifacts?.at(-1);
}

const PUBLIC_FAILURE_MESSAGE = "This brain could not answer the request.";

/**
 * What a caller is told of a failed turn: the cause for a caller this brain
 * trusts, and never for a public one, since a provider's error text is the
 * brain's own business.
 */
function failureText(
  callerPermissionLevel: UserPermissionLevel,
  cause: string,
): string {
  return callerPermissionLevel === "public"
    ? PUBLIC_FAILURE_MESSAGE
    : `Error: ${cause}`;
}

/**
 * End a task as its turn ended. A response that carries an error is a failed
 * task, not an answer. Returns the sources artifact of a completed one.
 */
function endTask(
  taskId: string,
  agentResponse: AgentResponse,
  context: Pick<JsonRpcHandlerContext, "taskManager" | "callerPermissionLevel">,
): Artifact | undefined {
  if (agentResponse.error !== undefined || !agentResponse.text.trim()) {
    // Even a trusted caller gets only the agent's reply, not diagnostics.
    context.taskManager.updateState(
      taskId,
      "failed",
      context.callerPermissionLevel === "public"
        ? PUBLIC_FAILURE_MESSAGE
        : agentResponse.text.trim() || PUBLIC_FAILURE_MESSAGE,
    );
    return undefined;
  }
  const artifact = attachSourcesArtifact(
    taskId,
    agentResponse,
    context.taskManager,
  );
  context.taskManager.updateState(taskId, "completed", agentResponse.text);
  return artifact;
}

// -- Zod schemas for request validation --

const messagePartSchema: z.ZodObject<{
  kind: z.ZodString;
  text: z.ZodOptional<z.ZodString>;
  data: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
}> = z.object({
  kind: z.string(),
  text: z.string().optional(),
  data: z.record(z.string(), z.unknown()).optional(),
});

const messagePartsSchema: z.ZodArray<typeof messagePartSchema> =
  z.array(messagePartSchema);

const sendMessageParamsSchema = z.object({
  message: z.object({
    kind: z.literal("message").optional(),
    messageId: z.string().optional(),
    role: z.enum(["user", "agent"]).optional(),
    parts: messagePartsSchema,
    contextId: z.string().optional(),
    taskId: z.string().optional(),
  }),
  configuration: z
    .object({
      historyLength: z.number().optional(),
    })
    .optional(),
});

const taskIdParamsSchema = z.object({
  id: z.string(),
  historyLength: z.number().optional(),
});

// -- Response builders --

interface JsonRpcSuccess {
  jsonrpc: "2.0";
  id: string | number;
  result: Task;
  error?: never;
}

export interface JsonRpcError {
  jsonrpc: "2.0";
  id: string | number | null;
  result?: never;
  error: { code: number; message: string };
}

export type JsonRpcResponse = JsonRpcSuccess | JsonRpcError;

/** A JSON-RPC result envelope, for any result. */
export function jsonRpcResult<I extends string | number | null, R>(
  id: I,
  result: R,
): { jsonrpc: "2.0"; id: I; result: R } {
  return { jsonrpc: "2.0", id, result };
}

/** A JSON-RPC error envelope. */
export function jsonRpcError(
  id: string | number | null,
  code: number,
  message: string,
): JsonRpcError {
  return { jsonrpc: "2.0", id, error: { code, message } };
}

// -- JSON-RPC request envelope --

export const jsonrpcRequestSchema: z.ZodObject<{
  jsonrpc: z.ZodString;
  id: z.ZodUnion<readonly [z.ZodString, z.ZodNumber]>;
  method: z.ZodString;
  params: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
}> = z.object({
  jsonrpc: z.string(),
  id: z.union([z.string(), z.number()]),
  method: z.string(),
  params: z.record(z.string(), z.unknown()).optional(),
});

export type JsonRpcRequest = z.output<typeof jsonrpcRequestSchema>;
export type JsonRpcRequestInput = z.input<typeof jsonrpcRequestSchema>;

// -- Handler context --

export interface JsonRpcHandlerContext {
  taskManager: TaskManager;
  turnSupervisor: A2ATurnSupervisor;
  agentService: Pick<InterfaceRuntime["agent"], "chat">;
  callerPermissionLevel: UserPermissionLevel;
  /** Whether the verified caller is configured as the brain's Anchor identity. */
  callerIsAnchor?: boolean;
  /** Verified caller domain for signed A2A requests; null/undefined for anonymous callers. */
  callerDomain?: string | null;
  /** The daily allowance public callers answer under; absent means unbounded. */
  publicAsks?: PublicAskAllowance;
}

/**
 * A public caller's admission for this turn, with the tokens it holds until
 * settled; trusted callers are not counted and hold nothing.
 */
async function admitPublicCaller(
  context: JsonRpcHandlerContext,
): Promise<
  { ok: true; hold: PublicAskHold | undefined } | { ok: false; reason: string }
> {
  if (context.callerPermissionLevel !== "public" || !context.publicAsks)
    return { ok: true, hold: undefined };
  return context.publicAsks.admit(context.callerDomain ?? null);
}

/**
 * Settle an admitted turn's hold to the tokens its answer used, or release
 * it when the turn ended without an answer.
 */
async function settlePublicCaller(
  context: JsonRpcHandlerContext,
  hold: PublicAskHold | undefined,
  agentResponse: AgentResponse | undefined,
): Promise<void> {
  if (!hold || !context.publicAsks) return;
  await context.publicAsks.settle(hold, agentResponse?.usage.totalTokens ?? 0);
}

const BUSY_MESSAGE =
  "This brain is handling as many tasks as it holds; try again later.";

/**
 * Hold a new task for an admitted message. Undefined when the store is full
 * of tasks still in flight, which the caller is told as busy.
 */
function openTask(
  context: JsonRpcHandlerContext,
  messageText: string,
  contextId: string | undefined,
  messageId: string | undefined,
): TaskRecord | undefined {
  try {
    return context.taskManager.createTask(messageText, contextId, {
      callerDomain: context.callerDomain ?? null,
      ...(messageId ? { messageId } : {}),
    });
  } catch (error) {
    if (error instanceof TaskCapacityError) return undefined;
    throw error;
  }
}

// -- Main handler --

/**
 * Handle a parsed JSON-RPC 2.0 request and dispatch to the appropriate method.
 */
export async function handleJsonRpc(
  request: JsonRpcRequest,
  context: JsonRpcHandlerContext,
): Promise<JsonRpcResponse> {
  const { id, method, params } = request;

  switch (method) {
    case "message/send":
      return handleSendMessage(id, params ?? {}, context);
    case "tasks/get":
      return handleGetTask(id, params ?? {}, context);
    case "tasks/cancel":
      return handleCancelTask(id, params ?? {}, context);
    default:
      return jsonRpcError(id, -32601, `Method not found: ${method}`);
  }
}

// -- Method handlers --

async function handleSendMessage(
  id: string | number,
  params: Record<string, unknown>,
  context: JsonRpcHandlerContext,
): Promise<JsonRpcResponse> {
  const parsed = sendMessageParamsSchema.safeParse(params);
  if (!parsed.success) {
    return jsonRpcError(id, -32602, `Invalid params: ${parsed.error.message}`);
  }

  // Extract text from parts
  const textParts = parsed.data.message.parts.filter(
    (p): p is { kind: "text"; text: string } =>
      p.kind === "text" && typeof p.text === "string",
  );

  if (textParts.length === 0) {
    return jsonRpcError(
      id,
      -32602,
      "Message must contain at least one text part",
    );
  }

  const messageText = textParts.map((p) => p.text).join("\n");
  const contextId = parsed.data.message.contextId;
  const callerDomain = context.callerDomain ?? null;
  const messageId = callerDomain ? parsed.data.message.messageId : undefined;

  const existing = context.taskManager.getTaskByClientMessageId(
    callerDomain,
    messageId,
  );
  if (existing) {
    return jsonRpcResult(id, existing.task);
  }

  if (!context.taskManager.hasRoom()) {
    return jsonRpcError(id, -32000, BUSY_MESSAGE);
  }

  // Admission comes before anything of the message is held: a refused
  // caller is answered with a task that is kept nowhere.
  const admission = await admitPublicCaller(context);
  if (!admission.ok) {
    return jsonRpcResult(id, refusedTask(admission.reason, contextId));
  }

  // Create task and move to working
  const record = openTask(context, messageText, contextId, messageId);
  if (!record) {
    await settlePublicCaller(context, admission.hold, undefined);
    return jsonRpcError(id, -32000, BUSY_MESSAGE);
  }
  const taskId = record.task.id;
  context.taskManager.updateState(taskId, "working");

  // Fire agent processing in background, return "working" immediately.
  // Caller polls tasks/get until completion.
  processInBackground(
    taskId,
    messageText,
    record.conversationId,
    admission.hold,
    context,
  );

  const workingRecord = context.taskManager.getTask(taskId);
  if (!workingRecord) {
    return jsonRpcError(id, -32603, "Internal error: task disappeared");
  }

  return jsonRpcResult(id, workingRecord.task);
}

/** Start a polling task whose lifetime is owned by the interface supervisor. */
function processInBackground(
  taskId: string,
  messageText: string,
  conversationId: string,
  hold: PublicAskHold | undefined,
  context: JsonRpcHandlerContext,
): void {
  context.turnSupervisor.start(
    taskId,
    async (signal) => {
      let settled = false;
      try {
        const agentResponse = await context.agentService.chat(
          messageText,
          conversationId,
          {
            userPermissionLevel: context.callerPermissionLevel,
            isAnchor: context.callerIsAnchor ?? false,
            interfaceType: "a2a",
          },
          signal,
        );
        const stopped =
          signal.aborted || isTaskCanceled(taskId, context.taskManager);
        if (!stopped) endTask(taskId, agentResponse, context);
        settled = true;
        await settlePublicCaller(context, hold, agentResponse);
      } catch (error) {
        if (signal.aborted) return;
        context.taskManager.updateState(
          taskId,
          "failed",
          failureText(
            context.callerPermissionLevel,
            getErrorMessage(error, "Unknown error"),
          ),
        );
      } finally {
        // A turn that ends without an answer releases what it held.
        if (!settled) await settlePublicCaller(context, hold, undefined);
      }
    },
    {
      onCancel: () => {
        transitionTaskToCanceled(taskId, context.taskManager);
      },
    },
  );
}

function isTaskCanceled(taskId: string, taskManager: TaskManager): boolean {
  return taskManager.getTask(taskId)?.task.status.state === "canceled";
}

function transitionTaskToCanceled(
  taskId: string,
  taskManager: TaskManager,
): void {
  const record = taskManager.getTask(taskId);
  if (record && !TERMINAL_STATES.has(record.task.status.state)) {
    taskManager.updateState(taskId, "canceled");
  }
}

// -- Streaming (SSE) handler --

export const streamParamsSchema: z.ZodObject<{
  message: z.ZodObject<{
    kind: z.ZodString;
    messageId: z.ZodOptional<z.ZodString>;
    parts: typeof messagePartsSchema;
    contextId: z.ZodOptional<z.ZodString>;
  }>;
}> = z.object({
  message: z.object({
    kind: z.string(),
    messageId: z.string().optional(),
    parts: messagePartsSchema,
    contextId: z.string().optional(),
  }),
});

export type StreamParams = z.output<typeof streamParamsSchema>;
export type StreamParamsInput = z.input<typeof streamParamsSchema>;

interface StreamResult {
  taskId: string;
  stream: ReadableStream<Uint8Array>;
}

interface StreamOptions {
  heartbeatIntervalMs?: number;
}

/**
 * Handle message/stream — returns an SSE stream of task status updates.
 * Admits the caller, creates a task, starts processing, and streams events
 * until terminal state. A refused caller's stream is its one failed status,
 * of a task held nowhere.
 * Each SSE event is wrapped in a JSON-RPC 2.0 response envelope.
 */
export async function handleStreamMessage(
  requestId: string | number,
  message: StreamParams["message"],
  context: JsonRpcHandlerContext,
  options: StreamOptions = {},
): Promise<StreamResult | JsonRpcError> {
  const textParts = message.parts.filter(
    (p): p is { kind: "text"; text: string } =>
      p.kind === "text" && typeof p.text === "string",
  );

  if (textParts.length === 0) {
    return jsonRpcError(
      requestId,
      -32602,
      "Message must contain at least one text part",
    );
  }

  const messageText = textParts.map((p) => p.text).join("\n");
  const callerDomain = context.callerDomain ?? null;
  const messageId = callerDomain ? message.messageId : undefined;

  const existing = context.taskManager.getTaskByClientMessageId(
    callerDomain,
    messageId,
  );
  if (existing) {
    return {
      taskId: existing.task.id,
      stream: taskSnapshotStream(requestId, existing.task),
    };
  }

  if (!context.taskManager.hasRoom()) {
    return jsonRpcError(requestId, -32000, BUSY_MESSAGE);
  }

  const admission = await admitPublicCaller(context);
  if (!admission.ok) {
    const refused = refusedTask(admission.reason, message.contextId);
    return {
      taskId: refused.id,
      stream: taskSnapshotStream(requestId, refused),
    };
  }

  const record = openTask(context, messageText, message.contextId, messageId);
  if (!record) {
    await settlePublicCaller(context, admission.hold, undefined);
    return jsonRpcError(requestId, -32000, BUSY_MESSAGE);
  }
  const hold = admission.hold;
  const taskId = record.task.id;

  context.taskManager.updateState(taskId, "working");

  const encoder = new TextEncoder();
  const heartbeatIntervalMs =
    options.heartbeatIntervalMs ?? SSE_HEARTBEAT_INTERVAL_MS;
  let closed = false;

  const stream = new ReadableStream<Uint8Array>({
    start(controller): void {
      function sendRaw(payload: string): void {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(payload));
        } catch {
          closed = true;
          context.turnSupervisor.cancel(
            taskId,
            new Error("A2A stream consumer disconnected"),
          );
        }
      }

      function send(data: Record<string, unknown>): void {
        sendRaw(`data: ${JSON.stringify(data)}\n\n`);
      }

      function finish(): void {
        if (closed) return;
        closed = true;
        try {
          controller.close();
        } catch {
          // already closed
        }
      }

      function statusEvent(
        task: Task,
        isFinal: boolean,
      ): Record<string, unknown> {
        return jsonRpcResult(requestId, {
          kind: "status-update",
          taskId: task.id,
          contextId: task.contextId,
          status: task.status,
          final: isFinal,
        });
      }

      function artifactEvent(
        task: Task,
        artifact: Artifact,
      ): Record<string, unknown> {
        return jsonRpcResult(requestId, {
          kind: "artifact-update",
          taskId: task.id,
          contextId: task.contextId,
          artifact,
        });
      }

      // Send initial "working" event
      const workingTask = context.taskManager.getTask(taskId);
      if (workingTask) {
        send(statusEvent(workingTask.task, false));
      }

      context.turnSupervisor.start(
        taskId,
        async (signal) => {
          let settled = false;
          try {
            const agentResponse = await context.agentService.chat(
              messageText,
              record.conversationId,
              {
                userPermissionLevel: context.callerPermissionLevel,
                isAnchor: context.callerIsAnchor ?? false,
                interfaceType: "a2a",
              },
              signal,
            );
            if (signal.aborted || isTaskCanceled(taskId, context.taskManager)) {
              settled = true;
              await settlePublicCaller(context, hold, agentResponse);
              return;
            }
            const artifact = endTask(taskId, agentResponse, context);
            const ended = context.taskManager.getTask(taskId);
            if (ended) {
              if (artifact) {
                send(artifactEvent(ended.task, artifact));
              }
              send(statusEvent(ended.task, true));
            }
            settled = true;
            await settlePublicCaller(context, hold, agentResponse);
          } catch (error) {
            if (signal.aborted) return;
            context.taskManager.updateState(
              taskId,
              "failed",
              failureText(
                context.callerPermissionLevel,
                getErrorMessage(error, "Unknown error"),
              ),
            );
            const failed = context.taskManager.getTask(taskId);
            if (failed) {
              send(statusEvent(failed.task, true));
            }
          } finally {
            finish();
            // A turn that ends without an answer releases what it held.
            if (!settled) await settlePublicCaller(context, hold, undefined);
          }
        },
        {
          onCancel: () => {
            transitionTaskToCanceled(taskId, context.taskManager);
            const canceled = context.taskManager.getTask(taskId);
            if (canceled) {
              send(statusEvent(canceled.task, true));
            }
            finish();
          },
          ...(heartbeatIntervalMs > 0
            ? {
                heartbeat: {
                  intervalMs: heartbeatIntervalMs,
                  tick: (): void => sendRaw(": heartbeat\n\n"),
                },
              }
            : {}),
        },
      );
    },
    cancel(reason): void {
      closed = true;
      context.turnSupervisor.cancel(
        taskId,
        reason ?? new Error("A2A stream consumer disconnected"),
      );
    },
  });

  return { taskId, stream };
}

function taskSnapshotStream(
  requestId: string | number,
  task: Task,
): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    start(controller): void {
      controller.enqueue(
        encoder.encode(
          `data: ${JSON.stringify(
            jsonRpcResult(requestId, {
              kind: "status-update",
              taskId: task.id,
              contextId: task.contextId,
              status: task.status,
              final: TERMINAL_STATES.has(task.status.state),
            }),
          )}\n\n`,
        ),
      );
      controller.close();
    },
  });
}

function callerCanAccessTask(
  record: { callerDomain: string | null },
  context: JsonRpcHandlerContext,
): boolean {
  return (
    record.callerDomain !== null && record.callerDomain === context.callerDomain
  );
}

/**
 * The caller's own task named by `params`, or the error response to send.
 * Another caller's task answers exactly as an unknown one.
 */
function findCallerTask(
  id: string | number,
  params: Record<string, unknown>,
  context: JsonRpcHandlerContext,
):
  | {
      ok: true;
      params: z.output<typeof taskIdParamsSchema>;
      record: TaskRecord;
    }
  | { ok: false; response: JsonRpcError } {
  const parsed = taskIdParamsSchema.safeParse(params);
  if (!parsed.success) {
    return {
      ok: false,
      response: jsonRpcError(
        id,
        -32602,
        `Invalid params: ${parsed.error.message}`,
      ),
    };
  }

  const record = context.taskManager.getTask(parsed.data.id);
  if (!record || !callerCanAccessTask(record, context)) {
    return {
      ok: false,
      response: jsonRpcError(id, -32001, `Task not found: ${parsed.data.id}`),
    };
  }

  return { ok: true, params: parsed.data, record };
}

function handleGetTask(
  id: string | number,
  params: Record<string, unknown>,
  context: JsonRpcHandlerContext,
): JsonRpcResponse {
  const lookup = findCallerTask(id, params, context);
  if (!lookup.ok) return lookup.response;

  const task = context.taskManager.getTaskWithHistory(
    lookup.params.id,
    lookup.params.historyLength,
  );

  if (!task) {
    return jsonRpcError(id, -32001, `Task not found: ${lookup.params.id}`);
  }

  return jsonRpcResult(id, task);
}

function handleCancelTask(
  id: string | number,
  params: Record<string, unknown>,
  context: JsonRpcHandlerContext,
): JsonRpcResponse {
  const lookup = findCallerTask(id, params, context);
  if (!lookup.ok) return lookup.response;
  const { params: taskParams, record } = lookup;

  if (TERMINAL_STATES.has(record.task.status.state)) {
    return jsonRpcError(
      id,
      -32002,
      `Task is not cancelable (state: ${record.task.status.state})`,
    );
  }

  const canceled = context.turnSupervisor.cancel(
    taskParams.id,
    new Error("A2A task canceled by caller"),
  );
  const updated = canceled
    ? context.taskManager.getTask(taskParams.id)
    : context.taskManager.updateState(taskParams.id, "canceled");
  if (!updated) {
    return jsonRpcError(id, -32603, "Internal error: task disappeared");
  }

  return jsonRpcResult(id, updated.task);
}
