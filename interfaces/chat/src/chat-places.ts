import { createExternalActorId, roomGroupContract } from "@brains/contracts";
import type {
  ChannelIdentityAccess,
  InterfaceRuntime,
} from "@brains/sdk/internal/interface-runtime";
import { resolveOwnIdentity } from "./chat-identity";
import type { ChatConfig } from "./config";
import type { DiscordConnection } from "./discord-connection";
import {
  PlaceLevels,
  type KeptRoom,
  type Place,
  type PlacedThread,
  type PlacePolicy,
} from "./place-level";
import { ProgressPlaces } from "./progress-place";
import type { ThreadRegistry } from "./thread-registry";

interface ChatPlacesDeps {
  runtime: Pick<
    InterfaceRuntime,
    "logger" | "permissions" | "request" | "spaces"
  >;
  config: ChatConfig;
  /** The settings with those of the delegated connections filled in. */
  effective: ChatConfig;
  discord: DiscordConnection;
  threadRegistry: ThreadRegistry;
  identityAccess: () => ChannelIdentityAccess | undefined;
}

/** Who can read along where chat writes, by each bot's settings. */
export function chatPlaces({
  runtime,
  config,
  effective,
  discord,
  threadRegistry,
  identityAccess,
}: ChatPlacesDeps): {
  places: PlaceLevels;
  placeOf: (thread: PlacedThread) => Promise<Place>;
  progressPlaces: ProgressPlaces;
} {
  const places = new PlaceLevels({
    policyOf: (thread): PlacePolicy | undefined => {
      const platform = thread.adapter.name;
      if (platform !== "discord")
        return platform === "slack" || platform === "matrix"
          ? effective.adapters[platform]
          : undefined;
      const owner = threadRegistry.ownerOf(thread.id);
      return (
        config.adapters.discord ??
        discord.forChannel(thread.id) ??
        (owner ? discord.adapter(owner) : discord.active)
      );
    },
    spaces: (): readonly string[] => runtime.spaces,
    permissions: runtime.permissions,
    identityAccess,
    roomOf: async (roomId, present): Promise<KeptRoom> => {
      const answer = await runtime.request(roomGroupContract, {
        roomId,
        present,
      });
      return answer.status === "answered"
        ? answer.data
        : { kept: false, doorAccounts: [] };
    },
    logger: runtime.logger,
  });
  const placeOf = (thread: PlacedThread): Promise<Place> => places.of(thread);
  const progressPlaces = new ProgressPlaces({
    placeOf,
    isRequester: async (person, requester): Promise<boolean> => {
      if (requester?.kind === "external")
        return (
          requester.externalActorId === createExternalActorId("matrix", person)
        );
      if (requester?.kind !== "user") return false;
      const { principal } = await resolveOwnIdentity(
        runtime.permissions,
        "matrix",
        person,
        identityAccess(),
      );
      return principal?.userId === requester.userId;
    },
  });
  return { places, placeOf, progressPlaces };
}
