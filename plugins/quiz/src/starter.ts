import type { FormStarter } from "@brains/forms";

/** What choosing an answer counts towards: one outcome of the quiz's one
 * dimension. */
const towards = (
  outcome: "planner" | "explorer",
): { scores: { dimension: string; outcome: string }[] } => ({
  scores: [{ dimension: "style", outcome }],
});

/**
 * The quiz Studio offers to start a new form from: two scored questions,
 * one result and the thanks page that shows it, for the owner to rewrite.
 */
export const QUIZ_STARTER: FormStarter = {
  id: "quiz",
  label: "Quiz — scored questions with results",
  description:
    "Two questions whose answers add up to a result, shown on the thanks page and kept as a quiz result.",
  definition: {
    target: "quiz-result",
    path: "/quick-quiz",
    title: "Quick quiz",
    intro: "Two questions, and a result at the end.",
    submitLabel: "See my result",
    thanks: {
      title: "Your result",
      body: "Thanks for taking the quiz.",
    },
    steps: [
      {
        fields: [
          {
            kind: "choice",
            id: "approach",
            label: "How do you like to work?",
            required: true,
            options: [
              {
                value: "plan",
                label: "With a plan, step by step",
                ...towards("planner"),
              },
              {
                value: "try",
                label: "By trying things out",
                ...towards("explorer"),
              },
            ],
          },
          {
            kind: "choice",
            id: "start",
            label: "How do you start something new?",
            required: true,
            options: [
              {
                value: "outline",
                label: "With an outline",
                ...towards("planner"),
              },
              {
                value: "sketch",
                label: "With a rough first try",
                ...towards("explorer"),
              },
            ],
          },
        ],
      },
    ],
    scoring: {
      dimensions: [
        {
          id: "style",
          title: "Your way of working",
          outcomes: [
            {
              id: "planner",
              title: "Planner",
              body: "You like to know where you are going before you set off.",
            },
            {
              id: "explorer",
              title: "Explorer",
              body: "You find the way by setting off.",
            },
          ],
        },
      ],
    },
  },
};
