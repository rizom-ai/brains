import {
  defineServicePlugin,
  type ServicePackageDefinition,
} from "@brains/sdk/services";
import { entityGroupingSchema } from "@brains/sdk/internal/entity-runtime";
import { contentVisibilitySchema } from "@brains/sdk/internal/presentation";
import { serviceRuntime } from "@brains/sdk/internal/service-runtime";
import { z } from "@brains/utils/zod";
import { boardContextOf, type BoardContext } from "./board-context";
import {
  BOARD_WORKSPACE_ID,
  registerBoardWorkspace,
  trackHref,
} from "./board-workspace";
import { ActionItemInboxSource } from "./inbox-source";

export const actionBoardConfigSchema: z.ZodObject<{
  cardVisibility: z.ZodDefault<typeof contentVisibilitySchema>;
  projectGrouping: z.ZodDefault<z.ZodString>;
}> = z.object({
  /** Visibility of cards tracked from the Inbox; match the brain's action items. */
  cardVisibility: contentVisibilitySchema.default("restricted"),
  /** The Studio grouping whose values are projects on the board. */
  projectGrouping: entityGroupingSchema.shape.key.default("projects"),
});

export type ActionBoardConfig = z.output<typeof actionBoardConfigSchema>;
export type ActionBoardConfigInput = z.input<typeof actionBoardConfigSchema>;

/** What the action board holds once set up. */
export interface ActionBoardState {
  readonly board: BoardContext;
  /** The brain's members, whom cards can be assigned to. */
  readonly members: () => Promise<readonly { id: string; name: string }[]>;
}

/** Where the agent adds and moves cards: the Board's own actions. */
const BOARD_INSTRUCTIONS = [
  'Action items (board cards) are added and moved on the Board, workspace "action-board:board": read it with workspace_read for its cards, their ids and its members, then use workspace_run with its actions, not system_create or system_update.',
  "create adds a card: title, and text, dueDate (YYYY-MM-DD) and assigneeId when asked; the Board's `you` is the caller's own member id; with no `you`, the caller is not a member, so add their card unassigned and say so rather than ask. start, block, finish and reopen move a card; note adds a note to one.",
].join(" ");

/**
 * The team's working surfaces over action items: the Studio Board, blocked
 * items in the Inbox, and tracking Inbox items as cards. Chat works the Board
 * through its workspace. The action-item entity itself belongs to conversation
 * memory.
 */
export const actionBoardPackage: ServicePackageDefinition<
  typeof actionBoardConfigSchema
> = defineServicePlugin(
  {
    id: "action-board",
    config: actionBoardConfigSchema,
    setup: (context): ActionBoardState => {
      const { config } = context;
      const runtime = serviceRuntime(context);
      const board = boardContextOf(runtime);
      const members = (): Promise<readonly { id: string; name: string }[]> =>
        runtime.assignableMembers();
      /** Set once Studio has the Board; the track follow-up links to it. */
      let boardUrl: string | undefined;
      if (!runtime.executionOnly) {
        const inboxSource = new ActionItemInboxSource(board);
        runtime.inboxSource(inboxSource);
        runtime.inboxFollowUpKind({
          kind: "track-as-action-item",
          label: "Track as action item",
          priority: 15,
          mode: "universal",
          permissionLevel: "trusted",
          applies: ({ sourceId, item }) =>
            boardUrl !== undefined &&
            item.entityRef !== undefined &&
            sourceId !== inboxSource.sourceId,
          resolve: ({ sourceId, item }) => {
            const href = boardUrl
              ? trackHref(boardUrl, sourceId, item)
              : undefined;
            return href ? { href } : undefined;
          },
        });
      }
      // Studio runs in the web process, which alone has a ready phase.
      runtime.ready(async () => {
        boardUrl = await registerBoardWorkspace(board, {
          visibility: config.cardVisibility,
          projectGrouping: config.projectGrouping,
          members,
        });
      });
      // Registered with or without Studio, so withdrawn either way.
      context.lifecycle.onCleanup(async () => {
        boardUrl = undefined;
        await board.studio.unregister(BOARD_WORKSPACE_ID);
      });
      return { board, members };
    },
  },
  { instructions: () => BOARD_INSTRUCTIONS },
);
