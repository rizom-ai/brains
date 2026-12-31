import type { StudioArea } from "./navigation-tree";
import type { UserPermissionLevel } from "@brains/sdk/interfaces";
import type { ComposedSection } from "./section-contract";

/*
 * The pages a section opens on, where it is not a page of its own already:
 * Home and Chat are. Each is a workspace like any other, so it has an address,
 * a place in ⌘K and Back.
 */
export const STUDIO_SECTION_RENDERER = "StudioSection";
export const STUDIO_TYPES_ID = "studio:types";

export interface StudioSectionDescriptor {
  readonly id: string;
  readonly pluginId: "studio";
  readonly label: string;
  readonly description: string;
  readonly rendererName: typeof STUDIO_SECTION_RENDERER;
  readonly priority: number;
  readonly permission: "trusted";
  readonly entityTypes: [];
  readonly section: StudioArea;
}

const page = (
  id: string,
  section: StudioArea,
  label: string,
  description: string,
): StudioSectionDescriptor => ({
  id,
  pluginId: "studio",
  label,
  description,
  rendererName: STUDIO_SECTION_RENDERER,
  priority: 5,
  permission: "trusted",
  entityTypes: [],
  section,
});

export const STUDIO_SECTION_PAGES: readonly StudioSectionDescriptor[] = [
  page("studio:work", "work", "Work", "What’s due, and what moved."),
  page(
    "studio:library",
    "library",
    "Library",
    "Everything you write and collect, newest first.",
  ),
  page(
    STUDIO_TYPES_ID,
    "library",
    "All types",
    "Every kind of entry this brain can keep.",
  ),
  page(
    "studio:publishing",
    "publish",
    "Publishing",
    "What’s on its way out, and what went out.",
  ),
  page(
    "studio:brain",
    "brain",
    "Brain",
    "Who this brain is, what it knows and who it works with.",
  ),
  page(
    "studio:settings",
    "settings",
    "Settings",
    "Who has access, what’s connected, and your account.",
  ),
];

/** The section whose own page a workspace is, where Studio composes it. */
export function composedSection(id: string): ComposedSection | null {
  switch (id) {
    case "studio:work":
      return "work";
    case "studio:library":
      return "library";
    case "studio:publishing":
      return "publish";
    case "studio:brain":
      return "brain";
    case "studio:settings":
      return "settings";
    default:
      return null;
  }
}

/** The section pages one permission level may open. */
export function listStudioSectionPages(
  permissionLevel: UserPermissionLevel,
): StudioSectionDescriptor[] {
  return permissionLevel === "public" ? [] : [...STUDIO_SECTION_PAGES];
}
