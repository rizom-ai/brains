import { describe, expect, it, spyOn } from "bun:test";
import { createPluginHarness } from "@brains/plugins/test";
import type { ChannelDeliveryInput } from "@brains/plugins";
import { createEmailPlugin } from "./email-plugin";
import { formatSender } from "../src/smtp";
import type {
  EmailConfigInput,
  SmtpMessage,
  SmtpTransportFactory,
} from "../src";

const smtp = {
  host: "smtp.example.com",
  port: 587,
  user: "relay-user",
  password: "relay-password",
};

/** An SMTP relay that answers each attempt in turn: accepted, or an error
 * as nodemailer raises one. */
function relay(
  answers: Array<"ok" | { code?: string; responseCode?: number }>,
): {
  factory: SmtpTransportFactory;
  sent: SmtpMessage[];
  opened: unknown[];
} {
  const sent: SmtpMessage[] = [];
  const opened: unknown[] = [];
  const queue = [...answers];
  const factory: SmtpTransportFactory = (options) => {
    opened.push(options);
    return {
      verify: async (): Promise<void> => {
        throw new Error("Unexpected verification during delivery");
      },
      sendMail: async (message): Promise<{ messageId: string }> => {
        const answer = queue.shift() ?? "ok";
        if (answer !== "ok")
          throw Object.assign(
            new Error("relay said no to bea@example.com"),
            answer,
          );
        sent.push(message);
        return { messageId: `<m${sent.length}@relay>` };
      },
      close: (): void => {},
    };
  };
  return { factory, sent, opened };
}

async function provider(
  config: EmailConfigInput,
  factory: SmtpTransportFactory,
  profileName = "The Fourth",
  previous?: ReturnType<typeof createPluginHarness>,
  now: () => number = Date.now,
): Promise<{
  send: (input: ChannelDeliveryInput) => Promise<unknown>;
  harness: ReturnType<typeof createPluginHarness>;
}> {
  const harness = createPluginHarness();
  if (previous)
    spyOn(harness.getMockShell(), "getRuntimeState").mockReturnValue(
      previous.getMockShell().getRuntimeState(),
    );
  spyOn(harness.getMockShell(), "getProfile").mockReturnValue({
    name: profileName,
  });
  await harness.installPlugin(
    createEmailPlugin(config, {
      smtpTransportFactory: factory,
      retryDelayMs: 0,
      now,
    }),
  );
  await harness.finalizeRegistration();
  const delivery = harness
    .getMockShell()
    .getChannelRegistry()
    .getDeliveryProvider("email");
  if (!delivery) throw new Error("No email provider");
  return { send: (input) => delivery.send(input), harness };
}

const message: ChannelDeliveryInput = {
  recipient: "bea@example.com",
  subject: "Your brand report",
  text: "## Diagnosis",
  html: "<h2>Diagnosis</h2>",
  replyTo: "hello@example.com",
  idempotencyKey: "quiz-report:1",
  sensitivity: "secret",
};

