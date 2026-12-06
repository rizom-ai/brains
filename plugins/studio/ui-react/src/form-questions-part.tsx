/** @jsxImportSource react */
import * as stylex from "@stylexjs/stylex";
import { Button, NativeSelect } from "@brains/app-ui-react";
import type { TranslationPath } from "@brains/utils/translation-path";
import { useState, type ReactElement } from "react";
import type { FieldDescriptor } from "./api";
import { Field } from "./entity-fields";
import { FormText, Part, child, type PartProps } from "./form-editor-kit";
import { formEditorStyles as s } from "./form-editor.styles";
import { partsOf } from "./form-model";
import {
  QUESTION_KINDS,
  listOf,
  moved,
  newOptionValue,
  newQuestion,
  newStep,
  pointChoices,
  questionsOf,
  withOption,
  withQuestion,
  withStep,
  type FormOption,
  type FormQuestion,
  type FormStep,
  type PointChoice,
} from "./form-questions";
import { useTranslating } from "./translation-mode";

/**
 * The questions as the visitor answers them, step by step: each question's
 * words, and each answer with what it counts for, changed right there. While
 * a translation is written only the words show.
 */
export interface QuestionsPartProps extends PartProps {
  stepsField: FieldDescriptor | undefined;
  setSteps: (steps: Record<string, unknown>[]) => void;
}

type Stored = Record<string, unknown>;

const stepPath = (stepId: string, field: string): TranslationPath => [
  "steps",
  { key: "id", value: stepId },
  field,
];
const questionPath = (
  stepId: string,
  questionId: string,
  field: string,
): TranslationPath => [
  ...stepPath(stepId, "fields"),
  { key: "id", value: questionId },
  field,
];

const kindName = (kind: string): string =>
  QUESTION_KINDS.find((candidate) => candidate.kind === kind)?.label ?? kind;

/** What a question of a kind holds beside its words and answers. */
function settingsOf(
  stepsField: FieldDescriptor | undefined,
  kind: string,
): FieldDescriptor[] {
  const fields = child(stepsField, "fields");
  const variant = fields?.variants?.find(
    (candidate) => candidate.value === kind,
  );
  return (variant?.fields ?? []).filter(
    (field) => !["id", "label", "options"].includes(field.name),
  );
}

function Points(props: {
  option: FormOption;
  choices: readonly PointChoice[];
  readOnly: boolean;
  onChange: (scores: FormOption["scores"]) => void;
}): ReactElement {
  const { scores } = props.option;
  const key = (dimension: string, outcome: string): string =>
    `${dimension}\u0000${outcome}`;
  const set = (index: number, next: FormOption["scores"][number]): void =>
    props.onChange(scores.map((score, at) => (at === index ? next : score)));
  const first = props.choices[0];
  return (
    <div {...stylex.props(s.points)}>
      {scores.map((score, index) => (
        <span key={index} {...stylex.props(s.point)} data-form-point="">
          <NativeSelect
            aria-label="Counts for"
            value={key(score.dimension, score.outcome)}
            disabled={props.readOnly}
            xstyle={s.pointSelect}
            onChange={(event) => {
              const choice = props.choices.find(
                (candidate) =>
                  key(candidate.dimension, candidate.outcome) ===
                  event.currentTarget.value,
              );
              if (choice)
                set(index, {
                  ...score,
                  dimension: choice.dimension,
                  outcome: choice.outcome,
                });
            }}
          >
            {!props.choices.some(
              (choice) =>
                choice.dimension === score.dimension &&
                choice.outcome === score.outcome,
            ) && (
              <option value={key(score.dimension, score.outcome)}>
                {score.dimension}: {score.outcome} (not in the form)
              </option>
            )}
            {props.choices.map((choice) => (
              <option
                key={key(choice.dimension, choice.outcome)}
                value={key(choice.dimension, choice.outcome)}
              >
                {choice.label}
              </option>
            ))}
          </NativeSelect>
          <button
            type="button"
            aria-label="Fewer points"
            disabled={props.readOnly}
            onClick={() => set(index, { ...score, weight: score.weight - 1 })}
            {...stylex.props(s.step)}
          >
            −
          </button>
          <span {...stylex.props(s.weight)} aria-label="Points">
            {score.weight > 0 ? `+${score.weight}` : score.weight}
          </span>
          <button
            type="button"
            aria-label="More points"
            disabled={props.readOnly}
            onClick={() => set(index, { ...score, weight: score.weight + 1 })}
            {...stylex.props(s.step)}
          >
            +
          </button>
          <button
            type="button"
            aria-label="Count for nothing here"
            disabled={props.readOnly}
            onClick={() =>
              props.onChange(scores.filter((_, at) => at !== index))
            }
            {...stylex.props(s.step)}
          >
            ×
          </button>
        </span>
      ))}
      {first && !props.readOnly && (
        <button
          type="button"
          onClick={() =>
            props.onChange([
              ...scores,
              { dimension: first.dimension, outcome: first.outcome, weight: 1 },
            ])
          }
          {...stylex.props(s.add)}
        >
          Add points
        </button>
      )}
    </div>
  );
}

