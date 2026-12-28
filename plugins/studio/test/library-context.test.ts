import { expect, it } from "bun:test";
import { LibraryContexts } from "../src/library-context";
import { RoomVault } from "../src/room-vault";
import { studioCollectionQuerySchema } from "../src/collection-query";

it("binds private selections to their owner without retaining result rows or replacing another tab", async () => {
  const records = new Map<string, string>();
  const vault = new RoomVault(
    {
      get: async (key): Promise<string | null> => records.get(key) ?? null,
      setIfNotExists: async (key, value): Promise<boolean> => {
        if (records.has(key)) return false;
        records.set(key, value);
        return true;
      },
      compareAndSet: async (key, token, value): Promise<boolean> => {
        if (records.get(key) !== token) return false;
        records.set(key, value);
        return true;
      },
    },
    {
      seal: (text, key): string => btoa(key + text),
      open: (value, key = ""): string => atob(value).slice(key.length),
    },
  );
  let now = 1;
  const contexts = new LibraryContexts(vault, () => now);
  const actor = { userId: "a", personId: "person" };
  const first = {
    provider: "fixture:shows",
    entityType: "exhibition",
    mode: "timeline" as const,
    query: studioCollectionQuerySchema.parse({
      scope: "collection",
      place: "Harbor",
    }),
  };
  const id = await contexts.save(actor, first);
  const next = await contexts.save(actor, {
    ...first,
    query: { ...first.query, place: "Sea" },
  });
  expect(id).not.toBe(next);
  expect(await contexts.resolve(actor, id)).toEqual(first);
  expect(await contexts.resolve({ ...actor, userId: "b" }, id)).toBeNull();
  expect(
    await contexts.resolve({ ...actor, personId: "other" }, id),
  ).toBeNull();
  expect(JSON.stringify([...records])).not.toContain("Harbor");
  await expect(
    contexts.save(actor, { ...first, rows: ["secret"] }),
  ).rejects.toThrow();
  expect(await contexts.resolve(actor, next)).toMatchObject({
    query: { place: "Sea" },
  });
  now += 24 * 60 * 60 * 1000;
  expect(await contexts.resolve(actor, id)).toBeNull();
});
