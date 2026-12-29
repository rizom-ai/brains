import { describe, expect, it, spyOn } from "bun:test";
import { entityStartersContract } from "@brains/contracts";
import { formDefinitionSchema, scoreAnswers } from "@brains/forms";
import { baseEntitySchema, createServicePluginContext } from "@brains/plugins";
import {
  createMockShell,
  createTestEntityAdapter,
  registerAll,
} from "@brains/plugins/test";
import { QUIZ_STARTER, quizResultTarget } from "../src";
import { createQuizPlugins } from "./quiz-plugins";

/** The quiz a new form starts from, as Studio files it: under its title. */
const started = formDefinitionSchema.parse({
  ...QUIZ_STARTER.definition,
  id: "quick-quiz",
});

describe("the quiz starter for a new form", () => {
  it("is a short scored quiz the engine runs and quiz results hold, at the path its title gives", () => {
    expect(started).toMatchObject({
      target: "quiz-result",
      path: "/quick-quiz",
      title: "Quick quiz",
    });
    expect(quizResultTarget.refuse(started)).toBeUndefined();
    const questions = started.steps.flatMap((step) => step.fields);
    expect(questions).toHaveLength(2);
    expect(started.scoring?.dimensions).toHaveLength(1);
    expect(started.thanks).toMatchObject({ showResults: true });
    expect(started.thanks.body).toBeDefined();
  });

  it("gives each way of answering its own result", () => {
    const answering = (choice: number): Record<string, string> =>
      Object.fromEntries(
        started.steps
          .flatMap((step) => step.fields)
          .map((field) => [
            field.id,
            "options" in field ? (field.options[choice]?.value ?? "") : "",
          ]),
      );
    expect(scoreAnswers(started, answering(0))).toEqual([
      { dimension: "style", outcome: "planner" },
    ]);
    expect(scoreAnswers(started, answering(1))).toEqual([
      { dimension: "style", outcome: "explorer" },
    ]);
  });

  it("is what the quiz package offers Studio for a new form, and only for a form", async () => {
    const shell = createMockShell({ domain: "brain.test" });
    spyOn(shell, "getPluginWebRoutes").mockReturnValue([]);
    shell
      .getEntityRegistry()
      .registerEntityType(
        "form",
        baseEntitySchema.partial().passthrough(),
        createTestEntityAdapter("form"),
      );
    await registerAll(shell, createQuizPlugins());
    const studio = createServicePluginContext(shell, "studio");
    expect(
      await studio.messaging.gather(entityStartersContract, {
        entityType: "form",
      }),
    ).toMatchObject({
      status: "answered",
      answers: [
        [
          {
            id: "quiz",
            label: "Quiz — scored questions with results",
            fields: { target: "quiz-result", title: "Quick quiz" },
          },
        ],
      ],
    });
    expect(
      await studio.messaging.gather(entityStartersContract, {
        entityType: "note",
      }),
    ).toMatchObject({ status: "answered", answers: [[]] });
  });
});
