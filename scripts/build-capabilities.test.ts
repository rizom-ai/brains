import { describe, expect, test } from "bun:test";
import {
  renderCapabilitiesPage,
  renderSolutionsPage,
  type DocLink,
} from "./build-capabilities";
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

  test("speaks to readers, not to whoever edits the repository", () => {
    expect(page).not.toContain("Generated from");
    expect(page).not.toContain("Edit the catalog");
  });

  test("dates itself from the newest re-confirmation", () => {
    expect(page).toContain("against `@rizom/brain` 0.2.0-alpha.843");
  });

  test("points to the public handover rather than internal sales guidance", () => {
    expect(page).toContain("[hand over a decision](./handover.md)");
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
      "| A1 | Edit content in a browser | Add and change notes in Studio | `studio` plugin (web bundle) | Shipped (actively evolving) · 0.2.0-alpha.843 | [Studio](./studio.md) |",
    );
  });

  test("shows a maturity per part, and links guides by their source", () => {
    expect(page).toMatch(
      /action items: Shipped · decisions: Pilot \(still being validated\) · 0\.2\.0-alpha\.\d+ \| \[Moving in as a team\]\(\.\/guides\/team\.md\)/,
    );
  });

  test("links a service row to where it is offered", () => {
    expect(page).toContain("| A6 | Hosted by Rizom, on request |");
    expect(page).toMatch(
      /\| Production · 0\.2\.0-alpha\.\d+ \| \[rizom\.work\]\(https:\/\/rizom\.work\) \|/,
    );
  });

  test("lists planned items with their plan and status", () => {
    expect(page).toContain(
      "| C1 | Ask the team | A polished answer experience. Search (A2) covers part of it | `docs/plans/ask-the-team.md` | Partly there |",
    );
  });

  test("leaves solutions and notes to the solutions page", () => {
    expect(page).not.toContain("## Solutions");
    expect(page).not.toContain("Living team memory");
    expect(page).not.toContain("Lead with the proven core");
  });
});

describe("the solutions page", () => {
  const page = renderSolutionsPage(notesReadme);

  test("speaks to readers, not to whoever edits the repository", () => {
    expect(page.startsWith("# Solutions\n")).toBe(true);
    expect(page).not.toContain("Generated from");
  });

  test("says its ids are capabilities on the capabilities page", () => {
    expect(page).toContain("[Capabilities](./capabilities.md)");
  });

  test("combines solutions with their triggers, optional capabilities and answer", () => {
    expect(page).toContain(
      "| **A key person is leaving**: resignation, retirement | **T1** |",
    );
    expect(page).toContain("| **S1** Living team memory | ✓ |");
    expect(page).toContain(
      "| **S1: Living team memory** | The team argues the same decision again | A1, A2, A4, plus A6 if they would rather not host it | **Yes.** Editing (A1) and search (A2) work now. |",
    );
  });

  test("ends with the notes", () => {
    expect(page).toContain(
      "## Notes\n\n- **Lead with the proven core:** search (A2).",
    );
    expect(page.indexOf("## Notes")).toBeGreaterThan(
      page.indexOf("**S1: Living team memory**"),
    );
  });

  test("leaves the notes out when the catalog has none", () => {
    expect(renderSolutionsPage(fixtureCatalog())).not.toContain("## Notes");
  });
});
