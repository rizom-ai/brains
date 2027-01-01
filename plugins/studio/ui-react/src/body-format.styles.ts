import * as stylex from "@stylexjs/stylex";

type FormatStyle =
  | "bar"
  | "barWriting"
  | "tool"
  | "style"
  | "styleWide"
  | "styleNarrow"
  | "separator"
  | "italic"
  | "code"
  | "icon"
  | "wideOnly"
  | "phoneOnly"
  | "done"
  | "selectionBar"
  | "askLabel";

const PHONE = "@media (max-width: 640px)";
const COMPACT = "@media (max-width: 720px)";
const SHORT = "@media (max-height: 520px)";
const TOUCH = "@media (pointer: coarse)";

const focusRing = {
  outlineWidth: { default: null, ":focus-visible": 2 },
  outlineStyle: { default: null, ":focus-visible": "solid" },
  outlineColor: { default: null, ":focus-visible": "var(--console-accent)" },
  outlineOffset: { default: null, ":focus-visible": "-2px" },
} as const;

/** The formatting bar and the selection bar beside selected words. */
export const formatStyles: Record<FormatStyle, stylex.StyleXStyles> =
  stylex.create({
    // In the body's head on a wide screen; on a phone, above the keyboard
    // while the writing has the focus.
    bar: {
      display: { default: "flex", [PHONE]: "none" },
      alignItems: "center",
      // Leave room for the mode switch beside wrapped tools.
      maxWidth: {
        default: "var(--studio-format-measure, 100%)",
        [PHONE]: "none",
      },
      // In landscape or beside the inspector on a small tablet, wrapping
      // can use the whole writing area. Scroll just the tools in one row.
      flexWrap: { default: "wrap", [COMPACT]: "nowrap", [SHORT]: "nowrap" },
      overflowX: { default: null, [COMPACT]: "auto", [SHORT]: "auto" },
      scrollbarWidth: "thin",
      gap: { default: 2, [PHONE]: 0 },
      minWidth: 0,
      position: { default: "static", [PHONE]: "fixed" },
      left: { default: null, [PHONE]: 0 },
      right: { default: null, [PHONE]: 0 },
      bottom: { default: null, [PHONE]: "var(--keyboard-inset, 0px)" },
      zIndex: { default: null, [PHONE]: 60 },
      padding: {
        default: 0,
        [PHONE]: "6px 8px calc(6px + env(safe-area-inset-bottom))",
        "@media (max-width: 380px)":
          "6px 3px calc(6px + env(safe-area-inset-bottom))",
      },
      borderTopWidth: { default: 0, [PHONE]: 1 },
      borderTopStyle: "solid",
      borderTopColor: "var(--console-rule-strong)",
      backgroundColor: {
        default: "transparent",
        [PHONE]: "var(--console-card)",
      },
    },
    barWriting: {
      display: { default: "flex", [PHONE]: "flex" },
    },
    tool: {
      display: "inline-grid",
      flexShrink: 0,
      placeItems: "center",
      gridAutoFlow: "column",
      gap: 4,
      minWidth: { default: 32, [PHONE]: 44, [TOUCH]: 44 },
      height: { default: 32, [PHONE]: 44, [TOUCH]: 44 },
      padding: "0 6px",
      borderWidth: 0,
      borderRadius: 7,
      backgroundColor: {
        default: "transparent",
        ":hover": "var(--console-rule)",
      },
      color: {
        default: "var(--console-text-dim)",
        ":hover": "var(--console-text)",
      },
      cursor: "pointer",
      fontFamily: "var(--console-ui)",
      fontSize: { default: 14, [PHONE]: 16 },
      ...focusRing,
    },
    style: { paddingInline: { default: 8, [PHONE]: 5 }, fontWeight: 500 },
    styleWide: {
      display: {
        default: "inline",
        [COMPACT]: "none",
        [SHORT]: "none",
        [TOUCH]: "none",
      },
    },
    styleNarrow: {
      display: {
        default: "none",
        [COMPACT]: "inline",
        [SHORT]: "inline",
        [TOUCH]: "inline",
      },
    },
    separator: {
      display: { default: null, "@media (max-width: 380px)": "none" },
      width: 1,
      height: 20,
      marginInline: 4,
      backgroundColor: "var(--console-rule-strong)",
    },
    italic: { fontFamily: "var(--console-display)", fontSize: 16 },
    code: { fontFamily: "var(--console-mono)", fontSize: 12 },
    icon: {
      width: 17,
      height: 17,
      fill: "none",
      stroke: "currentColor",
      strokeWidth: 1.6,
      strokeLinecap: "round",
      strokeLinejoin: "round",
    },
    wideOnly: { display: { default: "contents", [PHONE]: "none" } },
    phoneOnly: {
      display: { default: "none", [PHONE]: "flex" },
      flexShrink: 0,
      alignItems: "center",
      marginLeft: "auto",
      gap: 0,
    },
    done: {
      minHeight: 44,
      minWidth: 44,
      padding: "0 5px",
      borderWidth: 0,
      backgroundColor: "transparent",
      color: "var(--console-accent-text)",
      cursor: "pointer",
      fontFamily: "var(--console-ui)",
      fontSize: 15,
      fontWeight: 600,
      ...focusRing,
    },
    selectionBar: {
      position: "absolute",
      zIndex: 20,
      display: { default: "flex", [PHONE]: "none" },
      gap: 2,
      padding: 4,
      borderRadius: 10,
      backgroundColor: "var(--console-card)",
      boxShadow:
        "inset 0 0 0 1px var(--console-rule-strong), 0 12px 28px -16px color-mix(in srgb, var(--console-text) 45%, transparent)",
    },
    askLabel: { fontSize: 13, fontWeight: 600 },
  });
