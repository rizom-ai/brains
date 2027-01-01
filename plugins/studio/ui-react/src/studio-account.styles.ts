import * as stylex from "@stylexjs/stylex";

const PHONE = "@media (max-width: 640px)";

type Name =
  | "page"
  | "pageHead"
  | "detailHeader"
  | "compactIndex"
  | "column"
  | "index"
  | "indexLink"
  | "picker"
  | "selected"
  | "layout"
  | "split"
  | "rail"
  | "back"
  | "panels"
  | "compactWho"
  | "smallAvatar"
  | "glyph"
  | "label"
  | "hint"
  | "value"
  | "shortcuts"
  | "themes"
  | "theme"
  | "section"
  | "sectionTitle"
  | "reading"
  | "sharedSearch"
  | "sharedQuery"
  | "chatSources"
  | "chatSource"
  | "chatTurn"
  | "chatAnswer"
  | "disclosure"
  | "connectionBody"
  | "connectionPage"
  | "subsection"
  | "subTitle"
  | "intro"
  | "note"
  | "who"
  | "avatar"
  | "name"
  | "role"
  | "form"
  | "field"
  | "textInput"
  | "formLabel"
  | "inline"
  | "rows"
  | "row"
  | "rowIcon"
  | "rowWhat"
  | "rowName"
  | "rowDetail"
  | "here"
  | "actions"
  | "pushButton"
  | "pushStatus"
  | "portal"
  | "fixedControl"
  | "phoneWide"
  | "quietDanger"
  | "roleLink"
  | "apart"
  | "rename"
  | "renameForm"
  | "renameInput"
  | "feedback"
  | "feedbackError"
  | "loading"
  | "empty"
  | "stack"
  | "pane";

