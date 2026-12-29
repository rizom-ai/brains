import { it, expect } from "bun:test";
import { workHeader, teamPulse, reviewGuide } from "./work-drafts";
import type { EntitySummary as Row } from "./api";
const project: Row = {
  id: "p",
  entityType: "project",
  updated: "2026-12-01T12:00:00Z",
  frontmatter: { title: "Port", grouping: "initiatives", value: "P & Q #2" },
};
it("uses exact project bindings, never lets a custom grouping replace a protected field", () => {
  expect(
    workHeader("milestone", "Open", "shared", "2027-02-04", project),
  ).toEqual({
    title: "Open",
    status: "planned",
    visibility: "shared",
    target: "2027-02-04",
    initiatives: ["P & Q #2"],
  });
  expect(() =>
    workHeader("milestone", "Open", "shared", "", {
      ...project,
      frontmatter: { ...project.frontmatter, grouping: "visibility" },
    }),
  ).toThrow();
  expect(workHeader("assignment", "Research", "restricted", "")).toEqual({
    title: "Research",
    status: "proposed",
    visibility: "restricted",
  });
});
it("summarizes only the rolling week for changes, keeps older unresolved blockers and never embeds private card titles in reusable instructions", () => {
  const task = (title: string, status: string, updated: string): Row => ({
    entityType: "action-item",
    id: title,
    updated,
    frontmatter: { title, status },
  });
  const rows = [
    task("Fresh", "done", "2026-12-05T12:00:00Z"),
    task("Old", "done", "2026-11-01T00:00:00Z"),
    task("Still blocked", "blocked", "2026-11-01T00:00:00Z"),
  ];
  const pulse = teamPulse([{ brief: project, rows }], "2026-12-06");
  expect(pulse).toContain("Fresh");
  expect(pulse).not.toContain("Old");
  expect(pulse).toContain("Still blocked");
  expect(reviewGuide).toContain("Created: review");
  expect(reviewGuide).not.toContain("Fresh");
});
