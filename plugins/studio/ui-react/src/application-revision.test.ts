import { it, expect } from "bun:test";
import { applicationRevision } from "./application-revision";
const draft = {
  application: [
    { entityType: "project", id: "work", updated: "1" },
    { entityType: "opportunity", id: "fund", updated: "2" },
  ],
  entityType: "opportunity",
  id: "fund",
  baseContentHash: "hash",
  body: "My preface\n\n## Budget\n\nMy edited numbers\n\n## Access\n\nHuman words",
  cursor: 0,
  folded: false,
};
const input = {
  project: "work",
  opportunity: "fund",
  requirement: "Budget",
  draft: "New numbers",
};
it("reviews the actual edited section, leaving the introduction and other requirements alone", () => {
  const review = applicationRevision(draft, input);
  expect(review?.original).toBe("My edited numbers");
  expect(review?.apply("Accepted wording")).toBe(
    "My preface\n\n## Budget\n\nAccepted wording\n\n## Access\n\nHuman words",
  );
});
it("refuses another project, ambiguous sections, changed headings or missing provenance", () => {
  expect(
    applicationRevision(draft, { ...input, project: "other" }),
  ).toBeUndefined();
  expect(
    applicationRevision(draft, { ...input, opportunity: "other" }),
  ).toBeUndefined();
  expect(
    applicationRevision(
      { ...draft, body: draft.body + "\n## Budget\n\nOther" },
      input,
    ),
  ).toBeUndefined();
  expect(
    applicationRevision({ ...draft, body: "## Estimate\n\nHuman" }, input),
  ).toBeUndefined();
  expect(
    applicationRevision({ ...draft, application: undefined }, input),
  ).toBeUndefined();
});
