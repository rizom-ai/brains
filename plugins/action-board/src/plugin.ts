import {
  defineServicePlugin,
  transition,
  type ServicePackageDefinition,
} from "@brains/sdk/services";
import { entityGroupingSchema } from "@brains/sdk/internal/entity-runtime";
import { contentVisibilitySchema } from "@brains/sdk/internal/presentation";
import { serviceRuntime } from "@brains/sdk/internal/service-runtime";
import { z } from "@brains/utils/zod";
import {
  DEFAULT_PROJECT_GROUPING,
  agentContextContract,
  projectGroupingContract,
} from "@brains/contracts";
import { boardContextOf, type BoardContext } from "./board-context";
import {
  boardBlock,
  boardCreate,
  createInProject,
  boardDrop,
  boardFinish,
  boardNote,
  boardReword,
  boardRead,
  boardReopen,
  boardStart,
  boardTrack,
  boardUpdate,
} from "./board-actions";
import { createBoardHandlers, type BoardHandlers } from "./board-handlers";
import { BOARD_WORKSPACE_ID, registerBoardWorkspace } from "./board-workspace";
import { boardConfirmationEvidence } from "./confirmation-evidence";
import { ActionItemInboxSource } from "./inbox-source";
import { trackHref } from "./inbox-tracking";

export const actionBoardConfigSchema: z.ZodObject<{
  cardVisibility: z.ZodDefault<typeof contentVisibilitySchema>;
  projectGrouping: z.ZodDefault<z.ZodString>;
}> = z.object({
  /** Visibility of cards tracked from the Inbox; match the brain's action items. */
  cardVisibility: contentVisibilitySchema.default("restricted"),
  /** The Studio grouping whose values are projects on the board. */
  projectGrouping: entityGroupingSchema.shape.key.default(
    DEFAULT_PROJECT_GROUPING,
  ),
});

export type ActionBoardConfig = z.output<typeof actionBoardConfigSchema>;
export type ActionBoardConfigInput = z.input<typeof actionBoardConfigSchema>;

/** What the action board holds once set up. */
export interface ActionBoardState {
  readonly board: BoardContext;
  /** The brain's members, whom cards can be assigned to. */
  readonly members: () => Promise<readonly { id: string; name: string }[]>;
  /** What the Board does, for its page and the agent alike. */
  readonly handlers: BoardHandlers;
}

/** Where the agent adds and moves cards: the Board's own tools. */
const BOARD_INSTRUCTIONS =
  "People call these cards tasks or action items, and their page Tasks: say task and Tasks to them. List the Board once for ids. For a note about Board work, open relevant cards marked hasNotes, including Done cards. Card notes aren't standalone notes. When the card is unambiguous, move it or append a note directly from the list without opening the card. If both are requested, send separate calls together in one step, both with the same listed id; neither waits for the other. Change owner, date or project with one update for all the cards asked about, straight from the list. A move asked together with that is part of it, as status; a card moved separately still belongs in it. An approval ends your turn: what is not in it is lost. If also asked what the change means, propose the edit; explain the impact in chat after approval, not as a note or another review. Use card operations, not generic creation or editing. An item under Blocked tasks in the Inbox is already a card; never duplicate it. If it already matches, say so. Finish directly even from Blocked. Only act on explicit decisions, not suggestions or hypotheticals. A request to take care of blockers is not a status change: ask which follow-up they want. Avoid copying private details onto wider cards. A plain-text record ID is not a clickable link.";

/**
 * The team's working surfaces over action items: the Studio Board, blocked
 * items in the Inbox, and tracking Inbox items as cards. Chat works the Board
 * through its operations. The action-item entity itself belongs to conversation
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
      // The worker files what it imports under the same key.
      runtime.answer(projectGroupingContract, () => config.projectGrouping, {
        everyProcess: true,
      });
      const board = boardContextOf(runtime);
      runtime.answer(agentContextContract, async ({ request, sender }) => ({
        items:
          sender === "shell:agent-service"
            ? await boardConfirmationEvidence(board, runtime.ai, request)
            : [],
      }));
      const members = (): Promise<readonly { id: string; name: string }[]> =>
        runtime.assignableMembers();
      const deps = {
        visibility: config.cardVisibility,
        projectGrouping: config.projectGrouping,
        projectPages: runtime.hasPlugin("web-chat"),
        members,
      };
      const handlers = createBoardHandlers(board, deps);
      /** Set once Studio has the Board; the track follow-up links to it. */
      let boardUrl: string | undefined;
      if (!runtime.executionOnly) {
        const inboxSource = new ActionItemInboxSource(board);
        runtime.inboxSource(inboxSource);
        runtime.inboxFollowUpKind({
          kind: "track-as-action-item",
          label: "Track as a task",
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
        boardUrl = await registerBoardWorkspace(board, deps);
      });
      // Registered with or without Studio, so withdrawn either way.
      context.lifecycle.onCleanup(async () => {
        boardUrl = undefined;
        await board.studio.unregister(BOARD_WORKSPACE_ID);
      });
      return { board, members, handlers };
    },
  },
  {
    instructions: () => BOARD_INSTRUCTIONS,
    // The agent's Board: its cards to read, and their actions.
    operations: (context) => {
      const { handlers } = context.state;
      return [
        boardRead.bind(context, ({ caller, input }) =>
          handlers.read(caller, input),
        ),
        ...[boardStart, boardBlock, boardFinish, boardReopen, boardDrop].map(
          (action) =>
            transition(
              action.bind(context, ({ caller, input }) =>
                handlers.step(caller, action.name, input),
              ),
            ),
        ),
        boardUpdate.bind(
          context,
          ({ caller, input }) => handlers.update(caller, input),
          ({ caller, input }) => handlers.prepareUpdate(caller, input),
        ),
        boardNote.bind(context, ({ caller, input }) =>
          handlers.note(caller, input),
        ),
        boardReword.bind(context, ({ caller, input }) =>
          handlers.reword(caller, input),
        ),
        boardTrack.bind(
          context,
          ({ caller, input }) => handlers.track(caller, input),
          ({ caller, input }) => handlers.prepareTrack(caller, input),
        ),
        createInProject.bind(
          context,
          ({ caller, input }) => handlers.create(caller, input),
          ({ caller, input }) => handlers.prepareCard(caller, input, true),
        ),
        boardCreate.bind(
          context,
          ({ caller, input }) => handlers.create(caller, input),
          ({ caller, input }) => handlers.prepareCard(caller, input, false),
        ),
      ];
    },
  },
);
