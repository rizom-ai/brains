import { describe, expect, it } from "bun:test";
import { isCrowd, isForTwo, matrixInviteDecision } from "../src/matrix-invites";

const member = (id: string, membership: string): object => ({
  type: "m.room.member",
  state_key: id,
  content: { membership },
});

const trust = {
  getA2APeerTrust: async (
    domain: string,
  ): Promise<{ grantedLevel: "trusted" | "public" } | undefined> =>
    domain === "host.example" ? { grantedLevel: "trusted" } : undefined,
};

function decide(
  invite: { inviter: string | undefined; isDirect: boolean },
  options: { allowDMs?: boolean; withAuth?: boolean } = {},
): Promise<boolean> {
  return matrixInviteDecision({
    allowDMs: options.allowDMs ?? true,
    peerTrust: () => (options.withAuth === false ? undefined : trust),
    isTeammate: async (userId) => userId === "@mira:brain.example",
  })({ roomID: "!r:host.example", ...invite });
}

describe("a room said to be for two", () => {
  it("is one of two people, or two brains, and no more", async () => {
    const invite = { roomID: "!r", isDirect: true, inviter: "@a:x" };
    expect(isForTwo(invite)).toBe(true);
    expect(isForTwo({ ...invite, isDirect: false })).toBe(false);
    expect(isForTwo({ ...invite, isDirect: false, inviter: "@_brain:x" })).toBe(
      true,
    );
    const crowd = (...members: object[]): Promise<boolean> =>
      isCrowd({ roomState: async () => members }, "!r");
    const two = [member("@a:x", "join"), member("@_brain:y", "join")];
    expect(await crowd(...two, member("@gone:x", "leave"))).toBe(false);
    expect(await crowd(...two, member("@b:x", "invite"))).toBe(true);
  });
});

describe("which Matrix invites the bot accepts", () => {
  it("accepts a direct invite from anyone while DMs are allowed", async () => {
    expect(
      await decide({ inviter: "@alice:other.example", isDirect: true }),
    ).toBe(true);
    expect(
      await decide(
        { inviter: "@alice:other.example", isDirect: true },
        { allowDMs: false },
      ),
    ).toBe(false);
  });

  it("accepts a room invite from a trusted peer's bot", async () => {
    expect(
      await decide({ inviter: "@_brain:host.example", isDirect: false }),
    ).toBe(true);
  });

  it("accepts a room invite from a teammate, whether or not DMs are allowed", async () => {
    expect(
      await decide(
        { inviter: "@mira:brain.example", isDirect: false },
        { allowDMs: false },
      ),
    ).toBe(true);
  });

  it("declines a room invite from a person on a trusted peer's server", async () => {
    expect(
      await decide({ inviter: "@alice:host.example", isDirect: false }),
    ).toBe(false);
  });

  it("leaves a trusted peer's room to an admin, also when a teammate there asks", async () => {
    const decision = matrixInviteDecision({
      allowDMs: true,
      peerTrust: () => trust,
      isTeammate: async () => true,
    });
    const invite = { roomID: "!r:host.example", isDirect: false };
    expect(await decision({ ...invite, inviter: "@mira:host.example" })).toBe(
      false,
    );
    expect(await decision({ ...invite, inviter: "@mira:other.example" })).toBe(
      true,
    );
  });

  it("declines a room invite from a bot on an untrusted server", async () => {
    expect(
      await decide({ inviter: "@_brain:stranger.example", isDirect: false }),
    ).toBe(false);
  });

  it("declines room invites when the brain runs no auth to ask", async () => {
    expect(
      await decide(
        { inviter: "@_brain:host.example", isDirect: false },
        { withAuth: false },
      ),
    ).toBe(false);
  });

  it("declines an invite with no inviter", async () => {
    expect(await decide({ inviter: undefined, isDirect: false })).toBe(false);
  });
});
