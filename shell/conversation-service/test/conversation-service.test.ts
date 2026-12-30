import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach,
  setSystemTime,
  spyOn,
} from "bun:test";
import { guestInterfaceType } from "@brains/contracts/chat";
import { ConversationService } from "../src/conversation-service";
import {
  CONVERSATION_GUEST_MESSAGE_ADDED_CHANNEL,
  CONVERSATION_MESSAGE_ADDED_CHANNEL,
} from "../src/types";
import { createSilentLogger, waitUntil } from "@brains/test-utils";
import type { Logger } from "@brains/utils/logger";
import type { ConversationDB } from "../src/database";
import type {
  ConversationMetadata,
  ConversationReader,
  StartConversationRequest,
} from "../src/types";
import { createTestConversationDatabase } from "./helpers/test-conversation-db";
import type { Client } from "@libsql/client";
import { MessageBus } from "@brains/messaging-service";
import { coerceConversationMetadata } from "../src/metadata";
import { sql, eq } from "drizzle-orm";
import { conversations } from "../src/schema";
import {
  liveGuestConversation,
  expiredGuestConversation,
  conversationSqlNow,
} from "../src/guest-retention";

describe("ConversationService", () => {
  let service: ConversationService;
  let db: ConversationDB;
  let client: Client;
  let logger: Logger;
  let messageBus: MessageBus;
  let cleanup: () => Promise<void>;
  let dbPath: string;

  // Default test metadata
  const testMetadata: ConversationMetadata = {
    channelName: "Test Channel",
    interfaceType: "test",
    channelId: "test-channel",
  };

  beforeEach(async () => {
    // Create test database with migrations
    const testDb = await createTestConversationDatabase();
    db = testDb.db;
    client = testDb.client;
    cleanup = testDb.cleanup;
    dbPath = testDb.dbPath;

    // Create silent logger for tests
    logger = createSilentLogger();

    // Create MessageBus for tests
    messageBus = MessageBus.createFresh(logger);

    // Create service with real database
    service = ConversationService.createFresh(db, logger, messageBus);
  });

  afterEach(async () => {
    // Clean up
    await cleanup();
  });

  describe("guest transcript isolation", () => {
    const guestRequest: StartConversationRequest = {
      sessionId: "visitor-secret-id",
      interfaceType: guestInterfaceType,
      channelId: "visitor-secret-id",
      metadata: {
        ...testMetadata,
        interfaceType: guestInterfaceType,
        guest: {
          visitorId: "10c15c16-919e-4481-8fd4-07f11555a994",
          retention: { idleSeconds: 86400, maxAgeSeconds: 604800 },
        },
      },
    };

    it("retries guest-message transaction acquisition without duplicating the transcript", async () => {
      await client.execute("PRAGMA journal_mode = WAL");
      await service.startConversation(guestRequest);
      const held = await client.transaction("write");
      const reconnect = spyOn(client, "reconnect");
      try {
        const pending = service
          .addMessage({
            conversationId: guestRequest.sessionId,
            role: "user",
            content: "contention test",
          })
          .then(
            () => ({ completed: true }),
            (error: unknown) => ({ error }),
          );
        // The write has met the lock once it reconnects to try again.
        await waitUntil(
          () => reconnect.mock.calls.length > 0,
          "the write to meet the lock",
        );
        await held.commit();
        const outcome = await pending;
        if ("error" in outcome) throw outcome.error;
        expect(outcome.completed).toBe(true);
        expect(await service.countMessages(guestRequest.sessionId)).toBe(1);
        expect(await service.getMessages(guestRequest.sessionId)).toHaveLength(
          1,
        );
      } finally {
        held.close();
        reconnect.mockRestore();
      }
    });

    it("keeps guest transcripts out of broadcasts, summaries and routine logs", async () => {
      const send = spyOn(messageBus, "send");
      const debug = spyOn(logger, "debug");
      await service.startConversation(guestRequest);
      for (let index = 0; index < 6; index++) {
        await service.addMessage({
          conversationId: guestRequest.sessionId,
          role: "user",
          content: "visitor private text",
        });
      }
      expect(await service.countMessages(guestRequest.sessionId)).toBe(6);
      // Only the guest event leaves, carrying where the message is, never
      // what it says.
      const sent = send.mock.calls.map(([message]) => message);
      expect(sent.map((message) => message.type)).toEqual(
        Array(6).fill(CONVERSATION_GUEST_MESSAGE_ADDED_CHANNEL),
      );
      expect(JSON.stringify(sent)).not.toContain("visitor private text");
      expect(sent.map((message) => message.type)).not.toContain(
        CONVERSATION_MESSAGE_ADDED_CHANNEL,
      );
      const tracking = await client.execute("SELECT * FROM summary_tracking");
      expect(tracking.rows).toHaveLength(0);
      await service.updateConversationMetadata({
        conversationId: guestRequest.sessionId,
        metadata: { title: "visitor private title" },
      });
      await service.deleteConversation(guestRequest.sessionId);
      expect(JSON.stringify(debug.mock.calls)).not.toContain("visitor");
    });

    it("tells plugins where a guest message is, so they can read it with conversation access", async () => {
      const send = spyOn(messageBus, "send");
      await service.startConversation(guestRequest);
      await service.addMessage({
        conversationId: guestRequest.sessionId,
        role: "user",
        content: "What do you write about?",
      });
      await service.addMessage({
        conversationId: guestRequest.sessionId,
        role: "assistant",
        content: "Mostly about institutions.",
      });
      const [, reply] = send.mock.calls.map(([message]) => message);
      const [stored] = (
        await service.getMessages(guestRequest.sessionId)
      ).filter((message) => message.role === "assistant");
      expect(reply).toMatchObject({
        type: CONVERSATION_GUEST_MESSAGE_ADDED_CHANNEL,
        broadcast: true,
        payload: {
          conversationId: guestRequest.sessionId,
          messageId: stored?.id,
          role: "assistant",
          position: 2,
        },
      });
      expect(Object.keys(reply?.payload ?? {}).sort()).toEqual([
        "conversationId",
        "messageId",
        "position",
        "role",
      ]);
    });

    it("protects attachments in saved cards and links even outside searchable conversations", async () => {
      await service.startConversation(guestRequest);
      await service.addMessage({
        conversationId: guestRequest.sessionId,
        role: "assistant",
        content: `/api/chat/attachments/document?id=${encodeURIComponent("old-文書")}`,
        metadata: {
          cards: [{ attachment: { source: { entityId: "card-file" } } }],
        },
      });
      expect(await service.mentionsArtifact("old-文書")).toBe(true);
      expect(await service.mentionsArtifact("card-file")).toBe(true);
      expect(await service.mentionsArtifact("other-file")).toBe(false);
    });

    it("excludes guests from general search and enumeration even when explicitly filtered", async () => {
      await service.startConversation(guestRequest);
      await service.addMessage({
        conversationId: guestRequest.sessionId,
        role: "user",
        content: "shared search term",
      });
      await service.startConversation({
        ...guestRequest,
        sessionId: "operator",
        interfaceType: "web-chat",
      });
      await service.addMessage({
        conversationId: "operator",
        role: "user",
        content: "shared search term",
      });
      expect(
        (await service.listConversations()).map((entry) => entry.id),
      ).toEqual(["operator"]);
      expect(
        await service.listConversations({ interfaceType: guestInterfaceType }),
      ).toEqual([]);
      expect(
        (await service.searchConversations("shared search term")).map(
          (entry) => entry.id,
        ),
      ).toEqual(["operator"]);
      expect(
        await service.searchConversations(
          "shared search term",
          guestRequest.sessionId,
        ),
      ).toEqual([]);
      expect(await service.getMessages(guestRequest.sessionId)).toHaveLength(1);
    });

    it("rejects scope changes and authenticated ownership on guest creation", async () => {
      await service.startConversation(guestRequest);
      await expect(
        service.startConversation({
          ...guestRequest,
          interfaceType: "web-chat",
          personId: "owner",
        }),
      ).rejects.toThrow("Conversation scope mismatch");
      await expect(
        service.startConversation({
          ...guestRequest,
          sessionId: "other",
          personId: "owner",
        }),
      ).rejects.toThrow(
        "Guest conversation cannot have an authenticated owner",
      );
      await service.startConversation({
        ...guestRequest,
        sessionId: "operator",
        interfaceType: "web-chat",
      });
      await expect(
        service.startConversation({ ...guestRequest, sessionId: "operator" }),
      ).rejects.toThrow("Conversation scope mismatch");
    });

    it("rejects missing ownership and prevents metadata updates from changing owners", async () => {
      await expect(
        service.startConversation({ ...guestRequest, metadata: testMetadata }),
      ).rejects.toThrow("Guest ownership required");
      await service.startConversation(guestRequest);
      await expect(
        service.updateConversationMetadata({
          conversationId: guestRequest.sessionId,
          metadata: {
            guest: { visitorId: "c92c7734-1d75-408f-8b4a-fc40e7d58679" },
          },
        }),
      ).rejects.toThrow("Guest ownership cannot be changed");
    });

    it("hides expired transcripts, rejects late writes and metadata updates, and still permits deletion", async () => {
      await service.startConversation(guestRequest);
      await service.addMessage({
        conversationId: guestRequest.sessionId,
        role: "user",
        content: "private expired text",
      });
      await client.execute({
        sql: "UPDATE conversations SET started = ?, last_active = ? WHERE id = ?",
        args: [
          "2000-01-01T00:00:00.000Z",
          "2000-01-01T00:00:00.000Z",
          guestRequest.sessionId,
        ],
      });
      expect(await service.getConversation(guestRequest.sessionId)).toBeNull();
      expect(await service.getMessages(guestRequest.sessionId)).toEqual([]);
      expect(
        await service.getMessages(guestRequest.sessionId, {
          range: { start: 1, end: 10 },
        }),
      ).toEqual([]);
      expect(await service.countMessages(guestRequest.sessionId)).toBe(0);
      await expect(
        service.addMessage({
          conversationId: guestRequest.sessionId,
          role: "assistant",
          content: "late private answer",
        }),
      ).rejects.toThrow("Conversation unavailable");
      expect(
        await service.updateConversationMetadata({
          conversationId: guestRequest.sessionId,
          metadata: { title: "late title" },
        }),
      ).toBe(false);
      await expect(service.startConversation(guestRequest)).rejects.toThrow(
        "Guest conversation unavailable",
      );
      expect(await service.deleteConversation(guestRequest.sessionId)).toBe(
        true,
      );
      expect(
        (await client.execute("SELECT * FROM messages")).rows,
      ).toHaveLength(0);
    });

    it("enforces hard expiry despite recent activity, and rejects future-dated activity", async () => {
      await service.startConversation(guestRequest);
      await client.execute({
        sql: "UPDATE conversations SET started = ? WHERE id = ?",
        args: ["2000-01-01T00:00:00.000Z", guestRequest.sessionId],
      });
      expect(await service.getConversation(guestRequest.sessionId)).toBeNull();
      await client.execute({
        sql: "UPDATE conversations SET started = ?, last_active = ? WHERE id = ?",
        args: [
          "2099-01-01T00:00:00.000Z",
          "2099-01-01T00:00:00.000Z",
          guestRequest.sessionId,
        ],
      });
      expect(await service.getConversation(guestRequest.sessionId)).toBeNull();
    });

    it("uses exact idle and hard expiry boundaries within a single SQLite statement", async () => {
      await service.startConversation(guestRequest);
      for (const hard of [false, true]) {
        const past = hard
          ? sql<string>`strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-604800 seconds')`
          : sql<string>`strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-86400 seconds')`;
        const [result] = await db
          .update(conversations)
          .set({ started: past, lastActive: hard ? conversationSqlNow : past })
          .where(eq(conversations.id, guestRequest.sessionId))
          .returning({
            live: liveGuestConversation(),
            expired: expiredGuestConversation(),
          });
        expect(result).toEqual({ live: 0, expired: 1 });
      }
    });

    it("renews activity only with a committed message and never extends the pinned hard lifetime", async () => {
      await service.startConversation(guestRequest);
      await client.execute({
        sql: "UPDATE conversations SET started = strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-90000 seconds'), last_active = strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-82800 seconds') WHERE id = ?",
        args: [guestRequest.sessionId],
      });
      const before = await service.getConversation(guestRequest.sessionId);
      expect(before).not.toBeNull();
      await service.startConversation(guestRequest);
      expect(
        (await service.getConversation(guestRequest.sessionId))?.lastActive,
      ).toBe(before?.lastActive);
      await service.addMessage({
        conversationId: guestRequest.sessionId,
        role: "user",
        content: "new activity",
      });
      const after = await service.getConversation(guestRequest.sessionId);
      expect(after?.started).toBe(before?.started);
      expect(after?.lastActive).not.toBe(before?.lastActive);
      const guest = guestRequest.metadata.guest;
      if (!guest) throw new Error("Expected guest metadata");
      await expect(
        service.startConversation({
          ...guestRequest,
          metadata: {
            ...guestRequest.metadata,
            guest: {
              ...guest,
              retention: { ...guest.retention, maxAgeSeconds: 1209600 },
            },
          },
        }),
      ).rejects.toThrow("Guest ownership cannot be changed");
    });

    it("rolls back message insertion if activity renewal fails and sanitizes SQL failures", async () => {
      await service.startConversation(guestRequest);
      await client.execute(
        "CREATE TRIGGER reject_guest_activity BEFORE UPDATE OF last_active ON conversations BEGIN SELECT RAISE(ABORT, 'PRIVATE storage details'); END",
      );
      await expect(
        service.addMessage({
          conversationId: guestRequest.sessionId,
          role: "assistant",
          content: "PRIVATE answer",
        }),
      ).rejects.toThrow("Guest conversation write unavailable");
      expect(
        (await client.execute("SELECT * FROM messages")).rows,
      ).toHaveLength(0);
    });

    it("does not confuse malformed retention or clock rollback with proven expiry", async () => {
      await service.startConversation(guestRequest);
      await client.execute({
        sql: "UPDATE conversations SET started = ?, last_active = ? WHERE id = ?",
        args: [
          "2099-01-01T00:00:00.000Z",
          "2099-01-01T00:00:00.000Z",
          guestRequest.sessionId,
        ],
      });
      expect(await service.getConversation(guestRequest.sessionId)).toBeNull();
      expect(await service.deleteExpiredGuestConversations()).toBe(0);
      await client.execute({
        sql: "UPDATE conversations SET metadata = ? WHERE id = ?",
        args: ["invalid JSON", guestRequest.sessionId],
      });
      expect(await service.getConversation(guestRequest.sessionId)).toBeNull();
      expect(await service.deleteExpiredGuestConversations()).toBe(0);
      expect(
        (await client.execute("SELECT * FROM conversations")).rows,
      ).toHaveLength(1);
    });

    it("checks expiry in the read/write statement when another connection expires a looked-up conversation", async () => {
      const other = ConversationService.createFreshFromConfig(
        logger,
        messageBus,
        { url: `file:${dbPath}` },
      );
      await other.initialize();
      const original = service.getConversation.bind(service);
      try {
        for (const operation of [
          "write",
          "read",
          "count",
          "metadata",
        ] as const) {
          const id = `expiry-race-${operation}`;
          await service.startConversation({ ...guestRequest, sessionId: id });
          await service.addMessage({
            conversationId: id,
            role: "user",
            content: "private text",
          });
          const lookup = spyOn(service, "getConversation").mockImplementation(
            async (key) => {
              const snapshot = await original(key);
              await other.getDatabaseClient().execute({
                sql: "UPDATE conversations SET started = ?, last_active = ? WHERE id = ?",
                args: [
                  "2000-01-01T00:00:00.000Z",
                  "2000-01-01T00:00:00.000Z",
                  key,
                ],
              });
              return snapshot;
            },
          );
          try {
            if (operation === "write")
              await expect(
                service.addMessage({
                  conversationId: id,
                  role: "assistant",
                  content: "late text",
                }),
              ).rejects.toThrow("Guest conversation write unavailable");
            if (operation === "read")
              expect(await service.getMessages(id)).toEqual([]);
            if (operation === "count")
              expect(await service.countMessages(id)).toBe(0);
            if (operation === "metadata")
              expect(
                await service.updateConversationMetadata({
                  conversationId: id,
                  metadata: { title: "late" },
                }),
              ).toBe(false);
            expect(
              (
                await client.execute({
                  sql: "SELECT * FROM messages WHERE conversation_id = ?",
                  args: [id],
                })
              ).rows,
            ).toHaveLength(1);
          } finally {
            lookup.mockRestore();
          }
        }
      } finally {
        other.close();
      }
    });

    it("cleans expired guest rows in bounded batches with cascading transcript deletion, not operator or live guest data", async () => {
      for (const id of ["expired-a", "expired-b", "live"]) {
        await service.startConversation({ ...guestRequest, sessionId: id });
        await service.addMessage({
          conversationId: id,
          role: "user",
          content: "private text",
        });
      }
      await service.startConversation({
        ...guestRequest,
        sessionId: "operator",
        interfaceType: "web-chat",
      });
      await client.execute(
        "UPDATE conversations SET started = '2000-01-01T00:00:00.000Z', last_active = '2000-01-01T00:00:00.000Z' WHERE id != 'live'",
      );
      expect(await service.deleteExpiredGuestConversations(1)).toBe(1);
      expect(await service.deleteExpiredGuestConversations(1)).toBe(1);
      expect(await service.deleteExpiredGuestConversations(1)).toBe(0);
      expect(await service.getConversation("live")).not.toBeNull();
      expect(await service.getConversation("operator")).not.toBeNull();
      expect(
        (await client.execute("SELECT * FROM messages")).rows,
      ).toHaveLength(1);
    });

    it("prevents a late insert when deletion wins after the existence check", async () => {
      await service.startConversation(guestRequest);
      const other = ConversationService.createFreshFromConfig(
        logger,
        messageBus,
        { url: `file:${dbPath}` },
      );
      await other.initialize();
      const getConversation = service.getConversation.bind(service);
      const lookup = spyOn(service, "getConversation").mockImplementation(
        async (id) => {
          const stale = await getConversation(id);
          await other.deleteConversation(id);
          return stale;
        },
      );
      try {
        await expect(
          service.addMessage({
            conversationId: guestRequest.sessionId,
            role: "assistant",
            content: "late private result",
          }),
        ).rejects.toThrow("Guest conversation write unavailable");
        expect(await service.getMessages(guestRequest.sessionId)).toEqual([]);
        expect(await getConversation(guestRequest.sessionId)).toBeNull();
      } finally {
        lookup.mockRestore();
        other.close();
      }
    });

    it("does not recreate messages after deletion, including from another connection", async () => {
      await service.startConversation(guestRequest);
      await service.addMessage({
        conversationId: guestRequest.sessionId,
        role: "user",
        content: "private text",
      });
      const other = ConversationService.createFreshFromConfig(
        logger,
        messageBus,
        { url: `file:${dbPath}` },
      );
      try {
        await other.initialize();
        await other.deleteConversation(guestRequest.sessionId);
        await expect(
          service.addMessage({
            conversationId: guestRequest.sessionId,
            role: "assistant",
            content: "late result",
          }),
        ).rejects.toThrow("Conversation unavailable");
        expect(
          await service.getConversation(guestRequest.sessionId),
        ).toBeNull();
        expect(await service.getMessages(guestRequest.sessionId)).toEqual([]);
      } finally {
        other.close();
      }
    });
  });

  describe("person ownership migration", () => {
    it("adds a nullable indexed owner without changing channel routing", async () => {
      const columns = await client.execute("PRAGMA table_info(conversations)");
      const indexes = await client.execute("PRAGMA index_list(conversations)");

      expect(
        columns.rows.find((row) => row["name"] === "person_id"),
      ).toMatchObject({ notnull: 0 });
      expect(indexes.rows.map((row) => row["name"])).toContain(
        "idx_conversations_person",
      );
    });
  });

  describe("database readiness", () => {
    it("disables native busy waiting so an in-process lock holder can continue", async () => {
      const owned = ConversationService.createFreshFromConfig(
        logger,
        messageBus,
        { url: `file:${dbPath}` },
      );

      try {
        await owned.initialize();

        const ownedClient = owned.getDatabaseClient();
        const busyTimeout = await ownedClient.execute("PRAGMA busy_timeout");
        expect(busyTimeout.rows[0]?.["timeout"]).toBe(0);
      } finally {
        owned.close();
      }
    });
  });

  describe("fresh owned instances", () => {
    it("opens and closes its database from config independently", async () => {
      const owned = ConversationService.createFreshFromConfig(
        logger,
        messageBus,
        { url: `file:${dbPath}` },
      );

      await owned.startConversation({
        sessionId: "owned-instance",
        interfaceType: "test",
        channelId: "owned-instance",
        metadata: testMetadata,
      });
      owned.close();

      let closeError: unknown;
      try {
        await owned.getConversation("owned-instance");
      } catch (error) {
        closeError = error;
      }
      const errorText =
        String(closeError) +
        (closeError instanceof Error && closeError.cause
          ? String(closeError.cause)
          : "");
      expect(errorText).toContain("CLIENT_CLOSED");
    });
  });

  describe("startConversation", () => {
    it("should create a new conversation using sessionId as conversationId", async () => {
      const sessionId = "test-session-123";
      const interfaceType = "cli";
      const channelId = "test-channel";

      const conversationId = await service.startConversation({
        sessionId: sessionId,
        interfaceType: interfaceType,
        channelId: channelId,
        metadata: testMetadata,
      });

      expect(conversationId).toBe(sessionId);

      // Verify conversation was created in database
      const result = await client.execute({
        sql: "SELECT * FROM conversations WHERE id = ?",
        args: [sessionId],
      });
      expect(result.rows.length).toBe(1);
      expect(result.rows[0]?.["session_id"]).toBe(sessionId);
      expect(result.rows[0]?.["interface_type"]).toBe(interfaceType);
    });

    it("should return existing conversation if already exists (idempotent)", async () => {
      const sessionId = "existing-session-456";
      const interfaceType = "matrix";
      const channelId = "test-channel";

      // Start conversation first time
      await service.startConversation({
        sessionId: sessionId,
        interfaceType: interfaceType,
        channelId: channelId,
        metadata: testMetadata,
      });

      // Start conversation second time
      const conversationId = await service.startConversation({
        sessionId: sessionId,
        interfaceType: interfaceType,
        channelId: channelId,
        metadata: testMetadata,
      });

      expect(conversationId).toBe(sessionId);

      // Verify only one conversation exists
      const result = await client.execute({
        sql: "SELECT COUNT(*) as count FROM conversations WHERE id = ?",
        args: [sessionId],
      });
      expect(result.rows[0]?.["count"]).toBe(1);
    });

    it("should store conversation metadata with channel name", async () => {
      const sessionId = "test-with-metadata";
      const interfaceType = "matrix";
      const channelId = "!room123:matrix.org";
      const metadata: ConversationMetadata = {
        channelName: "Test Room",
        interfaceType,
        channelId,
      };

      await service.startConversation({
        sessionId: sessionId,
        interfaceType: interfaceType,
        channelId: channelId,
        metadata: metadata,
      });

      // Verify metadata was stored correctly
      const result = await client.execute({
        sql: "SELECT metadata FROM conversations WHERE id = ?",
        args: [sessionId],
      });

      const storedMetadata = coerceConversationMetadata(
        result.rows[0]?.["metadata"],
      );
      expect(storedMetadata["channelName"]).toBe("Test Room");
    });

    it("stores an optional person owner without claiming legacy conversations", async () => {
      await service.startConversation({
        sessionId: "owned-web-session",
        interfaceType: "web-chat",
        channelId: "owned-web-session",
        personId: "prsn_owner",
        metadata: testMetadata,
      });
      await service.startConversation({
        sessionId: "legacy-cli-session",
        interfaceType: "cli",
        channelId: "legacy-cli-session",
        metadata: testMetadata,
      });
      await service.startConversation({
        sessionId: "owned-web-session",
        interfaceType: "web-chat",
        channelId: "owned-web-session",
        personId: "prsn_other",
        metadata: testMetadata,
      });

      expect(await service.getConversation("owned-web-session")).toMatchObject({
        personId: "prsn_owner",
        channelId: "owned-web-session",
      });
      expect(await service.getConversation("legacy-cli-session")).toMatchObject(
        {
          personId: null,
        },
      );
    });

    it("should preserve existing metadata when resuming conversation", async () => {
      const sessionId = "existing-with-metadata";
      const interfaceType = "cli";
      const channelId = "cli-channel";
      const metadata: ConversationMetadata = {
        channelName: "CLI Terminal",
        interfaceType,
        channelId,
      };

      // Start conversation first time with metadata
      await service.startConversation({
        sessionId: sessionId,
        interfaceType: interfaceType,
        channelId: channelId,
        metadata: metadata,
      });

      // Resume conversation with different metadata (should not update)
      const differentMetadata: ConversationMetadata = {
        channelName: "Different Name",
        interfaceType,
        channelId,
      };
      await service.startConversation({
        sessionId: sessionId,
        interfaceType: interfaceType,
        channelId: channelId,
        metadata: differentMetadata,
      });

      // Verify original metadata is preserved
      const result = await client.execute({
        sql: "SELECT metadata FROM conversations WHERE id = ?",
        args: [sessionId],
      });

      const storedMetadata = coerceConversationMetadata(
        result.rows[0]?.["metadata"],
      );
      expect(storedMetadata["channelName"]).toBe("CLI Terminal");
    });
  });

  describe("addMessage", () => {
    it("should add a message to the conversation", async () => {
      const conversationId = "conv-123";
      const role = "user";
      const content = "Test message";
      const metadata = { key: "value" };

      // First create a conversation
      await service.startConversation({
        sessionId: conversationId,
        interfaceType: "cli",
        channelId: "test-channel",
        metadata: testMetadata,
      });

      // Add message
      await service.addMessage({
        conversationId: conversationId,
        role: role,
        content: content,
        metadata: metadata,
      });

      // Verify message was added
      const result = await client.execute({
        sql: "SELECT * FROM messages WHERE conversation_id = ?",
        args: [conversationId],
      });
      expect(result.rows.length).toBe(1);
      expect(result.rows[0]?.["role"]).toBe(role);
      expect(result.rows[0]?.["content"]).toBe(content);
    });
  });

  describe("getMessages", () => {
    it("should retrieve messages in chronological order", async () => {
      const conversationId = "conv-123";

      // Create conversation
      await service.startConversation({
        sessionId: conversationId,
        interfaceType: "cli",
        channelId: "test-channel",
        metadata: testMetadata,
      });

      // Add messages
      await service.addMessage({
        conversationId: conversationId,
        role: "user",
        content: "First message",
      });
      await service.addMessage({
        conversationId: conversationId,
        role: "assistant",
        content: "Second message",
      });
      await service.addMessage({
        conversationId: conversationId,
        role: "user",
        content: "Third message",
      });

      const result = await service.getMessages(conversationId);

      expect(result).toHaveLength(3);
      expect(result[0]?.content).toBe("First message");
      expect(result[1]?.content).toBe("Second message");
      expect(result[2]?.content).toBe("Third message");
    });

    describe("messages that share a timestamp", () => {
      const contents = ["First message", "Second message", "Third message"];

      beforeEach(async () => {
        // Messages added within one millisecond share their timestamp.
        setSystemTime(new Date("2026-11-02T12:00:00.000Z"));
        await service.startConversation({
          sessionId: "conv-same-instant",
          interfaceType: "cli",
          channelId: "test-channel",
          metadata: testMetadata,
        });
        for (const [index, content] of contents.entries()) {
          await service.addMessage({
            conversationId: "conv-same-instant",
            role: index % 2 === 0 ? "user" : "assistant",
            content,
          });
        }
      });

      afterEach(() => {
        setSystemTime();
      });

      it("returns the most recent ones in the order they were added", async () => {
        const result = await service.getMessages("conv-same-instant");

        expect(result.map((message) => message.content)).toEqual(contents);
      });

      it("returns a range in the order they were added", async () => {
        const result = await service.getMessages("conv-same-instant", {
          range: { start: 2, end: 3 },
        });

        expect(result.map((message) => message.content)).toEqual(
          contents.slice(1),
        );
      });
    });

    it("should limit the number of messages retrieved", async () => {
      const conversationId = "conv-123";
      const limit = 2;

      // Create conversation
      await service.startConversation({
        sessionId: conversationId,
        interfaceType: "cli",
        channelId: "test-channel",
        metadata: testMetadata,
      });

      // Add more messages than limit
      await service.addMessage({
        conversationId: conversationId,
        role: "user",
        content: "Message 1",
      });
      await service.addMessage({
        conversationId: conversationId,
        role: "assistant",
        content: "Message 2",
      });
      await service.addMessage({
        conversationId: conversationId,
        role: "user",
        content: "Message 3",
      });

      const result = await service.getMessages(conversationId, { limit });

      expect(result).toHaveLength(limit);
      // Should get the most recent messages
      expect(result[0]?.content).toBe("Message 2");
      expect(result[1]?.content).toBe("Message 3");
    });
  });

  describe("getConversation", () => {
    it("should retrieve conversation details", async () => {
      const conversationId = "conv-123";
      const interfaceType = "cli";

      await service.startConversation({
        sessionId: conversationId,
        interfaceType: interfaceType,
        channelId: "test-channel",
        metadata: testMetadata,
      });

      const result = await service.getConversation(conversationId);

      expect(result).toBeDefined();
      expect(result?.id).toBe(conversationId);
      expect(result?.sessionId).toBe(conversationId);
      expect(result?.interfaceType).toBe(interfaceType);
    });

    it("should return null if conversation not found", async () => {
      const result = await service.getConversation("non-existent");

      expect(result).toBeNull();
    });
  });

  describe("listConversations", () => {
    it("lists for a reader what is theirs and what was shared with them", async () => {
      const chats: [string, string | undefined, unknown][] = [
        ["mine", "prsn_ada", undefined],
        ["private", "prsn_bob", undefined],
        ["team", "prsn_bob", { kind: "team" }],
        ["group", "prsn_bob", { kind: "group", groupId: "grp_board" }],
        ["people", "prsn_bob", { kind: "people", personIds: ["prsn_ada"] }],
        ["others", "prsn_bob", { kind: "people", personIds: ["prsn_cy"] }],
        ["ended", "prsn_bob", null],
        ["nobodys", undefined, undefined],
      ];
      for (const [id, personId, sharedWith] of chats) {
        await service.startConversation({
          sessionId: id,
          interfaceType: "web-chat",
          channelId: id,
          ...(personId && { personId }),
          metadata: testMetadata,
        });
        if (sharedWith !== undefined)
          await service.updateConversationMetadata({
            conversationId: id,
            metadata: { sharedWith },
          });
      }
      const listed = async (reader: ConversationReader): Promise<string[]> =>
        (await service.listConversations({ reader }))
          .map(({ id }) => id)
          .sort();
      expect(
        await listed({ personId: "prsn_ada", groupIds: [], unowned: false }),
      ).toEqual(["mine", "people", "team"]);
      expect(
        await listed({
          personId: "prsn_ada",
          groupIds: ["grp_other", "grp_board"],
          unowned: true,
        }),
      ).toEqual(["group", "mine", "nobodys", "people", "team"]);
      expect(await listed({ groupIds: [], unowned: true })).toEqual([
        "nobodys",
        "team",
      ]);
    });

    it("filters archive state and literal search before paging without crossing person or interface boundaries", async () => {
      for (const [id, personId, interfaceType, archived] of [
        ["a", "owner", "web-chat", false],
        ["b", "owner", "web-chat", false],
        ["c", "owner", "web-chat", true],
        ["d", "other", "web-chat", true],
        ["e", "owner", "cli", true],
      ] as const) {
        await service.startConversation({
          sessionId: id,
          interfaceType,
          channelId: id,
          personId,
          metadata: testMetadata,
        });
        await service.updateConversationMetadata({
          conversationId: id,
          metadata: {
            title: id === "b" ? "100% Review" : "Other",
            ...(archived ? { archivedAt: "2026-09-11T00:00:00Z" } : {}),
          },
        });
        await service.addMessage({
          conversationId: id,
          role: "user",
          content: id === "b" ? "Plain text" : "Discuss 100% completion",
          metadata: {},
        });
      }
      await client.execute(
        "UPDATE conversations SET last_active = '2026-09-11T00:00:00Z'",
      );
      const scope = {
        interfaceType: "web-chat",
        personId: "owner",
        query: "100%",
      };
      expect(
        (
          await service.listConversations({
            ...scope,
            archived: true,
            limit: 1,
          })
        ).map((c) => c.id),
      ).toEqual(["c"]);
      expect(
        (
          await service.listConversations({
            ...scope,
            archived: false,
            limit: 1,
          })
        ).map((c) => c.id),
      ).toEqual(["b"]);
      expect(
        (
          await service.listConversations({
            ...scope,
            archived: false,
            limit: 1,
            offset: 1,
          })
        ).map((c) => c.id),
      ).toEqual(["a"]);
      expect(
        await service.listConversations({ ...scope, query: "100_" }),
      ).toHaveLength(0);
      expect(
        (
          await service.listConversations({
            ...scope,
            query: "review",
            archived: false,
          })
        ).map((c) => c.id),
      ).toEqual(["b"]);
    });

    it("should list conversations newest active first with limit", async () => {
      await service.startConversation({
        sessionId: "conv-list-1",
        interfaceType: "cli",
        channelId: "channel-1",
        metadata: testMetadata,
      });
      await service.startConversation({
        sessionId: "conv-list-2",
        interfaceType: "cli",
        channelId: "channel-2",
        metadata: testMetadata,
      });

      const result = await service.listConversations({ limit: 1 });

      expect(result).toHaveLength(1);
      expect(result[0]?.id).toBe("conv-list-2");
    });

    it("should filter conversations by updatedAfter", async () => {
      await service.startConversation({
        sessionId: "conv-list-filter",
        interfaceType: "cli",
        channelId: "channel",
        metadata: testMetadata,
      });

      const future = new Date(Date.now() + 60_000).toISOString();
      const result = await service.listConversations({ updatedAfter: future });

      expect(result).toHaveLength(0);
    });

    it("should filter conversations by their person owner", async () => {
      await service.startConversation({
        sessionId: "person-one-session",
        interfaceType: "web-chat",
        channelId: "person-one-channel",
        personId: "prsn_one",
        metadata: testMetadata,
      });
      await service.startConversation({
        sessionId: "person-two-session",
        interfaceType: "web-chat",
        channelId: "person-two-channel",
        personId: "prsn_two",
        metadata: testMetadata,
      });
      await service.startConversation({
        sessionId: "unowned-session",
        interfaceType: "cli",
        channelId: "unowned-channel",
        metadata: testMetadata,
      });

      const result = await service.listConversations({
        interfaceType: "web-chat",
        personId: "prsn_one",
      });

      expect(result.map((conversation) => conversation.id)).toEqual([
        "person-one-session",
      ]);
    });

    it("should filter conversations by interface, session, and channel", async () => {
      await service.startConversation({
        sessionId: "web-session",
        interfaceType: "web-chat",
        channelId: "web-channel",
        metadata: testMetadata,
      });
      await service.startConversation({
        sessionId: "discord-session",
        interfaceType: "discord",
        channelId: "discord-channel",
        metadata: testMetadata,
      });

      const result = await service.listConversations({
        interfaceType: "web-chat",
        sessionId: "web-session",
        channelId: "web-channel",
      });

      expect(result).toHaveLength(1);
      expect(result[0]?.id).toBe("web-session");
    });
  });

  describe("updateConversationMetadata", () => {
    it("should merge conversation metadata without removing existing fields", async () => {
      const conversationId = "conv-rename";
      await service.startConversation({
        sessionId: conversationId,
        interfaceType: "web-chat",
        channelId: "web-channel",
        metadata: {
          channelName: "Web Chat",
          interfaceType: "web-chat",
          channelId: "web-channel",
        },
      });

      const updated = await service.updateConversationMetadata({
        conversationId,
        metadata: { title: "Renamed thread" },
      });

      const conversation = await service.getConversation(conversationId);
      const metadata = JSON.parse(conversation?.metadata ?? "{}");

      expect(updated).toBe(true);
      expect(metadata).toEqual({
        channelName: "Web Chat",
        interfaceType: "web-chat",
        channelId: "web-channel",
        title: "Renamed thread",
      });
    });

    it("keeps independent metadata edits when a rename and archive overlap a sharing change", async () => {
      const conversationId = "conv-parallel";
      await service.startConversation({
        sessionId: conversationId,
        interfaceType: "web-chat",
        channelId: "web-channel",
        personId: "prsn_owner",
        metadata: testMetadata,
      });
      await service.updateConversationMetadata({
        conversationId,
        metadata: { sharedWith: { kind: "team" } },
      });
      const edits = [
        { sharedWith: null },
        { title: "Renamed thread", titleTyped: true },
        { archivedAt: "2026-12-20T12:00:00.000Z" },
      ];
      const results = await Promise.all(
        edits.map((metadata) =>
          service.updateConversationMetadata({ conversationId, metadata }),
        ),
      );
      expect(results).toEqual([true, true, true]);
      const saved = await service.getConversation(conversationId);
      expect(coerceConversationMetadata(saved?.metadata)).toEqual({
        ...testMetadata,
        sharedWith: null,
        title: "Renamed thread",
        titleTyped: true,
        archivedAt: "2026-12-20T12:00:00.000Z",
      });
    });

    it("does not carry a pending metadata edit over a change of owner", async () => {
      const conversationId = "conv-replaced";
      await service.startConversation({
        sessionId: conversationId,
        interfaceType: "web-chat",
        channelId: "web-channel",
        personId: "prsn_owner",
        metadata: testMetadata,
      });
      const original = await service.getConversation(conversationId);
      await db
        .update(conversations)
        .set({ personId: "prsn_other" })
        .where(eq(conversations.id, conversationId));
      const lookup = spyOn(service, "getConversation").mockResolvedValueOnce(
        original,
      );
      try {
        expect(
          await service.updateConversationMetadata({
            conversationId,
            metadata: { title: "Late rename" },
          }),
        ).toBe(false);
      } finally {
        lookup.mockRestore();
      }
      const saved = await service.getConversation(conversationId);
      expect(coerceConversationMetadata(saved?.metadata)).toEqual({
        ...testMetadata,
      });
    });

    it("reports repeated conflicts without overwriting the newer metadata", async () => {
      const conversationId = "conv-busy";
      await service.startConversation({
        sessionId: conversationId,
        interfaceType: "web-chat",
        channelId: "web-channel",
        metadata: testMetadata,
      });
      const stale = await service.getConversation(conversationId);
      await service.updateConversationMetadata({
        conversationId,
        metadata: { title: "Latest" },
      });
      const lookup = spyOn(service, "getConversation").mockResolvedValue(stale);
      try {
        expect(
          await service.updateConversationMetadata({
            conversationId,
            metadata: { title: "Late rename" },
          }),
        ).toBe(false);
        expect(lookup).toHaveBeenCalledTimes(3);
      } finally {
        lookup.mockRestore();
      }
      const saved = await service.getConversation(conversationId);
      expect(coerceConversationMetadata(saved?.metadata)["title"]).toBe(
        "Latest",
      );
    });

    it("should report false when updating metadata for a missing conversation", async () => {
      const updated = await service.updateConversationMetadata({
        conversationId: "missing-conversation",
        metadata: { title: "Missing" },
      });

      expect(updated).toBe(false);
    });
  });

  describe("deleteConversation", () => {
    it("keeps no summary tracking of a conversation", async () => {
      await service.startConversation({
        sessionId: "conv-untracked",
        interfaceType: "web-chat",
        channelId: "web-channel",
        metadata: testMetadata,
      });
      await service.addMessage({
        conversationId: "conv-untracked",
        role: "user",
        content: "Nothing reads that table",
      });

      const tracking = await client.execute("SELECT * FROM summary_tracking");
      expect(tracking.rows).toHaveLength(0);
    });

    it("should delete a conversation and cascade related rows", async () => {
      const conversationId = "conv-delete";
      await service.startConversation({
        sessionId: conversationId,
        interfaceType: "web-chat",
        channelId: "web-channel",
        metadata: testMetadata,
      });
      await service.addMessage({
        conversationId,
        role: "user",
        content: "Delete this thread",
      });
      // As a conversation of before still has one.
      await client.execute({
        sql: "INSERT INTO summary_tracking (conversation_id, updated) VALUES (?, ?)",
        args: [conversationId, "2026-01-01T00:00:00.000Z"],
      });

      const deleted = await service.deleteConversation(conversationId);

      expect(deleted).toBe(true);
      expect(await service.getConversation(conversationId)).toBeNull();
      expect(await service.getMessages(conversationId)).toEqual([]);
      expect(await service.countMessages(conversationId)).toBe(0);

      const tracking = await client.execute({
        sql: "SELECT * FROM summary_tracking WHERE conversation_id = ?",
        args: [conversationId],
      });
      expect(tracking.rows).toHaveLength(0);
    });

    it("should report false when deleting a missing conversation", async () => {
      const deleted = await service.deleteConversation("missing-conversation");

      expect(deleted).toBe(false);
    });
  });

  describe("getMessages with range", () => {
    it("should retrieve messages in specified range", async () => {
      const conversationId = "conv-range";

      // Create conversation and add messages
      await service.startConversation({
        sessionId: conversationId,
        interfaceType: "cli",
        channelId: "test-channel",
        metadata: testMetadata,
      });
      await service.addMessage({
        conversationId: conversationId,
        role: "user",
        content: "Message 1",
      });
      await service.addMessage({
        conversationId: conversationId,
        role: "assistant",
        content: "Message 2",
      });
      await service.addMessage({
        conversationId: conversationId,
        role: "user",
        content: "Message 3",
      });
      await service.addMessage({
        conversationId: conversationId,
        role: "assistant",
        content: "Message 4",
      });
      await service.addMessage({
        conversationId: conversationId,
        role: "user",
        content: "Message 5",
      });

      // Get messages 2-4 (1-based indexing)
      const result = await service.getMessages(conversationId, {
        range: { start: 2, end: 4 },
      });

      expect(result).toHaveLength(3);
      expect(result[0]?.content).toBe("Message 2");
      expect(result[1]?.content).toBe("Message 3");
      expect(result[2]?.content).toBe("Message 4");
    });

    it("should handle range at beginning of conversation", async () => {
      const conversationId = "conv-range-start";

      await service.startConversation({
        sessionId: conversationId,
        interfaceType: "cli",
        channelId: "test-channel",
        metadata: testMetadata,
      });
      await service.addMessage({
        conversationId: conversationId,
        role: "user",
        content: "Message 1",
      });
      await service.addMessage({
        conversationId: conversationId,
        role: "assistant",
        content: "Message 2",
      });
      await service.addMessage({
        conversationId: conversationId,
        role: "user",
        content: "Message 3",
      });

      // Get messages 1-2
      const result = await service.getMessages(conversationId, {
        range: { start: 1, end: 2 },
      });

      expect(result).toHaveLength(2);
      expect(result[0]?.content).toBe("Message 1");
      expect(result[1]?.content).toBe("Message 2");
    });

    it("should handle range at end of conversation", async () => {
      const conversationId = "conv-range-end";

      await service.startConversation({
        sessionId: conversationId,
        interfaceType: "cli",
        channelId: "test-channel",
        metadata: testMetadata,
      });
      await service.addMessage({
        conversationId: conversationId,
        role: "user",
        content: "Message 1",
      });
      await service.addMessage({
        conversationId: conversationId,
        role: "assistant",
        content: "Message 2",
      });
      await service.addMessage({
        conversationId: conversationId,
        role: "user",
        content: "Message 3",
      });

      // Get messages 2-3
      const result = await service.getMessages(conversationId, {
        range: { start: 2, end: 3 },
      });

      expect(result).toHaveLength(2);
      expect(result[0]?.content).toBe("Message 2");
      expect(result[1]?.content).toBe("Message 3");
    });

    it("should handle single message range", async () => {
      const conversationId = "conv-single";

      await service.startConversation({
        sessionId: conversationId,
        interfaceType: "cli",
        channelId: "test-channel",
        metadata: testMetadata,
      });
      await service.addMessage({
        conversationId: conversationId,
        role: "user",
        content: "Message 1",
      });
      await service.addMessage({
        conversationId: conversationId,
        role: "assistant",
        content: "Message 2",
      });
      await service.addMessage({
        conversationId: conversationId,
        role: "user",
        content: "Message 3",
      });

      // Get only message 2
      const result = await service.getMessages(conversationId, {
        range: { start: 2, end: 2 },
      });

      expect(result).toHaveLength(1);
      expect(result[0]?.content).toBe("Message 2");
    });
  });

  describe("searchConversations", () => {
    it("should search conversations by content", async () => {
      // Create conversation with searchable content
      await service.startConversation({
        sessionId: "conv-1",
        interfaceType: "cli",
        channelId: "channel-1",
        metadata: testMetadata,
      });
      await service.addMessage({
        conversationId: "conv-1",
        role: "user",
        content: "This is a test message",
      });

      // Create another conversation without the search term
      await service.startConversation({
        sessionId: "conv-2",
        interfaceType: "cli",
        channelId: "channel-2",
        metadata: testMetadata,
      });
      await service.addMessage({
        conversationId: "conv-2",
        role: "user",
        content: "Different content",
      });

      const result = await service.searchConversations("test");

      expect(result).toHaveLength(1);
      expect(result[0]?.id).toBe("conv-1");
    });
  });

  describe("reading a range of messages", () => {
    it("should calculate correct window ranges for small conversations", async () => {
      // Create a service that can access private methods for testing
      const testService = ConversationService.createFresh(
        db,
        logger,
        messageBus,
      );

      const conversationId = "test-window";
      await testService.startConversation({
        sessionId: conversationId,
        interfaceType: "cli",
        channelId: "test",
        metadata: testMetadata,
      });

      // Add some messages
      await testService.addMessage({
        conversationId: conversationId,
        role: "user",
        content: "Message 1",
      });
      await testService.addMessage({
        conversationId: conversationId,
        role: "assistant",
        content: "Message 2",
      });
      await testService.addMessage({
        conversationId: conversationId,
        role: "user",
        content: "Message 3",
      });

      const window1to2 = await testService.getMessages(conversationId, {
        range: { start: 1, end: 2 },
      });
      expect(window1to2).toHaveLength(2);
      expect(window1to2[0]?.content).toBe("Message 1");
      expect(window1to2[1]?.content).toBe("Message 2");

      const window1to3 = await testService.getMessages(conversationId, {
        range: { start: 1, end: 3 },
      });
      expect(window1to3).toHaveLength(3);
      expect(window1to3[2]?.content).toBe("Message 3");
    });

    it("should handle window ranges larger than available messages", async () => {
      const testService = ConversationService.createFresh(
        db,
        logger,
        messageBus,
      );

      const conversationId = "test-large-window";
      await testService.startConversation({
        sessionId: conversationId,
        interfaceType: "cli",
        channelId: "test",
        metadata: testMetadata,
      });

      // Add only 3 messages
      await testService.addMessage({
        conversationId: conversationId,
        role: "user",
        content: "Message 1",
      });
      await testService.addMessage({
        conversationId: conversationId,
        role: "assistant",
        content: "Message 2",
      });
      await testService.addMessage({
        conversationId: conversationId,
        role: "user",
        content: "Message 3",
      });

      // Request window larger than available messages
      const largeWindow = await testService.getMessages(conversationId, {
        range: { start: 1, end: 20 },
      });

      // Should return only available messages
      expect(largeWindow).toHaveLength(3);
      expect(largeWindow[0]?.content).toBe("Message 1");
      expect(largeWindow[2]?.content).toBe("Message 3");
    });
  });
});
