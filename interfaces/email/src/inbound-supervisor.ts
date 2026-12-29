import type { Logger } from "@brains/utils/logger";
import type {
  EmailImapConfig,
  InboundEmailClient,
  InboundEmailClientFactory,
  InboundEmailSelectedMailbox,
} from "./inbound-email";
import { inboundEmailMachine, type InboundEmailState } from "./inbound-machine";

const BASE_BACKOFF_MS = 1_000;
const MAX_BACKOFF_MS = 60_000;
/**
 * IMAP IDLE ends only when an email arrives, so a held email would wait for
 * the next one. While one is held the wait also ends on a timer: soon at
 * first, for the publish that failed in passing, then backing off to this cap.
 */
const HELD_RETRY_BASE_MS = 5_000;
const HELD_RETRY_MAX_MS = 5 * 60_000;

export type InboundEmailSleep = (
  milliseconds: number,
  signal: AbortSignal,
) => Promise<void>;

export interface InboundEmailSupervisorOptions {
  config: EmailImapConfig;
  createClient: InboundEmailClientFactory;
  intake: (
    client: InboundEmailClient,
    selection: InboundEmailSelectedMailbox,
  ) => Promise<number>;
  /** Whether the last intake stopped at an email it could not hand over. */
  isHeld?: (() => boolean) | undefined;
  logger: Logger;
  sleep?: InboundEmailSleep | undefined;
}

interface InboundEmailConnection {
  client: InboundEmailClient;
  selection: InboundEmailSelectedMailbox;
}

/** Owns the active IMAP client and its abortable IDLE/polling loop. */
export class InboundEmailSupervisor {
  private readonly options: InboundEmailSupervisorOptions;
  private readonly sleep: InboundEmailSleep;
  private state: InboundEmailState = "stopped";
  private connection: InboundEmailConnection | undefined;
  private controller: AbortController | undefined;
  private loop: Promise<void> | undefined;
  /** How this connection waits: as configured, until its IDLE fails. */
  private mode: EmailImapConfig["pollMode"];
  /** Connections lost since the last read that worked. */
  private lost = 0;
  /** Tries at the connection being made, on from those lost before it. */
  private tries = 0;
  /** Waits for the same held email. */
  private heldWaits = 0;

  constructor(options: InboundEmailSupervisorOptions) {
    this.options = options;
    this.sleep = options.sleep ?? abortableSleep;
    this.mode = options.config.pollMode;
  }

  isRunning(): boolean {
    return this.state !== "stopped";
  }

  isConnected(): boolean {
    return this.connection !== undefined;
  }

  async start(): Promise<void> {
    const connecting = inboundEmailMachine.next(this.state, "start");
    if (!connecting) return;

    this.state = connecting;
    this.mode = this.options.config.pollMode;
    this.lost = 0;
    this.tries = 0;
    this.heldWaits = 0;
    const controller = new AbortController();
    const { signal } = controller;
    this.controller = controller;
    let client: InboundEmailClient | undefined;
    try {
      client = this.options.createClient(this.options.config);
      const selection = await this.connect(client);
      if (isAborted(signal)) {
        await disconnectWithoutThrow(client);
        return;
      }
      this.connection = { client, selection };
      // The loop reads the backlog: after downtime that is every email since,
      // each one triaged, and nothing that starts after this daemon waits.
      this.take("read");
    } catch {
      if (client) await disconnectWithoutThrow(client);
      if (isAborted(signal)) return;
      this.options.logger.warn(
        "Inbound email initial connection failed; reconnecting",
      );
      this.take("lose");
    }
    this.loop = this.observeLoop(this.run(signal), signal);
  }

  async stop(): Promise<void> {
    const { controller, connection, loop } = this;
    this.controller = undefined;
    this.loop = undefined;
    this.state = inboundEmailMachine.next(this.state, "stop") ?? this.state;
    if (!controller && !connection && !loop) return;

    controller?.abort(new Error("Inbound email listener stopped"));
    let disconnectError: unknown;
    if (connection) {
      try {
        await connection.client.disconnect();
      } catch (error) {
        disconnectError = error;
      }
    }
    await loop;
    const latest = this.connection;
    if (latest && latest.client !== connection?.client) {
      try {
        await latest.client.disconnect();
      } catch (error) {
        disconnectError ??= error;
      }
    }
    this.connection = undefined;

    if (disconnectError) throw disconnectError;
  }

  private take(step: Parameters<typeof inboundEmailMachine.take>[1]): void {
    this.state = inboundEmailMachine.take(this.state, step);
  }

  private async run(signal: AbortSignal): Promise<void> {
    while (!isAborted(signal)) await this.advance(signal);
  }

  /** What the state the mailbox is in asks for, and the step it ends with. */
  private async advance(signal: AbortSignal): Promise<void> {
    const { connection } = this;
    if (this.state === "reconnecting" || !connection)
      return this.reconnect(signal);
    if (this.state === "reading") return this.read(connection, signal);
    if (this.state === "polling") return this.poll(connection, signal);
    return this.idle(connection, signal);
  }

  private async read(
    { client, selection }: InboundEmailConnection,
    signal: AbortSignal,
  ): Promise<void> {
    try {
      const processed = await this.options.intake(client, selection);
      this.lost = 0;
      // An email got through, so what is held now is a new failure.
      if (processed > 0) this.heldWaits = 0;
    } catch {
      if (isAborted(signal)) return;
      this.options.logger.warn("Inbound email polling failed; reconnecting");
      return this.lose(client);
    }
    if (!isAborted(signal)) this.wait();
  }

