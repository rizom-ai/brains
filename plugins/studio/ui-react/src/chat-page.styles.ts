import * as stylex from "@stylexjs/stylex";
export const chatPageStyles: Record<
  "page" | "bar" | "body" | "hidden",
  stylex.StyleXStyles
> = stylex.create({
  hidden: { display: "none" },
  page: {
    minWidth: 0,
    minHeight: 0,
    display: "flex",
    flexDirection: "column",
    overflow: "auto",
    backgroundColor: "var(--console-card)",
  },
  bar: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    justifyContent: "space-between",
    paddingBlock: 8,
    paddingInline: 16,
    flexShrink: 0,
    flexWrap: "wrap",
  },
  body: { flex: 1, minHeight: 0, overflow: "auto" },
});
