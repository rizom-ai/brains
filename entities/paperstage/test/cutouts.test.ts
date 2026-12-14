import { expect, test } from "bun:test";
import { parsePaperstage } from "@brains/paperstage-format";
import { cutoutIds } from "../src/lib/cutouts";

test("a later drawing is resolved once, like the opening, across both faces", () => {
  const model = parsePaperstage(`<!-- .actor: id="light" src="star" keep -->

## Day or night

<!-- .screen: role="counter" -->
<!-- .change: light src="sun" -->

<!-- .back -->

<!-- .change: light src="moon" -->
<!-- .change: light beat="1" src="star" -->
<!-- .change: light beat="2" src="https://example.com/elsewhere.png" -->`);
  expect(model.warnings).toEqual([]);
  expect(cutoutIds(model)).toEqual(["star", "sun", "moon"]);
});
