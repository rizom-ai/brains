import { describe, expect, test } from "bun:test";
import { paperstageAction } from "../src/metadata";

const leadingTo = (actionHref: string): ReturnType<typeof paperstageAction> =>
  paperstageAction({ actionLabel: "Write one", actionHref });

describe("a paperstage's action", () => {
  test.each([
    "/write",
    "https://example.com/book",
    "mailto:hello@example.com",
    "tel:+31201234567",
  ])("leads to %s", (href) => {
    expect(leadingTo(href)).toEqual({ label: "Write one", href });
  });

  test.each([
    "javascript:window.ran=true",
    " JavaScript:window.ran=true",
    "data:text/html,<script>window.ran=true</script>",
  ])("runs nothing: %s is no place to lead to", (href) => {
    expect(leadingTo(href)).toBeNull();
  });
});
