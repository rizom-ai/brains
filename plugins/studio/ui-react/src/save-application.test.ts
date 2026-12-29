import { it, expect } from "bun:test";
import type { EntityDetail } from "./api";
import { linkedCall, saveApplication } from "./save-application";

it("creates a restricted copy of the edited text, preserves the call and stops on a lost receipt", async () => {
  const writes: unknown[] = [];
  const call = {
    entityType: "opportunity",
    id: "grant",
    body: "Call text",
    contentHash: "h",
    frontmatter: {
      title: "Grant",
      applications: ["note/old"],
      visibility: "restricted",
      status: "drafting",
    },
  };
  const api = {
    createEntity: async (
      input: unknown,
    ): Promise<{ entityId: string; jobId: string }> => {
      writes.push(input);
      return { entityId: "application-x", jobId: "1" };
    },
    updateEntity: async (
      input: unknown,
    ): Promise<{ entityId: string; jobId: string; skipped: boolean }> => {
      writes.push(input);
      return { entityId: "grant", jobId: "2", skipped: false };
    },
  };
  const save = (): ReturnType<typeof saveApplication> =>
    saveApplication(
      api,
      call,
      call.frontmatter,
      "Human edit",
      "application-x",
      () => true,
    );
  expect(await save()).toBe("linked");
  expect(writes).toMatchObject([
    { body: "Human edit", frontmatter: { visibility: "restricted" } },
    {
      body: "Call text",
      baseContentHash: "h",
      frontmatter: { applications: ["note/old", "note/application-x"] },
    },
  ]);
  writes.length = 0;
  expect(
    await saveApplication(
      api,
      { ...call, frozen: true },
      call.frontmatter,
      "Human edit",
      "application-x",
      () => true,
    ),
  ).toBe("blocked");
  expect(writes).toHaveLength(0);
  let checks = 0;
  expect(
    await saveApplication(
      api,
      call,
      call.frontmatter,
      "Human edit",
      "application-x",
      () => ++checks === 1,
    ),
  ).toBe("unlinked");
  expect(writes).toHaveLength(1);
  writes.length = 0;
  api.updateEntity = async (input): Promise<never> => {
    writes.push(input);
    throw new Error("unknown link");
  };
  expect(await save()).toBe("unlinked");
  expect(writes).toHaveLength(2);
  writes.length = 0;
  api.createEntity = async (input): Promise<never> => {
    writes.push(input);
    throw new Error("lost");
  };
  expect(await save()).toBe("uncertain");
  expect(writes).toHaveLength(1);
});

it("goes on over the call only as its own link left it", async () => {
  const before: EntityDetail = {
    entityType: "opportunity",
    id: "grant",
    body: "Call text",
    contentHash: "h",
    created: "2026-12-29T00:00:00Z",
    updated: "2026-12-29T00:00:00Z",
    frontmatter: { title: "Grant", applications: ["note/old"] },
  };
  const after = {
    ...before,
    contentHash: "h2",
    frontmatter: { title: "Grant", applications: ["note/old", "note/new"] },
  };
  const read = (
    entity: EntityDetail | undefined,
  ): ReturnType<typeof linkedCall> =>
    linkedCall(
      {
        fetchEntity: async (): Promise<EntityDetail> => {
          if (!entity) throw new Error("Offline");
          return entity;
        },
      },
      before,
      "new",
      "me",
    );
  expect(await read(after)).toBe(after);
  expect(await read({ ...after, body: "Other call" })).toBeUndefined();
  expect(
    await read({
      ...after,
      frontmatter: { ...after.frontmatter, title: "Other" },
    }),
  ).toBeUndefined();
  expect(await read(before)).toBeUndefined();
  expect(await read(undefined)).toBeUndefined();
});
