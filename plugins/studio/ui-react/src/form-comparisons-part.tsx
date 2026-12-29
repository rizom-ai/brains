/** @jsxImportSource react */
import * as stylex from "@stylexjs/stylex";
import { Button, Input, NativeSelect } from "@brains/app-ui-react";
import { isRecord } from "@brains/utils/is-record";
import type { TranslationPath } from "@brains/utils/translation-path";
import { useState, type ReactElement } from "react";
import {
  AddNamed,
  Choice,
  FormText,
  ItemActions,
  Part,
  typeName,
  type PartProps,
} from "./form-editor-kit";
import { formEditorStyles as s } from "./form-editor.styles";
import { SheetBar } from "./form-sheet-bar";
import { valuesSheetOf } from "./form-sheets";
import {
  COMPARISON_KINDS,
  isDistances,
  keyFrom,
  newBand,
  newReading,
  newTable,
  tableAxes,
  tableCellsOf,
  tablesOf,
  withCell,
  withReading,
  withTable,
} from "./form-comparisons";
import {
  partsOf,
  readingsOf,
  type FormPart,
  type FormType,
} from "./form-model";
import { listOf, moved } from "./form-questions";
import { useTranslating } from "./translation-mode";

/**
 * How the results are read against each other, each comparison written out
 * as a sentence whose parts and tables are choices from the form's own, and
 * the tables they read: a table's rows and columns are its types, and a
 * table of distances is edited once per pair.
 */

type Stored = Record<string, unknown>;

const readingPath = (id: string, ...rest: TranslationPath): TranslationPath => [
  "scoring",
  "readings",
  { key: "id", value: id },
  ...rest,
];

const kindName = (kind: string): string =>
  COMPARISON_KINDS.find((candidate) => candidate.kind === kind)?.label ?? kind;

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

const partChoices = (
  parts: readonly FormPart[],
): { value: string; label: string }[] =>
  parts.map((part) => ({ value: part.id, label: part.title || part.id }));

/** A number typed in a cell; empty for none. */
function NumberCell(props: {
  label: string;
  value: number | undefined;
  readOnly: boolean;
  onChange: (value: number | undefined) => void;
}): ReactElement {
  return (
    <Input
      type="number"
      inputMode="decimal"
      aria-label={props.label}
      value={props.value === undefined ? "" : String(props.value)}
      readOnly={props.readOnly}
      xstyle={s.numberCell}
      onChange={(event) => {
        const typed = event.currentTarget.value.trim();
        props.onChange(typed === "" ? undefined : Number(typed));
      }}
    />
  );
}

function Bands(props: {
  readingId: string;
  bands: unknown;
  /** What a band's least is counted in. */
  unit: string;
  readOnly: boolean;
  translating: boolean;
  onChange: (bands: Stored[]) => void;
}): ReactElement {
  const bands = listOf(props.bands);
  const set = (index: number, change: (band: Stored) => Stored): void =>
    props.onChange(
      bands.map((band, at) => (at === index ? change(band) : band)),
    );
  return (
    <div {...stylex.props(s.section)}>
      <span {...stylex.props(s.textLabel)}>
        What the visitor is told, from the highest band down: a {props.unit}{" "}
        gets the first band whose least it reaches
      </span>
      {bands.map((band, index) => (
        <div key={text(band["id"]) || index} {...stylex.props(s.band)}>
          <FormText
            label={`Band ${index + 1}`}
            hideLabel
            value={text(band["title"])}
            path={readingPath(
              props.readingId,
              "bands",
              { key: "id", value: text(band["id"]) },
              "title",
            )}
            readOnly={props.readOnly}
            onChange={(title) => set(index, (stored) => ({ ...stored, title }))}
          />
          {!props.translating && (
            <>
              <span {...stylex.props(s.bandFrom)}>from</span>
              <NumberCell
                label={`Band ${index + 1}: from`}
                value={
                  typeof band["min"] === "number" ? band["min"] : undefined
                }
                readOnly={props.readOnly}
                onChange={(min) =>
                  set(index, (stored) => ({ ...stored, min: min ?? 0 }))
                }
              />
              <ItemActions
                noun="band"
                readOnly={props.readOnly}
                first={index === 0}
                last={index === bands.length - 1}
                onMove={(by) => props.onChange(moved(bands, index, by))}
                onRemove={() =>
                  props.onChange(bands.filter((_, at) => at !== index))
                }
              />
            </>
          )}
        </div>
      ))}
      {!props.translating && !props.readOnly && (
        <button
          type="button"
          onClick={() => props.onChange([newBand(bands), ...bands])}
          {...stylex.props(s.add)}
        >
          Add a band
        </button>
      )}
    </div>
  );
}

