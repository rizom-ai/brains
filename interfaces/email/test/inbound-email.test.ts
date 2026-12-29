import { describe, expect, it } from "bun:test";
import { EventEmitter } from "node:events";
import {
  authPrincipalResolveContract,
  authPrincipalResolveRequestSchema,
  createExternalActorId,
  inboundEmailContract,
  type BusResult,
} from "@brains/contracts";
import { createPluginHarness } from "@brains/plugins/test";
import { createEmailPlugin } from "./email-plugin";
import { createMockLogger, waitUntil } from "@brains/test-utils";
import { deferred } from "@brains/utils/deferred";

import {
  createInboundEmailSourceRef,
  inboundEmailSchema,
  type EmailImapConfig,
  type InboundEmail,
  type InboundEmailClient,
  type InboundEmailSourceMessage,
} from "../src";
import {
  inboundEmailCursorSchema,
  type InboundEmailMailboxStatus,
} from "../src/inbound-email";
import { z } from "@brains/utils/zod";
import { INBOUND_EMAIL_HELD_THRESHOLD_MS } from "../src/email-interface";
import {
  connectImapWithIpv4TlsFallback,
  InboundEmailHold,
  intakeInboundEmail,
  parseInboundEmail,
  preventUnhandledImapErrors,
} from "../src/inbound-email";

const imapConfig: EmailImapConfig = {
  host: "imap.example.com",
  port: 993,
  user: "inbox-user",
  password: "inbox-password",
  mailbox: "INBOX",
  pollMode: "idle",
  pollIntervalMs: 60_000,
};

const mailboxReceivedAt = new Date("2026-04-15T09:00:00.000Z");

describe("IMAP transport safeguards", () => {
  it("keeps socket errors between interval polls from crashing the process", () => {
    const client = new EventEmitter();
    preventUnhandledImapErrors(client);

    expect(() =>
      client.emit(
        "error",
        Object.assign(new Error("Socket timeout"), {
          code: "ETIMEOUT",
        }),
      ),
    ).not.toThrow();
  });

  it("retries a hostname over IPv4 after Bun loses IPv6 certificate names", async () => {
    const families: Array<4 | undefined> = [];
    const result = await connectImapWithIpv4TlsFallback(
      "imap.example.com",
      async (family) => {
        families.push(family);
        if (family === undefined) {
          throw Object.assign(new Error("certificate names unavailable"), {
            code: "ERR_TLS_CERT_ALTNAME_INVALID",
          });
        }
        return "connected";
      },
    );

    expect(result).toBe("connected");
    expect(families).toEqual([undefined, 4]);
  });

  it("does not weaken hostname validation for other failures or IP hosts", async () => {
    const certificateError = Object.assign(new Error("certificate mismatch"), {
      code: "ERR_TLS_CERT_ALTNAME_INVALID",
    });
    const connectionError = Object.assign(new Error("connection refused"), {
      code: "ECONNREFUSED",
    });

    await expect(
      connectImapWithIpv4TlsFallback("imap.example.com", async () => {
        throw connectionError;
      }),
    ).rejects.toBe(connectionError);
    await expect(
      connectImapWithIpv4TlsFallback("192.0.2.1", async () => {
        throw certificateError;
      }),
    ).rejects.toBe(certificateError);
  });
});

async function fixtureMessage(
  uid: number,
  fixture: string,
  threadId?: string,
): Promise<InboundEmailSourceMessage> {
  const source = new Uint8Array(
    await Bun.file(
      new URL(`fixtures/${fixture}`, import.meta.url),
    ).arrayBuffer(),
  );
  return {
    uid,
    source,
    receivedAt: mailboxReceivedAt,
    ...(threadId ? { threadId } : {}),
  };
}

function expectLoggerNotToContain(
  logger: ReturnType<typeof createMockLogger>,
  secret: string,
): void {
  const containsSecret = {
    asymmetricMatch(value: unknown): boolean {
      try {
        return JSON.stringify(value).includes(secret);
      } catch {
        return false;
      }
    },
  };
  for (const logMethod of [
    logger.debug,
    logger.info,
    logger.warn,
    logger.error,
  ]) {
    expect(logMethod).not.toHaveBeenCalledWith(containsSecret);
    expect(logMethod).not.toHaveBeenCalledWith(
      containsSecret,
      expect.anything(),
    );
    expect(logMethod).not.toHaveBeenCalledWith(
      expect.anything(),
      containsSecret,
    );
  }
}

async function waitForAbort(signal: AbortSignal): Promise<void> {
  await new Promise<void>((resolve) => {
    if (signal.aborted) {
      resolve();
      return;
    }
    signal.addEventListener("abort", () => resolve(), { once: true });
  });
}

/**
 * A mailbox that hands out the given messages. `uidNext` is what selecting it
 * reports; the default, 1, is a mailbox that was empty when selected, so every
 * message counts as mail that arrived afterwards.
 */
