import * as stylex from "@stylexjs/stylex";

const focusRing = {
  outlineWidth: { default: null, ":focus-visible": 2 },
  outlineStyle: { default: null, ":focus-visible": "solid" },
  outlineColor: { default: null, ":focus-visible": "var(--console-accent)" },
  outlineOffset: { default: null, ":focus-visible": -2 },
} as const;

/** The phone's menu: a drawer from the start edge, over the open page. */
export const drawerStyles: Record<
  | "trigger"
  | "dot"
  | "drawer"
  | "head"
  | "brand"
  | "close"
  | "list"
  | "waiting"
  | "waitingHead"
  | "waitingSection",
  stylex.StyleXStyles
> = stylex.create({
  trigger: {
    position: "relative",
    display: { default: "none", "@media (max-width: 900px)": "inline-grid" },
    placeItems: "center",
    flexShrink: 0,
    width: 44,
    height: 44,
    marginInlineStart: -4,
    padding: 0,
    borderWidth: 0,
    borderRadius: 8,
    backgroundColor: "transparent",
    color: "var(--console-text)",
    cursor: "pointer",
    ...focusRing,
  },
  dot: {
    position: "absolute",
    top: 9,
    insetInlineEnd: 7,
    width: 8,
    height: 8,
    borderRadius: "50%",
    backgroundColor: "var(--console-accent)",
    boxShadow: "0 0 0 2px var(--console-frame)",
  },
  drawer: {
    position: "fixed",
    insetBlock: 0,
    insetInlineStart: 0,
    // Over the dialog overlay, as every dialog is.
    zIndex: 1001,
    display: "flex",
    flexDirection: "column",
    width: "min(320px, calc(100vw - 48px))",
    paddingTop: "env(safe-area-inset-top)",
    paddingBottom: "env(safe-area-inset-bottom)",
    paddingInlineStart: "env(safe-area-inset-left)",
    borderInlineEndWidth: 1,
    borderInlineEndStyle: "solid",
    borderInlineEndColor: "var(--console-rule-strong)",
    // The tint is translucent in some themes: layer it over an opaque ground.
    backgroundColor: "var(--console-bg)",
    backgroundImage:
      "linear-gradient(var(--console-card-soft), var(--console-card-soft))",
    color: "var(--console-text)",
    outlineStyle: "none",
  },
  head: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    minHeight: 56,
    paddingInline: "18px 6px",
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: "var(--console-rule)",
  },
  brand: {
    minWidth: 0,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    fontFamily: "var(--console-display)",
    fontSize: 18,
    fontWeight: 570,
  },
  close: {
    display: "grid",
    placeItems: "center",
    flexShrink: 0,
    width: 44,
    height: 44,
    padding: 0,
    borderWidth: 0,
    borderRadius: 8,
    backgroundColor: "transparent",
    color: "var(--console-text-muted)",
    fontSize: 24,
    lineHeight: 1,
    cursor: "pointer",
    ...focusRing,
  },
  list: {
    display: "flex",
    flexDirection: "column",
    flex: "1 1 auto",
    minHeight: 0,
    padding: 10,
  },
  // Above the sections, which scroll on their own under it.
  waiting: {
    flexShrink: 0,
    maxHeight: "40%",
    overflowY: "auto",
    overscrollBehavior: "contain",
    marginBottom: 8,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: "var(--console-rule)",
  },
  waitingHead: {
    margin: 0,
    paddingBlock: 6,
    paddingInline: 12,
    color: "var(--console-text-muted)",
    fontFamily: "var(--console-ui)",
    fontSize: 13,
    fontWeight: 600,
  },
  waitingSection: {
    minWidth: 0,
    color: "var(--console-text-muted)",
    fontSize: 13,
  },
});
