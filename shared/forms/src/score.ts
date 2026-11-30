import { formFields, type FormDefinition } from "./definition";
import type { FormAnswers } from "./validate";

/** A submission's result in one dimension. */
export interface FormResult {
  dimension: string;
  outcome: string;
}

/** What one outcome scored in its dimension. */
export interface FormScore {
  dimension: string;
  outcome: string;
  points: number;
}

/** Every outcome's points, each chosen option counting its weight, in the
 * order the form lists its dimensions and their outcomes; an outcome no
 * answer counted towards scores none. */
export function tallyAnswers(
  form: FormDefinition,
  answers: FormAnswers,
): FormScore[] {
  const tallies = formFields(form)
    .flatMap((field) => {
      if (!("options" in field)) return [];
      const answer = answers[field.id];
      const chosen = new Set(
        answer === undefined ? [] : Array.isArray(answer) ? answer : [answer],
      );
      return field.options
        .filter((option) => chosen.has(option.value))
        .flatMap((option) => option.scores ?? []);
    })
    .reduce<Map<string, number>>(
      (sum, score) =>
        sum.set(
          `${score.dimension}/${score.outcome}`,
          (sum.get(`${score.dimension}/${score.outcome}`) ?? 0) + score.weight,
        ),
      new Map(),
    );
  return (form.scoring?.dimensions ?? []).flatMap((dimension) =>
    dimension.outcomes.map((outcome) => ({
      dimension: dimension.id,
      outcome: outcome.id,
      points: tallies.get(`${dimension.id}/${outcome.id}`) ?? 0,
    })),
  );
}

/** Each scored dimension's highest-scoring outcome, in the order the form
 * lists its dimensions; a tie goes to the outcome listed first. A dimension
 * no answer counted towards has no result. */
export function resultsOf(
  form: FormDefinition,
  scores: readonly FormScore[],
): FormResult[] {
  return (form.scoring?.dimensions ?? []).flatMap((dimension): FormResult[] => {
    const best = scores
      .filter((score) => score.dimension === dimension.id)
      .reduce<{ id: string; points: number }>(
        (top, score) =>
          score.points > top.points
            ? { id: score.outcome, points: score.points }
            : top,
        { id: "", points: 0 },
      );
    return best.points > 0
      ? [{ dimension: dimension.id, outcome: best.id }]
      : [];
  });
}

/** A submission's results, from its answers. */
export function scoreAnswers(
  form: FormDefinition,
  answers: FormAnswers,
): FormResult[] {
  return resultsOf(form, tallyAnswers(form, answers));
}
