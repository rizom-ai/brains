import { expect, it } from "bun:test";
import type { Room, RoomMissedView } from "@brains/contracts";
import type { RoomAssignmentAction } from "../src/room-assignment-contract";
import { RoomAssignments } from "../src/room-assignments";
import { RoomPlan } from "../src/room-plan";
import { RoomVault } from "../src/room-vault";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
interface Row {
  key: string;
  value: string;
  updatedAt: Date;
}
function vault(): RoomVault {
  const rows = new Map<string, string>();
  return new RoomVault(
    {
      get: async (key): Promise<string | null> => rows.get(key) ?? null,
      setIfNotExists: async (key, value): Promise<boolean> =>
        !rows.has(key) && !!rows.set(key, value),
      compareAndSet: async (key, old, value): Promise<boolean> =>
        rows.get(key) === old && !!rows.set(key, value),
      list: async ({ keyPrefix, afterKey, limit }): Promise<Row[]> =>
        [...rows]
          .filter(
            ([key]) => key.startsWith(keyPrefix) && key > (afterKey ?? ""),
          )
          .sort(([a], [b]) => a.localeCompare(b))
          .slice(0, limit)
          .map(([key, value]) => ({ key, value, updatedAt: new Date() })),
    },
    { seal: (text): string => text, open: (text): string => text },
  );
}
const everything = Array.from({ length: 12 }, (_, index) => ({
  id: `$${index}`,
  from: "Bob",
  sentAt: 100 + index,
  text: `message ${index}`,
}));
/** The newest ten messages, once `end` of them were said. */
const recent = (end: number): RoomMissedView => ({
  hasBrain: true,
  you: "Ada",
  isAll: false,
  reaches: 100 + end - 10,
  said: everything.slice(end - 10, end),
});
const start = (): Extract<RoomAssignmentAction, { action: "start" }> => ({
  action: "start",
  id: crypto.randomUUID(),
  instruction: "Prepare a handover",
});
const check = { action: "check" as const };
const generate = async (): Promise<string> => "Handover";

for (const sealed of [true, false]) {
  const kept = sealed ? "sealed" : "in memory";
  it(`keeps a result ${kept} when newer messages push its sources out of reach`, async () => {
    const tasks = new RoomAssignments(sealed ? vault() : undefined);
    await tasks.request("ada", start(), recent(10), generate);
    await Bun.sleep(5);
    expect(
      await tasks.request("ada", check, recent(12), generate),
    ).toMatchObject({ state: "ready", result: "Handover" });
    tasks.stop();
  });
  it(`withdraws a result ${kept} when a source within reach is removed or edited`, async () => {
    const view = recent(10);
    const edited = view.said.map((item, index) =>
      index === 4 ? { ...item, text: "Something else" } : item,
    );
    for (const said of [view.said.slice(1), edited]) {
      const tasks = new RoomAssignments(sealed ? vault() : undefined);
      await tasks.request("ada", start(), view, generate);
      await Bun.sleep(5);
      expect(
        (await tasks.request("ada", check, { ...view, said }, generate)).state,
      ).toBe("unavailable");
      tasks.stop();
    }
  });
}

it("keeps a scheduled result for a day, tells its owner, and lets the next run replace it", async () => {
  let now = Date.now();
  const tasks = new RoomAssignments(vault(), () => now);
  const told: string[] = [];
  const schedule = {
    finished: (): void => {
      told.push("ada");
    },
  };
  const first = start();
  await tasks.request("ada", first, recent(10), generate, schedule);
  await Bun.sleep(5);
  expect(told).toEqual(["ada"]);
  now += 20 * HOUR;
  await tasks.sweep();
  expect(await tasks.request("ada", check, recent(10), generate)).toMatchObject(
    { id: first.id, state: "ready" },
  );
  const second = start();
  expect(
    await tasks.request("ada", second, recent(12), generate, schedule),
  ).toMatchObject({ id: second.id, state: "working" });
  await Bun.sleep(5);
  now += DAY;
  await tasks.sweep();
  expect((await tasks.request("ada", check, recent(12), generate)).state).toBe(
    "idle",
  );
  tasks.stop();
});
it("never lets a scheduled run replace work somebody started", async () => {
  const tasks = new RoomAssignments(vault());
  const mine = start();
  await tasks.request("ada", mine, recent(10), generate);
  await Bun.sleep(5);
  expect(
    await tasks.request("ada", start(), recent(10), generate, {
      finished: () => {},
    }),
  ).toEqual({ state: "busy" });
  expect((await tasks.request("ada", check, recent(10), generate)).id).toBe(
    mine.id,
  );
  tasks.stop();
});

