/**
 * Reacts through one patched Matrix adapter and takes the reaction back
 * through another, as after a restart, outside the chat test harness, which
 * replaces the adapter with a mock. Prints what the homeserver was asked.
 */
import { createMatrixAdapter } from "@beeper/chat-adapter-matrix";
import { createWaitingMessageActions } from "../../src/waiting-message-actions";

const asked: unknown[] = [];
const client = {
  sendEvent: async (
    room: string,
    _thread: string | null,
    type: string,
  ): Promise<{ event_id: string }> => {
    asked.push(["send", room, type]);
    return { event_id: "$reaction" };
  },
  redactEvent: async (room: string, eventId: string): Promise<void> => {
    asked.push(["redact", room, eventId]);
  },
};

function start(): ReturnType<typeof createWaitingMessageActions> {
  const adapter = createMatrixAdapter({
    baseURL: "http://homeserver.test",
    auth: {
      type: "password",
      username: "_brain",
      password: "secret",
      userID: "@_brain:brain.test",
    },
  });
  // What initialize leaves behind, without its login and sync.
  Reflect.set(adapter, "client", client);
  return createWaitingMessageActions({
    adapter: () => adapter,
    thread: () => ({ post: (): Promise<void> => Promise.resolve() }),
    discordBotToken: undefined,
    fetchFn: fetch,
    wait: () => Promise.resolve(),
  });
}

const message = {
  owner: "one",
  threadId: `matrix:${encodeURIComponent("!room:brain.test")}`,
  messageId: "$message",
  excerpt: "",
};
const reactionId = await start().addReaction(message);
await start().removeReaction({ ...message, reactionId });
console.log(JSON.stringify(asked));
process.exit(0);
