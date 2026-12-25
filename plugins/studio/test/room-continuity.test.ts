import { expect, it } from "bun:test";
import { RoomVault } from "../src/room-vault";
import { RoomAssignments } from "../src/room-assignments";
import { RoomPreferences } from "../src/room-preferences";
import { searchHistory } from "../ui-react/src/room-history";
function fixture(): {
  vault: RoomVault;
  values: Map<string, string>;
  secrets: Map<string, string>;
} {
  const values = new Map<string, string>();
  const secrets = new Map<string, string>();
  const vault = new RoomVault(
    {
      get: async (key): Promise<string | null> => values.get(key) ?? null,
      setIfNotExists: async (k, v): Promise<boolean> =>
        !values.has(k) && !!values.set(k, v),
      compareAndSet: async (k, old, v): Promise<boolean> =>
        values.get(k) === old && !!values.set(k, v),
    },
    {
      seal: (plain, key): string => {
        const id = crypto.randomUUID();
        secrets.set(`${key}:${id}`, plain);
        return id;
      },
      open: (v, k): string => secrets.get(`${k}:${v}`) ?? "invalid",
    },
  );
  return { vault, values, secrets };
}
const source = {
  hasBrain: true,
  you: "Ada",
  isAll: true,
  said: [{ id: "$1", from: "Bob", sentAt: 1, text: "private transcript" }],
};
const start = {
  action: "start" as const,
  id: crypto.randomUUID(),
  instruction: "prepare agenda",
};
const check = { action: "check" as const };
it("restores sealed results across restarts only for the same account and readable sources", async () => {
  const { vault, values, secrets } = fixture();
  const first = new RoomAssignments(vault);
  let calls = 0;
  const generate = async (): Promise<string> => {
    calls++;
    return "agenda result";
  };
  await first.request("ada", start, source, generate);
  await Bun.sleep(5);
  first.stop();
  const second = new RoomAssignments(vault);
  expect(await second.request("ada", check, source, generate)).toMatchObject({
    state: "ready",
    result: "agenda result",
  });
  expect([...values.values()].join("")).not.toContain("agenda");
  expect([...secrets.values()].join("")).not.toContain("private transcript");
  expect((await second.request("bob", check, source, generate)).state).toBe(
    "idle",
  );
  expect(
    (await second.request("ada", check, { ...source, said: [] }, generate))
      .state,
  ).toBe("unavailable");
  expect(calls).toBe(1);
  second.stop();
});
it("only one host starts work and a late completion cannot undo remote cancellation", async () => {
  const { vault } = fixture();
  const a = new RoomAssignments(vault),
    b = new RoomAssignments(vault);
  let calls = 0;
  const gate = Promise.withResolvers<string>();
  const generate = (): Promise<string> => {
    calls++;
    return gate.promise;
  };
  await Promise.all([
    a.request("ada", start, source, generate),
    b.request("ada", start, source, generate),
  ]);
  expect(calls).toBe(1);
  await b.request("ada", { action: "cancel", id: start.id }, source, generate);
  gate.resolve("late");
  await Bun.sleep(5);
  expect((await a.request("ada", check, source, generate)).state).toBe(
    "cancelled",
  );
  a.stop();
  b.stop();
});
it("syncs preferences without overwriting a newer device or exposing other memberships", async () => {
  const { vault } = fixture();
  const a = new RoomPreferences(vault),
    b = new RoomPreferences(vault);
  const room = {
    id: "!one",
    access: "ready" as const,
    people: [{ id: "@ada", is: "you" as const, name: "Ada" }],
    name: "one",
    kind: "room" as const,
  };
  const input = {
    roomId: room.id,
    expectedPerson: "@ada",
    revision: 0,
    focus: { mode: "muted" as const },
  };
  expect(await a.save("ada", [room], input)).toMatchObject({ revision: 1 });
  expect(await b.save("ada", [room], input)).toBeNull();
  expect(await b.list("ada", [room])).toMatchObject([
    { revision: 1, focus: { mode: "muted" } },
  ]);
  expect(await b.list("bob", [room])).toEqual([]);
  expect(await b.list("ada", [])).toEqual([]);
  expect(await b.save("ada", [], input)).toBeNull();
});
it("does not merge a delayed page after cancellation", async () => {
  const controller = new AbortController();
  let applied = false;
  await expect(
    searchHistory(
      "a",
      async () => {
        controller.abort();
        return { messages: [] };
      },
      () => {
        applied = true;
      },
      controller.signal,
    ),
  ).rejects.toThrow();
  expect(applied).toBe(false);
});
it("expires sealed work and refuses stale updates after clearing", async () => {
  const { vault, values, secrets } = fixture();
  const tasks = new RoomAssignments(vault);
  const generate = async (): Promise<string> => "Done";
  await tasks.request("ada", start, source, generate);
  await Bun.sleep(5);
  const key = vault.key("assignment", "ada");
  const index = `${key}:${values.get(key)}`;
  const stored = secrets.get(index) ?? "";
  secrets.set(
    index,
    stored.replace(/"started":\d+/, `"started":${Date.now() - 3600001}`),
  );
  expect(await tasks.request("ada", check, source, generate)).toEqual({
    state: "idle",
  });
  expect(values.get(key)).toBe("");
  await tasks.request(
    "ada",
    { ...start, id: crypto.randomUUID() },
    source,
    generate,
  );
  expect(
    await tasks.request(
      "ada",
      { action: "clear", id: start.id },
      source,
      generate,
    ),
  ).toEqual({ state: "busy" });
  tasks.stop();
});
it("pages older history with bounded requests and rejects stuck cursors", async () => {
  const pages: string[] = [];
  const signal = new AbortController().signal;
  expect(
    await searchHistory(
      "a",
      async (before) => ({ messages: [], before: before + "a" }),
      (_, cursor) => pages.push(cursor),
      signal,
    ),
  ).toBe("more");
  expect(pages).toHaveLength(20);
  await expect(
    searchHistory(
      "x",
      async (before) => ({ messages: [], before }),
      () => {},
      signal,
    ),
  ).rejects.toThrow();
});
