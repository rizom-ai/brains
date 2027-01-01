import * as stylex from "@stylexjs/stylex";

/** The open conversation's turns: the manuscript, the brain's answers and their sources, cards and attachments. */
export const chatThreadStyles: Record<
  | "avatar"
  | "turnMenu"
  | "impact"
  | "contextNote"
  | "findField"
  | "editRoom"
  | "split"
  | "readPane"
  | "editBody"
  | "batchList"
  | "pick"
  | "documentFrame"
  | "runBar"
  | "runStatus"
  | "activity"
  | "disclosure"
  | "timeline"
  | "review"
  | "reviewFlag"
  | "reviewTitle"
  | "previewHead"
  | "expandPreview"
  | "reader"
  | "readerHead"
  | "readerText"
  | "rewriteRow"
  | "added"
  | "removed"
  | "preview"
  | "reviewActions"
  | "saveChoices"
  | "saveForGuide"
  | "confirmButton"
  | "deleteButton"
  | "success"
  | "imageTrigger"
  | "fullImage"
  | "userTurn"
  | "source"
  | "outgoing"
  | "footnotes"
  | "sourceNumber"
  | "sourceBody"
  | "excerpt"
  | "excerptToggle"
  | "sourceList"
  | "sourceRow"
  | "sourceType"
  | "sourceAddress"
  | "emptyConversation"
  | "brainMark"
  | "answer"
  | "thread"
  | "threadScroll"
  | "manuscript"
  | "turn"
  | "speaker"
  | "turnBody"
  | "userBody"
  | "paragraph"
  | "cards"
  | "attachmentPreview"
  | "card"
  | "kicker"
  | "cardHeading"
  | "cardText"
  | "empty"
  | "error",
  stylex.StyleXStyles
