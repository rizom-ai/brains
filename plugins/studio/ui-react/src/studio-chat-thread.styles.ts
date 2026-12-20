import * as stylex from "@stylexjs/stylex";

/** The open conversation's turns: the manuscript, the brain's answers and their sources, cards and attachments. */
export const chatThreadStyles: Record<
  | "imageTrigger"
  | "fullImage"
  | "userTurn"
  | "source"
  | "outgoing"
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
    maxWidth: "min(580px, 100%)",
    backgroundColor: "var(--console-card-soft)",
    borderRadius: "12px 12px 2px 12px",
    padding: { default: "14px 16px", "@media (max-width: 640px)": "9px 13px" },
    "@media (max-width: 640px)": { width: "fit-content", maxWidth: "94%" },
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
  sourceList: {
    listStyleType: "none",
    margin: 0,
    padding: 0,
  },
  sourceRow: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    columnGap: 10,
    justifyContent: "space-between",
    fontSize: 14,
  },
  /** A retrieved source's kind, beside its linked name. */
  sourceType: {
    fontFamily: "var(--console-mono)",
    fontSize: 12,
    color: "var(--console-text-muted)",
  },
  /** Same target size for a direct link and an address resolved on demand. */
  sourceAddress: {
    display: "inline-flex",
    alignItems: "center",
    minHeight: 44,
    minWidth: 0,
    padding: 0,
    border: 0,
    textAlign: "start",
    overflowWrap: "anywhere",
    font: "inherit",
    color: "var(--console-accent-text)",
    textDecoration: "underline",
    backgroundColor: "transparent",
    cursor: "pointer",
  },
  emptyConversation: { margin: 0 },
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
    display: "grid",
    gridTemplateColumns: "minmax(0,1fr)",
    gap: { default: 8, "@media (max-width: 640px)": 4 },
    padding: 0,
    marginBottom: { default: 26, "@media (max-width: 640px)": 16 },
    minWidth: 0,
  },
  speaker: {
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    paddingTop: 0,
    fontFamily: "var(--console-mono)",
    fontSize: 11,
    lineHeight: 1.6,
    color: "var(--console-text-muted)",
  },
  turnBody: {
    display: "grid",
    gap: 12,
    minWidth: 0,
    fontFamily: "var(--console-ui)",
    fontSize: { default: 16, "@media (max-width: 640px)": 15 },
    fontWeight: 400,
    lineHeight: 1.65,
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
    borderRadius: 5,
    fontFamily: "var(--console-ui)",
    fontSize: 12,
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
