import { describe, expect, it } from "bun:test";
import {
  entityReadGrantOperationSchema,
  entitySharingTargetSchema,
} from "../src";

const target = {
  entityType: "note",
  entityId: "pricing",
  sharingKey: "3f0c2b1e-8a4d-4c6b-9e2f-1a2b3c4d5e6f",
};

describe("entity read grant contracts", () => {
  it("accepts a sharing target and both grant operations", () => {
    expect(entitySharingTargetSchema.parse(target)).toEqual(target);
    expect(
      entityReadGrantOperationSchema.parse({
        ...target,
        action: "grant",
        operationId: "op-1",
        personId: "person-1",
      }),
    ).toMatchObject({ action: "grant", personId: "person-1" });
    expect(
      entityReadGrantOperationSchema.parse({
        ...target,
        action: "revoke",
        operationId: "op-2",
        grantId: "grant-1",
      }),
    ).toMatchObject({ action: "revoke", grantId: "grant-1" });
  });

  it("refuses a non-UUID key, an empty id and unknown fields", () => {
    for (const bad of [
      { ...target, sharingKey: "not-a-uuid" },
      { ...target, entityId: "" },
      { ...target, extra: true },
    ])
      expect(entitySharingTargetSchema.safeParse(bad).success).toBe(false);
    expect(
      entityReadGrantOperationSchema.safeParse({
        ...target,
        action: "grant",
        operationId: "op-1",
      }).success,
    ).toBe(false);
  });
});
