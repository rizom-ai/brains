import {
  isBrainBotUserId,
  isDoorAccount,
  type RoomEntry,
} from "@brains/contracts";
import type { UserPermissionLevel } from "@brains/sdk/interfaces";
import {
  matchSpaceSelector,
  type ChatContext,
} from "@brains/sdk/internal/interface-runtime";
import {
  resolveChatIdentity,
  type ChatIdentityAccess,
  type ChatPermissionLookup,
} from "./chat-identity";
import {
  getSpaceId,
  isKnownBot,
  listsChannel,
  nativeChannelId,
  type RoutedThread,
} from "./discord-routing";
import { matrixClientOf } from "./matrix-client";
import { limitRoomHistory } from "./matrix-history";
import { readMatrixRoom } from "./matrix-room";

export type ChatAudience = NonNullable<ChatContext["audience"]>;

/** Where a conversation is held, by who can read along. */
export type Place = {
  /** The entry people talk about there, which they may not all read. */
  about?: RoomEntry | undefined;
} & (
  | {
      kind: "private";
      /** The one person in it, where the platform names them. */
      person?: string | undefined;
    }
  | {
      kind: "shared";
      audience: ChatAudience;
      /** A room the brain keeps: what is said there becomes memory. */
      kept?: true;
      /**
       * In a room about an entry that only people of the brain read: each of
       * them, by their user id.
       */
      readers?: string[];
      projectPickupId?: string;
    }
);

/** Whose room this is, as the homeserver's plugin says. */
export interface KeptRoom {
  projectPickupId?: string | undefined;
  groupId?: string | undefined;
  kept: boolean;
  /**
   * Accounts there that stand for a connected channel of another app, or for
   * someone who writes from it. An admin said only the team reads that one.
   */
  doorAccounts: string[];
}

/** Who asks, at their own level wherever they ask. */
export interface Asker {
  userId: string;
  permissionLevel: UserPermissionLevel;
}

/** What a platform's settings say about its places. */
export interface PlacePolicy {
  allowDMs: boolean;
  /** Discord and Slack: the channels an admin says only the team reads. */
  teamChannels?: string[] | undefined;
  /** Matrix: the bot's own user id. */
  userId?: string | undefined;
}

/** A thread and the adapter that brought it; Matrix's can read the room. */
export interface PlacedThread extends RoutedThread {
  adapter: { name: string };
}

interface PlaceLevelsDeps {
  policyOf: (thread: PlacedThread) => PlacePolicy | undefined;
  spaces: () => readonly string[];
  permissions: ChatPermissionLookup;
  identityAccess: () => ChatIdentityAccess | undefined;
  /** Whose Matrix room this is, with these people in it. */
  roomOf: (roomId: string, present: string[]) => Promise<KeptRoom>;
  logger: {
    debug: (message: string, context?: Record<string, unknown>) => void;
  };
}

/**
 * The level of the place a conversation is held in: the lowest among the
 * people who can read it, where anyone the brain does not know is public.
 *
 * Matrix says who is in a room, so it is read from there each time. Discord
 * and Slack do not say reliably who can read a channel, so an admin does:
 * the channels listed as the team's own, else the brain's configured spaces.
 * What cannot be read is public.
 */
export class PlaceLevels {
  private readonly deps: PlaceLevelsDeps;

  constructor(deps: PlaceLevelsDeps) {
    this.deps = deps;
  }

  async of(thread: PlacedThread): Promise<Place> {
    const policy = this.deps.policyOf(thread);
    if (thread.adapter.name === "matrix")
      return this.matrixPlace(thread, policy);
    // Discord and Slack mark a direct message in the channel's own id. A
    // group message has a channel's id there, and is a shared place.
    if (thread.isDM) return { kind: "private" };
    return shared(policy, this.isTeamChannel(thread, policy));
  }

  private isTeamChannel(
    thread: PlacedThread,
    policy: PlacePolicy | undefined,
  ): boolean {
    if (!policy) return false;
    if (policy.teamChannels?.length)
      return listsChannel(policy.teamChannels, thread);
    const spaceId = getSpaceId(thread.adapter.name, thread);
    return this.deps
      .spaces()
      .some((selector) => matchSpaceSelector(selector, spaceId));
  }

