import { mock, type Mock } from "bun:test";
import { ROOM_ENTRY_STATE, type RoomEntry } from "@brains/contracts";
import type { MatrixRoomClient } from "../../src/matrix-client";
import {
  baseMatrixConfig,
  createThread,
  type MockThread,
} from "./chat-interface-harness";

const ROOM_ID = "!room:brain.example.com";
export const ROOM: string = `matrix:${encodeURIComponent(ROOM_ID)}`;

/** A Matrix room whose members a test changes as it goes. */
export function matrixRoom(
  members: string[],
  options: { botPower?: number; about?: RoomEntry } = {},
): {
  thread: MockThread;
  invite: (userId: string) => void;
  client: MatrixRoomClient;
  roomState: Mock<MatrixRoomClient["roomState"]>;
  sendStateEvent: Mock<MatrixRoomClient["sendStateEvent"]>;
  sendTyping: Mock<MatrixRoomClient["sendTyping"]>;
} {
  const present = new Map(members.map((id) => [id, "join"]));
  present.set(baseMatrixConfig.userId, "join");
  const roomState = mock(async (_roomId: string): Promise<unknown> => [
    {
      type: "m.room.join_rules",
      state_key: "",
      content: { join_rule: "invite" },
    },
    {
      type: "m.room.history_visibility",
      state_key: "",
      content: { history_visibility: "shared" },
    },
    {
      type: "m.room.power_levels",
      state_key: "",
      content: { users: { [baseMatrixConfig.userId]: options.botPower ?? 0 } },
    },
    ...(options.about
      ? [{ type: ROOM_ENTRY_STATE, state_key: "", content: options.about }]
      : []),
    ...[...present].map(([id, membership]) => ({
      type: "m.room.member",
      state_key: id,
      content: { membership },
    })),
  ]);
  const sendStateEvent = mock<MatrixRoomClient["sendStateEvent"]>(
    async () => ({}),
  );
  const sendTyping = mock<MatrixRoomClient["sendTyping"]>(async () => ({}));
  const client: MatrixRoomClient = {
    getJoinedRooms: async () => ({ joined_rooms: [ROOM_ID] }),
    roomState,
    sendStateEvent,
    sendTyping,
  };
  return {
    thread: createThread({
      id: ROOM,
      channelId: ROOM,
      adapter: Object.assign({ name: "matrix" }, { getClient: () => client }),
    }),
    invite: (userId): void => void present.set(userId, "invite"),
    client,
    roomState,
    sendStateEvent,
    sendTyping,
  };
}
