import { expect, it } from "bun:test";
import { RoomPlan } from "../src/room-plan";
import { RoomVault } from "../src/room-vault";
import { attention } from "../ui-react/src/room-attention";
import type { AuthPrincipal, Room, RoomMissedView } from "@brains/contracts";
import type { Rule } from "../src/room-plan-contract";
const room: Room = {
  id: "!room",
  name: "Launch",
  kind: "room",
  access: "ready",
  people: [
    { id: "@me", is: "you", name: "Me" },
    { id: "@brain", name: "Brain", is: "brain" },
  ],
  recent: [
    {
      id: "1",
      preview: "Can you review Friday?",
      mentioned: true,
      fresh: true,
      sentAt: 100,
      from: "Bob",
    },
  ],
};
const owner = { userId: "ada", personId: "p" };
it("prepares private editions without a room, rechecks access and lets stop win against a delayed check", async () => {
  const p = {
    ...owner,
    displayName: "Ada",
    role: "admin",
    permissionLevel: "admin",
    status: "active",
    isAnchor: false,
  } satisfies AuthPrincipal;
  const rows = [
    {
      id: "a",
      updated: "2026-01-01",
      entityType: "action-item",
      frontmatter: { status: "blocked" },
    },
  ];
  let denied = false;
  const store = vault();
  const plan = new RoomPlan(store, async () => (denied ? null : rows));
  const now = Date.parse("2026-02-01");
  const start = await plan.change(
    p,
    [],
    {
      kind: "monitor",
      project: "work",
      revision: 0,
      first: now + 1000,
      weekly: now + 1000,
    },
    now,
  );
  const id = start?.monitoring?.id;
  if (!id) throw new Error("not scheduled");
  await plan.monitor(p, now + 1000);
  const report = await plan.change(p, [], { kind: "report", id }, now + 1001);
  expect(report?.report?.morning?.items).toContainEqual({
    id: "a",
    reason: "blocked",
  });
  expect(report?.report?.week?.at).toBe(now + 1000);
  expect((await plan.view(p, [])).report).toBeUndefined();
  denied = true;
  expect(
    await plan.change(p, [], { kind: "report", id }, now + 1002),
  ).toBeNull();
  const slow = new RoomPlan(store, async () => {
    await plan.change(
      p,
      [],
      { kind: "unmonitor", id, revision: 1 },
      now + 1000000,
    );
    return rows;
  });
  await slow.monitor(p, now + 1000000);
  expect((await plan.view(p, [])).monitoring).toBeUndefined();
});
function vault(): RoomVault {
  const rows = new Map<string, string>();
  return new RoomVault(
    {
      get: async (k): Promise<string | null> => rows.get(k) ?? null,
      setIfNotExists: async (k, v): Promise<boolean> =>
        !rows.has(k) && !!rows.set(k, v),
      compareAndSet: async (k, v, n): Promise<boolean> =>
        rows.get(k) === v && !!rows.set(k, n),
    },
    { seal: (s): string => s, open: (s): string => s },
  );
}
it("collects fresh requests, omits muted and inaccessible rooms and never treats quoted text as an address", () => {
  expect(attention([room], () => ({ mode: "mentions" }), [])[0]?.reason).toBe(
    "Question",
  );
  expect(attention([room], () => ({ mode: "muted" }), [])).toEqual([]);
  expect(
    attention([{ ...room, access: "left" }], () => ({ mode: "all" }), []),
  ).toEqual([]);
  expect(
    attention(
      [
        {
          ...room,
          recent: room.recent?.map((m) => ({ ...m, mentioned: false })),
        },
      ],
      () => ({ mode: "mentions" }),
      [],
    ),
  ).toEqual([]);
});
it("claims a watch once across hosts, never sends old text, and discards a match after stop", async () => {
  const store = vault(),
    a = new RoomPlan(store),
    b = new RoomPlan(store);
  const start = await a.change(
    owner,
    [room],
    { kind: "watch", roomId: room.id, topic: "launch", revision: 0 },
    1000,
  );
  expect(start?.rules.length).toBe(1);
  expect(
    await b.change(
      owner,
      [room],
      { kind: "profile", text: "stale", revision: 0 },
      2000,
    ),
  ).toBeNull();
  const fresh = {
    ...room,
    recent: [
      {
        id: "2",
        from: "Bob",
        sentAt: 2000,
        preview: "Report",
        fresh: true,
        mentioned: false,
      },
      ...(room.recent ?? []),
    ],
  };
  let calls = 0;
  const read = async (): Promise<RoomMissedView> => ({
    hasBrain: true,
    you: "Me",
    isAll: true,
    said: [
      { id: "1", from: "Bob", sentAt: 100, text: "Can you review Friday?" },
      { id: "2", from: "Bob", sentAt: 2000, text: "Report" },
    ],
  });
  const run = async (_rule: Rule, ids: string[]): Promise<string> => {
    expect(ids).toEqual(["2"]);
    calls++;
    await a.change(
      owner,
      [room],
      { kind: "stop", id: start?.rules[0]?.id ?? "", revision: 1 },
      3000,
    );
    return "2";
  };
  await Promise.all(
    [a, b].map((plan) =>
      plan.tick(owner, { rooms: [fresh] }, 1000 + 900000, { read, run }),
    ),
  );
  expect(calls).toBe(1);
  expect((await a.view(owner, [fresh])).rules).toEqual([]);
});
it("does not save a watch for a room without a brain or for a former member", async () => {
  const plan = new RoomPlan(vault());
  const action = {
    kind: "watch" as const,
    roomId: room.id,
    topic: "launch",
    revision: 0,
  };
  expect(
    await plan.change(owner, [{ ...room, people: [] }], action, 1000),
  ).toBeNull();
  expect(await plan.change(owner, [], action, 1000)).toBeNull();
});
