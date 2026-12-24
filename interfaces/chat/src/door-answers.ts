import {
  DOOR_PLATFORM_NAMES,
  doorChannelsContract,
  doorDeleteContract,
  doorEditContract,
  doorFileContract,
  doorFindContract,
  doorNewsContract,
  doorOpenContract,
  doorReadContract,
  doorWriteContract,
  type DoorPlatform,
} from "@brains/contracts";
import type { InterfaceRuntime } from "@brains/sdk/internal/interface-runtime";
import type { ChannelDoor } from "./channel-door";

/** Tells of something in a channel; whether that channel is a room's. */
export type TellDoor = (
  channelId: string,
  changed?: string[],
) => Promise<boolean>;

/** Read and write each chat app for whoever carries the rooms. */
export function answerDoors(
  runtime: Pick<InterfaceRuntime, "answer">,
  doors: Partial<Record<DoorPlatform, ChannelDoor>>,
): void {
  // A brain without this app cannot be in its channel any more.
  const to = async <T>(
    { platform }: { platform: DoorPlatform },
    ask: (door: ChannelDoor) => Promise<T>,
  ): Promise<T | { status: "closed" }> => {
    const door = doors[platform];
    return door ? ask(door) : { status: "closed" };
  };
  runtime.answer(doorChannelsContract, async () => ({
    channels: (
      await Promise.all(Object.values(doors).map((door) => door.channels()))
    ).flat(),
  }));
  runtime.answer(doorOpenContract, ({ request }) =>
    to(request, (door) => door.open(request)),
  );
  runtime.answer(doorReadContract, ({ request }) =>
    to(request, (door) => door.read(request)),
  );
  runtime.answer(doorFindContract, ({ request }) =>
    to(request, (door) => door.find(request)),
  );
  runtime.answer(doorFileContract, ({ request }) =>
    to(request, (door) => door.file(request)),
  );
  runtime.answer(doorWriteContract, ({ request }) =>
    to(request, (door) => door.write(request)),
  );
  runtime.answer(doorEditContract, ({ request }) =>
    to(request, (door) => door.edit(request)),
  );
  runtime.answer(doorDeleteContract, ({ request }) =>
    to(request, (door) => door.delete(request)),
  );
}

export function tellDoorOf(
  runtime: Pick<InterfaceRuntime, "request" | "logger">,
  platform: DoorPlatform,
): TellDoor {
  return async (channelId, changed) => {
    const answer = await runtime.request(doorNewsContract, {
      platform,
      channelId,
      ...(changed && { changed }),
    });
    if (answer.status === "failed")
      runtime.logger.warn(
        `Could not ask whether a ${DOOR_PLATFORM_NAMES[platform]} channel is a room's`,
        { channelId, error: answer.error },
      );
    return answer.status === "answered" && answer.data.connected;
  };
}
