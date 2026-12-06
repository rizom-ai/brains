/** @jsxImportSource react */
import * as stylex from "@stylexjs/stylex";
import { Input, Textarea } from "@brains/app-ui-react";
import { isRecord } from "@brains/utils/is-record";
import { formatLabel } from "@brains/utils/string-utils";
import type { TranslationPath } from "@brains/utils/translation-path";
import { useId, useState, type ReactElement, type ReactNode } from "react";
import type { FieldDescriptor, ValidationIssue } from "./api";
import { Field, isFieldVisible } from "./entity-fields";
import { StudioStatus } from "./studio-status";
import { AtPath, TranslationText, useTranslating } from "./translation-mode";
import { formEditorStyles as s } from "./form-editor.styles";
import {
  FORM_EDITOR_PARTS,
  bandFor,
  bandsOf,
  formPartsShown,
  issuePlace,
  lineOf,
  partsOf,
  readingsOf,
  scoringOf,
  tableCells,
  typeGroups,
  withLine,
  withOutcome,
  withPart,
  type FormEditorPart,
  type FormPart,
} from "./form-model";

/**
 * A form edited as the test it is (docs/plans/form-editor-as-the-test.md):
 * its page, the types, the questions, the results, the comparisons, the
 * lines and the report, each a part of its own, named as a visitor meets
 * it. Every change is a change of one of the form's own fields; a save
 * checks the whole form as ever.
 */
export interface FormEditorProps {
  fields: readonly FieldDescriptor[];
  draft: Record<string, unknown>;
  readOnly: boolean;
  issues: ValidationIssue[] | undefined;
  /** Sets one of the form's own fields to a new value. */
  onChange: (descriptor: FieldDescriptor, value: unknown) => void;
}

/** The fields the parts own; every other field is the page's. */
const OWNED = new Set(["steps", "scoring", "report"]);

function child(
  descriptor: FieldDescriptor | undefined,
  name: string,
): FieldDescriptor | undefined {
  return (
    descriptor?.fields?.find((field) => field.name === name) ??
    descriptor?.variants
      ?.flatMap((variant) => variant.fields)
      .find((field) => field.name === name)
  );
}

/** Issues under a field, as the field itself sees them. */
function issuesUnder(
  issues: ValidationIssue[] | undefined,
  name: string,
): ValidationIssue[] | undefined {
  return issues
    ?.filter((issue) => issue.path[0] === name)
    .map((issue) => ({ ...issue, path: issue.path.slice(1) }));
}

/**
 * One of the form's texts: written as ever in the form's own language, its
 * original over its translation while a translation is written.
 */
function FormText(props: {
  label: string;
  value: string;
  path: TranslationPath;
  onChange: (value: string) => void;
  readOnly: boolean;
  long?: boolean;
  hideLabel?: boolean;
}): ReactElement {
  const id = useId();
  const translating = useTranslating();
  if (translating)
    return (
      <TranslationText
        descriptor={{
          name: props.label,
          label: props.label,
          widget: props.long ? "text" : "string",
          translatable: true,
        }}
        original={props.value}
        path={props.path}
        readOnly={props.readOnly}
      />
    );
  const control = {
    id,
    value: props.value,
    readOnly: props.readOnly,
    "aria-label": props.hideLabel ? props.label : undefined,
    onChange: (event: { currentTarget: { value: string } }): void =>
      props.onChange(event.currentTarget.value),
  };
  return (
    <div {...stylex.props(s.text)}>
      {!props.hideLabel && (
        <label htmlFor={id} {...stylex.props(s.textLabel)}>
          {props.label}
        </label>
      )}
      {props.long ? (
        <Textarea {...control} rows={3} />
      ) : (
        <Input {...control} type="text" />
      )}
    </div>
  );
}

function Tabs<T extends string>(props: {
  label: string;
  choices: readonly { id: T; label: string }[];
  chosen: T | undefined;
  onChoose: (id: T) => void;
}): ReactElement {
  return (
    <div role="group" aria-label={props.label} {...stylex.props(s.tabs)}>
      {props.choices.map((choice) => (
        <button
          key={choice.id}
          type="button"
          aria-pressed={choice.id === props.chosen}
          onClick={() => props.onChoose(choice.id)}
          {...stylex.props(s.tab, choice.id === props.chosen && s.tabChosen)}
        >
          {choice.label}
        </button>
      ))}
    </div>
  );
}

