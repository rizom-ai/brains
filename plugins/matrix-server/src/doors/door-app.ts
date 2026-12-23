import {
  doorChannelsContract,
  doorDeleteContract,
  doorEditContract,
  doorFileContract,
  doorFindContract,
  doorOpenContract,
  doorReadContract,
  doorWriteContract,
  type DoorAnswer,
  type DoorChannel,
  type DoorMessage,
  type DoorOpenAnswer,
  type DoorPlace,
  type DoorReadRequest,
  type DoorWords,
  type RoomFile,
} from "@brains/contracts";
import type { BusResult } from "@brains/sdk/services";
import type { ServiceRuntime } from "@brains/sdk/internal/service-runtime";

/** The channel is no longer the team's, or the bot is not in it. */
export class DoorClosedError extends Error {
  constructor() {
    super("The channel is closed to this brain");
  }
}

/** The other chat app. Each call on a closed channel throws. */
export interface DoorApp {
  channels(): Promise<DoorChannel[]>;
  open(place: DoorPlace): Promise<DoorOpenAnswer>;
  read(input: DoorReadRequest): Promise<DoorMessage[]>;
  find(
    input: DoorPlace & { messageId: string },
  ): Promise<DoorMessage | undefined>;
  file(
    input: DoorPlace & { messageId: string; fileId: string },
  ): Promise<RoomFile | undefined>;
  write(
    input: DoorPlace & DoorWords & { file?: RoomFile | undefined },
  ): Promise<string[]>;
  edit(
    input: DoorPlace & DoorWords & { messageIds: string[] },
  ): Promise<string[]>;
  delete(
    input: DoorPlace & { as?: string | undefined; messageIds: string[] },
  ): Promise<void>;
}

type Messaging = Pick<ServiceRuntime["messaging"], "request">;
function answered<T>(outcome: BusResult<T>): T {
  if (outcome.status === "answered") return outcome.data;
  throw new Error(
    outcome.status === "failed"
      ? outcome.error.message
      : "The brain has no bot in that chat app",
  );
}
function entered<T>(outcome: BusResult<DoorAnswer<T>>): T {
  const answer = answered(outcome);
  if (answer.status === "closed") throw new DoorClosedError();
  return answer;
}

/**
 * The bot may have a name of its own there. Whoever calls it means the brain,
 * which would take another name for somebody else's.
 */
export function asSaidHere(
  message: DoorMessage,
  brainName: string,
): DoorMessage {
  const bot = message.mentions.find(({ isBrain }) => isBrain);
  return bot
    ? {
        ...message,
        text: message.text.replaceAll(`@${bot.name}`, () => `@${brainName}`),
      }
    : message;
}

/** The chat app as whoever has the bot in it answers for it. */
export function doorApp(
  messaging: Messaging,
  brainName: () => string,
): DoorApp {
  return {
    channels: async (): Promise<DoorChannel[]> => {
      const outcome = await messaging.request(doorChannelsContract, {});
      // A brain without such a bot has no channels.
      return outcome.status === "unavailable" ? [] : answered(outcome).channels;
    },
    open: async (input) =>
      answered(await messaging.request(doorOpenContract, input)),
    read: async (input) =>
      entered(await messaging.request(doorReadContract, input)).messages.map(
        (message) => asSaidHere(message, brainName()),
      ),
    find: async (input): Promise<DoorMessage | undefined> => {
      const { message } = entered(
        await messaging.request(doorFindContract, input),
      );
      return message && asSaidHere(message, brainName());
    },
    file: async (input) =>
      entered(await messaging.request(doorFileContract, input)).file,
    write: async (input) =>
      entered(await messaging.request(doorWriteContract, input)).messageIds,
    edit: async (input) =>
      entered(await messaging.request(doorEditContract, input)).messageIds,
    delete: async (input) =>
      void entered(await messaging.request(doorDeleteContract, input)),
  };
}