const owner = { userId: "ada", personId: "p" };
const room: Room = {
  id: "!room",
  kind: "room",
  name: "Launch",
  access: "ready",
  people: [
    { id: "@me", is: "you", name: "Me" },
    { id: "@brain", is: "brain", name: "Brain" },
  ],
};
const began = 1000;
const quarter = 15 * 60_000;
const watch = {
  kind: "watch" as const,
  roomId: room.id,
  topic: "launch",
  revision: 0,
};
it("waits for a person's rooms to start instead of forgetting what they asked for", async () => {
  const plan = new RoomPlan(vault());
  await plan.change(owner, [room], watch, began);
  let runs = 0;
  const work = {
    read: async (): Promise<RoomMissedView> => ({
      ...recent(10),
      said: [{ id: "$a", from: "Bob", sentAt: began + 5, text: "Launch" }],
    }),
    run: async (): Promise<string> => {
      runs++;
      return "$a";
    },
  };
  const due = began + quarter;
  await plan.tick(owner, { rooms: [], waitsFor: "starting" }, due, work);
  const starting: Room = { ...room, access: "starting" };
  await plan.tick(owner, { rooms: [starting] }, due, work);
  expect(runs).toBe(0);
  await plan.tick(owner, { rooms: [room] }, due + 60_000, work);
  expect(runs).toBe(1);
  expect((await plan.view(owner, [room])).rules[0]).toMatchObject({
    status: "matched",
    match: "$a",
  });
});
it("checks everything said since the last check, but for one's own words, and says when it could not", async () => {
  const plan = new RoomPlan(vault());
  await plan.change(owner, [room], watch, began);
  let given: string[] = [];
  const look = (reaches: number, now: number): Promise<void> =>
    plan.tick(owner, { rooms: [room] }, now, {
      read: async (): Promise<RoomMissedView> => ({
        hasBrain: true,
        you: "Me",
        isAll: false,
        reaches,
        said: Array.from({ length: 40 }, (_, index) => ({
          id: `$${now}-${index}`,
          from: "Bob",
          sentAt: now - 40 + index,
          text: `message ${index}`,
          ...(index === 3 && { own: true }),
        })),
      }),
      run: async (_rule, ids): Promise<null> => {
        given = ids;
        return null;
      },
    });
  const first = began + quarter;
  await look(0, first);
  expect(given).toHaveLength(39);
  expect(given).not.toContain(`$${first}-3`);
  expect((await plan.view(owner, [room])).rules[0]?.skipped).toBeFalsy();
  const second = first + quarter;
  await look(second - 40, second);
  expect((await plan.view(owner, [room])).rules[0]?.skipped).toBe(true);
});
it("goes on to the next check when one room cannot be read", async () => {
  const plan = new RoomPlan(vault());
  const other = { ...room, id: "!other" };
  const rooms = [room, other];
  await plan.change(owner, rooms, watch, began);
  const second = { ...watch, roomId: other.id, revision: 1 };
  await plan.change(owner, rooms, second, began);
  const seen: string[] = [];
  await plan.tick(owner, { rooms }, began + quarter, {
    read: async (roomId): Promise<RoomMissedView> => {
      if (roomId === room.id) throw new Error("away");
      return {
        ...recent(10),
        said: [{ id: "$z", from: "Bob", sentAt: began + 9, text: "Launch" }],
      };
    },
    run: async (rule): Promise<string> => {
      seen.push(rule.roomId);
      return "$z";
    },
  });
  expect(seen).toEqual([other.id]);
  expect((await plan.view(owner, rooms)).rules).toHaveLength(2);
});
