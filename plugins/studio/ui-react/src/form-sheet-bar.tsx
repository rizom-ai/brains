/** @jsxImportSource react */
import * as stylex from "@stylexjs/stylex";
import { Button } from "@brains/app-ui-react";
import { stepped } from "@brains/utils/state-machine";
import { useId, useState, type ReactElement } from "react";
import { saveTextFile } from "./ui-utils";
import { FORM_FILE_MAX_TEXT } from "../../src/form-file-contract";
import { keyFrom } from "./form-comparisons";
import { readCsv, writeCsv } from "./form-csv";
import { formEditorStyles as s } from "./form-editor.styles";
import { formFileMachine, type FormFile } from "./form-file-machine";
import {
  describeChange,
  placedChanges,
  sheetChanges,
  sheetRows,
  type FormChange,
  type Sheet,
} from "./form-sheets";
import { getErrorMessage } from "@brains/utils/error";
import { useStudioApi } from "./studio-api-context";
import { StudioStatus } from "./studio-status";

/**
 * A table of the form as a sheet to fill in elsewhere, a filled-in sheet
 * brought back, and an owner's own file read by the brain
 * (docs/plans/form-from-files.md): every change is shown beside what the
 * form holds, can be left out, and nothing changes until it is applied.
 * Applying changes the draft, or the language version being written; the
 * save keeps it.
 */

const NONE: FormFile = { kind: "none" };

/** Hand a text to the browser as a file to save. */
const shown = (value: string | number | undefined): string =>
  value === undefined || value === "" ? "(none)" : String(value);

const changeWord = (count: number): string =>
  `${count} ${count === 1 ? "change" : "changes"}`;

interface SheetBarProps {
  sheet: Sheet;
  /** The form's title, which names the file. */
  title: string;
  /** What the file is of, in its name: "points", "lines-fit". */
  file: string;
  /** The language the sheet's texts are in; none for the form's own. */
  language?: string | undefined;
  /** What the buttons say they move: "points", "lines". */
  noun: string;
  /** What a row and a column are, for the note under the buttons. */
  note: string;
  readOnly: boolean;
  apply: (changes: readonly FormChange[]) => void;
}

/**
 * A file belongs to the table and the language it was brought in for. When
 * another table or language takes its place, the file is put away, and what
 * the brain still reads of it is not shown.
 */
export function SheetBar(props: SheetBarProps): ReactElement {
  return (
    <SheetFile key={JSON.stringify([props.file, props.language])} {...props} />
  );
}

