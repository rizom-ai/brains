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
  | "scopePicker"
  | "shortCancel"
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
  | "message"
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
  shortField: {
    paddingBlock: 0,
    paddingInlineStart: 12,
    paddingInlineEnd: 8,
    borderBottomColor: {
      default: "var(--console-rule)",
      ":focus-within": "var(--console-accent)",
    },
  },
  shortCancel: { paddingInline: 10 },
  scopePicker: {
    flexShrink: 0,
    width: "auto",
    minHeight: 44,
    backgroundColor: "transparent",
    borderWidth: 0,
    borderRadius: 0,
    paddingInlineStart: 16,
    fontWeight: 600,
    boxShadow: "inset 1px 0 var(--console-rule)",
    outlineStyle: { default: "none", ":focus-visible": "solid" },
    outlineWidth: 2,
    outlineColor: "var(--console-accent)",
    outlineOffset: -2,
  },
  // Only the list gives up space to the keyboard, never Retry or the
  // explanation of what a search from Chat found.
  shortMessage: {
    paddingBlock: 1,
    flexShrink: 0,
    maxHeight: "max(48px, 25dvh)",
  },
  shortList: {
    paddingBlock: 0,
    flex: "1 1 0%",
    minHeight: { default: 44, ":empty": 0 },
    containerType: "size",
  },
  shortSection: { paddingBlock: 0 },
  shortLabel: { display: "none" },
  shortItem: {
    // Line titles up with the query. Share spare space between the first
    // two rows without ever sacrificing a complete 44px target.
    paddingInlineStart: 38,
    paddingInlineEnd: 18,
    paddingBlock: 4,
    lineHeight: 1.25,
    minHeight: {
      default: 44,
      "@container (height < 88px)": "min(100cqh, 56px)",
      "@container (88px <= height < 132px)": "min(50cqh, 56px)",
    },
  },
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
  message: {
    paddingBlock: { default: 16, "@media (max-width: 640px)": 4 },
    paddingInline: 16,
    maxHeight: "25dvh",
    overflowY: "auto",
  },
  empty: {
    margin: 0,
    fontSize: 14,
    color: "var(--console-text-muted)",
  },
});
