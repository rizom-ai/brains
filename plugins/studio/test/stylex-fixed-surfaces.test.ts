import { describe, expect, it } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/*
 * A fixed surface sits over scrolling content. The soft tints are translucent
 * in some themes (rizom and rizom-ai draw them at 4%), so a fixed surface
 * painted only with one lets the page show through: on a phone the tab bar's
 * labels collided with the column headings scrolling under it.
 */
const root = join(import.meta.dir, "../ui-react/src");
const translucentTint =
  /backgroundColor:\s*"var\(--console-(card-soft|accent-soft)\)"/;

/** Each top-level style block of a StyleX `create` call, by name. */
function styleBlocks(source: string): Array<[string, string]> {
  return source
    .split(/\n {2}(?=\w+: \{)/)
    .slice(1)
    .map((block): [string, string] => [
      block.slice(0, block.indexOf(":")),
      block,
    ]);
}

describe("Fixed Studio surfaces", () => {
  it("are painted with an opaque background, not a translucent tint alone", () => {
    const offenders = readdirSync(root)
      .filter((name) => name.endsWith(".styles.ts"))
      .flatMap((name) =>
        styleBlocks(readFileSync(join(root, name), "utf8"))
          .filter(
            ([, block]) =>
              block.includes('position: "fixed"') &&
              translucentTint.test(block),
          )
          .map(([style]) => `${name}#${style}`),
      );
    expect(offenders).toEqual([]);
  });
});
