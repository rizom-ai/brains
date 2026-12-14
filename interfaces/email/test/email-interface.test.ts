import { describe, expect, it, mock } from "bun:test";
import { emailSourceReadContract } from "@brains/contracts";
import { createPluginHarness } from "@brains/plugins/test";
import { answerInboundEmail, createEmailPlugin } from "./email-plugin";
import { createMockLogger } from "@brains/test-utils";

import {
  type EmailImapConfig,
  type InboundEmailClient,
  type InboundEmailSourceMessage,
  shouldRedactDelivery,
} from "../src";
import { emailEnvSchema } from "../src/env-schema";

async function waitForAbort(signal: AbortSignal): Promise<void> {
  await new Promise<void>((resolve) => {
    if (signal.aborted) {
      resolve();
      return;
    }
    signal.addEventListener("abort", () => resolve(), { once: true });
  });
}

const imapConfig: EmailImapConfig = {
  host: "imap.example.com",
  port: 993,
  user: "inbox-user",
  password: "inbox-password",
  mailbox: "Private Inbox",
  pollMode: "idle",
  pollIntervalMs: 60_000,
};

describe("EmailInterface", () => {
  it("owns Email metadata and registers a provider only with a configured transport", async () => {
    const configuredHarness = createPluginHarness();
    const configured = createEmailPlugin({
      transport: "resend",
      apiKey: "resend-key",
      from: "Rover <setup@example.com>",
    });
    await configuredHarness.installPlugin(configured);
    await configuredHarness.finalizeRegistration();
    expect(configured.type).toBe("interface");
    expect(
      configuredHarness.getMockShell().getChannelRegistry().listDescriptors(),
    ).toEqual([
      {
        type: "email",
        displayName: "Email",
        subjectLabel: "Email address",
        subjectPattern: {
          source: "^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$",
          flags: "i",
        },
        manualDelivery: true,
      },
    ]);
    const provider = configuredHarness
      .getMockShell()
      .getChannelRegistry()
      .getDeliveryProvider("email");
    expect(await provider?.isAvailable()).toBe(true);

    const disabledHarness = createPluginHarness();
    await disabledHarness.installPlugin(createEmailPlugin());
    await disabledHarness.finalizeRegistration();
    expect(
      disabledHarness
        .getMockShell()
        .getChannelRegistry()
        .getDescriptor("email"),
    ).toBeDefined();
    expect(
      disabledHarness
        .getMockShell()
        .getChannelRegistry()
        .getDeliveryProvider("email"),
    ).toBeUndefined();
    expect(
      disabledHarness.getMockShell().getDaemonRegistry().getByPlugin("email"),
    ).toHaveLength(0);
  });

  it("validates inbound config and applies polling defaults", async () => {
    expect(() =>
      createEmailPlugin({
        imap: { ...imapConfig, port: 0 },
      }),
    ).toThrow(/Invalid plugin config for email/);
    expect(() =>
      createEmailPlugin({
        imap: { ...imapConfig, pollIntervalMs: 0 },
      }),
    ).toThrow(/Invalid plugin config for email/);

    const client: InboundEmailClient = {
      connect: mock(async () => {}),
      selectMailbox: mock(async () => ({ uidValidity: "1", uidNext: 1 })),
      findFirstUidSince: async (): Promise<number | undefined> => undefined,
      fetchMessages: async function* (): AsyncGenerator<
        InboundEmailSourceMessage,
        void,
        unknown
      > {},
      waitForChanges: waitForAbort,
      disconnect: mock(async () => {}),
    };
    const imapClientFactory = mock(
      (_config: EmailImapConfig): InboundEmailClient => client,
    );
    const harness = createPluginHarness();
    answerInboundEmail(harness);
    await harness.installPlugin(
      createEmailPlugin(
        {
          imap: {
            host: imapConfig.host,
            port: String(imapConfig.port),
            user: imapConfig.user,
            password: imapConfig.password,
            pollIntervalMs: String(imapConfig.pollIntervalMs),
          },
        },
        { imapClientFactory },
      ),
    );

    await harness.getMockShell().getDaemonRegistry().startPlugin("email");

    expect(imapClientFactory).toHaveBeenCalledWith({
      ...imapConfig,
      mailbox: "INBOX",
    });
    expect(client.selectMailbox).toHaveBeenCalledWith("INBOX");
    await harness.getMockShell().getDaemonRegistry().stopPlugin("email");
  });

  it("connects, selects the mailbox, and disconnects without logging secrets", async () => {
    const lifecycle: string[] = [];
    const client: InboundEmailClient = {
      connect: mock(async () => {
        lifecycle.push("connect");
      }),
      selectMailbox: mock(async () => {
        lifecycle.push("select");
        return { uidValidity: "1", uidNext: 1 };
      }),
      findFirstUidSince: async (): Promise<number | undefined> => undefined,
      fetchMessages: async function* (): AsyncGenerator<
        InboundEmailSourceMessage,
        void,
        unknown
      > {},
      waitForChanges: waitForAbort,
      disconnect: mock(async () => {
        lifecycle.push("disconnect");
      }),
    };
    const logger = createMockLogger();
    const harness = createPluginHarness({ logger });
    answerInboundEmail(harness);
    await harness.installPlugin(
      createEmailPlugin(
        { imap: imapConfig },
        { imapClientFactory: (): InboundEmailClient => client },
      ),
    );
    const registry = harness.getMockShell().getDaemonRegistry();

    expect(registry.getByPlugin("email")).toHaveLength(1);
    await registry.startPlugin("email");
    await registry.stopPlugin("email");

    expect(lifecycle).toEqual(["connect", "select", "disconnect"]);
    expect(client.selectMailbox).toHaveBeenCalledWith("Private Inbox");
    expect(logger.info).toHaveBeenNthCalledWith(
      1,
      "Inbound email listener connected",
    );
    expect(logger.info).toHaveBeenNthCalledWith(
      2,
      "Inbound email listener disconnected",
    );
    expect(logger.info).toHaveBeenCalledTimes(2);
  });

  it("retries IMAP startup errors without exposing the transport cause", async () => {
    const leakedError = Object.values(imapConfig).join("|");
    const disconnect = mock(async () => {});
    const client: InboundEmailClient = {
      connect: mock(async () => {
        throw new Error(leakedError);
      }),
      selectMailbox: mock(async () => ({ uidValidity: "1", uidNext: 1 })),
      findFirstUidSince: async (): Promise<number | undefined> => undefined,
      fetchMessages: async function* (): AsyncGenerator<
        InboundEmailSourceMessage,
        void,
        unknown
      > {},
      waitForChanges: waitForAbort,
      disconnect,
    };
    const logger = createMockLogger();
    const harness = createPluginHarness({ logger });
    answerInboundEmail(harness);
    await harness.installPlugin(
      createEmailPlugin(
        { imap: imapConfig },
        {
          imapClientFactory: (): InboundEmailClient => client,
          inboundSleep: async (_milliseconds, signal): Promise<void> =>
            waitForAbort(signal),
        },
      ),
    );
    const registry = harness.getMockShell().getDaemonRegistry();

    await registry.startPlugin("email");
    expect(disconnect).toHaveBeenCalledTimes(1);
    expect(logger.warn).toHaveBeenCalledWith(
      "Inbound email initial connection failed; reconnecting",
    );
    const daemonName = registry.getByPlugin("email")[0]?.name;
    expect(daemonName).toBeDefined();
    expect(await registry.checkHealth(daemonName ?? "")).toMatchObject({
      status: "error",
      message: "Inbound email listener awaiting connection",
    });
    await registry.stopPlugin("email");

    for (const value of [
      imapConfig.host,
      imapConfig.user,
      imapConfig.password,
      imapConfig.mailbox,
    ]) {
      expect(logger.warn).not.toHaveBeenCalledWith(
        expect.stringContaining(value),
      );
    }
  });

  it("surfaces a fixed error when IMAP disconnect fails", async () => {
    const leakedError = Object.values(imapConfig).join("|");
    const client: InboundEmailClient = {
      connect: mock(async () => {}),
      selectMailbox: mock(async () => ({ uidValidity: "1", uidNext: 1 })),
      findFirstUidSince: async (): Promise<number | undefined> => undefined,
      fetchMessages: async function* (): AsyncGenerator<
        InboundEmailSourceMessage,
        void,
        unknown
      > {},
      waitForChanges: waitForAbort,
      disconnect: mock(async () => {
        throw new TypeError(leakedError);
      }),
    };
    const harness = createPluginHarness();
    answerInboundEmail(harness);
    await harness.installPlugin(
      createEmailPlugin(
        { imap: imapConfig },
        { imapClientFactory: (): InboundEmailClient => client },
      ),
    );
    const registry = harness.getMockShell().getDaemonRegistry();

    await registry.startPlugin("email");
    const stopError = await registry.stopPlugin("email").then(
      (): undefined => undefined,
      (error: unknown): unknown => error,
    );

    expect(stopError).toBeInstanceOf(Error);
    expect(stopError).toHaveProperty(
      "message",
      "Inbound email listener failed to disconnect",
    );
    expect(String(stopError)).not.toContain(leakedError);
  });

  it("declares only inbound IMAP credentials as environment variables", () => {
    const inboundDeclarations = emailEnvSchema.filter((declaration) =>
      declaration.name.startsWith("IMAP_"),
    );

    expect(inboundDeclarations).toEqual([
      expect.objectContaining({ name: "IMAP_USER", sensitive: true }),
      expect.objectContaining({ name: "IMAP_PASSWORD", sensitive: true }),
    ]);
    expect(
      inboundDeclarations.every((declaration) => declaration.required !== true),
    ).toBe(true);
    expect(emailEnvSchema.map((declaration) => declaration.name)).not.toEqual(
      expect.arrayContaining([
        "IMAP_HOST",
        "IMAP_PORT",
        "IMAP_MAILBOX",
        "IMAP_POLL_MODE",
        "IMAP_POLL_INTERVAL_MS",
      ]),
    );
  });

  // Contact alerts and other background jobs send from the worker, which
  // runs no listeners: it gets the Email channel and its sender, and nothing
  // of the mailbox.
  it("registers only its channel and sender in the worker", async () => {
    const fetchImpl = mock(
      async (_input: string | URL | Request) =>
        new Response(JSON.stringify({ id: "resend_worker" }), { status: 200 }),
    );
    const imapClientFactory = mock((): InboundEmailClient => {
      throw new Error("The worker must not open the mailbox");
    });
    const harness = createPluginHarness();
    const email = createEmailPlugin(
      {
        transport: "resend",
        apiKey: "resend-key",
        from: "Rover <setup@example.com>",
        imap: imapConfig,
      },
      { fetchImpl, imapClientFactory },
    );

    await email.registerChannelsForExecution?.(harness.getMockShell(), {
      executionOnly: true,
    });
    // The shell finalizes its registries once every plugin has registered.
    const channels = harness.getMockShell().getChannelRegistry();
    channels.finalize();
    expect(channels.getDescriptor("email")?.displayName).toBe("Email");
    expect(
      await channels.getDeliveryProvider("email")?.send({
        recipient: "owner@example.com",
        subject: "A note arrived",
        text: "Someone wrote to you.",
        idempotencyKey: "contact-alert-1",
        sensitivity: "normal",
      }),
    ).toEqual({ status: "sent", providerDeliveryId: "resend_worker" });
    expect(
      harness.getMockShell().getDaemonRegistry().getByPlugin("email"),
    ).toHaveLength(0);
    expect(
      harness
        .getMockShell()
        .getMessageBus()
        .getHandlerCount(emailSourceReadContract.name),
    ).toBe(0);
    expect(imapClientFactory).not.toHaveBeenCalled();
  });

  it("sends through the registered delivery provider", async () => {
    const fetchImpl = mock(
      async (_input: string | URL | Request) =>
        new Response(JSON.stringify({ id: "resend_123" }), { status: 200 }),
    );
    const harness = createPluginHarness();

    await harness.installPlugin(
      createEmailPlugin(
        {
          transport: "resend",
          apiKey: "resend-key",
          from: "Rover <setup@example.com>",
        },
        { fetchImpl },
      ),
    );
    await harness.finalizeRegistration();

    const provider = harness
      .getMockShell()
      .getChannelRegistry()
      .getDeliveryProvider("email");
    const result = await provider?.send({
      recipient: "user@example.com",
      subject: "Set up your Rover",
      text: "Open the setup link.",
      html: "<p>Open the setup link.</p>",
      idempotencyKey: "invitation_attempt_1",
      sensitivity: "normal",
    });

    expect(result).toEqual({
      status: "sent",
      providerDeliveryId: "resend_123",
    });
    expect(fetchImpl).toHaveBeenCalledWith("https://api.resend.com/emails", {
      redirect: "error",
      method: "POST",
      headers: {
        Authorization: "Bearer resend-key",
        "Content-Type": "application/json",
        "Idempotency-Key": "invitation_attempt_1",
      },
      body: JSON.stringify({
        // Sent under the brain's own name, before the configured address.
        from: "Test Owner <setup@example.com>",
        to: "user@example.com",
        subject: "Set up your Rover",
        text: "Open the setup link.",
        html: "<p>Open the setup link.</p>",
      }),
    });
  });

  it("sends an answer to the reply-to address, and refuses one that is not an address", async () => {
    const fetchImpl = mock(
      async (_input: string | URL | Request) =>
        new Response(JSON.stringify({ id: "resend_alert_1" }), { status: 200 }),
    );
    const harness = createPluginHarness();
    await harness.installPlugin(
      createEmailPlugin(
        {
          transport: "resend",
          apiKey: "resend-key",
          from: "Rover <rover@example.com>",
        },
        { fetchImpl },
      ),
    );
    await harness.finalizeRegistration();
    const provider = harness
      .getMockShell()
      .getChannelRegistry()
      .getDeliveryProvider("email");
    expect(
      await provider?.send({
        recipient: "owner@example.com",
        subject: "New contact request",
        text: "Name: Ada",
        idempotencyKey: "contact-notification:1",
        sensitivity: "secret",
        replyTo: "ada@example.com",
      }),
    ).toEqual({ status: "sent", providerDeliveryId: "resend_alert_1" });
    expect(fetchImpl).toHaveBeenCalledWith("https://api.resend.com/emails", {
      redirect: "error",
      method: "POST",
      headers: {
        Authorization: "Bearer resend-key",
        "Content-Type": "application/json",
        "Idempotency-Key": "contact-notification:1",
      },
      body: JSON.stringify({
        from: "Test Owner <rover@example.com>",
        to: "owner@example.com",
        subject: "New contact request",
        text: "Name: Ada",
        reply_to: "ada@example.com",
      }),
    });
    expect(
      await provider?.send({
        recipient: "owner@example.com",
        subject: "New contact request",
        text: "Name: Ada",
        idempotencyKey: "contact-notification:2",
        sensitivity: "secret",
        replyTo: "ada@example.com\r\nBcc: other@example.com",
      }),
    ).toEqual({ status: "failed", failureCode: "email_delivery_failed" });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("maps ordered reply threading into Resend headers", async () => {
    const fetchImpl = mock(
      async (_input: string | URL | Request) =>
        new Response(JSON.stringify({ id: "resend_reply_1" }), { status: 200 }),
    );
    const harness = createPluginHarness();

    await harness.installPlugin(
      createEmailPlugin(
        {
          transport: "resend",
          apiKey: "resend-key",
          from: "Operator <operator@example.com>",
        },
        { fetchImpl },
      ),
    );
    await harness.finalizeRegistration();

    const provider = harness
      .getMockShell()
      .getChannelRegistry()
      .getDeliveryProvider("email");
    expect(
      await provider?.send({
        recipient: "sender@example.com",
        subject: "Re: Project update",
        text: "Thanks for the update.",
        idempotencyKey: "email-reply-1-revision-2",
        sensitivity: "secret",
        threading: {
          inReplyTo: "<message@example.com>",
          references: [
            "<root@example.com>",
            "<parent@example.com>",
            "<message@example.com>",
          ],
        },
      }),
    ).toEqual({
      status: "sent",
      providerDeliveryId: "resend_reply_1",
    });
    expect(fetchImpl).toHaveBeenCalledWith("https://api.resend.com/emails", {
      redirect: "error",
      method: "POST",
      headers: {
        Authorization: "Bearer resend-key",
        "Content-Type": "application/json",
        "Idempotency-Key": "email-reply-1-revision-2",
      },
      body: JSON.stringify({
        from: "Test Owner <operator@example.com>",
        to: "sender@example.com",
        subject: "Re: Project update",
        text: "Thanks for the update.",
        headers: {
          "In-Reply-To": "<message@example.com>",
          References:
            "<root@example.com> <parent@example.com> <message@example.com>",
        },
      }),
    });
    expect(
      await provider?.send({
        recipient: "sender@example.com",
        subject: "Re: Project update",
        text: "Unsafe threading must not send.",
        idempotencyKey: "email-reply-unsafe",
        sensitivity: "secret",
        threading: {
          inReplyTo: "<message@example.com>\r\nBcc: other@example.com",
          references: [],
        },
      }),
    ).toEqual({
      status: "failed",
      failureCode: "email_delivery_failed",
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("returns a generic failure without echoing secret message content", async () => {
    const fetchImpl = mock(
      async (_input: string | URL | Request) =>
        new Response(JSON.stringify({ message: "provider failed" }), {
          status: 500,
        }),
    );
    const harness = createPluginHarness();

    await harness.installPlugin(
      createEmailPlugin(
        {
          transport: "resend",
          apiKey: "resend-key",
          from: "Rover <setup@example.com>",
        },
        { fetchImpl },
      ),
    );
    await harness.finalizeRegistration();

    const provider = harness
      .getMockShell()
      .getChannelRegistry()
      .getDeliveryProvider("email");
    const result = await provider?.send({
      recipient: "user@example.com",
      subject: "Set up your Rover",
      text: "SECRET_SETUP_URL",
      idempotencyKey: "attempt_1",
      sensitivity: "secret",
    });

    // The provider's status names the failure; its message never travels.
    expect(result).toEqual({
      status: "failed",
      failureCode: "resend_http_500",
    });
    expect(JSON.stringify(result)).not.toContain("SECRET_SETUP_URL");
    expect(JSON.stringify(result)).not.toContain("provider failed");
  });

  it("names a refusal by the provider's error name, without its message", async () => {
    const fetchImpl = mock(
      async (_input: string | URL | Request) =>
        new Response(
          JSON.stringify({
            statusCode: 403,
            name: "validation_error",
            message:
              "The example.com domain is not verified for user@example.com",
          }),
          { status: 403 },
        ),
    );
    const harness = createPluginHarness();
    await harness.installPlugin(
      createEmailPlugin(
        {
          transport: "resend",
          apiKey: "resend-key",
          from: "Rover <setup@example.com>",
        },
        { fetchImpl },
      ),
    );
    await harness.finalizeRegistration();
    const provider = harness
      .getMockShell()
      .getChannelRegistry()
      .getDeliveryProvider("email");

    const result = await provider?.send({
      recipient: "user@example.com",
      subject: "New contact request",
      text: "A contact request is saved.",
      idempotencyKey: "contact-notification:contact-1",
      sensitivity: "secret",
    });

    expect(result).toEqual({
      status: "failed",
      failureCode: "resend_validation_error",
    });
    expect(JSON.stringify(result)).not.toContain("user@example.com");
  });

  it("logs neither the recipient nor the subject of a failed secret delivery", async () => {
    const fetchImpl = mock(
      async (_input: string | URL | Request) =>
        new Response(JSON.stringify({ message: "provider failed" }), {
          status: 500,
        }),
    );
    const failedDelivery = async (
      sensitivity: "normal" | "secret",
    ): Promise<ReturnType<typeof createMockLogger>> => {
      const logger = createMockLogger();
      const harness = createPluginHarness({ logger });
      await harness.installPlugin(
        createEmailPlugin(
          {
            transport: "resend",
            apiKey: "resend-key",
            from: "Rover <alerts@example.com>",
          },
          { fetchImpl },
        ),
      );
      await harness.finalizeRegistration();
      await harness
        .getMockShell()
        .getChannelRegistry()
        .getDeliveryProvider("email")
        ?.send({
          recipient: "operator@example.com",
          subject: "Database health check failed",
          text: "The primary database did not answer.",
          idempotencyKey: "recurring-alert:episode",
          sensitivity,
        });
      return logger;
    };
    const mentioning = (
      text: string,
    ): { asymmetricMatch(value: unknown): boolean } => ({
      asymmetricMatch: (value: unknown): boolean =>
        JSON.stringify(value ?? null).includes(text),
    });

    const normal = await failedDelivery("normal");
    const secret = await failedDelivery("secret");

    // A normal failure names its recipient and subject, so the check can fail.
    expect(normal.warn).toHaveBeenCalledWith(
      "Email delivery failed",
      expect.objectContaining({
        to: "operator@example.com",
        subject: "Database health check failed",
      }),
    );
    expect(secret.warn).toHaveBeenCalledWith(
      "Email delivery failed for a secret message",
      { failureCode: "resend_http_500" },
    );
    for (const text of ["operator@example.com", "Database health check"]) {
      for (const method of [
        secret.debug,
        secret.info,
        secret.warn,
        secret.error,
      ]) {
        expect(method).not.toHaveBeenCalledWith(mentioning(text));
        expect(method).not.toHaveBeenCalledWith(
          mentioning(text),
          expect.anything(),
        );
        expect(method).not.toHaveBeenCalledWith(
          expect.anything(),
          mentioning(text),
        );
      }
    }
  });

  it("redacts failed deliveries unless the caller stated they are normal", () => {
    // Only an explicit opt-out logs the address; an absent value must not.
    expect(shouldRedactDelivery("normal")).toBe(false);
    expect(shouldRedactDelivery("secret")).toBe(true);
    expect(shouldRedactDelivery(undefined)).toBe(true);
  });
});

describe("empty transport env interpolation", () => {
  // Unset MAIL_* vars interpolate to empty strings in brain.yaml.
  // Optional outbound settings must then read as absent so the inbound IMAP
  // half still boots (the documented inbound-only posture).
  it("boots inbound-only when optional outbound settings are empty strings", () => {
    expect(() =>
      createEmailPlugin({
        transport: "resend",
        apiKey: "",
        from: "",
        imap: imapConfig,
      }),
    ).not.toThrow();
  });
});
