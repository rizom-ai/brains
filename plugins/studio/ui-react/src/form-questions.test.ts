import { describe, expect, test } from "bun:test";
import {
  moved,
  newOptionValue,
  newQuestion,
  newStep,
  pointChoices,
  questionsOf,
  withOption,
  withQuestion,
  withStep,
} from "./form-questions";

const steps = [
  {
    id: "step-1",
    title: "Who is your brand?",
    fields: [
      {
        kind: "choice",
        id: "q1",
        label: "Q1. One feeling",
        options: [
          {
            value: "a",
            label: "Curiosity",
            scores: [{ dimension: "identity", outcome: "seeking", weight: 2 }],
          },
          { value: "b", label: "Joy", scores: [] },
        ],
      },
      { kind: "email", id: "email", label: "Your email" },
    ],
  },
];

describe("a form's questions", () => {
  test("are read step by step, each with its answers", () => {
    const [step] = questionsOf({ steps });
    expect(step?.title).toBe("Who is your brand?");
    expect(step?.fields.map((field) => field.id)).toEqual(["q1", "email"]);
    expect(step?.fields[0]?.options?.[0]?.scores).toEqual([
      { dimension: "identity", outcome: "seeking", weight: 2 },
    ]);
    expect(step?.fields[1]?.options).toBeUndefined();
  });

  test("are none for a form without steps", () => {
    expect(questionsOf({})).toEqual([]);
  });
});

describe("editing questions", () => {
  test("changes one answer's points and keeps the rest", () => {
    const next = withOption(steps, "step-1", "q1", "a", (option) => ({
      ...option,
      scores: [{ dimension: "identity", outcome: "seeking", weight: 3 }],
    }));
    const [step] = questionsOf({ steps: next });
    expect(step?.fields[0]?.options?.[0]?.scores[0]?.weight).toBe(3);
    expect(step?.fields[0]?.options?.[1]?.label).toBe("Joy");
    expect(step?.fields[1]?.label).toBe("Your email");
  });

  test("changes a question's own words", () => {
    const next = withQuestion(steps, "step-1", "email", (field) => ({
      ...field,
      label: "Where we send it",
    }));
    expect(questionsOf({ steps: next })[0]?.fields[1]?.label).toBe(
      "Where we send it",
    );
  });

  test("renames a step", () => {
    const next = withStep(steps, "step-1", (step) => ({
      ...step,
      title: "Who",
    }));
    expect(questionsOf({ steps: next })[0]?.title).toBe("Who");
  });

  test("moves an item within its list, never past its ends", () => {
    expect(moved(["a", "b", "c"], 0, 1)).toEqual(["b", "a", "c"]);
    expect(moved(["a", "b", "c"], 2, -1)).toEqual(["a", "c", "b"]);
    expect(moved(["a", "b"], 0, -1)).toEqual(["a", "b"]);
  });
});

describe("a new question", () => {
  test("takes the next free id in the whole form", () => {
    expect(newQuestion("choice", steps)).toEqual({
      kind: "choice",
      id: "q2",
      label: "",
      options: [],
    });
    expect(newQuestion("text", steps)).toEqual({
      kind: "text",
      id: "q2",
      label: "",
    });
  });

  test("a new answer takes the next free letter", () => {
    expect(newOptionValue([{ value: "a" }, { value: "b" }])).toBe("c");
    expect(newOptionValue([{ value: "b" }])).toBe("a");
  });

  test("a new step takes the next free id", () => {
    expect(newStep(steps)).toEqual({ id: "step-2", title: "", fields: [] });
  });
});

describe("what an answer can count for", () => {
  test("is every type of every part, by the names a visitor reads", () => {
    expect(
      pointChoices([
        {
          id: "identity",
          title: "Brand type",
          outcomes: [{ id: "seeking", title: "The Cartographer", body: "" }],
        },
        {
          id: "tone",
          title: "Tone",
          outcomes: [{ id: "alongside", title: "", body: "" }],
        },
      ]),
    ).toEqual([
      {
        dimension: "identity",
        outcome: "seeking",
        label: "Brand type: The Cartographer",
      },
      { dimension: "tone", outcome: "alongside", label: "Tone: Alongside" },
    ]);
  });
});