function createFakeClient(
  messages: InboundEmailSourceMessage[],
  requestedUids: number[],
  uidValidity = "1",
  uidNext = 1,
): InboundEmailClient {
  return {
    connect: async (): Promise<void> => {},
    selectMailbox: async (
      _mailbox: string,
    ): Promise<InboundEmailMailboxStatus> => ({ uidValidity, uidNext }),
    findFirstUidSince: async (since: Date): Promise<number | undefined> =>
      messages
        .filter((message) => message.receivedAt >= since)
        .map((message) => message.uid)
        .reduce<number | undefined>(
          (first, uid) => (first === undefined || uid < first ? uid : first),
          undefined,
        ),
    fetchMessages: async function* (
      afterUid: number,
    ): AsyncGenerator<InboundEmailSourceMessage, void, unknown> {
      requestedUids.push(afterUid);
      for (const message of messages) {
        if (message.uid >= afterUid) yield message;
      }
    },
    fetchMessage: async (
      uid: number,
      _maxBytes: number,
      signal: AbortSignal,
    ): Promise<InboundEmailSourceMessage | undefined> => {
      if (signal.aborted) throw signal.reason;
      return messages.find((message) => message.uid === uid);
    },
    waitForChanges: waitForAbort,
    disconnect: async (): Promise<void> => {},
  };
}

