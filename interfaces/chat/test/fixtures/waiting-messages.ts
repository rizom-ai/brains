/**
 * Runs the real Chat SDK over the brain's chat state, outside the chat test
 * harness, which replaces the SDK with a mock for the whole test process.
 * Prints the turns that ran and what the senders saw, as JSON.
 */
import { createMockShell } from "@brains/plugins/test";
import { z } from "@brains/utils/zod";
import { createMemoryState } from "@chat-adapter/state-memory";
import { Chat, Message, type Adapter, type Logger } from "chat";
import { createChatSubscriptionStateAdapter } from "../../src/subscription-state";
import {
  WaitingMessages,
  createWaitingMessageStores,
} from "../../src/waiting-messages";

const THREAD = "slack:C1:17.01";
// Well within the lock the SDK holds during a turn.
const TTL = 5_000;
const realNow = Date.now;
let offset = 0;
Date.now = (): number => realNow() + offset;

const logger: Logger = {
  child: () => logger,
  debug: () => {},
  error: () => {},
  info: () => {},
  warn: () => {},
};
const seen: string[] = [];
const note =
  (sign: string) =>
  async ({ messageId }: { messageId: string }): Promise<undefined> => {
    seen.push(`${sign}${messageId}`);
  };
const runtimeState = createMockShell().getRuntimeState();
const waiting = new WaitingMessages({
  stores: createWaitingMessageStores(runtimeState),
  instance: "one",
  actions: {
    addReaction: note("+"),
    removeReaction: note("-"),
    reply: note("!"),
  },
  bots: { slack: "slack" },
  expectsTurn: (): Promise<boolean> => Promise.resolve(true),
  now: Date.now,
  // Limits on how long a stop may take. None is reached here.
  wait: (): Promise<void> => Promise.withResolvers<void>().promise,
  every: (): (() => void) => (): void => {},
  warn: (message): void => {
    seen.push(message);
  },
});
const state = createChatSubscriptionStateAdapter(
  runtimeState,
  ["slack"],
  createMemoryState(),
  true,
  waiting,
);
const slack = {
  name: "slack",
  userName: "brain",
  initialize: (): Promise<void> => Promise.resolve(),
  channelIdFromThreadId: (): string => "slack:C1",
  isDM: (): boolean => true,
};
const app = new Chat({
  userName: "brain",
  // eslint-disable-next-line no-restricted-syntax, @typescript-eslint/consistent-type-assertions -- the parts of an adapter that routing a message reads
  adapters: { slack: slack as unknown as Adapter },
  logger,
  state,
  concurrency: {
    strategy: "queue",
    maxQueueSize: 5,
    onQueueFull: "drop-oldest",
    queueEntryTtlMs: TTL,
  },
});

const turns: string[][] = [];
let running = Promise.withResolvers<void>();
app.onDirectMessage(async (_thread, message, _channel, context) => {
  turns.push([
    ...(context?.skipped ?? []).map((skipped) => skipped.id),
    message.id,
  ]);
  if (message.text === "slow") await running.promise;
});
await app.initialize();

function receive(id: string, text = "quick", userId = "U1"): Promise<void> {
  return app.handleIncomingMessage(
    // eslint-disable-next-line no-restricted-syntax, @typescript-eslint/consistent-type-assertions -- as above
    slack as unknown as Adapter,
    THREAD,
    new Message({
      id,
      threadId: THREAD,
      text,
      formatted: { type: "root", children: [] },
      raw: {},
      author: {
        userId,
        userName: userId,
        fullName: userId,
        isBot: false,
        isMe: false,
      },
      metadata: { dateSent: new Date(), edited: false },
      attachments: [],
    }),
  );
}

// Six messages behind one turn.
const first = receive("turn-1", "slow");
await Bun.sleep(5);
await ["a", "b", "c", "d", "e", "f"].reduce(
  (previous, id) => previous.then(() => receive(id)),
  Promise.resolve(),
);
running.resolve();
await first;
await Bun.sleep(5);
const full = { turns: turns.splice(0), seen: seen.splice(0) };

// One message past its time when the turn ends, and one within it.
running = Promise.withResolvers<void>();
const second = receive("turn-2", "slow");
await Bun.sleep(5);
await receive("late");
offset = TTL + 1_000;
await receive("fresh");
running.resolve();
await second;
await Bun.sleep(5);
const expired = { turns: turns.splice(0), seen: seen.splice(0) };

// Two people behind one turn, the first with a follow-up.
running = Promise.withResolvers<void>();
const shared = receive("turn-3", "slow");
await Bun.sleep(5);
await receive("ada-1", "quick", "U-ADA");
await receive("ada-2", "quick", "U-ADA");
await receive("gil", "quick", "U-GIL");
running.resolve();
await shared;
await Bun.sleep(5);
const people = { turns: turns.splice(0), seen: seen.splice(0) };

// A message the other container of a deploy took on, and a stop with one
// message still waiting.
await runtimeState
  .scoped({
    namespace: "chat.received-messages",
    schema: z.object({ expiresAt: z.number() }),
  })
  .set("slack/elsewhere", { expiresAt: Date.now() + TTL });
await receive("elsewhere");
running = Promise.withResolvers<void>();
const third = receive("turn-4", "slow");
await Bun.sleep(5);
await receive("waiting");
const left = waiting.leave();
running.resolve();
await Promise.all([third, left]);
console.log(
  JSON.stringify({ full, expired, people, stopped: { turns, seen } }),
);
await app.shutdown();
