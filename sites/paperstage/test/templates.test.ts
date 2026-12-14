import { describe, expect, test } from "bun:test";
import { sectionGroupToTemplates } from "@brains/site-composition";
import site from "../src";

describe("the brain can store every section's copy", () => {
  test("reads every page's copy back as it was written", () => {
    const templates = Object.fromEntries(
      [site.sections ?? []].flat().flatMap((group) =>
        Object.entries(
          sectionGroupToTemplates(group, {
            // The Ask section reads the site's own source, as the build registers it.
            dataSourceId: (id) => `paperstage-site:${id}`,
          }),
        ).map(([id, template]) => [`${group.namespace}:${id}`, template]),
      ),
    );
    const read: string[] = [];
    for (const route of site.routes) {
      for (const section of route.sections ?? []) {
        const template = section.template
          ? templates[section.template]
          : undefined;
        if (!template?.formatter || !section.content) continue;
        const schema = template.schema;
        const written = template.formatter.format(
          schema.parse(section.content),
        );
        expect(written).not.toMatch(/^#{7,} /m);
        expect(schema.parse(template.formatter.parse(written))).toEqual(
          schema.parse(section.content),
        );
        read.push(section.template);
      }
    }
    expect(read).toEqual([
      "paperstage-site:intro",
      "paperstage-site:plans",
      "paperstage-site:open-source",
      "paperstage-site:waitlist",
      "paperstage-site:privacy",
      "paperstage-site:not-found",
    ]);
  });
});