describe("inbound email intake", () => {
  it("creates stable opaque references scoped to mailbox generation and UID", () => {
    const selection = { mailbox: "INBOX", uidValidity: "42" };
    const sourceRef = createInboundEmailSourceRef(selection, 7);

    expect(createInboundEmailSourceRef(selection, 7)).toBe(sourceRef);
    expect(createInboundEmailSourceRef(selection, 8)).not.toBe(sourceRef);
    expect(
      createInboundEmailSourceRef({ ...selection, uidValidity: "43" }, 7),
    ).not.toBe(sourceRef);
    expect(
      createInboundEmailSourceRef({ ...selection, mailbox: "Archive" }, 7),
    ).not.toBe(sourceRef);
    expect(sourceRef).toMatch(/^imap:[a-f0-9]{64}$/);
    expect(sourceRef).not.toContain(selection.mailbox);
  });

  it("records the private source locator before inbound publication", async () => {
    const message = await fixtureMessage(7, "plain.eml");
    const harness = createPluginHarness();
    const cursor = harness
      .getMockShell()
      .getRuntimeState()
      .scoped({
        namespace: "email.inbound.locator-order-test",
        schema: z.strictObject({
          mailbox: z.string(),
          uidValidity: z.string(),
          lastUid: z.number().int().nonnegative(),
        }),
      });
    let recorded = false;
    const expectedRef = createInboundEmailSourceRef(
      { mailbox: "INBOX", uidValidity: "42" },
      7,
    );

    await intakeInboundEmail(
      createFakeClient([message], [], "42"),
      { mailbox: "INBOX", uidValidity: "42", uidNext: 1 },
      {
        cursor,
        recordSourceLocator: async (sourceRef, selection, uid) => {
          expect({ sourceRef, selection, uid }).toEqual({
            sourceRef: expectedRef,
            selection: { mailbox: "INBOX", uidValidity: "42" },
            uid: 7,
          });
          recorded = true;
        },
        publish: async () => {
          expect(recorded).toBe(true);
          return {
            status: "failed",
            error: { code: "handler_failed", message: "The operation failed" },
          };
        },
        logger: createMockLogger(),
      },
    );

    expect(recorded).toBe(true);
    expect((await cursor.get("cursor"))?.lastUid).toBe(0);
  });

  it("parses plain, HTML, multipart, and missing Message-ID fixtures", async () => {
    const plain = await parseInboundEmail(
      await fixtureMessage(1, "plain.eml"),
      "imap:fixture-1",
    );
    const html = await parseInboundEmail(
      await fixtureMessage(2, "html.eml"),
      "imap:fixture-2",
    );
    const multipart = await parseInboundEmail(
      await fixtureMessage(3, "multipart.eml", "thread-3"),
      "imap:fixture-3",
    );
    const missingId = await parseInboundEmail(
      await fixtureMessage(4, "missing-message-id.eml"),
      "imap:fixture-4",
    );

    expect(inboundEmailSchema.parse(plain)).toEqual(plain);
    expect(plain).toMatchObject({
      messageId: "<plain-1@example.com>",
      sourceRef: "imap:fixture-1",
      from: { name: "Alice Example", address: "alice@example.com" },
      to: [{ name: "Work Inbox", address: "work@example.com" }],
      subject: "Plain inquiry",
      receivedAt: mailboxReceivedAt.toISOString(),
      headers: { autoSubmitted: "no" },
    });
    expect(plain.text).toContain("Hello from the plain text fixture.");

    expect(html.html).toContain("<strong>HTML</strong>");
    expect(html.text).toContain("Hello from HTML.");
    expect(html.headers).toEqual({
      listUnsubscribe: "<mailto:unsubscribe@example.net>",
      listId: "Platform updates <updates.example.net>",
      precedence: "bulk",
      autoResponseSuppress: "All",
    });

    expect(multipart).toMatchObject({
      messageId: "<multipart-3@example.org>",
      threadId: "thread-3",
      to: [
        { name: "Work Inbox", address: "work@example.com" },
        { name: "Archive", address: "archive@example.com" },
      ],
    });
    expect(multipart.text).toContain("Multipart plain body.");
    expect(multipart.html).toContain("Multipart <strong>HTML</strong> body.");

    expect(missingId.messageId).toMatch(
      /^<synthetic-[a-f0-9]{64}@brains\.local>$/,
    );
  });

  it("advances the UID cursor only after acknowledgement and replays a stable messageId", async () => {
    const messages = [
      await fixtureMessage(1, "plain.eml"),
      await fixtureMessage(2, "missing-message-id.eml"),
    ];
    const requestedUids: number[] = [];
    const logger = createMockLogger();
    const harness = createPluginHarness({ logger });
    await harness.installPlugin(
      createEmailPlugin(
        { imap: imapConfig },
        {
          imapClientFactory: (): InboundEmailClient =>
            createFakeClient(messages, requestedUids),
        },
      ),
    );
    const firstAttempt: InboundEmail[] = [];
    const unsubscribe = harness.subscribe<InboundEmail>(
      inboundEmailContract.name,
      async (message) => {
        const email = inboundEmailSchema.parse(message.payload);
        firstAttempt.push(email);
        return email.subject === "Plain inquiry"
          ? { success: true, data: {} }
          : { success: false, error: "retry" };
      },
    );
    const registry = harness.getMockShell().getDaemonRegistry();

    await registry.startPlugin("email");
    await registry.stopPlugin("email");
    unsubscribe();

    const replayed: InboundEmail[] = [];
    harness.subscribe<InboundEmail>(
      inboundEmailContract.name,
      async (message) => {
        replayed.push(inboundEmailSchema.parse(message.payload));
        return { success: true, data: {} };
      },
    );
    await registry.startPlugin("email");
    await registry.stopPlugin("email");

    expect(requestedUids).toEqual([1, 2]);
    expect(firstAttempt.map((email) => email.subject)).toEqual([
      "Plain inquiry",
      "Missing message id",
    ]);
    expect(replayed).toHaveLength(1);
    expect(replayed[0]?.messageId).toBe(firstAttempt[1]?.messageId);
    expect(replayed[0]?.sourceRef).toBe(firstAttempt[1]?.sourceRef);
    expect(replayed[0]?.sourceRef).toMatch(/^imap:[A-Za-z0-9_-]+$/);
    expect(replayed[0]?.sourceRef).not.toContain(imapConfig.mailbox);
    for (const secretContent of [
      "Missing message id",
      "This message has no Message-ID header.",
      firstAttempt[1]?.messageId,
    ]) {
      if (secretContent) expectLoggerNotToContain(logger, secretContent);
    }
  });

  it("advances past an unparseable message so later mail can flow", async () => {
    const poisonMessage: InboundEmailSourceMessage = {
      uid: 1,
      source: new TextEncoder().encode(
        "Subject: Missing sender\r\n\r\nThis message cannot be parsed.",
      ),
      receivedAt: mailboxReceivedAt,
    };
    const plainMessage = await fixtureMessage(2, "plain.eml");
    const requestedUids: number[] = [];
    const logger = createMockLogger();
    let connection = 0;
    const harness = createPluginHarness({ logger });
    await harness.installPlugin(
      createEmailPlugin(
        { imap: imapConfig },
        {
          imapClientFactory: (): InboundEmailClient => {
            connection += 1;
            return createFakeClient(
              connection === 1
                ? [poisonMessage]
                : [poisonMessage, plainMessage],
              requestedUids,
            );
          },
        },
      ),
    );
    const received: InboundEmail[] = [];
    harness.subscribe<InboundEmail>(
      inboundEmailContract.name,
      async (message) => {
        received.push(inboundEmailSchema.parse(message.payload));
        return { success: true, data: {} };
      },
    );
    const registry = harness.getMockShell().getDaemonRegistry();

    await registry.startPlugin("email");
    await registry.stopPlugin("email");
    await registry.startPlugin("email");
    await registry.stopPlugin("email");

    expect(requestedUids).toEqual([1, 2]);
    expect(received.map((email) => email.messageId)).toEqual([
      "<plain-1@example.com>",
    ]);
    expect(logger.warn).toHaveBeenCalledWith(
      "Inbound email message could not be parsed",
      { uid: 1 },
    );
  });

  it("starts a new UIDVALIDITY from now instead of replaying the rebuilt mailbox", async () => {
    const messages = [await fixtureMessage(1, "plain.eml")];
    const requestedUids: number[] = [];
    let connection = 0;
    const harness = createPluginHarness();
    await harness.installPlugin(
      createEmailPlugin(
        { imap: imapConfig },
        {
          imapClientFactory: (): InboundEmailClient => {
            connection += 1;
            // The rebuilt mailbox already holds the email when selected.
            return createFakeClient(
              messages,
              requestedUids,
              String(connection),
              connection === 1 ? 1 : 2,
            );
          },
        },
      ),
    );
    const received: InboundEmail[] = [];
    harness.subscribe<InboundEmail>(
      inboundEmailContract.name,
      async (message) => {
        received.push(inboundEmailSchema.parse(message.payload));
        return { success: true, data: {} };
      },
    );
    const registry = harness.getMockShell().getDaemonRegistry();

    await registry.startPlugin("email");
    await registry.stopPlugin("email");
    await registry.startPlugin("email");
    await registry.stopPlugin("email");

    expect(requestedUids).toEqual([1, 2]);
    expect(received).toHaveLength(1);
  });

  it("resets the cursor when the mailbox changes despite an equal UIDVALIDITY", async () => {
    const messages = [await fixtureMessage(1, "plain.eml")];
    const requestedUids: number[] = [];
    const client = createFakeClient(messages, requestedUids);
    const cursor = createPluginHarness()
      .getMockShell()
      .getRuntimeState()
      .scoped({
        namespace: "email.inbound.mailbox-change-test",
        schema: z.strictObject({
          mailbox: z.string(),
          uidValidity: z.string(),
          lastUid: z.number().int().nonnegative(),
        }),
      });
    const logger = createMockLogger();
    const received: InboundEmail[] = [];

    await intakeInboundEmail(
      client,
      { mailbox: "INBOX", uidValidity: "1", uidNext: 1 },
      {
        cursor,
        publish: async (email) => {
          received.push(inboundEmailSchema.parse(email));
          return { status: "answered", data: {} };
        },
        logger,
      },
    );
    await intakeInboundEmail(
      client,
      { mailbox: "Archive", uidValidity: "1", uidNext: 1 },
      {
        cursor,
        publish: async (email) => {
          received.push(inboundEmailSchema.parse(email));
          return { status: "answered", data: {} };
        },
        logger,
      },
    );

    expect(requestedUids).toEqual([1, 1]);
    expect(received).toHaveLength(2);
    expect(received[1]?.messageId).toBe(received[0]?.messageId);
  });

  it("normalizes and enriches known senders without exposing their raw address", async () => {
    const fixture = await fixtureMessage(1, "plain.eml");
    const messages = [
      {
        ...fixture,
        source: Buffer.from(
          Buffer.from(fixture.source)
            .toString("utf8")
            .replace("alice@example.com", "Alice@Example.COM"),
        ),
      },
    ];
    const requestedUids: number[] = [];
    const logger = createMockLogger();
    const harness = createPluginHarness({ logger });
    harness.subscribe(authPrincipalResolveContract.name, async (message) => {
      const request = authPrincipalResolveRequestSchema.parse(message.payload);
      expect(request.actor).toEqual({
        kind: "external",
        externalActorId: createExternalActorId("email", "alice@example.com"),
      });
      expect(JSON.stringify(message.payload)).not.toContain(
        "Alice@Example.COM",
      );
      expect(JSON.stringify(message.payload)).not.toContain(
        "alice@example.com",
      );
      return {
        success: true,
        data: {
          principal: {
            userId: "usr_alice",
            personId: "prsn_alice",
            canonicalId: "user:alice",
            displayName: "Alice Example",
            permissionLevel: "trusted",
          },
        },
      };
    });
    await harness.installPlugin(
      createEmailPlugin(
        { imap: imapConfig },
        {
          imapClientFactory: (): InboundEmailClient =>
            createFakeClient(messages, requestedUids),
        },
      ),
    );
    const received: InboundEmail[] = [];
    harness.subscribe<InboundEmail>(
      inboundEmailContract.name,
      async (message) => {
        received.push(inboundEmailSchema.parse(message.payload));
        return { success: true, data: {} };
      },
    );

    const registry = harness.getMockShell().getDaemonRegistry();
    await registry.startPlugin("email");
    await registry.stopPlugin("email");

    expect(received[0]?.sender).toEqual({
      personId: "prsn_alice",
      displayName: "Alice Example",
      permissionLevel: "trusted",
    });
    expectLoggerNotToContain(logger, "Alice@Example.COM");
    expectLoggerNotToContain(logger, "alice@example.com");
  });

  it("warns with only a derived message key when sender resolution fails", async () => {
    const messages = [await fixtureMessage(1, "plain.eml")];
    const requestedUids: number[] = [];
    const logger = createMockLogger();
    const harness = createPluginHarness({ logger });
    harness.subscribe(authPrincipalResolveContract.name, async () => {
      throw new Error("alice@example.com must not leak");
    });
    await harness.installPlugin(
      createEmailPlugin(
        { imap: imapConfig },
        {
          imapClientFactory: (): InboundEmailClient =>
            createFakeClient(messages, requestedUids),
        },
      ),
    );
    const received: InboundEmail[] = [];
    harness.subscribe<InboundEmail>(
      inboundEmailContract.name,
      async (message) => {
        received.push(inboundEmailSchema.parse(message.payload));
        return { success: true, data: {} };
      },
    );

    const registry = harness.getMockShell().getDaemonRegistry();
    await registry.startPlugin("email");
    await registry.stopPlugin("email");

    expect(received[0]?.sender).toBeUndefined();
    expect(logger.warn).toHaveBeenCalledWith(
      "Inbound email sender resolution failed",
      {
        messageKey:
          "84b6ea72aa5d7f15817967b4443af2669be52663eb24ad3f1cc46d6e3aa93cf2",
      },
    );
    expectLoggerNotToContain(logger, "alice@example.com");
    expectLoggerNotToContain(logger, "<plain-1@example.com>");
  });

  it("leaves unknown senders unenriched", async () => {
    const messages = [await fixtureMessage(1, "plain.eml")];
    const requestedUids: number[] = [];
    const harness = createPluginHarness();
    await harness.installPlugin(
      createEmailPlugin(
        { imap: imapConfig },
        {
          imapClientFactory: (): InboundEmailClient =>
            createFakeClient(messages, requestedUids),
        },
      ),
    );
    const received: InboundEmail[] = [];
    harness.subscribe<InboundEmail>(
      inboundEmailContract.name,
      async (message) => {
        received.push(inboundEmailSchema.parse(message.payload));
        return { success: true, data: {} };
      },
    );

    const registry = harness.getMockShell().getDaemonRegistry();
    await registry.startPlugin("email");
    await registry.stopPlugin("email");

    expect(received[0]?.sender).toBeUndefined();
  });

  it("does not advance the cursor when no subscriber is installed", async () => {
    const messages = [await fixtureMessage(10, "plain.eml")];
    const requestedUids: number[] = [];
    const client = createFakeClient(messages, requestedUids);
    const cursor = createPluginHarness()
      .getMockShell()
      .getRuntimeState()
      .scoped({
        namespace: "email.inbound.no-subscriber-test",
        schema: z.strictObject({
          mailbox: z.string(),
          uidValidity: z.string(),
          lastUid: z.number().int().nonnegative(),
        }),
      });
    const logger = createMockLogger();
    const selection = { mailbox: "INBOX", uidValidity: "1", uidNext: 1 };

    await intakeInboundEmail(client, selection, {
      cursor,
      publish: async () => ({ status: "unavailable" }),
      logger,
    });

    const received: InboundEmail[] = [];
    await intakeInboundEmail(client, selection, {
      cursor,
      publish: async (email) => {
        received.push(inboundEmailSchema.parse(email));
        return { status: "answered", data: {} };
      },
      logger,
    });

    expect(requestedUids).toEqual([1, 1]);
    expect(received).toHaveLength(1);
  });
});

