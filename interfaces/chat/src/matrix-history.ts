import { z } from "@brains/utils/zod";
import { matrixStateSchema, type MatrixState } from "./matrix-room";

const HISTORY = "m.room.history_visibility";

/** What limiting history takes of the bot's running Matrix client. */
export interface MatrixHistoryClient {
  getJoinedRooms(): Promise<{ joined_rooms: string[] }>;
  roomState(roomId: string): Promise<unknown>;
  sendStateEvent(
    roomId: string,
    type: typeof HISTORY,
    content: { history_visibility: "invited" },
    stateKey: string,
  ): Promise<unknown>;
}

/**
 * Let people invited to a room later read only what comes after, where the
 * bot has the power to say so. Under `shared`, which is also what a room
 * without the setting has, the app of whoever invites them may hand on the
 * keys to everything said before; under `invited` no app does.
 *
 * A room anyone may join, or read without joining, is left as it is: the
 * brain shows only what is public there.
 */
export async function limitRoomHistory(
  client: Pick<MatrixHistoryClient, "roomState" | "sendStateEvent">,
  roomId: string,
  bot: string,
  /** The room's state, when it was just read. */
  read?: unknown,
): Promise<void> {
  const state = matrixStateSchema.parse(
    read ?? (await client.roomState(roomId)),
  );
  const setting = contentOf(state, HISTORY)?.["history_visibility"];
  const joinRule = contentOf(state, "m.room.join_rules")?.["join_rule"];
  if (setting !== undefined && setting !== "shared") return;
  if (joinRule !== "invite" && joinRule !== "knock") return;
  if (!mayChangeHistory(state, bot)) return;
  await client.sendStateEvent(
    roomId,
    HISTORY,
    { history_visibility: "invited" },
    "",
  );
}

/** Do so in every room the bot is in: those from before it did this too. */
export async function limitEveryRoomHistory(
  client: MatrixHistoryClient,
  bot: string,
  failed: (error: unknown, roomId: string) => void,
): Promise<void> {
  const { joined_rooms: rooms } = await client.getJoinedRooms();
  for (const roomId of rooms) {
    await limitRoomHistory(client, roomId, bot).catch((error: unknown) =>
      failed(error, roomId),
    );
  }
}

function contentOf(
  state: MatrixState,
  type: string,
): Record<string, unknown> | undefined {
  return state.find((event) => event.type === type && event.state_key === "")
    ?.content;
}

const createSchema = z.object({
  room_version: z.string().default("1"),
  additional_creators: z.array(z.string()).default([]),
});

const powerSchema = z.object({
  users: z.record(z.string(), z.number()).default({}),
  users_default: z.number().default(0),
  events: z.record(z.string(), z.number()).default({}),
  state_default: z.number().default(50),
});

/** Whether the room's power levels let the bot change who reads its history. */
function mayChangeHistory(state: MatrixState, bot: string): boolean {
  const create = state.find((event) => event.type === "m.room.create");
  const created = createSchema.safeParse(create?.content);
  // From room version 12 its creators may do everything, and are not listed.
  if (
    created.success &&
    Number(created.data.room_version) >= 12 &&
    (create?.sender === bot || created.data.additional_creators.includes(bot))
  )
    return true;
  const power = powerSchema.safeParse(contentOf(state, "m.room.power_levels"));
  if (!power.success) return false;
  const { users, users_default, events, state_default } = power.data;
  return (users[bot] ?? users_default) >= (events[HISTORY] ?? state_default);
}