function SheetFile(props: SheetBarProps): ReactElement {
  const api = useStudioApi();
  const sheetInputId = useId();
  const ownInputId = useId();
  const [review, setReview] = useState<FormFile>(NONE);
  const move = (
    step: Parameters<typeof formFileMachine.next>[1],
    next: FormFile,
  ): void => setReview((now) => stepped(formFileMachine, now, step, next));
  const close = (): void => move("close", NONE);
  const fileName = [
    keyFrom(props.title, new Set()),
    props.file,
    ...(props.language ? [props.language] : []),
  ].join("-");
  const bring = async (file: File): Promise<void> => {
    const { changes, refusals } = sheetChanges(
      props.sheet,
      readCsv(await file.text()),
    );
    if (refusals.length > 0)
      move("refuse", { kind: "refused", file: file.name, refusals });
    else
      move("propose", {
        kind: "changes",
        file: file.name,
        read: false,
        changes,
        notPlaced: [],
        dropped: new Set(),
      });
  };
  const read = async (file: File): Promise<void> => {
    const text = await file.text();
    if (text.trim() === "") {
      move("fail", {
        kind: "failed",
        file: file.name,
        error: "The file is empty.",
      });
      return;
    }
    if (text.length > FORM_FILE_MAX_TEXT) {
      move("fail", {
        kind: "failed",
        file: file.name,
        error: `The file is too long to read: ${String(text.length)} characters, where ${String(FORM_FILE_MAX_TEXT)} fit. Bring in the part with the ${props.noun}.`,
      });
      return;
    }
    move("read", { kind: "reading", file: file.name });
    try {
      const answer = await api.readFormFile({
        file: { name: file.name, text },
        table: {
          noun: props.sheet.noun,
          cell: props.sheet.cell,
          ...(props.language && { language: props.language }),
          columns: props.sheet.columns,
          rows: props.sheet.rows,
        },
      });
      const placed = placedChanges(props.sheet, answer.placed);
      move("answer", {
        kind: "changes",
        file: file.name,
        read: true,
        changes: placed.changes,
        notPlaced: [...answer.notPlaced, ...placed.notPlaced],
        dropped: new Set(),
      });
    } catch (error) {
      move("fail", {
        kind: "failed",
        file: file.name,
        error: getErrorMessage(error, "The brain could not read it."),
      });
    }
  };
  const kept =
    review.kind === "changes"
      ? review.changes.filter((_, index) => !review.dropped.has(index))
      : [];
  return (
    <div {...stylex.props(s.sheet)} data-form-sheet={props.file}>
      <div {...stylex.props(s.addRow)}>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() =>
            saveTextFile(
              `${fileName}.csv`,
              writeCsv(sheetRows(props.sheet)),
              "text/csv;charset=utf-8",
            )
          }
        >
          Download {props.noun}
        </Button>
        {!props.readOnly && (
          <>
            <label htmlFor={sheetInputId} {...stylex.props(s.fileButton)}>
              Bring in {props.noun}
            </label>
            <input
              id={sheetInputId}
              type="file"
              accept=".csv,text/csv,text/plain"
              disabled={review.kind === "reading"}
              {...stylex.props(s.fileInput)}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                if (file) void bring(file);
              }}
            />
            <label htmlFor={ownInputId} {...stylex.props(s.fileButton)}>
              Read your own file
            </label>
            <input
              id={ownInputId}
              type="file"
              data-form-own-file=""
              accept=".csv,.tsv,.txt,.md,.markdown,text/*"
              disabled={review.kind === "reading"}
              {...stylex.props(s.fileInput)}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                if (file) void read(file);
              }}
            />
          </>
        )}
        <span {...stylex.props(s.sheetNote)}>{props.note}</span>
      </div>
      {review.kind === "reading" && (
        <StudioStatus>
          The brain is reading {review.file} for the form&apos;s {props.noun}…
        </StudioStatus>
      )}
      {review.kind === "failed" && (
        <StudioStatus tone="error">
          <span {...stylex.props(s.issues)}>
            <span>
              {review.file} was not read: {review.error}
            </span>
            <span>
              <Button type="button" size="sm" variant="ghost" onClick={close}>
                Close
              </Button>
            </span>
          </span>
        </StudioStatus>
      )}
      {review.kind === "refused" && (
        <StudioStatus tone="error">
          <span {...stylex.props(s.issues)}>
            <span>
              {review.file} does not fit the form, so nothing was taken from it:
            </span>
            {review.refusals.map((refusal) => (
              <span key={refusal}>{refusal}</span>
            ))}
            <span>
              <Button type="button" size="sm" variant="ghost" onClick={close}>
                Close
              </Button>
            </span>
          </span>
        </StudioStatus>
      )}
      {review.kind === "changes" && (
        <section {...stylex.props(s.question)} data-form-review="">
          <span {...stylex.props(s.cardKey)}>
            {review.read ? "Read by the brain from" : "From"} {review.file}
          </span>
          {review.changes.length === 0 ? (
            <p {...stylex.props(s.lede)}>
              {review.read
                ? `The brain found no ${props.noun} in it that differ from the form.`
                : `The sheet holds the same ${props.noun} as the form.`}
            </p>
          ) : (
            <ul {...stylex.props(s.changes)}>
              {review.changes.map((change, index) => {
                const words = describeChange(props.sheet, change);
                return (
                  <li key={`${change.row} ${change.column}`}>
                    <label {...stylex.props(s.changeKeep)}>
                      <input
                        type="checkbox"
                        checked={!review.dropped.has(index)}
                        onChange={(event) => {
                          const dropped = new Set(review.dropped);
                          if (event.currentTarget.checked)
                            dropped.delete(index);
                          else dropped.add(index);
                          move("choose", { ...review, dropped });
                        }}
                      />
                      <span {...stylex.props(s.changeWhere)}>
                        {words.where}
                      </span>
                    </label>
                    <span>
                      {words.what && `${words.what}: `}
                      <del>{shown(change.from)}</del> → {shown(change.to)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          {review.notPlaced.length > 0 && (
            <>
              <span {...stylex.props(s.cardKey)}>Not placed</span>
              <ul {...stylex.props(s.changes)} data-form-not-placed="">
                {review.notPlaced.map((entry, index) => (
                  <li key={`${String(index)} ${entry.text}`}>
                    <span {...stylex.props(s.changeWhere)}>{entry.text}</span>
                    <span>{entry.why}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
          <div {...stylex.props(s.addRow)}>
            {kept.length > 0 && (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  props.apply(kept);
                  close();
                }}
              >
                Apply {changeWord(kept.length)}
              </Button>
            )}
            <Button type="button" size="sm" variant="ghost" onClick={close}>
              {review.changes.length > 0 ? "Discard" : "Close"}
            </Button>
          </div>
        </section>
      )}
    </div>
  );
}
