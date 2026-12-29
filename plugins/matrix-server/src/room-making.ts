import { ROOM_ENTRY_STATE, type RoomEntry } from "@brains/contracts";
import { z } from "@brains/utils/zod";
import type { BotSession } from "./bot-session";
import { CLOSED_ROOM_STATE } from "./closed-room";
import { listAsDirect } from "./direct-chats";

/** A person's account here, with which the brain acts for them. */
export interface ActingAccount {
  matrixUserId: string;
  request: BotSession["request"];
}

/** Someone to bring into a room. */
export interface Newcomer {
  /** All their Matrix ids, of which the first is here. */
  accounts: string[];
  /** Absent where the brain cannot act for them: they accept by themselves. */
  account?: ActingAccount | undefined;
}

const madeSchema = z.object({ room_id: z.string().min(1) });
const roomPath = (roomId: string): string =>
  `/rooms/${encodeURIComponent(roomId)}`;

/** Make a room as the person who opens it. */
export async function makeNamedRoom(input: {
  by: ActingAccount;
  name: string;
  people: Newcomer[];
  /** The brain's own account, where the brain is in it. */
  brain?: string | undefined;
  /** The entry it is about. */
  about?: RoomEntry | undefined;
  failed: (error: unknown) => void;
}): Promise<string> {
  const { by, name, people, brain, about } = input;
  const { room_id: roomId } = madeSchema.parse(
    await by.request("POST", "/createRoom", {
      name,
      preset: "private_chat",
      invite: [
        ...(brain ? [brain] : []),
        ...people.flatMap(({ accounts }) => accounts),
      ],
      // Anyone in the room may bring someone in.
      power_level_content_override: { invite: 0 },
      initial_state: [
        ...CLOSED_ROOM_STATE,
        ...(about
          ? [{ type: ROOM_ENTRY_STATE, state_key: "", content: about }]
          : []),
      ],
    }),
  );
  await joinAll({ ...input, roomId, people });
  return roomId;
}

/** Make the chat of two people, listed as one in their other Matrix apps. */
export async function makeDirectChat(input: {
  by: ActingAccount;
  person: Newcomer;
  failed: (error: unknown) => void;
}): Promise<string> {
  const { by, person, failed } = input;
  const { room_id: roomId } = madeSchema.parse(
    await by.request("POST", "/createRoom", {
      is_direct: true,
      preset: "trusted_private_chat",
      invite: person.accounts,
      initial_state: CLOSED_ROOM_STATE,
    }),
  );
  await joinAll({ roomId, people: [person], failed });
  const [other] = person.accounts;
  await Promise.all([
    other && listAsDirect(by.request, by.matrixUserId, other, roomId),
    person.account &&
      listAsDirect(
        person.account.request,
        person.account.matrixUserId,
        by.matrixUserId,
        roomId,
      ),
  ]).catch(failed);
  return roomId;
}

/** Invite those who are not in the room, and join for them. */
export async function bringInto(input: {
  by: ActingAccount;
  roomId: string;
  people: Newcomer[];
  /** The accounts in it or invited already. */
  present: ReadonlySet<string>;
  failed: (error: unknown) => void;
}): Promise<void> {
  const { by, roomId, present, failed } = input;
  const invite = async (id: string): Promise<void> => {
    if (present.has(id)) return;
    await by.request("POST", `${roomPath(roomId)}/invite`, { user_id: id });
  };
  await Promise.all(
    input.people.map(async ({ accounts: [here, ...linked] }) => {
      if (here) await invite(here);
      // An account elsewhere may be out of reach; they are in without it.
      await Promise.all(linked.map((id) => invite(id).catch(failed)));
    }),
  );
  await joinAll(input);
}

/**
 * They read the room from the invitation on either way. Where joining does not
 * work out, it is tried again when they next look at their rooms.
 */
async function joinAll({
  roomId,
  people,
  failed,
}: {
  roomId: string;
  people: Newcomer[];
  failed: (error: unknown) => void;
}): Promise<void> {
  await Promise.all(
    people.map(async ({ account }) => {
      if (account) await joinRoom(account, roomId).catch(failed);
    }),
  );
}

export async function joinRoom(
  account: ActingAccount,
  roomId: string,
  /** A server that is in the room, where this one may not be. */
  via?: string,
): Promise<void> {
  // Its older and its newer name.
  const query = via ? `?${new URLSearchParams({ via, server_name: via })}` : "";
  const path = `/join/${encodeURIComponent(roomId)}${query}`;
  await account.request("POST", path, {});
}

export async function leaveRoom(
  account: ActingAccount,
  roomId: string,
): Promise<void> {
  await account.request("POST", `${roomPath(roomId)}/leave`, {});
}
