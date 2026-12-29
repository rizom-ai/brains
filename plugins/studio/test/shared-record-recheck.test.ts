import { describe, expect, test } from "bun:test";
import type { StudioRequestAccess } from "../src/editor-contracts";
import { reauthorize, unchanged } from "../src/record-sharing";

const access = (
  userId: string,
  personId: string,
  permissionLevel: StudioRequestAccess["permissionLevel"],
): StudioRequestAccess => ({
  principal: {
    userId,
    personId,
    displayName: "Reader",
    role: permissionLevel,
    status: "active",
    permissionLevel,
    isAnchor: false,
  },
  actor: { kind: "user", userId },
  permissionLevel,
  visibilityScope: "shared",
  isAnchor: false,
});

describe("shared record recheck", () => {
  const start = access("u1", "p1", "trusted");
  const changed = (): Response => new Response("changed", { status: 409 });
  const again = (
    fresh: StudioRequestAccess | Response,
  ): Promise<StudioRequestAccess | Response> =>
    reauthorize(
      new Request("https://brain.test/"),
      start,
      async () => fresh,
      changed,
    );

  test("keeps the same login, person and role", async () => {
    const fresh = access("u1", "p1", "trusted");
    expect(await again(fresh)).toBe(fresh);
  });

  test("refuses another login, person or role", async () => {
    for (const fresh of [
      access("u2", "p1", "trusted"),
      access("u1", "p2", "trusted"),
      access("u1", "p1", "public"),
      access("u1", "p1", "admin"),
    ]) {
      const result = await again(fresh);
      expect(result instanceof Response && result.status).toBe(409);
    }
  });

  test("passes an ended session's own refusal through", async () => {
    const ended = new Response("login", { status: 401 });
    expect(await again(ended)).toBe(ended);
  });

  test("stops when the request was abandoned", async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(
      reauthorize(
        new Request("https://brain.test/", { signal: controller.signal }),
        start,
        async () => start,
        changed,
      ),
    ).rejects.toThrow();
  });

  test("counts a record unchanged only with the same content and save", () => {
    const read = { contentHash: "a", updated: "2026-12-19T00:00:00.000Z" };
    expect(unchanged(read, { ...read })).toBe(true);
    expect(unchanged(read, { ...read, contentHash: "b" })).toBe(false);
    expect(
      unchanged(read, { ...read, updated: "2026-12-19T00:00:01.000Z" }),
    ).toBe(false);
    expect(unchanged(read, undefined)).toBe(false);
    expect(unchanged(undefined, read)).toBe(false);
  });
});
