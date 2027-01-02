import type { EventEmitter } from "node:events";
import { isIP } from "node:net";
import type { ConnectionOptions } from "node:tls";
import { ImapFlow } from "imapflow";
import { simpleParser, type AddressObject, type HeaderLines } from "mailparser";
import {
  inboundEmailSchema,
  writtenEmailAddressSchema,
  type BusResult,
  type InboundEmail,
  type InboundEmailAddress,
  type InboundEmailSender,
} from "@brains/contracts";
import type { ClassRuntimeStateStore } from "@brains/sdk/internal/interface-runtime";
import { sha256Hex } from "@brains/utils/hash";
import type { Logger } from "@brains/utils/logger";
import { z } from "@brains/utils/zod";

export const emailImapConfigSchema: z.ZodObject<{
  host: z.ZodString;
  port: ReturnType<typeof z.coerce.number<number | string>>;
  user: z.ZodString;
  password: z.ZodString;
  mailbox: z.ZodDefault<z.ZodString>;
  pollMode: z.ZodDefault<z.ZodEnum<{ idle: "idle"; interval: "interval" }>>;
  pollIntervalMs: z.ZodDefault<
    ReturnType<typeof z.coerce.number<number | string>>
  >;
  backfillDays: z.ZodOptional<
    ReturnType<typeof z.coerce.number<number | string>>
  >;
}> = z.object({
  host: z.string().min(1),
  port: z.coerce.number<number | string>().int().min(1).max(65_535),
  user: z.string().min(1),
  password: z.string().min(1),
  mailbox: z.string().min(1).default("INBOX"),
  pollMode: z.enum(["idle", "interval"]).default("idle"),
  pollIntervalMs: z.coerce
    .number<number | string>()
    .int()
    .positive()
    .default(60_000),
  /**
   * How many days back a first run reads. Without it, a first run (or a
   * rebuilt mailbox) starts with the next email to arrive.
   */
  backfillDays: z.coerce.number<number | string>().int().positive().optional(),
});

export type EmailImapConfig = z.output<typeof emailImapConfigSchema>;
export type EmailImapConfigInput = z.input<typeof emailImapConfigSchema>;

export interface InboundEmailSourceMessage {
  uid: number;
  source: Uint8Array;
  receivedAt: Date;
  threadId?: string | undefined;
  sourceTruncated?: boolean | undefined;
}

/** What selecting a mailbox reports about it. */
export interface InboundEmailMailboxStatus {
  /** The mailbox generation, IMAP UIDVALIDITY, as a decimal string. */
  uidValidity: string;
  /** The UID the next email to arrive will get, IMAP UIDNEXT. */
  uidNext: number;
}

export interface InboundEmailClient {
  connect: () => Promise<void>;
  selectMailbox: (mailbox: string) => Promise<InboundEmailMailboxStatus>;
  /** The lowest UID received on or after this date (IMAP SEARCH SINCE). */
  findFirstUidSince: (since: Date) => Promise<number | undefined>;
  fetchMessages: (afterUid: number) => AsyncIterable<InboundEmailSourceMessage>;
  fetchMessage?: (
    uid: number,
    maxBytes: number,
    signal: AbortSignal,
  ) => Promise<InboundEmailSourceMessage | undefined>;
  /**
   * Resolves when the mailbox changes, or when wake aborts: the caller has
   * stopped waiting and reads the mailbox again on the same connection.
   * Aborting signal ends the connection.
   */
  waitForChanges: (signal: AbortSignal, wake?: AbortSignal) => Promise<void>;
  disconnect: () => Promise<void>;
}

export type InboundEmailClientFactory = (
  config: EmailImapConfig,
) => InboundEmailClient;

export async function connectImapWithIpv4TlsFallback<T>(
  host: string,
  connect: (family?: 4) => Promise<T>,
): Promise<T> {
  try {
    return await connect();
  } catch (error) {
    if (!shouldRetryImapTlsOverIpv4(host, error)) throw error;
    return connect(4);
  }
}

