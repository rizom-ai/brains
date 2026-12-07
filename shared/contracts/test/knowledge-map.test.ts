import { expect, test } from "bun:test";
import {
  KNOWLEDGE_MAP_CATEGORIES,
  knowledgeMapCategory,
  knowledgeMapCategoryOfKind,
  knowledgeMapPointCategory,
} from "../src";

test("every render kind files under a named category with its legend label", () => {
  expect(
    (["published", "skill", "pearl", "ground"] as const).map(
      (kind) => knowledgeMapCategory(knowledgeMapCategoryOfKind(kind)).label,
    ),
  ).toEqual(["Published", "Skill", "High signal", "Background"]);
  expect(KNOWLEDGE_MAP_CATEGORIES.map((category) => category.id)).toEqual([
    "published",
    "skill",
    "high-signal",
    "background",
    "zone",
  ]);
});

test("view categories the map does not name are drawn as background", () => {
  expect(knowledgeMapPointCategory("high-signal")).toBe("high-signal");
  expect(knowledgeMapPointCategory("ground")).toBe("background");
  expect(knowledgeMapPointCategory("custom <category>")).toBe("background");
});
