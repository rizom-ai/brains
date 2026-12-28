import type { z } from "@brains/utils/zod";
import type { ContentVisibility } from "@brains/sdk/internal/service-runtime";
import type { BoardContext } from "./board-context";
import type { BoardMember, moveResultSchema } from "./board-actions";
import { definedProjectGrouping } from "./projects";

export interface BoardWorkspaceDeps {
  now?: () => Date;
  /** The grouping whose values are projects; the board offers none until the brain defines it. */
  projectGrouping?: string;
  projectPages?: boolean;
  /** The visibility the brain gives action items, for cards tracked from the Inbox. */
  visibility: ContentVisibility;
  /** The brain's members, who cards can be assigned to; none where unknown. */
  members?: () => Promise<readonly BoardMember[]>;
}

export const NOT_A_MEMBER = "That person is not a member of this brain.";

export type MoveOutcome = z.output<typeof moveResultSchema>;

/** What the Board's page and its actions share: the brain, its members and its projects. */
export interface BoardScope {
  readonly context: BoardContext;
  readonly deps: BoardWorkspaceDeps;
  readonly now: () => Date;
  readonly members: () => Promise<BoardMember[]>;
  /** The grouping whose values are projects, where the brain defines one over cards. */
  readonly definition: () => ReturnType<typeof definedProjectGrouping>;
  /** The member an action names, or false when it names someone else. */
  readonly assigneeFor: (
    assigneeId: string | undefined,
  ) => Promise<{ name: string; id: string } | undefined | false>;
}

export function boardScope(
  context: BoardContext,
  deps: BoardWorkspaceDeps,
): BoardScope {
  const now = (): Date => deps.now?.() ?? new Date();
  const definition = (): ReturnType<typeof definedProjectGrouping> =>
    definedProjectGrouping(context, deps.projectGrouping);
  const members = async (): Promise<BoardMember[]> => [
    ...((await deps.members?.()) ?? []),
  ];
  /** The member an action names, or false when it names someone else. */
  const assigneeFor = async (
    assigneeId: string | undefined,
  ): Promise<{ name: string; id: string } | undefined | false> => {
    if (!assigneeId) return undefined;
    const member = (await members()).find(({ id }) => id === assigneeId);
    return member ? { name: member.name, id: `user:${member.id}` } : false;
  };

  return { context, deps, now, members, definition, assigneeFor };
}