function Part(props: {
  title: string;
  lede: string;
  children: ReactNode;
}): ReactElement {
  return (
    <section {...stylex.props(s.part)} data-form-editor-part={props.title}>
      <h2 {...stylex.props(s.partTitle)}>{props.title}</h2>
      <p {...stylex.props(s.lede)}>{props.lede}</p>
      {props.children}
    </section>
  );
}

/** A field of the form drawn as Studio draws it, at its place. */
function OwnField(props: {
  path: readonly string[];
  descriptor: FieldDescriptor | undefined;
  value: unknown;
  issues: ValidationIssue[] | undefined;
  readOnly: boolean;
  onChange: (value: unknown) => void;
}): ReactElement | null {
  const { descriptor } = props;
  if (!descriptor) return null;
  const field = (
    <Field
      descriptor={descriptor}
      value={props.value}
      readOnly={props.readOnly}
      issues={props.issues}
      onChange={props.onChange}
    />
  );
  return props.path.reduceRight<ReactElement>(
    (inner, segment) => <AtPath segment={segment}>{inner}</AtPath>,
    field,
  );
}

const typeName = (id: string): string => formatLabel(id);

function TypesPart(props: PartProps): ReactElement {
  const parts = partsOf(props.draft);
  const translating = useTranslating();
  const dimension = child(props.scoringField, "dimensions");
  return (
    <Part
      title="Types"
      lede="Each part of the test sorts the visitor into one of its types. Parts that share their types show them side by side, each part with its own name for them."
    >
      {typeGroups(parts).map((group) => (
        <div
          key={group.parts.map((part) => part.id).join()}
          {...stylex.props(s.scroll)}
        >
          <table {...stylex.props(s.table)}>
            <thead>
              <tr>
                <th scope="col" {...stylex.props(s.head)}>
                  Type
                </th>
                {group.parts.map((part) => (
                  <th key={part.id} scope="col" {...stylex.props(s.head)}>
                    <FormText
                      label={`Part: ${part.title || part.id}`}
                      hideLabel
                      value={part.title}
                      path={partPath(part.id, "title")}
                      readOnly={props.readOnly}
                      onChange={(title) =>
                        props.setScoring(
                          withPart(props.scoring, part.id, { title }),
                        )
                      }
                    />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {group.types.map((type) => (
                <tr key={type}>
                  <th scope="row" {...stylex.props(s.rowHead)}>
                    {typeName(type)}
                  </th>
                  {group.parts.map((part) => (
                    <td key={part.id} {...stylex.props(s.cell)}>
                      <FormText
                        label={`${part.title}: ${typeName(type)}`}
                        hideLabel
                        value={
                          part.outcomes.find((outcome) => outcome.id === type)
                            ?.title ?? ""
                        }
                        path={outcomePath(part.id, type, "title")}
                        readOnly={props.readOnly}
                        onChange={(title) =>
                          props.setScoring(
                            withOutcome(props.scoring, part.id, type, {
                              title,
                            }),
                          )
                        }
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
      {!translating && dimension && (
        <PartSettings {...props} parts={parts} dimension={dimension} />
      )}
    </Part>
  );
}

/** How each part picks its type when answers tie or split: its own
 * settings, kept out of the way. */
function PartSettings(
  props: PartProps & { parts: FormPart[]; dimension: FieldDescriptor },
): ReactElement {
  const settings = (props.dimension.fields ?? []).filter(
    (field) => !["id", "title", "outcomes"].includes(field.name),
  );
  const dimensions = Array.isArray(props.scoring["dimensions"])
    ? props.scoring["dimensions"]
    : [];
  return (
    <details {...stylex.props(s.details)}>
      <summary {...stylex.props(s.summary)}>
        How each part decides between close types
      </summary>
      {props.parts.map((part, index) => {
        const stored: unknown = dimensions[index];
        const values = isRecord(stored) ? stored : {};
        return (
          <div key={part.id} {...stylex.props(s.section)}>
            <h3 {...stylex.props(s.sectionTitle)}>{part.title}</h3>
            {settings
              .filter((field) => isFieldVisible(field, values))
              .map((field) => (
                <Field
                  key={field.name}
                  descriptor={field}
                  value={values[field.name]}
                  readOnly={props.readOnly}
                  onChange={(raw) =>
                    props.setScoring(
                      withPart(props.scoring, part.id, {
                        [field.name]:
                          field.widget === "number" && raw !== ""
                            ? Number(raw)
                            : raw,
                      }),
                    )
                  }
                />
              ))}
          </div>
        );
      })}
    </details>
  );
}

const partPath = (partId: string, field: string): TranslationPath => [
  "scoring",
  "dimensions",
  { key: "id", value: partId },
  field,
];

const outcomePath = (
  partId: string,
  outcomeId: string,
  field: string,
): TranslationPath => [
  ...partPath(partId, "outcomes"),
  { key: "id", value: outcomeId },
  field,
];

function ResultsPart(props: PartProps): ReactElement {
  const parts = partsOf(props.draft);
  const [chosen, choose] = useState<string>();
  const part = parts.find((candidate) => candidate.id === chosen) ?? parts[0];
  return (
    <Part
      title="Results"
      lede="What the visitor reads about each type they get, on the thanks page and in the report."
    >
      <Tabs
        label="Part"
        choices={parts.map((candidate) => ({
          id: candidate.id,
          label: candidate.title || candidate.id,
        }))}
        chosen={part?.id}
        onChoose={choose}
      />
      {part && (
        <div {...stylex.props(s.cards)}>
          {part.outcomes.map((outcome) => (
            <div key={outcome.id} {...stylex.props(s.card)}>
              <span {...stylex.props(s.cardKey)}>{typeName(outcome.id)}</span>
              <span {...stylex.props(s.cardTitle)}>
                {outcome.title || typeName(outcome.id)}
              </span>
              <FormText
                label={`What ${outcome.title || typeName(outcome.id)} reads`}
                hideLabel
                long
                value={outcome.body}
                path={outcomePath(part.id, outcome.id, "body")}
                readOnly={props.readOnly}
                onChange={(body) =>
                  props.setScoring(
                    withOutcome(props.scoring, part.id, outcome.id, { body }),
                  )
                }
              />
            </div>
          ))}
        </div>
      )}
    </Part>
  );
}

function LinesPart(props: PartProps): ReactElement {
  const parts = partsOf(props.draft);
  const lookups = readingsOf(props.draft).filter((reading) =>
    isRecord(reading["lines"]),
  );
  const [chosenReading, chooseReading] = useState<string>();
  const reading =
    lookups.find((candidate) => candidate["id"] === chosenReading) ??
    lookups[0];
  const [chosenRow, chooseRow] = useState<string>();
  if (!reading) return <></>;
  const readingId = String(reading["id"]);
  const rowsPart = parts.find((part) => part.id === reading["rows"]);
  const columnsPart = parts.find((part) => part.id === reading["columns"]);
  const rows = rowsPart?.outcomes ?? [];
  const row = rows.find((outcome) => outcome.id === chosenRow) ?? rows[0];
  const cells = tableCells(props.draft, String(reading["table"] ?? ""));
  const bands = bandsOf(reading);
  return (
    <Part
      title="Lines"
      lede={`One line for every pair of types. Pick a ${rowsPart?.title ?? "row"} to read its lines in full, each with the rating its table gives.`}
    >
      {lookups.length > 1 && (
        <Tabs
          label="Comparison"
          choices={lookups.map((candidate) => ({
            id: String(candidate["id"]),
            label: String(candidate["title"] ?? candidate["id"]),
          }))}
          chosen={readingId}
          onChoose={chooseReading}
        />
      )}
      <Tabs
        label={rowsPart?.title ?? "Row"}
        choices={rows.map((outcome) => ({
          id: outcome.id,
          label: outcome.title || typeName(outcome.id),
        }))}
        chosen={row?.id}
        onChoose={chooseRow}
      />
      {row && (
        <div>
          {(columnsPart?.outcomes ?? []).map((column) => {
            const steps = cells[row.id]?.[column.id];
            const band =
              steps === undefined ? undefined : bandFor(bands, steps);
            const name = column.title || typeName(column.id);
            return (
              <div key={column.id} {...stylex.props(s.line)}>
                <div {...stylex.props(s.lineWho)}>
                  <span {...stylex.props(s.lineName)}>{name}</span>
                  <span {...stylex.props(s.lineKey)}>
                    {typeName(column.id)}
                    {steps !== undefined && ` · ${steps}`}
                  </span>
                  {band && (
                    <span {...stylex.props(s.rating)}>{band.title}</span>
                  )}
                </div>
                <FormText
                  label={`${row.title || typeName(row.id)} with ${name}`}
                  hideLabel
                  long
                  value={lineOf(reading, row.id, column.id)}
                  path={[
                    "scoring",
                    "readings",
                    { key: "id", value: readingId },
                    "lines",
                    row.id,
                    column.id,
                  ]}
                  readOnly={props.readOnly}
                  onChange={(line) =>
                    props.setScoring(
                      withLine(
                        props.scoring,
                        readingId,
                        row.id,
                        column.id,
                        line,
                      ),
                    )
                  }
                />
              </div>
            );
          })}
        </div>
      )}
    </Part>
  );
}

interface PartProps {
  draft: Record<string, unknown>;
  scoring: Record<string, unknown>;
  scoringField: FieldDescriptor | undefined;
  readOnly: boolean;
  setScoring: (scoring: Record<string, unknown>) => void;
}

export function FormEditor(props: FormEditorProps): ReactElement {
  const { draft, fields, readOnly, issues } = props;
  const shown = formPartsShown(draft);
  const [chosen, choose] = useState<FormEditorPart>("page");
  const part = shown.includes(chosen) ? chosen : "page";
  const field = (name: string): FieldDescriptor | undefined =>
    fields.find((candidate) => candidate.name === name);
  const scoringField = field("scoring");
  const scoring = scoringOf(draft);
  const partProps: PartProps = {
    draft,
    scoring,
    scoringField,
    readOnly,
    setScoring: (next) => {
      if (scoringField) props.onChange(scoringField, next);
    },
  };
  const own = (path: string[]): ReactElement | null => {
    const [name = "", ...rest] = path;
    const top = field(name);
    const descriptor = rest.reduce<FieldDescriptor | undefined>(
      (at, segment) => child(at, segment),
      top,
    );
    const container = (value: unknown, at: readonly string[]): unknown =>
      at.reduce<unknown>(
        (node, segment) => (isRecord(node) ? node[segment] : undefined),
        value,
      );
    return (
      <OwnField
        path={path.slice(0, -1)}
        descriptor={descriptor}
        value={container(draft[name], rest)}
        issues={rest.reduce(issuesUnder, issuesUnder(issues, name))}
        readOnly={readOnly}
        onChange={(value) => {
          if (!top) return;
          if (rest.length === 0) {
            props.onChange(top, value);
            return;
          }
          const stored = draft[name];
          const parent = isRecord(stored) ? stored : {};
          const [key = ""] = rest;
          props.onChange(top, { ...parent, [key]: value });
        }}
      />
    );
  };
  const located = (issues ?? []).map((issue) => ({
    issue,
    place: issuePlace(draft, issue.path),
  }));
  const label = (id: FormEditorPart): string =>
    FORM_EDITOR_PARTS.find((candidate) => candidate.id === id)?.label ?? id;
  return (
    <div {...stylex.props(s.editor)} data-form-editor="">
      <nav aria-label="Parts of the test" {...stylex.props(s.bar)}>
        {shown.map((id, index) => (
          <button
            key={id}
            type="button"
            aria-current={id === part ? "true" : undefined}
            onClick={() => choose(id)}
            {...stylex.props(s.barButton, id === part && s.barCurrent)}
          >
            <span {...stylex.props(s.barNumber)}>{index + 1}</span>
            {label(id)}
          </button>
        ))}
      </nav>
      {located.length > 0 && (
        <StudioStatus tone="error">
          <span {...stylex.props(s.issues)}>
            {located.map(({ issue, place }, index) => (
              <button
                key={index}
                type="button"
                onClick={() => choose(place.part)}
                {...stylex.props(s.issueButton)}
              >
                {label(place.part)}
                {place.where && ` › ${place.where}`}: {issue.message}
              </button>
            ))}
          </span>
        </StudioStatus>
      )}
      {part === "page" && (
        <Part
          title="Page"
          lede="Where the test is, what it is called, what the visitor reads before the first question, and what they see when they send it."
        >
          {fields
            .filter((descriptor) => !OWNED.has(descriptor.name))
            .filter((descriptor) => isFieldVisible(descriptor, draft))
            .map((descriptor) => (
              <div key={descriptor.name}>{own([descriptor.name])}</div>
            ))}
        </Part>
      )}
      {part === "types" && <TypesPart {...partProps} />}
      {part === "questions" && (
        <Part
          title="Questions"
          lede="The questions, part by part, as the visitor answers them, and what each answer counts for."
        >
          {own(["steps"])}
        </Part>
      )}
      {part === "results" && <ResultsPart {...partProps} />}
      {part === "comparisons" && (
        <Part
          title="Comparisons"
          lede="How the results are read against each other, and the tables they are read with."
        >
          {own(["scoring", "readings"])}
          {own(["scoring", "tables"])}
        </Part>
      )}
      {part === "lines" && <LinesPart {...partProps} />}
      {part === "report" && (
        <Part
          title="Report"
          lede="What the brain is told when it writes the report it emails to the visitor."
        >
          {own(["report"])}
        </Part>
      )}
    </div>
  );
}
