/** @jsxImportSource react */
import * as stylex from "@stylexjs/stylex";
import { Button, NativeSelect } from "@brains/app-ui-react";
import type { FormTrialResponse } from "@brains/contracts";
import { stepped } from "@brains/utils/state-machine";
import {
  useCallback,
  useEffect,
  useId,
  useState,
  type ReactElement,
} from "react";
import { ApiError } from "./api";
import { typeName } from "./form-editor-kit";
import { formEditorStyles as s } from "./form-editor.styles";
import { bandsOf, partsOf, readingsOf, type FormPart } from "./form-model";
import { questionsOf, type FormQuestion } from "./form-questions";
import { formTrialMachine, type FormTrial } from "./form-trial-machine";
import { useStudioApi } from "./studio-api-context";
import { StudioStatus } from "./studio-status";

/**
 * The test taken inside the editor:
 * answers chosen here are scored by the brain as the site scores a
 * submission, against the form as it is being edited, and the results,
 * the readings and the line a visitor would get show beside it. Nothing is
 * saved or sent.
 */

type Answers = Record<string, string | string[]>;

const outcomeTitle = (
  parts: readonly FormPart[],
  dimension: string,
  outcome: string,
): string => {
  const title = parts
    .find((part) => part.id === dimension)
    ?.outcomes.find((candidate) => candidate.id === outcome)?.title;
  return title === undefined || title === "" ? typeName(outcome) : title;
};

/** Answers picked at random: one per question, some for a question that
 * takes several. */
function randomAnswers(questions: readonly FormQuestion[]): Answers {
  return Object.fromEntries(
    questions.flatMap((question): [string, string | string[]][] => {
      const options = question.options ?? [];
      if (options.length === 0) return [];
      const pick = (): string =>
        options[Math.floor(Math.random() * options.length)]?.value ?? "";
      return [[question.id, question.kind === "choices" ? [pick()] : pick()]];
    }),
  );
}

function Answer(props: {
  question: FormQuestion;
  value: string | string[] | undefined;
  onChange: (value: string | string[] | undefined) => void;
}): ReactElement {
  const id = useId();
  const { question } = props;
  const options = question.options ?? [];
  const label = question.label || question.id;
  if (question.kind === "choices") {
    const chosen = Array.isArray(props.value) ? props.value : [];
    return (
      <fieldset {...stylex.props(s.trialQuestion)}>
        <legend {...stylex.props(s.textLabel)}>{label}</legend>
        {options.map((option) => (
          <label key={option.value} {...stylex.props(s.check)}>
            <input
              type="checkbox"
              checked={chosen.includes(option.value)}
              onChange={(event) => {
                const next = event.currentTarget.checked
                  ? [...chosen, option.value]
                  : chosen.filter((value) => value !== option.value);
                props.onChange(next.length > 0 ? next : undefined);
              }}
            />
            {option.label || option.value}
          </label>
        ))}
      </fieldset>
    );
  }
  return (
    <div {...stylex.props(s.trialQuestion)}>
      <label htmlFor={id} {...stylex.props(s.textLabel)}>
        {label}
      </label>
      <NativeSelect
        id={id}
        value={typeof props.value === "string" ? props.value : ""}
        onChange={(event) =>
          props.onChange(event.currentTarget.value || undefined)
        }
      >
        <option value="">Not answered</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label || option.value}
          </option>
        ))}
      </NativeSelect>
    </div>
  );
}

