import * as stylex from "@stylexjs/stylex";

const UI = "var(--console-ui)";
const DISPLAY = "var(--console-display)";
const closeControl = {
  flexShrink: 0,
  minWidth: 44,
  minHeight: 44,
  padding: 0,
  fontSize: 20,
  lineHeight: 1,
} as const;

/** Ask, docked beside the editor: the same Chat, about the open entry. */
export const askStyles: Record<
  | "toggleHead"
  | "toggleBar"
  | "row"
  | "grow"
  | "panel"
  | "head"
  | "title"
  | "about"
  | "clear"
  | "close"
  | "closeBeside"
  | "closed"
  | "who"
  | "whoSelect"
  | "thread"
  | "notice"
  | "starters"
  | "starter"
  | "toggleAlways"
  | "away"
  | "action"
  | "sees"
  | "tabs"
  | "tab"
  | "tabHere"
  | "begin"
  | "beginFoot"
  | "sub",
  stylex.StyleXStyles
> = stylex.create({
  // On a phone the head has no room; Ask moves to the bar below the writing.
  toggleHead: {
    display: { default: null, "@media (max-width: 640px)": "none" },
  },
  // Who only reads the entry has no bar below the writing.
  toggleAlways: {
    minHeight: { default: null, "@media (max-width: 640px)": 44 },
  },
  away: { display: "none" },
  action: { marginInlineStart: "auto", flexShrink: 0 },
  sees: {
    margin: 0,
    paddingInline: 16,
    paddingBlockStart: 8,
    fontSize: 13,
    color: "var(--console-text-muted)",
  },
  tabs: {
    display: "flex",
    gap: 6,
    paddingBlock: 8,
    paddingInline: 16,
    overflowX: "auto",
    flexShrink: 0,
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: "var(--console-rule)",
  },
  tab: {
    flexShrink: 0,
    minHeight: { default: 34, "@media (max-width: 900px)": 44 },
    paddingInline: 12,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "var(--console-rule-strong)",
    borderRadius: 8,
    backgroundColor: "transparent",
    color: "var(--console-text)",
    fontFamily: UI,
    fontSize: 14,
    fontWeight: 600,
    cursor: "pointer",
  },
  tabHere: {
    borderColor: "var(--console-accent)",
    backgroundColor: "var(--console-accent-soft)",
    color: "var(--console-accent-text)",
  },
  begin: {
    flexGrow: 1,
    minHeight: 0,
    overflowY: "auto",
    display: "flex",
    flexDirection: "column",
    gap: 12,
    padding: 16,
    fontSize: 14,
    lineHeight: 1.5,
  },
  beginFoot: { padding: 16 },
  sub: {
    display: "block",
    fontSize: 13,
    fontWeight: 400,
    color: "var(--console-text-muted)",
  },
  toggleBar: {
    display: { default: "none", "@media (max-width: 640px)": "inline-flex" },
    marginInlineStart: {
      default: "auto",
      ":is([data-studio-save-bar]:has([data-markdown-toggle]) > *)": 0,
    },
    minHeight: 44,
    minWidth: 44,
    paddingInline: { default: 11, "@media (max-width: 380px)": 7 },
    fontSize: { default: 15, "@media (max-width: 380px)": 14 },
    color: "var(--console-accent-text)",
  },
  row: { display: "flex", minWidth: 0, minHeight: 0, height: "100%" },
  grow: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    gridTemplateRows: "minmax(0, 1fr)",
    flexGrow: 1,
    minWidth: 0,
    minHeight: 0,
  },
  // With Ask closed the row draws no box: the editor lays out on its own.
  closed: { display: "contents" },
  panel: {
    boxSizing: "border-box",
    display: "flex",
    flexDirection: "column",
    flexShrink: 0,
    width: { default: 400, "@media (max-width: 900px)": "100%" },
    minHeight: 0,
    height: "100%",
    borderLeftWidth: { default: 1, "@media (max-width: 900px)": 0 },
    borderLeftStyle: "solid",
    borderLeftColor: "var(--console-rule)",
    backgroundColor: "var(--console-bg)",
    backgroundImage:
      "linear-gradient(var(--console-card-soft), var(--console-card-soft))",
    color: "var(--console-text)",
    "@media (max-width: 900px)": {
      paddingTop: "env(safe-area-inset-top)",
      paddingBottom: "env(safe-area-inset-bottom)",
      paddingLeft: "env(safe-area-inset-left)",
      paddingRight: "env(safe-area-inset-right)",
    },
    fontFamily: UI,
    position: { default: "relative", "@media (max-width: 900px)": "fixed" },
    insetBlock: { default: null, "@media (max-width: 900px)": 0 },
    insetInline: { default: null, "@media (max-width: 900px)": 0 },
    // On a narrow screen Ask covers the page, Studio's bar included, so its
    // own head and close button stay in reach.
    zIndex: { default: null, "@media (max-width: 900px)": 60 },
  },
  head: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    paddingBlock: 6,
    paddingInline: "16px 8px",
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: "var(--console-rule)",
  },
  title: { fontSize: 14, fontWeight: 600, margin: 0 },
  about: {
    display: "inline-flex",
    alignItems: "center",
    gap: 4,
    minWidth: 0,
    paddingBlock: 2,
    paddingInline: 10,
    borderRadius: 999,
    fontSize: 12,
    color: "var(--console-accent-text)",
    backgroundColor: "var(--console-accent-soft)",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  clear: {
    borderWidth: 0,
    borderStyle: "none",
    padding: 0,
    marginInlineStart: 2,
    background: "none",
    color: "inherit",
    cursor: "pointer",
    fontSize: 13,
    lineHeight: 1,
  },
  close: { ...closeControl, marginInlineStart: "auto" },
  // The button beside it is at the end already.
  closeBeside: { ...closeControl, marginInlineStart: 0 },
  who: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    paddingBlock: 8,
    paddingInline: 16,
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: "var(--console-rule)",
    fontSize: 12,
    color: "var(--console-text-muted)",
  },
  whoSelect: { maxWidth: 220 },
  thread: {
    flexGrow: 1,
    minHeight: 0,
    overflowY: "auto",
    paddingBlock: 12,
    paddingInline: 16,
    display: "flex",
    flexDirection: "column",
    gap: 14,
  },
  notice: {
    margin: 0,
    fontSize: 13,
    color: "var(--console-text-muted)",
    fontFamily: DISPLAY,
  },
  starters: {
    display: "flex",
    flexWrap: "wrap",
    gap: 6,
    paddingInline: 16,
    paddingBlockStart: 8,
  },
  starter: {
    minHeight: { default: 32, "@media (max-width: 900px)": 44 },
    paddingBlock: 3,
    paddingInline: 10,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "var(--console-rule-strong)",
    borderRadius: 999,
    backgroundColor: "var(--console-card)",
    color: "var(--console-text)",
    fontFamily: UI,
    fontSize: 12.5,
    cursor: "pointer",
  },
});
