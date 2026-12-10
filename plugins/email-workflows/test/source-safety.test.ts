import { describe, expect, it } from "bun:test";
import type { InboundEmail } from "@brains/contracts";

import {
  COPIED_WORD_RUN_LENGTH,
  assertClassificationIsDerived,
  type RetainedMailClassification,
} from "../src";

const invitation: InboundEmail = {
  messageId: "<invite-2027@mozillafoundation.org>",
  sourceRef: "imap:opaque-source",
  threadId: "thread-fellowship-2027",
  from: {
    name: "Mozilla Foundation",
    address: "fellowships@mozillafoundation.org",
  },
  replyTo: { address: "interviews@mozillafoundation.org" },
  to: [{ name: "Jan Hein", address: "owner@example.net" }],
  subject: "Your 2027 Fellowship application",
  receivedAt: "2026-12-10T00:00:00.000Z",
  text: [
    "Hi Jan Hein,",
    "",
    "Thank you for applying to the Mozilla Foundation Fellowship.",
    "Interviews take place in Amsterdam",
    "on 15 January 2027.",
    "Please confirm your availability.",
    "",
    "Best regards,",
    "Mozilla Foundation",
  ].join("\n"),
  html: [
    "<p>Hi Jan Hein,</p>",
    "<p>Interviews take place in <b>Amsterdam</b> on <b>15 January 2027</b>.</p>",
    "<p>The panel will&nbsp;discuss your proposal for open civic infrastructure in depth.</p>",
    "<footer>Mozilla Foundation</footer>",
  ].join(""),
  headers: {
    listUnsubscribe: "<mailto:unsubscribe@mozillafoundation.org>",
    listId: "Fellowships <fellowships.mozillafoundation.org>",
    autoSubmitted: "no",
    precedence: "bulk",
  },
};

const paraphrase: RetainedMailClassification = {
  decision: "retain",
  title: "Fellowship interview invitation",
  category: "opportunity",
  priority: "high",
  needsReply: true,
  requestedActions: ["Confirm interview availability"],
  summary: "Invited to a fellowship interview; reply with availability.",
};

function check(classification: Partial<RetainedMailClassification>): void {
  assertClassificationIsDerived(invitation, {
    ...paraphrase,
    ...classification,
  });
}

describe("assertClassificationIsDerived", () => {
  it("names the copied-run threshold", () => {
    expect(COPIED_WORD_RUN_LENGTH).toBe(8);
  });

  describe("allows naming without copying", () => {
    it.each<[string, Partial<RetainedMailClassification>]>([
      ["a plain paraphrase", {}],
      [
        "an organization equal to the sender's name",
        {
          organization: "Mozilla Foundation",
        },
      ],
      [
        "a summary naming the city",
        {
          summary:
            "Invited to a fellowship interview in Amsterdam; reply with availability.",
        },
      ],
      [
        "a summary naming the organization",
        {
          summary: "The Mozilla Foundation invites me to an interview.",
        },
      ],
      [
        "a summary naming the date",
        {
          summary: "Interview on 15 January 2027; reply with availability.",
        },
      ],
      [
        "a summary naming organization, city and date",
        {
          organization: "Mozilla Foundation",
          summary:
            "Mozilla Foundation fellowship interview in Amsterdam on 15 January 2027.",
        },
      ],
      [
        "a short requested action echoing the body",
        {
          requestedActions: ["Please confirm your availability"],
        },
      ],
      [
        "a title using a few of the subject's words",
        {
          title: "2027 Fellowship application interview",
        },
      ],
      [
        "a summary with a seven-word run from the body",
        {
          summary:
            "Thanks for applying to the Mozilla Foundation Fellowship; interview follows.",
        },
      ],
      [
        "words like no and bulk that equal a header token",
        {
          summary: "No deadline given; not a bulk mailing.",
        },
      ],
    ])("%s", (_name, classification) => {
      expect(() => check(classification)).not.toThrow();
    });
  });

  describe("refuses copies", () => {
    it.each<[string, Partial<RetainedMailClassification>]>([
      [
        "a summary copying a full sentence of the text part",
        {
          summary:
            "Thank you for applying to the Mozilla Foundation Fellowship.",
        },
      ],
      [
        "a copied run that crosses line breaks, case and punctuation",
        {
          summary: "INTERVIEWS take place in Amsterdam -- on 15 January, 2027!",
        },
      ],
      [
        "a summary copying a sentence only present in the HTML",
        {
          summary:
            "The panel will discuss your proposal for open civic infrastructure.",
        },
      ],
      [
        "a requested action containing the sender's address",
        {
          requestedActions: ["Write to fellowships@mozillafoundation.org"],
        },
      ],
      [
        "a summary containing the reply-to address",
        {
          summary: "Reply to INTERVIEWS@mozillafoundation.org with dates.",
        },
      ],
      [
        "an organization containing a recipient address",
        {
          organization: "owner@example.net",
        },
      ],
      [
        "a summary containing the message id",
        {
          summary: "Refers to <invite-2027@mozillafoundation.org>.",
        },
      ],
      [
        "a summary containing the thread id",
        {
          summary: "Part of thread-fellowship-2027.",
        },
      ],
      [
        "a summary containing the list-unsubscribe header",
        {
          summary: "Unsubscribe via <mailto:unsubscribe@mozillafoundation.org>",
        },
      ],
      [
        "a summary containing the list-id header",
        {
          summary:
            "Sent to Fellowships <fellowships.mozillafoundation.org> subscribers.",
        },
      ],
      [
        "a field equal to the auto-submitted header",
        {
          organization: "no",
        },
      ],
      [
        "a field equal to the precedence header",
        {
          organization: "Bulk",
        },
      ],
      [
        "a title equal to the subject",
        {
          title: "your 2027 fellowship application",
        },
      ],
    ])("%s", (_name, classification) => {
      expect(() => check(classification)).toThrow(
        "Mail classification copied source content",
      );
    });

    it("refuses an eight-word run of a long subject", () => {
      const longSubject = {
        ...invitation,
        subject:
          "Invitation: join the selection panel for the civic fellowship programme next spring",
      };
      expect(() =>
        assertClassificationIsDerived(longSubject, {
          ...paraphrase,
          summary:
            "Asked to join the selection panel for the civic fellowship programme.",
        }),
      ).toThrow("Mail classification copied source content");
    });
  });
});
