import { describe, expect, it } from "bun:test";
import type { Room } from "@brains/contracts";
import type { PlanView } from "../../src/room-plan-contract";
import { forYouItems, type Commitment } from "./for-you-items";

const room: Room = {
  id: "!launch",
  name: "Launch",
  kind: "room",
  access: "ready",
  people: [
    { id: "@ada", name: "Ada", is: "you" },
    { id: "@bob", name: "Bob" },
  ],
  recent: [
    {
      id: "$2",
      from: "@bob",
      sentAt: 200,
      preview: "Is Friday fine?",
      mentioned: true,
      fresh: false,
    },
  ],
};
const plan: PlanView = {
  revision: 1,
  profile: "",
  rules: [],
  asks: [{ roomId: "!launch", id: "$1", from: "@bob", sentAt: 100 }],
  done: [],
};
const card: Commitment = {
  id: "card",
  title: "Book the hall",
  project: "Spring event",
  updated: "2026-12-20T09:00:00.000Z",
  url: "/projects",
};
const approval = {
  id: "s1",
  title: "Newsletter",
  lastActiveAt: "2026-12-20T09:00:00.000Z",
};
const items = (
  more: Partial<Parameters<typeof forYouItems>[0]> = {},
): string[] =>
  forYouItems({
    rooms: [room],
    plan,
    approvals: [approval],
    commitments: [card],
    isMuted: () => false,
    ...more,
  }).map(({ title, detail }) => `${title} | ${detail}`);

describe("what is in For you", () => {
  it("points to affected requirements without claiming they are resolved", () => {
    const monitoring = {
      id: "m",
      expires: Date.now() + 5000,
      last: 1,
      daily: 2,
      weekly: 3,
      failed: false,
      session: "chat",
      changed: 1,
      requirements: ["Budget", "Permission"],
    };
    expect(items({ plan: { ...plan, monitoring } })).toContain(
      "Project evidence changed | Check again: Budget, Permission",
    );
    expect(
      items({ plan: { ...plan, monitoring: { ...monitoring, expires: 1 } } }),
    ).toEqual(items());
  });
  it("is one list: to decide, asked, promised", () => {
    expect(items()).toEqual([
      "Newsletter | The brain waits for your approval",
      "Bob asked you · Launch | Is Friday fine?",
      "Bob mentioned you · Launch | Open the message",
      "Book the hall | Your commitment · Spring event",
    ]);
  });

  it("leaves out what was marked done, and a promise only until its card changes", () => {
    const done = ["ask:!launch/$2", `commitment:card@${card.updated}`];
    const marked = { ...plan, done };
    expect(items({ plan: marked, approvals: [] })).toEqual([
      "Bob mentioned you · Launch | Open the message",
    ]);
    const changed = { ...card, updated: "2026-12-21T09:00:00.000Z" };
    expect(
      items({ plan: marked, approvals: [], commitments: [changed] }),
    ).toHaveLength(2);
  });

  it("says when a briefing they asked for is ready, not before the first", () => {
    const day = 86_400_000;
    const created = Date.parse("2026-12-20T09:00:00.000Z");
    const first = created + day / 2;
    const checks = {
      id: "4f9c2d1e-8a3b-4c5d-9e6f-7a8b9c0d1e2f",
      failed: false,
      last: created,
      daily: first,
      weekly: first,
      expires: created + 28 * day,
    };
    const ready = (monitoring: PlanView["monitoring"]): string[] =>
      items({
        plan: { ...plan, asks: [], monitoring },
        rooms: [],
        approvals: [],
        commitments: [],
      });
    expect(ready(checks)).toEqual([]);
    expect(ready({ ...checks, ready: first })).toEqual([
      "Your project briefing is ready | Private, on the Projects page",
    ]);
  });

  it("leaves out a muted room", () => {
    expect(
      items({ isMuted: () => true, approvals: [], commitments: [] }),
    ).toEqual([]);
  });

  it("shows what is recent where the brain remembers nothing", () => {
    expect(items({ plan: undefined, approvals: [], commitments: [] })).toEqual([
      "Bob asked you · Launch | Is Friday fine?",
    ]);
  });
});
