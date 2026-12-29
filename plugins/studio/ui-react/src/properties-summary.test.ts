import { describe, expect, it } from "bun:test";
import { propertiesSummary } from "./properties-summary";

const field = (
  label: string,
  widget = "string",
): { name: string; label: string; widget: string } => ({
  name: label.toLowerCase(),
  label,
  widget,
});

describe("the summary of an entry's properties", () => {
  it("names the fields a person sees, never the hidden ones", () => {
    expect(
      propertiesSummary([
        field("Default hash", "hidden"),
        field("Strengths"),
        field("Weaknesses"),
      ]),
    ).toBe("Strengths · Weaknesses");
  });

  it("names every field up to four, then says how many more", () => {
    expect(
      propertiesSummary(
        ["Strengths", "Weaknesses", "Opportunities", "Threats"].map((label) =>
          field(label),
        ),
      ),
    ).toBe("Strengths · Weaknesses · Opportunities · Threats");
    expect(
      propertiesSummary(
        ["One", "Two", "Three", "Four", "Five", "Six"].map((label) =>
          field(label),
        ),
      ),
    ).toBe("One · Two · Three · and 3 more");
  });
});
