import type { EntityTypeInfo, StudioWorkspaceInfo } from "./api";
import { STUDIO_ACCOUNT_WORKSPACE_ID } from "../../src/account-workspace";

export const SITE_ENTITY_TYPES: Set<string> = new Set([
  "profile",
  "settings",
  "site-info",
  "siteInfo",
]);

/** Presentation refinements only; registration metadata owns classification. */
export const SYSTEM_TYPE_GROUPS = [
  {
    label: "Intelligence",
    presentation: "document",
    types: [
      "prompt",
      "prompts",
      "skill",
      "skills",
      "playbook",
      "playbooks",
      "swot",
      "swots",
    ],
  },
  {
    label: "Identity",
    presentation: "form",
    types: ["anchor-profile", "brain-character", "style-guide"],
  },
  {
    label: "Structure",
    presentation: "form",
    types: ["grouping-definitions"],
  },
  { label: "Network", presentation: "form", types: ["agent", "agents"] },
] as const;

/**
 * Which of Studio's fixed sections a destination belongs to.
 *
 * Kept apart from the navigation that renders it so that the navigation and
 * the hook driving it can both ask, without importing each other.
 */
export type StudioArea = Exclude<StudioWorkspaceInfo["section"], "account">;

export function studioTypeGroup(
  type: Pick<EntityTypeInfo, "entityType" | "classification">,
): "Content" | "Site" | "System" {
  if (type.classification === "system")
    return SITE_ENTITY_TYPES.has(type.entityType) ? "Site" : "System";
  return "Content";
}

export function studioArea(
  entityType: Pick<EntityTypeInfo, "entityType" | "classification"> | null,
  workspace: Pick<StudioWorkspaceInfo, "id" | "section"> | null,
): StudioArea | null {
  // A workspace names its section. Account, and what is placed on it, is
  // reached from the account menu.
  if (workspace)
    return workspace.id === STUDIO_ACCOUNT_WORKSPACE_ID ||
      workspace.section === "account"
      ? null
      : workspace.section;
  return entityType?.classification === "system" ? "brain" : "library";
}