export function createInboundEmailClient(
  config: EmailImapConfig,
): InboundEmailClient {
  let client = createImapFlow(config);

  return {
    connect: async (): Promise<void> => {
      client = await connectImapWithIpv4TlsFallback(
        config.host,
        async (family) => {
          if (family === 4) {
            client.close();
            client = createImapFlow(config, family);
          }
          await client.connect();
          return client;
        },
      );
    },
    selectMailbox: async (
      mailbox: string,
    ): Promise<InboundEmailMailboxStatus> => {
      const selected = await client.mailboxOpen(mailbox, { readOnly: true });
      return {
        uidValidity: selected.uidValidity.toString(),
        uidNext: selected.uidNext,
      };
    },
    findFirstUidSince: async (since: Date): Promise<number | undefined> => {
      const uids = await client.search({ since }, { uid: true });
      if (!uids) return undefined;
      return uids.reduce<number | undefined>(
        (first, uid) => (first === undefined || uid < first ? uid : first),
        undefined,
      );
    },
    fetchMessages: async function* (
      afterUid: number,
    ): AsyncGenerator<InboundEmailSourceMessage, void, unknown> {
      const messages = client.fetch(
        `${afterUid}:*`,
        {
          uid: true,
          source: true,
          internalDate: true,
          threadId: true,
        },
        { uid: true },
      );
      for await (const message of messages) {
        // IMAP sequence ranges can include the last message when afterUid is
        // higher than the mailbox's current maximum UID.
        if (message.uid < afterUid) continue;
        if (!message.source || !message.internalDate) {
          throw new Error("Inbound email source was incomplete");
        }
        yield {
          uid: message.uid,
          source: message.source,
          receivedAt: new Date(message.internalDate),
          ...(message.threadId ? { threadId: message.threadId } : {}),
        };
      }
    },
    fetchMessage: async (
      uid: number,
      maxBytes: number,
      signal: AbortSignal,
    ): Promise<InboundEmailSourceMessage | undefined> => {
      if (signal.aborted) throw signal.reason;
      const abort = (): void => client.close();
      signal.addEventListener("abort", abort, { once: true });
      try {
        const message = await client.fetchOne(
          String(uid),
          {
            uid: true,
            source: { maxLength: maxBytes },
            size: true,
            internalDate: true,
            threadId: true,
          },
          { uid: true },
        );
        if (
          !message ||
          message.uid !== uid ||
          !message.source ||
          !message.internalDate
        ) {
          return undefined;
        }
        return {
          uid,
          source: message.source,
          receivedAt: new Date(message.internalDate),
          ...(message.threadId ? { threadId: message.threadId } : {}),
          ...(message.size !== undefined && message.source.length < message.size
            ? { sourceTruncated: true }
            : {}),
        };
      } finally {
        signal.removeEventListener("abort", abort);
      }
    },
    waitForChanges: (
      signal: AbortSignal,
      wake?: AbortSignal,
    ): Promise<void> => {
      if (signal.aborted) return Promise.reject(signal.reason);
      if (wake?.aborted) return Promise.resolve();

      return new Promise((resolve, reject) => {
        let settled = false;
        const cleanup = (): void => {
          client.off("exists", succeed);
          client.off("close", fail);
          client.off("error", fail);
          signal.removeEventListener("abort", abort);
          wake?.removeEventListener("abort", succeed);
        };
        const succeed = (): void => {
          if (settled) return;
          settled = true;
          cleanup();
          resolve();
        };
        const fail = (): void => {
          if (settled) return;
          settled = true;
          cleanup();
          reject(new Error("Inbound email IDLE failed"));
        };
        const abort = (): void => {
          client.close();
          fail();
        };

        client.on("exists", succeed);
        client.on("close", fail);
        client.on("error", fail);
        signal.addEventListener("abort", abort, { once: true });
        // IDLE itself stays open after a wake; imapflow ends it before the
        // next command, which the read that follows a wake always sends.
        wake?.addEventListener("abort", succeed, { once: true });
        void client.idle().then(succeed, fail);
      });
    },
    disconnect: async (): Promise<void> => {
      if (client.usable) {
        await client.logout();
      } else {
        client.close();
      }
    },
  };
}

function createImapFlow(config: EmailImapConfig, family?: 4): ImapFlow {
  const tls: (ConnectionOptions & { family: 4 }) | undefined =
    family === 4 ? { family } : undefined;
  const client = new ImapFlow({
    host: config.host,
    port: config.port,
    secure: true,
    auth: { user: config.user, pass: config.password },
    disableAutoIdle: true,
    maxIdleTime: config.pollIntervalMs,
    logger: false,
    ...(tls ? { tls } : {}),
  });
  preventUnhandledImapErrors(client);
  return client;
}

export function preventUnhandledImapErrors(client: EventEmitter): void {
  // Operation promises surface transport failures to the supervisor. Keep a
  // listener attached between interval polls so EventEmitter does not turn a
  // socket timeout into an uncaught exception before reconnection can run.
  client.on("error", () => undefined);
}

function shouldRetryImapTlsOverIpv4(host: string, error: unknown): boolean {
  if (isIP(host) !== 0) return false;
  if (typeof error !== "object" || error === null || !("code" in error)) {
    return false;
  }
  return error.code === "ERR_TLS_CERT_ALTNAME_INVALID";
}

