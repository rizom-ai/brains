import { describe, it, expect, beforeEach } from "bun:test";
import { TaskCapacityError, TaskManager } from "../src/task-manager";

describe("TaskManager", () => {
  let tm: TaskManager;

  beforeEach(() => {
    tm = new TaskManager();
  });

  describe("createTask", () => {
    it("should create a task with submitted state", () => {
      const record = tm.createTask("Hello");
      expect(record.task.status.state).toBe("submitted");
      expect(record.task.history).toHaveLength(1);
      expect(record.conversationId).toStartWith("a2a:");
    });

    it("should use provided contextId", () => {
      const record = tm.createTask("Hello", "ctx-123");
      expect(record.task.contextId).toBe("ctx-123");
    });

    it("should generate contextId when not provided", () => {
      // A generated id must be usable and per-task; "defined" would hold for
      // an empty string or one shared by every task.
      const first = tm.createTask("Hello");
      const second = tm.createTask("Hello");

      expect(first.task.contextId).toBeString();
      expect(first.task.contextId.length).toBeGreaterThan(0);
      expect(second.task.contextId).not.toBe(first.task.contextId);
    });

    it("should index client message ids by caller domain", () => {
      const first = tm.createTask("Hello", undefined, {
        callerDomain: "peer-a.example",
        messageId: "msg-1",
      });
      const second = tm.createTask("Hello", undefined, {
        callerDomain: "peer-b.example",
        messageId: "msg-1",
      });

      expect(
        tm.getTaskByClientMessageId("peer-a.example", "msg-1")?.task.id,
      ).toBe(first.task.id);
      expect(
        tm.getTaskByClientMessageId("peer-b.example", "msg-1")?.task.id,
      ).toBe(second.task.id);
    });

    it("should remove client message id index entries when deleting tasks", () => {
      const record = tm.createTask("Hello", undefined, {
        callerDomain: "peer.example",
        messageId: "msg-1",
      });

      tm.deleteTask(record.task.id);

      expect(
        tm.getTaskByClientMessageId("peer.example", "msg-1"),
      ).toBeUndefined();
    });
  });

  describe("take", () => {
    it("should update task state", () => {
      const record = tm.createTask("Hello");
      const updated = tm.take(record.task.id, "start");
      expect(updated?.task.status.state).toBe("working");
    });

    it("should add agent message when text is provided", () => {
      const record = tm.createTask("Hello");
      tm.take(record.task.id, "start");
      tm.take(record.task.id, "complete", "Done!");
      expect(record.task.history).toHaveLength(2);
      expect(record.task.status.message?.role).toBe("agent");
    });

    it("leaves a task that has ended as it is", () => {
      const record = tm.createTask("Hello");
      tm.take(record.task.id, "fail", "No answer");
      expect(tm.take(record.task.id, "start")).toBeUndefined();
      expect(tm.take(record.task.id, "cancel")).toBeUndefined();
      expect(record.task.status.state).toBe("failed");
      expect(record.task.history).toHaveLength(2);
    });

    it("should return undefined for unknown task", () => {
      expect(tm.take("nonexistent", "start")).toBeUndefined();
    });
  });

  describe("bound", () => {
    it("never holds more tasks than its bound, dropping the oldest finished ones", () => {
      const tm = new TaskManager(60 * 60 * 1000, 5 * 60 * 1000, 3);
      const sizes = ["a", "b", "c", "d", "e", "f"].map((text) => {
        const record = tm.createTask(text);
        tm.take(record.task.id, "start");
        tm.take(record.task.id, "complete", "done");
        return { id: record.task.id, size: tm.size };
      });

      expect(sizes.map((each) => each.size)).toEqual([1, 2, 3, 3, 3, 3]);
      // The newest three are held; the oldest went first.
      expect(sizes.map((each) => tm.getTask(each.id) !== undefined)).toEqual([
        false,
        false,
        false,
        true,
        true,
        true,
      ]);
    });

    it("takes no new task while every held task is still in flight", () => {
      const tm = new TaskManager(60 * 60 * 1000, 5 * 60 * 1000, 2);
      const first = tm.createTask("a");
      tm.take(first.task.id, "start");
      const second = tm.createTask("b");
      tm.take(second.task.id, "start");

      expect(tm.hasRoom()).toBe(false);
      expect(() => tm.createTask("c")).toThrow(TaskCapacityError);
      expect(tm.size).toBe(2);

      // A finished task makes room again.
      tm.take(first.task.id, "start");
      tm.take(first.task.id, "complete", "done");
      expect(tm.hasRoom()).toBe(true);
      expect(tm.createTask("c").task.status.state).toBe("submitted");
      expect(tm.size).toBe(2);
      expect(tm.getTask(first.task.id)).toBeUndefined();
    });
  });

  describe("eviction", () => {
    it("should evict terminal tasks after TTL expires", () => {
      const tm = new TaskManager(0); // 0ms TTL — immediate eviction

      const record = tm.createTask("First");
      tm.take(record.task.id, "start");
      tm.take(record.task.id, "complete", "Done");

      // Creating a new task triggers eviction
      tm.createTask("Second");

      expect(tm.getTask(record.task.id)).toBeUndefined();
      expect(tm.size).toBe(1);
    });

    it("should not evict tasks still within TTL", () => {
      const tm = new TaskManager(60_000); // 1 minute TTL

      const record = tm.createTask("First");
      tm.take(record.task.id, "start");
      tm.take(record.task.id, "complete", "Done");

      tm.createTask("Second");

      expect(tm.getTask(record.task.id)).toBeDefined();
      expect(tm.size).toBe(2);
    });

    it("should not evict tasks in non-terminal states", () => {
      const tm = new TaskManager(0);

      const record = tm.createTask("First");
      tm.take(record.task.id, "start");

      tm.createTask("Second");

      expect(tm.getTask(record.task.id)).toBeDefined();
      expect(tm.size).toBe(2);
    });

    it("should evict multiple expired tasks at once", () => {
      const tm = new TaskManager(0);

      const r1 = tm.createTask("One");
      tm.take(r1.task.id, "start");
      tm.take(r1.task.id, "complete", "Done");
      const r2 = tm.createTask("Two");
      tm.take(r2.task.id, "fail", "Error");

      // Third task triggers eviction of both
      tm.createTask("Three");

      expect(tm.getTask(r1.task.id)).toBeUndefined();
      expect(tm.getTask(r2.task.id)).toBeUndefined();
      expect(tm.size).toBe(1);
    });
  });

  describe("stale task protection", () => {
    it("should fail overdue working tasks during the eviction sweep", () => {
      const tm = new TaskManager(60_000, 100); // 100ms processing timeout
      const record = tm.createTask("Hello");
      tm.take(record.task.id, "start");

      const start = Date.now();
      while (Date.now() - start < 150) {
        // busy wait
      }

      // Creating a new task triggers the sweep — no poll of the stale task
      tm.createTask("Second");

      expect(tm.getTask(record.task.id)?.task.status.state).toBe("failed");
    });

    it("should evict overdue working tasks once the terminal TTL has also passed", () => {
      const tm = new TaskManager(0, 100); // immediate TTL, 100ms timeout
      const record = tm.createTask("Hello");
      tm.take(record.task.id, "start");

      const start = Date.now();
      while (Date.now() - start < 150) {
        // busy wait
      }

      tm.createTask("Second");

      expect(tm.getTask(record.task.id)).toBeUndefined();
      expect(tm.size).toBe(1);
    });

    it("should auto-fail working tasks that exceed processing timeout", () => {
      const tm = new TaskManager(60_000, 100); // 100ms processing timeout
      const record = tm.createTask("Hello");
      tm.take(record.task.id, "start");

      // Before timeout: task is still working
      const beforeTask = tm.getTaskWithHistory(record.task.id);
      expect(beforeTask?.status.state).toBe("working");

      // Wait for timeout to expire
      const start = Date.now();
      while (Date.now() - start < 150) {
        // busy wait
      }

      // After timeout: getTaskWithHistory should auto-fail
      const afterTask = tm.getTaskWithHistory(record.task.id);
      expect(afterTask?.status.state).toBe("failed");
    });

    it("should not auto-fail working tasks within timeout", () => {
      const tm = new TaskManager(60_000, 5000); // 5s timeout
      const record = tm.createTask("Hello");
      tm.take(record.task.id, "start");

      const task = tm.getTaskWithHistory(record.task.id);
      expect(task?.status.state).toBe("working");
    });

    it("should not affect completed tasks", () => {
      const tm = new TaskManager(60_000, 100);
      const record = tm.createTask("Hello");
      tm.take(record.task.id, "start");
      tm.take(record.task.id, "complete", "Done");

      const start = Date.now();
      while (Date.now() - start < 150) {
        // busy wait
      }

      const task = tm.getTaskWithHistory(record.task.id);
      expect(task?.status.state).toBe("completed");
    });

    it("should use default 5 minute timeout when not specified", () => {
      const tm = new TaskManager();
      const record = tm.createTask("Hello");
      tm.take(record.task.id, "start");

      // Should still be working (5 min hasn't passed)
      const task = tm.getTaskWithHistory(record.task.id);
      expect(task?.status.state).toBe("working");
    });
  });
});
