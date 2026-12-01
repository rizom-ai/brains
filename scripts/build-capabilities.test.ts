import { describe, expect, test } from "bun:test";
import {
  renderCapabilitiesPage,
  renderTeamMenu,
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

describe("the public capabilities page", () => {
  const page = renderCapabilitiesPage(fixtureCatalog(), docLinks);

  test("says it is generated and where to edit it", () => {
    expect(page).toContain("Generated from [the capability catalog]");
    expect(page).toContain("scripts/build-capabilities.ts");
  });

  test("groups capabilities by theme, in the catalog's theme order", () => {
    const capture = page.indexOf("## Capture and retain what people know");
    const answers = page.indexOf("## Find answers and ask questions");
    const ownership = page.indexOf("## Ownership and control");
    expect(capture).toBeGreaterThan(-1);
    expect(answers).toBeGreaterThan(capture);
    expect(ownership).toBeGreaterThan(answers);
    expect(page).toContain(
      "| Edit content in a browser | Add and change notes in Studio | Shipped (actively evolving) | [Studio](./studio.md) |",
    );
  });

  test("shows a maturity per part, and links guides by their source", () => {
    expect(page).toContain(
      "| Make that memory shared | Switch memory to shared across the team | action items: Shipped · decisions: Pilot (still being validated) | [Moving in as a team](./guides/team.md) |",
    );
  });

  test("links a service row to where it is offered", () => {
    expect(page).toContain(
      "| Hosted by Rizom, on request | Have Rizom host the brain for them | Production | [rizom.work](https://rizom.work) |",
    );
  });

  test("lists planned items with their status, and leaves out solutions and internal notes", () => {
    expect(page).toContain("## Planned");
    expect(page).toContain(
      "| Ask the team | A polished answer experience. Search (A2) covers part of it | Partly there |",
    );
    expect(page).toContain(
      "| Live web search | The brain searches the live web | Planned (after C1) |",
    );
    expect(page).not.toContain("Living team memory");
    expect(renderCapabilitiesPage(notesReadme, docLinks)).not.toContain(
      "Lead with the proven core",
    );
  });

  test("never shows ids", () => {
    expect(page).not.toMatch(/\|\s*A\d+\s*\|/);
  });
});

describe("the team brain's menu", () => {
  const menu = renderTeamMenu(notesReadme);

  test("keeps the note's title and says it is generated and overwritten", () => {
    expect(
      menu.startsWith(
        "---\nvisibility: shared\n---\n# The Brain | User-Facing Capability Menu\n",
      ),
    ).toBe(true);
    expect(menu).toContain("Generated from");
    expect(menu).toContain("overwritten");
  });

  test("dates itself from the newest re-confirmation", () => {
    expect(menu).toContain("against `@rizom/brain` 0.2.0-alpha.843");
  });

  test("lists capabilities with ids, features and rizom.ai sources", () => {
    expect(menu).toContain(
      "| A1 | Edit content in a browser | Add and change notes in Studio | `studio` plugin (web bundle) | rizom.ai/docs/studio | Shipped (actively evolving) |",
    );
    expect(menu).toContain(
      "| A3 | Contact form | Put a contact form on the site | `contact` add-on | No public doc yet | Pilot |",
    );
    expect(menu).toContain("| A6 | Hosted by Rizom, on request |");
    expect(menu).toContain("| rizom.work | Production |");
  });

  test("combines solutions with their triggers, optional capabilities and answer", () => {
    expect(menu).toContain(
      "| **A key person is leaving**: resignation, retirement | **T1** |",
    );
    expect(menu).toContain("| **S1** Living team memory | ✓ |");
    expect(menu).toContain(
      "| **S1: Living team memory** | The team argues the same decision again | A1, A2, A4, plus A6 if they would rather not host it | **Yes.** Editing (A1) and search (A2) work now. |",
    );
  });

  test("lists planned items and the notes", () => {
    expect(menu).toContain(
      "| C1 | Ask the team | A polished answer experience. Search (A2) covers part of it | `docs/plans/ask-the-team.md` | Partly there |",
    );
    expect(menu).toContain("## Extra notes");
    expect(menu).toContain("- **Lead with the proven core:** search (A2).");
  });

  test("names the docs index as rizom.ai/docs", () => {
    const withIndex = renderTeamMenu(
      withEdit(
        "a01-edit-in-a-browser.md",
        "docs: [docs/studio]",
        "docs: [docs/index]",
      ),
    );
    expect(withIndex).toContain(
      "| rizom.ai/docs | Shipped (actively evolving) |",
    );
  });

  test("leaves the notes out when the catalog has none", () => {
    expect(renderTeamMenu(fixtureCatalog())).not.toContain("## Extra notes");
  });
});
