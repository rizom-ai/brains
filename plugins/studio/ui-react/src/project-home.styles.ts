import * as stylex from "@stylexjs/stylex";

const narrow = "@media (max-width: 900px)";
const phone = "@media (max-width: 640px)";
export const home: Record<
  | "page"
  | "talking"
  | "frame"
  | "view"
  | "heading"
  | "headline"
  | "views"
  | "eyebrow"
  | "small"
  | "intro"
  | "section"
  | "summary"
  | "row"
  | "columns"
  | "rowTitle"
  | "link"
  | "rowLink"
  | "stack"
  | "line"
  | "proposal"
  | "pick"
  | "assign"
  | "person"
  | "avatar"
  | "spread"
  | "split"
  | "task"
  | "next"
  | "step"
  | "bar"
  | "taskTitle"
  | "divider"
  | "sidebar"
  | "empty"
  | "form"
  | "subheading"
  | "wrap"
  | "board"
  | "column"
  | "card",
  stylex.StyleXStyles
> = stylex.create({
  board: {
    display: "grid",
    gridTemplateColumns: {
      default: "repeat(3, minmax(0, 1fr))",
      [narrow]: "minmax(0, 1fr)",
    },
    alignItems: "start",
    gap: 24,
    marginTop: 28,
  },
  column: { display: "grid", gridTemplateColumns: "minmax(0,1fr)", gap: 10 },
  card: {
    display: "grid",
    gridTemplateColumns: "minmax(0,1fr)",
    gap: 7,
    padding: 14,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "var(--console-rule)",
    borderRadius: 8,
    backgroundColor: "var(--console-card)",
  },
  // Dock Ask in the available workspace, below the Studio header. The
  // panel supplies its own width and becomes a full-screen sheet on mobile.
  frame: {
    display: { default: "flex", "@media (max-width: 640px)": "block" },
    height: { default: "100%", "@media (max-width: 640px)": "auto" },
  },
  talking: {
    containerType: {
      default: "inline-size",
      "@media (max-width: 900px)": "normal",
    },
    "@media (min-width: 901px)": {
      paddingInline: "clamp(16px, 10vw - 90px, 44px)",
    },
  },
  page: {
    boxSizing: "border-box",
    minWidth: 0,
    "@media (min-width: 641px)": { flex: 1, overflowY: "auto" },
    maxWidth: 1260,
    marginInline: "auto",
    paddingBlock: 38,
    paddingInline: 44,
    fontFamily: "var(--console-ui)",
    color: "var(--console-text)",
    fontSize: 15,
    lineHeight: 1.45,
    overflowWrap: "anywhere",
    [narrow]: { paddingInline: 24 },
    [phone]: { paddingInline: 16, paddingTop: 22 },
  },
  heading: {
    fontFamily: "var(--console-display)",
    fontWeight: 600,
    letterSpacing: "-0.05em",
    fontSize: 40,
    lineHeight: 1.08,
    margin: 0,
    [phone]: { fontSize: 30 },
  },
  headline: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 12,
    marginTop: 6,
  },
  eyebrow: {
    fontFamily: "var(--console-mono)",
    fontSize: 12,
    fontWeight: 600,
    letterSpacing: "0.07em",
    textTransform: "uppercase",
    color: "var(--console-text-muted)",
    margin: 0,
  },
  small: { fontSize: 13, color: "var(--console-text-muted)", margin: 0 },
  intro: {
    color: "var(--console-text-muted)",
    marginTop: 8,
    marginBottom: 16,
    maxWidth: 720,
  },
  section: {
    marginTop: 36,
    [phone]: { ":is(details)": { marginTop: 14 } },
  },
  summary: {
    cursor: "pointer",
    paddingBlock: { default: 0, [phone]: 11, "@media (pointer: coarse)": 11 },
    color: { default: "inherit", ":hover": "var(--console-accent-text)" },
  },
  row: {
    display: "grid",
    gridTemplateColumns:
      "minmax(0,1.5fr) minmax(0,1fr) minmax(0,1.25fr) minmax(0,1.65fr) minmax(0,1fr)",
    alignItems: "center",
    gap: 22,
    borderBottomColor: "var(--console-rule)",
    borderBottomStyle: "solid",
    borderBottomWidth: 1,
    paddingBlock: 22,
    [narrow]: { gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", gap: 14 },
    [phone]: { gridTemplateColumns: "minmax(0,1fr)", gap: 10 },
  },
  columns: { paddingBlock: 10, [narrow]: { display: "none" } },
  rowTitle: {
    fontSize: 19,
    fontWeight: 600,
    letterSpacing: "-0.025em",
    lineHeight: 1.2,
    marginBottom: 5,
  },
  link: {
    color: { default: "inherit", ":hover": "var(--console-accent-text)" },
    textDecoration: {
      default: "none",
      ":hover": "underline",
      "@media (pointer: coarse)": "underline",
    },
    textUnderlineOffset: 3,
  },
  // Only standalone links can borrow space from the row's padding. Inline
  // links inside sentences must not cover the text on adjacent lines.
  rowLink: {
    display: { default: null, "@media (pointer: coarse)": "block" },
    "@media (pointer: coarse)": {
      minHeight: 44,
      paddingBlock: 11,
      marginBlock: -5,
    },
  },
  stack: { display: "grid", gridTemplateColumns: "minmax(0,1fr)", gap: 7 },
  views: {
    marginBlock: 16,
    paddingBlock: 6,
    borderBlockEndWidth: 1,
    borderBlockEndStyle: "solid",
    borderBlockEndColor: "var(--console-rule)",
    gap: { default: "2px 6px", "@media (max-width: 640px)": 2 },
  },
  view: {
    paddingInline: {
      default: 14,
      "@media (max-width: 640px)": 8,
      "@media (max-width: 380px)": 5,
    },
  },
  line: { display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" },
  proposal: {
    display: "grid",
    gridTemplateColumns: "32px minmax(0, 1fr)",
    alignItems: "center",
    gap: 8,
  },
  pick: {
    width: 28,
    height: 28,
    margin: 0,
    accentColor: "var(--console-accent)",
  },
  assign: { width: "auto", maxWidth: "100%", [phone]: { minHeight: 44 } },
  person: {
    display: "inline-flex",
    alignItems: "center",
    gap: 7,
    fontSize: 14,
  },
  avatar: {
    display: "inline-grid",
    placeItems: "center",
    borderRadius: "50%",
    backgroundColor: "var(--console-accent-soft)",
    color: "var(--console-accent-text)",
    width: 29,
    height: 29,
    fontWeight: 600,
    flexShrink: 0,
  },
  spread: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 14,
  },
  split: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1.85fr) minmax(0, 1fr)",
    gap: 48,
    marginTop: 28,
    [narrow]: { gap: 28 },
    [phone]: { gridTemplateColumns: "minmax(0,1fr)" },
    "@container (max-width: 720px)": {
      gridTemplateColumns: "minmax(0,1fr)",
      gap: 28,
    },
  },
  task: {
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: "var(--console-rule)",
    paddingBlock: 15,
  },
  next: {
    borderRadius: 12,
    backgroundColor: "var(--console-card-soft)",
    padding: 20,
  },
  step: {
    fontWeight: 600,
    fontSize: 21,
    lineHeight: 1.2,
    letterSpacing: "-0.02em",
    marginTop: 5,
  },
  bar: {
    display: "block",
    width: "100%",
    height: 9,
    borderRadius: 3,
    overflow: "hidden",
  },
  taskTitle: { fontSize: 16, fontWeight: 500 },
  divider: {
    borderTopColor: "var(--console-rule)",
    borderTopStyle: "solid",
    borderTopWidth: 1,
    marginTop: 14,
  },
  sidebar: { display: "flex", flexDirection: "column", gap: 26 },
  empty: { fontSize: 16, color: "var(--console-text-muted)", paddingBlock: 20 },
  form: { maxWidth: 560, marginTop: { default: 24, [phone]: 0 } },
  subheading: { margin: 0, fontWeight: 500, fontSize: 14 },
  wrap: { minWidth: 0 },
});
