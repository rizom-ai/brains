import {
  defineServicePlugin,
  z,
  type ServicePackageDefinition,
} from "@brains/sdk/services";
import { serviceRuntime } from "@brains/sdk/internal/service-runtime";
import { boardContextOf, type BoardContext } from "./board-context";
import {
  OPPORTUNITY_BOARD_WORKSPACE_ID,
  registerOpportunityBoard,
} from "./board-workspace";

/** What the board holds once set up. */
export interface OpportunityBoardState {
  readonly board: BoardContext;
}

const opportunityBoardConfigSchema: z.ZodObject<Record<never, never>> =
  z.object({});

/**
 * The opportunity board: the brain's open opportunities in Studio, one column
 * per open status, with the moves each status allows. It comes with the
 * opportunity type, which owns the records and their rules.
 */
export const opportunityBoardPackage: ServicePackageDefinition<
  typeof opportunityBoardConfigSchema
> = defineServicePlugin<
  typeof opportunityBoardConfigSchema,
  OpportunityBoardState
>({
  id: "opportunity-board",
  config: opportunityBoardConfigSchema,
  setup: (context): OpportunityBoardState => {
    const runtime = serviceRuntime(context);
    const board = boardContextOf(runtime);
    let boardUrl: string | undefined;
    // Studio runs in the web process, which alone has a ready phase.
    runtime.ready(async () => {
      boardUrl = await registerOpportunityBoard(board, {});
    });
    context.lifecycle.onCleanup(async () => {
      if (boardUrl === undefined) return;
      boardUrl = undefined;
      await board.studio.unregister(OPPORTUNITY_BOARD_WORKSPACE_ID);
    });
    return { board };
  },
});
