/**
 * Asks the patched Matrix adapter which rooms are direct chats, and lets it
 * accept an invitation, outside the chat test harness, which replaces the
 * adapter with a mock. Prints both answers as JSON.
 */
import { createMatrixAdapter } from "@beeper/chat-adapter-matrix";
import { isChatOfTwo } from "../../src/matrix-room";

const BOT = "@_brain:brain.test";
const members: Record<string, [string, string][]> = {
  "!two:brain.test": [
    [BOT, "join"],
    ["@ada:brain.test", "join"],
    ["@gone:brain.test", "leave"],
  ],
  "!three:brain.test": [
    [BOT, "join"],
    ["@ada:brain.test", "join"],
    ["@tessa:brain.test", "invite"],
  ],
};
const direct = Object.keys(members);
const events: string[] = [];
const client = {
  getRoom: (id: string): unknown => {
    const present = members[id]?.filter(([, state]) => state !== "leave");
    return present
      ? {
          getInvitedAndJoinedMemberCount: () => present.length,
          getMembers: () =>
            (members[id] ?? []).map(([userId, membership]) => ({
              userId,
              membership,
            })),
        }
      : null;
  },
  // Every room is bookmarked as a direct chat, which decides nothing.
  getAccountData: (): unknown => ({
    getContent: (): unknown => ({ "@ada:brain.test": direct }),
  }),
  joinRoom: async (id: string): Promise<void> => {
    events.push(`join ${id}`);
  },
};
const adapter = createMatrixAdapter({
  baseURL: "http://homeserver.test",
  auth: { type: "password", username: "_brain", password: "p", userID: BOT },
  isDirect: (room) => isChatOfTwo({ ...room, bot: BOT }),
  inviteAutoJoin: {
    accept: async () => true,
    joined: async (id) => {
      events.push(`joined ${id}`);
    },
  },
});
// What initialize leaves behind, without its login and sync.
Reflect.set(adapter, "client", client);
Reflect.set(adapter, "userID", BOT);
await Reflect.apply(Reflect.get(adapter, "maybeAutoJoinInvite"), adapter, [
  {
    getType: (): string => "m.room.member",
    getContent: (): unknown => ({ membership: "invite" }),
    getStateKey: (): string => BOT,
    getSender: (): string => "@ada:brain.test",
  },
  "!new:brain.test",
]);
const isDM = (id: string): boolean =>
  Reflect.apply(Reflect.get(adapter, "isDM"), adapter, [
    `matrix:${encodeURIComponent(id)}`,
  ]);
console.log(
  JSON.stringify({
    direct: [...direct, "!unknown:brain.test"].map(isDM),
    events,
  }),
);
process.exit(0);
