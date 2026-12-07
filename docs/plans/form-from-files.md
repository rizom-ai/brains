# Plan: A form's tables come in from files

## Status

Approved 2026-12-06 with CSV first; phases 1 (points) and 2 (lines, texts, values) built; phase 3 built for CSV, text and Markdown files from a button in the form editor.

## Goal

An owner fills in a form's tables in the tools they already use and brings them into the form, checking every change before it counts. Two ways in:

1. **The round trip.** Studio hands out a table as a spreadsheet in its own layout; the owner fills it in and brings it back. Studio reads it exactly, because the layout is its own.
2. **The owner's own file.** The owner brings a file in their own layout, such as a spreadsheet, a document or notes. The brain reads it and proposes the changes, because no fixed rule can read an unknown layout.

Either way, the owner sees each change beside what the form holds now, and nothing changes until they apply it. Applying writes into the editor's draft, so Try it shows the effect before the form is saved.

## What exists today (fact-check)

- Studio edits a form part by part: Start, Types, Questions, Results, Comparisons, Lines, End and Report (`plugins/studio/ui-react/src/form-*.ts(x)`). Try it scores a draft through `forms:trial`.
- The tables an owner fills in are:
  - each answer's points per type (`steps[].fields[].options[].scores`);
  - a comparison's lines per pair of types (`scoring.readings[].lines`), one per language version;
  - each type's result text per part (`scoring.dimensions[].outcomes[].body`);
  - a table's values, such as the loop's distances (`scoring.tables[].cells`).
- The repo has no spreadsheet reader. CSV can be read without one; `.xlsx` needs a library.
- A brain takes PDF and EPUB as documents (`shared/document/src/lib/document-format.ts`). Studio's chat can propose text for a field of the open entry (`chat-proposals.ts`), but not for parts of a table.
- The Fourth is waiting on two such files from Sam: points per answer (her CSV template held only examples) and the result texts ("Results Map EN ZH").

## Decisions

- **One change set for both ways in.** A change set is a list of changes, each naming its table, its row and column by key, the value now and the value proposed. It is a Zod schema in Studio. The review screen and "apply" take only a change set, whichever way it came.
- **The round trip uses CSV.** Every spreadsheet app opens and saves CSV, and Studio needs no new library to read it. `.xlsx` is left for later.
- **A sheet carries its keys.** The first column holds each row's key (`q1/a`, `seeking`) and the first row each column's key, next to the names a person reads. Renaming a type in the form or in the sheet doesn't break the match. A sheet whose keys don't match the form is refused with the rows and columns that don't fit; nothing is half-read.
- **A sheet is one table in one language.** Lines and result texts are handed out in the language the editor is showing, and come back into it.
- **The brain proposes and never applies.** Reading the owner's own file is a request from the editor, as Studio's assist is: the brain gets the file and one table with its keys, names and current values, and says which value goes in which cell. The editor turns those placements into a change set, so anything outside the table, of the wrong kind or given twice is listed as not placed, not guessed.
- **A button first, chat later.** The owner brings a file from "Read your own file" on each table in the form editor, which already knows the form and table and has the review. Studio's chat can reuse the same reading later.

## Flows

**Sam fills in the points per answer**

1. Questions → Download points: a CSV with one row per answer (key, question, answer) and one column per type (key, "Brand type: The Cartographer"), holding today's points.
2. She fills it in in Excel or Google Sheets and saves it as CSV.
3. Questions → Bring in points: the review lists each changed cell ("Q1 Curiosity, Brand type: The Cartographer: 2 → 3"), and the cells it refuses with the reason.
4. Apply puts the changes in the draft, Try it shows the effect, and Save keeps them.

**Sam's sheet doesn't fit**

1. She added a column "Notes" and deleted the row for Q4 Joy.
2. The upload is refused: "Column Notes is not a type of this form; row q4/b is missing." Nothing is applied.

**Sam sends her Results Map in her own layout**

1. Results → Read your own file: she picks the spreadsheet saved as CSV, or a text file.
2. The brain reads it and proposes a change set: each type's text per part and language.
3. The review shows each text beside the current one. Anything it could not place is listed under "Not placed", with the words it found.
4. She corrects or drops changes, then applies.

## Phases

1. **Change sets, the review and the points round trip.** Proof: Sam's points come in from a sheet she filled in, and Try it shows the effect.
2. **The other tables round trip:** lines and result texts per language, and a table's values (the loop's distances once per pair).
3. **The brain reads the owner's own file** into a change set: CSV, text and Markdown first (built), then PDF through documents.

Each phase is one PR, checked on a throwaway brain with The Fourth's content and live on The Fourth.

## Open questions

- CSV only, or `.xlsx` too, which needs a library?
