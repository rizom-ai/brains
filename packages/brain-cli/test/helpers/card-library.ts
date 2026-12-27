import type { Shell } from "@brains/core";

/** The page `registerCardLibrary` adds. */
export const CARD_LIBRARY = "fixture:cards";

/**
 * A page that has the Library show cards by status, to any signed-in reader
 * and within their own reach: the Board is the cards' own page, and gives the
 * Library none.
 */
export function registerCardLibrary(shell: Shell): void {
  shell.getStudioWorkspaceRegistry().register({
    id: CARD_LIBRARY,
    pluginId: "fixture",
    label: "Cards",
    rendererName: "DeclarativeOperatorWorkspace",
    priority: 90,
    permission: "trusted",
    entityTypes: ["action-item"],
    accessHandler: () => true,
    dataProvider: async () => ({}),
    lifecycle: {
      entityType: "action-item",
      field: "status",
      initial: "open",
      states: ["open", "doing", "blocked", "done", "dropped"].map((id) => ({
        id,
        label: id,
      })),
      steps: [],
      libraryViews: { version: 1, board: true },
    },
    libraryProvider: async (actor, read) => {
      await read("action-item", { visibilityScope: actor.visibilityScope });
    },
  });
}
