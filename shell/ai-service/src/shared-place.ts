import {
  PermissionService,
  UserPermissionLevelSchema,
  type UserPermissionLevel,
} from "@brains/templates";
import { z } from "@brains/utils/zod";
import type { AnswerReaders } from "@brains/contracts";
import type { ToolContext } from "@brains/mcp-service";
import type { ChatContext } from "./chat-context";

/**
 * A turn asked in a shared place. From here on the turn's
 * `userPermissionLevel` is what everyone in the place may see, so whatever
 * reads or shows by it keeps to the place; the asker's own level travels
 * here and only authorizes what they do.
 */
export const sharedPlaceSchema: z.ZodObject<{
  actorPermissionLevel: typeof UserPermissionLevelSchema;
  directMessages: z.ZodBoolean;
  groupId: z.ZodOptional<z.ZodString>;
  sharedChat: z.ZodOptional<z.ZodBoolean>;
}> = z.object({
  actorPermissionLevel: UserPermissionLevelSchema,
  directMessages: z.boolean(),
  /** The turn may also read what is shared with this group. */
  groupId: z.string().optional(),
  /** A chat its owner shared, which the others read from the beginning. */
  sharedChat: z.boolean().optional(),
});

export type SharedPlace = z.output<typeof sharedPlaceSchema>;

export interface TurnLevels {
  /** What the turn may read and show. */
  userPermissionLevel: UserPermissionLevel;
  sharedPlace: SharedPlace | undefined;
  /**
   * The groups whose own records the turn has read, filled in as it reads
   * them. Present only where nobody but the asker reads the answer, and only
   * then may the turn read any.
   */
  groupReads?: Set<string> | undefined;
}

/** The lower of the asker's level and the place's; in private, the asker's. */
export function turnLevels(
  context:
    | Pick<ChatContext, "userPermissionLevel" | "audience" | "onlyAskerReads">
    | undefined,
): TurnLevels {
  const actorPermissionLevel = context?.userPermissionLevel ?? "public";
  const audience = context?.audience;
  if (!audience)
    return {
      userPermissionLevel: actorPermissionLevel,
      sharedPlace: undefined,
      ...(context?.onlyAskerReads && { groupReads: new Set<string>() }),
    };
  return {
    userPermissionLevel: PermissionService.hasPermission(
      actorPermissionLevel,
      audience.permissionLevel,
    )
      ? audience.permissionLevel
      : actorPermissionLevel,
    sharedPlace: {
      actorPermissionLevel,
      directMessages: audience.directMessages,
      ...(audience.groupId && { groupId: audience.groupId }),
      ...(audience.sharedChat && { sharedChat: true }),
    },
  };
}

/**
 * Every group whose own records what a turn says may hold: those it read, and
 * those of what it was given. The turn's own set learns them too, so a request
 * it leaves waiting carries them.
 */
export function groupRecordsRead(
  groupReads: Set<string> | undefined,
  given: readonly string[],
): string[] {
  given.forEach((id) => groupReads?.add(id));
  return [...new Set([...(groupReads ?? []), ...given])];
}

/** What a tool is told where only the asker reads the answer. */
export function groupReadContext(
  groupReads: Set<string> | undefined,
): Pick<ToolContext, "onlyAskerReads" | "noteGroupRecords"> {
  return groupReads
    ? {
        onlyAskerReads: true,
        noteGroupRecords: (groupIds): void =>
          groupIds.forEach((id) => groupReads.add(id)),
      }
    : {};
}

/** Who reads what a turn says, for the jobs it starts; unset when unknown. */
export function readersContext(turn: {
  userPermissionLevel?: UserPermissionLevel | undefined;
  shared: boolean;
  groupId: string | undefined;
  groupReads: Set<string> | undefined;
}): Pick<ToolContext, "readers"> {
  const { userPermissionLevel: permissionLevel, shared, groupId } = turn;
  const readers: AnswerReaders | undefined = shared
    ? permissionLevel && permissionLevel !== "admin"
      ? { kind: "place", permissionLevel, ...(groupId && { groupId }) }
      : undefined
    : turn.groupReads && { kind: "asker" };
  return readers ? { readers } : {};
}

/** The level a turn's caller acts at: their own, wherever they ask. */
export function actingLevelOf(
  turn: Pick<TurnLevels, "userPermissionLevel"> & {
    sharedPlace?: SharedPlace | undefined;
  },
): UserPermissionLevel {
  return turn.sharedPlace?.actorPermissionLevel ?? turn.userPermissionLevel;
}

/**
 * What the brain says to someone who may see more than the place. The same
 * words whether or not there is more to find.
 */
export function privateOffer(place: SharedPlace): string {
  return `Here I keep to what everyone in this conversation may see. ${askInPrivate(place)}`;
}

function askInPrivate(place: SharedPlace): string {
  return `You can also ask me ${
    place.directMessages ? "in a direct message" : "in a private chat"
  }.`;
}

/**
 * The one answer to whether there is anything the reader may not see, how
 * much, or which. Undefined for who sees everything here.
 */
export function unseenAnswer(turn: TurnLevels): string | undefined {
  const { userPermissionLevel: level, sharedPlace: place } = turn;
  if (level === "admin") return undefined;
  const answer = `I only see what ${
    place ? "everyone in this conversation" : "you"
  } may see, so I can't say whether there is anything else.`;
  return place && place.actorPermissionLevel !== level
    ? `${answer} ${askInPrivate(place)}`
    : answer;
}
