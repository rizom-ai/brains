import { describe, expect, it } from "bun:test";
import { entityStarterSchema } from "@brains/contracts";
import {
  formEntityStarters,
  parseFormMarkdown,
  type FormStarter,
} from "../src";
import { generateMarkdown } from "@brains/utils/markdown-frontmatter";
import { noteTarget } from "./fake-target";

const noteForm: FormStarter = {
  id: "note",
  label: "Note form — notes to you",
  description: "A name and a note.",
  definition: {
    target: "note-request",
    path: "/leave-a-note",
    title: "Leave a note",
    intro: "Say hello.",
    steps: [
      {
        fields: [{ kind: "text", id: "name", label: "Name", required: true }],
      },
    ],
  },
};

describe("a target package's starters for new forms", () => {
  it("offers each as an entity starter: the form's fields, its intro among them, without its id", () => {
    const [starter] = formEntityStarters([noteForm], noteTarget);
    expect(entityStarterSchema.parse(starter)).toEqual({
      id: "note",
      label: "Note form — notes to you",
      description: "A name and a note.",
      fields: {
        target: "note-request",
        path: "/leave-a-note",
        title: "Leave a note",
        intro: "Say hello.",
        steps: [
          {
            fields: [
              { kind: "text", id: "name", label: "Name", required: true },
            ],
          },
        ],
      },
    });
  });

  it("starts a form the engine runs as it is, under the file name its title gives", () => {
    const [starter] = formEntityStarters([noteForm], noteTarget);
    if (!starter) throw new Error("No starter");
    const form = parseFormMarkdown(
      "leave-a-note",
      generateMarkdown(starter.fields, ""),
    );
    expect(form).toMatchObject({
      id: "leave-a-note",
      target: "note-request",
      path: "/leave-a-note",
      intro: "Say hello.",
    });
  });

  it("refuses a starter whose title gives no file name", () => {
    expect(() =>
      formEntityStarters(
        [{ ...noteForm, definition: { ...noteForm.definition, title: "…" } }],
        noteTarget,
      ),
    ).toThrow(/Form starter "note"/);
  });

  it("refuses a starter the engine would not run", () => {
    expect(() =>
      formEntityStarters(
        [{ ...noteForm, definition: { ...noteForm.definition, steps: [] } }],
        noteTarget,
      ),
    ).toThrow(/Form starter "note"/);
  });

  it("refuses a starter for another target, or one its target refuses", () => {
    expect(() =>
      formEntityStarters(
        [
          {
            ...noteForm,
            definition: { ...noteForm.definition, target: "quiz-result" },
          },
        ],
        noteTarget,
      ),
    ).toThrow(/holds "note-request"/);
    expect(() =>
      formEntityStarters([noteForm], {
        ...noteTarget,
        refuse: () => "No notes",
      }),
    ).toThrow(/No notes/);
  });

  it("refuses two starters under one id", () => {
    expect(() => formEntityStarters([noteForm, noteForm], noteTarget)).toThrow(
      /more than once/,
    );
  });
});
