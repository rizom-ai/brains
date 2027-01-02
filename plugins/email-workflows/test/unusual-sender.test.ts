import { describe, expect, it } from "bun:test";
import type { InboundEmail } from "@brains/contracts";
import { createSilentLogger } from "@brains/test-utils";
import {
  EmailTriageProcessor,
  mailItemAdapter,
  type MailClassifier,
  type MailItemProjection,
} from "../src";

const classified: MailClassifier = async () => ({
  decision: "retain",
  title: "A possible engagement",
  category: "opportunity",
  priority: "high",
  needsReply: true,
  requestedActions: ["Answer the question"],
  summary: "Somebody asks whether new work is possible.",
});

const unanswered: MailClassifier = async () => {
  throw new Error("No model");
};

/** The item that stands for a mail from this sender. */
async function triage(
  from: InboundEmail["from"],
  classify: MailClassifier,
): Promise<MailItemProjection | undefined> {
  const stored: MailItemProjection[] = [];
  const processor = new EmailTriageProcessor({
    repository: {
      get: async (): Promise<null> => null,
      create: async (projection): Promise<void> => {
        stored.push(projection);
      },
    },
    classify,
    automatedSenders: ["npmjs.com"],
    logger: createSilentLogger(),
    sleep: async (): Promise<void> => undefined,
  });
  const answer = await processor.process({
    messageId: "<unusual@example.com>",
    sourceRef: "imap:opaque-source",
    ...(from ? { from } : {}),
    to: [{ address: "root@localhost" }],
    subject: "A commission",
    receivedAt: "2026-04-15T09:00:00.000Z",
    text: "Can you do it?",
    headers: {},
  } satisfies InboundEmail);
  expect(answer).toEqual({ success: true });
  return stored[0];
}

describe("a mail from an unusual sender", () => {
  const long = `${"a".repeat(60)}.`.repeat(6);
  describe.each([
    ["with letters of its own", "jörg@müller.de", "Jörg Berg · müller.de"],
    ["without a dot in its domain", "jörg@localhost", "Jörg Berg · localhost"],
    ["longer than a domain can be", `jörg@${long}example.com`, undefined],
  ])("%s", (_name, address, senderLabel) => {
    it.each([
      ["classified", classified],
      ["unclassified", unanswered],
    ])("leaves an item when %s", async (_outcome, classify) => {
      const item = await triage({ name: "Jörg Berg", address }, classify);

      expect(
        mailItemAdapter.parseMailItemContent(item?.content ?? "").frontmatter
          .senderLabel,
      ).toBe(senderLabel);
    });
  });

  it.each([
    ["classified", classified, "A possible engagement"],
    ["unclassified", unanswered, "Unclassified email"],
  ])(
    "that names no address leaves an item when %s",
    async (_name, classify, title) => {
      const item = await triage(undefined, classify);

      const { frontmatter } = mailItemAdapter.parseMailItemContent(
        item?.content ?? "",
      );
      expect(frontmatter.title).toBe(title);
      expect(frontmatter).not.toHaveProperty("senderLabel");
    },
  );
});
