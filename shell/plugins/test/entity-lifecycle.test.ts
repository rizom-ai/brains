import { describe, expect, it } from "bun:test";
import {
  assertEntityLifecycle,
  entityLifecycleSchema,
  lifecycleStepAllowed,
  lifecycleStepsFrom,
  type EntityLifecycle,
} from "../src/operator/entity-lifecycle";

const publication: EntityLifecycle = entityLifecycleSchema.parse({
  initial: "draft",
  states: [
    { id: "draft", label: "Draft" },
    { id: "queued", label: "Queued", tone: "warn" },
    { id: "published", label: "Published", tone: "good" },
    { id: "failed", label: "Failed", tone: "error", aside: true },
  ],
  steps: [
    { action: "queue", label: "Add to queue", from: ["draft"], to: "queued" },
    {
      action: "remove",
      label: "Remove from queue",
      from: ["queued"],
      to: "draft",
    },
    { action: "retry", label: "Retry", from: ["failed"], to: "queued" },
    {
      action: "publish",
      label: "Publish now",
      from: ["draft", "queued", "failed"],
      to: "published",
      primary: true,
    },
  ],
});

const actions = new Set(["queue", "remove", "retry", "publish", "reorder"]);

describe("an entity lifecycle", () => {
  it("admits read-only Library states without inventing a transition or date", () => {
    const input = {
      ...publication,
      entityType: "exhibition",
      field: "status",
      steps: [],
    };
    expect(entityLifecycleSchema.safeParse(input).success).toBe(false);
    const libraryViews = { version: 1, board: true, timeline: true };
    expect(
      entityLifecycleSchema.safeParse({ ...input, libraryViews }).success,
    ).toBe(false);
    const declared = entityLifecycleSchema.parse({
      ...input,
      libraryViews: {
        ...libraryViews,
        calendar: { field: "opening", label: "Opening" },
      },
    });
    expect(lifecycleStepsFrom(declared, declared.initial)).toEqual([]);
  });
  it("reads its status from the status field unless it names another", () => {
    expect(publication.field).toBe("status");
  });

  it("allows a step only from the states it leaves", () => {
    expect(lifecycleStepAllowed(publication, "draft", "queue")).toBe(true);
    expect(lifecycleStepAllowed(publication, "queued", "queue")).toBe(false);
    expect(lifecycleStepAllowed(publication, "published", "publish")).toBe(
      false,
    );
    expect(lifecycleStepAllowed(publication, "failed", "retry")).toBe(true);
  });

  it("refuses every step from a state it does not declare", () => {
    expect(lifecycleStepAllowed(publication, "archived", "publish")).toBe(
      false,
    );
  });

  it("lists the steps open from a state, in their declared order", () => {
    expect(
      lifecycleStepsFrom(publication, "queued").map((step) => step.action),
    ).toEqual(["remove", "publish"]);
    expect(lifecycleStepsFrom(publication, "published")).toEqual([]);
  });

  it("holds when every step names an action and every state is declared", () => {
    expect(() =>
      assertEntityLifecycle("publishing", publication, actions),
    ).not.toThrow();
  });

  it("refuses a step whose action the workspace does not declare", () => {
    expect(() =>
      assertEntityLifecycle(
        "publishing",
        publication,
        new Set(["queue", "remove", "retry"]),
      ),
    ).toThrow(/step "Publish now" names action "publish", which/);
  });

  it("refuses a step to or from a state it does not declare", () => {
    const stray = entityLifecycleSchema.parse({
      ...publication,
      steps: [
        {
          action: "queue",
          label: "Add to queue",
          from: ["idea"],
          to: "queued",
        },
      ],
    });
    expect(() => assertEntityLifecycle("publishing", stray, actions)).toThrow(
      /names state "idea"/,
    );
  });

  it("refuses a start it does not declare", () => {
    const lost = entityLifecycleSchema.parse({
      ...publication,
      initial: "idea",
    });
    expect(() => assertEntityLifecycle("publishing", lost, actions)).toThrow(
      /starts at "idea"/,
    );
  });

  it("refuses one action taking two steps from the same state", () => {
    const twice = entityLifecycleSchema.parse({
      ...publication,
      steps: [
        ...publication.steps,
        {
          action: "queue",
          label: "Queue again",
          from: ["draft"],
          to: "failed",
        },
      ],
    });
    expect(() => assertEntityLifecycle("publishing", twice, actions)).toThrow(
      /action "queue" twice from "draft"/,
    );
  });

  it("refuses a state declared twice", () => {
    const repeated = entityLifecycleSchema.parse({
      ...publication,
      states: [...publication.states, { id: "draft", label: "Draft again" }],
    });
    expect(() =>
      assertEntityLifecycle("publishing", repeated, actions),
    ).toThrow(/state "draft" more than once/);
  });
});
