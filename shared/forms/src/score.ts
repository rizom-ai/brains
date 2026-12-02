import { formFields, type FormDefinition } from "./definition";
import type { FormBand, FormDimension } from "./scoring";
import type { FormAnswers } from "./validate";

/** A submission's result in one dimension, and the outcome next to it
 * when the dimension names one. */
export interface FormResult {
  dimension: string;
  outcome: string;
  secondary?: string | undefined;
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

/** A value as Python's `round` gives it: from its exact decimal value, a
 * tie going to the even digit, so a method checked against a reference
 * written in Python reads the same here. */
export function roundLikePython(value: number, digits: number): number {
  const [whole = "0", fraction = ""] = Math.abs(value).toFixed(100).split(".");
  const kept = `${whole}${fraction.slice(0, digits)}`;
  const rest = fraction.slice(digits);
  const last = Number(kept.at(-1));
  const up =
    rest[0] === undefined || rest[0] < "5"
      ? false
      : rest[0] > "5" || /[1-9]/u.test(rest.slice(1)) || last % 2 === 1;
  const units = BigInt(kept) + (up ? 1n : 0n);
  return (Math.sign(value) || 1) * (Number(units) / 10 ** digits);
}

function pointsOf(
  scores: readonly FormScore[],
  dimension: string,
  outcome: string,
): number {
  return (
    scores.find(
      (score) => score.dimension === dimension && score.outcome === outcome,
    )?.points ?? 0
  );
}

/** Each outcome's share of its dimension's points; none when it has none. */
function sharesOf(
  dimension: FormDimension,
  scores: readonly FormScore[],
): number[] {
  const points = dimension.outcomes.map((outcome) =>
    pointsOf(scores, dimension.id, outcome.id),
  );
  const total = points.reduce((sum, value) => sum + value, 0);
  return points.map((value) => (total > 0 ? value / total : 0));
}

/** One dimension's result: its highest-scoring outcome, a tie going to the
 * outcome its tie-breaking question counted most towards, then to the one
 * listed first. */
function resultOf(
  dimension: FormDimension,
  scores: readonly FormScore[],
  tieBreaks: readonly FormScore[],
): FormResult[] {
  const ranked = dimension.outcomes
    .map((outcome, index) => ({
      id: outcome.id,
      points: pointsOf(scores, dimension.id, outcome.id),
      tie: pointsOf(tieBreaks, dimension.id, outcome.id),
      index,
    }))
    .sort((a, b) => b.points - a.points || b.tie - a.tie || a.index - b.index);
  const [top, next] = ranked;
  if (!top || top.points <= 0)
    return dimension.default
      ? [{ dimension: dimension.id, outcome: dimension.default }]
      : [];
  const total = ranked.reduce((sum, outcome) => sum + outcome.points, 0);
  if (
    dimension.minShare !== undefined &&
    top.points / total < dimension.minShare
  )
    return [];
  const secondary =
    dimension.secondaryRatio !== undefined &&
    next &&
    next.points > 0 &&
    next.points >= dimension.secondaryRatio * top.points
      ? next.id
      : undefined;
  return [
    {
      dimension: dimension.id,
      outcome: top.id,
      ...(secondary ? { secondary } : {}),
    },
  ];
}

/** Each scored dimension's result, in the order the form lists its
 * dimensions. A dimension no answer counted towards has none, unless it
 * names a default; one whose top outcome holds less than its minimum share
 * has none. */
export function resultsOf(
  form: FormDefinition,
  scores: readonly FormScore[],
  answers: FormAnswers = {},
): FormResult[] {
  return (form.scoring?.dimensions ?? []).flatMap((dimension) => {
    const breaker = dimension.tieBreaker;
    const tieBreaks =
      breaker && answers[breaker] !== undefined
        ? tallyAnswers(form, { [breaker]: answers[breaker] })
        : [];
    return resultOf(dimension, scores, tieBreaks);
  });
}

/** A reading taken from a submission's results and scores. */
export type FormReading =
  | { kind: "similarity"; reading: string; value: number; band?: string }
  | {
      kind: "lookup";
      reading: string;
      row: string;
      column: string;
      value: number;
      band?: string;
      line?: string;
    }
  | {
      kind: "profile";
      reading: string;
      dimension: string;
      axes: Record<string, number>;
    };

/** The first band, as listed, whose minimum the value reaches. */
function bandOf(
  bands: readonly FormBand[] | undefined,
  value: number,
): { band?: string } {
  const band = bands?.find((candidate) => value >= candidate.min);
  return band ? { band: band.id } : {};
}

/** The readings a form takes, in the order it lists them. A lookup whose
 * dimensions have no result reads nothing. */
export function readingsOf(
  form: FormDefinition,
  scores: readonly FormScore[],
  results: readonly FormResult[],
): FormReading[] {
  const scoring = form.scoring;
  if (!scoring) return [];
  const dimension = (id: string): FormDimension | undefined =>
    scoring.dimensions.find((candidate) => candidate.id === id);
  const result = (id: string): string | undefined =>
    results.find((candidate) => candidate.dimension === id)?.outcome;
  return (scoring.readings ?? []).flatMap((reading): FormReading[] => {
    switch (reading.kind) {
      case "similarity": {
        const first = dimension(reading.compare);
        const second = dimension(reading.with);
        if (!first || !second) return [];
        const a = sharesOf(first, scores);
        const b = sharesOf(second, scores);
        const norm = (shares: number[]): number =>
          Math.sqrt(shares.reduce((sum, share) => sum + share * share, 0));
        const dot = a.reduce((sum, share, i) => sum + share * (b[i] ?? 0), 0);
        const value =
          norm(a) && norm(b)
            ? roundLikePython((100 * dot) / (norm(a) * norm(b)), 0)
            : 0;
        const unclear =
          reading.unclear &&
          (!result(reading.compare) || !result(reading.with));
        return [
          {
            kind: "similarity",
            reading: reading.id,
            value,
            ...(unclear && reading.unclear
              ? { band: reading.unclear.id }
              : bandOf(reading.bands, value)),
          },
        ];
      }
      case "lookup": {
        const row = result(reading.rows);
        const column = result(reading.columns);
        const value =
          row && column
            ? scoring.tables?.find((table) => table.id === reading.table)
                ?.cells[row]?.[column]
            : undefined;
        if (!row || !column || value === undefined) return [];
        const line = reading.lines?.[row]?.[column];
        return [
          {
            kind: "lookup",
            reading: reading.id,
            row,
            column,
            value,
            ...bandOf(reading.bands, value),
            ...(line ? { line } : {}),
          },
        ];
      }
      case "profile":
        return reading.of.flatMap((id): FormReading[] => {
          const scored = dimension(id);
          if (!scored) return [];
          const shares = sharesOf(scored, scores);
          return [
            {
              kind: "profile",
              reading: reading.id,
              dimension: id,
              axes: Object.fromEntries(
                reading.axes.map((axis) => [
                  axis.id,
                  roundLikePython(
                    scored.outcomes.reduce(
                      (sum, outcome, i) =>
                        sum +
                        (shares[i] ?? 0) *
                          (reading.values[outcome.id]?.[axis.id] ?? 0),
                      0,
                    ),
                    2,
                  ),
                ]),
              ),
            },
          ];
        });
    }
  });
}

/** What a submission scored, its results and the readings taken from them. */
export interface ScoredAnswers {
  scores: FormScore[];
  results: FormResult[];
  readings: FormReading[];
}

/** A submission's scores, results and readings, from its answers. */
export function scoreForm(
  form: FormDefinition,
  answers: FormAnswers,
): ScoredAnswers {
  const scores = tallyAnswers(form, answers);
  const results = resultsOf(form, scores, answers);
  return { scores, results, readings: readingsOf(form, scores, results) };
}

/** A submission's results, from its answers. */
export function scoreAnswers(
  form: FormDefinition,
  answers: FormAnswers,
): FormResult[] {
  return scoreForm(form, answers).results;
}
