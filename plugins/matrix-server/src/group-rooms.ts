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
  "request" | "botUserId" | "serverName" | "failed" | "isDoor" | "refusals"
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
 * leaves it to the people in it. Returns the rooms that are a group's now,
 * each with its group.
 */
export async function keepGroupRooms(
  input: GroupRoomsInput,
): Promise<ReadonlyMap<string, string>> {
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
  return new Map(
    rooms.flatMap((roomId, index): [string, string][] => {
      const group = withRoom[index];
      return roomId && group ? [[roomId, group.id]] : [];
    }),
  );
}

/** Whether these are all accounts of the group's active members. */
export function allInGroup(
  group: PeopleGroup,
  people: GroupMember[],
  present: string[],
): boolean {
  const members = new Set(group.memberPersonIds);
  const accounts = new Set(
    people
      .filter(({ active, personId }) => active && members.has(personId))
      .flatMap((person) => person.accounts),
  );
  return present.length > 0 && present.every((id) => accounts.has(id));
}