> = stylex.create({
  avatar: {
    borderRadius: "50%",
    backgroundColor: "var(--studio-selected, var(--console-card-soft))",
    color: "var(--studio-on-selected, var(--console-text))",
  },
  turnMenu: {
    marginInlineStart: "auto",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    color: "var(--console-text-muted)",
    backgroundColor: "transparent",
    borderWidth: 0,
    borderRadius: 8,
    minWidth: { default: 36, "@media (pointer: coarse)": 44 },
    minHeight: { default: 28, "@media (pointer: coarse)": 44 },
    transitionProperty: {
      default: "background-color, color",
      "@media (prefers-reduced-motion: reduce)": "none",
    },
    transitionDuration: "140ms",
    cursor: "pointer",
    letterSpacing: 1,
    ":hover": {
      backgroundColor: "var(--console-card-soft)",
      color: "var(--console-text)",
    },
  },
  impact: {
    padding: 12,
    borderRadius: 9,
    backgroundColor: "var(--console-card-soft)",
    display: "grid",
    gap: 4,
    fontSize: 14,
  },
  contextNote: {
    fontFamily: "var(--console-ui)",
    fontSize: 13,
    lineHeight: 1.6,
    color: "var(--console-text-muted)",
    borderInlineStartWidth: 2,
    borderInlineStartStyle: "solid",
    borderInlineStartColor: "var(--console-rule-strong)",
    paddingInlineStart: 12,
  },
  findField: {
    width: "100%",
    minWidth: 0,
    boxSizing: "border-box",
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "var(--console-rule-strong)",
    borderStyle: "solid",
    backgroundColor: "var(--console-card)",
    color: "var(--console-text)",
    fontSize: 16,
    fontFamily: "var(--console-ui)",
  },
  editRoom: { maxWidth: 1440 },
  split: {
    display: "grid",
    width: "100%",
    flex: 1,
    minHeight: 0,
    gap: 18,
    gridTemplateColumns: {
      default: "repeat(2,minmax(0,1fr))",
      "@media (max-width: 720px)": "minmax(0,1fr)",
    },
    gridTemplateRows: {
      default: "minmax(0,1fr)",
      "@media (max-width: 720px)": "minmax(0,2fr) minmax(0,3fr)",
    },
  },
  readPane: {
    overflowY: "auto",
    fontSize: 16,
    lineHeight: 1.7,
    padding: 16,
    backgroundColor: "var(--console-card-soft)",
    borderRadius: 10,
    overflowWrap: "anywhere",
  },
  editBody: {
    resize: "none",
    minHeight: 0,
    height: "100%",
    lineHeight: 1.7,
    padding: 16,
  },
  batchList: {
    display: "grid",
    gap: 18,
    maxHeight: "47dvh",
    overflowY: "auto",
    overscrollBehavior: "contain",
    paddingInlineEnd: 4,
    gridTemplateColumns: "minmax(0,1fr)",
  },
  pick: {
    display: "flex",
    gap: 10,
    alignItems: "center",
    fontSize: 14,
    fontWeight: 600,
    paddingBlock: 10,
    cursor: "pointer",
    overflowWrap: "anywhere",
    accentColor: "var(--console-accent)",
  },
  documentFrame: {
    width: "100%",
    height: "54dvh",
    borderWidth: 0,
    borderRadius: 8,
  },
  runBar: { accentColor: "var(--console-accent)", maxWidth: "40%", height: 8 },
  runStatus: {
    display: "flex",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 10,
    fontFamily: "var(--console-ui)",
    fontSize: 13,
    color: "var(--console-text-muted)",
    marginBlock: 12,
  },
  activity: {
    marginBlock: 12,
    fontFamily: "var(--console-ui)",
    fontSize: 14,
    lineHeight: 1.6,
    color: "var(--console-text-muted)",
    overflowWrap: "anywhere",
  },
  disclosure: {
    cursor: "pointer",
    paddingBlock: { default: 6, "@media (pointer: coarse)": 11 },
    fontSize: 14,
    color: "var(--console-text-muted)",
    ":hover": { color: "var(--console-text)" },
  },
  timeline: {
    margin: "6px 8px",
    paddingInlineStart: 24,
    borderLeftStyle: "solid",
    borderLeftWidth: 1,
    borderLeftColor: "var(--console-rule)",
    listStyleType: "disc",
    lineHeight: 2,
  },
  review: {
    "@media (max-width: 380px)": { gap: 5 },
    scrollMarginBlock: 12,
    ":focus": {
      outlineWidth: 2,
      outlineStyle: "solid",
      outlineColor: "var(--console-accent)",
      outlineOffset: 2,
    },
    padding: { default: 22, "@media (max-width: 640px)": 14 },
    borderRadius: 17,
    boxShadow: "var(--console-shadow-card)",
    gridTemplateColumns: "minmax(0,1fr)",
  },
  reviewFlag: {
    fontFamily: "var(--console-ui)",
    fontSize: 13,
    fontWeight: 600,
    color: "var(--console-accent-text)",
  },
  reviewTitle: {
    margin: 0,
    fontFamily: "var(--console-display)",
    fontSize: { default: 26, "@media (max-width: 640px)": 22 },
    fontWeight: 550,
    lineHeight: 1.25,
    letterSpacing: "-0.025em",
  },
  previewHead: {
    display: "flex",
    gap: 8,
    alignItems: "center",
    justifyContent: "space-between",
    fontSize: 13,
    flexWrap: "wrap",
  },
  expandPreview: {
    cursor: "pointer",
    borderWidth: 0,
    backgroundColor: "transparent",
    color: "var(--console-accent-text)",
    font: "inherit",
    textDecoration: "underline",
    textUnderlineOffset: 3,
    minHeight: 32,
    padding: 0,
  },
  reader: {
    display: "flex",
    flexDirection: "column",
    gap: 18,
    alignItems: "start",
    width: "100%",
    maxWidth: 810,
    marginInline: "auto",
    boxSizing: "border-box",
    padding: { default: 32, "@media (max-width: 640px)": 16 },
    height: "100%",
    minHeight: 0,
  },
  readerHead: {
    display: "grid",
    gap: 8,
    paddingInlineEnd: 44,
    maxHeight: "25%",
    overflowY: "auto",
    width: "100%",
    boxSizing: "border-box",
    flexShrink: 0,
  },
  rewriteRow: {
    display: "grid",
    gridTemplateColumns: "minmax(0,1fr)",
    gap: 8,
    padding: 16,
    marginBottom: 14,
    borderRadius: 10,
    backgroundColor: "var(--console-card-soft)",
  },
  readerText: {
    overflowY: "auto",
    whiteSpace: "pre-wrap",
    overflowWrap: "anywhere",
    fontFamily: "var(--console-ui)",
    fontSize: 17,
    lineHeight: 1.8,
    margin: 0,
    flex: 1,
    width: "100%",
    minHeight: 60,
    padding: 4,
    boxSizing: "border-box",
  },
  added: {
    textDecoration: "none",
    backgroundColor: "color-mix(in srgb, var(--console-ok) 17%, transparent)",
    borderRadius: 3,
  },
  removed: {
    textDecoration: "line-through",
    textDecorationColor: "var(--console-err)",
    backgroundColor: "color-mix(in srgb, var(--console-err) 12%, transparent)",
    borderRadius: 3,
  },
  preview: {
    fontFamily: "var(--console-ui)",
    fontSize: 15,
    borderRadius: 10,
    padding: { default: 16, "@media (max-width: 380px)": 9 },
  },
  reviewActions: {
    borderTopStyle: "solid",
    borderTopWidth: 1,
    borderTopColor: "var(--console-rule)",
    paddingTop: 14,
    marginTop: 4,
    gap: 6,
  },
  saveChoices: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr) max-content",
    gap: 6,
    minWidth: 0,
    marginInlineStart: "auto",
  },
  saveForGuide: {
    overflowWrap: "anywhere",
    justifyContent: "center",
  },
  confirmButton: {
    marginInlineStart: "auto",
    backgroundColor: "var(--console-text)",
    borderColor: "var(--console-text)",
    color: "var(--console-frame)",
    fontWeight: 600,
  },
  deleteButton: {
    backgroundColor: "var(--console-err)",
    borderColor: "var(--console-err)",
    color: "var(--console-frame)",
  },
  success: { color: "var(--console-ok)" },
  imageTrigger: {
    display: "block",
    width: "100%",
    padding: 0,
    borderWidth: 0,
    backgroundColor: "transparent",
    cursor: "zoom-in",
    minHeight: 44,
    ":focus-visible": {
      outlineWidth: 2,
      outlineStyle: "solid",
      outlineColor: "var(--console-accent)",
      outlineOffset: 2,
    },
  },
  fullImage: {
    width: "100%",
    height: "auto",
    maxHeight: "60dvh",
    objectFit: "contain",
  },
  userTurn: {
    marginLeft: "auto",
    width: "fit-content",
    maxWidth: "min(580px, 94%)",
    backgroundColor: "var(--console-card-soft)",
    borderRadius: "19px 19px 4px 19px",
    padding: { default: "14px 16px", "@media (max-width: 640px)": "9px 13px" },
  },
  source: {
    whiteSpace: "pre-wrap",
    overflowWrap: "anywhere",
    overflow: "auto",
    maxHeight: "min(40dvh, 320px)",
    padding: 12,
    margin: 0,
    fontFamily: "var(--console-mono)",
    fontSize: 12,
    lineHeight: 1.6,
    backgroundColor: "var(--console-card-soft)",
  },
  outgoing: {
    padding: 12,
    margin: 0,
    whiteSpace: "pre-wrap",
    overflowWrap: "anywhere",
    fontFamily: "var(--console-ui)",
    fontSize: 16,
    lineHeight: 1.5,
    backgroundColor: "var(--console-card-soft)",
  },
  footnotes: {
    minWidth: 0,
    marginTop: 6,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopStyle: "solid",
    borderTopColor: "var(--console-rule)",
    fontFamily: "var(--console-ui)",
    lineHeight: 1.4,
  },
  sourceList: {
    listStyleType: "none",
    margin: 0,
    padding: 0,
    display: "grid",
    gap: 6,
  },
  sourceRow: {
    display: "grid",
    gridTemplateColumns: "1.2em minmax(0, 1fr)",
    alignItems: "baseline",
    fontSize: 14,
  },
  sourceNumber: {
    fontSize: 11,
    color: "var(--console-text-muted)",
    fontFamily: "var(--console-mono)",
    position: "relative",
    top: -3,
  },
  sourceBody: { minWidth: 0, overflowWrap: "anywhere" },
  /** A retrieved source's kind, beside its linked name. */
  sourceType: {
    fontFamily: "var(--console-mono)",
    fontSize: 12,
    color: "var(--console-text-muted)",
  },
  /** Keep the source and its type together, with a larger touch target. */
  sourceAddress: {
    display: "inline-flex",
    alignItems: "center",
    minHeight: { default: 28, "@media (pointer: coarse)": 44 },
    maxWidth: "100%",
    minWidth: 0,
    padding: 0,
    borderWidth: 0,
    textAlign: "start",
    overflowWrap: "anywhere",
    font: "inherit",
    color: "var(--console-accent-text)",
    textDecoration: "underline",
    backgroundColor: "transparent",
    cursor: "pointer",
  },
  excerpt: {
    margin: 0,
    fontSize: 13,
    lineHeight: 1.55,
    color: "var(--console-text-muted)",
    overflowWrap: "anywhere",
  },
  excerptToggle: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr) 16px",
    alignItems: "baseline",
    gap: 8,
    width: "100%",
    minHeight: { default: 28, "@media (pointer: coarse)": 44 },
    font: "inherit",
    textAlign: "start",
    padding: 0,
    borderWidth: 0,
    backgroundColor: "transparent",
    cursor: "pointer",
    color: { default: "inherit", ":hover": "var(--console-text)" },
    ":focus-visible": {
      outlineColor: "var(--console-accent)",
      outlineStyle: "solid",
      outlineWidth: 2,
      outlineOffset: 2,
    },
  },
  emptyConversation: {
    margin: "clamp(16px, 10vh, 100px) 0 0",
    color: "var(--console-text)",
  },
  // Your brain's mark: a small lit dot, as beside its answers.
  brainMark: {
    flexShrink: 0,
    width: 6,
    height: 6,
    borderRadius: 999,
    backgroundColor: "var(--console-accent)",
    boxShadow:
      "0 0 0 3px color-mix(in srgb, var(--console-accent) 22%, transparent)",
  },
  // Your brain's answers on the Chat page read in the manuscript face.
  answer: {
    fontFamily: "var(--console-display)",
    // A text cut of the display face: light, at a reading optical size.
    fontWeight: 380,
    fontVariationSettings: '"SOFT" 50, "opsz" 30',
    fontSize: { default: 17, "@media (max-width: 640px)": 16 },
    lineHeight: { default: 1.6, "@media (max-width: 640px)": 1.5 },
  },
  thread: {
    display: "flex",
    flexDirection: "column",
    minWidth: 0,
    minHeight: 0,
    overflow: "hidden",
  },
  threadScroll: {
    flex: 1,
    outlineWidth: {
      default: null,
      ":focus-visible": 2,
    },
    outlineStyle: {
      default: null,
      ":focus-visible": "solid",
    },
    outlineColor: {
      default: null,
      ":focus-visible": "var(--console-accent)",
    },
    outlineOffset: -2,
    minHeight: 0,
    minWidth: 0,
    overflowY: "auto",
    overscrollBehavior: "contain",
    scrollbarWidth: "thin",
    scrollbarColor: "var(--console-rule-strong) transparent",
  },
  manuscript: {
    minWidth: 0,
    maxWidth: 740,
    marginInline: "auto",
    padding: {
      default: "26px 24px",
      "@media (max-width: 640px)": "14px 16px 0",
    },
  },
  turn: {
    scrollMarginBlock: 20,
    ":focus": {
      outlineStyle: "solid",
      outlineColor: "var(--console-accent)",
      outlineWidth: 2,
      outlineOffset: 2,
    },
    display: "grid",
    gridTemplateColumns: "minmax(0,1fr)",
    gap: { default: 8, "@media (max-width: 640px)": 6 },
    padding: 0,
    marginBottom: { default: 30, "@media (max-width: 640px)": 20 },
    minWidth: 0,
  },
  speaker: {
    display: "inline-flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
    paddingTop: 0,
    fontFamily: "var(--console-ui)",
    fontWeight: 600,
    fontSize: 14,
    lineHeight: 1.6,
    color: "var(--console-text)",
  },
  turnBody: {
    display: "grid",
    gap: 12,
    minWidth: 0,
    fontFamily: "var(--console-ui)",
    fontSize: 16,
    fontWeight: 400,
    lineHeight: 1.62,
    color: "var(--console-text)",
    overflowWrap: "anywhere",
  },
  userBody: { fontWeight: 400 },
  paragraph: { margin: 0, whiteSpace: "pre-wrap", overflowWrap: "anywhere" },
  cards: {
    display: "grid",
    gap: { default: 12, "@media (max-width: 640px)": 8 },
    minWidth: 0,
  },
  attachmentPreview: {
    display: "block",
    width: "100%",
    maxWidth: "100%",
    height: "auto",
    maxHeight: 260,
    objectFit: "contain",
    backgroundColor: "var(--console-card)",
  },
  card: {
    display: "grid",
    gap: 10,
    minWidth: 0,
    padding: 16,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "var(--console-rule)",
    borderRadius: 14,
    backgroundColor: "var(--console-card)",
    fontFamily: "var(--console-ui)",
    fontSize: 14,
    fontWeight: 400,
    lineHeight: 1.6,
    overflowWrap: "anywhere",
    overflowX: "auto",
  },
  kicker: {
    fontFamily: "var(--console-mono)",
    fontSize: 11,
    color: "var(--console-text-dim)",
  },
  cardHeading: { margin: 0 },
  cardText: {
    margin: 0,
    fontFamily: "var(--console-ui)",
    fontSize: 12,
    lineHeight: 1.6,
  },
  empty: {
    margin: "16px 0",
    fontFamily: "var(--console-ui)",
    fontSize: 12,
    lineHeight: 1.6,
    color: "var(--console-text-dim)",
    overflowWrap: "anywhere",
  },
  error: { color: "var(--console-err)" },
});