  /** Read: now it waits for the next email. */
  private wait(): void {
    if (this.mode !== "idle") return this.take("poll");
    this.take(this.options.isHeld?.() ? "hold" : "idle");
  }

  private async idle(
    { client }: InboundEmailConnection,
    signal: AbortSignal,
  ): Promise<void> {
    try {
      if (this.state === "holding") {
        await this.waitForChangesOrRetry(
          client,
          inboundEmailHeldRetryMs(this.heldWaits),
          signal,
        );
        this.heldWaits += 1;
      } else {
        this.heldWaits = 0;
        await client.waitForChanges(signal);
      }
    } catch {
      if (isAborted(signal)) return;
      this.mode = "interval";
      this.options.logger.warn(
        "Inbound email IDLE failed; falling back to interval polling",
      );
      return this.take("poll");
    }
    if (!isAborted(signal)) this.take("read");
  }

  private async poll(
    { client }: InboundEmailConnection,
    signal: AbortSignal,
  ): Promise<void> {
    try {
      await this.sleep(this.options.config.pollIntervalMs, signal);
    } catch {
      if (isAborted(signal)) return;
      this.options.logger.warn(
        "Inbound email polling wait failed; reconnecting",
      );
      return this.lose(client);
    }
    if (!isAborted(signal)) this.take("read");
  }

  private async lose(client: InboundEmailClient): Promise<void> {
    this.tries = this.lost;
    this.lost += 1;
    this.take("lose");
    await disconnectWithoutThrow(client);
    if (this.connection?.client === client) this.connection = undefined;
  }

  /** One try at a new connection, after the wait that belongs to it. */
  private async reconnect(signal: AbortSignal): Promise<void> {
    const retryInMs = inboundEmailBackoffMs(this.tries);
    this.options.logger.debug("Inbound email reconnect scheduled", {
      retryInMs,
    });
    await this.sleep(retryInMs, signal);
    if (isAborted(signal)) return;

    let client: InboundEmailClient | undefined;
    try {
      client = this.options.createClient(this.options.config);
      const selection = await this.connectAndIntake(client);
      if (isAborted(signal)) return await disconnectWithoutThrow(client);
      this.connection = { client, selection };
    } catch {
      if (client) await disconnectWithoutThrow(client);
      this.tries += 1;
      this.options.logger.warn("Inbound email reconnect failed");
      return;
    }
    this.mode = this.options.config.pollMode;
    this.wait();
  }

  /**
   * Waits for a new email, but no longer than retryInMs: a held email is
   * read again from the cursor even when the mailbox stays quiet.
   */
  private async waitForChangesOrRetry(
    client: InboundEmailClient,
    retryInMs: number,
    signal: AbortSignal,
  ): Promise<void> {
    const settled = new AbortController();
    const changes = client.waitForChanges(signal, settled.signal);
    const timer = this.sleep(
      retryInMs,
      AbortSignal.any([signal, settled.signal]),
    );
    // Whichever loses is ended below and has nobody left to tell.
    changes.catch(() => undefined);
    timer.catch(() => undefined);
    try {
      await Promise.race([changes, timer]);
    } finally {
      settled.abort();
    }
  }

  private async connect(
    client: InboundEmailClient,
  ): Promise<InboundEmailSelectedMailbox> {
    await client.connect();
    const mailbox = this.options.config.mailbox;
    const status = await client.selectMailbox(mailbox);
    return { mailbox, ...status };
  }

  private async connectAndIntake(
    client: InboundEmailClient,
  ): Promise<InboundEmailSelectedMailbox> {
    const selection = await this.connect(client);
    await this.options.intake(client, selection);
    return selection;
  }

  private observeLoop(loop: Promise<void>, signal: AbortSignal): Promise<void> {
    return loop.catch((): void => {
      if (isAborted(signal)) return;
      this.options.logger.error("Inbound email supervision stopped");
    });
  }
}

function isAborted(signal: AbortSignal): boolean {
  return signal.aborted;
}

export function inboundEmailBackoffMs(attempt: number): number {
  const exponent = Math.min(Math.max(0, Math.floor(attempt)), 6);
  return Math.min(MAX_BACKOFF_MS, BASE_BACKOFF_MS * 2 ** exponent);
}

/** How long a held email waits for its next try, absent new mail. */
export function inboundEmailHeldRetryMs(attempt: number): number {
  const exponent = Math.min(Math.max(0, Math.floor(attempt)), 6);
  return Math.min(HELD_RETRY_MAX_MS, HELD_RETRY_BASE_MS * 2 ** exponent);
}

async function disconnectWithoutThrow(
  client: InboundEmailClient,
): Promise<void> {
  try {
    await client.disconnect();
  } catch {
    // The reconnect path must continue without exposing transport errors.
  }
}

function abortableSleep(
  milliseconds: number,
  signal: AbortSignal,
): Promise<void> {
  if (signal.aborted) return Promise.reject(signal.reason);

  return new Promise((resolve, reject) => {
    const onAbort = (): void => {
      clearTimeout(timeout);
      reject(signal.reason);
    };
    const timeout = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, milliseconds);
    timeout.unref();
    signal.addEventListener("abort", onAbort, { once: true });
  });
}