/** The mailbox generation a UID cursor is valid for. */
export interface InboundEmailSelection {
  mailbox: string;
  uidValidity: string;
}

/** A mailbox as intake found it selected: its generation and next UID. */
export interface InboundEmailSelectedMailbox extends InboundEmailSelection {
  uidNext: number;
}

/** Where the mailbox was last read up to, as runtime state keeps it. */
export const inboundEmailCursorSchema: z.ZodObject<
  {
    mailbox: z.ZodString;
    uidValidity: z.ZodString;
    lastUid: z.ZodNumber;
    notBefore: z.ZodOptional<z.ZodISODateTime>;
    notBeforeThroughUid: z.ZodOptional<z.ZodNumber>;
  },
  z.core.$strict
> = z
  .strictObject({
    mailbox: z.string().min(1),
    uidValidity: z.string().regex(/^[1-9]\d*$/),
    lastUid: z.number().int().nonnegative(),
    /**
     * The backfill floor: up to notBeforeThroughUid, the last UID in the
     * mailbox when the first run began, an email received before this time
     * is skipped. Gone once the cursor has passed that range.
     */
    notBefore: z.iso.datetime().optional(),
    notBeforeThroughUid: z.number().int().positive().optional(),
  })
  .refine(
    (cursor) =>
      (cursor.notBefore === undefined) ===
      (cursor.notBeforeThroughUid === undefined),
    { message: "notBefore and notBeforeThroughUid go together" },
  );

export type InboundEmailCursor = z.output<typeof inboundEmailCursorSchema>;

export function createInboundEmailSourceRef(
  selection: InboundEmailSelection,
  uid: number,
): string {
  const locator = JSON.stringify({
    mailbox: selection.mailbox,
    uidValidity: selection.uidValidity,
    uid,
  });
  return `imap:${sha256Hex(locator)}`;
}

export interface InboundEmailIntakeDependencies {
  cursor: ClassRuntimeStateStore<InboundEmailCursor>;
  /** Hands the email to its owner; only an answer acknowledges it. */
  publish: (email: InboundEmail) => Promise<BusResult<unknown>>;
  resolveSender?:
    ((address: string) => Promise<InboundEmailSender | undefined>) | undefined;
  recordSourceLocator?:
    | ((
        sourceRef: string,
        selection: InboundEmailSelection,
        uid: number,
      ) => Promise<void>)
    | undefined;
  pruneSourceLocators?: (() => Promise<void>) | undefined;
  /** Where intake records the email it cannot get past. */
  hold?: InboundEmailHold | undefined;
  /** How many days back a first run reads; absent, it starts from now. */
  backfillDays?: number | undefined;
  /** The clock the backfill window is measured by; defaults to Date.now. */
  now?: (() => number) | undefined;
  logger: Logger;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Where a first run starts, and the window a backfill reads, if any. */
interface InboundEmailStart {
  readonly lastUid: number;
  readonly backfill?: { readonly since: Date; readonly throughUid: number };
}

/** Where intake resumes from a stored cursor, its backfill floor included. */
function storedStart(stored: InboundEmailCursor): InboundEmailStart {
  const { lastUid, notBefore, notBeforeThroughUid } = stored;
  if (notBefore === undefined || notBeforeThroughUid === undefined) {
    return { lastUid };
  }
  return {
    lastUid,
    backfill: { since: new Date(notBefore), throughUid: notBeforeThroughUid },
  };
}

/**
 * Where intake starts in a mailbox it has no cursor for: after everything
 * already there, or, with backfillDays, at the first email received inside
 * that window. Emails before the window are never read.
 */
async function firstRunStart(
  client: InboundEmailClient,
  selected: InboundEmailSelectedMailbox,
  backfillDays: number | undefined,
  now: () => number,
): Promise<InboundEmailStart> {
  const highestUid = Math.max(0, selected.uidNext - 1);
  if (backfillDays === undefined) return { lastUid: highestUid };
  const since = new Date(now() - backfillDays * DAY_MS);
  const firstUid = await client.findFirstUidSince(since);
  if (firstUid === undefined || firstUid > highestUid) {
    return { lastUid: highestUid };
  }
  return {
    lastUid: firstUid - 1,
    backfill: { since, throughUid: highestUid },
  };
}

/**
 * The email intake cannot get past, and since when: a UID and a time, never
 * any of its content. The clock starts the first time intake stops at an
 * email and keeps running while it stays stopped there.
 */
export class InboundEmailHold {
  private readonly now: () => number;
  private held: { readonly uid: number; readonly since: number } | undefined;

