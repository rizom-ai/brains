import * as stylex from "@stylexjs/stylex";
export const lifecycleStyles: Record<
  | "root"
  | "path"
  | "stop"
  | "passed"
  | "current"
  | "light"
  | "lit"
  | "copy"
  | "actions"
  | "button"
  | "primary"
  | "dialogAction"
  | "confirmation",
  stylex.StyleXStyles
> = stylex.create({
  root: {
    marginTop: 22,
    padding: 15,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "var(--console-rule-strong)",
    borderLeftWidth: 3,
    borderLeftStyle: "solid",
    borderLeftColor: "var(--console-accent)",
    borderRadius: 7,
    backgroundColor: "var(--console-card)",
  },
  // The path of lights: each state a light, the entry's own lit.
  path: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "6px 14px",
    margin: 0,
    padding: 0,
    listStyle: "none",
    color: "var(--console-text-dim)",
  },
  stop: { display: "inline-flex", alignItems: "center", gap: 6 },
  passed: { color: "var(--console-text-muted)" },
  current: { color: "var(--console-text)", fontWeight: 600 },
  light: {
    width: 7,
    height: 7,
    borderRadius: "50%",
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "currentColor",
    backgroundColor: "transparent",
  },
  lit: { backgroundColor: "currentColor" },
  copy: {
    margin: "10px 0 0",
    color: "var(--console-text-muted)",
    fontSize: 11,
    lineHeight: 1.45,
    overflowWrap: "anywhere",
  },
  actions: { display: "flex", flexWrap: "wrap", gap: 7, marginTop: 13 },
  button: {
    minHeight: { default: 30, "@media (max-width: 640px)": 44 },
    padding: "6px 9px",
    fontSize: 10,
  },
  primary: {
    borderColor: "var(--console-accent)",
    backgroundColor: "var(--console-accent)",
    color: "var(--console-on-accent)",
  },
  dialogAction: { minHeight: 44 },
  confirmation: {
    padding: "9px 11px",
    borderLeftWidth: 2,
    borderLeftStyle: "solid",
    borderLeftColor: "var(--console-warn)",
    backgroundColor: "color-mix(in srgb, var(--console-warn) 7%, transparent)",
    font: "10px/1.5 var(--console-mono)",
  },
});
