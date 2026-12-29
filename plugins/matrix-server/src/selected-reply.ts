import type { SelectedReplyRequest } from "@brains/contracts";
import type { DeviceProcess } from "./devices/device-client";
import type { TeamPerson } from "./team-person";
import { joinedDirect } from "./direct-chats";
import { messagesOf } from "./room-messages";
import type { AccountRoom } from "./account-rooms";
interface TeamRoomsDeps {
  people(): TeamPerson[];
  accountRooms(userId: string): Promise<AccountRoom[]>;
  devices: Pick<DeviceProcess, "find">;
  isDoor(id: string): boolean;
}

export async function direct(
  deps: TeamRoomsDeps,
  userId: string,
  roomId: string,
  matrixUserId: string,
  recipient: string,
  other: (room: AccountRoom) => string | undefined,
): Promise<boolean> {
  const room = joinedDirect(
    await deps.accountRooms(userId),
    roomId,
    matrixUserId,
  );
  return !!room && other(room) === recipient;
}
/** Resolve a single event, not a timeline. Recheck membership after decryption. */
export async function selectedReply(
  deps: TeamRoomsDeps,
  input: SelectedReplyRequest,
  matrixUserId: string,
  other: (room: AccountRoom) => string | undefined,
): Promise<{ text: string } | null> {
  const { userId, roomId, recipient, messageId, receipt } = input;
  const allowed = (): Promise<boolean> =>
    direct(deps, userId, roomId, matrixUserId, recipient, other);
  if (!(await allowed())) return null;
  const event = await deps.devices.find({
    matrixUserId,
    roomId,
    eventId: messageId,
  });
  const [view] = messagesOf([event], deps.people(), (id) => deps.isDoor(id));
  if (
    view?.id !== messageId ||
    view.from !== recipient ||
    view.body.kind !== "text" ||
    view.via ||
    (view.replyTo ?? view.thread) !== receipt ||
    !(await allowed())
  )
    return null;
  const text = view.body.text.replace(/^(?:>.*\n)+\n?/, "").trim();
  return text && text.length <= 8000 ? { text } : null;
}
