import {
  doorChannelsContract,
  doorDeleteContract,
  doorEditContract,
  doorFileContract,
  doorFindContract,
  doorNewsContract,
  doorOpenContract,
  doorReadContract,
  doorWriteContract,
} from "@brains/contracts";
import type { InterfaceRuntime } from "@brains/sdk/internal/interface-runtime";
import type { DiscordDoor } from "./discord-door";
import type { TellDoor } from "./door-discord-adapter";

/** Read and write Discord for whoever carries the rooms. */
export function answerDoors(
  runtime: Pick<InterfaceRuntime, "answer">,
  door: DiscordDoor,
): void {
  runtime.answer(doorChannelsContract, async () => ({
    channels: await door.channels(),
  }));
  runtime.answer(doorOpenContract, ({ request }) => door.open(request));
  runtime.answer(doorReadContract, ({ request }) => door.read(request));
  runtime.answer(doorFindContract, ({ request }) => door.find(request));
  runtime.answer(doorFileContract, ({ request }) => door.file(request));
  runtime.answer(doorWriteContract, ({ request }) => door.write(request));
  runtime.answer(doorEditContract, ({ request }) => door.edit(request));
  runtime.answer(doorDeleteContract, ({ request }) => door.delete(request));
}

export function tellDoorOf(
  runtime: Pick<InterfaceRuntime, "request" | "logger">,
): TellDoor {
  return async (channelId, changed) => {
    const answer = await runtime.request(doorNewsContract, {
      platform: "discord",
      channelId,
      ...(changed && { changed }),
    });
    if (answer.status === "failed")
      runtime.logger.warn(
        "Could not ask whether a Discord channel is a room's",
        {
          channelId,
          error: answer.error,
        },
      );
    return answer.status === "answered" && answer.data.connected;
  };
}
