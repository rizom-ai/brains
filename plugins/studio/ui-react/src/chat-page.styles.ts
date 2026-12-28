import * as stylex from "@stylexjs/stylex";
export const chatPageStyles: Record<
  "page" | "bar" | "body" | "hidden" | "notice" | "held",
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
  // Above the conversation, in line with what is said in it.
  notice: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: 8,
    flexShrink: 0,
    paddingBlock: 12,
    paddingInline: { default: 24, "@media (max-width: 640px)": 16 },
  },
  held: { margin: 0, fontSize: 14 },
  body: { flex: 1, minHeight: 0, overflow: "auto" },
});
