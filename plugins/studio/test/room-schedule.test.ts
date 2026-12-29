import { it, expect } from "bun:test";
import { RoomPlan } from "../src/room-plan";
import { planAction } from "../src/room-plan-contract";
import { RoomVault } from "../src/room-vault";
import type { Room, RoomMissedView } from "@brains/contracts";
const owner = { personId: "P", userId: "A" };
const room: Room = {
  kind: "room",
  access: "ready",
  id: "!one",
  name: "Team",
  people: [
    { id: "@one", name: "A", is: "you" },
    { id: "@b", name: "Brain", is: "brain" },
  ],
};
const start = {
  kind: "schedule" as const,
  revision: 0,
  roomId: room.id,
  topic: "Draft an update",
  first: 61000,
  cadence: "daily" as const,
};
const read = async (): Promise<RoomMissedView> => ({
  hasBrain: true,
  you: "A",
  isAll: true,
  said: [],
});
function fixture(): RoomPlan {
  const map = new Map<string, string>();
  return new RoomPlan(
    new RoomVault(
      {
        get: async (k): Promise<string | null> => map.get(k) ?? null,
        setIfNotExists: async (k, v): Promise<boolean> =>
          !map.has(k) && !!map.set(k, v),
        compareAndSet: async (k, v, n): Promise<boolean> =>
          map.get(k) === v && !!map.set(k, n),
      },
      { seal: (s): string => s, open: (s): string => s },
    ),
  );
}
it("requires an explicit start and claims a daily assignment once even across simultaneous ticks", async () => {
  const plan = fixture();
  let calls = 0;
  const run = async (): Promise<string> => {
    calls++;
    return "started";
  };
  expect(planAction.safeParse({ ...start, cadence: "minutely" }).success).toBe(
    false,
  );
  expect(
    (await plan.change(owner, [room], start, 1000))?.rules[0]?.remaining,
  ).toBe(7);
  await plan.tick(owner, { rooms: [room] }, 2000, { read, run });
  expect(calls).toBe(0);
  await Promise.all([
    plan.tick(owner, { rooms: [room] }, 61000, { read, run }),
    plan.tick(owner, { rooms: [room] }, 61000, { read, run }),
  ]);
  expect(calls).toBe(1);
  const result = await plan.view(owner, [room]);
  expect(result.rules[0]).toMatchObject({
    remaining: 6,
    status: "started",
    next: 61000 + 86400000,
  });
  await plan.tick(
    owner,
    { rooms: [{ ...room, access: "left" }] },
    61000 + 86400000,
    { read, run },
  );
  expect(calls).toBe(1);
  expect((await plan.view(owner, [room])).rules).toEqual([]);
});
it("never replays missed intervals after downtime or silently runs after a stop", async () => {
  const plan = fixture();
  const initial = await plan.change(owner, [room], start, 1000);
  let calls = 0;
  const run = async (): Promise<string> => {
    calls++;
    return "busy";
  };
  const now = start.first + 3 * 86400000;
  await plan.tick(owner, { rooms: [room] }, now, { read, run });
  await plan.tick(owner, { rooms: [room] }, now + 1, { read, run });
  expect(calls).toBe(1);
  await plan.change(
    owner,
    [room],
    { kind: "stop", id: initial?.rules[0]?.id ?? "", revision: 1 },
    now + 2,
  );
  await plan.tick(owner, { rooms: [room] }, now + 86400000, { read, run });
  expect(calls).toBe(1);
});
