import { describe, expect, it } from "bun:test";
import { expectBodyRoundTrip } from "@brains/test-utils";
import { getKind, unwrapField } from "@brains/utils/zod-introspect";
import { parseMarkdown } from "@brains/utils/markdown";
import { z } from "@brains/utils/zod";
import { createMockShell } from "@brains/plugins/test";
import { createPlaybooksPlugins } from "./playbooks-plugins";
import {
  createPlaybookContent,
  parsePlaybookBody,
  parsePlaybookContent,
  playbookEntity,
  playbookBodyFormatter,
  playbookBodySchema,
  playbookFrontmatterSchema,
  validatePlaybookBody,
} from "../src";

const body = {
  purpose: "Teach by doing.",
  operatingRules: ["Ask one question at a time."],
  initialState: "welcome",
  states: [
    {
      id: "welcome",
      title: "Welcome",
      prompt: "Welcome. Would you like to continue?",
      requiredDetails: [],
      instructions: ["Explain the playbook."],
      doneWhen: ["Operator is ready."],
      transitions: [
        {
          event: "NEXT",
          target: "complete",
          operatorAction: true,
          label: "Keep going",
          description: "Continue.",
          operatorDescription: "Continue to the next step.",
        },
      ],
    },
    {
      id: "complete",
      title: "Complete",
      requiredDetails: [],
      instructions: ["Complete the run."],
      doneWhen: ["Run is complete."],
      transitions: [],
    },
  ],
  finalStates: ["complete"],
  nextPrompts: ["Save this idea as a note..."],
};

