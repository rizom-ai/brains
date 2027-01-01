/** @jsxImportSource react */
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { afterEach, beforeEach, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { EntityDetail } from "./api";
import { useEntryTitle, type EntryTitle } from "./use-entry-title";

let dom: Window;
let restore: RestoreGlobals;
let root: Root;
let shown: EntryTitle;
beforeEach(() => {
  dom = new Window();
  restore = installDomGlobals(dom);
  root = createRoot(document.body.appendChild(document.createElement("div")));
});
afterEach(async () => {
  await act(async () => root.unmount());
  await dom.happyDOM.abort();
  dom.close();
  restore();
});

interface Entry {
  id?: string;
  title?: string;
  body: string;
  called: string;
  draft?: string;
  refused?: boolean;
}

function Probe(entry: Entry): ReactElement | null {
  const entity: EntityDetail = {
    id: entry.id ?? "walk",
    entityType: "note",
    frontmatter: { title: entry.title },
    displayTitle: entry.called,
    body: entry.body,
    contentHash: "hash",
    created: "2026-07-01T00:00:00.000Z",
    updated: "2026-07-01T00:00:00.000Z",
  };
  shown = useEntryTitle({
    mode: { kind: "edit", entity },
    draft: { title: entry.draft ?? entry.title },
    raw: false,
    field: { name: "title", label: "Title", widget: "string", required: false },
    canEdit: true,
    title: entry.called,
    issues: entry.refused
      ? [{ path: ["title"], message: "Too long" }]
      : undefined,
  });
  return null;
}
const open = (entry: Entry): Promise<void> =>
  act(async () => root.render(<Probe {...entry} />));

it("keeps the title field where it is while the open entry is written", async () => {
  // Typing a heading into an untitled entry, saved as it is typed.
  await open({ body: "", called: "Untitled" });
  expect(shown).toEqual({ inBody: false });
  await open({ body: "# Harbor", called: "Harbor" });
  expect(shown).toEqual({ inBody: false, derived: "Harbor" });
  // Opened again, the text has the title.
  await open({ id: "other", body: "Text", called: "Text" });
  await open({ body: "# Harbor", called: "Harbor" });
  expect(shown).toEqual({ inBody: true, derived: "Harbor" });
});

it("keeps the field while its title is taken out", async () => {
  await open({ title: "Walk", body: "# Harbor", called: "Walk" });
  await open({ title: "Walk", draft: "", body: "# Harbor", called: "Walk" });
  // The title that is still saved is not what the text calls it.
  expect(shown).toEqual({ inBody: false });
  await open({ body: "# Harbor", called: "Harbor" });
  expect(shown).toEqual({ inBody: false, derived: "Harbor" });
});

it("shows the field for a title not yet saved, and for one a save refused", async () => {
  await open({ body: "# Harbor", called: "Harbor", draft: "Walk" });
  expect(shown).toEqual({ inBody: false });
  await open({ id: "other", body: "# Harbor", called: "Harbor" });
  expect(shown.inBody).toBe(true);
  await open({
    id: "other",
    body: "# Harbor",
    called: "Harbor",
    refused: true,
  });
  expect(shown.inBody).toBe(false);
});
