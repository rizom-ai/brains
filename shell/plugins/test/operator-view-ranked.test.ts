import { describe, expect, it } from "bun:test";
import { safeParseRuntimeStudioOperatorView } from "../src";

const options = { actions: [], permission: "admin" as const };

// Traffic's page: the period a switch in the head, what was read as bars, and
// where readers are as chips.
describe("a view read as shares", () => {
  it("puts one choice in the head as a switch", () => {
    const parsed = safeParseRuntimeStudioOperatorView(
      {
        title: "Traffic",
        headQuery: {
          key: "days",
          label: "Period",
          value: "30",
          options: [
            { value: "7", label: "7 days" },
            { value: "30", label: "30 days" },
          ],
        },
        blocks: [],
      },
      options,
    );
    expect(parsed).toStrictEqual({
      success: true,
      data: {
        title: "Traffic",
        headQuery: {
          key: "days",
          label: "Period",
          value: "30",
          options: [
            { value: "7", label: "7 days" },
            { value: "30", label: "30 days" },
          ],
        },
        blocks: [],
      },
    });
  });

  it("reads a list as ranked bars or as chips, with what its counts count", () => {
    for (const presentation of ["ranked", "chips"] as const) {
      const parsed = safeParseRuntimeStudioOperatorView(
        {
          blocks: [
            {
              type: "list",
              id: "referrers",
              empty: "No referrers.",
              presentation,
              unit: "%",
              items: [{ id: "linkedin.com", title: "linkedin.com", count: 38 }],
            },
          ],
        },
        options,
      );
      expect(parsed.success && parsed.data.blocks[0]).toMatchObject({
        presentation,
        unit: "%",
      });
    }
  });
});