function ItemActions(props: {
  noun: string;
  readOnly: boolean;
  first: boolean;
  last: boolean;
  onMove: (by: -1 | 1) => void;
  onRemove: () => void;
}): ReactElement | null {
  if (props.readOnly) return null;
  return (
    <span {...stylex.props(s.itemActions)}>
      <button
        type="button"
        aria-label={`Move the ${props.noun} up`}
        disabled={props.first}
        onClick={() => props.onMove(-1)}
        {...stylex.props(s.step)}
      >
        ↑
      </button>
      <button
        type="button"
        aria-label={`Move the ${props.noun} down`}
        disabled={props.last}
        onClick={() => props.onMove(1)}
        {...stylex.props(s.step)}
      >
        ↓
      </button>
      <button
        type="button"
        aria-label={`Remove the ${props.noun}`}
        onClick={props.onRemove}
        {...stylex.props(s.step)}
      >
        ×
      </button>
    </span>
  );
}

function Question(props: {
  step: FormStep;
  question: FormQuestion;
  stored: Stored;
  index: number;
  count: number;
  choices: readonly PointChoice[];
  settings: FieldDescriptor[];
  readOnly: boolean;
  translating: boolean;
  change: (change: (field: Stored) => Stored) => void;
  changeOption: (value: string, change: (option: Stored) => Stored) => void;
  move: (by: -1 | 1) => void;
  remove: () => void;
}): ReactElement {
  const { step, question, readOnly, translating } = props;
  const options = question.options;
  return (
    <div {...stylex.props(s.question)} data-form-question={question.id}>
      {!translating && (
        <div {...stylex.props(s.questionHead)}>
          <span {...stylex.props(s.cardKey)}>{kindName(question.kind)}</span>
          <ItemActions
            noun="question"
            readOnly={readOnly}
            first={props.index === 0}
            last={props.index === props.count - 1}
            onMove={props.move}
            onRemove={props.remove}
          />
        </div>
      )}
      <FormText
        label="Question"
        value={question.label}
        path={questionPath(step.id, question.id, "label")}
        readOnly={readOnly}
        onChange={(label) => props.change((field) => ({ ...field, label }))}
      />
      {options && (
        <div {...stylex.props(s.answers)}>
          {options.map((option, index) => (
            <div
              key={option.value}
              {...stylex.props(s.answer)}
              data-form-answer={option.value}
            >
              <FormText
                label={`Answer ${index + 1}`}
                hideLabel
                value={option.label}
                path={[
                  ...questionPath(step.id, question.id, "options"),
                  { key: "value", value: option.value },
                  "label",
                ]}
                readOnly={readOnly}
                onChange={(label) =>
                  props.changeOption(option.value, (stored) => ({
                    ...stored,
                    label,
                  }))
                }
              />
              {!translating && (
                <>
                  <Points
                    option={option}
                    choices={props.choices}
                    readOnly={readOnly}
                    onChange={(scores) =>
                      props.changeOption(option.value, (stored) => ({
                        ...stored,
                        scores,
                      }))
                    }
                  />
                  <ItemActions
                    noun="answer"
                    readOnly={readOnly}
                    first={index === 0}
                    last={index === options.length - 1}
                    onMove={(by) =>
                      props.change((field) => ({
                        ...field,
                        options: moved(listOf(field["options"]), index, by),
                      }))
                    }
                    onRemove={() =>
                      props.change((field) => ({
                        ...field,
                        options: listOf(field["options"]).filter(
                          (_, at) => at !== index,
                        ),
                      }))
                    }
                  />
                </>
              )}
            </div>
          ))}
          {!translating && !readOnly && (
            <button
              type="button"
              onClick={() =>
                props.change((field) => {
                  const list = listOf(field["options"]);
                  return {
                    ...field,
                    options: [
                      ...list,
                      { value: newOptionValue(list), label: "", scores: [] },
                    ],
                  };
                })
              }
              {...stylex.props(s.add)}
            >
              Add an answer
            </button>
          )}
        </div>
      )}
      {!translating && props.settings.length > 0 && (
        <div {...stylex.props(s.settings)}>
          {props.settings.map((setting) => (
            <Field
              key={setting.name}
              descriptor={setting}
              value={props.stored[setting.name]}
              readOnly={readOnly}
              onChange={(raw) =>
                props.change((field) => {
                  const { [setting.name]: _old, ...rest } = field;
                  if (raw === "" || raw === undefined) return rest;
                  return {
                    ...rest,
                    [setting.name]:
                      setting.widget === "number" ? Number(raw) : raw,
                  };
                })
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}

function AddQuestion(props: { onAdd: (kind: string) => void }): ReactElement {
  const [kind, setKind] = useState("choice");
  return (
    <div {...stylex.props(s.addRow)}>
      <NativeSelect
        aria-label="Kind of question"
        value={kind}
        onChange={(event) => setKind(event.currentTarget.value)}
        xstyle={s.pointSelect}
      >
        {QUESTION_KINDS.map((option) => (
          <option key={option.kind} value={option.kind}>
            {option.label}
          </option>
        ))}
      </NativeSelect>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => props.onAdd(kind)}
      >
        Add a question
      </Button>
    </div>
  );
}

export function QuestionsPart(props: QuestionsPartProps): ReactElement {
  const translating = useTranslating();
  const { readOnly } = props;
  const steps = questionsOf(props.draft);
  const stored = listOf(props.draft["steps"]);
  const choices = pointChoices(partsOf(props.draft));
  const storedField = (stepIndex: number, index: number): Stored =>
    listOf(stored[stepIndex]?.["fields"])[index] ?? {};
  return (
    <Part
      title="Questions"
      lede={
        choices.length > 0
          ? "The questions, part by part, as the visitor answers them. Each answer shows what it counts for; change its points right there."
          : "The questions, part by part, as the visitor answers them."
      }
    >
      {steps.map((step, stepIndex) => (
        <section
          key={step.id}
          {...stylex.props(s.stepCard)}
          data-form-step={step.id}
        >
          <div {...stylex.props(s.questionHead)}>
            <span {...stylex.props(s.cardKey)}>Step {stepIndex + 1}</span>
            {!translating && (
              <ItemActions
                noun="step"
                readOnly={readOnly}
                first={stepIndex === 0}
                last={stepIndex === steps.length - 1}
                onMove={(by) => props.setSteps(moved(stored, stepIndex, by))}
                onRemove={() =>
                  props.setSteps(stored.filter((_, at) => at !== stepIndex))
                }
              />
            )}
          </div>
          <FormText
            label="Title"
            value={step.title}
            path={stepPath(step.id, "title")}
            readOnly={readOnly}
            onChange={(title) =>
              props.setSteps(
                withStep(stored, step.id, (entry) => ({ ...entry, title })),
              )
            }
          />
          <FormText
            label="Introduction"
            long
            value={step.intro}
            path={stepPath(step.id, "intro")}
            readOnly={readOnly}
            onChange={(intro) =>
              props.setSteps(
                withStep(stored, step.id, (entry) => {
                  const { intro: _old, ...rest } = entry;
                  return intro === "" ? rest : { ...rest, intro };
                }),
              )
            }
          />
          {step.fields.map((question, index) => (
            <Question
              key={question.id}
              step={step}
              question={question}
              stored={storedField(stepIndex, index)}
              index={index}
              count={step.fields.length}
              choices={choices}
              settings={settingsOf(props.stepsField, question.kind)}
              readOnly={readOnly}
              translating={translating}
              change={(change) =>
                props.setSteps(
                  withQuestion(stored, step.id, question.id, change),
                )
              }
              changeOption={(value, change) =>
                props.setSteps(
                  withOption(stored, step.id, question.id, value, change),
                )
              }
              move={(by) =>
                props.setSteps(
                  withStep(stored, step.id, (entry) => ({
                    ...entry,
                    fields: moved(listOf(entry["fields"]), index, by),
                  })),
                )
              }
              remove={() =>
                props.setSteps(
                  withStep(stored, step.id, (entry) => ({
                    ...entry,
                    fields: listOf(entry["fields"]).filter(
                      (_, at) => at !== index,
                    ),
                  })),
                )
              }
            />
          ))}
          {!translating && !readOnly && (
            <AddQuestion
              onAdd={(kind) =>
                props.setSteps(
                  withStep(stored, step.id, (entry) => ({
                    ...entry,
                    fields: [
                      ...listOf(entry["fields"]),
                      newQuestion(kind, stored),
                    ],
                  })),
                )
              }
            />
          )}
        </section>
      ))}
      {!translating && !readOnly && (
        <button
          type="button"
          onClick={() => props.setSteps([...stored, newStep(stored)])}
          {...stylex.props(s.add)}
        >
          Add a step
        </button>
      )}
    </Part>
  );
}
