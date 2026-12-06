/** @jsxImportSource react */
import * as stylex from "@stylexjs/stylex";
import { Button } from "@brains/app-ui-react";
import { useId, useState, type ReactElement } from "react";
import { keyFrom } from "./form-comparisons";
import { readCsv, writeCsv } from "./form-csv";
import { formEditorStyles as s } from "./form-editor.styles";
import {
  describeChange,
  sheetChanges,
  sheetRows,
  type FormChange,
  type Sheet,
} from "./form-sheets";
import { StudioStatus } from "./studio-status";

/**
 * A table of the form as a sheet to fill in elsewhere, and a filled-in
 * sheet brought back (docs/plans/form-from-files.md): every change it makes
 * is shown beside what the form holds, and nothing changes until it is
 * applied. Applying changes the draft, or the language version being
 * written; the save keeps it.
 */

type Review =
  | { kind: "none" }
  | { kind: "refused"; file: string; refusals: string[] }
  | { kind: "changes"; file: string; changes: FormChange[] };

/** Hand a text to the browser as a file to save. */
function saveFile(name: string, text: string): void {
  const url = URL.createObjectURL(
    new Blob([text], { type: "text/csv;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

const shown = (value: string | number | undefined): string =>
  value === undefined || value === "" ? "(none)" : String(value);

export function SheetBar(props: {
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
}): ReactElement {
  const inputId = useId();
  const [review, setReview] = useState<Review>({ kind: "none" });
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
    setReview(
      refusals.length > 0
        ? { kind: "refused", file: file.name, refusals }
        : { kind: "changes", file: file.name, changes },
    );
  };
  return (
    <div {...stylex.props(s.sheet)} data-form-sheet={props.file}>
      <div {...stylex.props(s.addRow)}>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() =>
            saveFile(`${fileName}.csv`, writeCsv(sheetRows(props.sheet)))
          }
        >
          Download {props.noun}
        </Button>
        {!props.readOnly && (
          <>
            <label htmlFor={inputId} {...stylex.props(s.fileButton)}>
              Bring in {props.noun}
            </label>
            <input
              id={inputId}
              type="file"
              accept=".csv,text/csv,text/plain"
              {...stylex.props(s.fileInput)}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                if (file) void bring(file);
              }}
            />
          </>
        )}
        <span {...stylex.props(s.sheetNote)}>{props.note}</span>
      </div>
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
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setReview({ kind: "none" })}
              >
                Close
              </Button>
            </span>
          </span>
        </StudioStatus>
      )}
      {review.kind === "changes" && (
        <section {...stylex.props(s.question)} data-form-review="">
          <span {...stylex.props(s.cardKey)}>From {review.file}</span>
          {review.changes.length === 0 ? (
            <p {...stylex.props(s.lede)}>
              The sheet holds the same {props.noun} as the form.
            </p>
          ) : (
            <ul {...stylex.props(s.changes)}>
              {review.changes.map((change) => {
                const words = describeChange(props.sheet, change);
                return (
                  <li key={`${change.row} ${change.column}`}>
                    <span {...stylex.props(s.changeWhere)}>{words.where}</span>
                    <span>
                      {words.what && `${words.what}: `}
                      <del>{shown(change.from)}</del> → {shown(change.to)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          <div {...stylex.props(s.addRow)}>
            {review.changes.length > 0 && (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  props.apply(review.changes);
                  setReview({ kind: "none" });
                }}
              >
                Apply {review.changes.length}{" "}
                {review.changes.length === 1 ? "change" : "changes"}
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setReview({ kind: "none" })}
            >
              {review.changes.length > 0 ? "Discard" : "Close"}
            </Button>
          </div>
        </section>
      )}
    </div>
  );
}
