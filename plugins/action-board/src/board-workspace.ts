import type { BoardContext } from "./board-context";
import {
  STEP_ACTIONS,
  createAction,
  dropAction,
  noteAction,
  rewordAction,
  projectAction,
  planAction,
  takeAction,
  trackAction,
} from "./board-actions";
import { createBoardHandlers } from "./board-handlers";
import { loadBoardPage } from "./board-page";
import { boardScope, type BoardWorkspaceDeps } from "./board-scope";
import { boardWorkspace } from "./board-view";
import { planTask, takeTask } from "./project-tasks";

export const BOARD_WORKSPACE_ID = "action-board:board";

/** Registers the Board workspace; a no-op where Studio does not run. */
export async function registerBoardWorkspace(
  context: BoardContext,
  deps: BoardWorkspaceDeps,
): Promise<string | undefined> {
  const handlers = createBoardHandlers(
    context,
    deps,
    async (caller) => (await context.cardReach(caller)).changes,
  );
  const scope = boardScope(context, deps);

  if (!context.studio.isAvailable()) return undefined;
  return context.studio.register(
    context.studio.source({
      definition: boardWorkspace,
      stepEntry: async (caller, address) =>
        context.entityService.getEntity({
          ...address,
          ...(await context.cardReach(caller)).changes,
        }),
      bind: (bindingContext) =>
        boardWorkspace.bind(bindingContext, {
          // A card links to whatever its source is: a summary or an Inbox item's entity.
          listEntityTypes: () => context.entityService.getEntityTypes(),
          load: ({ caller, query, reading }) =>
            loadBoardPage(scope, caller, query, reading === "navigation"),
          actions: [
            ...STEP_ACTIONS.map((action) =>
              action.bind(bindingContext, ({ caller, input }) =>
                handlers.step(caller, action.name, input),
              ),
            ),
            dropAction.bind(bindingContext, ({ caller, input }) =>
              handlers.step(caller, dropAction.name, input),
            ),
            trackAction.bind(bindingContext, ({ caller, input }) =>
              handlers.track(caller, input),
            ),
            createAction.bind(bindingContext, ({ caller, input }) =>
              handlers.create(caller, input),
            ),
            planAction.bind(bindingContext, ({ caller, input }) =>
              planTask(scope, caller, input),
            ),
            takeAction.bind(bindingContext, ({ caller, input }) =>
              takeTask(scope, caller, input),
            ),
            projectAction.bind(bindingContext, async ({ caller, input }) => {
              await handlers.prepareUpdate(caller, input);
              return handlers.update(caller, input);
            }),
            noteAction.bind(bindingContext, ({ caller, input }) =>
              handlers.note(caller, input),
            ),
            rewordAction.bind(bindingContext, ({ caller, input }) =>
              handlers.reword(caller, input),
            ),
          ],
        }),
    }),
  );
}
