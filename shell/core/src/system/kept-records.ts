import type { EntitySharingTarget } from "@brains/contracts";
import {
  isVisibleWithinScope,
  permissionToVisibilityScope,
  type BaseEntity,
} from "@brains/entity-service";
import type { ToolContext } from "@brains/mcp-service";
import type { HoldingGroup } from "@brains/plugins";
import type { SystemServices } from "./types";

type Read = Pick<BaseEntity, "entityType" | "id" | "visibility">;

/** What one call may read of what is kept for the asker's groups. */
export interface KeptReach {
  /** For the read itself: it admits these beside what the asker's level reads. */
  read: { keptTargets?: readonly EntitySharingTarget[] };
  /**
   * The names of the groups through which each of these was read: none for
   * what the asker's level reads anyway. It tells the turn whose records they
   * are, so ask it for everything a read gave back.
   */
  keptFor(entity: Read): string[];
}

const none: KeptReach = { read: {}, keptFor: () => [] };

/**
 * Where someone asks and only they read the answer, the records kept for the
 * groups they are in now: a Trusted person's, or a guest's, whose account is
 * Public and who reads nothing else beyond what is public. Nowhere else, and never in a room, which
 * goes by its own group. Asked anew at every call: membership is as it is now.
 *
 * It is every record of theirs, whatever type the call reads: a picture is
 * read through the note it came from.
 */
export async function keptReach(
  { keptRecords }: Pick<SystemServices, "keptRecords">,
  context: ToolContext,
): Promise<KeptReach> {
  const { noteGroupRecords, actor } = context;
  if (
    context.onlyAskerReads !== true ||
    !noteGroupRecords ||
    actor.kind !== "user" ||
    context.userPermissionLevel === undefined ||
    context.userPermissionLevel === "admin" ||
    context.actorPermissionLevel !== undefined ||
    context.readerGroupId !== undefined
  )
    return none;
  const kept = await keptRecords(actor, context.userPermissionLevel);
  if (kept.length === 0) return none;
  const scope = permissionToVisibilityScope(context.userPermissionLevel);
  return {
    read: { keptTargets: kept.map(({ target }) => target) },
    keptFor: (entity): string[] => {
      if (isVisibleWithinScope(entity.visibility, scope)) return [];
      const groups = new Map<string, HoldingGroup>();
      for (const { target, groups: holding } of kept)
        if (
          target.entityType === entity.entityType &&
          target.entityId === entity.id
        )
          for (const group of holding) groups.set(group.id, group);
      noteGroupRecords([...groups.keys()]);
      return [...groups.values()].map(({ name }) => name);
    },
  };
}
