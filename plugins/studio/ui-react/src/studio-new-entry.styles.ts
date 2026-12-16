import * as stylex from "@stylexjs/stylex";

export const newEntryStyles: Record<
  "anchor" | "menu" | "choice" | "choiceLabel" | "choiceDescription",
  stylex.StyleXStyles
> = stylex.create({
  anchor: {
    position: "relative",
    display: "inline-flex",
  },
  // Floats under New, its right edge on New's, so it never pushes the list
  // down and stays on screen in the head and in a phone's top bar alike.
  menu: {
    position: "absolute",
    zIndex: 8,
    insetBlockStart: "calc(100% + 8px)",
    insetInlineEnd: 0,
    display: "grid",
    gap: 2,
    width: 340,
    maxWidth: "calc(100vw - 32px)",
    // The phone's New button now sits before the avatar.
    "@media (max-width: 640px)": {
      insetInlineEnd: -44,
      maxWidth:
        "calc(100vw - 40px - env(safe-area-inset-right) - env(safe-area-inset-left))",
      maxHeight:
        "calc(100dvh - 80px - env(safe-area-inset-top) - env(safe-area-inset-bottom))",
      overflowY: "auto",
    },
    padding: 6,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "var(--console-rule-strong)",
    borderRadius: 9,
    backgroundColor: "var(--console-card)",
    boxShadow: "var(--console-shadow-card)",
    textAlign: "start",
  },
  choice: {
    display: "grid",
    gap: 3,
    minHeight: { default: 44, "@media (max-width: 640px)": 52 },
    paddingBlock: 9,
    paddingInline: 10,
    borderWidth: 0,
    borderRadius: 6,
    backgroundColor: {
      default: "transparent",
      ":hover": "var(--console-card-soft)",
      ":focus-visible": "var(--console-card-soft)",
    },
    color: "var(--console-text)",
    fontFamily: "var(--console-ui)",
    textAlign: "start",
    cursor: "pointer",
    outlineStyle: { default: "none", ":focus-visible": "solid" },
    outlineWidth: 2,
    outlineColor: "var(--console-accent)",
    outlineOffset: -2,
  },
  choiceLabel: {
    fontSize: 13,
    fontWeight: 600,
  },
  choiceDescription: {
    fontSize: 12,
    lineHeight: 1.4,
    color: "var(--console-text-muted)",
  },
});
