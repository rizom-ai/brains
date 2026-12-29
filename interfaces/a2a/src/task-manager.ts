import type { Task, TaskState, Message, Part } from "@a2a-js/sdk";

/** Default TTL for completed tasks: 1 hour */
const DEFAULT_TTL_MS = 60 * 60 * 1000;

/** Default processing timeout for working tasks: 5 minutes */
const DEFAULT_PROCESSING_TIMEOUT_MS = 5 * 60 * 1000;

/** Default bound on tasks held at once, whatever their state. */
const DEFAULT_MAX_TASKS = 1_000;

/** Name of the task artifact that carries an answer's source citations. */
export const SOURCES_ARTIFACT_NAME = "sources";

export const TERMINAL_STATES: Set<string> = new Set<string>([
  "completed",
  "failed",
  "canceled",
  "rejected",
]);

/** No task can be held: every one of the bound is still in flight. */
export class TaskCapacityError extends Error {
  constructor() {
    super("The task store is full");
    this.name = "TaskCapacityError";
  }
}

/**
 * A failed task that was never accepted: what a refused caller is answered
 * with. It is built for the answer only and held nowhere.
 */
export function refusedTask(reason: string, contextId?: string): Task {
  const taskId = crypto.randomUUID();
  const resolvedContextId = contextId ?? crypto.randomUUID();
  return {
    id: taskId,
    contextId: resolvedContextId,
    kind: "task",
    status: {
      state: "failed",
      timestamp: new Date().toISOString(),
      message: {
        kind: "message",
        messageId: crypto.randomUUID(),
        role: "agent",
        parts: [{ kind: "text", text: reason }],
        contextId: resolvedContextId,
        taskId,
      },
    },
  };
}

/**
 * Internal task record — tracks a task's lifecycle and maps to AgentService conversations
 */
export interface TaskRecord {
  task: Task;
  conversationId: string;
  createdAt: string;
  updatedAt: string;
  /** Verified caller domain for signed callers; null for anonymous/public callers. */
  callerDomain: string | null;
  /** Client-provided A2A message id used as an idempotency key. */
  clientMessageId?: string;
  /** Timestamp when task entered "working" state (for stale detection) */
  workingStartedAt?: string;
}

/**
 * TaskManager — manages A2A task lifecycle
 *
 * Each task maps 1:1 to an AgentService conversation.
 * Tasks move through states: submitted → working → completed/failed/canceled
 *
 * Terminal tasks are evicted after a configurable TTL (default: 1 hour).
 * The store also holds a bounded number of tasks: past it the oldest finished
 * tasks go first, and when every task is still in flight no new one is taken.
 */
export class TaskManager {
  private tasks: Map<string, TaskRecord> = new Map<string, TaskRecord>();
  private clientMessageIndex: Map<string, string> = new Map<string, string>();
  private readonly ttlMs: number;
  private readonly processingTimeoutMs: number;
  private readonly maxTasks: number;

  constructor(
    ttlMs: number = DEFAULT_TTL_MS,
    processingTimeoutMs: number = DEFAULT_PROCESSING_TIMEOUT_MS,
    maxTasks: number = DEFAULT_MAX_TASKS,
  ) {
    this.ttlMs = ttlMs;
    this.processingTimeoutMs = processingTimeoutMs;
    this.maxTasks = maxTasks;
  }

  /**
   * Whether one more task can be held, after dropping what has expired and,
   * if the store is still full, the oldest finished tasks.
   */
  hasRoom(): boolean {
    this.evictExpired();
    const excess = this.tasks.size - this.maxTasks + 1;
    if (excess <= 0) return true;
    [...this.tasks]
      .filter(([, record]) => TERMINAL_STATES.has(record.task.status.state))
      .slice(0, excess)
      .forEach(([id]) => this.removeTask(id));
    return this.tasks.size < this.maxTasks;
  }

  /**
   * Fail overdue working tasks, then evict terminal tasks whose
   * updatedAt exceeds the TTL
   */
  private evictExpired(): void {
    for (const [id, record] of this.tasks) {
      if (this.isOverdueWorking(record)) {
        this.updateState(id, "failed", "Processing timed out");
      }
    }

    const now = Date.now();
    for (const [id, record] of this.tasks) {
      if (
        TERMINAL_STATES.has(record.task.status.state) &&
        now - new Date(record.updatedAt).getTime() >= this.ttlMs
      ) {
        this.removeTask(id);
      }
    }
  }

  private clientMessageKey(
    callerDomain: string | null,
    messageId: string,
  ): string {
    return JSON.stringify([callerDomain, messageId]);
  }

