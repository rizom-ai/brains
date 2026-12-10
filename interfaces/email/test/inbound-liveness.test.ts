import { describe, expect, it } from "bun:test";
import { createPluginHarness } from "@brains/plugins/test";
import { answerInboundEmail, createEmailPlugin } from "./email-plugin";
import { waitUntil } from "@brains/test-utils";

import {
  type EmailImapConfig,
  type InboundEmailClient,
  type InboundEmailMailboxStatus,
  type InboundEmailSourceMessage,
} from "../src";
import {
  inboundEmailBackoffMs,
  type InboundEmailSleep,
} from "../src/inbound-supervisor";

const config: EmailImapConfig = {
  host: "imap.example.com",
  port: 993,
  user: "inbox-user",
  password: "inbox-password",
  mailbox: "INBOX",
  pollMode: "idle",
  pollIntervalMs: 25_000,
};

function livenessClient(options: {
  name: string;
  events: string[];
  connectFailure?: boolean | undefined;
  idleFailure?: boolean | undefined;
  fetchFailureAfter?: number | undefined;
}): InboundEmailClient {
  let fetchCount = 0;
  return {
    connect: async (): Promise<void> => {
      options.events.push(`${options.name}:connect`);
      if (options.connectFailure) {
        throw new Error("Connection unavailable");
      }
    },
    selectMailbox: async (): Promise<InboundEmailMailboxStatus> => {
      options.events.push(`${options.name}:select`);
      return { uidValidity: "1", uidNext: 1 };
    },
    findFirstUidSince: async (): Promise<number | undefined> => undefined,
    fetchMessages: async function* (): AsyncGenerator<
      InboundEmailSourceMessage,
      void,
      unknown
    > {
      options.events.push(`${options.name}:fetch`);
      fetchCount += 1;
      if (
        options.fetchFailureAfter !== undefined &&
        fetchCount > options.fetchFailureAfter
      ) {
        throw new Error("Connection closed");
      }
      const messages: InboundEmailSourceMessage[] = [];
      for (const message of messages) yield message;
    },
    waitForChanges: async (signal: AbortSignal): Promise<void> => {
      options.events.push(`${options.name}:idle`);
      if (options.idleFailure) {
        throw new Error("IDLE unavailable");
      }
      await new Promise<void>((resolve) => {
        if (signal.aborted) {
          resolve();
          return;
        }
        signal.addEventListener("abort", () => resolve(), { once: true });
      });
    },
    disconnect: async (): Promise<void> => {
      options.events.push(`${options.name}:disconnect`);
    },
  };
}

describe("inbound email liveness", () => {
  it("degrades to polling for one connection and restores IDLE after reconnect", async () => {
    const events: string[] = [];
    const sleeps: number[] = [];
    let clientCount = 0;
    const sleep: InboundEmailSleep = async (milliseconds) => {
      sleeps.push(milliseconds);
    };
    const harness = createPluginHarness();
    answerInboundEmail(harness);
    await harness.installPlugin(
      createEmailPlugin(
        { imap: config },
        {
          imapClientFactory: (): InboundEmailClient => {
            clientCount += 1;
            return livenessClient({
              name: `client-${clientCount}`,
              events,
              idleFailure: clientCount === 1,
              ...(clientCount === 1 ? { fetchFailureAfter: 1 } : {}),
            });
          },
          inboundSleep: sleep,
        },
      ),
    );
    const registry = harness.getMockShell().getDaemonRegistry();

    await registry.startPlugin("email");
    await waitUntil(
      () => events.includes("client-2:idle"),
      "the second client to reach IDLE",
    );
    await registry.stopPlugin("email");

    expect(sleeps).toEqual([config.pollIntervalMs, 1_000]);
    expect(events).toEqual([
      "client-1:connect",
      "client-1:select",
      "client-1:fetch",
      "client-1:idle",
      "client-1:fetch",
      "client-1:disconnect",
      "client-2:connect",
      "client-2:select",
      "client-2:fetch",
      "client-2:idle",
      "client-2:disconnect",
    ]);
  });

  it("retries failed initial connections inside the supervision loop", async () => {
    const events: string[] = [];
    const sleeps: number[] = [];
    let clientCount = 0;
    const harness = createPluginHarness();
    answerInboundEmail(harness);
    await harness.installPlugin(
      createEmailPlugin(
        { imap: config },
        {
          imapClientFactory: (): InboundEmailClient => {
            clientCount += 1;
            return livenessClient({
              name: `client-${clientCount}`,
              events,
              connectFailure: clientCount < 3,
            });
          },
          inboundSleep: async (milliseconds): Promise<void> => {
            sleeps.push(milliseconds);
          },
        },
      ),
    );
    const registry = harness.getMockShell().getDaemonRegistry();

    await registry.startPlugin("email");
    await waitUntil(
      () => events.includes("client-3:idle"),
      "the third client to reach IDLE after reconnect",
    );
    await registry.stopPlugin("email");

    expect(sleeps).toEqual([1_000, 2_000]);
    expect(events).toEqual([
      "client-1:connect",
      "client-1:disconnect",
      "client-2:connect",
      "client-2:disconnect",
      "client-3:connect",
      "client-3:select",
      "client-3:fetch",
      "client-3:idle",
      "client-3:disconnect",
    ]);
  });

  it("caps reconnect backoff", () => {
    expect(inboundEmailBackoffMs(0)).toBe(1_000);
    expect(inboundEmailBackoffMs(1)).toBe(2_000);
    expect(inboundEmailBackoffMs(5)).toBe(32_000);
    expect(inboundEmailBackoffMs(6)).toBe(60_000);
    expect(inboundEmailBackoffMs(100)).toBe(60_000);
  });
});
