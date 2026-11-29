import * as stylex from "@stylexjs/stylex";
type Name =
  | "identity"
  | "tabPanel"
  | "tabs"
  | "column"
  | "section"
  | "heading"
  | "headingHidden"
  | "description"
  | "access"
  | "role"
  | "footer"
  | "actions"
  | "feedback"
  | "shell"
  | "name"
  | "pane"
  | "feedbackError"
  | "loading"
  | "person"
  | "personCopy"
  | "avatar"
  | "empty"
  | "stack"
  | "form"
  | "formLabel"
  | "field"
  | "inlineActions";
export const accountStyles: Record<Name, stylex.StyleXStyles> = stylex.create({
  tabs: {
    flexWrap: { default: "wrap", "@media (max-width: 640px)": "nowrap" },
    overflowX: { default: null, "@media (max-width: 640px)": "auto" },
    maxWidth: "100%",
  },
  tabPanel: {
    minWidth: 0,
    maxWidth: "1040px",
  },
  shell: {
    width: "100%",
    boxSizing: "border-box",
    minWidth: 0,
    margin: 0,
    paddingBottom: {
      default: 48,
      "@media (max-width: 640px)": "calc(38px + env(safe-area-inset-bottom))",
    },
  },
  pane: {
    minWidth: 0,
    overflow: "auto",
    "@media (max-width: 640px)": { overflow: "visible" },
  },
  feedbackError: { color: "var(--console-err)" },
  loading: {
    margin: 0,
    padding: "36px 0",
    color: "var(--console-text-muted)",
    fontFamily: "var(--console-mono)",
    fontSize: "13px",
  },
  person: { display: "flex", alignItems: "center", gap: "13px" },
  personCopy: { minWidth: 0, display: "flex", flexDirection: "column" },
  avatar: {
    position: "relative",
    width: "32px",
    height: "32px",
    display: "inline-grid",
    placeItems: "center",
    flex: "0 0 auto",
    borderRadius: "50%",
    backgroundColor: "transparent",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "var(--console-rule-strong)",
    color: "var(--console-text-dim)",
    fontFamily: "var(--console-mono)",
    fontSize: "12px",
    fontWeight: 500,
  },
  empty: {
    margin: 0,
    padding: "18px 12px",
    color: "var(--console-text-muted)",
    fontSize: "12px",
  },
  stack: { display: "grid", gap: "20px", minWidth: 0 },
  form: {
    display: "grid",
    gap: "10px",
    justifyItems: "start",
    maxWidth: "480px",
  },
  formLabel: {
    color: "var(--console-text)",
    fontFamily: "var(--console-ui)",
    fontSize: "12px",
    fontWeight: 400,
  },
  field: { display: "grid", gap: "8px", width: "100%" },
  inlineActions: { display: "flex", flexWrap: "wrap", gap: "7px" },
  name: {
    color: "var(--console-text)",
  },
  feedback: {
    color: "var(--console-ok)",
    fontFamily: "var(--console-mono)",
    fontSize: "10px",
    lineHeight: 1.5,
    letterSpacing: "0.04em",
    minHeight: { default: 22, ":empty": 0 },
    margin: { default: "10px 2px 0", ":empty": 0 },
  },
  identity: {
    display: "flex",
    alignItems: "center",
    gap: "16px",
    padding: 0,
    justifyContent: "flex-start",
  },
  footer: {
    display: "flex",
    flexDirection: "column",
    gap: "16px",
    fontFamily: "var(--console-ui)",
    fontSize: "12px",
    color: "var(--console-text-muted)",
  },
  actions: { display: "flex", flexWrap: "wrap", gap: "12px" },
  column: {
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    gap: "30px",
  },
  section: {
    minWidth: 0,
    display: "grid",
    gridTemplateColumns: "minmax(0,1fr)",
    gap: "16px",
    padding: 0,
  },
  // Read by a screen reader, not shown: the tab already names it.
  headingHidden: {
    position: "absolute",
    width: 1,
    height: 1,
    overflow: "hidden",
    clipPath: "inset(50%)",
    whiteSpace: "nowrap",
  },
  heading: {
    margin: 0,
    paddingBottom: "12px",
    borderBottomWidth: "1px",
    borderBottomStyle: "solid",
    borderBottomColor: "var(--console-rule-strong)",
    color: "var(--console-text)",
  },
  description: {
    margin: "10px 0 0",
    fontFamily: "var(--console-ui)",
    fontSize: "12px",
    lineHeight: 1.7,
    color: "var(--console-text-muted)",
  },
  access: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: "12px",
    padding: "16px 0",
    borderBottomWidth: "1px",
    borderBottomStyle: "solid",
    borderBottomColor: "var(--console-rule)",
    minWidth: 0,
  },

  role: {
    fontFamily: "var(--console-ui)",
    fontSize: "12px",
    color: "var(--console-text-muted)",
    marginTop: "7px",
  },
});
export function accountClass(
  name: string,
  ...styles: readonly (stylex.StyleXStyles | false | undefined)[]
): string {
  return `${name} ${stylex.props(...styles).className ?? ""}`;
}
