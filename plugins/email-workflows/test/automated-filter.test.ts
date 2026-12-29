import { describe, expect, it } from "bun:test";
import type { InboundEmail } from "@brains/contracts";

import { emailWorkflowsConfigSchema, isAutomatedMail } from "../src";

const personal: InboundEmail = {
  messageId: "<personal@example.com>",
  sourceRef: "imap:personal",
  from: { name: "A Person", address: "person@example.com" },
  to: [{ address: "owner@example.net" }],
  subject: "Coffee next week?",
  receivedAt: "2026-12-13T09:00:00.000Z",
  text: "Shall we meet?",
  headers: {},
};

function email(
  overrides: Partial<InboundEmail> & {
    headers?: Partial<InboundEmail["headers"]>;
  } = {},
): InboundEmail {
  return {
    ...personal,
    ...overrides,
    headers: { ...personal.headers, ...overrides.headers },
  };
}

describe("automated mail detection", () => {
  it("treats mail from a person with no automation signal as not automated", () => {
    expect(isAutomatedMail(personal)).toBe(false);
    expect(
      isAutomatedMail(
        email({
          headers: {
            inReplyTo: "<earlier@example.com>",
            references: ["<earlier@example.com>"],
          },
        }),
      ),
    ).toBe(false);
  });

  it("recognizes an Auto-Submitted header of anything but no", () => {
    for (const autoSubmitted of [
      "auto-generated",
      "auto-replied",
      " Auto-Notified ",
      "auto-generated; owner-email=x@example.com",
    ]) {
      expect(isAutomatedMail(email({ headers: { autoSubmitted } }))).toBe(true);
    }
    for (const autoSubmitted of ["no", " NO ", "no; reason=human"]) {
      expect(isAutomatedMail(email({ headers: { autoSubmitted } }))).toBe(
        false,
      );
    }
  });

  it("recognizes X-Auto-Response-Suppress", () => {
    expect(
      isAutomatedMail(
        email({ headers: { autoResponseSuppress: "OOF, AutoReply" } }),
      ),
    ).toBe(true);
  });

  it("recognizes sender local parts that name a machine, in any case", () => {
    for (const localPart of [
      "noreply",
      "no-reply",
      "do-not-reply",
      "donotreply",
      "mailer-daemon",
      "postmaster",
      "notifications",
      "notification",
      "NoReply",
      "No-Reply",
    ]) {
      expect(
        isAutomatedMail(
          email({ from: { address: `${localPart}@service.example.com` } }),
        ),
      ).toBe(true);
    }
    for (const localPart of ["reply", "notify-me", "jane", "noreplyjane"]) {
      expect(
        isAutomatedMail(
          email({ from: { address: `${localPart}@example.com` } }),
        ),
      ).toBe(false);
    }
  });

  it("recognizes configured automated senders by full address or by domain and its subdomains", () => {
    const senders = ["npmjs.com", "alerts@bank.example"];
    // npm's notices carry no list or automation header; the configured
    // domain is what marks them.
    expect(
      isAutomatedMail(
        email({ from: { address: "support@npmjs.com" } }),
        senders,
      ),
    ).toBe(true);
    expect(
      isAutomatedMail(
        email({ from: { address: "Support@Mail.NPMJS.com" } }),
        senders,
      ),
    ).toBe(true);
    expect(
      isAutomatedMail(
        email({ from: { address: "alerts@bank.example" } }),
        senders,
      ),
    ).toBe(true);
    // A full address matches that address alone.
    expect(
      isAutomatedMail(
        email({ from: { address: "advisor@bank.example" } }),
        senders,
      ),
    ).toBe(false);
    // A domain does not match a lookalike that merely ends the same way.
    expect(
      isAutomatedMail(email({ from: { address: "me@notnpmjs.com" } }), senders),
    ).toBe(false);
    expect(
      isAutomatedMail(email({ from: { address: "support@npmjs.com" } })),
    ).toBe(false);
  });
});

describe("email-workflows config", () => {
  it("defaults automatedSenders to empty and accepts addresses and bare domains", () => {
    expect(emailWorkflowsConfigSchema.parse({})).toEqual({
      automatedSenders: [],
    });
    expect(
      emailWorkflowsConfigSchema.parse({
        automatedSenders: [" NPMJS.com ", "alerts@bank.example"],
      }),
    ).toEqual({ automatedSenders: ["npmjs.com", "alerts@bank.example"] });
    for (const entry of [
      "",
      "not a domain",
      "@npmjs.com",
      "https://npmjs.com",
    ]) {
      expect(
        emailWorkflowsConfigSchema.safeParse({ automatedSenders: [entry] })
          .success,
      ).toBe(false);
    }
  });
});
