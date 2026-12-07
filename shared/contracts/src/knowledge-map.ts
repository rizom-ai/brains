/**
 * The knowledge map's categories, shared by the knowledge-map plugin (which
 * files each entity under one and draws its own map) and the dashboard
 * (which draws the plugin's view). Each renderer owns how a category looks;
 * both name and list the same categories, so their legends agree.
 */

export type KnowledgeMapPointCategoryId =
  "published" | "skill" | "high-signal" | "background";
export type KnowledgeMapCategoryId = KnowledgeMapPointCategoryId | "zone";

export interface KnowledgeMapCategory {
  id: KnowledgeMapCategoryId;
  label: string;
}

/** Legend order: point categories by weight, then the territories. */
export const KNOWLEDGE_MAP_CATEGORIES: readonly KnowledgeMapCategory[] = [
  { id: "published", label: "Published" },
  { id: "skill", label: "Skill" },
  { id: "high-signal", label: "High signal" },
  { id: "background", label: "Background" },
  { id: "zone", label: "Topic zone" },
];

/** The plugin's render kinds, as the knowledge map files entities. */
export type KnowledgeMapKind = "published" | "skill" | "pearl" | "ground";

const CATEGORY_BY_KIND: Readonly<
  Record<KnowledgeMapKind, KnowledgeMapPointCategoryId>
> = {
  published: "published",
  skill: "skill",
  pearl: "high-signal",
  ground: "background",
};

export function knowledgeMapCategoryOfKind(
  kind: KnowledgeMapKind,
): KnowledgeMapPointCategoryId {
  return CATEGORY_BY_KIND[kind];
}

/** A view category as drawn; anything unnamed is background. */
export function knowledgeMapPointCategory(
  category: string,
): KnowledgeMapPointCategoryId {
  return category === "published" ||
    category === "skill" ||
    category === "high-signal"
    ? category
    : "background";
}

export function knowledgeMapCategory(
  id: KnowledgeMapCategoryId,
): KnowledgeMapCategory {
  const category = KNOWLEDGE_MAP_CATEGORIES.find((entry) => entry.id === id);
  if (!category) throw new Error(`Unknown knowledge map category ${id}`);
  return category;
}
