# Plan: A form is edited as the test it is

## Status

Approved 2026-12-06; being built phase by phase. Phases 1 to 4 are built: every part has its own view, and Try it scores the draft through the forms package. Translations through the parts (5) remain.

Mockup: [form-editor-as-the-test-mockups.html](./form-editor-as-the-test-mockups.html) (the brand test; its loop and lines are invented examples).

## Goal

An owner edits a form in Studio the way a visitor meets it: the types first, then the questions with what each answer counts for, the results, how results are compared, the lines each comparison gives, and the report. They can take the test inside the editor and see what a visitor would get. Nothing in the editor asks for an id, a typed reference or a structure the form's rules depend on.

The editor is one editor for every form. A form without scoring (a contact form, a signup) shows its questions, its thanks page and the trial; the scoring steps appear when a form uses them.

## What exists today (fact-check)

- A form is a `form` entry (`shared/forms/src/definition.ts`, `scoring.ts`): `steps[].fields[]` with `options[].scores[]` (dimension, outcome, weight); `scoring.dimensions[]` with `outcomes[]`; `scoring.tables[]` (cells keyed row → column); `scoring.readings[]` of kind similarity, lookup or profile, which name their dimensions and table by id.
- Studio edits it with its general field editor, driven by the schema (`plugins/studio/src/config.ts`, `zodFieldToStudioWidget`): collapsible lists of groups, a grid for a map of maps (#1186), ids and references as text inputs.
- On The Fourth's brand test, opened in Studio on a throwaway brain with its content (2026-12-06):
  - its 49 pairing lines sit in one-line inputs about 150px wide, cut off after a few words;
  - rows and columns show ids (`seeking`, `play`) and each has a delete control, beside free "New row" and "New column" inputs;
  - "Rows: identity", "Columns: audience" and "Table: loop" are typed text;
  - the loop table asks for both halves of each distance and for its diagonal.
- Sam's material arrived as files (method notes, a scoring config, test cases, a CSV template, a results spreadsheet to come); the form was built from them by script. Nobody has made such a form in Studio.
- Scoring is pure code (`scoreForm`, `shared/forms/src/score.ts`), the same the site runs when a visitor submits.
- Sam's loop is not a ring: Lust and Rage are four steps apart, more than seven types on a ring allow.

## Decisions

- **The editor follows the test, in six parts:** types, questions, results, comparisons, lines, report. Each part appears only when the form has what it shows.
- **Types are named once and chosen everywhere.** Every place a type, a part (dimension) or a table is referred to is a choice from the form's own, shown by its title. Ids are made from titles when something is added and are shown only on demand.
- **Points sit on the answers.** Each answer shows what it counts for ("→ Seeking +2") and is changed there.
- **Tables are bound to their types.** A table's rows and columns are the types of the parts it is read with; they are added and removed with the types, never in the table.
- **A distance table is edited once per pair.** A table every reading treats as distances (the loop) is shown as the steps between each pair, each pair once, the diagonal fixed at zero; it is stored as today.
- **Lines are read in context.** A lookup's lines are shown for one row type at a time, each in full, beside its column type and the rating its distance gives.
- **The trial runs the site's scoring.** Studio sends the draft and the chosen answers to the brain, which scores them with `scoreForm` and returns the results, readings and line a visitor would get. Nothing is saved or sent.
- **Translations keep their switch.** In a language, the same six parts show each text with the original above it (as Studio does today); structure and points are not translatable.
- **The form's rules stay the authority.** What the editor cannot express stays valid YAML; a save is checked as it is today.

## Flows

**Sam changes the points of an answer**

1. Opens the brand test; Questions; Q1.
2. Each answer shows its points; she sets "Curiosity → Seeking" to 3.
3. Takes the test in the editor: her change moves the result as she expects. Saves.

**Sam rewrites a pairing line**

1. Lines; picks The Cartographer (Seeking).
2. Seven lines, one per audience type, each with its rating (Best … Hard). She rewrites the one beside The Innkeeper.
3. Switches to 中文 and rewrites its translation beside the English. Saves.

**An owner adds a type**

1. Types; adds "The Gardener" with its description.
2. Every table read with that part gains its row and column, empty; the save names each empty cell until it is filled.

**An owner removes a type a table still has values for**

1. Studio says which tables, lines and answers lose it, and removes them with the type on confirmation.

**The trial disagrees with the owner's expectation**

1. The trial shows the scores per type next to each result, so the owner sees why a type won.

## Phases

1. **The six parts, reading.** The editor laid out as the test, each part showing what the form holds, by name; editing still opens the current fields. Proof: the brand test reads top to bottom as the test.
2. **Questions and points** edited in place, with references as choices.
3. **Tables and lines:** bound rows and columns, distances once per pair, lines in context with their ratings.
4. **The trial** in the editor, through the brain's scoring.
5. **Translations** through the six parts.

Each phase is one PR, verified on a throwaway brain with The Fourth's content and live on The Fourth.

## Not in this plan

Creating a form from a spreadsheet or a document (an export Studio reads back, or the brain reading the owner's own files with a confirmation) builds on the editor and is planned once it exists.
