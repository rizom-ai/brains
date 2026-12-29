import { z } from "@brains/utils/zod";
import type { Room, RoomPerson } from "@brains/contracts";
import type { AccountRoom, AccountRoomMember } from "./account-rooms";

/** Listing a direct chat can include an invite or a former member. Neither authorizes a delivery. */
export function directAudience(
  present: AccountRoomMember[],
  accounts: readonly string[],
  other: RoomPerson | undefined,
  excluded: (id: string) => boolean,
): Pick<Room, "directRecipient"> {
  return other &&
    !other.is &&
    present.length === 2 &&
    present.every((m) => !m.invited && !excluded(m.id)) &&
    present.some((m) => m.id === other.id) &&
    present.some((m) => accounts.includes(m.id))
    ? { directRecipient: other.id }
    : {};
}
export function joinedDirect(
  rooms: AccountRoom[],
  roomId: string,
  account: string,
): AccountRoom | undefined {
  return rooms.find(
    (r) =>
      r.id === roomId &&
      r.joined &&
      r.members.some((m) => m.id === account && m.present && !m.invited),
  );
}
import type { BotSession } from "./bot-session";

/** Which rooms an account's Matrix apps show as chats with whom. */
export const directRoomsSchema: z.ZodRecord<
  z.ZodString,
  z.ZodArray<z.ZodString>
> = z.record(z.string(), z.array(z.string()));

/** Add a room to the person's direct chats, keeping the ones they have. */
export async function listAsDirect(
  request: BotSession["request"],
  personUserId: string,
  otherUserId: string,
  roomId: string,
): Promise<void> {
  const path = `/user/${encodeURIComponent(personUserId)}/account_data/m.direct`;
  const direct = directRoomsSchema.parse(
    (await request("GET", path, undefined, [404])) ?? {},
  );
  const rooms = direct[otherUserId] ?? [];
  if (rooms.includes(roomId)) return;
  await request("PUT", path, { ...direct, [otherUserId]: [...rooms, roomId] });
}
