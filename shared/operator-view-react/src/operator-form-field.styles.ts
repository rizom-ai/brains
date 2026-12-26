import * as stylex from "@stylexjs/stylex";

export const formFieldStyles: Record<
  | "label"
  | "wideLabel"
  | "control"
  | "textarea"
  | "checkboxLabel"
  | "checkbox"
  | "hint",
  stylex.StyleXStyles
> = stylex.create({
  label: {
    display: "grid",
    // Beside a field with a hint, a field keeps its own height.
    alignContent: "start",
    gap: 5,
    minWidth: 0,
    // As a field's label reads on any Studio page, in a sheet too.
    color: "var(--console-text-dim)",
    fontFamily: "var(--console-ui)",
    fontSize: 12,
    fontWeight: 600,
    overflowWrap: "anywhere",
  },
  // Longer text spans the form row instead of sharing it.
  wideLabel: { gridColumn: "1 / -1" },
  hint: {
    fontSize: 12,
    fontWeight: 400,
    lineHeight: 1.4,
    color: "var(--console-text-muted)",
  },
  control: {
    minHeight: { default: 38, "@media (max-width: 640px)": 44 },
    minWidth: 0,
    maxWidth: "100%",
    boxSizing: "border-box",
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "var(--console-rule-strong)",
    borderRadius: 7,
    backgroundColor: "var(--console-card)",
    color: "var(--console-text)",
    padding: "8px 10px",
    fontFamily: "var(--console-ui)",
    // Under 16px, a phone zooms the page in when the field takes focus.
    fontSize: { default: 12, "@media (max-width: 640px)": 16 },
    outlineWidth: { default: 0, ":focus-visible": 2 },
    outlineStyle: "solid",
    outlineColor: "var(--console-accent)",
    outlineOffset: -2,
  },
  textarea: { minHeight: 88, resize: "vertical", lineHeight: 1.45 },
  checkboxLabel: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    minHeight: { default: 0, "@media (max-width: 640px)": 44 },
  },
  checkbox: {
    minHeight: { default: "auto", "@media (max-width: 640px)": "auto" },
    flexShrink: 0,
  },
});
