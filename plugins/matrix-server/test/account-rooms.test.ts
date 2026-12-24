import { describe, expect, it } from "bun:test";
import { accountRooms, type AccountRoom } from "../src/account-rooms";

const ADA = "@ada:brain";
const BOB = "@bob:brain";

const event = (
  type: string,
  content: Record<string, unknown>,
  state_key = "",
  sender = BOB,
): Record<string, unknown> => ({ type, content, state_key, sender });
const member = (
  id: string,
  membership: string,
  sender = id,
): Record<string, unknown> =>
  event("m.room.member", { membership, displayname: `${id}!` }, id, sender);

/** The homeserver's answer, in the shape Tuwunel 2.0.0 gives it. */
const list = (rooms: Record<string, unknown>): Promise<AccountRoom[]> =>
  accountRooms(ADA, async (method, path) => {
    expect(`${method} ${path}`).toBe(
      "POST /org.matrix.simplified_msc3575/sync?timeout=0",
    );
    return { pos: "1", lists: { all: { count: 1 } }, rooms };
  });

describe("an account's rooms", () => {
  it("have their name, their people and their newest event", async () => {
    expect(
      await list({
        "!festival": {
          name: "Festival",
          membership: "join",
          required_state: [
            event("m.room.create", { room_version: "12" }),
            event("m.room.name", { name: " Festival " }),
            member(ADA, "join"),
            member(BOB, "leave"),
          ],
          timeline: [{ event_id: "$2", origin_server_ts: 5, type: "m.x" }],
        },
      }),
    ).toEqual([
      {
        id: "!festival",
        joined: true,
        name: "Festival",
        members: [
          { id: ADA, name: `${ADA}!`, present: true },
          { id: BOB, name: `${BOB}!`, present: false },
        ],
        newest: { id: "$2", sentAt: 5 },
      },
    ]);
  });

  it("are there when another server sends one that makes no sense", async () => {
    const rooms = await list({
      "!bad": 7,
      "!odd": {
        invite_state: [{ type: "m.room.name" }, member(ADA, "invite", BOB)],
      },
      "!fine": {
        membership: "join",
        required_state: [event("m.room.create", {}), member(ADA, "join")],
      },
    });
    expect(rooms.map(({ id }) => id)).toEqual(["!odd", "!fine"]);
  });

  it("include invitations, with who sent them", async () => {
    expect(
      await list({
        "!chat": {
          // The homeserver's own guess at a name, which is not the room's.
          name: "Bob",
          membership: "invite",
          invite_state: [member(BOB, "join"), member(ADA, "invite", BOB)],
        },
      }),
    ).toMatchObject([{ id: "!chat", joined: false, invitedBy: BOB }]);
  });

  it("say what entry a room is about, unless it makes no sense", async () => {
    const about = { entityType: "note", entityId: "lantern-night" };
    const own = member(ADA, "join");
    expect(
      await list({
        "!about": { required_state: [event("ai.rizom.entry", about), own] },
        "!odd": {
          required_state: [event("ai.rizom.entry", { entityType: 7 }), own],
        },
      }),
    ).toEqual([
      expect.objectContaining({ id: "!about", about }),
      expect.not.objectContaining({ about: expect.anything() }),
    ]);
  });

  it("leave out spaces, replaced rooms, and rooms they are out of", async () => {
    const own = member(ADA, "join");
    expect(
      await list({
        "!space": {
          required_state: [event("m.room.create", { type: "m.space" }), own],
        },
        "!old": {
          required_state: [
            event("m.room.tombstone", { replacement_room: "!new" }),
            own,
          ],
        },
        "!gone": { required_state: [member(ADA, "leave")] },
      }),
    ).toEqual([]);
  });
});
