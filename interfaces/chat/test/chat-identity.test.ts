import { describe, it, expect, mock, type Mock } from "bun:test";
import type { DoorSpeaker } from "@brains/contracts";
import type {
  ChannelIdentityAccess,
  UserPermissionLevel,
} from "@brains/plugins";
import { resolveSpeaker } from "../src/chat-identity";

let resolveIdentityAccess:
  Mock<ChannelIdentityAccess["resolveIdentityAccess"]> | undefined;

function identityAccess(): ChannelIdentityAccess | undefined {
  return resolveIdentityAccess ? { resolveIdentityAccess } : undefined;
}

describe("who speaks through a connected channel", () => {
  const INES = "@_door_discord_77:brain";
  const speak = (
    userId: string,
    speaker?: DoorSpeaker,
  ): ReturnType<typeof resolveSpeaker> =>
    resolveSpeaker(
      {
        permissions: {
          getUserLevel: (type, id, context): UserPermissionLevel =>
            type === "matrix" ||
            (type === "discord" && id === "77" && context?.channelId === "1001")
              ? "trusted"
              : "public",
          isAnchor: (): boolean => false,
        },
        identityAccess: identityAccess(),
        doorSpeaker: async (): Promise<DoorSpeaker | undefined> => speaker,
      },
      "matrix",
      userId,
      { channelId: "!room:brain" },
    );
  const from = (channelId: string): DoorSpeaker => ({
    platform: "discord",
    channelId,
    person: "77",
  });

  it("may do what they may do in that channel", async () => {
    resolveIdentityAccess = undefined;
    expect((await speak(INES, from("1001"))).permissionLevel).toBe("trusted");
    expect((await speak(INES, from("1002"))).permissionLevel).toBe("public");
  });

  it("may do nothing when their account speaks for nobody, whatever Matrix users may", async () => {
    resolveIdentityAccess = undefined;
    expect((await speak(INES)).permissionLevel).toBe("public");
    expect((await speak("@bob:brain")).permissionLevel).toBe("trusted");
  });

  it("stays without rights when their access was taken away", async () => {
    resolveIdentityAccess = mock(async () => ({ state: "denied" as const }));
    expect((await speak(INES, from("1001"))).permissionLevel).toBe("public");
    expect(resolveIdentityAccess).toHaveBeenCalledWith({
      type: "discord",
      subject: "77",
    });
  });
});
