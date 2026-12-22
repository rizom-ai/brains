import { mock } from "bun:test";
import {
  baseMatrixConfig,
  createThread,
  type MockThread,
} from "./chat-interface-harness";

export const ROOM: string = `matrix:${encodeURIComponent("!room:brain.example.com")}`;

/** A Matrix room whose members a test changes as it goes. */
export function matrixRoom(members: string[]): {
  thread: MockThread;
  invite: (userId: string) => void;
  roomState: ReturnType<typeof mock>;
} {
  const present = new Map(members.map((id) => [id, "join"]));
  present.set(baseMatrixConfig.userId, "join");
  const roomState = mock(async (_roomId: string) => [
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
    ...[...present].map(([id, membership]) => ({
      type: "m.room.member",
      state_key: id,
      content: { membership },
    })),
  ]);
  return {
    thread: createThread({
      id: ROOM,
      channelId: ROOM,
      adapter: Object.assign(
        { name: "matrix" },
        { getClient: () => ({ roomState }) },
      ),
    }),
    invite: (userId): void => void present.set(userId, "invite"),
    roomState,
  };
}
