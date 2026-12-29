import type { Room, RoomMessageView } from "@brains/contracts";
import { describe, expect, it } from "bun:test";
import { brainsAsked } from "./room-waiting";

const ALDER = { id: "alder.test", name: "Marrow Quay" };
const room: Room = {
  id: "!room",
  kind: "room",
  name: "Lantern night",
  access: "ready",
  teams: [ALDER],
  people: [
    { id: "ours", name: "Juniper", is: "brain" },
    { id: "me", name: "Mara", is: "you" },
    { id: "theirs", name: "Alder", is: "their-brain", team: ALDER.id },
    { id: "lena", name: "Lena", team: ALDER.id },
  ],
};
const said = (
  id: string,
  from: string,
  text: string,
  replyTo?: string,
): RoomMessageView => ({
  id,
  from,
  sentAt: 1_000,
  body: { kind: "text", text },
  ...(replyTo && { replyTo }),
});
const asked = (
  messages: RoomMessageView[],
  at = 5_000,
  where = room,
): string[] => brainsAsked(where, messages, at).brains.map(({ id }) => id);

describe("waiting for a brain", () => {
  it("lasts from the question to the answer", () => {
    const question = said("1", "me", "@Alder are you there?");
    expect(asked([question])).toEqual(["theirs"]);
    expect(asked([question, said("2", "ours", "Not me")])).toEqual(["theirs"]);
    expect(asked([question, said("2", "theirs", "Yes")])).toEqual([]);
    expect(asked([question], 200_000)).toEqual([]);
  });

  it("starts with a mention or a reply, and not with talk among people", () => {
    expect(asked([said("1", "me", "Hi Lena")])).toEqual([]);
    const answer = said("1", "ours", "Friday");
    expect(asked([answer, said("2", "lena", "Sure?", "1")])).toEqual(["ours"]);
    // Brains do not answer each other.
    expect(asked([said("1", "theirs", "Ask @Juniper")])).toEqual([]);
  });

  it("is not for a brain whose team has not come in yet", () => {
    const invited = room.people.filter(({ id }) => id !== "lena");
    const question = said("1", "me", "@Alder are you there?");
    expect(asked([question], 5_000, { ...room, people: invited })).toEqual([]);
  });

  it("starts with any message in the chat with the brain", () => {
    const chat: Room = {
      ...room,
      kind: "brain",
      teams: undefined,
      people: room.people.slice(0, 2),
    };
    expect(asked([said("1", "me", "Hello")], 5_000, chat)).toEqual(["ours"]);
  });
});
