import { expect, it } from "bun:test";
import { RoomAssignments } from "../src/room-assignments";
import type { RoomMissedView } from "@brains/contracts";
const source: RoomMissedView = {
  hasBrain: true,
  you: "Ada",
  isAll: true,
  said: [{ from: "Bob", sentAt: 1, text: "Friday" }],
};
const id = "4f9c2d1e-8a3b-4c5d-9e6f-7a8b9c0d1e2f";
const start = {
  action: "start" as const,
  id,
  instruction: "Prepare an agenda",
};
it("keeps a background assignment private and rechecks its sources even after completion", async () => {
  const tasks = new RoomAssignments();
  let calls = 0;
  const generate = async (): Promise<string> => {
    calls++;
    return "Agenda";
  };
  expect(tasks.run("ada", start, source, generate).state).toBe("working");
  await Bun.sleep(1);
  expect(tasks.run("ada", start, source, generate)).toMatchObject({
    state: "ready",
    result: "Agenda",
  });
  expect(calls).toBe(1);
  expect(tasks.run("bob", { action: "check" }, source, generate).state).toBe(
    "idle",
  );
  expect(
    tasks.run("ada", { action: "check" }, { ...source, said: [] }, generate),
  ).toEqual({ state: "unavailable" });
  expect(
    tasks.run(
      "ada",
      { action: "check" },
      { ...source, hasBrain: false },
      generate,
    ),
  ).toEqual({ state: "unavailable" });
  tasks.stop();
});
it("keeps the partial flag when missing messages become readable after the assignment", async () => {
  const tasks = new RoomAssignments();
  const generate = async (): Promise<string> => "Agenda";
  expect(
    tasks.run("ada", start, { ...source, isAll: false }, generate),
  ).toMatchObject({ state: "working", partial: true });
  await Bun.sleep(1);
  const restored = {
    ...source,
    said: [...source.said, { from: "Ada", sentAt: 2, text: "Monday" }],
  };
  expect(
    tasks.run("ada", { action: "check" }, restored, generate),
  ).toMatchObject({ state: "ready", partial: true, count: 1 });
  tasks.stop();
});

it("cancellation prevents late results and another start cannot replace running work", async () => {
  const tasks = new RoomAssignments();
  let finish: (value: string) => void = () => {
    throw new Error("not ready");
  };
  const waiting = new Promise<string>((resolve) => {
    finish = resolve;
  });
  const generate = (): Promise<string> => waiting;
  tasks.run("a", start, source, generate);
  expect(
    tasks.run("a", { ...start, id: crypto.randomUUID() }, source, generate)
      .state,
  ).toBe("busy");
  expect(tasks.run("a", { action: "cancel", id }, source, generate).state).toBe(
    "cancelled",
  );
  finish("Late");
  await Bun.sleep(1);
  expect(tasks.run("a", { action: "check" }, source, generate).state).toBe(
    "cancelled",
  );
  tasks.stop();
});
