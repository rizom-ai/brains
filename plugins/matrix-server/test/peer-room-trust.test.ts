import { describe, expect, it } from "bun:test";
import { PeerRoomTrust } from "../src/peer-room-trust";

const PEER = "team.rizom.ai";

interface Fixture {
  trust: PeerRoomTrust;
  /** What was done to the rooms and invitations, in order. */
  done: string[];
  warned: string[];
  trusted: Set<string>;
  /** The steps that fail while the homeserver is away. */
  failing: Set<string>;
}

function peerRoomTrust(options: { admitted?: string[] } = {}): Fixture {
  const done: string[] = [];
  const warned: string[] = [];
  const trusted = new Set<string>();
  const failing = new Set<string>();
  const step = async (name: string, domain: string): Promise<void> => {
    await Promise.resolve();
    if (failing.has(name)) throw new Error(`${name} failed: 502`);
    done.push(`${name} ${domain}`);
  };
  return {
    done,
    warned,
    trusted,
    failing,
    trust: new PeerRoomTrust({
      rooms: async () => ({
        trusted: (domain) => step("open", domain),
        revoked: (domain) => step("remove", domain),
        admitted: async (): Promise<string[]> => {
          await step("look", "");
          return options.admitted ?? [];
        },
      }),
      trusted: async () => [...trusted],
      withdraw: (domain) => step("withdraw", domain),
      logger: { warn: (message): void => void warned.push(message) },
    }),
  };
}

describe("the rooms of the peers a brain trusts", () => {
  it("opens the room of a peer it trusts, and removes one it no longer trusts", async () => {
    const { trust, done } = peerRoomTrust();

    await trust.changed(PEER, true);
    await trust.changed(PEER, false);

    expect(done).toEqual([
      `open ${PEER}`,
      `remove ${PEER}`,
      `withdraw ${PEER}`,
    ]);
  });

  it("removes a peer later when the homeserver was away, and only until it is done", async () => {
    const { trust, done, warned, failing } = peerRoomTrust();
    failing.add("remove");
    await trust.changed(PEER, false);
    expect(done).toEqual([`withdraw ${PEER}`]);
    expect(warned).toHaveLength(1);

    failing.clear();
    await trust.round();
    await trust.round();

    expect(done.filter((one) => one.startsWith("remove"))).toEqual([
      `remove ${PEER}`,
    ]);
  });

  it("removes the bot though what it was invited to cannot be taken back", async () => {
    const { trust, done, failing } = peerRoomTrust();
    failing.add("withdraw");

    await trust.changed(PEER, false);

    expect(done).toEqual([`remove ${PEER}`]);
  });

  it("removes a peer whose revoke was never heard of", async () => {
    const { trust, done, trusted } = peerRoomTrust({
      admitted: [PEER, "other.example"],
    });
    trusted.add("other.example");

    await trust.round();
    await trust.round();

    expect(done).toEqual(["look ", `remove ${PEER}`, `withdraw ${PEER}`]);
  });

  it("removes a peer it opened a room for, once its trust is gone", async () => {
    const { trust, done, trusted } = peerRoomTrust();
    trusted.add(PEER);
    await trust.changed(PEER, true);
    await trust.round();
    expect(done).toEqual([`open ${PEER}`, "look "]);

    trusted.delete(PEER);
    await trust.round();

    expect(done.slice(2)).toEqual([`remove ${PEER}`, `withdraw ${PEER}`]);
  });

  it("looks through the rooms again when the homeserver was away", async () => {
    const { trust, done, failing } = peerRoomTrust({ admitted: [PEER] });
    failing.add("look");
    await trust.round();
    expect(done).toEqual([]);

    failing.clear();
    await trust.round();

    expect(done).toContain(`remove ${PEER}`);
  });

  it("keeps the changes of one peer in their order", async () => {
    const { trust, done } = peerRoomTrust();

    await Promise.all([trust.changed(PEER, true), trust.changed(PEER, false)]);

    expect(done.at(0)).toBe(`open ${PEER}`);
    expect(done.at(1)).toBe(`remove ${PEER}`);
  });

  it("does not remove a peer that is trusted again by the time of the round", async () => {
    const { trust, done, trusted, failing } = peerRoomTrust();
    failing.add("remove");
    await trust.changed(PEER, false);
    failing.clear();

    trusted.add(PEER);
    await trust.round();

    expect(done).not.toContain(`remove ${PEER}`);
  });
});
