import type { EntityTypeInfo } from "./api";

export const SITE_ENTITY_TYPES: Set<string> = new Set([
  "profile",
  "settings",
  "site-info",
  "siteInfo",
]);

/** How the editor shows a system type: as its text, or as its fields. */
const DOCUMENT_TYPES: ReadonlySet<string> = new Set([
  "prompt",
  "skill",
  "playbook",
  "swot",
]);
const FORM_TYPES: ReadonlySet<string> = new Set([
  "anchor-profile",
  "brain-character",
  "style-guide",
  "grouping-definitions",
  "agent",
]);

export function systemTypePresentation(
  entityType: string,
): "document" | "form" | undefined {
  if (DOCUMENT_TYPES.has(entityType)) return "document";
  return FORM_TYPES.has(entityType) ? "form" : undefined;
}

export function studioTypeGroup(
  type: Pick<EntityTypeInfo, "entityType" | "classification">,
): "Content" | "Site" | "System" {
  if (type.classification === "system")
    return SITE_ENTITY_TYPES.has(type.entityType) ? "Site" : "System";
  return "Content";
}
