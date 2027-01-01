/** @jsxImportSource react */
import * as stylex from "@stylexjs/stylex";
import { Button } from "@brains/app-ui-react";
import { isRecord } from "@brains/utils/is-record";
import type { TranslationPath } from "@brains/utils/translation-path";
import { useState, type ReactElement } from "react";
import type { FieldDescriptor, ValidationIssue } from "./api";
import { Field } from "./entity-fields";
import { isFieldVisible } from "./field-visibility";
import { isDestinationIssue } from "./new-entry";
import { StudioStatus } from "./studio-status";
import { textAt } from "@brains/utils/translation-path";
import { translatableTexts } from "../../src/translation-texts";
import {
  AtPath,
  languageName,
  useTranslating,
  useTranslationVersion,
  useTranslationWriter,
} from "./translation-mode";
import { SheetBar } from "./form-sheet-bar";
import { applyChanges, linesSheetOf, textsSheetOf } from "./form-sheets";
import {
  AddNamed,
  Choice,
  FormText,
  Part,
  Percent,
  Tabs,
  child,
  typeName,
  type PartProps,
} from "./form-editor-kit";
import { QuestionsPart } from "./form-questions-part";
import { ComparisonsPart } from "./form-comparisons-part";
import { FormTrialPanel } from "./form-trial-panel";
import { typeUses, withTypeAdded, withoutType } from "./form-comparisons";
import { listOf, questionsOf } from "./form-questions";
import { formEditorStyles as s } from "./form-editor.styles";
import {
  END_FIELDS,
  FORM_EDITOR_PARTS,
  bandFor,
  bandsOf,
  formPartsShown,
  issuePlace,
  lineOf,
  partOfText,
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
 * A form edited as the test it is:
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

function TypesPart(props: PartProps): ReactElement {
  const parts = partsOf(props.draft);
  const translating = useTranslating();
  const [removing, setRemoving] = useState<{ group: string; type: string }>();
  return (
    <Part
      title="Types"
      lede="Each part of the test sorts the visitor into one of its types. Parts that share their types show them side by side, each part with its own name for them. A type added or removed here is added to or removed from every part beside it, and from the tables and lines they are read with."
    >
      {typeGroups(parts).map((group) => {
        const key = group.parts.map((part) => part.id).join();
        const partIds = group.parts.map((part) => part.id);
        const named = (type: string): string => {
          const title = group.parts[0]?.outcomes.find(
            (outcome) => outcome.id === type,
          )?.title;
          return title === undefined || title === "" ? typeName(type) : title;
        };
        const confirming = removing?.group === key ? removing.type : undefined;
        const uses =
          confirming === undefined
            ? []
            : typeUses(props.draft, group.parts, confirming);
        return (
          <div key={key} {...stylex.props(s.section)}>
            <div {...stylex.props(s.scroll)}>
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
                    {!translating && !props.readOnly && (
                      <td {...stylex.props(s.head, s.typeRemove)} />
                    )}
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
                              part.outcomes.find(
                                (outcome) => outcome.id === type,
                              )?.title ?? ""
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
                      {!translating && !props.readOnly && (
                        <td {...stylex.props(s.cell, s.typeRemove)}>
                          <button
                            type="button"
                            aria-label={`Remove ${named(type)}`}
                            onClick={() => setRemoving({ group: key, type })}
                            {...stylex.props(s.step)}
                          >
                            ×
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {confirming !== undefined && (
              <StudioStatus tone="error">
                <span {...stylex.props(s.confirm)}>
                  <span>
                    Remove {named(confirming)} from{" "}
                    {group.parts.map((part) => part.title).join(", ")}
                    {uses.length > 0 ? `, with ${uses.join(", ")}?` : "?"}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    onClick={() => {
                      const without = withoutType(
                        props.draft,
                        partIds,
                        confirming,
                      );
                      props.setScoring(without.scoring);
                      if (Array.isArray(props.draft["steps"]))
                        props.setSteps(without.steps);
                      setRemoving(undefined);
                    }}
                  >
                    Remove
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setRemoving(undefined)}
                  >
                    Keep it
                  </Button>
                </span>
              </StudioStatus>
            )}
            {!translating && !props.readOnly && (
              <AddNamed
                label="Name of the new type"
                action="Add a type"
                onAdd={(title) =>
                  props.setScoring(
                    withTypeAdded(props.scoring, partIds, title).scoring,
                  )
                }
              />
            )}
          </div>
        );
      })}
      {!translating && <PartSettings {...props} parts={parts} />}
    </Part>
  );
}

/** How each part picks its type when answers tie or split: its own
 * settings, each in words, kept out of the way. */
function PartSettings(props: PartProps & { parts: FormPart[] }): ReactElement {
  const questions = questionsOf(props.draft).flatMap((step) =>
    step.fields.filter((field) => field.options !== undefined),
  );
  const dimensions = listOf(props.scoring["dimensions"]);
  const set = (partId: string, settings: Record<string, unknown>): void =>
    props.setScoring(withPart(props.scoring, partId, settings));
  return (
    <details {...stylex.props(s.details)}>
      <summary {...stylex.props(s.summary)}>
        How each part decides between close types
      </summary>
      {props.parts.map((part, index) => {
        const values = dimensions[index] ?? {};
        const ratio = (name: string): string =>
          typeof values[name] === "number"
            ? String(Math.round(Number(values[name]) * 100))
            : "";
        const setRatio = (name: string, typed: string): void =>
          set(part.id, {
            [name]: typed.trim() === "" ? undefined : Number(typed) / 100,
          });
        return (
          <div key={part.id} {...stylex.props(s.section)}>
            <h3 {...stylex.props(s.sectionTitle)}>{part.title}</h3>
            <div {...stylex.props(s.settings)}>
              <Choice
                label="A tie is settled by the answer to"
                value={String(values["tieBreaker"] ?? "")}
                none="No question: the first type listed wins"
                choices={questions.map((question) => ({
                  value: question.id,
                  label: question.label || question.id,
                }))}
                readOnly={props.readOnly}
                onChange={(tieBreaker) => set(part.id, { tieBreaker })}
              />
              <Choice
                label="When no answer counts for this part"
                value={String(values["default"] ?? "")}
                none="It has no result"
                choices={part.outcomes.map((outcome) => ({
                  value: outcome.id,
                  label: outcome.title || typeName(outcome.id),
                }))}
                readOnly={props.readOnly}
                onChange={(chosen) => set(part.id, { default: chosen })}
              />
              <Percent
                label="Name a second type when it scores at least this share of the first"
                value={ratio("secondaryRatio")}
                readOnly={props.readOnly}
                onChange={(typed) => setRatio("secondaryRatio", typed)}
              />
              <Percent
                label="No clear result when the first type has less than this share of the points"
                value={ratio("minShare")}
                readOnly={props.readOnly}
                onChange={(typed) => setRatio("minShare", typed)}
              />
            </div>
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
  const version = useTranslationVersion();
  const writer = useTranslationWriter();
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
      <SheetBar
        sheet={textsSheetOf(props.draft, version)}
        title={
          typeof props.draft["title"] === "string" ? props.draft["title"] : ""
        }
        file="result-texts"
        language={writer?.language}
        noun="texts"
        note={`A row per type of each part, with the text a visitor reads${writer ? ` in ${languageName(writer.language)}` : ""}.`}
        readOnly={props.readOnly}
        apply={props.applyChanges}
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
  const version = useTranslationVersion();
  const writer = useTranslationWriter();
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
      <SheetBar
        sheet={linesSheetOf(props.draft, readingId, version)}
        title={
          typeof props.draft["title"] === "string" ? props.draft["title"] : ""
        }
        file={`lines-${readingId}`}
        language={writer?.language}
        noun="lines"
        note={`A row per ${rowsPart?.title ?? "row"} type and a column per type it meets, with its line${writer ? ` in ${languageName(writer.language)}` : ""}.`}
        readOnly={props.readOnly}
        apply={props.applyChanges}
      />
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

export function FormEditor(props: FormEditorProps): ReactElement {
  const { draft, fields, readOnly, issues } = props;
  const shown = formPartsShown(draft);
  const [chosen, choose] = useState<FormEditorPart>("start");
  const [trying, setTrying] = useState(false);
  const translating = useTranslating();
  const version = useTranslationVersion();
  const writer = useTranslationWriter();
  // Each part's texts the language being written has no translation for.
  const untranslated = new Map<FormEditorPart, number>();
  if (version)
    for (const { path, text } of translatableTexts(fields, draft, version))
      if (text !== "" && textAt(version, path) === undefined) {
        const at = partOfText(path);
        untranslated.set(at, (untranslated.get(at) ?? 0) + 1);
      }
  const part = shown.includes(chosen) ? chosen : "start";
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
    setSteps: (next) => {
      const stepsField = field("steps");
      if (stepsField) props.onChange(stepsField, next);
    },
    applyChanges: (changes) => {
      const applied = applyChanges(draft, changes, writer !== undefined);
      const stepsField = field("steps");
      if (applied.steps && stepsField)
        props.onChange(stepsField, applied.steps);
      if (applied.scoring && scoringField)
        props.onChange(scoringField, applied.scoring);
      if (applied.texts.length > 0) writer?.write(applied.texts);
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
        path={path}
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
  // The form's own fields at the start, or those for what follows sending.
  const pageFields = (atEnd: boolean): ReactElement[] =>
    fields
      .filter((descriptor) => !OWNED.has(descriptor.name))
      .filter((descriptor) => END_FIELDS.includes(descriptor.name) === atEnd)
      .filter((descriptor) => isFieldVisible(descriptor, draft))
      .map((descriptor) => (
        <div key={descriptor.name}>{own([descriptor.name])}</div>
      ));
  const located = (issues ?? [])
    .filter((issue) => !isDestinationIssue(issue))
    .map((issue) => ({ issue, place: issuePlace(draft, issue.path) }));
  const label = (id: FormEditorPart): string =>
    FORM_EDITOR_PARTS.find((candidate) => candidate.id === id)?.label ?? id;
  return (
    <div {...stylex.props(s.editor)} data-form-editor="">
      <div {...stylex.props(s.bar)}>
        <nav aria-label="Parts of the test" {...stylex.props(s.barRow)}>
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
              {(untranslated.get(id) ?? 0) > 0 && (
                <span
                  {...stylex.props(s.untranslated)}
                  data-form-untranslated=""
                >
                  {untranslated.get(id)} to translate
                </span>
              )}
            </button>
          ))}
        </nav>
        {!translating && (
          <button
            type="button"
            aria-pressed={trying}
            onClick={() => setTrying(!trying)}
            {...stylex.props(s.barButton, s.tryButton, trying && s.barCurrent)}
          >
            Try it
          </button>
        )}
      </div>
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
      <div {...stylex.props(s.layout, trying && s.layoutTrying)}>
        <div {...stylex.props(s.part)}>
          {part === "start" && (
            <Part
              title="Start"
              lede="What the visitor finds before the first question: the page's address, its name and the introduction."
            >
              {pageFields(false)}
            </Part>
          )}
          {part === "types" && <TypesPart {...partProps} />}
          {part === "questions" && (
            <QuestionsPart {...partProps} stepsField={field("steps")} />
          )}
          {part === "results" && <ResultsPart {...partProps} />}
          {part === "comparisons" && <ComparisonsPart {...partProps} />}
          {part === "lines" && <LinesPart {...partProps} />}
          {part === "end" && (
            <Part
              title="End"
              lede="What happens when the visitor sends their answers: the button they press, the thanks page they see, the alert you get and where their answers are kept."
            >
              {pageFields(true)}
            </Part>
          )}
          {part === "report" && (
            <Part
              title="Report"
              lede="What the brain is told when it writes the report it emails to the visitor."
            >
              {translating ? (
                <p {...stylex.props(s.lede)}>
                  Nothing in the report's instructions is translated.
                </p>
              ) : (
                own(["report"])
              )}
            </Part>
          )}
        </div>
        {trying && !translating && <FormTrialPanel draft={draft} />}
      </div>
    </div>
  );
}
