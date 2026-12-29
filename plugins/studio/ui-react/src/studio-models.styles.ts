import * as stylex from "@stylexjs/stylex";
const phone = "@media (max-width: 640px)";
type Name =
  | "task"
  | "title"
  | "current"
  | "wide"
  | "change"
  | "group"
  | "selection"
  | "choice"
  | "pending"
  | "progress"
  | "back";
export const models: Record<Name, stylex.StyleXStyles> = stylex.create({
  task: {
    display: "grid",
    gridTemplateColumns: "minmax(0,1fr) auto",
    alignItems: "center",
    columnGap: 16,
    rowGap: 8,
    paddingBlock: { default: 24, [phone]: 19 },
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: "var(--console-rule)",
  },
  title: {
    fontFamily: "var(--console-display)",
    fontWeight: 560,
    fontSize: { default: 23, [phone]: 20 },
    lineHeight: 1.25,
    margin: 0,
    color: "var(--console-text)",
  },
  current: {
    fontFamily: "var(--console-ui)",
    fontSize: 15,
    fontWeight: 550,
    lineHeight: 1.45,
    color: "var(--console-text)",
    overflowWrap: "anywhere",
  },
  wide: { gridColumn: "1 / -1", minWidth: 0, overflowWrap: "anywhere" },
  change: { gridColumn: "2", gridRow: "1 / 3", alignSelf: "center" },
  group: {
    fontFamily: "var(--console-ui)",
    fontSize: 13,
    fontWeight: 600,
    letterSpacing: 0.25,
    color: "var(--console-text-muted)",
    margin: "8px 0 0",
  },
  selection: {
    display: "flex",
    alignItems: "center",
    textAlign: "start",
    gap: 12,
    width: "100%",
    minWidth: 0,
    paddingInline: 14,
    paddingBlock: 14,
    borderStyle: "none",
    borderRadius: 9,
    backgroundColor: {
      default: "transparent",
      ":hover": "var(--console-accent-soft)",
      ":disabled": "transparent",
    },
    cursor: { default: "pointer", ":disabled": "default" },
    boxShadow: {
      default: "inset 0 0 0 1px var(--console-rule-strong)",
      ":focus-visible": "inset 0 0 0 2px var(--console-accent)",
    },
    color: "var(--console-text)",
  },
  choice: {
    fontFamily: "var(--console-ui)",
    fontWeight: 600,
    fontSize: 13,
    color: "var(--console-accent-text)",
  },
  pending: {
    display: "grid",
    gap: 8,
    borderLeftWidth: 3,
    borderLeftStyle: "solid",
    borderLeftColor: "var(--console-accent)",
    marginTop: 18,
    paddingInline: 16,
    paddingBlock: 14,
    backgroundColor: "var(--console-accent-soft)",
    overflowWrap: "anywhere",
  },
  progress: {
    display: "block",
    width: "100%",
    height: 6,
    accentColor: "var(--console-accent)",
    marginTop: 8,
  },
  back: { justifySelf: "start" },
});