  constructor(now: () => number = Date.now) {
    this.now = now;
  }

  /** Intake stopped at this email; nothing durable stands for it yet. */
  stoppedAt(uid: number): void {
    if (this.held?.uid === uid) return;
    this.held = { uid, since: this.now() };
  }

  /** Intake got past every email it had read. */
  cleared(): void {
    this.held = undefined;
  }

  /** How long intake has been held, or undefined when nothing holds it. */
  heldForMs(): number | undefined {
    return this.held ? this.now() - this.held.since : undefined;
  }
}

export async function intakeInboundEmail(
  client: InboundEmailClient,
  selected: InboundEmailSelectedMailbox,
  dependencies: InboundEmailIntakeDependencies,
): Promise<number> {
  const {
    cursor,
    publish,
    resolveSender,
    recordSourceLocator,
    pruneSourceLocators,
    hold,
    backfillDays,
    now = Date.now,
    logger,
  } = dependencies;
  const selection: InboundEmailSelection = {
    mailbox: selected.mailbox,
    uidValidity: selected.uidValidity,
  };
  const storedCursor = await cursor.get("cursor");
  // A UID cursor is meaningful only within one mailbox generation; distinct
  // mailboxes can share a UIDVALIDITY value, so both fields gate reuse.
  const cursorMatches =
    storedCursor !== null &&
    storedCursor.mailbox === selection.mailbox &&
    storedCursor.uidValidity === selection.uidValidity;
  const start: InboundEmailStart = cursorMatches
    ? storedStart(storedCursor)
    : await firstRunStart(client, selected, backfillDays, now);
  const { lastUid, backfill } = start;
  // The cursor at a UID, with the backfill floor while still inside its range.
  const cursorAt = (uid: number): InboundEmailCursor => ({
    ...selection,
    lastUid: uid,
    ...(backfill && uid < backfill.throughUid
      ? {
          notBefore: backfill.since.toISOString(),
          notBeforeThroughUid: backfill.throughUid,
        }
      : {}),
  });
  if (!cursorMatches) {
    await cursor.set("cursor", cursorAt(lastUid));
    logger.debug("Inbound email intake starts a new mailbox cursor", {
      lastUid,
      backfill: backfill !== undefined,
    });
  }
  let cursorUid = lastUid;
  let processed = 0;
  // The email intake stopped at, when nothing durable stands for it yet.
  let heldUid: number | undefined;

  for await (const sourceMessage of client.fetchMessages(lastUid + 1)) {
    if (sourceMessage.uid <= cursorUid) continue;
    // UIDs follow arrival, not receipt: an old email moved into the mailbox
    // can sit inside the backfill range. It stays outside the window.
    if (
      backfill &&
      sourceMessage.uid <= backfill.throughUid &&
      sourceMessage.receivedAt < backfill.since
    ) {
      await cursor.set("cursor", cursorAt(sourceMessage.uid));
      cursorUid = sourceMessage.uid;
      continue;
    }
    let email: InboundEmail;
    try {
      email = await parseInboundEmail(
        sourceMessage,
        createInboundEmailSourceRef(selection, sourceMessage.uid),
      );
    } catch {
      logger.warn("Inbound email message could not be parsed", {
        uid: sourceMessage.uid,
      });
      await cursor.set("cursor", cursorAt(sourceMessage.uid));
      cursorUid = sourceMessage.uid;
      continue;
    }

    if (recordSourceLocator) {
      try {
        await recordSourceLocator(
          email.sourceRef,
          selection,
          sourceMessage.uid,
        );
      } catch {
        logger.warn("Inbound email source locator could not be recorded", {
          uid: sourceMessage.uid,
        });
        heldUid = sourceMessage.uid;
        break;
      }
    }

    if (resolveSender && email.from) {
      try {
        const sender = await resolveSender(email.from.address);
        if (sender) email = { ...email, sender };
      } catch {
        logger.warn("Inbound email sender resolution failed", {
          messageKey: sha256Hex(email.messageId),
        });
      }
    }

    let acknowledged = false;
    try {
      acknowledged = (await publish(email)).status === "answered";
    } catch {
      // Publishing failures are retried from the durable mailbox cursor.
    }

    if (!acknowledged) {
      logger.warn("Inbound email event was not acknowledged", {
        messageKey: sha256Hex(email.messageId),
      });
      heldUid = sourceMessage.uid;
      break;
    }

    await cursor.set("cursor", cursorAt(sourceMessage.uid));
    cursorUid = sourceMessage.uid;
    processed += 1;
    logger.debug("Inbound email event published", {
      messageKey: sha256Hex(email.messageId),
    });
  }

  if (heldUid === undefined) hold?.cleared();
  else hold?.stoppedAt(heldUid);

  if (pruneSourceLocators) {
    try {
      await pruneSourceLocators();
    } catch {
      logger.warn("Inbound email source locator retention failed");
    }
  }

  return processed;
}

export async function parseInboundEmail(
  sourceMessage: InboundEmailSourceMessage,
  sourceRef: string,
): Promise<InboundEmail> {
  const parsed = await simpleParser(Buffer.from(sourceMessage.source), {
    skipImageLinks: true,
  });
  const [from] = addresses(parsed.from);
  const messageId = messageIdOrSynthetic(
    parsed.messageId,
    sourceMessage.source,
  );
  // Without one, an answer goes to the sender.
  const replyTo = addresses(parsed.replyTo).find(({ address }) =>
    REACHABLE_DOMAIN.test(address),
  );
  const references = normalizeReferences(parsed.references);
  const html = typeof parsed.html === "string" ? parsed.html : undefined;
  const email: InboundEmail = {
    messageId,
    sourceRef,
    ...(sourceMessage.threadId ? { threadId: sourceMessage.threadId } : {}),
    ...(from ? { from } : {}),
    ...(replyTo ? { replyTo } : {}),
    to: addresses(parsed.to),
    subject: parsed.subject ?? "",
    receivedAt: sourceMessage.receivedAt.toISOString(),
    text: parsed.text ?? "",
    ...(html ? { html } : {}),
    headers: {
      ...optionalHeader(
        parsed.headerLines,
        "list-unsubscribe",
        "listUnsubscribe",
      ),
      ...optionalHeader(parsed.headerLines, "list-id", "listId"),
      ...optionalHeader(parsed.headerLines, "auto-submitted", "autoSubmitted"),
      ...optionalHeader(
        parsed.headerLines,
        "x-auto-response-suppress",
        "autoResponseSuppress",
      ),
      ...optionalHeader(parsed.headerLines, "precedence", "precedence"),
      ...(parsed.inReplyTo?.trim()
        ? { inReplyTo: parsed.inReplyTo.trim() }
        : {}),
      ...(references.length > 0 ? { references } : {}),
    },
  };
  return inboundEmailSchema.parse(email);
}

function messageIdOrSynthetic(
  messageId: string | undefined,
  source: Uint8Array,
): string {
  const normalized = messageId?.trim();
  if (normalized) return normalized;
  const sourceBase64 = Buffer.from(source).toString("base64");
  return `<synthetic-${sha256Hex(sourceBase64)}@brains.local>`;
}

function addresses(
  value: AddressObject | AddressObject[] | undefined,
): InboundEmailAddress[] {
  const addressObjects = value ? (Array.isArray(value) ? value : [value]) : [];
  return addressObjects.flatMap((addressObject) =>
    addressObject.value.flatMap((entry) => {
      if (entry.group) {
        return entry.group.flatMap((groupEntry) => toAddress(groupEntry));
      }
      return toAddress(entry);
    }),
  );
}

/** Ends in a domain mail can be sent to, which `root@localhost` does not. */
const REACHABLE_DOMAIN = /@[^\s@]+\.[^\s@]+$/;

function toAddress(value: {
  address?: string | undefined;
  name: string;
}): InboundEmailAddress[] {
  const address = writtenEmailAddressSchema.safeParse(
    value.address?.trim().toLowerCase(),
  );
  if (!address.success) return [];
  const name = value.name.trim();
  return [{ address: address.data, ...(name ? { name } : {}) }];
}

function normalizeReferences(input: string | string[] | undefined): string[] {
  return (typeof input === "string" ? [input] : (input ?? []))
    .map((reference) => reference.trim())
    .filter((reference) => reference.length > 0);
}

function optionalHeader(
  headerLines: HeaderLines,
  headerName: string,
  key:
    | "listUnsubscribe"
    | "listId"
    | "autoSubmitted"
    | "autoResponseSuppress"
    | "precedence",
): Partial<InboundEmail["headers"]> {
  const line = headerLines.find(
    (candidate) => candidate.key === headerName,
  )?.line;
  const separator = line?.indexOf(":") ?? -1;
  const value = separator >= 0 ? line?.slice(separator + 1).trim() : undefined;
  if (!value) return {};

  switch (key) {
    case "listUnsubscribe":
      return { listUnsubscribe: value };
    case "listId":
      return { listId: value };
    case "autoSubmitted":
      return { autoSubmitted: value };
    case "autoResponseSuppress":
      return { autoResponseSuppress: value };
    case "precedence":
      return { precedence: value };
  }
}
