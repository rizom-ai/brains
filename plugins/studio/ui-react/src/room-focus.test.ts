import { expect, it } from "bun:test";
import type { Room } from "@brains/contracts";
import {
  roomAlerts,
  matching,
  threadOf,
  readFocus,
  newAlert,
} from "./room-focus";
const room: Room = {
  id: "!room",
  kind: "room",
  access: "ready",
  name: "Work",
  people: [{ id: "a", name: "Ada" }],
  recent: [
    {
      id: "3",
      from: "a",
      sentAt: 3,
      preview: "Launch",
      fresh: true,
      mentioned: false,
      thread: "1",
    },
    {
      id: "2",
      from: "a",
      sentAt: 2,
      preview: "Hello",
      fresh: true,
      mentioned: true,
    },
    {
      id: "1",
      from: "a",
      sentAt: 1,
      preview: "Old",
      fresh: false,
      mentioned: true,
    },
  ],
};
it("does not alert for the initial list, an open room, muted activity or a repeat", () => {
  const before = [{ ...room, recent: room.recent?.slice(1) }];
  expect(newAlert([], [room], null)).toBeUndefined();
  expect(newAlert(before, [room], room.id)).toBeUndefined();
  expect(newAlert([room], [room], null)).toBeUndefined();
  expect(
    newAlert(before, [room], null, () => ({ mode: "muted" })),
  ).toBeUndefined();
  expect(
    newAlert(before, [room], null, () => ({ mode: "mentions", follow: ["1"] })),
  ).toEqual({ roomId: room.id, id: "3" });
});
it("separates muted notifications from explicit mentions and follows only selected discussions", () => {
  expect(roomAlerts(room, { mode: "all" })).toHaveLength(2);
  expect(roomAlerts(room, { mode: "mentions" }).map((m) => m.id)).toEqual([
    "2",
  ]);
  expect(roomAlerts(room, { mode: "mentions", follow: ["1"] })).toHaveLength(2);
  expect(
    roomAlerts(room, { mode: "mentions", keyword: "LAUNCH" }),
  ).toHaveLength(2);
  expect(roomAlerts(room, { mode: "muted", follow: ["1"] })).toEqual([]);
  expect(roomAlerts({ ...room, access: "left" }, { mode: "all" })).toEqual([]);
  expect(readFocus("bad")).toEqual({ mode: "all" });
});
it("searches loaded senders, file names and text; threads do not conflate nearby messages", () => {
  const messages = [
    {
      id: "1",
      from: "a",
      sentAt: 1,
      body: { kind: "file" as const, name: "Plan.pdf" },
    },
    {
      id: "2",
      thread: "1",
      from: "b",
      sentAt: 2,
      body: { kind: "text" as const, text: "Launch" },
    },
    { id: "3", from: "b", sentAt: 3, body: { kind: "removed" as const } },
  ];
  expect(matching(messages, room, "ada").map((m) => m.id)).toEqual(["1"]);
  expect(matching(messages, room, "PDF")).toHaveLength(1);
  expect(matching(messages, room, "launch")).toHaveLength(1);
  expect(threadOf(messages, "1").map((m) => m.id)).toEqual(["1", "2"]);
});
