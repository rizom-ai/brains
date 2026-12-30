import * as stylex from "@stylexjs/stylex";

/** One line per notice, on a band of its own under the top bar. */
export const noticeStyles: Record<
  "band" | "line" | "message" | "actions",
  stylex.StyleXStyles
> = stylex.create({
  // Where the page itself scrolls, a notice stays in view: at the top, or on
  // a phone under the top bar that stays there too.
  band: {
    position: "sticky",
    top: {
      default: 0,
      "@media (max-width: 640px)": "calc(56px + env(safe-area-inset-top))",
    },
    zIndex: 39,
    flex: "0 0 auto",
  },
  line: {
    display: "flex",
    alignItems: "center",
    columnGap: 12,
    paddingBlock: 6,
    paddingInlineStart: "max(18px, env(safe-area-inset-left))",
    paddingInlineEnd: "max(10px, env(safe-area-inset-right))",
    backgroundColor: "var(--console-card)",
    color: "var(--console-text)",
    borderStyle: "solid",
    borderColor: "var(--console-rule-strong)",
    borderInlineWidth: 0,
    borderBottomWidth: 1,
    // Up to 900px the top bar draws this rule itself.
    borderTopWidth: {
      default: 0,
      ":first-child": { default: 0, "@media (min-width: 901px)": 1 },
    },
  },
  message: {
    minWidth: 0,
    margin: 0,
    fontSize: 14,
    overflowWrap: "anywhere",
  },
  actions: { display: "flex", flex: "0 0 auto" },
});
