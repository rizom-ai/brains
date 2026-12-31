import * as stylex from "@stylexjs/stylex";

const focusRing = {
  outlineWidth: { default: null, ":focus-visible": 2 },
  outlineStyle: { default: null, ":focus-visible": "solid" },
  outlineColor: { default: null, ":focus-visible": "var(--console-accent)" },
  outlineOffset: { default: null, ":focus-visible": -2 },
} as const;

export const partsStyles: Record<
  "strip" | "tab" | "tabActive" | "more",
  stylex.StyleXStyles
> = stylex.create({
  strip: {
    display: "flex",
    gap: 4,
    minWidth: 0,
    overflowX: "auto",
    scrollbarWidth: "none",
    paddingInline: { default: 32, "@media (max-width: 640px)": 8 },
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: "var(--console-rule)",
  },
  tab: {
    display: "inline-flex",
    alignItems: "center",
    flexShrink: 0,
    minHeight: 44,
    paddingInline: 10,
    borderBottomWidth: 2,
    borderBottomStyle: "solid",
    borderBottomColor: "transparent",
    color: {
      default: "var(--console-text-muted)",
      ":hover": "var(--console-text)",
    },
    fontFamily: "var(--console-ui)",
    fontSize: { default: 13, "@media (max-width: 900px)": 15 },
    textDecoration: "none",
    whiteSpace: "nowrap",
    ...focusRing,
  },
  tabActive: {
    borderBottomColor: "var(--console-accent)",
    color: "var(--console-text)",
    fontWeight: 600,
  },
  more: {
    display: "inline-grid",
    placeItems: "center",
    flexShrink: 0,
    width: { default: 32, "@media (max-width: 900px)": 44 },
    height: { default: 32, "@media (max-width: 900px)": 44 },
    marginInlineStart: 4,
    padding: 0,
    borderWidth: 0,
    borderRadius: 8,
    backgroundColor: {
      default: "transparent",
      ":hover": "var(--console-card-soft)",
    },
    color: {
      default: "var(--console-text-muted)",
      ":hover": "var(--console-text)",
    },
    cursor: "pointer",
    ...focusRing,
  },
});
