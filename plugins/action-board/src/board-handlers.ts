import type { OperatorCaller } from "@brains/sdk/services";
import type { z } from "@brains/utils/zod";
import { levelView, type BoardContext, type CardView } from "./board-context";
import type { BoardMember, readInput, readOutput } from "./board-actions";
import { readBoard } from "./board-read";
import { boardScope, type BoardWorkspaceDeps } from "./board-scope";
import { cardChanges, type CardChanges } from "./card-changes";
import { newCards, type NewCards } from "./new-cards";

/** What the Board does, for its page and the agent alike, as the caller. */
export interface BoardHandlers extends CardChanges, NewCards {
  now(): Date;
  members(): Promise<BoardMember[]>;
  /**
   * The cards by column, newest first, Done only its latest; asked for words
   * or for what was dropped, the cards wherever they stand.
   */
  read(
    caller: OperatorCaller | null,
    input: z.output<typeof readInput>,
  ): Promise<z.input<typeof readOutput>>;
}

/**
 * `cards` says which cards a caller changes. The tools go by level alone, as
 * others may read what they answer; the page adds those of a person's groups.
 */
export function createBoardHandlers(
  context: BoardContext,
  deps: BoardWorkspaceDeps,
  cards: (caller: OperatorCaller) => Promise<CardView> = async (caller) =>
    levelView(caller),
): BoardHandlers {
  const scope = boardScope(context, deps);
  return {
    now: scope.now,
    members: scope.members,
    ...cardChanges(scope, cards),
    ...newCards(scope),
    read: (caller, input) => readBoard(scope, caller, input),
  };
}
