import { describe, expect, it } from "bun:test";
import {
  opportunityMetadataSchema,
  opportunitySuggestionSchema,
  suggestionOf,
} from "../src/schema";

const watch = {
  title: "Open Knowledge Fellowship",
  kind: "fellowship",
  status: "watch",
  applicant: "foundation",
};

const suggestion = {
  suggestedCall: "go",
  suggestedReason:
    "Matches two pursued records; deadline leaves time to draft.",
  suggestedFit:
    "The foundation's commons work fits the fellowship's open tools focus.",
  suggestionBasis: "a1b2c3d4e5f60718",
  suggestionPreparedAt: "2026-12-11T12:00:00.000Z",
};

describe("a prepared suggestion", () => {
  it("is kept on the record as plain header fields: call, reason, fit, basis and when", () => {
    const parsed = opportunityMetadataSchema.parse({ ...watch, ...suggestion });
    expect(suggestionOf(parsed)).toEqual({
      suggestedCall: "go",
      suggestedReason: suggestion.suggestedReason,
      suggestedFit: suggestion.suggestedFit,
      suggestionBasis: suggestion.suggestionBasis,
      suggestionPreparedAt: suggestion.suggestionPreparedAt,
    });
  });

  it("is optional, and only whole", () => {
    const bare = opportunityMetadataSchema.parse(watch);
    expect(suggestionOf(bare)).toBeUndefined();
    const half = opportunityMetadataSchema.parse({
      ...watch,
      suggestedCall: "go",
    });
    expect(suggestionOf(half)).toBeUndefined();
  });

  it("calls go or pass, nothing else, and needs every part", () => {
    expect(
      opportunitySuggestionSchema.safeParse({
        ...suggestion,
        suggestedCall: "won",
      }).success,
    ).toBe(false);
    expect(
      opportunityMetadataSchema.safeParse({ ...watch, suggestedCall: "won" })
        .success,
    ).toBe(false);
    for (const missing of Object.keys(suggestion)) {
      const rest = Object.fromEntries(
        Object.entries(suggestion).filter(([key]) => key !== missing),
      );
      expect(opportunitySuggestionSchema.safeParse(rest).success).toBe(false);
    }
  });
});

describe("a pass theme", () => {
  it("is kept beside the reason a record was passed for", () => {
    const parsed = opportunityMetadataSchema.parse({
      ...watch,
      status: "passed",
      passedReason: "US entities only",
      passedTheme: "Eligibility or geography",
    });
    expect(parsed.passedTheme).toBe("Eligibility or geography");
  });

  it("is optional", () => {
    expect(
      opportunityMetadataSchema.parse({
        ...watch,
        status: "passed",
        passedReason: "Too small",
      }).passedTheme,
    ).toBeUndefined();
  });
});
