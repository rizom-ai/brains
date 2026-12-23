import { describe, expect, it } from "bun:test";
import {
  caseStudyRenderSchema,
  caseStudyViewSchema,
} from "../src/templates/case-study-view";

const input = {
  id: "item-1",
  content: "---\n---\nBody",
  created: "2026-01-01",
  updated: "2026-01-02",
  visibility: "shared",
  contentHash: "hash-1",
  entityType: "case-study",
  metadata: { title: "Project", status: "draft", year: 2026, slug: "project" },
  frontmatter: {
    title: "Project",
    status: "draft",
    description: "D",
    year: 2026,
  },
  body: "Body",
};

describe("projectViewSchema", () => {
  it("parses the stored entity with its link fields left null", () => {
    const view = caseStudyViewSchema.parse(input);

    expect(Object.keys(view)).toEqual([
      "id",
      "entityType",
      "content",
      "created",
      "updated",
      "visibility",
      "metadata",
      "contentHash",
      "frontmatter",
      "body",
      "structuredContent",
      "url",
      "typeLabel",
      "coverImageUrl",
      "coverImageAlt",
      "ogImageUrl",
      "coverImageWidth",
      "coverImageHeight",
    ]);
    expect(view).toMatchObject({
      id: "item-1",
      entityType: "case-study",
      content: "---\n---\nBody",
      created: "2026-01-01",
      updated: "2026-01-02",
      visibility: "shared",
      contentHash: "hash-1",
      url: null,
      typeLabel: null,
    });
  });

  it("rejects another entity type or a missing stored field", () => {
    expect(
      caseStudyViewSchema.safeParse({ ...input, entityType: "post" }).success,
    ).toBe(false);
    const { contentHash: _contentHash, ...withoutHash } = input;
    expect(caseStudyViewSchema.safeParse(withoutHash).success).toBe(false);
  });

  it("requires the link fields once rendered", () => {
    const view = caseStudyViewSchema.parse(input);

    expect(caseStudyRenderSchema.safeParse(view).success).toBe(false);
    expect(
      caseStudyRenderSchema.parse({
        ...view,
        url: "/items/item-1",
        typeLabel: "Item",
      }),
    ).toMatchObject({
      url: "/items/item-1",
      typeLabel: "Item",
    });
  });
});
