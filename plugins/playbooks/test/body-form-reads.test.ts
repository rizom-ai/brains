import { describe, expect, it } from "bun:test";
import { BODY_OPENING_BLOCK_CASES } from "@brains/test-utils";
import {
  playbookBodyFormatter,
  type PlaybookBody,
  type PlaybookEntity,
} from "../src/entity";
import { parsedPlaybook } from "../src/parsed-playbook";

/**
 * A playbook read in the body form: its content is its body, whatever it
 * opens with, and its fields are its metadata. Text above the playbook's
 * own heading is the author's, and is no header.
 */
const machine: PlaybookBody = {
  purpose: "Teach by doing.",
  operatingRules: [],
  initialState: "welcome",
  states: [
    {
      id: "welcome",
      title: "Welcome",
      instructions: ["Say hello."],
      requiredDetails: [],
      doneWhen: ["Said hello."],
      transitions: [],
    },
  ],
  finalStates: ["welcome"],
  nextPrompts: [],
};

describe.each(BODY_OPENING_BLOCK_CASES)(
  "a playbook body that opens with %s",
  (_name, lead) => {
    const body = `${lead}\n\n${playbookBodyFormatter.format(machine).trim()}`;
    const record: PlaybookEntity = {
      id: "welcome",
      entityType: "playbook",
      content: body,
      contentHash: "welcome-hash",
      visibility: "public",
      created: "2026-01-01T00:00:00.000Z",
      updated: "2026-01-01T00:00:00.000Z",
      metadata: {
        title: "Welcome",
        status: "active",
        audience: "admin",
        completionMode: "agent-confirmed",
      },
    };

    it("is read whole, and its playbook is the one it states", () => {
      const parsed = parsedPlaybook(record);
      expect(parsed?.entity.content).toBe(body);
      expect(parsed?.entity.metadata.title).toBe("Welcome");
      expect(parsed?.body.purpose).toBe("Teach by doing.");
    });
  },
);
