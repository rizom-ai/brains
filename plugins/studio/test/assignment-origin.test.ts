import { expect, it } from "bun:test";
import {
  canDelegate,
  assignmentRequest,
} from "../src/room-assignment-contract";
const record = { owner: [{ id: "user:ada", name: "Ada" }], status: "proposed" };
it("permits a fresh, open handoff only from its named coordinator", () => {
  expect(canDelegate(record, "ada")).toBe(true);
  expect(canDelegate(record, "bob")).toBe(false);
  for (const status of ["completed", "cancelled", "in-review"])
    expect(canDelegate({ ...record, status }, "ada")).toBe(false);
  expect(canDelegate({ ...record, owner: [{ name: "user:ada" }] }, "ada")).toBe(
    false,
  );
  expect(canDelegate({ ...record, owner: [] }, "ada")).toBe(false);
});
it("requires a named record, a revision and explicit handoff approval", () => {
  const input = {
    roomId: "room",
    expectedUserId: "ada",
    assignment: {
      action: "start",
      instruction: "Review the decision",
      id: crypto.randomUUID(),
    },
  };
  expect(
    assignmentRequest.safeParse({
      ...input,
      origin: { id: "r", confirmed: true, hash: "revision" },
    }).success,
  ).toBe(true);
  expect(
    assignmentRequest.safeParse({
      ...input,
      origin: { id: "r", hash: "revision" },
    }).success,
  ).toBe(false);
});