  private removeTask(taskId: string): boolean {
    const record = this.tasks.get(taskId);
    if (!record) return false;

    if (record.clientMessageId) {
      this.clientMessageIndex.delete(
        this.clientMessageKey(record.callerDomain, record.clientMessageId),
      );
    }

    return this.tasks.delete(taskId);
  }

  private isOverdueWorking(record: TaskRecord): boolean {
    return (
      record.task.status.state === "working" &&
      record.workingStartedAt !== undefined &&
      Date.now() - new Date(record.workingStartedAt).getTime() >=
        this.processingTimeoutMs
    );
  }

  /**
   * Create a new task from an incoming message. Throws TaskCapacityError
   * when the store is full of tasks still in flight.
   */
  createTask(
    messageText: string,
    contextId?: string,
    options: { callerDomain?: string | null; messageId?: string } = {},
  ): TaskRecord {
    if (!this.hasRoom()) throw new TaskCapacityError();
    const taskId = crypto.randomUUID();
    const resolvedContextId = contextId ?? crypto.randomUUID();
    const now = new Date().toISOString();
    const callerDomain = options.callerDomain ?? null;
    const clientMessageId = options.messageId;

    const userMessage: Message = {
      kind: "message",
      messageId: clientMessageId ?? crypto.randomUUID(),
      role: "user",
      parts: [{ kind: "text", text: messageText }],
      contextId: resolvedContextId,
      taskId,
    };

    const task: Task = {
      id: taskId,
      contextId: resolvedContextId,
      kind: "task",
      status: {
        state: "submitted",
        timestamp: now,
      },
      history: [userMessage],
    };

    const record: TaskRecord = {
      task,
      conversationId: `a2a:${taskId}`,
      createdAt: now,
      updatedAt: now,
      callerDomain,
      ...(clientMessageId ? { clientMessageId } : {}),
    };

    this.tasks.set(taskId, record);
    if (clientMessageId) {
      this.clientMessageIndex.set(
        this.clientMessageKey(callerDomain, clientMessageId),
        taskId,
      );
    }
    return record;
  }

  /**
   * Get a task by ID
   */
  getTask(taskId: string): TaskRecord | undefined {
    return this.tasks.get(taskId);
  }

  /**
   * Get a task by the client message id scoped to the verified caller.
   */
  getTaskByClientMessageId(
    callerDomain: string | null,
    messageId: string | undefined,
  ): TaskRecord | undefined {
    if (!messageId) return undefined;
    const taskId = this.clientMessageIndex.get(
      this.clientMessageKey(callerDomain, messageId),
    );
    return taskId ? this.tasks.get(taskId) : undefined;
  }

  /**
   * Update task state with optional agent response message
   */
  updateState(
    taskId: string,
    state: TaskState,
    messageText?: string,
  ): TaskRecord | undefined {
    const record = this.tasks.get(taskId);
    if (!record) return undefined;

    const now = new Date().toISOString();
    record.task.status = {
      state,
      timestamp: now,
    };
    record.updatedAt = now;

    if (state === "working") {
      record.workingStartedAt = now;
    }

    if (messageText) {
      const agentMessage: Message = {
        kind: "message",
        messageId: crypto.randomUUID(),
        role: "agent",
        parts: [{ kind: "text", text: messageText }],
        contextId: record.task.contextId,
        taskId,
      };

      record.task.status.message = agentMessage;

      record.task.history ??= [];
      record.task.history.push(agentMessage);
    }

    return record;
  }

  /**
   * Add artifacts to a task
   */
  addArtifact(
    taskId: string,
    name: string,
    parts: Part[],
  ): TaskRecord | undefined {
    const record = this.tasks.get(taskId);
    if (!record) return undefined;

    record.task.artifacts ??= [];
    record.task.artifacts.push({
      artifactId: crypto.randomUUID(),
      name,
      parts,
    });

    record.updatedAt = new Date().toISOString();
    return record;
  }

  /**
   * Get task with limited history (per A2A spec historyLength parameter)
   */
  getTaskWithHistory(taskId: string, historyLength?: number): Task | undefined {
    const record = this.tasks.get(taskId);
    if (!record) return undefined;

    // Auto-fail stale working tasks
    if (this.isOverdueWorking(record)) {
      this.updateState(taskId, "failed", "Processing timed out");
    }

    if (historyLength === undefined || !record.task.history) {
      return record.task;
    }

    return {
      ...record.task,
      history: record.task.history.slice(-historyLength),
    };
  }

  /**
   * Remove a task
   */
  deleteTask(taskId: string): boolean {
    return this.removeTask(taskId);
  }

  /**
   * Total task count
   */
  get size(): number {
    return this.tasks.size;
  }
}
