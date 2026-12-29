import { describe, expect, it, beforeEach, mock, type Mock } from "bun:test";
import { compileFilter } from "@/filter-matcher";
import { MessageBus } from "@/messageBus";
import type { MessageResponse, MessageWithPayload } from "@/types";

import { createSilentLogger, waitUntil } from "@brains/test-utils";
import { deferred } from "@brains/utils/deferred";
import type { Logger } from "@brains/utils/logger";
import { z } from "@brains/utils/zod";
import {
  notePeerContent,
  OperationContext,
  peerContentRead,
  trackPeerContent,
} from "@brains/operation-context";

/** What the predicate below reads off a message it is asked to filter. */
const prioritizedPayloadSchema = z.looseObject({
  priority: z.number().optional(),
});

describe("MessageBus", () => {
  let messageBus: MessageBus;
  let logger: Logger;

  beforeEach(() => {
    logger = createSilentLogger();
    messageBus = MessageBus.createFresh(logger);
  });

  it("works for whoever asks, and on its own account for whoever only hears", async () => {
    const heard: string[][] = [];
    messageBus.subscribe("test:content", () => {
      heard.push(peerContentRead());
      notePeerContent(["second.example"]);
      return { success: true };
    });
    const send = (broadcast: boolean): Promise<string[]> =>
      trackPeerContent(async () => {
        await messageBus.send({
          type: "test:content",
          payload: {},
          sender: "test",
          broadcast,
        });
        return peerContentRead();
      }, ["first.example"]);

    expect(await send(true)).toEqual(["first.example"]);
    expect(await send(false)).toEqual(["first.example", "second.example"]);
    expect(heard).toEqual([[], ["first.example"]]);
  });

  describe("peer events", () => {
    it("reaches observers but not ordinary subscribers", async () => {
      const observed: unknown[] = [];
      const subscribed: unknown[] = [];
      messageBus.observe("entity:updated", (message) => {
        observed.push(message.payload);
        return { success: true };
      });
      messageBus.subscribe("entity:updated", (message) => {
        subscribed.push(message.payload);
        return { success: true };
      });

      await messageBus.deliverPeer("entity:updated", { entityId: "w" });

      expect(observed).toEqual([{ entityId: "w" }]);
      expect(subscribed).toEqual([]);
    });

    it("gives observers local events too", async () => {
      const observed: unknown[] = [];
      messageBus.observe("entity:updated", (message) => {
        observed.push(message.payload);
        return { success: true };
      });

      await messageBus.send({
        type: "entity:updated",
        payload: { entityId: "local" },
        sender: "test",
        broadcast: true,
      });

      expect(observed).toEqual([{ entityId: "local" }]);
    });

    it("stops both deliveries when an observer unsubscribes", async () => {
      const observed: unknown[] = [];
      const stop = messageBus.observe("entity:updated", (message) => {
        observed.push(message.payload);
        return { success: true };
      });
      stop();

      await messageBus.deliverPeer("entity:updated", { entityId: "w" });
      await messageBus.send({
        type: "entity:updated",
        payload: { entityId: "local" },
        sender: "test",
        broadcast: true,
      });

      expect(observed).toEqual([]);
    });
  });

  describe("handler registration", () => {
    it("should subscribe a handler for a message type", () => {
      const handler = mock(() => ({ success: true }));

      messageBus.subscribe("test.message", handler);

      expect(messageBus.hasHandlers("test.message")).toBe(true);
      expect(messageBus.getHandlerCount("test.message")).toBe(1);
    });

    it("should subscribe multiple handlers for the same message type", () => {
      const handler1 = mock(() => ({ success: true }));
      const handler2 = mock(() => ({ success: true }));

      messageBus.subscribe("test.message", handler1);
      messageBus.subscribe("test.message", handler2);

      expect(messageBus.getHandlerCount("test.message")).toBe(2);
    });

    it("should unsubscribe a handler", () => {
      const handler = mock(() => ({ success: true }));

      const unsubscribe = messageBus.subscribe("test.message", handler);
      expect(messageBus.getHandlerCount("test.message")).toBe(1);

      unsubscribe();
      expect(messageBus.hasHandlers("test.message")).toBe(false);
    });

    it("should unsubscribe only the provided handler", async () => {
      const handler1 = mock(() => ({ success: true, data: "handler1" }));
      const handler2 = mock(() => ({ success: true, data: "handler2" }));

      messageBus.subscribe("test.message", handler1);
      messageBus.subscribe("test.message", handler2);

      messageBus.unsubscribe("test.message", handler1);

      expect(messageBus.getHandlerCount("test.message")).toBe(1);

      const result = await messageBus.send({
        type: "test.message",
        payload: { value: "test" },
        sender: "test-source",
      });

      expect(handler1).not.toHaveBeenCalled();
      expect(handler2).toHaveBeenCalledTimes(1);
      expect("success" in result && result.success).toBe(true);
      expect("data" in result && result.data).toBe("handler2");
    });

    it("should remove only one subscription when using returned unsubscribe", async () => {
      const handler = mock(() => ({ success: true, data: "handler" }));

      const unsubscribe = messageBus.subscribe("test.message", handler);
      messageBus.subscribe("test.message", handler);

      unsubscribe();

      expect(messageBus.getHandlerCount("test.message")).toBe(1);

      const result = await messageBus.send({
        type: "test.message",
        payload: { value: "test" },
        sender: "test-source",
      });

      expect(handler).toHaveBeenCalledTimes(1);
      expect("success" in result && result.success).toBe(true);
    });

    it("should clear all handlers for a message type", () => {
      const handler = mock(() => ({ success: true }));

      messageBus.subscribe("test.message", handler);
      messageBus.clearHandlers("test.message");

      expect(messageBus.hasHandlers("test.message")).toBe(false);
    });

    it("should clear all handlers", () => {
      const handler = mock(() => ({ success: true }));

      messageBus.subscribe("test.message1", handler);
      messageBus.subscribe("test.message2", handler);
      messageBus.clearAllHandlers();

      expect(messageBus.hasHandlers("test.message1")).toBe(false);
      expect(messageBus.hasHandlers("test.message2")).toBe(false);
    });
  });

  describe.each(["send", "collect"] as const)("%s causal context", (method) => {
    it("inherits provenance, scopes nested messages, and restores the caller", async () => {
      const operationContext = OperationContext.createFresh();
      messageBus = MessageBus.createFresh(logger, operationContext);
      const provenance = {
        rootJobId: "root-job",
        causationId: "source-message",
        projectionId: "topics-projection",
        projectionLineage: ["topics-projection"],
        derivationDepth: 1,
      };
      const handlerIds: string[] = [];
      messageBus.subscribe("test.child", (message) => {
        expect(message.metadata?.["provenance"]).toEqual({
          ...provenance,
          causationId: handlerIds.at(-1),
        });
        expect(operationContext.current()?.operationId).toBe(message.id);
        return { success: true };
      });
      const handler = async (
        message: MessageWithPayload,
      ): Promise<MessageResponse> => {
        await Promise.resolve();
        const scope = operationContext.current();
        expect(scope?.operationId).toBe(message.id);
        expect(scope?.provenance).toEqual({
          ...provenance,
          causationId: "topic-job",
        });
        expect(message.metadata?.["provenance"]).toEqual(scope?.provenance);
        expect(message.metadata?.["batchId"]).toBe("batch-1");
        handlerIds.push(message.id);
        expect(
          await messageBus.send({
            type: "test.child",
            payload: {},
            sender: "handler",
          }),
        ).toEqual({ success: true, data: undefined });
        expect(operationContext.current()).toBe(scope);
        return { success: true };
      };
      messageBus.subscribe("test.parent", handler);
      messageBus.subscribe("test.parent", handler);

      await operationContext.run(provenance, "topic-job", async () => {
        const caller = operationContext.current();
        const result = await messageBus[method]({
          type: "test.parent",
          payload: {},
          sender: "test-source",
          metadata: { batchId: "batch-1" },
        });
        const success = { success: true, data: undefined };
        expect(result).toEqual(
          method === "collect" ? [success, success] : success,
        );
        expect(operationContext.current()).toBe(caller);
      });
      expect(handlerIds).toHaveLength(method === "collect" ? 2 : 1);
      expect(operationContext.current()).toBeUndefined();
    });

    it("creates root provenance when no causal context was supplied", async () => {
      const operationContext = OperationContext.createFresh();
      messageBus = MessageBus.createFresh(logger, operationContext);
      let receivedId: string | undefined;
      messageBus.subscribe("test.root", (message) => {
        receivedId = message.id;
        expect(message.metadata?.["provenance"]).toEqual({
          rootJobId: message.id,
          causationId: message.id,
          projectionLineage: [],
          derivationDepth: 0,
        });
        expect(operationContext.current()?.operationId).toBe(message.id);
        return { success: true };
      });
      const result = await messageBus[method]({
        type: "test.root",
        payload: {},
        sender: "test-source",
      });
      const success = { success: true, data: undefined };
      expect(result).toEqual(method === "collect" ? [success] : success);
      expect(receivedId).toStartWith("msg-");
      expect(operationContext.current()).toBeUndefined();
    });

    it("prefers explicit provenance while retaining the sending operation", async () => {
      const operationContext = OperationContext.createFresh();
      messageBus = MessageBus.createFresh(logger, operationContext);
      const provided = {
        rootJobId: "explicit-root",
        causationId: "explicit-source",
        projectionLineage: [],
        derivationDepth: 0,
      };
      const handler = mock((message: MessageWithPayload) => {
        expect(message.metadata?.["provenance"]).toEqual({
          ...provided,
          causationId: "caller-operation",
        });
        return { success: true };
      });
      messageBus.subscribe("test.explicit", handler);
      const result = await operationContext.run(
        { ...provided, rootJobId: "inherited-root" },
        "caller-operation",
        () =>
          messageBus[method]({
            type: "test.explicit",
            payload: {},
            sender: "test-source",
            metadata: { provenance: provided },
          }),
      );
      const success = { success: true, data: undefined };
      expect(result).toEqual(method === "collect" ? [success] : success);
      expect(handler).toHaveBeenCalledTimes(1);
      expect(provided.causationId).toBe("explicit-source");
    });

    it("rejects invalid provenance before filters or handlers run", async () => {
      const handler = mock(() => ({ success: true }));
      const predicate = mock(() => true);
      messageBus.subscribe("test.invalid", handler, { predicate });
      await expect(
        messageBus[method]({
          type: "test.invalid",
          payload: {},
          sender: "test-source",
          metadata: {
            provenance: {
              rootJobId: "root-job",
              causationId: "source-message",
              projectionLineage: [],
              derivationDepth: 1,
            },
          },
        }),
      ).rejects.toThrow(
        "Derivation depth must equal projection lineage length",
      );
      expect(predicate).not.toHaveBeenCalled();
      expect(handler).not.toHaveBeenCalled();
    });
  });

  describe("message sending", () => {
    it("hands back a reply's data unchecked, for the caller to parse", async () => {
      messageBus.subscribe("test.reply", () => ({ success: true, data: 7 }));

      // @ts-expect-error a raw send names no reply type: a reply the caller
      // relies on comes through a bus contract, whose schema checks it.
      const response = await messageBus.send<unknown, number>({
        type: "test.reply",
        payload: {},
        sender: "test",
      });

      expect(response).toEqual({ success: true, data: 7 });
    });

    it("carries and restores causal provenance around message handlers", async () => {
      const operationContext = OperationContext.createFresh();
      messageBus = MessageBus.createFresh(logger, operationContext);
      const provenance = {
        rootJobId: "root-job",
        causationId: "source-message",
        projectionId: "topics-projection",
        projectionLineage: ["topics-projection"],
        derivationDepth: 1,
      };
      let receivedMetadata: Record<string, unknown> | undefined;
      let handlerScope: ReturnType<OperationContext["current"]>;
      messageBus.subscribe("test.message", (message) => {
        receivedMetadata = message.metadata;
        handlerScope = operationContext.current();
        return { success: true };
      });

      await operationContext.run(provenance, "topic-job", () =>
        messageBus.send({
          type: "test.message",
          payload: { value: "test" },
          sender: "test-source",
        }),
      );

      expect(receivedMetadata?.["provenance"]).toEqual({
        ...provenance,
        causationId: "topic-job",
      });
      expect(handlerScope?.provenance).toEqual({
        ...provenance,
        causationId: "topic-job",
      });
      expect(handlerScope?.operationId).toStartWith("msg-");
      expect(operationContext.current()).toBeUndefined();
    });

    it("should send message to handler", async () => {
      const handler = mock(() => ({ success: true, data: { result: "test" } }));

      messageBus.subscribe("test.message", handler);
      const result = await messageBus.send({
        type: "test.message",
        payload: { value: "test" },
        sender: "test-source",
      });

      expect(handler).toHaveBeenCalled();
      expect("success" in result && result.success).toBe(true);
      expect("data" in result && result.data).toEqual({ result: "test" });
    });

    it("should return error if no handlers registered", async () => {
      const result = await messageBus.send({
        type: "test.message",
        payload: { value: "test" },
        sender: "test-source",
      });

      expect("success" in result && result.success).toBe(false);
      expect("error" in result && result.error).toContain("No handler found");
    });

    it("should return first handler's response", async () => {
      const handler1 = mock(() => ({
        success: false,
        error: "handler1 error",
      }));
      const handler2 = mock(() => ({
        success: true,
        data: { result: "handler2" },
      }));

      messageBus.subscribe("test.message", handler1);
      messageBus.subscribe("test.message", handler2);

      const result = await messageBus.send({
        type: "test.message",
        payload: { value: "test" },
        sender: "test-source",
      });

      expect(handler1).toHaveBeenCalled();
      // In the current implementation, it returns the first handler's response
      // even if it's a failure
      expect(handler2).not.toHaveBeenCalled();
      expect("success" in result && result.success).toBe(false);
      expect("error" in result && result.error).toBe("handler1 error");
    });

    it("should handle errors in handlers gracefully", async () => {
      const errorHandler = mock(() => {
        throw new Error("Handler error");
      });
      const successHandler = mock(() => ({
        success: true,
        data: { result: "success" },
      }));

      messageBus.subscribe("test.message", errorHandler);
      messageBus.subscribe("test.message", successHandler);

      const result = await messageBus.send({
        type: "test.message",
        payload: { value: "test" },
        sender: "test-source",
      });

      expect(errorHandler).toHaveBeenCalled();
      expect(successHandler).toHaveBeenCalled();
      expect("success" in result && result.success).toBe(true);
      expect("data" in result && result.data).toEqual({ result: "success" });
    });

    it("should return error if all handlers throw errors", async () => {
      const errorHandler1 = mock(() => {
        throw new Error("Error 1");
      });
      const errorHandler2 = mock(() => {
        throw new Error("Error 2");
      });

      messageBus.subscribe("test.message", errorHandler1);
      messageBus.subscribe("test.message", errorHandler2);

      const result = await messageBus.send({
        type: "test.message",
        payload: { value: "test" },
        sender: "test-source",
      });

      expect(errorHandler1).toHaveBeenCalled();
      expect(errorHandler2).toHaveBeenCalled();
      expect("success" in result && result.success).toBe(false);
    });

    it("should continue to the next handler after an invalid response", async () => {
      const invalidHandler = mock(() => ({ invalid: true }));
      const successHandler = mock(() => ({
        success: true,
        data: { result: "success" },
      }));

      // @ts-expect-error deliberately the wrong response shape: handlers come
      // from plugins, so the bus validates what they return at runtime, and
      // this drives that path. An expect-error rather than a cast, so it fails
      // if the handler type ever admits this.
      messageBus.subscribe("test.message", invalidHandler);
      messageBus.subscribe("test.message", successHandler);

      const result = await messageBus.send({
        type: "test.message",
        payload: { value: "test" },
        sender: "test-source",
      });

      expect(invalidHandler).toHaveBeenCalledTimes(1);
      expect(successHandler).toHaveBeenCalledTimes(1);
      expect("success" in result && result.success).toBe(true);
      expect("data" in result && result.data).toEqual({ result: "success" });
    });

    it("should continue to the next handler after an invalid success value", async () => {
      const invalidHandler = mock(() => ({ success: "yes" }));
      const successHandler = mock(() => ({
        success: true,
        data: { result: "success" },
      }));

      // @ts-expect-error deliberately a non-boolean success, for the same
      // reason: the bus validates handler responses at runtime.
      messageBus.subscribe("test.message", invalidHandler);
      messageBus.subscribe("test.message", successHandler);

      const result = await messageBus.send({
        type: "test.message",
        payload: { value: "test" },
        sender: "test-source",
      });

      expect(invalidHandler).toHaveBeenCalledTimes(1);
      expect(successHandler).toHaveBeenCalledTimes(1);
      expect("success" in result && result.success).toBe(true);
      expect("data" in result && result.data).toEqual({ result: "success" });
    });
  });

  describe("message validation", () => {
    it("should validate messages against schemas", () => {
      const schema = z.object({
        name: z.string(),
        age: z.number(),
      });

      const validMessage = { name: "John", age: 30 };
      const result = messageBus.validateMessage(validMessage, schema);

      expect(result.valid).toBe(true);
      if (result.valid) {
        expect("data" in result && result.data).toEqual(validMessage);
      }
    });

    it("should return validation errors for invalid messages", () => {
      const schema = z.object({
        name: z.string(),
        age: z.number(),
      });

      const invalidMessage = { name: "John", age: "thirty" };
      const result = messageBus.validateMessage(invalidMessage, schema);

      expect(result.valid).toBe(false);
      if (!result.valid) {
        expect("error" in result && result.error).toBeDefined();
      }
    });
  });

  describe("message filtering", () => {
    it("should filter messages by target", async () => {
      const handler1 = mock(() => ({ success: true, data: "handler1" }));
      const handler2 = mock(() => ({ success: true, data: "handler2" }));

      messageBus.subscribe("test.message", handler1, {
        target: "service1",
      });
      messageBus.subscribe("test.message", handler2, {
        target: "service2",
      });

      // Send to service1
      const result1 = await messageBus.send({
        type: "test.message",
        payload: { content: "test" },
        sender: "sender",
        target: "service1",
      });
      expect("success" in result1 && result1.success).toBe(true);
      expect("data" in result1 && result1.data).toBe("handler1");
      expect(handler1).toHaveBeenCalledTimes(1);
      expect(handler2).toHaveBeenCalledTimes(0);

      // Send to service2
      const result2 = await messageBus.send({
        type: "test.message",
        payload: { content: "test" },
        sender: "sender",
        target: "service2",
      });
      expect("success" in result2 && result2.success).toBe(true);
      expect("data" in result2 && result2.data).toBe("handler2");
      expect(handler1).toHaveBeenCalledTimes(1);
      expect(handler2).toHaveBeenCalledTimes(1);

      // Send without target (no handlers match)
      const result3 = await messageBus.send({
        type: "test.message",
        payload: { content: "test" },
        sender: "sender",
      });
      expect("success" in result3 && result3.success).toBe(false);
      expect("error" in result3 && result3.error).toContain("No handler found");
    });

    it("should filter messages by source", async () => {
      const handler = mock(() => ({ success: true }));

      messageBus.subscribe("test.message", handler, {
        source: "trusted-source",
      });

      // Send from trusted source
      const result1 = await messageBus.send({
        type: "test.message",
        payload: { content: "test" },
        sender: "trusted-source",
      });
      expect("success" in result1 && result1.success).toBe(true);
      expect(handler).toHaveBeenCalledTimes(1);

      // Send from untrusted source
      const result2 = await messageBus.send({
        type: "test.message",
        payload: { content: "test" },
        sender: "untrusted-source",
      });
      expect("success" in result2 && result2.success).toBe(false);
      expect(handler).toHaveBeenCalledTimes(1);
    });

    it("should filter messages by metadata", async () => {
      const handler = mock(() => ({ success: true }));

      messageBus.subscribe("test.message", handler, {
        metadata: { batchId: "batch-123", priority: 5 },
      });

      // Send with matching metadata
      const result1 = await messageBus.send({
        type: "test.message",
        payload: { content: "test" },
        sender: "sender",
        metadata: { batchId: "batch-123", priority: 5, extra: "ignored" },
      });
      expect("success" in result1 && result1.success).toBe(true);
      expect(handler).toHaveBeenCalledTimes(1);

      // Send with partial metadata (missing priority)
      const result2 = await messageBus.send({
        type: "test.message",
        payload: { content: "test" },
        sender: "sender",
        metadata: { batchId: "batch-123" },
      });
      expect("success" in result2 && result2.success).toBe(false);
      expect(handler).toHaveBeenCalledTimes(1);

      // Send with wrong metadata value
      const result3 = await messageBus.send({
        type: "test.message",
        payload: { content: "test" },
        sender: "sender",
        metadata: { batchId: "batch-456", priority: 5 },
      });
      expect("success" in result3 && result3.success).toBe(false);
      expect(handler).toHaveBeenCalledTimes(1);
    });

    it("should support wildcard patterns in filters", async () => {
      const handler = mock(() => ({ success: true }));

      messageBus.subscribe("test.message", handler, {
        target: "matrix:*",
      });

      // Should match matrix:room1
      const result1 = await messageBus.send({
        type: "test.message",
        payload: { content: "test" },
        sender: "sender",
        target: "matrix:room1",
      });
      expect("success" in result1 && result1.success).toBe(true);
      expect(handler).toHaveBeenCalledTimes(1);

      // Should match matrix:room2
      const result2 = await messageBus.send({
        type: "test.message",
        payload: { content: "test" },
        sender: "sender",
        target: "matrix:room2",
      });
      expect("success" in result2 && result2.success).toBe(true);
      expect(handler).toHaveBeenCalledTimes(2);

      // Should not match cli:session1
      const result3 = await messageBus.send({
        type: "test.message",
        payload: { content: "test" },
        sender: "sender",
        target: "cli:session1",
      });
      expect("success" in result3 && result3.success).toBe(false);
      expect(handler).toHaveBeenCalledTimes(2);
    });

    it("should support regex patterns in filters", async () => {
      const handler = mock(() => ({ success: true }));

      messageBus.subscribe("test.message", handler, {
        source: /^plugin:\w+$/,
      });

      // Should match plugin:note
      const result1 = await messageBus.send({
        type: "test.message",
        payload: { content: "test" },
        sender: "plugin:note",
      });
      expect("success" in result1 && result1.success).toBe(true);
      expect(handler).toHaveBeenCalledTimes(1);

      // Should not match plugin:note:extra
      const result2 = await messageBus.send({
        type: "test.message",
        payload: { content: "test" },
        sender: "plugin:note:extra",
      });
      expect("success" in result2 && result2.success).toBe(false);
      expect(handler).toHaveBeenCalledTimes(1);
    });

    it("should support stateful regex patterns across repeated matches", async () => {
      const handler = mock(() => ({ success: true }));

      messageBus.subscribe("test.message", handler, {
        source: /^plugin:\w+$/g,
      });

      const result1 = await messageBus.send({
        type: "test.message",
        payload: { content: "test" },
        sender: "plugin:note",
      });
      const result2 = await messageBus.send({
        type: "test.message",
        payload: { content: "test" },
        sender: "plugin:note",
      });

      expect("success" in result1 && result1.success).toBe(true);
      expect("success" in result2 && result2.success).toBe(true);
      expect(handler).toHaveBeenCalledTimes(2);
    });

    it("should support custom predicate filters", async () => {
      const handler = mock(() => ({ success: true }));

      messageBus.subscribe("test.message", handler, {
        predicate: (message) => {
          const payload = prioritizedPayloadSchema.parse(message.payload);
          return payload.priority ? payload.priority > 5 : false;
        },
      });

      // High priority message
      const result1 = await messageBus.send({
        type: "test.message",
        payload: { content: "test", priority: 10 },
        sender: "sender",
      });
      expect("success" in result1 && result1.success).toBe(true);
      expect(handler).toHaveBeenCalledTimes(1);

      // Low priority message
      const result2 = await messageBus.send({
        type: "test.message",
        payload: { content: "test", priority: 3 },
        sender: "sender",
      });
      expect("success" in result2 && result2.success).toBe(false);
      expect(handler).toHaveBeenCalledTimes(1);
    });

    it("should combine multiple filter criteria", async () => {
      const handler = mock(() => ({ success: true }));

      messageBus.subscribe("test.message", handler, {
        source: "plugin:*",
        target: "matrix",
        metadata: { enabled: true },
      });

      // All criteria match
      const result1 = await messageBus.send({
        type: "test.message",
        payload: { content: "test" },
        sender: "plugin:note",
        target: "matrix",
        metadata: { enabled: true },
      });
      expect("success" in result1 && result1.success).toBe(true);
      expect(handler).toHaveBeenCalledTimes(1);

      // Wrong source
      const result2 = await messageBus.send({
        type: "test.message",
        payload: { content: "test" },
        sender: "shell",
        target: "matrix",
        metadata: { enabled: true },
      });
      expect("success" in result2 && result2.success).toBe(false);

      // Wrong target
      const result3 = await messageBus.send({
        type: "test.message",
        payload: { content: "test" },
        sender: "plugin:note",
        target: "cli",
        metadata: { enabled: true },
      });
      expect("success" in result3 && result3.success).toBe(false);

      // Wrong metadata
      const result4 = await messageBus.send({
        type: "test.message",
        payload: { content: "test" },
        sender: "plugin:note",
        target: "matrix",
        metadata: { enabled: false },
      });
      expect("success" in result4 && result4.success).toBe(false);
    });

    it("should count targeted handlers", () => {
      messageBus.subscribe("test.message", mock(), { target: "service1" });
      messageBus.subscribe("test.message", mock(), { target: "service1" });
      messageBus.subscribe("test.message", mock(), { target: "service2" });
      messageBus.subscribe("test.message", mock()); // No filter

      expect(messageBus.getHandlerCount("test.message")).toBe(4);
      expect(
        messageBus.getTargetedHandlerCount("test.message", "service1"),
      ).toBe(2);
      expect(
        messageBus.getTargetedHandlerCount("test.message", "service2"),
      ).toBe(1);
      expect(
        messageBus.getTargetedHandlerCount("test.message", "service3"),
      ).toBe(0);
    });

    it("should handle no filter (broadcast messages)", async () => {
      const handler1 = mock(() => ({ success: true, data: "first" }));
      const handler2 = mock(() => ({ success: true, data: "second" }));
      const handler3 = mock(() => ({ success: true, data: "third" }));

      // All handlers match when no filter is applied
      messageBus.subscribe("test.message", handler1);
      messageBus.subscribe("test.message", handler2);
      messageBus.subscribe("test.message", handler3);

      const result = await messageBus.send({
        type: "test.message",
        payload: { content: "broadcast" },
        sender: "sender",
      });

      // Should get response from first handler
      expect("success" in result && result.success).toBe(true);
      expect("data" in result && result.data).toBe("first");

      // Only first handler is called (stops after getting response)
      expect(handler1).toHaveBeenCalledTimes(1);
      expect(handler2).toHaveBeenCalledTimes(0);
      expect(handler3).toHaveBeenCalledTimes(0);
    });

    it("should call handlers in sequence when they throw", async () => {
      const handler1 = mock(() => {
        throw new Error("Handler 1 error");
      });
      const handler2 = mock(() => ({ success: true, data: "second" }));
      const handler3 = mock(() => ({ success: true, data: "third" }));

      messageBus.subscribe("test.message", handler1);
      messageBus.subscribe("test.message", handler2);
      messageBus.subscribe("test.message", handler3);

      const result = await messageBus.send({
        type: "test.message",
        payload: { content: "test" },
        sender: "sender",
      });

      // Should skip erroring handler and get response from second
      expect("success" in result && result.success).toBe(true);
      expect("data" in result && result.data).toBe("second");

      // First two handlers called
      expect(handler1).toHaveBeenCalledTimes(1);
      expect(handler2).toHaveBeenCalledTimes(1);
      expect(handler3).toHaveBeenCalledTimes(0);
    });

    it("should compile wildcard string filters to RegExp", () => {
      const compiled = compileFilter({ source: "plugin:*" }).source;

      if (!(compiled instanceof RegExp)) {
        throw new Error(`Expected a compiled RegExp, got: ${String(compiled)}`);
      }
      expect(compiled.test("plugin:foo")).toBe(true);
      expect(compiled.test("other:bar")).toBe(false);
    });
  });

  describe("response collection", () => {
    it("collects every matching handler response in registration order", async () => {
      // The first handler finishes last, so a result ordered by completion
      // rather than registration would come back reversed. A gate makes that
      // certain where a 10ms sleep only made it likely.
      const finishFirstHandler = deferred();
      messageBus.subscribe("test.collect", async () => {
        await finishFirstHandler.promise;
        return { success: true, data: "first" };
      });
      messageBus.subscribe("test.collect", () => ({
        success: true,
        data: "second",
      }));

      const collecting = messageBus.collect({
        type: "test.collect",
        payload: {},
        sender: "sender",
      });
      finishFirstHandler.resolve();
      const responses = await collecting;

      expect(responses).toEqual([
        { success: true, data: "first" },
        { success: true, data: "second" },
      ]);
    });

    it("retains throwing and rejecting subscribers alongside successful acknowledgements", async () => {
      const finish = deferred();
      messageBus.subscribe("test.collect.failures", (): never => {
        throw new Error("Synchronous failure");
      });
      messageBus.subscribe("test.collect.failures", async () => {
        await finish.promise;
        return { success: true, data: "acknowledged" };
      });
      messageBus.subscribe(
        "test.collect.failures",
        async (): Promise<never> => {
          throw new Error("Asynchronous failure");
        },
      );
      const collection = messageBus.collect({
        type: "test.collect.failures",
        payload: {},
        sender: "sender",
      });
      finish.resolve();
      expect(await collection).toEqual([
        {
          success: false,
          error:
            "Message handler failed for message type: test.collect.failures",
        },
        { success: true, data: "acknowledged" },
        {
          success: false,
          error:
            "Message handler failed for message type: test.collect.failures",
        },
      ]);
    });

    it("retains invalid subscriber responses as failed acknowledgements", async () => {
      // @ts-expect-error Plugin responses are also checked at runtime.
      messageBus.subscribe("test.collect.invalid", () => ({ invalid: true }));
      messageBus.subscribe("test.collect.invalid", () => ({ success: true }));
      const responses = await messageBus.collect({
        type: "test.collect.invalid",
        payload: {},
        sender: "sender",
      });
      expect(responses).toEqual([
        {
          success: false,
          error:
            "Message handler failed for message type: test.collect.invalid",
        },
        { success: true, data: undefined },
      ]);
    });

    it("returns an empty list when no handlers match", async () => {
      expect(
        await messageBus.collect({
          type: "test.collect.missing",
          payload: {},
          sender: "sender",
        }),
      ).toEqual([]);
    });
  });

  describe("broadcast functionality", () => {
    it("should call ALL handlers for broadcast messages", async () => {
      const handler1 = mock(() => ({ success: true, data: "first" }));
      const handler2 = mock(() => ({ success: true, data: "second" }));
      const handler3 = mock(() => ({ success: true, data: "third" }));

      messageBus.subscribe("test.broadcast", handler1);
      messageBus.subscribe("test.broadcast", handler2);
      messageBus.subscribe("test.broadcast", handler3);

      // Send with broadcast=true
      const result = await messageBus.send({
        type: "test.broadcast",
        payload: { content: "broadcast message" },
        sender: "sender",
        broadcast: true,
      });

      // All handlers should be called
      expect(handler1).toHaveBeenCalledTimes(1);
      expect(handler2).toHaveBeenCalledTimes(1);
      expect(handler3).toHaveBeenCalledTimes(1);

      // Broadcast messages don't return responses
      expect("success" in result && result.success).toBe(false);
    });

    it("should continue broadcast delivery after an invalid response", async () => {
      const invalidHandler = mock(() => ({ invalid: true }));
      const handler2 = mock(() => ({ success: true }));
      const handler3 = mock(() => ({ noop: true }) as const);

      // @ts-expect-error deliberately the wrong response shape: handlers come
      // from plugins, so the bus validates what they return at runtime.
      messageBus.subscribe("test.broadcast", invalidHandler);
      messageBus.subscribe("test.broadcast", handler2);
      messageBus.subscribe("test.broadcast", handler3);

      const result = await messageBus.send({
        type: "test.broadcast",
        payload: { content: "broadcast message" },
        sender: "sender",
        broadcast: true,
      });

      expect(invalidHandler).toHaveBeenCalledTimes(1);
      expect(handler2).toHaveBeenCalledTimes(1);
      expect(handler3).toHaveBeenCalledTimes(1);
      expect("success" in result && result.success).toBe(false);
    });

    it("should await all handlers for broadcast messages before returning", async () => {
      const executionOrder: string[] = [];

      // Gated rather than slow. The claim is that `send` does not resolve
      // until its handlers have, and a gate proves it: the send is still
      // pending while the gate is shut, whatever the machine is doing. Two
      // sleeps of 50ms and 30ms only made that likely.
      const finishHandlers = deferred();
      const handler1 = mock(async () => {
        await finishHandlers.promise;
        executionOrder.push("handler1");
        return { success: true };
      });
      const handler2 = mock(async () => {
        await finishHandlers.promise;
        executionOrder.push("handler2");
        return { success: true };
      });
      const handler3 = mock(() => {
        executionOrder.push("handler3");
        return { success: true };
      });

      messageBus.subscribe("sync:initial:completed", handler1);
      messageBus.subscribe("sync:initial:completed", handler2);
      messageBus.subscribe("sync:initial:completed", handler3);

      // Send with broadcast=true - should await all handlers
      const sending = messageBus.send({
        type: "sync:initial:completed",
        payload: { success: true },
        sender: "directory-sync",
        broadcast: true,
      });

      // Only the ungated handler can have run while the gate is shut.
      await waitUntil(
        () => executionOrder.includes("handler3"),
        "the ungated handler to run",
      );
      expect(executionOrder).toEqual(["handler3"]);

      finishHandlers.resolve();
      await sending;

      // All handlers should have been called AND completed
      expect(executionOrder).toHaveLength(3);
      expect(handler1).toHaveBeenCalledTimes(1);
      expect(handler2).toHaveBeenCalledTimes(1);
      expect(handler3).toHaveBeenCalledTimes(1);
    });

    it("should invoke broadcast handlers concurrently", async () => {
      let inFlight = 0;
      let maxInFlight = 0;
      // Every handler holds at the same gate, so all three are in flight at
      // once the moment delivery is concurrent — and none of them can leave
      // until the test says so. A 20ms sleep only overlapped them if the
      // scheduler cooperated; this makes the overlap the thing being waited
      // for.
      const releaseHandlers = deferred();
      const makeGatedHandler = (): Mock<
        () => Promise<{ readonly noop: true }>
      > =>
        mock(async () => {
          inFlight++;
          maxInFlight = Math.max(maxInFlight, inFlight);
          await releaseHandlers.promise;
          inFlight--;
          return { noop: true } as const;
        });

      messageBus.subscribe("test.broadcast", makeGatedHandler());
      messageBus.subscribe("test.broadcast", makeGatedHandler());
      messageBus.subscribe("test.broadcast", makeGatedHandler());

      const sending = messageBus.send({
        type: "test.broadcast",
        payload: { content: "broadcast message" },
        sender: "sender",
        broadcast: true,
      });

      await waitUntil(() => inFlight === 3, "all three handlers to be running");
      releaseHandlers.resolve();
      await sending;

      // One slow subscriber must not serialize delivery to the others
      expect(maxInFlight).toBe(3);
    });

    it("should stop at first success for non-broadcast messages", async () => {
      const handler1 = mock(() => ({ success: true, data: "first" }));
      const handler2 = mock(() => ({ success: true, data: "second" }));
      const handler3 = mock(() => ({ success: true, data: "third" }));

      messageBus.subscribe("test.normal", handler1);
      messageBus.subscribe("test.normal", handler2);
      messageBus.subscribe("test.normal", handler3);

      // Send with broadcast=false (default)
      const result = await messageBus.send({
        type: "test.normal",
        payload: { content: "normal message" },
        sender: "sender",
      });

      // Only first handler should be called
      expect(handler1).toHaveBeenCalledTimes(1);
      expect(handler2).toHaveBeenCalledTimes(0);
      expect(handler3).toHaveBeenCalledTimes(0);

      // Normal messages return the first handler's response
      expect("success" in result && result.success).toBe(true);
      expect("data" in result && result.data).toBe("first");
    });
  });
});
