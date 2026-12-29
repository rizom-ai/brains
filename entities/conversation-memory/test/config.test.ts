import { describe, expect, it } from "bun:test";
import { summaryConfigSchema } from "../src";

describe("conversation memory's configuration", () => {
  it("proposes no comments unless a brain turns them on", () => {
    expect(summaryConfigSchema.parse({}).captureComments).toBe(false);
    expect(
      summaryConfigSchema.parse({ captureComments: true }).captureComments,
    ).toBe(true);
  });

  it("picks up no insights unless a brain turns them on", () => {
    expect(summaryConfigSchema.parse({}).captureInsights).toBe(false);
    expect(
      summaryConfigSchema.parse({ captureInsights: true }).captureInsights,
    ).toBe(true);
  });
});
