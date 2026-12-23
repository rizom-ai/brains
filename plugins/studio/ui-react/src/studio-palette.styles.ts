import * as stylex from "@stylexjs/stylex";

const UI = "var(--console-ui)";

/** ⌘K: one field, then what it finds, grouped. */
export const paletteStyles: Record<
  | "content"
  | "control"
  | "scopes"
  | "scope"
  | "cancel"
  | "touchField"
  | "touchInput"
  | "touchItem"
  | "touchTitle"
  | "touchSub"
  | "shortField"
  | "contents"
  | "split"
  | "controls"
  | "matches"
  | "shortScopes"
  | "redundantLabel"
  | "shortMessage"
  | "shortList"
  | "shortSection"
  | "shortLabel"
  | "shortItem"
  | "field"
  | "input"
  | "list"
  | "section"
  | "label"
  | "item"
  | "active"
  | "title"
  | "sub"
  | "kbd"
  | "empty",
  stylex.StyleXStyles
> = stylex.create({
  content: {
    boxSizing: "border-box",
    width: "min(640px, calc(100vw - 32px))",
    maxHeight: "min(560px, calc(100vh - 96px))",
    padding: 0,
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
    fontFamily: UI,
  },
  control: {
    minHeight: 44,
    minWidth: 44,
    flexShrink: 0,
    borderWidth: 0,
    backgroundColor: "transparent",
    color: "var(--console-text-muted)",
    fontFamily: UI,
    fontSize: 22,
    cursor: "pointer",
    padding: 0,
    outlineOffset: -2,
  },
  cancel: {
    color: "var(--console-accent-text)",
    fontSize: 15,
    fontWeight: 600,
  },
  scopes: {
    display: "flex",
    paddingInline: 12,
    borderBottomStyle: "solid",
    borderBottomWidth: 1,
    borderBottomColor: "var(--console-rule)",
  },
  scope: {
    flex: "1 1 0%",
    fontSize: 14,
    fontWeight: 600,
    color: {
      default: "var(--console-text-muted)",
      ":is([aria-pressed=true])": "var(--console-text)",
    },
    boxShadow: {
      default: "none",
      ":is([aria-pressed=true])": "inset 0 -2px var(--console-accent)",
    },
  },
  touchField: {
    display: "flex",
    alignItems: "center",
    gap: 6,
    paddingBlock: 4,
    flexShrink: 0,
  },
  field: {
    paddingBlock: 12,
    paddingInline: 16,
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: "var(--console-rule)",
  },
  input: {
    boxSizing: "border-box",
    width: "100%",
    borderWidth: 0,
    borderStyle: "none",
    outlineStyle: "none",
    backgroundColor: "transparent",
    color: "var(--console-text)",
    fontFamily: UI,
    fontSize: 16,
  },
  touchInput: { minWidth: 0, flex: 1, height: 44 },
  contents: { display: "contents" },
  // In landscape even one toolbar can cost half the visible matches.
  split: {
    display: "grid",
    gridTemplateColumns: "clamp(232px, 42%, 320px) minmax(0, 1fr)",
    gridTemplateRows: "minmax(0, 1fr)",
    flex: 1,
    minHeight: 0,
  },
  controls: {
    overflowY: "auto",
    borderInlineEndStyle: "solid",
    borderInlineEndWidth: 1,
    borderInlineEndColor: "var(--console-rule)",
  },
  matches: { display: "flex", flexDirection: "column", minWidth: 0 },
  shortField: {
    paddingBlock: 0,
    paddingInline: 8,
    gap: 2,
    borderBottomColor: {
      default: "var(--console-rule)",
      ":focus-within": "var(--console-accent)",
    },
  },
  shortScopes: { paddingInline: 4 },
  // Only the list gives up space to the keyboard, never Retry or the
  // explanation of what a search from Chat found.
  shortMessage: {
    paddingBlock: 2,
    flexShrink: 0,
    maxHeight: "max(48px, 25dvh)",
  },
  shortList: { paddingBlock: 0, flex: "1 1 0%", minHeight: 0 },
  // Put the section name beside its first match instead of taking a row.
  shortSection: {
    display: "grid",
    gridTemplateColumns: "auto minmax(0, 1fr)",
    paddingBlock: 0,
  },
  shortLabel: {
    display: "flex",
    alignItems: "center",
    boxSizing: "border-box",
    width: 68,
    paddingInline: 8,
  },
  redundantLabel: { display: "none" },
  shortItem: { gridColumn: "2", paddingInline: 10, paddingBlock: 4 },
  list: {
    overscrollBehavior: "contain",
    overflowY: "auto",
    paddingBlock: 6,
    margin: 0,
  },
  section: { paddingBlock: 4 },
  label: {
    margin: 0,
    paddingBlock: 6,
    paddingInline: 16,
    fontSize: 11,
    letterSpacing: "0.04em",
    textTransform: "uppercase",
    // Small type needs the full text color to read against the dialog.
    color: "var(--console-text)",
    fontFamily: "var(--console-mono)",
  },
  item: {
    display: "flex",
    alignItems: "baseline",
    gap: 10,
    paddingBlock: 8,
    paddingInline: 16,
    color: "var(--console-text)",
    cursor: "pointer",
  },
  touchItem: {
    alignItems: "center",
    boxSizing: "border-box",
    minHeight: 44,
    overflowWrap: "anywhere",
  },
  active: { backgroundColor: "var(--console-accent-soft)" },
  title: { fontSize: 14, minWidth: 0, overflowWrap: "anywhere" },
  touchTitle: { fontSize: 16 },
  // Muted text falls short of contrast at this size on the dialog; the
  // smaller size alone marks it as secondary.
  sub: {
    flexShrink: 0,
    maxWidth: "40%",
    overflowWrap: "anywhere",
    fontSize: 12,
    color: "var(--console-text)",
  },
  touchSub: {
    marginInlineStart: "auto",
    fontSize: 13,
  },
  kbd: {
    // A shortcut is a desktop hint; a phone has no keyboard to hand.
    display: {
      default: null,
      "@media (pointer: coarse)": "none",
      "@media (max-width: 640px)": "none",
    },
    marginInlineStart: "auto",
    fontFamily: "var(--console-mono)",
    fontSize: 11,
    color: "var(--console-text)",
  },
  empty: {
    margin: 0,
    paddingBlock: { default: 16, "@media (max-width: 640px)": 4 },
    paddingInline: 16,
    maxHeight: "25dvh",
    overflowY: "auto",
    fontSize: 13,
    color: "var(--console-text-muted)",
  },
});