describe("inbound email first run", () => {
  const DAY_MS = 24 * 60 * 60 * 1000;
  const now = Date.parse("2026-12-10T12:00:00.000Z");

  function cursorStore(
    namespace: string,
  ): Parameters<typeof intakeInboundEmail>[2]["cursor"] {
    return createPluginHarness()
      .getMockShell()
      .getRuntimeState()
      .scoped({ namespace, schema: inboundEmailCursorSchema });
  }

  async function receivedDaysAgo(
    uid: number,
    days: number,
  ): Promise<InboundEmailSourceMessage> {
    return {
      ...(await fixtureMessage(uid, "plain.eml")),
      receivedAt: new Date(now - days * DAY_MS),
    };
  }

  function answering(
    received: InboundEmail[],
  ): (email: InboundEmail) => Promise<BusResult<unknown>> {
    return async (email) => {
      received.push(email);
      return { status: "answered", data: {} };
    };
  }

  it("skips everything already in the mailbox and starts at its next UID", async () => {
    const messages = [
      await receivedDaysAgo(1, 30),
      await receivedDaysAgo(2, 2),
      await receivedDaysAgo(3, 0),
    ];
    const requestedUids: number[] = [];
    const cursor = cursorStore("email.inbound.first-run-test");
    const published: string[] = [];
    const publish = async (
      email: InboundEmail,
    ): Promise<BusResult<unknown>> => {
      published.push(email.sourceRef);
      return { status: "answered", data: {} };
    };
    const selection = { mailbox: "INBOX", uidValidity: "7", uidNext: 4 };

    const processed = await intakeInboundEmail(
      createFakeClient(messages, requestedUids, "7", 4),
      selection,
      { cursor, publish, now: () => now, logger: createMockLogger() },
    );

    expect(processed).toBe(0);
    expect(published).toEqual([]);
    expect(requestedUids).toEqual([4]);
    const stored = await cursor.get("cursor");
    expect(inboundEmailCursorSchema.parse(stored)).toEqual({
      mailbox: "INBOX",
      uidValidity: "7",
      lastUid: 3,
    });

    // Mail that arrives after the first run is triaged as usual.
    const arrived = await receivedDaysAgo(4, 0);
    await intakeInboundEmail(
      createFakeClient([...messages, arrived], requestedUids, "7", 4),
      selection,
      { cursor, publish, now: () => now, logger: createMockLogger() },
    );
    expect(published).toEqual([
      createInboundEmailSourceRef({ mailbox: "INBOX", uidValidity: "7" }, 4),
    ]);
  });

  it("reads back exactly backfillDays, and never an older email", async () => {
    const messages = [
      await receivedDaysAgo(1, 30),
      await receivedDaysAgo(2, 6),
      await receivedDaysAgo(3, 2),
      // Moved into the mailbox recently, but received long ago.
      await receivedDaysAgo(4, 40),
      await receivedDaysAgo(5, 0),
    ];
    const cursor = cursorStore("email.inbound.backfill-test");
    const published: number[] = [];
    const selection = { mailbox: "INBOX", uidValidity: "7", uidNext: 6 };

    const processed = await intakeInboundEmail(
      createFakeClient(messages, [], "7", 6),
      selection,
      {
        cursor,
        publish: async (email) => {
          published.push(
            messages.find(
              (message) =>
                createInboundEmailSourceRef(selection, message.uid) ===
                email.sourceRef,
            )?.uid ?? -1,
          );
          return { status: "answered", data: {} };
        },
        backfillDays: 7,
        now: () => now,
        logger: createMockLogger(),
      },
    );

    expect(published).toEqual([2, 3, 5]);
    expect(processed).toBe(3);
    expect(inboundEmailCursorSchema.parse(await cursor.get("cursor"))).toEqual({
      mailbox: "INBOX",
      uidValidity: "7",
      lastUid: 5,
    });
  });

  it("starts from now when nothing falls inside the backfill window", async () => {
    const messages = [await receivedDaysAgo(1, 30)];
    const cursor = cursorStore("email.inbound.backfill-empty-test");
    const received: InboundEmail[] = [];

    await intakeInboundEmail(
      createFakeClient(messages, [], "7", 2),
      { mailbox: "INBOX", uidValidity: "7", uidNext: 2 },
      {
        cursor,
        publish: answering(received),
        backfillDays: 3,
        now: () => now,
        logger: createMockLogger(),
      },
    );

    expect(received).toEqual([]);
    expect((await cursor.get("cursor"))?.lastUid).toBe(1);
  });

  it("keeps the backfill floor across a held run, then drops it past the first-run range", async () => {
    const messages = [
      await receivedDaysAgo(1, 30),
      await receivedDaysAgo(2, 2),
      // Moved into the mailbox recently, but received long ago.
      await receivedDaysAgo(3, 40),
      await receivedDaysAgo(4, 1),
    ];
    const cursor = cursorStore("email.inbound.backfill-held-test");
    const selection = { mailbox: "INBOX", uidValidity: "7", uidNext: 5 };
    const uidOf = (email: InboundEmail): number =>
      messages.find(
        (message) =>
          createInboundEmailSourceRef(selection, message.uid) ===
          email.sourceRef,
      )?.uid ?? -1;

    await intakeInboundEmail(
      createFakeClient(messages, [], "7", 5),
      selection,
      {
        cursor,
        publish: async () => ({
          status: "failed",
          error: { code: "handler_failed", message: "The operation failed" },
        }),
        backfillDays: 7,
        now: () => now,
        logger: createMockLogger(),
      },
    );
    const held = inboundEmailCursorSchema.parse(await cursor.get("cursor"));
    expect(held).toEqual({
      mailbox: "INBOX",
      uidValidity: "7",
      lastUid: 1,
      notBefore: new Date(now - 7 * DAY_MS).toISOString(),
      notBeforeThroughUid: 4,
    });

    // Resumed with a matching cursor: the floor still keeps uid 3 out.
    const published: number[] = [];
    const publish = async (
      email: InboundEmail,
    ): Promise<BusResult<unknown>> => {
      published.push(uidOf(email));
      return { status: "answered", data: {} };
    };
    await intakeInboundEmail(
      createFakeClient(messages, [], "7", 5),
      selection,
      {
        cursor,
        publish,
        now: () => now,
        logger: createMockLogger(),
      },
    );
    expect(published).toEqual([2, 4]);
    expect(await cursor.get("cursor")).toEqual({
      mailbox: "INBOX",
      uidValidity: "7",
      lastUid: 4,
    });

    // Past the first-run range, an old email moved in later is triaged as usual.
    const movedLater = await receivedDaysAgo(5, 60);
    messages.push(movedLater);
    await intakeInboundEmail(
      createFakeClient(messages, [], "7", 5),
      selection,
      {
        cursor,
        publish,
        now: () => now,
        logger: createMockLogger(),
      },
    );
    expect(published).toEqual([2, 4, 5]);
  });

  it("still reads a cursor stored without a backfill floor", () => {
    expect(
      inboundEmailCursorSchema.parse({
        mailbox: "INBOX",
        uidValidity: "7",
        lastUid: 12,
      }),
    ).toEqual({ mailbox: "INBOX", uidValidity: "7", lastUid: 12 });
  });

  it("applies the first-run rule to a new UIDVALIDITY, backfill included", async () => {
    const messages = [
      await receivedDaysAgo(1, 10),
      await receivedDaysAgo(2, 1),
    ];
    const cursor = cursorStore("email.inbound.rebuilt-mailbox-test");
    await cursor.set("cursor", {
      mailbox: "INBOX",
      uidValidity: "7",
      lastUid: 900,
    });
    const received: InboundEmail[] = [];

    await intakeInboundEmail(
      createFakeClient(messages, [], "8", 3),
      { mailbox: "INBOX", uidValidity: "8", uidNext: 3 },
      {
        cursor,
        publish: answering(received),
        backfillDays: 2,
        now: () => now,
        logger: createMockLogger(),
      },
    );

    expect(received).toHaveLength(1);
    expect(await cursor.get("cursor")).toEqual({
      mailbox: "INBOX",
      uidValidity: "8",
      lastUid: 2,
    });
  });

  it("keeps reading from a matching cursor, whatever the mailbox's next UID", async () => {
    const messages = [
      await receivedDaysAgo(1, 30),
      await receivedDaysAgo(2, 30),
    ];
    const cursor = cursorStore("email.inbound.matching-cursor-test");
    await cursor.set("cursor", {
      mailbox: "INBOX",
      uidValidity: "7",
      lastUid: 1,
    });
    const requestedUids: number[] = [];
    const received: InboundEmail[] = [];

    await intakeInboundEmail(
      createFakeClient(messages, requestedUids, "7", 3),
      { mailbox: "INBOX", uidValidity: "7", uidNext: 3 },
      {
        cursor,
        publish: answering(received),
        backfillDays: 1,
        now: () => now,
        logger: createMockLogger(),
      },
    );

    expect(requestedUids).toEqual([2]);
    expect(received).toHaveLength(1);
  });

  it("takes backfillDays from the imap config and the interface's clock", async () => {
    const messages = [
      await receivedDaysAgo(1, 20),
      await receivedDaysAgo(2, 3),
    ];
    const harness = createPluginHarness();
    await harness.installPlugin(
      createEmailPlugin(
        { imap: { ...imapConfig, backfillDays: 5 } },
        {
          imapClientFactory: (): InboundEmailClient =>
            createFakeClient(messages, [], "7", 3),
          now: (): number => now,
        },
      ),
    );
    const received: InboundEmail[] = [];
    harness.subscribe<InboundEmail>(
      inboundEmailContract.name,
      async (message) => {
        received.push(inboundEmailSchema.parse(message.payload));
        return { success: true, data: {} };
      },
    );
    const registry = harness.getMockShell().getDaemonRegistry();

    await registry.startPlugin("email");
    await registry.stopPlugin("email");

    expect(received.map((email) => email.receivedAt)).toEqual([
      new Date(now - 3 * DAY_MS).toISOString(),
    ]);
  });

  it("accepts backfillDays only as a positive whole number of days", () => {
    expect(() =>
      createEmailPlugin({ imap: { ...imapConfig, backfillDays: 0 } }),
    ).toThrow(/Invalid plugin config for email/);
    expect(() =>
      createEmailPlugin({ imap: { ...imapConfig, backfillDays: 1.5 } }),
    ).toThrow(/Invalid plugin config for email/);
    expect(() =>
      createEmailPlugin({ imap: { ...imapConfig, backfillDays: "14" } }),
    ).not.toThrow();
  });
});

