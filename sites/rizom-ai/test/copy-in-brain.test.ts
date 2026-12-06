import { describe, expect, test } from "bun:test";
import { sectionGroupToTemplates } from "@brains/site-composition";
import site from "../src";

/**
 * rizom.ai's words live in the brain (docs/plans/site-copy-in-the-brain.md):
 * every page with hand-written sections opts in, and each section's
 * starting copy reads back as it was written, so it can be stored there.
 */
const HAND_WRITTEN = [
  "brain",
  "foundation",
  "common-sense",
  "support",
  "subscribe-thanks",
  "subscribe-error",
  "events",
];

describe("rizom.ai's words in the brain", () => {
  test("are kept for every page with hand-written sections, and only those", () => {
    expect(
      site.routes.filter((route) => route.copy === "brain").map((r) => r.id),
    ).toEqual(HAND_WRITTEN);
  });

  test("start from copy that reads back as it was written", () => {
    const templates = Object.fromEntries(
      [site.sections ?? []]
        .flat()
        .flatMap((group) =>
          Object.entries(sectionGroupToTemplates(group)).map(
            ([id, template]) => [`${group.namespace}:${id}`, template],
          ),
        ),
    );
    const started = site.routes
      .filter((route) => route.copy === "brain")
      .flatMap((route) =>
        (route.sections ?? []).filter(
          (section) =>
            section.content !== undefined && section.dataQuery === undefined,
        ),
      );
    expect(started.length).toBeGreaterThan(0);
    for (const section of started) {
      const template = templates[section.template];
      if (!template?.formatter)
        throw new Error(`No template writes ${section.template}`);
      const written = template.formatter.format(
        template.schema.parse(section.content),
      );
      expect(template.schema.parse(template.formatter.parse(written))).toEqual(
        template.schema.parse(section.content),
      );
    }
  });
});

describe("the chrome's words in the brain", () => {
  test("read back as they were written", () => {
    const [template] = Object.values(
      sectionGroupToTemplates(
        [site.sections ?? []].flat().find((g) => g.namespace === "chrome") ??
          ((): never => {
            throw new Error("No chrome group");
          })(),
      ),
    );
    if (!template?.formatter) throw new Error("No chrome template");
    for (const copy of [site.layoutCopy]) {
      if (!copy) throw new Error("No layout copy");
      expect(copy.template).toBe("chrome:words");
      const written = template.formatter.format(
        template.schema.parse(copy.content),
      );
      expect(template.schema.parse(template.formatter.parse(written))).toEqual(
        template.schema.parse(copy.content),
      );
    }
  });
});
