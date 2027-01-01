import { describe, expect, it } from "bun:test";
import {
  entityGroupingSchema,
  GROUPING_MAX_PAGE_LIMIT,
  groupingUsageSelectionSchema,
} from "../src/entity-grouping";

describe("shared grouping contracts", () => {
  it("rejects duplicate types before a definition reaches the registry", () => {
    const grouping = {
      key: "series",
      label: "Series",
      field: "series",
      types: ["note"],
    };
    expect(entityGroupingSchema.parse(grouping)).toEqual(grouping);
    expect(
      entityGroupingSchema.safeParse({ ...grouping, types: ["note", "note"] })
        .success,
    ).toBe(false);
  });

  it("keeps only the grouping and its bounded exact values on the wire", () => {
    expect(
      groupingUsageSelectionSchema.parse({
        grouping: "series",
        entityTypes: ["note"],
        visibilityScope: "restricted",
        keptTargets: [],
      }),
    ).toEqual({ grouping: "series", values: [] });
    const values = Array<string>(GROUPING_MAX_PAGE_LIMIT).fill(" Text ");
    expect(
      groupingUsageSelectionSchema.parse({ grouping: "series", values }).values,
    ).toEqual(values);
    expect(
      groupingUsageSelectionSchema.safeParse({
        grouping: "series",
        values: [...values, "extra"],
      }).success,
    ).toBe(false);
  });
});