function Outcome(props: {
  draft: Record<string, unknown>;
  trial: FormTrialResponse;
}): ReactElement {
  const { trial, draft } = props;
  const parts = partsOf(draft);
  const readings = readingsOf(draft);
  if (trial.status === "invalid")
    return (
      <StudioStatus tone="error">
        The site could not run the form as it is now:{" "}
        {trial.issues
          .slice(0, 3)
          .map((issue) => issue.message)
          .join("; ")}
        .
      </StudioStatus>
    );
  if (trial.status !== "scored") return <></>;
  const readingNamed = (
    id: string,
  ): { title: string; band: (band: string | undefined) => string } => {
    const reading = readings.find((candidate) => candidate["id"] === id);
    const bands = reading ? bandsOf(reading) : [];
    const title =
      typeof reading?.["title"] === "string" && reading["title"] !== ""
        ? reading["title"]
        : id;
    return {
      title,
      band: (band) =>
        bands.find((candidate) => candidate.id === band)?.title ?? "",
    };
  };
  return (
    <div {...stylex.props(s.section)} data-form-trial-outcome="">
      {trial.results.map((result) => {
        const part = parts.find(
          (candidate) => candidate.id === result.dimension,
        );
        const scores = trial.scores.filter(
          (score) => score.dimension === result.dimension,
        );
        const most = Math.max(1, ...scores.map((score) => score.points));
        return (
          <div key={result.dimension} {...stylex.props(s.trialResult)}>
            <span {...stylex.props(s.cardKey)}>
              {part !== undefined && part.title !== ""
                ? part.title
                : result.dimension}
            </span>
            <span {...stylex.props(s.cardTitle)}>
              {outcomeTitle(parts, result.dimension, result.outcome)}
              {result.secondary &&
                `, with ${outcomeTitle(parts, result.dimension, result.secondary)}`}
            </span>
            <div {...stylex.props(s.bars)}>
              {scores.map((score) => (
                <div key={score.outcome} {...stylex.props(s.scoreBar)}>
                  <span {...stylex.props(s.barName)}>
                    {outcomeTitle(parts, score.dimension, score.outcome)}
                  </span>
                  <span {...stylex.props(s.barTrack)}>
                    <span
                      {...stylex.props(
                        s.barFill,
                        score.outcome === result.outcome && s.barWin,
                      )}
                      style={{ width: `${(score.points / most) * 100}%` }}
                    />
                  </span>
                  <span {...stylex.props(s.barPoints)}>{score.points}</span>
                </div>
              ))}
            </div>
          </div>
        );
      })}
      {trial.results.length === 0 && (
        <p {...stylex.props(s.lede)}>No part has a result yet.</p>
      )}
      {trial.readings.map((reading, index) => {
        const named = readingNamed(reading.reading);
        if (reading.kind === "profile")
          return (
            <div key={index} {...stylex.props(s.trialResult)}>
              <span {...stylex.props(s.cardKey)}>{named.title}</span>
              <span {...stylex.props(s.lede)}>
                {Object.entries(reading.axes)
                  .map(([axis, value]) => `${axis} ${value}`)
                  .join(" · ")}
              </span>
            </div>
          );
        const band = named.band(reading.band);
        return (
          <div key={index} {...stylex.props(s.trialResult)}>
            <span {...stylex.props(s.cardKey)}>{named.title}</span>
            <span {...stylex.props(s.cardTitle)}>
              {band || "No band"} · {reading.value}
            </span>
            {reading.kind === "lookup" && reading.line && (
              <p {...stylex.props(s.trialLine)}>{reading.line}</p>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function FormTrialPanel(props: {
  draft: Record<string, unknown>;
}): ReactElement {
  const api = useStudioApi();
  const [answers, setAnswers] = useState<Answers>({});
  const [state, setState] = useState<FormTrial>({ kind: "idle" });
  const move = useCallback(
    (
      step: Parameters<typeof formTrialMachine.next>[1],
      next: FormTrial,
    ): void => setState((now) => stepped(formTrialMachine, now, step, next)),
    [],
  );
  const questions = questionsOf(props.draft).flatMap((step) =>
    step.fields.filter((field) => (field.options?.length ?? 0) > 0),
  );
  const draftKey = JSON.stringify(props.draft);
  const answersKey = JSON.stringify(answers);
  useEffect(() => {
    if (Object.keys(answers).length === 0) {
      move("clear", { kind: "idle" });
      return;
    }
    const controller = new AbortController();
    move("score", { kind: "scoring" });
    const timer = setTimeout(() => {
      api
        .tryForm({ form: props.draft, answers }, controller.signal)
        .then((trial) => {
          if (!controller.signal.aborted)
            move("finish", { kind: "done", trial });
        })
        .catch((error: unknown) => {
          if (controller.signal.aborted) return;
          move("fail", {
            kind: "failed",
            message:
              error instanceof ApiError
                ? error.message
                : "The brain could not score the answers.",
          });
        });
    }, 300);
    return (): void => {
      clearTimeout(timer);
      controller.abort();
    };
    // The draft and answers are compared by what they hold.
  }, [api, draftKey, answersKey, move]);
  return (
    <aside
      aria-label="Try the test"
      {...stylex.props(s.trial)}
      data-form-trial=""
    >
      <h2 {...stylex.props(s.sectionTitle)}>Try it</h2>
      <p {...stylex.props(s.lede)}>
        Answer as a visitor would. The brain scores the form as it is now, the
        way the site does; nothing is saved or sent.
      </p>
      <div {...stylex.props(s.addRow)}>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => setAnswers(randomAnswers(questions))}
        >
          Answer at random
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={Object.keys(answers).length === 0}
          onClick={() => setAnswers({})}
        >
          Clear
        </Button>
      </div>
      <div aria-live="polite">
        {state.kind === "idle" && (
          <p {...stylex.props(s.lede)}>
            Choose answers below, or answer at random, to see what a visitor
            would get.
          </p>
        )}
        {state.kind === "failed" && (
          <StudioStatus tone="error">{state.message}</StudioStatus>
        )}
        {state.kind === "done" && (
          <Outcome draft={props.draft} trial={state.trial} />
        )}
        {state.kind === "scoring" && <p {...stylex.props(s.lede)}>Scoring…</p>}
      </div>
      <h3 {...stylex.props(s.sectionTitle)}>Answers</h3>
      {questions.length === 0 ? (
        <p {...stylex.props(s.lede)}>
          The form has no questions with answers to choose yet.
        </p>
      ) : (
        questions.map((question) => (
          <Answer
            key={question.id}
            question={question}
            value={answers[question.id]}
            onChange={(value) =>
              setAnswers((current) => {
                const { [question.id]: _old, ...rest } = current;
                return value === undefined
                  ? rest
                  : { ...rest, [question.id]: value };
              })
            }
          />
        ))
      )}
    </aside>
  );
}