  /** The adapter's own word for a direct message is a bookmark, not a fact. */
  private async matrixPlace(
    thread: PlacedThread,
    policy: PlacePolicy | undefined,
  ): Promise<Place> {
    const bot = policy?.userId;
    const roomId = nativeChannelId(thread.id);
    if (!bot || !roomId) return shared(policy, false);
    try {
      const client = matrixClientOf(thread.adapter);
      if (!client) throw new Error("The Matrix client is not running");
      // The room's state from its homeserver, not from what the bot last synced.
      const state = await client.roomState(roomId);
      // Before anything is said here, for whoever is invited later.
      await limitRoomHistory(client, roomId, bot, state).catch(
        (error: unknown) =>
          this.deps.logger.debug("Could not limit a Matrix room's history", {
            error,
            channelId: thread.id,
          }),
      );
      const room = readMatrixRoom(state, bot);
      // A room people may join by themselves is as open as its door.
      if (
        !room?.closedHistory ||
        (room.joinRule !== "invite" && room.joinRule !== "knock")
      )
        return shared(policy, false);
      const [person, ...rest] = room.others;
      const about = room.about && { about: room.about };
      if (person && rest.length === 0)
        return { kind: "private", person, ...about };
      const strangers = (
        await Promise.all(
          room.others.map(async (userId) =>
            (await this.isTeammate(userId, bot)) ? [] : [userId],
          ),
        )
      ).flat();
      const mayBeTeam =
        room.others.length > 0 &&
        strangers.every((userId) => isDoorAccountId(userId, bot));
      const kept = mayBeTeam
        ? await this.roomOf(roomId, room.others)
        : undefined;
      const isTeam =
        mayBeTeam &&
        strangers.every((userId) => kept?.doorAccounts.includes(userId));
      const readers =
        room.about && isTeam ? await this.readersOf(room.others) : undefined;
      return {
        ...(readers && { readers }),
        ...shared(
          policy,
          isTeam,
          isTeam &&
            (!kept?.projectPickupId ||
              (room.about?.projectPickup &&
                room.about.entityType === "project" &&
                room.about.entityId === kept.projectPickupId))
            ? kept
            : undefined,
        ),
        ...about,
      };
    } catch (error) {
      this.deps.logger.debug("Could not read who is in a Matrix room", {
        error,
        channelId: thread.id,
      });
      return shared(policy, false);
    }
  }

  /** Their user ids, only when every one of them has one. */
  private async readersOf(userIds: string[]): Promise<string[] | undefined> {
    const people = await Promise.all(
      userIds.map(
        async (userId) =>
          (
            await resolveChatIdentity(
              this.deps.permissions,
              "matrix",
              userId,
              { isBot: isKnownBot({ userId, isBot: false }) },
              this.deps.identityAccess(),
            )
          ).principal?.userId,
      ),
    );
    const known = people.flatMap((id) => (id ? [id] : []));
    return known.length > 0 && known.length === people.length
      ? known
      : undefined;
  }

  /** Without an answer the room keeps to what the team may see. */
  private async roomOf(
    roomId: string,
    present: string[],
  ): Promise<KeptRoom | undefined> {
    try {
      return await this.deps.roomOf(roomId, present);
    } catch (error) {
      this.deps.logger.debug("Could not read whose room this is", { error });
      return undefined;
    }
  }

  /**
   * Whether a Matrix user may see what the team shares. The permission rules speak
   * for people on the bot's own server only: someone from another server, and
   * another brain, is unknown until linked to a person here.
   */
  async isTeammate(userId: string, bot: string): Promise<boolean> {
    const identity = await resolveChatIdentity(
      this.deps.permissions,
      "matrix",
      userId,
      // No channel: what a configured space grants whoever speaks in it does
      // not say who they are.
      { isBot: isKnownBot({ userId, isBot: false }) },
      this.deps.identityAccess(),
    );
    if (
      !identity.principal &&
      (isBrainBotUserId(userId) || serverOf(userId) !== serverOf(bot))
    )
      return false;
    return identity.permissionLevel !== "public";
  }
}

function shared(
  policy: PlacePolicy | undefined,
  team: boolean,
  room?: KeptRoom,
): Place {
  const groupId = room?.groupId;
  return {
    kind: "shared",
    audience: {
      permissionLevel: team ? "trusted" : "public",
      directMessages: policy?.allowDMs ?? false,
      ...(groupId && { groupId }),
    },
    ...(room?.kept && { kept: true }),
    ...(room?.kept &&
      room.projectPickupId && { projectPickupId: room.projectPickupId }),
  };
}

/** Whether it could be one: the brain that has the room says if it is. */
function isDoorAccountId(userId: string, bot: string): boolean {
  return isDoorAccount(userId) && serverOf(userId) === serverOf(bot);
}

function serverOf(userId: string): string {
  return userId.slice(userId.indexOf(":") + 1);
}

/** What an answer to `userId` there must keep to; undefined in private. */
export function audienceFor(
  place: Place,
  userId: string,
): ChatAudience | undefined {
  if (place.kind === "shared") return place.audience;
  // Someone who is not in the private room they asked from: nothing is known.
  return place.person === undefined || place.person === userId
    ? undefined
    : { permissionLevel: "public", directMessages: false };
}

/** What a turn there is told of who reads the answer to `userId`. */
export function readersFor(
  place: Place,
  userId: string,
): Pick<ChatContext, "audience" | "onlyAskerReads"> {
  const audience = audienceFor(place, userId);
  if (audience) return { audience };
  return place.kind === "private" ? { onlyAskerReads: true } : {};
}

/** The lower of the asker's level and the place's: what is shown there. */
export function contentLevel(place: Place, asker: Asker): UserPermissionLevel {
  const audience = audienceFor(place, asker.userId);
  return asker.permissionLevel === "public" || !audience
    ? asker.permissionLevel
    : audience.permissionLevel;
}

/** Whether what was written for a place as it was may still be shown there. */
export function stillFits(now: Place, then: Place): boolean {
  if (then.kind === "private")
    return now.kind === "private" && now.person === then.person;
  if (then.audience.permissionLevel === "public") return true;
  return (
    now.kind === "shared" &&
    now.audience.permissionLevel === "trusted" &&
    // What a group read along with is for that group alone.
    (then.audience.groupId === undefined ||
      now.audience.groupId === then.audience.groupId)
  );
}