describe("inbound email hold", () => {
  const selection = { mailbox: "INBOX", uidValidity: "1", uidNext: 1 };

  function cursorStore(
    namespace: string,
  ): Parameters<typeof intakeInboundEmail>[2]["cursor"] {
    return createPluginHarness()
      .getMockShell()
      .getRuntimeState()
      .scoped({
        namespace,
        schema: z.strictObject({
          mailbox: z.string(),
          uidValidity: z.string(),
          lastUid: z.number().int().nonnegative(),
        }),
      });
  }

  it("times how long intake has stopped at one email, and clears once past it", async () => {
    const messages = [await fixtureMessage(3, "plain.eml")];
    const client = createFakeClient(messages, []);
    const cursor = cursorStore("email.inbound.hold-test");
    let now = 1_000_000;
    const hold = new InboundEmailHold(() => now);
    const refused = async (): Promise<BusResult<unknown>> => ({
      status: "failed",
      error: { code: "handler_failed", message: "The operation failed" },
    });

    expect(hold.heldForMs()).toBeUndefined();
    await intakeInboundEmail(client, selection, {
      cursor,
      publish: refused,
      hold,
      logger: createMockLogger(),
    });
    expect(hold.heldForMs()).toBe(0);

    now += 10 * 60_000;
    await intakeInboundEmail(client, selection, {
      cursor,
      publish: refused,
      hold,
      logger: createMockLogger(),
    });
    // Still the same email: the clock runs from the first stop.
    expect(hold.heldForMs()).toBe(10 * 60_000);

    await intakeInboundEmail(client, selection, {
      cursor,
      publish: async () => ({ status: "answered", data: {} }),
      hold,
      logger: createMockLogger(),
    });
    expect(hold.heldForMs()).toBeUndefined();
  });

  it("holds when the source locator cannot be stored", async () => {
    const messages = [await fixtureMessage(4, "plain.eml")];
    const cursor = cursorStore("email.inbound.hold-locator-test");
    const hold = new InboundEmailHold(() => 0);
    const publish = async (): Promise<BusResult<unknown>> => ({
      status: "answered",
      data: {},
    });

    await intakeInboundEmail(createFakeClient(messages, []), selection, {
      cursor,
      publish,
      recordSourceLocator: async () => {
        throw new Error("private database failure");
      },
      hold,
      logger: createMockLogger(),
    });

    expect(hold.heldForMs()).toBe(0);
    expect((await cursor.get("cursor"))?.lastUid).toBe(0);
  });
});

