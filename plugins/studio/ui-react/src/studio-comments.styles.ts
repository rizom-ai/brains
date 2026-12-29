import * as stylex from "@stylexjs/stylex";

const UI = "var(--console-ui)";
const DISPLAY = "var(--console-display)";

/** Comments beside the editor: threads on passages of the open entry. */
export const commentStyles: Record<
  | "count"
  | "list"
  | "empty"
  | "notice"
  | "card"
  | "cardActive"
  | "cardLost"
  | "cardProposed"
  | "proposals"
  | "proposalsHead"
  | "source"
  | "quote"
  | "lost"
  | "remarks"
  | "remark"
  | "who"
  | "when"
  | "said"
  | "write"
  | "input"
  | "actions"
  | "spacer"
  | "error"
  | "resolved"
  | "resolvedHead"
  | "resolvedBy",
  stylex.StyleXStyles
> = stylex.create({
  count: {
    paddingInline: 8,
    borderRadius: 999,
    fontSize: 12,
    fontWeight: 600,
    color: "var(--console-accent-text)",
    backgroundColor: "var(--console-accent-soft)",
  },
  list: {
    flexGrow: 1,
    minHeight: 0,
    overflowY: "auto",
    display: "flex",
    flexDirection: "column",
    gap: 12,
    padding: 16,
  },
  empty: {
    margin: 0,
    fontSize: 14,
    lineHeight: 1.5,
    color: "var(--console-text-muted)",
  },
  notice: {
    margin: 0,
    paddingBlock: 8,
    paddingInline: 16,
    fontSize: 13,
    color: "var(--console-text-muted)",
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: "var(--console-rule)",
  },
  card: {
    display: "flex",
    flexDirection: "column",
    gap: 10,
    padding: 12,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "var(--console-rule)",
    borderRadius: 10,
    backgroundColor: "var(--console-card)",
    fontFamily: UI,
  },
  cardActive: {
    borderColor: "var(--console-accent)",
    boxShadow: "0 0 0 1px var(--console-accent)",
  },
  cardLost: { borderStyle: "dashed" },
  // The passage, as a way to it: pressing it shows where it is.
  quote: {
    margin: 0,
    padding: 0,
    paddingInlineStart: 10,
    borderWidth: 0,
    borderInlineStartWidth: 3,
    borderStyle: "solid",
    borderColor: "var(--console-warn)",
    backgroundColor: "transparent",
    color: "var(--console-text-muted)",
    fontFamily: DISPLAY,
    fontSize: 13.5,
    fontStyle: "italic",
    lineHeight: 1.45,
    textAlign: "start",
    cursor: "pointer",
  },
  lost: {
    margin: 0,
    fontSize: 13,
    lineHeight: 1.45,
    color: "var(--console-text-muted)",
  },
  remarks: {
    listStyleType: "none",
    margin: 0,
    padding: 0,
    display: "flex",
    flexDirection: "column",
    gap: 10,
  },
  remark: { display: "flex", flexDirection: "column", gap: 2 },
  who: { fontSize: 13, fontWeight: 600, color: "var(--console-text)" },
  when: {
    marginInlineStart: 6,
    fontSize: 12,
    fontWeight: 400,
    color: "var(--console-text-dim)",
  },
  said: {
    margin: 0,
    fontSize: 14,
    lineHeight: 1.5,
    color: "var(--console-text)",
    whiteSpace: "pre-wrap",
    overflowWrap: "anywhere",
  },
  write: { display: "flex", flexDirection: "column", gap: 8 },
  input: {
    boxSizing: "border-box",
    width: "100%",
    minHeight: 40,
    paddingBlock: 8,
    paddingInline: 10,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "var(--console-rule-strong)",
    borderRadius: 8,
    backgroundColor: "var(--console-bg)",
    color: "var(--console-text)",
    fontFamily: UI,
    // 16px where a touch browser would zoom into a smaller field.
    fontSize: { default: 14, "@media (max-width: 900px)": 16 },
    lineHeight: 1.45,
    resize: "vertical",
  },
  actions: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 },
  spacer: { marginInlineStart: "auto" },
  error: { margin: 0, fontSize: 13, color: "var(--console-err)" },
  resolved: { display: "flex", flexDirection: "column", gap: 12 },
  proposals: { display: "flex", flexDirection: "column", gap: 12 },
  proposalsHead: {
    margin: 0,
    fontSize: 13,
    fontWeight: 600,
    color: "var(--console-text-muted)",
  },
  // Not a thread yet: outlined, not filled.
  cardProposed: { backgroundColor: "transparent" },
  source: {
    margin: 0,
    fontSize: 12.5,
    color: "var(--console-text-dim)",
  },
  resolvedHead: {
    fontSize: 13,
    fontWeight: 600,
    color: "var(--console-text-muted)",
    cursor: "pointer",
  },
  resolvedBy: {
    margin: 0,
    fontSize: 12.5,
    color: "var(--console-text-dim)",
  },
});