describe("sending through an SMTP relay", () => {
  it("sends as the brain, under its own name, over the relay it is given", async () => {
    const { factory, sent, opened } = relay(["ok"]);
    const { send } = await provider(
      { transport: "smtp", smtp, from: "Rizom Rover <brains@example.com>" },
      factory,
    );
    expect(await send(message)).toEqual({
      status: "sent",
      providerDeliveryId: "<m1@relay>",
    });
    expect(opened).toEqual([
      {
        host: "smtp.example.com",
        port: 587,
        secure: false,
        requireTLS: true,
        auth: { user: "relay-user", pass: "relay-password" },
      },
    ]);
    expect(sent).toEqual([
      {
        from: { name: "The Fourth", address: "brains@example.com" },
        to: "bea@example.com",
        subject: "Your brand report",
        text: "## Diagnosis",
        html: "<h2>Diagnosis</h2>",
        replyTo: "hello@example.com",
      },
    ]);
  });

  it("uses implicit TLS on port 465, and carries reply threading as headers", async () => {
    const { factory, sent, opened } = relay(["ok"]);
    const { send } = await provider(
      {
        transport: "smtp",
        smtp: { ...smtp, port: 465 },
        from: "brains@example.com",
      },
      factory,
    );
    await send({
      ...message,
      replyTo: undefined,
      html: undefined,
      threading: { inReplyTo: "<a@x>", references: ["<a@x>", "<b@x>"] },
    });
    expect(opened).toMatchObject([{ port: 465, secure: true }]);
    expect(sent[0]).toEqual({
      from: { name: "The Fourth", address: "brains@example.com" },
      to: "bea@example.com",
      subject: "Your brand report",
      text: "## Diagnosis",
      headers: { "In-Reply-To": "<a@x>", References: "<a@x> <b@x>" },
    });
  });

  it("tries again after a temporary refusal or a DNS failure, then sends", async () => {
    const { factory, sent } = relay([
      { responseCode: 451 },
      { code: "EDNS" },
      "ok",
    ]);
    const { send } = await provider(
      { transport: "smtp", smtp, from: "brains@example.com" },
      factory,
    );
    expect(await send(message)).toMatchObject({ status: "sent" });
    expect(sent).toHaveLength(1);
  });

  it("fails at once on a permanent refusal, naming its code and nothing it was sent", async () => {
    const { factory, sent } = relay([{ responseCode: 550 }, "ok"]);
    const { send, harness } = await provider(
      { transport: "smtp", smtp, from: "brains@example.com" },
      factory,
    );
    const warn = spyOn(harness.getMockShell().getLogger(), "warn");
    expect(await send(message)).toEqual({
      status: "failed",
      failureCode: "smtp_550",
    });
    expect(sent).toEqual([]);
    expect(JSON.stringify(warn.mock.calls)).not.toContain("bea@example.com");
  });

  it.each(["ETIMEDOUT", "ECONNECTION", "ECONNRESET", "ESOCKET"])(
    "does not send again when acceptance is uncertain (%s)",
    async (code) => {
      const { factory, sent } = relay([{ code }, "ok"]);
      const { send } = await provider(
        { transport: "smtp", smtp, from: "brains@example.com" },
        factory,
      );
      expect(await send(message)).toEqual({
        status: "failed",
        failureCode: "smtp_delivery_unconfirmed",
      });
      expect(sent).toEqual([]);
    },
  );

  it("gives up after three temporary refusals", async () => {
    const { factory, sent } = relay([
      { responseCode: 421 },
      { responseCode: 451 },
      { responseCode: 450 },
      "ok",
    ]);
    const { send } = await provider(
      { transport: "smtp", smtp, from: "brains@example.com" },
      factory,
    );
    expect(await send(message)).toEqual({
      status: "failed",
      failureCode: "smtp_450",
    });
    expect(sent).toEqual([]);
  });

  it("holds an unconfirmed message across caller retries and worker restarts", async () => {
    const { factory, opened } = relay([{ code: "ECONNRESET" }, "ok"]);
    const config = {
      transport: "smtp",
      smtp,
      from: "brains@example.com",
    } as const;
    const first = await provider(config, factory);
    const uncertain = {
      status: "failed",
      failureCode: "smtp_delivery_unconfirmed",
    };
    expect(await first.send(message)).toEqual(uncertain);
    const second = await provider(config, factory, "The Fourth", first.harness);
    expect(await second.send(message)).toEqual(uncertain);
    expect(opened).toHaveLength(1);
    expect(
      await second.send({ ...message, idempotencyKey: "quiz-report:2" }),
    ).toMatchObject({ status: "sent" });
  });

  it("sends once under concurrent delivery, rejects changed content and expires the receipt", async () => {
    const { factory, opened, sent } = relay([]);
    let now = 10_000;
    const { send } = await provider(
      { transport: "smtp", smtp, from: "brains@example.com" },
      factory,
      "The Fourth",
      undefined,
      () => now,
    );
    const deliveries = await Promise.all([send(message), send(message)]);
    expect(deliveries).toContainEqual(
      expect.objectContaining({ status: "sent" }),
    );
    expect(await send(message)).toMatchObject({ status: "sent" });
    expect(await send({ ...message, text: "A different report" })).toEqual({
      status: "failed",
      failureCode: "smtp_idempotency_conflict",
    });
    expect(opened).toHaveLength(1);
    now += 86_400_000;
    expect(await send(message)).toMatchObject({ status: "sent" });
    expect(sent).toHaveLength(2);
  });

  it("leaves a refused message eligible for a later caller attempt", async () => {
    const { factory, opened } = relay([{ responseCode: 550 }, "ok"]);
    const { send } = await provider(
      { transport: "smtp", smtp, from: "brains@example.com" },
      factory,
    );
    expect(await send(message)).toMatchObject({ failureCode: "smtp_550" });
    expect(await send(message)).toMatchObject({ status: "sent" });
    expect(opened).toHaveLength(2);
  });

  it("registers no sender without the relay's host or a From address", async () => {
    const { factory } = relay([]);
    const configs: EmailConfigInput[] = [
      { transport: "smtp", from: "brains@example.com" },
      { transport: "smtp", smtp, from: "" },
      {
        transport: "smtp",
        smtp: { ...smtp, host: "" },
        from: "brains@example.com",
      },
    ];
    for (const config of configs) {
      const harness = createPluginHarness();
      await harness.installPlugin(
        createEmailPlugin(config, { smtpTransportFactory: factory }),
      );
      await harness.finalizeRegistration();
      expect(
        harness
          .getMockShell()
          .getChannelRegistry()
          .getDeliveryProvider("email"),
      ).toBeUndefined();
    }
  });
});

describe("the brain's name on its mail", () => {
  it("keeps a name with punctuation or in another script whole, on one line", async () => {
    const cases: Array<[string, string]> = [
      ["Sam, Becca & Co.", "Sam, Becca & Co."],
      ["第四", "第四"],
      ["Line\r\nBcc: x@y.z", "Line Bcc: x@y.z"],
    ];
    for (const [name, expected] of cases) {
      const { factory, sent } = relay(["ok"]);
      const { send } = await provider(
        { transport: "smtp", smtp, from: "brains@example.com" },
        factory,
        name,
      );
      await send(message);
      expect(sent[0]?.from).toEqual({
        name: expected,
        address: "brains@example.com",
      });
    }
  });

  it("is quoted in the header Resend is given when the name needs it", () => {
    expect(formatSender({ name: "The Fourth", address: "a@b.c" })).toBe(
      "The Fourth <a@b.c>",
    );
    expect(formatSender({ name: "第四", address: "a@b.c" })).toBe(
      "第四 <a@b.c>",
    );
    expect(formatSender({ name: 'Sam, "B" & Co.', address: "a@b.c" })).toBe(
      '"Sam, \\"B\\" & Co." <a@b.c>',
    );
    expect(formatSender({ name: "", address: "a@b.c" })).toBe("a@b.c");
  });

  it("keeps the configured sender when the brain has no name", async () => {
    const { factory, sent } = relay(["ok"]);
    const { send } = await provider(
      { transport: "smtp", smtp, from: "Rizom Rover <brains@example.com>" },
      factory,
      "  ",
    );
    await send(message);
    expect(sent[0]?.from).toEqual({
      name: "Rizom Rover",
      address: "brains@example.com",
    });
  });
});
