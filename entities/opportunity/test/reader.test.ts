import { describe, expect, it } from "bun:test";
import { opportunity } from "../src/opportunity";

describe("an opportunity to a reader", () => {
  it("names what it is and where it stands, never the brain's suggestions or linked entries", () => {
    const keys = opportunity.reader?.fields?.map((field) => field.key);
    expect(keys).toEqual([
      "kind",
      "status",
      "organization",
      "amount",
      "deadline",
      "decisionBy",
      "nextStep",
      "url",
    ]);
    expect(opportunity.reader?.fields?.[1]).toMatchObject({
      label: "Status",
      values: { in: "In", watch: "Watch" },
    });
  });
});
