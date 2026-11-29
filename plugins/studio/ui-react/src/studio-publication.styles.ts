import * as stylex from "@stylexjs/stylex";
export const publicationStyles: Record<
  | "root"
  | "head"
  | "state"
  | "copy"
  | "actions"
  | "button"
  | "publish"
  | "complete"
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
  head: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    color: "var(--console-text-muted)",
  },
  state: { color: "var(--console-text-dim)", fontWeight: "inherit" },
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
  publish: {
    borderColor: "var(--console-accent)",
    backgroundColor: "var(--console-accent)",
    color: "var(--console-on-accent)",
  },
  complete: { color: "var(--console-ok)", fontFamily: "var(--console-mono)" },
  confirmation: {
    padding: "9px 11px",
    borderLeftWidth: 2,
    borderLeftStyle: "solid",
    borderLeftColor: "var(--console-warn)",
    backgroundColor: "color-mix(in srgb, var(--console-warn) 7%, transparent)",
    font: "10px/1.5 var(--console-mono)",
  },
});
