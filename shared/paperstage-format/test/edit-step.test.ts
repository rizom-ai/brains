import { describe, expect, it } from "bun:test";
import { EDIT_STEP_SCRIPT } from "../src/paperstage-script";

function clicked(
  href: string,
  position: number,
  selector = "a.ps-action",
): string {
  const link = { href };
  const document = {
    addEventListener(type: string, run: (event: unknown) => void): void {
      expect(type).toBe("click");
      run({
        target: { closest: (s: string) => (s === selector ? link : null) },
      });
    },
  };
  new Function("document", "window", "location", EDIT_STEP_SCRIPT)(
    document,
    { paperstage: { position } },
    { origin: "https://paperstage.tech" },
  );
  return link.href;
}

describe("editing from a presentation", () => {
  it("uses the one-based step the reader is on, including after returning", () => {
    const action = "https://paperstage.tech/write?from=paperstage";
    const later = clicked(action, 3);
    expect(later).toBe(`${action}&step=4`);
    expect(clicked(later, 0)).toBe(`${action}&step=1`);
  });

  it("does not change another action, an outside link or an authored link", () => {
    for (const url of [
      "https://example.org/write?from=demo",
      "https://paperstage.tech/write",
      "https://paperstage.tech/elsewhere?from=demo",
    ]) {
      expect(clicked(url, 2)).toBe(url);
    }
    const authored = "https://paperstage.tech/write?from=paperstage&step=4";
    expect(clicked(authored, 7, "a")).toBe(authored);
  });
});