describe("a new playbook", () => {
  /** What an editor is told when it saves this body, as its issues. */
  async function refusal(content: string): Promise<unknown> {
    try {
      await playbookEntity.validatePersist?.({ content, visibility: "shared" });
    } catch (error) {
      return error instanceof z.ZodError
        ? error.issues.map(({ path, message }) => ({ path, message }))
        : error;
    }
    return undefined;
  }

  it("is told what its text lacks, as an issue on the text", async () => {
    const lacking = [
      {
        path: ["body"],
        message:
          "A guide needs a purpose, a step and a final ## Finish section.",
      },
    ];
    expect(await refusal("")).toEqual(lacking);
    expect(await refusal("Help someone pack for a trip.")).toEqual(lacking);
  });

  it("starts from a scaffold that saves once its step and its ending are written", async () => {
    const shell = createMockShell();
    await createPlaybooksPlugins()[0]?.register(shell);
    const scaffold = shell
      .getEntityRegistry()
      .getAdapter("playbook")
      .getBodyTemplate();
    expect(await refusal(scaffold)).toEqual([
      {
        path: ["body"],
        message: "Step 'First step' must end with one Done when: bullet list.",
      },
    ]);
    const written = scaffold
      .replace(/^- *$/mu, "- They named the dates.")
      .replace(/^## Finish$/mu, "## Finish\n\nYour list is ready.");
    expect(await refusal(written)).toBeUndefined();
  });
});

describe("short guide authoring", () => {
  const guide = `# Review

Help a writer review a draft.

## Save a draft

Say: What are you working on?

Keep their wording
intact.

Done when:
- Saved: post/intro or note

## Finish

Your draft is ready.`;

  it("compiles prose and write alternatives into a round-trippable execution plan", () => {
    const plan = parsePlaybookBody(guide);
    expect(plan.purpose).toBe("Help a writer review a draft.");
    expect(plan.states[0]).toMatchObject({
      prompt: "What are you working on?",
      instructions: ["Keep their wording intact."],
      provenBy: ["saved:post:intro", "saved:note:*"],
      transitions: [{ event: "NEXT", target: "finish" }],
    });
    expect(
      playbookBodyFormatter.parse(playbookBodyFormatter.format(plan)),
    ).toEqual(plan);
  });

  it("retains the write requirement when further bullets describe its content", () => {
    const plan = parsePlaybookBody(
      guide.replace(
        "Saved: post/intro or note",
        "Created: note\n- The note identifies the decision.\n- It names an owner.",
      ),
    );
    expect(plan.states[0]).toMatchObject({
      provenBy: ["created:note:*"],
      verifyWrite: true,
      doneWhen: [
        "Created: note",
        "The note identifies the decision.",
        "It names an owner.",
      ],
    });
    expect(
      playbookBodyFormatter.parse(playbookBodyFormatter.format(plan)),
    ).toEqual(plan);
  });

  it.each([
    "Saved: post or",
    "Created: ",
    "Updated: note/one/two",
    "Created: note\n- Updated: post",
    "The text is clear.\n- Created: note",
  ])("rejects malformed or ambiguous write gates: %s", (condition) => {
    expect(() =>
      parsePlaybookBody(guide.replace("Saved: post/intro or note", condition)),
    ).toThrow();
  });

  it("rejects a second condition block instead of silently dropping it", () => {
    expect(() =>
      parsePlaybookBody(
        guide.replace(
          "## Finish",
          "Done when:\n- Also publish it.\n\n## Finish",
        ),
      ),
    ).toThrow("one Done when: bullet list");
  });

  it("does not interpret a sentence about a save as a write proof", () => {
    const plan = parsePlaybookBody(
      guide.replace(
        "Saved: post/intro or note",
        "The writer has agreed on what to save.",
      ),
    );
    expect(plan.states[0]?.provenBy).toEqual(["reply"]);
  });
});

describe("playbookAdapter", () => {
  it("compiles authored steps and choices into runtime transitions", () => {
    const markdown = `---
title: Choice Playbook
status: active
audience: admin
completionMode: agent-confirmed
---

# Playbook

## Purpose

Teach by doing.

## Operating Rules

- Ask one question at a time.

## Steps

### Welcome

Say: Want to set it up together?

Choices:
- Set up Rover → Identity
- Not now → Done

### Identity

Say: What name should Rover remember?

To do:
- Ask for profile details.

Done when:
- Rover knows who the operator is.

Skip: Skip for now → First note

### First note

Say: Send one rough idea.

To do:
- Save it as a note.

Done when:
- A first note has been saved.

### Done

Say: You're set up.
`;

    const { body: parsed } = parsePlaybookContent(markdown);

    expect(parsed.initialState).toBe("welcome");
    expect(parsed.finalStates).toEqual(["done"]);
    expect(parsed.states).toEqual([
      {
        id: "welcome",
        title: "Welcome",
        prompt: "Want to set it up together?",
        requiredDetails: [],
        instructions: [],
        doneWhen: [],
        transitions: [
          {
            event: "CHOICE_1",
            target: "identity",
            label: "Set up Rover",
            operatorAction: true,
          },
          {
            event: "CHOICE_2",
            target: "done",
            label: "Not now",
            operatorAction: true,
          },
        ],
      },
      {
        id: "identity",
        title: "Identity",
        prompt: "What name should Rover remember?",
        requiredDetails: [],
        instructions: ["Ask for profile details."],
        doneWhen: ["Rover knows who the operator is."],
        transitions: [
          { event: "NEXT", target: "first-note" },
          {
            event: "SKIP",
            target: "first-note",
            label: "Skip for now",
            operatorAction: true,
          },
        ],
      },
      {
        id: "first-note",
        title: "First note",
        prompt: "Send one rough idea.",
        requiredDetails: [],
        instructions: ["Save it as a note."],
        doneWhen: ["A first note has been saved."],
        transitions: [{ event: "NEXT", target: "done" }],
      },
      {
        id: "done",
        title: "Done",
        prompt: "You're set up.",
        requiredDetails: [],
        instructions: [],
        doneWhen: [],
        transitions: [],
      },
    ]);
  });

  it("parses authored required details as typed state requirements", () => {
    const markdown = `---
title: Required Details Playbook
status: active
audience: admin
completionMode: agent-confirmed
---

# Playbook

## Purpose

Teach by doing.

## Steps

### Identity

Say: What should I call you?

Required details:
- name
- role
- audience
- expertise
- availability

To do:
- Ask only for missing details.

Done when:
- The anchor profile has been updated.

### Done

Say: Done.
`;

    const { body: parsed } = parsePlaybookContent(markdown);

    expect(parsed.states[0]).toMatchObject({
      id: "identity",
      requiredDetails: [
        "name",
        "role",
        "audience",
        "expertise",
        "availability",
      ],
    });
  });

  it("parses an authored step that a reply can prove", () => {
    const markdown =
      "---\ntitle: Reply Proof Playbook\nstatus: active\naudience: admin\ncompletionMode: agent-confirmed\n---\n\n# Playbook\n\n## Purpose\n\nTeach by doing.\n\n## Steps\n\n### Transform\n\nSay: Pick a format.\n\nTo do:\n- Transform the note in chat.\n\nProven by: reply\n\nDone when:\n- The note has been transformed in chat.\n\n### Done\n\nSay: Done.\n";
    const { body: parsed } = parsePlaybookContent(markdown);
    expect(parsed.states[0]).toMatchObject({
      id: "transform",
      provenBy: ["reply"],
      doneWhen: ["The note has been transformed in chat."],
      instructions: ["Transform the note in chat."],
    });
    expect(parsed.states[1]).not.toHaveProperty("provenBy");
  });

  it("rejects an unknown proof source", () => {
    const markdown =
      "---\ntitle: Reply Proof Playbook\nstatus: active\naudience: admin\ncompletionMode: agent-confirmed\n---\n\n# Playbook\n\n## Purpose\n\nTeach by doing.\n\n## Steps\n\n### Transform\n\nSay: Pick a format.\n\nTo do:\n- Transform the note in chat.\n\nProven by: claim\n\nDone when:\n- The note has been transformed in chat.\n\n### Done\n\nSay: Done.\n";
    expect(() => parsePlaybookContent(markdown)).toThrow(
      "Playbook step 'Transform' has an unknown Proven by source: claim.",
    );
  });

  it("round-trips a structured state a reply can prove", () => {
    const proven = {
      ...body,
      states: body.states.map((state) =>
        state.id === "welcome"
          ? { ...state, provenBy: ["reply" as const] }
          : state,
      ),
    };
    expect(
      playbookBodyFormatter.parse(playbookBodyFormatter.format(proven)),
    ).toEqual(proven);
  });

  it("rejects authored non-terminal steps without a done goal or choices", () => {
    const markdown = `---
title: Broken
status: active
audience: admin
completionMode: agent-confirmed
---

# Playbook

## Purpose

Teach by doing.

## Steps

### Intro

Say: Hello.

### Done

Say: Done.
`;

    expect(() => parsePlaybookContent(markdown)).toThrow(
      "Playbook step 'Intro' must declare Done when, Choices, or Skip.",
    );
  });

  it("parses playbook markdown into metadata and structured body", () => {
    const markdown = createPlaybookContent(
      {
        title: "Rover Onboarding",
        status: "active",
        audience: "admin",
        trigger: "first-admin-web-chat",
        completionMode: "agent-confirmed",
      },
      body,
    );

    // The playbook type reads a file through its markdown codec.
    const document = parseMarkdown(markdown);
    const decoded = playbookEntity.markdown?.decode({
      content: document.content,
      frontmatter: document.frontmatter,
    });
    if (!decoded) throw new Error("The playbook type decodes no markdown");
    const entity = { entityType: playbookEntity.type, ...decoded };
    const parsed = parsePlaybookContent(markdown);

    expect(entity.entityType).toBe("playbook");
    expect(entity.metadata).toEqual({
      title: "Rover Onboarding",
      status: "active",
      audience: "admin",
      trigger: "first-admin-web-chat",
      completionMode: "agent-confirmed",
    });
    expect(parsed.body).toEqual(body);
  });

  it("round-trips structured playbook bodies", () => {
    expectBodyRoundTrip(playbookBodyFormatter, body);
  });

  it("drops blank optional body text and writes the decoded body back", () => {
    const decoded = playbookBodySchema.parse({
      ...body,
      states: body.states.map((state) => ({ ...state, prompt: "   " })),
    });

    expect(decoded.states.every((state) => state.prompt === undefined)).toBe(
      true,
    );
    expectBodyRoundTrip(playbookBodyFormatter, decoded);
  });

  it("keeps frontmatter blank-text parsing and its editable string field", () => {
    const frontmatter = playbookFrontmatterSchema.parse({
      title: "Onboarding",
      trigger: "  ",
      description: "Welcome new operators.",
    });

    expect(frontmatter.trigger).toBeUndefined();
    expect(frontmatter.description).toBe("Welcome new operators.");
    expect(
      getKind(unwrapField(playbookFrontmatterSchema.shape.trigger).inner),
    ).toBe("string");
  });

  it("reports structural validation errors", () => {
    const missingInitial = validatePlaybookBody({
      ...body,
      initialState: "missing",
    });
    expect(missingInitial.errors).toContain(
      "Playbook initial state 'missing' is not defined.",
    );

    const result = validatePlaybookBody({
      ...body,
      states: [
        ...body.states,
        {
          id: "welcome",
          title: "Duplicate Welcome",
          requiredDetails: [],
          instructions: [],
          doneWhen: [],
          transitions: [{ event: "NEXT", target: "missing-target" }],
        },
        {
          id: "orphan",
          title: "Orphan",
          requiredDetails: [],
          instructions: [],
          doneWhen: [],
          transitions: [],
        },
      ],
      finalStates: ["complete", "missing-final"],
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toContain("Duplicate playbook state id 'welcome'.");
    expect(result.errors).toContain(
      "Playbook transition 'welcome' -> 'missing-target' targets an undefined state.",
    );
    expect(result.errors).toContain(
      "Playbook final state 'missing-final' is not defined.",
    );
    expect(result.errors).toContain("Playbook state 'orphan' is unreachable.");
  });

  it("rejects structurally invalid playbooks at parse time", () => {
    const welcome = body.states.find((state) => state.id === "welcome");
    const complete = body.states.find((state) => state.id === "complete");
    if (!welcome || !complete) throw new Error("Test fixture is incomplete.");

    const invalidMarkdown = createPlaybookContent(
      {
        title: "Broken",
        status: "active",
        audience: "admin",
        completionMode: "agent-confirmed",
      },
      {
        ...body,
        states: [
          {
            ...welcome,
            transitions: [{ event: "NEXT", target: "missing" }],
          },
          complete,
        ],
      },
    );

    expect(() => parsePlaybookContent(invalidMarkdown)).toThrow(
      "targets an undefined state",
    );
  });
});