export const accountStyles: Record<Name, stylex.StyleXStyles> = stylex.create({
  // The landscape bar names the page visually, but isn't a heading.
  pageHead: {
    display: "block",
    "@media (min-width: 641px) and (max-height: 520px)": {
      position: "absolute",
      width: 1,
      height: 1,
      overflow: "hidden",
      clipPath: "inset(50%)",
    },
  },
  detailHeader: {
    display: {
      default: "block",
      "@media (min-width: 641px) and (max-height: 520px)": "flex",
    },
    alignItems: "center",
    justifyContent: "space-between",
    gap: 16,
  },
  compactIndex: {
    gridTemplateColumns: {
      default: "minmax(0, 1fr)",
      "@media (min-width: 641px) and (max-height: 520px)":
        "repeat(2, minmax(0, 1fr))",
    },
    columnGap: 16,
  },
  page: {
    "@media (max-height: 520px)": { paddingTop: 12 },
    maxWidth: 1040,
    marginInline: "auto",
    scrollMarginTop: {
      default: 0,
      [PHONE]: "calc(56px + env(safe-area-inset-top))",
    },
    width: "100%",
    boxSizing: "border-box",
    minWidth: 0,
    paddingBottom: {
      default: 48,
      [PHONE]: "calc(38px + env(safe-area-inset-bottom))",
    },
  },
  // One readable column: 640px of content between the page's insets.
  column: {
    width: "100%",
    maxWidth: { default: 712, [PHONE]: "none" },
    marginInline: "auto",
    boxSizing: "border-box",
    minWidth: 0,
  },
  layout: {
    marginTop: { default: 26, [PHONE]: 0, "@media (max-height: 520px)": 0 },
    fontFamily: "var(--console-ui)",
  },
  split: {
    display: "grid",
    gridTemplateColumns: "minmax(252px, 32%) minmax(0, 1fr)",
    columnGap: "clamp(22px, 3vw, 44px)",
    alignItems: "start",
  },
  rail: {
    position: "sticky",
    top: 12,
    minWidth: 0,
    maxHeight: "calc(100dvh - 100px)",
    overflowY: "auto",
    paddingInline: 3,
    paddingBlock: 4,
  },
  panels: { minWidth: 0 },
  picker: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    paddingInline: 4,
    borderWidth: 0,
    color: "var(--console-text)",
    backgroundColor: "var(--console-bg)",
    fontFamily: "inherit",
    fontWeight: 600,
    fontSize: 16,
    outlineOffset: -2,
  },
  index: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 2 },
  indexLink: {
    display: "flex",
    alignItems: "center",
    minHeight: {
      default: 64,
      [PHONE]: "clamp(54px, 9dvh, 66px)",
      "@media (max-height: 520px)": 54,
    },
    gap: 12,
    paddingBlock: {
      default: 10,
      [PHONE]: "clamp(4px, 4dvh - 19px, 10px)",
      "@media (max-height: 520px)": 4,
    },
    paddingInline: { default: 10, [PHONE]: 6 },
    boxSizing: "border-box",
    borderRadius: 12,
    textDecoration: "none",
    color: "var(--console-text-muted)",
    backgroundColor: {
      default: "transparent",
      ":hover": "var(--console-accent-soft)",
    },
    outlineOffset: 2,
    ":focus-visible": { outline: "2px solid var(--console-accent)" },
  },
  glyph: {
    display: "grid",
    placeItems: "center",
    flex: "0 0 auto",
    color: "var(--console-accent-text)",
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: "var(--console-accent-soft)",
  },
  label: {
    display: "block",
    fontSize: { default: 16, [PHONE]: 18 },
    fontFamily: "var(--console-display)",
    lineHeight: 1.25,
    fontWeight: 560,
    color: "var(--console-text)",
    overflowWrap: "anywhere",
  },
  hint: {
    display: "block",
    fontSize: 14,
    lineHeight: 1.35,
    marginTop: 3,
    color: "var(--console-text-muted)",
    overflowWrap: "anywhere",
  },
  value: { fontSize: 14, fontWeight: 600, color: "var(--console-accent-text)" },
  selected: {
    backgroundColor: "var(--console-accent-soft)",
    boxShadow: "inset 0 0 0 1px var(--console-accent)",
    color: "var(--console-accent-text)",
  },
  back: {
    display: { default: "inline-flex", [PHONE]: "none" },
    minHeight: 44,
    alignItems: "center",
    gap: 6,
    color: "var(--console-accent-text)",
    backgroundColor: "transparent",
    borderWidth: 0,
    padding: 0,
    cursor: "pointer",
    fontFamily: "inherit",
    fontWeight: 600,
    fontSize: 16,
    marginBottom: 12,
  },
  shortcuts: {
    display: "flex",
    flexWrap: "wrap",
    columnGap: 20,
    fontSize: 15,
    fontWeight: 600,
    marginBottom: 8,
  },
  themes: {
    display: "grid",
    gridTemplateColumns: "repeat(3, minmax(0,1fr))",
    gap: 8,
  },
  theme: {
    display: "grid",
    justifyItems: "center",
    alignContent: "center",
    gap: 10,
    paddingBlock: 16,
    paddingInline: 4,
    fontFamily: "inherit",
    fontWeight: 600,
    fontSize: 16,
    color: "var(--console-text)",
    backgroundColor: {
      default: "transparent",
      ":hover": "var(--console-accent-soft)",
    },
    boxShadow: "inset 0 0 0 1px var(--console-rule-strong)",
    borderWidth: 0,
    borderRadius: 12,
    cursor: "pointer",
    overflowWrap: "anywhere",
  },
  section: {
    minWidth: 0,
    paddingTop: { default: 26, ":first-child": 0 },
    paddingBottom: { default: 34, [PHONE]: 16 },
    borderBottomWidth: { default: 1, ":last-child": 0 },
    borderBottomStyle: "solid",
    borderBottomColor: "var(--console-rule)",
    scrollMarginTop: {
      default: 16,
      [PHONE]: "calc(72px + env(safe-area-inset-top))",
    },
  },
  // At a section page's own margins: 640px of content from the left.
  connectionPage: {
    width: "100%",
    maxWidth: 728,
    minWidth: 0,
    boxSizing: "border-box",
    paddingTop: { default: 38, [PHONE]: 22 },
    paddingInline: {
      default: 44,
      "@media (max-width: 900px)": 24,
      [PHONE]: 17,
    },
    paddingBottom: 110,
  },
  disclosure: {
    cursor: "pointer",
    "::marker": { color: "var(--console-text-dim)", fontSize: 14 },
    color: "var(--console-text)",
    fontFamily: "var(--console-display)",
    fontSize: 20,
    fontWeight: 600,
    paddingBlock: 16,
  },
  connectionBody: { paddingBottom: 24, overflowWrap: "anywhere" },
  sharedSearch: {
    display: "grid",
    gridTemplateColumns: {
      default: "minmax(0, 1fr) auto auto",
      [PHONE]: "minmax(0, 1fr) auto",
    },
    gap: 8,
    alignItems: "center",
    marginTop: 20,
    marginBottom: 12,
  },
  sharedQuery: {
    gridColumn: { default: "auto", [PHONE]: "1 / -1" },
    minWidth: 0,
  },
  chatSources: {
    margin: 0,
    padding: 0,
    minWidth: 0,
    borderWidth: 0,
    display: "grid",
    gap: 4,
    maxHeight: 190,
    overflowY: "auto",
  },
  chatSource: {
    display: "flex",
    alignItems: "baseline",
    gap: 10,
    paddingBlock: 6,
    cursor: "pointer",
    color: "var(--console-text)",
    fontFamily: "var(--console-ui)",
    fontSize: 14,
    overflowWrap: "anywhere",
  },
  chatTurn: {
    marginBlock: 20,
    paddingInlineStart: 16,
    borderLeftWidth: 2,
    borderLeftStyle: "solid",
    borderLeftColor: "var(--console-rule-strong)",
    overflowWrap: "anywhere",
  },
  chatAnswer: {
    marginBlock: 8,
    fontFamily: "var(--console-display)",
    fontSize: 18,
    lineHeight: 1.6,
    whiteSpace: "pre-wrap",
  },
  reading: {
    marginTop: 24,
    paddingBlock: 24,
    borderTopWidth: 1,
    borderTopStyle: "solid",
    borderTopColor: "var(--console-rule)",
    overflowWrap: "anywhere",
    fontFamily: "var(--console-display)",
    fontSize: 18,
    lineHeight: 1.7,
    color: "var(--console-text)",
  },
  sectionTitle: {
    margin: "0 0 16px",
    color: "var(--console-text)",
    // Focused on arrival for screen readers; it is no control to ring.
    outline: "none",
  },
  subsection: {
    minWidth: 0,
    marginTop: { default: 30, ":first-of-type": 0 },
  },
  subTitle: {
    margin: "0 0 6px",
    color: "var(--console-text)",
  },
  intro: {
    margin: "0 0 14px",
    maxWidth: 640,
    color: "var(--console-text-muted)",
    fontFamily: "var(--console-ui)",
    fontSize: 14,
    lineHeight: 1.6,
  },
  note: {
    margin: "12px 0 0",
    color: "var(--console-text-muted)",
    fontFamily: "var(--console-ui)",
    fontSize: 13,
    lineHeight: 1.6,
  },
  who: {
    "@media (max-height: 520px)": { paddingBottom: 8, marginBottom: 5 },
    display: "flex",
    alignItems: "center",
    gap: 16,
    marginBottom: { default: 12, [PHONE]: "clamp(4px, 4dvh - 19px, 12px)" },
    paddingInline: 6,
    paddingBottom: { default: 20, [PHONE]: "clamp(10px, 4dvh - 12px, 20px)" },
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: "var(--console-rule-strong)",
    overflowWrap: "anywhere",
  },
  compactWho: {
    paddingBottom: 16,
    marginBottom: 20,
    "@media (max-height: 520px)": {
      paddingBottom: 4,
      marginBottom: 8,
      borderBottomWidth: 0,
    },
  },
  smallAvatar: { width: 40, height: 40, fontSize: 18 },
  avatar: {
    width: { default: 48, [PHONE]: "clamp(44px, 7dvh, 56px)" },
    height: { default: 48, [PHONE]: "clamp(44px, 7dvh, 56px)" },
    display: "inline-grid",
    placeItems: "center",
    flex: "0 0 auto",
    borderRadius: "50%",
    backgroundColor: "var(--console-secondary)",
    color: "var(--console-frame)",
    fontFamily: "var(--console-display)",
    fontSize: 24,
    fontWeight: 560,
    letterSpacing: "0.02em",
    boxShadow: "0 0 0 3px var(--console-bg), 0 0 0 4px var(--console-accent)",
  },
  name: {
    display: "block",
    marginBottom: 3,
    color: "var(--console-text)",
  },
  role: {
    display: "block",
    color: "var(--console-text-muted)",
    fontFamily: "var(--console-ui)",
    fontSize: { default: 14, [PHONE]: 15 },
    lineHeight: 1.35,
  },
  portal: {
    color: "var(--console-text)",
    textUnderlineOffset: 3,
    [PHONE]: { display: "inline-flex", alignItems: "center", minHeight: 44 },
  },
  textInput: { minHeight: { default: 40, [PHONE]: 44 } },
  fixedControl: { flexShrink: 0 },
  form: { display: "grid", gap: 14, minWidth: 0 },
  field: { display: "grid", gap: 6, minWidth: 0 },
  formLabel: {
    color: "var(--console-text)",
    fontFamily: "var(--console-ui)",
    fontSize: 13,
    fontWeight: 600,
  },
  inline: {
    display: { default: "flex", [PHONE]: "grid" },
    gridTemplateColumns: { default: null, [PHONE]: "minmax(0,1fr) auto" },
    alignItems: "center",
    gap: 10,
  },
  rows: {
    marginTop: 8,
    borderTopWidth: 1,
    borderTopStyle: "solid",
    borderTopColor: "var(--console-rule)",
  },
  row: {
    display: "flex",
    alignItems: "center",
    gap: { default: 16, [PHONE]: 10 },
    minHeight: 64,
    paddingBlock: { default: 13, [PHONE]: 9 },
    boxSizing: "border-box",
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: "var(--console-rule)",
    minWidth: 0,
  },
  rowIcon: {
    width: 34,
    height: 34,
    display: "grid",
    placeItems: "center",
    flex: "0 0 auto",
    borderRadius: 9,
    boxShadow: "inset 0 0 0 1px var(--console-rule-strong)",
    color: "var(--console-text-muted)",
  },
  rowWhat: { flex: "1 1 auto", minWidth: 0 },
  rowName: {
    display: "block",
    color: "var(--console-text)",
    fontFamily: "var(--console-display)",
    fontSize: 17,
    fontWeight: 540,
    lineHeight: 1.3,
    overflowWrap: "anywhere",
  },
  rowDetail: {
    display: "block",
    marginTop: 2,
    color: "var(--console-text-muted)",
    fontFamily: "var(--console-ui)",
    fontSize: 13,
    lineHeight: 1.5,
    overflowWrap: "anywhere",
  },
  here: {
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    flex: "0 0 auto",
    color: "var(--console-ok)",
    fontFamily: "var(--console-ui)",
    fontSize: 12,
    fontWeight: 600,
    "::before": {
      content: '""',
      width: 7,
      height: 7,
      borderRadius: "50%",
      backgroundColor: "currentColor",
    },
  },
  actions: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 10,
    marginTop: 16,
  },
  pushButton: { minHeight: 44 },
  pushStatus: { flex: "1 1 240px" },
  // On a phone a page's buttons run the column's width, a finger tall.
  phoneWide: {
    width: { default: null, [PHONE]: "100%" },
    justifyContent: "center",
  },
  // On a phone the link is a finger tall: its own line, so the sentence
  // above keeps its spacing.
  apart: { marginTop: 32 },
  roleLink: {
    display: { default: "inline-flex", [PHONE]: "flex" },
    width: "fit-content",
  },
  // Quiet beside a passkey's name; a finger tall on a phone.
  rename: {
    marginInlineStart: 10,
    verticalAlign: "middle",
    fontFamily: "var(--console-ui)",
    fontSize: 13,
    fontWeight: 600,
    minHeight: { default: 24, [PHONE]: 44 },
  },
  renameForm: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
  },
  renameInput: { flex: "1 1 160px", minWidth: 0, maxWidth: 280 },
  // Apart from Save, quiet until it is meant.
  quietDanger: {
    marginInlineStart: "auto",
    marginInlineEnd: { default: 0, [PHONE]: "auto" },
    minHeight: { default: null, [PHONE]: 44 },
    color: "var(--console-err)",
  },
  feedback: {
    position: "sticky",
    top: { default: 0, [PHONE]: "calc(56px + env(safe-area-inset-top))" },
    zIndex: 1,
    backgroundColor: "var(--console-bg)",
    maxHeight: "20dvh",
    overflowY: "auto",
    overflowWrap: "anywhere",
    color: "var(--console-ok)",
    fontFamily: "var(--console-ui)",
    fontSize: 13,
    lineHeight: 1.5,
    minHeight: { default: 22, ":empty": 0 },
    margin: { default: "0 0 12px", ":empty": 0 },
  },
  feedbackError: { color: "var(--console-err)" },
  loading: {
    margin: 0,
    padding: "36px 0",
    color: "var(--console-text-muted)",
    fontFamily: "var(--console-ui)",
    fontSize: 14,
  },
  empty: {
    margin: 0,
    paddingBlock: 18,
    color: "var(--console-text-muted)",
    fontFamily: "var(--console-ui)",
    fontSize: 13,
  },
  stack: { display: "grid", gap: 16, minWidth: 0 },
  pane: {
    minWidth: 0,
    overflow: "auto",
    [PHONE]: { overflow: "visible" },
  },
});

export function accountClass(
  name: string,
  ...styles: readonly (stylex.StyleXStyles | false | undefined)[]
): string {
  return `${name} ${stylex.props(...styles).className ?? ""}`;
}
