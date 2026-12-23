import type { PeopleGroup } from "@brains/contracts";
import { z } from "@brains/utils/zod";
import {
  keepRoom,
  letRoomGo,
  type KeepRoomInput,
  type TeamMember,
} from "./kept-room";

export interface GroupMember extends TeamMember {
  personId: string;
}

/** The room a group has, remembered to let it go when the group no longer has one. */
export const groupRoomSchema: z.ZodObject<{ roomId: z.ZodString }> = z.object({
  roomId: z.string().min(1),
});
type GroupRoom = z.output<typeof groupRoomSchema>;

export interface GroupRoomsInput extends Pick<
  KeepRoomInput,
  "request" | "botUserId" | "serverName" | "failed"
> {
  groups: PeopleGroup[];
  people: GroupMember[];
  /** By group. */
  kept: {
    list(): Promise<{ key: string; value: GroupRoom }[]>;
    set(groupId: string, room: GroupRoom): Promise<void>;
    delete(groupId: string): Promise<unknown>;
  };
  /** Whether this brain is the one to make the room at this address. */
  mayMake(alias: string): Promise<boolean>;
}

/**
 * Keep a room for every group that has one, with the group's active Trusted
 * and Admin members in it. A group that lets its room go, or is deleted,
 * leaves it to the people in it. Returns the rooms that are a group's now.
 */
export async function keepGroupRooms(
  input: GroupRoomsInput,
): Promise<ReadonlySet<string>> {
  const { groups, people, kept, failed, mayMake, ...bot } = input;
  const before = new Map(
    (await kept.list()).map(({ key, value }) => [key, value.roomId]),
  );
  const withRoom = groups.filter(({ hasRoom }) => hasRoom);
  const tend = async (group: PeopleGroup): Promise<string | undefined> => {
    // Its id, since a group can be renamed.
    const alias = `group-${group.id}`;
    const members = new Set(group.memberPersonIds);
    const room = await keepRoom({
      ...bot,
      room: { alias, name: group.name },
      people: people.map((person) => ({
        ...person,
        active: person.active && members.has(person.personId),
      })),
      mayMake: () => mayMake(alias),
      failed,
    });
    if (room && before.get(group.id) !== room.roomId)
      await kept.set(group.id, { roomId: room.roomId });
    return room?.roomId;
  };
  const release = async (groupId: string, roomId: string): Promise<void> => {
    await letRoomGo(bot.request, roomId);
    await kept.delete(groupId);
  };
  const [rooms] = await Promise.all([
    Promise.all(
      withRoom.map((group) =>
        tend(group).catch((error: unknown) => {
          failed(error);
          // Out of reach for now, and still the group's.
          return before.get(group.id);
        }),
      ),
    ),
    ...[...before]
      .filter(([groupId]) => !withRoom.some(({ id }) => id === groupId))
      .map(([groupId, roomId]) => release(groupId, roomId).catch(failed)),
  ]);
  return new Set(rooms.flatMap((roomId) => roomId ?? []));
}
