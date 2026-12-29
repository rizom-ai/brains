import { describe, expect, it } from "bun:test";
import { RoomPlan } from "../src/room-plan";
import { RoomVault } from "../src/room-vault";
import type { Proposal, RequestAction } from "../src/chat-request";
import type { AuthPrincipal, Room, RoomMissedView } from "@brains/contracts";
import { evidenceKey, type Rule } from "../src/room-plan-contract";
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
async function prepare(
  plan: RoomPlan,
  dm: Room,
  input: Extract<RequestAction, { kind: "prepare" }>,
): Promise<Proposal> {
  const view = await plan.request(owner, [dm], input);
  if (!view || view === "unconfirmed" || !view.proposal)
    throw new Error("No proposal");
  return view.proposal;
}
it("binds requests to a private conversation, exact audience and receipt, never retrying an uncertain send", async () => {
  let allowed = true;
  const plan = new RoomPlan(
    vault(),
    undefined,
    async (_, session) => allowed && session === "chat",
  );
  const maria = { id: "@m", name: "Maria" };
  const dm: Room = {
    ...room,
    kind: "person",
    directRecipient: maria.id,
    people: [{ id: "@me", name: "Me", is: "you" }, maria],
  };
  const input = {
    kind: "prepare",
    session: "chat",
    roomId: room.id,
    recipient: maria.id,
    text: "Budget?",
  } as const;
  const prepared = await prepare(plan, dm, input);
  const send = {
    kind: "send",
    session: "chat",
    id: prepared.id,
  } as const;
  let sent = 0;
  const deliver = async (): Promise<string> => {
    sent++;
    return "$receipt";
  };
  expect(await plan.request(owner, [room], send, deliver)).toBeNull();
  expect(
    await plan.request(
      owner,
      [{ ...dm, people: [...dm.people, { id: "eve", name: "Eve" }] }],
      send,
      deliver,
    ),
  ).toBeNull();
  expect(
    await plan.request({ ...owner, userId: "bob" }, [dm], send, deliver),
  ).toBeNull();
  allowed = false;
  expect(await plan.request(owner, [dm], send, deliver)).toBeNull();
  allowed = true;
  expect(sent).toBe(0);
  await Promise.all([
    plan.request(owner, [dm], send, deliver),
    plan.request(owner, [dm], send, deliver),
  ]);
  expect(sent).toBe(1);
  const reply = {
    id: "r",
    from: maria.id,
    sentAt: Date.now(),
    preview: "OK",
    mentioned: false,
    fresh: true,
    replyTo: "$receipt",
  };
  expect(
    (await plan.change(owner, [dm], { kind: "read" }))?.replies,
  ).toBeUndefined();
  expect(
    (await plan.change(owner, [{ ...dm, recent: [reply] }], { kind: "read" }))
      ?.replies?.[0]?.id,
  ).toBe("r");
  const selection = {
    kind: "use-reply" as const,
    session: "chat",
    messageId: "r",
    roomId: dm.id,
  };
  const recent = [{ ...dm, recent: [reply] }];
  expect(await plan.selected(owner, recent, selection)).toMatchObject({
    text: "Budget?",
    messageId: "$receipt",
  });
  expect(
    await plan.selected(owner, recent, { ...selection, messageId: "other" }),
  ).toBeNull();
  expect(
    await plan.selected({ ...owner, userId: "eve" }, recent, selection),
  ).toBeNull();
  allowed = false;
  expect(await plan.selected(owner, recent, selection)).toBeNull();
  allowed = true;
  const next = await prepare(plan, dm, input);
  const retry = { ...send, id: next.id };
  expect(await plan.request(owner, [dm], retry, async () => undefined)).toBe(
    "unconfirmed",
  );
  expect(await plan.request(owner, [dm], retry, deliver)).toBe("unconfirmed");
  expect(sent).toBe(1);
});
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
  const following = new RoomPlan(
    vault(),
    async () => rows,
    async () => true,
  );
  await following.change(
    p,
    [],
    {
      kind: "monitor",
      project: "work",
      revision: 0,
      first: now + 1000,
      weekly: now + 1000,
      follow: {
        session: "chat",
        requirements: ["Plan", "Budget", "Permission"],
        sources: [{ entityType: "action-item", id: "a", requirements: [2, 3] }],
      },
    },
    now,
  );
  expect((await following.view(p, [])).monitoring?.changed).toBeUndefined();
  for (const row of rows) row.updated = "2026-01-02";
  await following.monitor(p, now + 1000);
  expect((await following.view(p, [])).monitoring).toMatchObject({
    changed: now + 1000,
    requirements: ["Budget", "Permission"],
  });
  await following.monitor(p, now + 1000000);
  expect((await following.view(p, [])).monitoring?.changed).toBe(now + 1000);
  rows.push({
    id: "new",
    entityType: "note",
    updated: "today",
    frontmatter: { status: "new" },
  });
  await following.monitor(p, now + 2000000);
  expect((await following.view(p, [])).monitoring?.changed).toBe(now + 2000000);
  rows.pop();
  // What was not looked at yet stays named when something else changes.
  expect((await following.view(p, [])).monitoring?.requirements).toEqual([
    "Budget",
    "Permission",
  ]);
  const flagged = (await following.view(p, [])).monitoring;
  if (!flagged?.changed) throw new Error("not flagged");
  expect(flagged.ready).toBeUndefined();
  expect(
    await following.change(
      p,
      [],
      { kind: "report", id: flagged.id },
      now + 2000000,
    ),
  ).toBeNull();
  await following.change(p, [], {
    kind: "done",
    key: evidenceKey(flagged.id, flagged.changed),
    on: true,
  });
  await following.monitor(p, now + 3000000);
  expect((await following.view(p, [])).monitoring).toMatchObject({
    changed: now + 3000000,
    requirements: [],
  });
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
  expect(start.monitoring?.ready).toBeUndefined();
  expect((await plan.view(p, [])).monitoring?.ready).toBe(now + 1000);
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
function vault(rows = new Map<string, string>()): RoomVault {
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
const said = (
  id: string,
  sentAt: number,
  mentioned: boolean,
): NonNullable<Room["recent"]>[number] => ({
  id,
  from: "Bob",
  sentAt,
  preview: "Can you review Friday?",
  mentioned,
  fresh: false,
});
describe("what waits for someone", () => {
  const read = { kind: "read" } as const;
  const later = { ...room, recent: [said("9", 900, false)] };

  it("is remembered when newer messages took its place, without its words", async () => {
    const rows = new Map<string, string>();
    const plan = new RoomPlan(vault(rows));
    expect((await plan.change(owner, [room], read))?.asks).toEqual([
      { roomId: room.id, id: "1", from: "Bob", sentAt: 100 },
    ]);
    const busy = { ...room, recent: [{ ...said("9", 900, true) }] };
    expect(
      (await plan.change(owner, [busy], read))?.asks.map(({ id }) => id),
    ).toEqual(["9", "1"]);
    expect([...rows.values()].join()).not.toContain("Friday");
    // Looking changes no setting, so one made meanwhile still fits.
    expect((await plan.change(owner, [busy], read))?.revision).toBe(0);
  });

  it("is over once it is answered, or its message is gone", async () => {
    const plan = new RoomPlan(vault());
    await plan.change(owner, [room], read);
    const own = [{ id: "2", sentAt: 200, replyTo: "1" }];
    expect(
      (await plan.change(owner, [{ ...later, recent: [], own }], read))?.asks,
    ).toEqual([]);
    await plan.change(owner, [room], read);
    const without = {
      ...room,
      recent: [said("9", 900, false), said("0", 1, false)],
    };
    expect((await plan.change(owner, [without], read))?.asks).toEqual([]);
  });

  it("stays off the list when marked done, whatever else changes, and can be put back", async () => {
    const plan = new RoomPlan(vault());
    const mark = (key: string, on = true): ReturnType<RoomPlan["change"]> =>
      plan.change(owner, [room], { kind: "done", key, on });
    await Promise.all([mark("a"), mark("b")]);
    await plan.change(owner, [room], {
      kind: "profile",
      text: "x",
      revision: 0,
    });
    expect(
      [...((await plan.change(owner, [room], read))?.done ?? [])].sort(),
    ).toEqual(["a", "b"]);
    expect((await mark("a", false))?.done).toEqual(["b"]);
  });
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
