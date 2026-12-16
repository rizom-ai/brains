import * as stylex from "@stylexjs/stylex";
export const recordStyles: Record<
  | "copy"
  | "title"
  | "compactTitle"
  | "editorial"
  | "narrowCopy"
  | "narrowTitle"
  | "narrowDescription"
  | "narrowMetadata"
  | "attention"
  | "primaryAttention"
  | "activity"
  | "activityDescription"
  | "compactDescription"
  | "timestamp"
  | "clamped"
  | "description"
  | "metadata"
  | "compactMetadata"
  | "link"
  | "titleLink"
  | "quietLink"
  | "rowAction"
  | "stretchedLink",
  stylex.StyleXStyles
> = stylex.create({
  // On a phone the copy keeps a readable measure: trailing controls that
  // leave less wrap under it rather than squeeze it to a word a line.
  copy: {
    minWidth: {
      default: 0,
      "@media (max-width: 640px)": "min(100%, 14rem)",
      "@container operator (max-width: 640px)": "min(100%, 14rem)",
    },
    flex: "1 1 0%",
  },
  title: {
    display: "block",
    fontFamily: "var(--console-ui)",
    fontSize: 16,
    fontWeight: 500,
    lineHeight: 1.4,
    letterSpacing: 0,
    color: "var(--console-text)",
    overflowWrap: "break-word",
  },
  compactTitle: {
    fontFamily: "var(--console-display)",
    fontWeight: 520,
    letterSpacing: "-0.005em",
  },
  editorial: {
    fontFamily: "var(--console-display)",
    fontSize: 20,
    fontWeight: 400,
    lineHeight: 1.35,
    letterSpacing: "-0.15px",
  },
  narrowCopy: { minWidth: "min(100%, 12rem)" },
  narrowTitle: { fontSize: 17, fontWeight: 600, lineHeight: 1.25 },
  narrowDescription: {
    marginTop: 3,
    fontSize: 14,
    lineHeight: 1.4,
    color: "var(--console-text-muted)",
  },
  narrowMetadata: {
    marginTop: 4,
    fontSize: 12,
    fontFamily: "var(--console-ui)",
    lineHeight: 1.4,
  },
  attention: {
    fontSize: 18,
    fontWeight: 500,
    lineHeight: 1.35,
    letterSpacing: "-0.15px",
  },
  primaryAttention: { fontWeight: 700 },
  activity: { fontSize: 14, fontWeight: 500, lineHeight: 1.45 },
  activityDescription: { lineHeight: 1.6 },
  compactDescription: { fontSize: 12.5, lineHeight: 1.5 },
  timestamp: {
    fontFamily: "var(--console-mono)",
    fontSize: 11,
    fontWeight: 400,
    lineHeight: 1.6,
    fontVariantNumeric: "tabular-nums lining-nums",
    letterSpacing: "-0.15px",
  },
  clamped: {
    display: "-webkit-box",
    WebkitBoxOrient: "vertical",
    WebkitLineClamp: 2,
    overflow: "hidden",
  },
  description: {
    margin: "5px 0 0",
    fontFamily: "var(--console-ui)",
    fontSize: 12,
    lineHeight: 1.7,
    color: "var(--console-text-dim)",
    overflowWrap: "anywhere",
  },
  metadata: {
    display: "block",
    marginTop: 8,
    fontFamily: "var(--console-mono)",
    fontSize: 11,
    lineHeight: 1.6,
    color: "var(--console-text-muted)",
    overflowWrap: "anywhere",
  },
  compactMetadata: { fontFamily: "var(--console-mono)", fontSize: 10.5 },
  link: {
    padding: 0,
    borderWidth: 0,
    backgroundColor: "transparent",
    color: "var(--console-accent-text)",
    fontFamily: "inherit",
    fontSize: "inherit",
    fontWeight: "inherit",
    letterSpacing: "inherit",
    textAlign: "inherit",
    textDecorationLine: { default: "none", ":hover": "underline" },
    textUnderlineOffset: 3,
    textDecorationColor: "var(--console-rule-accent)",
    cursor: "pointer",
    overflowWrap: "anywhere",
    outlineOffset: 2,
    outlineStyle: { default: "none", ":focus-visible": "solid" },
    outlineWidth: 2,
    outlineColor: "var(--console-accent)",
  },
  // The title opens its whole row, so the row draws the focus ring; the
  // title's own ring would be clipped by its two-line clamp.
  stretchedLink: {
    position: "static",
    outlineStyle: "none",
    "::after": {
      content: '""',
      position: "absolute",
      inset: 0,
      cursor: "pointer",
    },
  },
  titleLink: {
    color: { default: "inherit", ":hover": "var(--console-accent-text)" },
  },
  // A row's own action (Open in editor, Move, Done) is a finger's width on a
  // phone, as quiet links are; a title's target is its whole row.
  rowAction: {
    display: { default: null, "@media (max-width: 640px)": "inline-flex" },
    alignItems: { default: null, "@media (max-width: 640px)": "center" },
    minHeight: { default: null, "@media (max-width: 640px)": 44 },
    minWidth: { default: null, "@media (max-width: 640px)": 44 },
  },
  quietLink: {
    color: {
      default: "var(--console-text-dim)",
      ":hover": "var(--console-accent-text)",
    },
    "@media (max-width: 640px)": {
      display: "inline-flex",
      alignItems: "center",
      minHeight: 44,
    },
  },
});