describe("inbound email ownership and health", () => {
  function acknowledgingOwner(
    harness: ReturnType<typeof createPluginHarness>,
    answer: () => boolean = (): boolean => true,
  ): void {
    harness.subscribe<InboundEmail>(inboundEmailContract.name, async () =>
      answer()
        ? { success: true, data: {} }
        : { success: false, error: "Email triage persistence failed" },
    );
  }

  it("refuses to start the listener when nothing answers email:inbound", async () => {
    let clients = 0;
    const harness = createPluginHarness();
    await harness.installPlugin(
      createEmailPlugin(
        { imap: imapConfig },
        {
          imapClientFactory: (): InboundEmailClient => {
            clients += 1;
            return createFakeClient([], []);
          },
        },
      ),
    );

    const failure = await harness
      .getMockShell()
      .getDaemonRegistry()
      .startPlugin("email")
      .then(
        (): undefined => undefined,
        (error: unknown): unknown => error,
      );

    expect(failure).toBeInstanceOf(Error);
    expect(String(failure)).toContain("email:inbound");
    expect(String(failure)).toContain("email-workflows");
    expect(clients).toBe(0);
  });

  it("retries from the first unacknowledged UID even when IDLE never reports new mail", async () => {
    const messages = await Promise.all([
      fixtureMessage(1, "plain.eml"),
      fixtureMessage(2, "html.eml"),
    ]);
    const requested: number[] = [];
    // This client's IDLE ignores the retry wake and only ends on shutdown.
    const mailbox = createFakeClient(messages, requested);
    const timer = deferred<void>();
    const delays: number[] = [];
    const harness = createPluginHarness();
    await harness.installPlugin(
      createEmailPlugin(
        { imap: imapConfig },
        {
          imapClientFactory: () => mailbox,
          inboundSleep: (ms) => {
            delays.push(ms);
            return timer.promise;
          },
        },
      ),
    );
    let calls = 0;
    acknowledgingOwner(harness, () => ++calls !== 2);
    const registry = harness.getMockShell().getDaemonRegistry();
    await registry.startPlugin("email");
    try {
      await waitUntil(() => delays.length > 0, "the held UID retry timer");
      expect(requested).toEqual([1]);
      timer.resolve();
      await waitUntil(
        async () =>
          calls === 3 && !(await registry.checkHealth("email:email"))?.details,
        "the held UID to be acknowledged",
      );
      expect(requested).toEqual([1, 2]);
      expect(delays).toEqual([5_000]);
    } finally {
      await registry.stopPlugin("email");
    }
  });

  it("reports how long intake has been held, and turns unhealthy past the threshold", async () => {
    const message = await fixtureMessage(1, "plain.eml");
    let now = 5_000_000;
    let acknowledge = false;
    const logger = createMockLogger();
    const harness = createPluginHarness({ logger });
    await harness.installPlugin(
      createEmailPlugin(
        { imap: imapConfig },
        {
          imapClientFactory: (): InboundEmailClient =>
            createFakeClient([message], []),
          now: (): number => now,
        },
      ),
    );
    acknowledgingOwner(harness, () => acknowledge);
    const registry = harness.getMockShell().getDaemonRegistry();

    await registry.startPlugin("email");
    // The listener is up before it has read the mailbox.
    await waitUntil(
      async () =>
        (await registry.checkHealth("email:email"))?.details !== undefined,
      "intake to stop at the unacknowledged email",
    );
    const fresh = await registry.checkHealth("email:email");
    now += INBOUND_EMAIL_HELD_THRESHOLD_MS + 60_000;
    const stale = await registry.checkHealth("email:email");
    await registry.stopPlugin("email");

    expect(fresh).toMatchObject({
      status: "healthy",
      details: { heldForMs: 0 },
    });
    expect(stale).toMatchObject({
      status: "error",
      details: { heldForMs: INBOUND_EMAIL_HELD_THRESHOLD_MS + 60_000 },
    });
    expect(stale?.message).toBe(
      "Inbound email intake has been held for 31 minutes",
    );
    // Content-free: nothing of the email reaches health or the log.
    for (const secret of [
      "Plain inquiry",
      "plain-1@example.com",
      "alice@example.com",
      "Hello from the plain text fixture.",
    ]) {
      expect(JSON.stringify([fresh, stale])).not.toContain(secret);
      expectLoggerNotToContain(logger, secret);
    }

    acknowledge = true;
    await registry.startPlugin("email");
    await waitUntil(
      async () =>
        (await registry.checkHealth("email:email"))?.details === undefined,
      "intake to get past the email it was held at",
    );
    const recovered = await registry.checkHealth("email:email");
    await registry.stopPlugin("email");
    expect(recovered).toEqual({
      status: "healthy",
      message: "Inbound email listener connected",
      lastCheck: expect.any(Date),
    });
  });
});
