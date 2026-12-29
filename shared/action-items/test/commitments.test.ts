import { expect, it } from "bun:test";
import {
  actionItemMetadataSchema,
  actionItemStoredMetadataSchema,
} from "../src/schema";
it("keeps explicit commitment and dependency metadata without opting ordinary cards in", () => {
  const ordinary = {
    origin: "board",
    capturedAt: "2026-12-01T12:00:00Z",
    status: "open",
  };
  const extra = {
    commitment: true,
    dependsOn: ["prepare", "review"],
    milestone: "launch",
  };
  for (const schema of [
    actionItemMetadataSchema,
    actionItemStoredMetadataSchema,
  ]) {
    expect(schema.parse(ordinary)).not.toHaveProperty("commitment");
    expect(schema.parse({ ...ordinary, ...extra })).toMatchObject(extra);
    expect(
      schema.safeParse({ ...ordinary, dependsOn: ["same", "same"] }).success,
    ).toBe(false);
    expect(schema.safeParse({ ...ordinary, dependsOn: [" "] }).success).toBe(
      false,
    );
  }
});