function Profile(props: {
  reading: Stored;
  parts: readonly FormPart[];
  readOnly: boolean;
  translating: boolean;
  change: (change: (reading: Stored) => Stored) => void;
}): ReactElement {
  const { reading, readOnly, translating } = props;
  const id = text(reading["id"]);
  const of = Array.isArray(reading["of"]) ? reading["of"].map(text) : [];
  const axes = listOf(reading["axes"]);
  const values = isRecord(reading["values"]) ? reading["values"] : {};
  const types = [
    ...new Map(
      props.parts
        .filter((part) => of.includes(part.id))
        .flatMap((part) => part.outcomes)
        .map((outcome): [string, FormType] => [outcome.id, outcome]),
    ).values(),
  ];
  const valueOf = (type: string, axis: string): number | undefined => {
    const row = values[type];
    const value = isRecord(row) ? row[axis] : undefined;
    return typeof value === "number" ? value : undefined;
  };
  return (
    <>
      {!translating && (
        <fieldset {...stylex.props(s.checks)}>
          <legend {...stylex.props(s.textLabel)}>Drawn from</legend>
          {props.parts.map((part) => (
            <label key={part.id} {...stylex.props(s.check)}>
              <input
                type="checkbox"
                checked={of.includes(part.id)}
                disabled={readOnly}
                onChange={(event) => {
                  const on = event.currentTarget.checked;
                  props.change((stored) => ({
                    ...stored,
                    of: on
                      ? [...of, part.id]
                      : of.filter((candidate) => candidate !== part.id),
                  }));
                }}
              />
              {part.title || part.id}
            </label>
          ))}
        </fieldset>
      )}
      <div {...stylex.props(s.section)}>
        <span {...stylex.props(s.textLabel)}>Axes</span>
        {axes.map((axis, index) => (
          <div key={text(axis["id"]) || index} {...stylex.props(s.band)}>
            <FormText
              label={`Axis ${index + 1}`}
              hideLabel
              value={text(axis["title"])}
              path={readingPath(
                id,
                "axes",
                { key: "id", value: text(axis["id"]) },
                "title",
              )}
              readOnly={readOnly}
              onChange={(title) =>
                props.change((stored) => ({
                  ...stored,
                  axes: listOf(stored["axes"]).map((entry, at) =>
                    at === index ? { ...entry, title } : entry,
                  ),
                }))
              }
            />
            {!translating && (
              <ItemActions
                noun="axis"
                readOnly={readOnly}
                first={index === 0}
                last={index === axes.length - 1}
                onMove={(by) =>
                  props.change((stored) => ({
                    ...stored,
                    axes: moved(listOf(stored["axes"]), index, by),
                  }))
                }
                onRemove={() =>
                  props.change((stored) => ({
                    ...stored,
                    axes: listOf(stored["axes"]).filter(
                      (_, at) => at !== index,
                    ),
                  }))
                }
              />
            )}
          </div>
        ))}
        {!translating && !readOnly && (
          <AddNamed
            label="Name of the new axis"
            action="Add an axis"
            onAdd={(title) =>
              props.change((stored) => {
                const list = listOf(stored["axes"]);
                const taken = new Set(list.map((entry) => text(entry["id"])));
                return {
                  ...stored,
                  axes: [...list, { id: keyFrom(title, taken), title }],
                };
              })
            }
          />
        )}
      </div>
      {!translating && types.length > 0 && axes.length > 0 && (
        <div {...stylex.props(s.scroll)}>
          <table {...stylex.props(s.table)}>
            <thead>
              <tr>
                <th scope="col" {...stylex.props(s.head)}>
                  Type
                </th>
                {axes.map((axis) => (
                  <th
                    key={text(axis["id"])}
                    scope="col"
                    {...stylex.props(s.head)}
                  >
                    {text(axis["title"]) || text(axis["id"])}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {types.map((type) => (
                <tr key={type.id}>
                  <th scope="row" {...stylex.props(s.rowHead)}>
                    {type.title || typeName(type.id)}
                  </th>
                  {axes.map((axis) => {
                    const axisId = text(axis["id"]);
                    return (
                      <td key={axisId} {...stylex.props(s.numberTd)}>
                        <NumberCell
                          label={`${type.title || typeName(type.id)}: ${text(axis["title"]) || axisId}`}
                          value={valueOf(type.id, axisId)}
                          readOnly={readOnly}
                          onChange={(value) =>
                            props.change((stored) => {
                              const all = isRecord(stored["values"])
                                ? stored["values"]
                                : {};
                              const row = isRecord(all[type.id])
                                ? all[type.id]
                                : {};
                              const { [axisId]: _old, ...rest } = isRecord(row)
                                ? row
                                : {};
                              return {
                                ...stored,
                                values: {
                                  ...all,
                                  [type.id]:
                                    value === undefined
                                      ? rest
                                      : { ...rest, [axisId]: value },
                                },
                              };
                            })
                          }
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function Comparison(props: {
  reading: Stored;
  index: number;
  count: number;
  parts: readonly FormPart[];
  tables: readonly Stored[];
  readOnly: boolean;
  translating: boolean;
  change: (change: (reading: Stored) => Stored) => void;
  move: (by: -1 | 1) => void;
  remove: () => void;
}): ReactElement {
  const { reading, readOnly, translating, parts } = props;
  const id = text(reading["id"]);
  const kind = text(reading["kind"]);
  const choices = partChoices(parts);
  const set =
    (name: string) =>
    (value: string | undefined): void =>
      props.change((stored) => ({ ...stored, [name]: value ?? "" }));
  return (
    <section {...stylex.props(s.question)} data-form-comparison={id}>
      {!translating && (
        <div {...stylex.props(s.questionHead)}>
          <span {...stylex.props(s.cardKey)}>{kindName(kind)}</span>
          <ItemActions
            noun="comparison"
            readOnly={readOnly}
            first={props.index === 0}
            last={props.index === props.count - 1}
            onMove={props.move}
            onRemove={props.remove}
          />
        </div>
      )}
      <FormText
        label="Name"
        value={text(reading["title"])}
        path={readingPath(id, "title")}
        readOnly={readOnly}
        onChange={(title) => props.change((stored) => ({ ...stored, title }))}
      />
      {!translating && kind === "similarity" && (
        <div {...stylex.props(s.settings)}>
          <Choice
            label="Compares"
            value={text(reading["compare"])}
            none="Choose a part"
            choices={choices}
            readOnly={readOnly}
            onChange={set("compare")}
          />
          <Choice
            label="With, by how alike their scores are (0 to 100)"
            value={text(reading["with"])}
            none="Choose a part"
            choices={choices}
            readOnly={readOnly}
            onChange={set("with")}
          />
        </div>
      )}
      {!translating && kind === "lookup" && (
        <div {...stylex.props(s.settings)}>
          <Choice
            label="Looks up the type from"
            value={text(reading["rows"])}
            none="Choose a part"
            choices={choices}
            readOnly={readOnly}
            onChange={set("rows")}
          />
          <Choice
            label="Against the type from"
            value={text(reading["columns"])}
            none="Choose a part"
            choices={choices}
            readOnly={readOnly}
            onChange={set("columns")}
          />
          <Choice
            label="In the table"
            value={text(reading["table"])}
            none="Choose a table"
            choices={props.tables.map((table) => ({
              value: text(table["id"]),
              label: text(table["title"]) || text(table["id"]),
            }))}
            readOnly={readOnly}
            onChange={set("table")}
          />
        </div>
      )}
      {kind !== "profile" && (
        <Bands
          readingId={id}
          bands={reading["bands"]}
          unit={kind === "similarity" ? "likeness" : "value"}
          readOnly={readOnly}
          translating={translating}
          onChange={(bands) => props.change((stored) => ({ ...stored, bands }))}
        />
      )}
      {kind === "similarity" && (
        <FormText
          label="When either part has no clear result"
          value={
            isRecord(reading["unclear"])
              ? text(reading["unclear"]["title"])
              : ""
          }
          path={readingPath(id, "unclear", "title")}
          readOnly={readOnly}
          onChange={(title) =>
            props.change((stored) => {
              const { unclear: _old, ...rest } = stored;
              return title === ""
                ? rest
                : { ...rest, unclear: { id: "unclear", title } };
            })
          }
        />
      )}
      {kind === "lookup" &&
        !translating &&
        (isRecord(reading["lines"]) ? (
          <p {...stylex.props(s.lede)}>
            It gives a line for each pair of types; they are written in Lines.
          </p>
        ) : (
          !readOnly && (
            <button
              type="button"
              onClick={() =>
                props.change((stored) => ({ ...stored, lines: {} }))
              }
              {...stylex.props(s.add)}
            >
              Give a line for each pair of types
            </button>
          )
        ))}
      {kind === "profile" && (
        <Profile
          reading={reading}
          parts={parts}
          readOnly={readOnly}
          translating={translating}
          change={props.change}
        />
      )}
    </section>
  );
}

function Table(props: {
  draft: Stored;
  table: Stored;
  readOnly: boolean;
  scoring: Stored;
  setScoring: (scoring: Stored) => void;
  apply: PartProps["applyChanges"];
  remove: () => void;
}): ReactElement {
  const id = text(props.table["id"]);
  const { rows, columns } = tableAxes(props.draft, id);
  const cells = tableCellsOf(props.draft, id);
  const distances = isDistances(cells, rows, columns);
  const [everyCell, setEveryCell] = useState(false);
  const once = distances && !everyCell;
  const name = (type: FormType): string => type.title || typeName(type.id);
  return (
    <section {...stylex.props(s.question)} data-form-table={id}>
      <div {...stylex.props(s.questionHead)}>
        <span {...stylex.props(s.cardKey)}>
          {once ? "Steps between each pair" : "Table"}
        </span>
        <ItemActions
          noun="table"
          readOnly={props.readOnly}
          first
          last
          onMove={() => {}}
          onRemove={props.remove}
        />
      </div>
      <FormText
        label="Name"
        value={text(props.table["title"])}
        path={["scoring", "tables", id, "title"]}
        readOnly={props.readOnly}
        onChange={(title) =>
          props.setScoring(
            withTable(props.scoring, id, (stored) => ({ ...stored, title })),
          )
        }
      />
      {once && (
        <p {...stylex.props(s.lede)}>
          Each pair once: the other half follows, and a type is always 0 from
          itself.
        </p>
      )}
      {rows.length === 0 ? (
        <p {...stylex.props(s.lede)}>
          No comparison looks this table up yet; its rows and columns are the
          types of the parts the comparison reads.
        </p>
      ) : (
        <div {...stylex.props(s.scroll)}>
          <table {...stylex.props(s.table)}>
            <thead>
              <tr>
                <td {...stylex.props(s.head)} />
                {columns.map((column) => (
                  <th key={column.id} scope="col" {...stylex.props(s.head)}>
                    {name(column)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rowIndex) => (
                <tr key={row.id}>
                  <th scope="row" {...stylex.props(s.rowHead)}>
                    {name(row)}
                  </th>
                  {columns.map((column, columnIndex) => {
                    if (once && columnIndex < rowIndex)
                      return (
                        <td key={column.id} {...stylex.props(s.numberTd)} />
                      );
                    if (once && columnIndex === rowIndex)
                      return (
                        <td
                          key={column.id}
                          {...stylex.props(s.numberTd, s.self)}
                        >
                          ·
                        </td>
                      );
                    return (
                      <td key={column.id} {...stylex.props(s.numberTd)}>
                        <NumberCell
                          label={`${name(row)} to ${name(column)}`}
                          value={cells[row.id]?.[column.id]}
                          readOnly={props.readOnly}
                          onChange={(value) =>
                            props.setScoring(
                              withCell(
                                once
                                  ? // A type is none from itself.
                                    withCell(
                                      props.scoring,
                                      id,
                                      row.id,
                                      row.id,
                                      0,
                                      false,
                                    )
                                  : props.scoring,
                                id,
                                row.id,
                                column.id,
                                value,
                                once,
                              ),
                            )
                          }
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {rows.length > 0 && (
        <SheetBar
          sheet={valuesSheetOf(props.draft, id)}
          title={
            typeof props.draft["title"] === "string" ? props.draft["title"] : ""
          }
          file={`values-${id}`}
          noun="values"
          note={
            distances
              ? "Every cell, both ways; a pair must hold the same value both ways, and a type 0 from itself."
              : "A row and a column per type the table is read with."
          }
          readOnly={props.readOnly}
          apply={props.apply}
        />
      )}
      {distances && (
        <label {...stylex.props(s.check)}>
          <input
            type="checkbox"
            checked={everyCell}
            onChange={(event) => setEveryCell(event.currentTarget.checked)}
          />
          Show every cell
        </label>
      )}
    </section>
  );
}

function AddComparison(props: { onAdd: (kind: string) => void }): ReactElement {
  const [kind, setKind] = useState("lookup");
  return (
    <div {...stylex.props(s.addRow)}>
      <NativeSelect
        aria-label="Kind of comparison"
        value={kind}
        onChange={(event) => setKind(event.currentTarget.value)}
        xstyle={s.pointSelect}
      >
        {COMPARISON_KINDS.map((option) => (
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
        Add a comparison
      </Button>
    </div>
  );
}

export function ComparisonsPart(props: PartProps): ReactElement {
  const translating = useTranslating();
  const { draft, scoring, readOnly } = props;
  const parts = partsOf(draft);
  const readings = readingsOf(draft);
  const tables = tablesOf(draft);
  const setReadings = (next: Stored[]): void =>
    props.setScoring({ ...scoring, readings: next });
  return (
    <Part
      title="Comparisons"
      lede="How the results are read against each other, written out. The parts and tables are chosen from the form's own."
    >
      {readings.map((reading, index) => (
        <Comparison
          key={text(reading["id"]) || index}
          reading={reading}
          index={index}
          count={readings.length}
          parts={parts}
          tables={tables}
          readOnly={readOnly}
          translating={translating}
          change={(change) =>
            props.setScoring(withReading(scoring, text(reading["id"]), change))
          }
          move={(by) => setReadings(moved(readings, index, by))}
          remove={() => setReadings(readings.filter((_, at) => at !== index))}
        />
      ))}
      {!translating && !readOnly && (
        <AddComparison
          onAdd={(kind) => setReadings([...readings, newReading(kind, draft)])}
        />
      )}
      {!translating && (
        <>
          <h3 {...stylex.props(s.sectionTitle)}>Tables</h3>
          {tables.map((table, index) => (
            <Table
              key={text(table["id"]) || index}
              draft={draft}
              table={table}
              readOnly={readOnly}
              scoring={scoring}
              setScoring={props.setScoring}
              apply={props.applyChanges}
              remove={() =>
                props.setScoring({
                  ...scoring,
                  tables: tables.filter((_, at) => at !== index),
                })
              }
            />
          ))}
          {!readOnly && (
            <button
              type="button"
              onClick={() =>
                props.setScoring({
                  ...scoring,
                  tables: [...tables, newTable(draft)],
                })
              }
              {...stylex.props(s.add)}
            >
              Add a table
            </button>
          )}
        </>
      )}
    </Part>
  );
}
