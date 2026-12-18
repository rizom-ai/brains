import * as stylex from "@stylexjs/stylex";

const PHONE = "@media (max-width: 640px)";
// The index sits beside the column only where both fit; below, pills.
const INDEXED = "@media (min-width: 1200px)";

type Name =
  | "page"
  | "column"
  | "index"
  | "indexLink"
  | "indexLinkCurrent"
  | "pills"
  | "jump"
  | "picker"
  | "pill"
  | "pillCurrent"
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
  | "portal"
  | "fixedControl"
  | "phoneWide"
  | "quietDanger"
  | "roleLink"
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
  // The index and the column side by side where they fit, centered.
  page: {
    display: { default: "block", [INDEXED]: "grid" },
    gridTemplateColumns: { default: null, [INDEXED]: "168px minmax(0, 712px)" },
    columnGap: 20,
    justifyContent: "center",
    alignItems: "start",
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
    gridColumn: { default: null, [INDEXED]: "2" },
    width: "100%",
    maxWidth: { default: 712, [PHONE]: "none" },
    marginInline: { default: "auto", [INDEXED]: 0 },
    boxSizing: "border-box",
    minWidth: 0,
  },
  index: {
    display: { default: "none", [INDEXED]: "grid" },
    gridColumn: "1",
    gap: 2,
    position: "sticky",
    top: 36,
    alignSelf: "start",
    // Level with the first section's heading, under the page head.
    marginTop: 158,
    fontFamily: "var(--console-ui)",
    fontSize: 14,
  },
  indexLink: {
    paddingBlock: 6,
    paddingInlineStart: 12,
    borderLeftWidth: 2,
    borderLeftStyle: "solid",
    borderLeftColor: "var(--console-rule-strong)",
    color: {
      default: "var(--console-text-muted)",
      ":hover": "var(--console-text)",
    },
    textDecoration: "none",
    outlineStyle: "none",
    borderRadius: 2,
    boxShadow: {
      default: "none",
      ":focus-visible": "0 0 0 2px var(--console-accent)",
    },
  },
  indexLinkCurrent: {
    borderLeftColor: "var(--console-accent)",
    color: "var(--console-text)",
    fontWeight: 600,
  },
  // A native picker stays within reach below the phone bar, even with
  // several plugin settings, AI tools and Drive on the same account.
  jump: {
    position: "sticky",
    top: "calc(56px + env(safe-area-inset-top))",
    zIndex: 2,
    display: "flex",
    alignItems: "center",
    gap: 16,
    marginTop: 8,
    backgroundColor: "var(--console-bg)",
    color: "var(--console-text-muted)",
    fontFamily: "var(--console-ui)",
    fontWeight: 600,
    fontSize: 14,
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: "var(--console-rule)",
  },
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
  // On a tablet: short buttons under the head.
  pills: {
    display: { default: "flex", [INDEXED]: "none" },
    flexWrap: "wrap",
    gap: 6,
    marginTop: { default: 20, [PHONE]: 12 },
  },
  pill: {
    flex: "1 1 auto",
    minHeight: 36,
    display: "grid",
    placeItems: "center",
    paddingInline: 10,
    borderRadius: 999,
    boxShadow: {
      default: "inset 0 0 0 1px var(--console-rule-strong)",
      ":focus-visible":
        "inset 0 0 0 1px var(--console-rule-strong), 0 0 0 2px var(--console-accent)",
    },
    outlineStyle: "none",
    fontFamily: "var(--console-ui)",
    fontSize: 13,
    fontWeight: 500,
    color: "var(--console-text-muted)",
    textDecoration: "none",
    whiteSpace: "nowrap",
  },
  pillCurrent: {
    backgroundColor: "var(--console-accent-soft)",
    boxShadow: "inset 0 0 0 1px var(--console-accent)",
    color: "var(--console-accent-text)",
    fontWeight: 600,
  },
  section: {
    minWidth: 0,
    paddingTop: { default: 30, [PHONE]: 16 },
    paddingBottom: { default: 34, [PHONE]: 16 },
    borderBottomWidth: { default: 1, ":last-child": 0 },
    borderBottomStyle: "solid",
    borderBottomColor: "var(--console-rule)",
    scrollMarginTop: { default: 16, [PHONE]: 0 },
  },
  connectionPage: {
    width: "100%",
    maxWidth: 712,
    marginInline: "auto",
    minWidth: 0,
    boxSizing: "border-box",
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
    whiteSpace: "pre-wrap",
    overflowWrap: "anywhere",
    fontFamily: "var(--console-display)",
    fontSize: 18,
    lineHeight: 1.7,
    color: "var(--console-text)",
  },
  sectionTitle: {
    margin: "0 0 16px",
    color: "var(--console-text)",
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
    display: "flex",
    alignItems: "center",
    gap: 16,
    marginBottom: { default: 22, [PHONE]: 14 },
    overflowWrap: "anywhere",
  },
  avatar: {
    width: { default: 64, [PHONE]: 48 },
    height: { default: 64, [PHONE]: 48 },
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
    marginBottom: 6,
    color: "var(--console-text)",
  },
  role: {
    display: "inline-flex",
    alignItems: "center",
    paddingBlock: 2,
    paddingInline: 9,
    borderRadius: 999,
    boxShadow: "inset 0 0 0 1px var(--console-rule-strong)",
    color: "var(--console-text-dim)",
    fontFamily: "var(--console-ui)",
    fontSize: 12,
    fontWeight: 600,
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
  // On a phone a page's buttons run the column's width, a finger tall.
  phoneWide: {
    width: { default: null, [PHONE]: "100%" },
    justifyContent: "center",
  },
  // On a phone the link is a finger tall: its own line, so the sentence
  // above keeps its spacing.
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
    [PHONE]: {
      position: "sticky",
      top: "calc(101px + env(safe-area-inset-top))",
      zIndex: 1,
      backgroundColor: "var(--console-bg)",
      maxHeight: "20dvh",
      overflowY: "auto",
      overflowWrap: "anywhere",
    },
    color: "var(--console-ok)",
    fontFamily: "var(--console-ui)",
    fontSize: 13,
    lineHeight: 1.5,
    minHeight: { default: 22, ":empty": 0 },
    margin: { default: "12px 0 0", ":empty": 0 },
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
