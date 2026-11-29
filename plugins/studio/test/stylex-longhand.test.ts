import { describe, expect, it } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/*
 * StyleX drops a shorthand border or outline ("1px solid …"), so the rule
 * never draws, whether written plain or per state: tag chips without their border, rules missing under tabs,
 * focus rings falling back to the browser's. Styles spell them out.
 */
const root = join(import.meta.dir, "../ui-react/src");
const shorthand =
  /^\s*(border|borderTop|borderBottom|borderLeft|borderRight|outline):\s*("\d|\{)/m;

describe("StyleX borders and outlines", () => {
  it("are written longhand, so they draw", () => {
    const offenders = readdirSync(root)
      .filter((name) => name.endsWith(".styles.ts"))
      .filter((name) => shorthand.test(readFileSync(join(root, name), "utf8")));
    expect(offenders).toEqual([]);
  });
});
