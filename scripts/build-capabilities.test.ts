import { describe, expect, test } from "bun:test";
import { renderCapabilitiesPage, type DocLink } from "./build-capabilities";
import { fixtureCatalog, withEdit } from "./check-capabilities.fixtures";

const docLinks = new Map<string, DocLink>([
  ["docs/studio", { title: "Studio", source: "docs/studio.md" }],
  [
    "guides/team",
    { title: "Moving in as a team", source: "docs/guides/team.md" },
  ],
]);

const notesReadme = withEdit(
  "README.md",
  "Lead with A1 and A1–A2.\n",
  "Lead with A1 and A1–A2.\n\n## Notes\n\n- **Lead with the proven core:** search (A2).\n",
);

describe("the capabilities page", () => {
  const page = renderCapabilitiesPage(notesReadme, docLinks);

  test("says it is generated and where to edit it", () => {
    expect(page).toContain("Generated from [the capability catalog]");
    expect(page).toContain("scripts/build-capabilities.ts");
  });

  test("dates itself from the newest re-confirmation", () => {
    expect(page).toContain("against `@rizom/brain` 0.2.0-alpha.843");
  });

  test("groups capabilities by theme, in the catalog's theme order", () => {
    const capture = page.indexOf("## Capture and retain what people know");
    const answers = page.indexOf("## Find answers and ask questions");
    const ownership = page.indexOf("## Ownership and control");
    expect(capture).toBeGreaterThan(-1);
    expect(answers).toBeGreaterThan(capture);
    expect(ownership).toBeGreaterThan(answers);
  });

  test("lists each capability with its id, feature, status and docs", () => {
    expect(page).toContain(
      "| A1 | Edit content in a browser | Add and change notes in Studio | `studio` plugin (web bundle) | Shipped (actively evolving) | [Studio](./studio.md) |",
    );
  });

  test("shows a maturity per part, and links guides by their source", () => {
    expect(page).toContain(
      "| action items: Shipped · decisions: Pilot (still being validated) | [Moving in as a team](./guides/team.md) |",
    );
  });

  test("links a service row to where it is offered", () => {
    expect(page).toContain("| A6 | Hosted by Rizom, on request |");
    expect(page).toContain("| Production | [rizom.work](https://rizom.work) |");
  });

  test("combines solutions with their triggers, optional capabilities and answer", () => {
    const solutions = page.indexOf("## Solutions");
    expect(solutions).toBeGreaterThan(page.indexOf("## Ownership and control"));
    expect(page).toContain(
      "| **A key person is leaving**: resignation, retirement | **T1** |",
    );
    expect(page).toContain("| **S1** Living team memory | ✓ |");
    expect(page).toContain(
      "| **S1: Living team memory** | The team argues the same decision again | A1, A2, A4, plus A6 if they would rather not host it | **Yes.** Editing (A1) and search (A2) work now. |",
    );
  });

  test("lists planned items with their plan and status", () => {
    expect(page.indexOf("## Planned")).toBeGreaterThan(
      page.indexOf("## Solutions"),
    );
    expect(page).toContain(
      "| C1 | Ask the team | A polished answer experience. Search (A2) covers part of it | `docs/plans/ask-the-team.md` | Partly there |",
    );
  });

  test("ends with the notes", () => {
    expect(page).toContain(
      "## Notes\n\n- **Lead with the proven core:** search (A2).",
    );
    expect(page.indexOf("## Notes")).toBeGreaterThan(
      page.indexOf("## Planned"),
    );
  });

  test("leaves the notes out when the catalog has none", () => {
    expect(renderCapabilitiesPage(fixtureCatalog(), docLinks)).not.toContain(
      "## Notes",
    );
  });
});
