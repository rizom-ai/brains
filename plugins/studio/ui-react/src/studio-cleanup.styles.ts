import * as stylex from "@stylexjs/stylex";
const phone = "@media (max-width: 720px)";
type Part =
  | "page"
  | "intro"
  | "icon"
  | "title"
  | "detail"
  | "panel"
  | "row"
  | "columns"
  | "selected"
  | "name"
  | "check"
  | "keep"
  | "date"
  | "compare"
  | "bar"
  | "pair"
  | "part"
  | "partHead"
  | "uses"
  | "moreUses"
  | "list"
  | "summary"
  | "outcome"
  | "wide"
  | "narrow"
  | "help"
  | "item";
export const cleanupStyles: Record<Part, stylex.StyleXStyles> = stylex.create({
  page: {
    width: "100%",
    maxWidth: 1060,
    marginInline: "auto",
    minWidth: 0,
    boxSizing: "border-box",
    paddingBottom: 90,
    fontSize: 15,
    lineHeight: 1.5,
    overflowWrap: "anywhere",
    color: "var(--console-text)",
  },
  intro: { display: "flex", gap: 16, alignItems: "center", marginBlock: 22 },
  icon: {
    width: 55,
    height: 52,
    color: "var(--console-text)",
    flexShrink: 0,
    display: { default: "block", [phone]: "none" },
  },
  title: {
    fontFamily: "var(--console-display)",
    fontWeight: 600,
    letterSpacing: "-0.025em",
    fontSize: { default: 23, [phone]: 20 },
    lineHeight: 1.25,
    margin: 0,
  },
  detail: { color: "var(--console-text-muted)", fontSize: 14, marginBlock: 4 },
  panel: {
    borderRadius: 10,
    borderColor: "var(--console-rule-strong)",
    borderWidth: 1,
    borderStyle: "solid",
    overflow: "hidden",
    marginBottom: 20,
  },
  row: {
    display: "grid",
    gridTemplateColumns: {
      default: "minmax(150px,1.6fr) minmax(98px,1fr) minmax(108px,1fr) 88px",
      [phone]: "1fr auto",
    },
    alignItems: "center",
    paddingBlock: 12,
    paddingInline: { default: 18, [phone]: 12 },
    borderBottomColor: "var(--console-rule)",
    borderBottomStyle: "solid",
    borderBottomWidth: 1,
    columnGap: 12,
    rowGap: 6,
  },
  columns: {
    fontSize: 13,
    fontWeight: 550,
    color: "var(--console-text-muted)",
    backgroundColor: "var(--console-card-soft)",
    paddingBlock: 6,
  },
  selected: { backgroundColor: "var(--console-accent-soft)" },
  name: {
    display: "flex",
    alignItems: "center",
    gap: 13,
    cursor: "pointer",
    minHeight: 32,
    minWidth: 0,
  },
  check: {
    width: 17,
    height: 17,
    margin: 0,
    flexShrink: 0,
    cursor: "pointer",
    accentColor: "var(--console-accent)",
  },
  keep: { color: "var(--console-ok)", fontWeight: 550 },
  date: {
    fontVariantNumeric: "tabular-nums",
    fontSize: 14,
    gridColumn: { default: "auto", [phone]: "1 / -1" },
    paddingInlineStart: { default: 0, [phone]: 30 },
  },
  compare: { gridColumn: { default: "4", [phone]: "2" }, gridRow: "1" },
  bar: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    flexWrap: "wrap",
    paddingInline: 16,
    paddingBlock: 14,
    backgroundColor: "var(--console-card-soft)",
  },
  pair: {
    display: "grid",
    gridTemplateColumns: { default: "repeat(2,minmax(0,1fr))", [phone]: "1fr" },
    gap: 16,
    padding: 18,
    borderBottomColor: "var(--console-rule)",
    borderBottomStyle: "solid",
    borderBottomWidth: 1,
  },
  part: {
    paddingBlock: 20,
    borderBottomColor: "var(--console-rule)",
    borderBottomStyle: "solid",
    borderBottomWidth: 1,
  },
  partHead: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 14,
    flexWrap: "wrap",
  },
  item: {
    marginTop: 12,
    borderTopColor: "var(--console-rule)",
    borderTopStyle: "solid",
    borderTopWidth: 1,
    paddingTop: 12,
  },
  uses: {
    display: "grid",
    gap: 12,
    marginTop: 12,
  },
  moreUses: {
    display: "flex",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 12,
    marginTop: 14,
    color: "var(--console-text-muted)",
    fontSize: 14,
  },
  list: {
    paddingInlineStart: 20,
    maxHeight: "32dvh",
    overflowY: "auto",
    overflowWrap: "anywhere",
    fontSize: 14,
  },
  summary: { fontSize: 18, fontWeight: 600, lineHeight: 1.3, margin: 0 },
  outcome: {
    padding: 16,
    backgroundColor: "var(--console-accent-soft)",
    borderRadius: 8,
    marginBlock: 16,
  },
  help: {
    marginTop: 24,
    fontSize: 14,
    color: "var(--console-text-muted)",
    cursor: "pointer",
  },
  wide: { display: { default: "initial", [phone]: "none" } },
  narrow: { display: { default: "none", [phone]: "initial" } },
});
