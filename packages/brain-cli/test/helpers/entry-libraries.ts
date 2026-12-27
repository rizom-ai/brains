import type { Shell } from "@brains/core";
import type { EntityLifecycleInput } from "@brains/sdk/services";
import type { UserPermissionLevel } from "@brains/sdk/interfaces";

/** The page `registerCardLibrary` adds. */
export const CARD_LIBRARY = "fixture:cards";
/** The page `registerOpportunityLibrary` adds. */
export const OPPORTUNITY_LIBRARY = "fixture:opportunities";

type LibraryViews = NonNullable<EntityLifecycleInput["libraryViews"]>;

/**
 * A page that has the Library show entries of a type in its views, to whoever
 * may open it and within their own reach. Cards and opportunities each have
 * one page of their own, which gives the Library none, so these stand in for
 * a plugin that does.
 */
function registerLibrary(
  shell: Shell,
  page: {
    id: string;
    label: string;
    permission: UserPermissionLevel;
    entityType: string;
    states: readonly [string, ...string[]];
    libraryViews: LibraryViews;
  },
): void {
  const { id, label, permission, entityType, states, libraryViews } = page;
  shell.getStudioWorkspaceRegistry().register({
    id,
    pluginId: "fixture",
    label,
    rendererName: "DeclarativeOperatorWorkspace",
    priority: 90,
    permission,
    entityTypes: [entityType],
    accessHandler: () => true,
    dataProvider: async () => ({}),
    lifecycle: {
      entityType,
      field: "status",
      initial: states[0],
      states: states.map((state) => ({ id: state, label: state })),
      steps: [],
      libraryViews,
    },
    libraryProvider: async (actor, read) => {
      await read(entityType, { visibilityScope: actor.visibilityScope });
    },
  });
}

/** Cards by status, for any signed-in reader. */
export function registerCardLibrary(shell: Shell): void {
  registerLibrary(shell, {
    id: CARD_LIBRARY,
    label: "Cards",
    permission: "trusted",
    entityType: "action-item",
    states: ["open", "doing", "blocked", "done", "dropped"],
    libraryViews: { version: 1, board: true },
  });
}

/** Opportunities in every view the Library has, for admins. */
export function registerOpportunityLibrary(shell: Shell): void {
  registerLibrary(shell, {
    id: OPPORTUNITY_LIBRARY,
    label: "Opportunities",
    permission: "admin",
    entityType: "opportunity",
    states: ["watch", "in", "drafting", "submitted", "won", "lost", "passed"],
    libraryViews: {
      version: 1,
      board: true,
      calendar: { field: "deadline", label: "Deadline" },
      timeline: true,
      map: { place: "place", latitude: "latitude", longitude: "longitude" },
    },
  });
}
