import { describe, expect, it } from "bun:test";
import type { Room } from "@brains/contracts";
import { askKey, keptAsks, openAsks, type RoomAsk } from "../src/room-asks";

type Recent = NonNullable<Room["recent"]>[number];
const said = (
  id: string,
  sentAt: number,
  more: Partial<Recent> = {},
): Recent => ({
  id,
  from: "@bob",
  sentAt,
  preview: "Can you review Friday?",
  mentioned: true,
  fresh: false,
  ...more,
});
const room = (more: Partial<Room> = {}): Room => ({
  id: "!launch",
  name: "Launch",
  kind: "room",
  access: "ready",
  people: [
    { id: "@ada", name: "Ada", is: "you" },
    { id: "@bob", name: "Bob" },
    { id: "@brain", name: "Brain", is: "brain" },
  ],
  ...more,
});
const open = (one: Room): string[] => openAsks(one).map(({ id }) => id);

describe("what waits for someone in a room", () => {
  it("is what was said to them by name, read or not, until they answer", () => {
    const recent = [said("$2", 200), said("$1", 100, { mentioned: false })];
    expect(open(room({ recent }))).toEqual(["$2"]);
    expect(
      open(room({ recent, own: [{ id: "$3", sentAt: 300, replyTo: "$2" }] })),
    ).toEqual([]);
    expect(
      open(room({ recent, own: [{ id: "$3", sentAt: 300, thread: "$2" }] })),
    ).toEqual([]);
  });

  it("is answered by what they write next, and only the last question by it", () => {
    const recent = [said("$2", 200), said("$1", 100)];
    expect(open(room({ recent, own: [{ id: "$0", sentAt: 50 }] }))).toEqual([
      "$2",
      "$1",
    ]);
    expect(open(room({ recent, own: [{ id: "$3", sentAt: 300 }] }))).toEqual([
      "$1",
    ]);
  });

  it("is not answered by words in another thread, or to another message", () => {
    const recent = [said("$2", 200, { thread: "$t" })];
    expect(open(room({ recent, own: [{ id: "$3", sentAt: 300 }] }))).toEqual([
      "$2",
    ]);
    expect(
      open(
        room({
          recent: [said("$2", 200)],
          own: [{ id: "$3", sentAt: 300, replyTo: "$1" }],
        }),
      ),
    ).toEqual(["$2"]);
    expect(
      open(room({ recent, own: [{ id: "$3", sentAt: 300, thread: "$t" }] })),
    ).toEqual([]);
  });

  it("is each question of a direct message, and any answer there is for all before it", () => {
    const direct = room({
      kind: "person",
      recent: [
        said("$3", 300, { mentioned: false }),
        said("$2", 200, { mentioned: false, preview: "Good morning" }),
        said("$1", 100, { mentioned: false }),
      ],
    });
    expect(open(direct)).toEqual(["$3", "$1"]);
    expect(open({ ...direct, own: [{ id: "$4", sentAt: 400 }] })).toEqual([]);
  });

  it("is nothing a brain said, nor anything in a room that is not open to them", () => {
    const recent = [said("$1", 100, { from: "@brain" })];
    expect(open(room({ recent }))).toEqual([]);
    expect(open(room({ access: "left", recent: [said("$1", 100)] }))).toEqual(
      [],
    );
    expect(open(room({ kind: "brain", recent: [said("$1", 100)] }))).toEqual(
      [],
    );
  });
});

describe("what is remembered of it", () => {
  const kept: RoomAsk[] = [
    { roomId: "!launch", id: "$1", from: "@bob", sentAt: 100 },
  ];

  it("outlasts the recent messages, without a word of what was said", () => {
    const now = keptAsks(kept, [room({ recent: [said("$9", 900)] })]);
    expect(now).toEqual([
      { roomId: "!launch", id: "$9", from: "@bob", sentAt: 900 },
      ...kept,
    ]);
    expect(JSON.stringify(now)).not.toContain("Friday");
  });

  it("ends with an answer, and with the room", () => {
    const answer = { id: "$9", sentAt: 900, replyTo: "$1" };
    expect(keptAsks(kept, [room({ own: [answer] })])).toEqual([]);
    expect(keptAsks(kept, [])).toEqual([]);
    expect(keptAsks(kept, [room({ access: "left" })])).toEqual([]);
  });

  it("waits for a room that is still starting", () => {
    expect(keptAsks(kept, [room({ access: "starting" })])).toEqual(kept);
  });

  it("goes with a message that was removed from the recent ones", () => {
    const recent = [said("$2", 200), said("$0", 50, { mentioned: false })];
    expect(keptAsks(kept, [room({ recent })]).map(askKey)).toEqual([
      "ask:!launch/$2",
    ]);
  });
});
