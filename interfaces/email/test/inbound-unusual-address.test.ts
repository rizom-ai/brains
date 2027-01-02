import { describe, expect, it } from "bun:test";
import { type InboundEmail } from "@brains/contracts";
import { createPluginHarness } from "@brains/plugins/test";
import { createSilentLogger } from "@brains/test-utils";
import {
  type InboundEmailMailboxStatus,
  type InboundEmailSourceMessage,
} from "../src";
import {
  inboundEmailCursorSchema,
  intakeInboundEmail,
  type InboundEmailClient,
  type InboundEmailIntakeDependencies,
} from "../src/inbound-email";
import { readEmailSource } from "../src/source-reader";

const SUBJECT = "A commission";

function message(headers: string[]): InboundEmailSourceMessage {
  return {
    uid: 7,
    source: Buffer.from(
      [...headers, `Subject: ${SUBJECT}`, "", "Can you do it?", ""].join(
        "\r\n",
      ),
    ),
    receivedAt: new Date("2026-04-15T09:00:00.000Z"),
  };
}

function client(source: InboundEmailSourceMessage): InboundEmailClient {
  return {
    connect: async (): Promise<void> => undefined,
    selectMailbox: async (): Promise<InboundEmailMailboxStatus> => ({
      uidValidity: "1",
      uidNext: 8,
    }),
    findFirstUidSince: async (): Promise<undefined> => undefined,
    fetchMessages: async function* (): AsyncGenerator<
      InboundEmailSourceMessage,
      void,
      unknown
    > {
      yield source;
    },
    fetchMessage: async (): Promise<InboundEmailSourceMessage> => source,
    waitForChanges: async (): Promise<void> => undefined,
    disconnect: async (): Promise<void> => undefined,
  };
}

/** What triage is handed of a mailbox that holds one new message. */
async function intake(
  headers: string[],
  resolveSender?: InboundEmailIntakeDependencies["resolveSender"],
): Promise<InboundEmail[]> {
  const handed: InboundEmail[] = [];
  const cursor = createPluginHarness().getMockShell().getRuntimeState().scoped({
    namespace: "email.inbound.unusual-address-test",
    schema: inboundEmailCursorSchema,
  });
  await cursor.set("cursor", {
    mailbox: "INBOX",
    uidValidity: "1",
    lastUid: 6,
  });
  await intakeInboundEmail(
    client(message(headers)),
    { mailbox: "INBOX", uidValidity: "1", uidNext: 8 },
    {
      cursor,
      publish: async (email) => {
        handed.push(email);
        return { status: "answered", data: {} };
      },
      resolveSender,
      logger: createSilentLogger(),
    },
  );
  expect(await cursor.get("cursor")).toMatchObject({ lastUid: 7 });
  return handed;
}

const ANN = "From: Ann <ann@example.com>";
const BRAIN = "To: brain@example.com";

describe("a mail with an unusual address", () => {
  it.each([
    ["an ordinary one", "ann@example.com", "ann@example.com"],
    [
      "a domain with letters of its own",
      "ann@xn--mller-kva.de",
      "ann@müller.de",
    ],
    ["such a top-level domain", "ann@xn--e1afmkfd.xn--p1ai", "ann@пример.рф"],
    ["a name with such letters", "jörg@example.com", "jörg@example.com"],
    ["two dots in a row", "ann..b@docomo.ne.jp", "ann..b@docomo.ne.jp"],
    ["a sign few use", "prvs=1=ann@example.com", "prvs=1=ann@example.com"],
    ["a quoted name", '"ann b"@example.com', '"ann b"@example.com'],
    ["a domain without a dot", "root@localhost", "root@localhost"],
    ["a server's address", "ann@[192.0.2.1]", "ann@[192.0.2.1]"],
  ])("from %s reaches triage", async (_name, written, address) => {
    const [email] = await intake([`From: Ann <${written}>`, BRAIN]);

    expect(email).toMatchObject({
      from: { name: "Ann", address },
      to: [{ address: "brain@example.com" }],
      subject: SUBJECT,
    });
  });

  it.each([
    ["no sender at all", []],
    ["a sender without an address", ["From: MAILER-DAEMON"]],
    ["a sender whose address is none", ["From: Ann <ann at example.com>"]],
  ])("with %s reaches triage, unresolved", async (_name, from) => {
    const asked: string[] = [];
    const [email] = await intake([...from, BRAIN], async (address) => {
      asked.push(address);
      return undefined;
    });

    expect(email?.subject).toBe(SUBJECT);
    expect(email).not.toHaveProperty("from");
    expect(asked).toEqual([]);
  });

  it("keeps every recipient that has an address", async () => {
    const [email] = await intake([
      ANN,
      "To: brain@example.com, Info <info@xn--mller-kva.de>, root@localhost, Bob <bob>",
    ]);

    expect(email?.to).toEqual([
      { address: "brain@example.com" },
      { name: "Info", address: "info@müller.de" },
      { address: "root@localhost" },
    ]);
  });

  it.each([
    ["root@localhost", undefined],
    ["root@localhost, desk@example.com", { address: "desk@example.com" }],
    ["jörg@müller.de", { address: "jörg@müller.de" }],
  ])(
    "takes a Reply-To of %s only when mail can go there",
    async (written, replyTo) => {
      const [email] = await intake([ANN, `Reply-To: ${written}`, BRAIN]);

      expect(email?.from?.address).toBe("ann@example.com");
      expect(email?.replyTo).toEqual(replyTo);
    },
  );

  it.each([
    [
      ["From: Jörg <jörg@müller.de>", "To: root@localhost"],
      { name: "Jörg", address: "jörg@müller.de" },
    ],
    [["From: MAILER-DAEMON", "To: root@localhost"], undefined],
  ])("can be opened from its item", async (headers, from) => {
    const opened = await readEmailSource(
      {
        host: "imap.example.com",
        port: 993,
        user: "inbox-user",
        password: "inbox-password",
        mailbox: "INBOX",
        pollMode: "idle",
        pollIntervalMs: 60_000,
      },
      () => client(message(headers)),
      {
        sourceRef: `imap:${"a".repeat(64)}`,
        mailbox: "INBOX",
        uidValidity: "1",
        uid: 7,
        recordedAt: "2026-04-15T09:00:00.000Z",
      },
      AbortSignal.timeout(1_000),
    );

    expect(opened).toMatchObject({
      kind: "available",
      message: { subject: SUBJECT, to: [{ address: "root@localhost" }] },
    });
    if (opened.kind === "available") expect(opened.message.from).toEqual(from);
  });
});
