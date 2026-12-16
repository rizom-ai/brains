import * as stylex from "@stylexjs/stylex";

export const groupStyles: Record<
  | "trigger"
  | "touch"
  | "current"
  | "copy"
  | "hint"
  | "attention"
  | "arrow"
  | "items",
  stylex.StyleXStyles
> = stylex.create({
  trigger: {
    display: "flex",
    alignItems: "center",
    gap: 6,
    minHeight: 34,
    padding: "6px 8px",
    cursor: "pointer",
    borderRadius: 8,
    fontFamily: "var(--console-ui)",
    fontSize: 13,
    fontWeight: 600,
    color: "var(--console-text)",
    listStyleType: "none",
    "::marker": { content: '""' },
    ":hover": { backgroundColor: "var(--console-card-soft)" },
    ":focus-visible": {
      outlineWidth: 2,
      outlineStyle: "solid",
      outlineColor: "var(--console-accent)",
      outlineOffset: -2,
    },
  },
  touch: { minHeight: 48, fontSize: 16, padding: "10px", gap: 10 },
  current: { color: "var(--console-accent-text)" },
  copy: { minWidth: 0, flexGrow: 1, overflowWrap: "anywhere" },
  hint: {
    display: {
      default: "block",
      ":is(details[open] > summary *)": "none",
      "@media (max-height: 520px)": "none",
    },
    fontSize: 14,
    fontWeight: 400,
    color: "var(--console-text-muted)",
    marginTop: 2,
    whiteSpace: "nowrap",
    textOverflow: "ellipsis",
    overflow: "hidden",
  },
  attention: {
    fontFamily: "var(--console-mono)",
    fontSize: 12,
    color: "var(--console-accent-text)",
  },
  arrow: {
    flexShrink: 0,
    transform: {
      default: null,
      ":is(details[open] > summary > *)": "rotate(90deg)",
    },
  },
  items: {
    marginInlineStart: 10,
    paddingInlineStart: 6,
    borderInlineStartWidth: 1,
    borderInlineStartStyle: "solid",
    borderInlineStartColor: "var(--console-rule)",
  },
});
