import * as stylex from "@stylexjs/stylex";

export const rankedStyles: Record<
  | "list"
  | "row"
  | "line"
  | "title"
  | "count"
  | "track"
  | "bar"
  | "chips"
  | "chip"
  | "chipCount",
  stylex.StyleXStyles
> = stylex.create({
  list: {
    listStyle: "none",
    margin: 0,
    padding: 0,
    display: "grid",
    gap: 14,
    minWidth: 0,
  },
  // The row is its link's target: a finger tall, its bar under its title.
  row: {
    position: "relative",
    display: "grid",
    gap: 6,
    minWidth: 0,
    minHeight: { default: null, "@media (max-width: 640px)": 44 },
    alignContent: "center",
  },
  line: {
    display: "flex",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: 12,
    minWidth: 0,
  },
  title: {
    minWidth: 0,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    fontFamily: "var(--console-ui)",
    fontSize: 14,
    color: "var(--console-text)",
  },
  count: {
    flexShrink: 0,
    fontFamily: "var(--console-mono)",
    fontSize: 12,
    fontVariantNumeric: "tabular-nums",
    color: "var(--console-text-muted)",
  },
  track: {
    height: 4,
    borderRadius: 999,
    overflow: "hidden",
    backgroundColor: "var(--console-rule)",
  },
  bar: {
    height: "100%",
    borderRadius: 999,
    backgroundColor: "var(--console-accent)",
  },
  chips: {
    listStyle: "none",
    margin: 0,
    padding: 0,
    display: "flex",
    flexWrap: "wrap",
    gap: 8,
  },
  chip: {
    display: "inline-flex",
    alignItems: "baseline",
    gap: 6,
    paddingBlock: 4,
    paddingInline: 10,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "var(--console-rule-strong)",
    borderRadius: 999,
    fontFamily: "var(--console-ui)",
    fontSize: 13,
    color: "var(--console-text)",
  },
  chipCount: {
    fontFamily: "var(--console-mono)",
    fontSize: 11,
    color: "var(--console-text-muted)",
  },
});
