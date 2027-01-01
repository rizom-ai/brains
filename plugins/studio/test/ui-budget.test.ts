import { describe, expect, it } from "bun:test";
import { checkStudioBundle } from "../scripts/ui-budget";

describe("Studio asset budgets", () => {
  it("counts shared and cyclic imports once and defers dynamic imports", () => {
    const shared = { path: "./shared.js", kind: "import-statement" } as const;
    const sizes = checkStudioBundle(
      {
        "./app.js": {
          bytes: 40,
          imports: [
            shared,
            { path: "./pane.js", kind: "import-statement" },
            { path: "./later.js", kind: "dynamic-import" },
          ],
        },
        "./shared.js": {
          bytes: 7,
          imports: [{ path: "./app.js", kind: "import-statement" }],
        },
        "./pane.js": { bytes: 20, imports: [shared] },
        "./later.js": { bytes: 1_000_000, imports: [shared] },
      },
      "app.js",
      "/*é*/",
    );
    expect(sizes).toEqual({ initialJs: 67, totalJs: 1_000_067, css: 6 });
  });

  it("refuses to undercount a missing static chunk", () => {
    expect(() =>
      checkStudioBundle(
        {
          "./app.js": {
            bytes: 1,
            imports: [{ path: "./lost.js", kind: "import-statement" }],
          },
        },
        "app.js",
        "",
      ),
    ).toThrow("./lost.js");
  });

  it("enforces each budget independently", () => {
    const measure = (bytes: number, deferred: number, css: number): void => {
      checkStudioBundle(
        {
          "./app.js": {
            bytes,
            imports: [{ path: "./later.js", kind: "dynamic-import" }],
          },
          "./later.js": { bytes: deferred, imports: [] },
        },
        "app.js",
        "a".repeat(css),
      );
    };
    expect(() => measure(1_000_001, 0, 0)).toThrow("initial JavaScript");
    expect(() => measure(1, 7_000_000, 0)).toThrow("all JavaScript");
    expect(() => measure(1, 0, 300_001)).toThrow("CSS");
  });
});
