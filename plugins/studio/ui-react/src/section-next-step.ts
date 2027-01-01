import { STUDIO_CHAT_WORKSPACE_ID } from "../../src/chat-workspace";
import { studioCreatePath, studioWorkspacePath } from "../../src/studio-paths";
import type { EntityTypeInfo } from "./api";
import { startsInForm } from "./new-entry";
import type { NavigationProps } from "./studio-navigation-model";
import { getStudioRouterBasePath } from "./studio-router";

const BOARD_ID = "action-board:board";

export interface NextStep {
  label: string;
  href: string;
}

function startOf(type: EntityTypeInfo | undefined): NextStep | null {
  return type
    ? {
        label: `New ${type.singularLabel.toLowerCase()}`,
        href: studioCreatePath(getStudioRouterBasePath(), type.entityType),
      }
    : null;
}

/** What to do where a band holds nothing, if the person may do it. */
export function nextStep(
  band: string,
  { types, workspaces }: Pick<NavigationProps, "types" | "workspaces">,
): NextStep | null {
  const creatable = types.filter(({ capabilities }) => capabilities.canCreate);
  const named = (entityType: string): EntityTypeInfo | undefined =>
    creatable.find((type) => type.entityType === entityType);
  const offers = (id: string): boolean =>
    workspaces?.some((workspace) => workspace.id === id) ?? false;
  const page = (id: string): string =>
    studioWorkspacePath(getStudioRouterBasePath(), id);
  switch (band) {
    case "due":
      // The board's own form, opened as ⌘K opens it.
      return named("action-item") && offers(BOARD_ID)
        ? { label: "New task", href: `${page(BOARD_ID)}#action-create` }
        : null;
    case "queued":
      return startOf(
        named("post") ??
          creatable.find((type) => type.publishRequires && startsInForm(type)),
      );
    case "entries":
      return startOf(named("note"));
    case "learned":
      return offers(STUDIO_CHAT_WORKSPACE_ID)
        ? { label: "Open Chat", href: page(STUDIO_CHAT_WORKSPACE_ID) }
        : null;
    default:
      return null;
  }
}
