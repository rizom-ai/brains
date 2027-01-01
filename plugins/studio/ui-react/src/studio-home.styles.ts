import * as stylex from "@stylexjs/stylex";

const DISPLAY = "var(--console-display)";
const UI = "var(--console-ui)";

export const homeStyles: Record<
  | "page"
  | "date"
  | "sentence"
  | "composer"
  | "composerInput"
  | "composerBar"
  | "audience"
  | "audienceField"
  | "audienceValue"
  | "captureAction"
  | "rowLink"
  | "actionLabel"
  | "composerHint"
  | "composerNote"
  | "practice"
  | "columns"
  | "bandHead"
  | "bandCount"
  | "attention"
  | "dot"
  | "dotError"
  | "dotWarn"
  | "dotInfo"
  | "attentionText"
  | "attentionTitle"
  | "attentionDetail"
  | "attentionAction"
  | "allClear"
  | "card"
  | "cardMeta"
  | "draftBadge"
  | "cardTitle"
  | "published"
  | "publishedTitle"
  | "publishedDate"
  | "status"
  | "statusDot"
  | "statusGood"
  | "statusWarn"
  | "statusError"
  | "statusText"
  | "recoveryLink"
  | "link",
  stylex.StyleXStyles
> = stylex.create({
  page: {
    boxSizing: "border-box",
    width: "100%",
    // Above phone width the shell is viewport-high. Scroll the page, not
    // the sidebar, and keep the scrollbar at the edge on a wide display.
    "@media (min-width: 641px)": {
      overflowY: "auto",
      display: "grid",
      gridTemplateColumns: "minmax(0, 936px)",
      alignContent: "start",
    },
    paddingBlock: {
      default: 40,
      "@media (max-width: 640px)": {
        default: 14,
        "@media (max-height: 520px)": 8,
      },
    },
    paddingInline: { default: 52, "@media (max-width: 640px)": 16 },
    color: "var(--console-text)",
    fontFamily: UI,
  },
  date: {
    fontSize: 13,
    fontFamily: "var(--studio-label, inherit)",
    color: "var(--studio-date, var(--console-text-muted))",
    margin: 0,
  },
  sentence: {
    fontFamily: DISPLAY,
    fontWeight: "var(--studio-heading-weight, 500)",
    fontSize: {
      default: "var(--studio-home-title, 34px)",
      "@media (max-width: 640px)": {
        default: 24,
        "@media (max-height: 520px)": 20,
      },
      "@media (max-width: 380px)": 22,
    },
    lineHeight: 1.15,
    letterSpacing: "var(--studio-heading-tracking, -0.01em)",
    maxWidth: 560,
    marginTop: { default: 10, "@media (max-width: 640px)": 6 },
    marginBottom: {
      default: 24,
      "@media (max-width: 640px)": {
        default: 14,
        "@media (max-height: 520px)": 8,
      },
    },
  },
  composer: {
    boxSizing: "border-box",
    maxWidth: "var(--studio-composer-width, 820px)",
    padding: { default: 16, "@media (max-width: 640px)": "10px 10px 8px" },
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "var(--console-rule-strong)",
    borderRadius: "var(--studio-panel-radius, 14px)",
    backgroundColor: "var(--console-card)",
  },
  composerInput: {
    boxSizing: "border-box",
    width: "100%",
    minHeight: { default: 28, "@media (max-width: 640px)": 44 },
    resize: { default: "vertical", "@media (max-width: 640px)": "none" },
    "@media (max-width: 640px)": {
      display: "block",
      fontSize: 16,
      padding: "4px 3px",
    },
    borderWidth: 0,
    borderStyle: "none",
    outlineStyle: "none",
    backgroundColor: "transparent",
    color: "var(--console-text)",
    fontFamily: DISPLAY,
    fontStyle: { default: "normal", ":placeholder-shown": "italic" },
    fontSize: 17,
    lineHeight: 1.5,
  },
  // Keep the native menu and its full explanations. Only the closed field
  // uses the short name next to the explicit save action.
  audienceField: {
    display: {
      default: "contents",
      "@media (max-width: 640px)": "inline-flex",
    },
    position: "relative",
    marginInlineEnd: "auto",
    minHeight: 44,
    alignItems: "center",
    borderRadius: 8,
    ":focus-within": {
      outlineWidth: 2,
      outlineColor: "var(--console-accent)",
      outlineStyle: "solid",
      outlineOffset: 2,
    },
  },
  audienceValue: {
    display: "inline-flex",
    alignItems: "center",
    gap: 5,
    paddingInline: 4,
    textTransform: "capitalize",
    fontSize: 14,
    fontWeight: 550,
  },
  audience: {
    width: "auto",
    maxWidth: "100%",
    "@media (max-width: 640px)": {
      position: "absolute",
      inset: 0,
      width: "100%",
      height: "100%",
      opacity: 0,
    },
  },
  captureAction: {
    paddingInline: { default: 8, "@media (max-width: 380px)": 5 },
    minWidth: 44,
  },
  composerBar: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: {
      default: 8,
      "@media (max-width: 640px)": 6,
      "@media (max-width: 380px)": 4,
    },
    marginTop: { default: 8, "@media (max-width: 640px)": 4 },
  },
  composerHint: {
    marginLeft: "auto",
    fontSize: 12,
    color: "var(--console-text-muted)",
    // Keyboard hints mean nothing where there is no keyboard to hand.
    display: {
      default: "inline",
      "@media (pointer: coarse)": "none",
      "@media (max-width: 640px)": "none",
    },
  },
  composerNote: {
    marginTop: 8,
    fontSize: 13,
    color: "var(--console-text-muted)",
  },
  practice: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopStyle: "solid",
    borderTopColor: "var(--console-rule)",
    color: "var(--console-text-dim)",
    fontSize: 14,
    lineHeight: 1.5,
  },
  columns: {
    display: "grid",
    gridTemplateColumns: {
      default: "minmax(0, 1.15fr) minmax(0, 1fr)",
      "@media (max-width: 900px)": "minmax(0, 1fr)",
    },
    columnGap: 44,
    rowGap: { default: 32, "@media (max-width: 640px)": 20 },
    marginTop: { default: 36, "@media (max-width: 640px)": 20 },
  },
  bandHead: {
    display: "flex",
    alignItems: "baseline",
    gap: 10,
    margin: 0,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: "var(--console-rule-strong)",
    fontFamily: "var(--studio-label, var(--console-ui))",
    fontSize: 13,
    fontWeight: 600,
  },
  bandCount: { fontWeight: 400, color: "var(--console-text-muted)" },
  attention: {
    display: "grid",
    gridTemplateColumns: "auto minmax(0, 1fr) auto",
    position: "relative",
    columnGap: { default: 12, "@media (max-width: 640px)": 10 },
    rowGap: 8,
    alignItems: "start",
    paddingBlock: { default: 14, "@media (max-width: 640px)": 10 },
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: "var(--console-rule-strong)",
  },
  dot: {
    width: 9,
    height: 9,
    marginTop: 5,
    borderRadius: "50%",
    boxShadow: "0 0 0 3px var(--console-card-soft)",
  },
  dotError: { backgroundColor: "var(--console-err)" },
  dotWarn: { backgroundColor: "var(--console-accent)" },
  dotInfo: { backgroundColor: "var(--console-text-dim)" },
  attentionText: { minWidth: 0, overflowWrap: "anywhere" },
  attentionTitle: {
    margin: 0,
    fontSize: { default: 14, "@media (max-width: 640px)": 16 },
    fontWeight: 600,
  },
  attentionDetail: {
    margin: 0,
    marginTop: 3,
    fontSize: { default: 13, "@media (max-width: 640px)": 14 },
    lineHeight: { default: 1.45, "@media (max-width: 640px)": 1.4 },
    color: "var(--console-text-muted)",
  },
  attentionAction: { alignSelf: "center" },
  rowLink: {
    display: "flex",
    justifyContent: "flex-end",
    alignItems: "center",
    minHeight: 44,
    minWidth: 44,
    marginInlineStart: -20,
    color: "var(--console-text-muted)",
    outlineStyle: "none",
    "::after": { content: '""', position: "absolute", inset: 0 },
    ":focus-visible::after": {
      outlineWidth: 2,
      outlineStyle: "solid",
      outlineColor: "var(--console-accent)",
      outlineOffset: 2,
    },
  },
  actionLabel: {
    position: "absolute",
    width: 1,
    height: 1,
    overflow: "hidden",
    clipPath: "inset(50%)",
    whiteSpace: "nowrap",
  },
  allClear: {
    margin: 0,
    paddingBlock: 14,
    fontSize: 14,
    color: "var(--console-text-muted)",
  },
  card: {
    display: "block",
    marginTop: "var(--studio-resume-gap, 12px)",
    padding: "var(--studio-resume-padding, 16px)",
    borderWidth: "var(--studio-resume-border, 1px)",
    borderStyle: "solid",
    borderColor: "var(--console-rule-strong)",
    borderRadius: "var(--studio-resume-radius, 12px)",
    backgroundColor: "var(--studio-resume-background, var(--console-card))",
    color: "inherit",
    textDecoration: "none",

    outlineWidth: { default: 0, ":focus-visible": 2 },
    outlineStyle: { default: "none", ":focus-visible": "solid" },
    outlineColor: "var(--console-accent)",
    outlineOffset: 2,
  },
  cardMeta: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    fontSize: 12,
    color: "var(--console-text-muted)",
  },
  draftBadge: {
    paddingBlock: 1,
    paddingInline: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "var(--console-accent)",
    color: "var(--console-accent-text)",
    backgroundColor: "var(--console-accent-soft)",
    fontSize: 11,
  },
  cardTitle: {
    overflowWrap: "anywhere",
    margin: 0,
    marginTop: 6,
    fontFamily: DISPLAY,
    fontSize: 18,
    fontWeight: 500,
    lineHeight: 1.25,
  },
  published: {
    display: "flex",
    alignItems: "baseline",
    gap: 12,
    paddingBlock: 11,
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: "var(--console-rule-strong)",
    color: "inherit",
    textDecoration: "none",
    ":hover": { color: "var(--console-accent-text)" },
    outlineWidth: { default: 0, ":focus-visible": 2 },
    outlineStyle: { default: "none", ":focus-visible": "solid" },
    outlineColor: "var(--console-accent)",
    outlineOffset: 2,
  },
  publishedTitle: {
    flex: "1 1 auto",
    minWidth: 0,
    fontFamily: DISPLAY,
    fontSize: 15,
    overflowWrap: "anywhere",
  },
  publishedDate: {
    flex: "0 0 auto",
    fontSize: 12,
    color: "var(--console-text-muted)",
  },
  status: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    marginTop: 40,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopStyle: "solid",
    borderTopColor: "var(--console-rule-strong)",
    fontSize: 12,
  },
  statusDot: { width: 8, height: 8, borderRadius: "50%", flex: "0 0 auto" },
  statusGood: { backgroundColor: "var(--console-ok)" },
  statusWarn: { backgroundColor: "var(--console-warn)" },
  statusError: { backgroundColor: "var(--console-err)" },
  statusText: { flex: "1 1 auto", color: "var(--console-text-muted)" },
  recoveryLink: { textDecoration: "underline" },
  link: {
    "@media (max-width: 640px)": {
      display: "inline-flex",
      alignItems: "center",
      minHeight: 44,
      minWidth: 44,
    },
    color: "var(--console-text)",
    textDecoration: "none",
    ":hover": { textDecoration: "underline" },
    outlineWidth: { default: 0, ":focus-visible": 2 },
    outlineStyle: { default: "none", ":focus-visible": "solid" },
    outlineColor: "var(--console-accent)",
    outlineOffset: 2,
  },
});
