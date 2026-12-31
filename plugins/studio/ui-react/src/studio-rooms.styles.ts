import * as stylex from "@stylexjs/stylex";

const PHONE = "@media (max-width: 640px)";
const WIDE = "@media (min-width: 1200px)";

/** Rooms and direct messages: who somebody is, who can read, and starting one. */
export const roomStyles: Record<
  | "face"
  | "tone0"
  | "tone1"
  | "tone2"
  | "tone3"
  | "tone4"
  | "tone5"
  | "roomFace"
  | "brainFace"
  | "theirBrainFace"
  | "small"
  | "faces"
  | "row"
  | "rowCopy"
  | "preview"
  | "fresh"
  | "count"
  | "alert"
  | "topicAlert"
  | "preference"
  | "control"
  | "who"
  | "whoText"
  | "whoMore"
  | "mention"
  | "message"
  | "messageBody"
  | "body"
  | "talk"
  | "aside"
  | "asideHead"
  | "asideTitle"
  | "asideHeading"
  | "asideText"
  | "person"
  | "notice"
  | "choice"
  | "chosen"
  | "choices"
  | "field"
  | "form"
  | "reply"
  | "marked"
  | "missed"
  | "review"
  | "reviewRow"
  | "elsewhere"
  | "closed"
  | "unlock"
  | "entry"
  | "entryLink"
  | "passage"
  | "missedText"
  | "missedPoints"
  | "newLine"
  | "picking"
  | "pickingText"
  | "event"
  | "via"
  | "sees"
  | "last"
  | "personAction"
  | "wholeNote"
  | "partActions"
  | "points"
  | "tick"
  | "faceless"
  | "tools"
  | "toolRow"
  | "askField"
  | "forYou"
  | "forYouHead"
  | "forYouNote"
  | "waiting"
  | "waitingLink",
  stylex.StyleXStyles
> = stylex.create({
  tools: { display: "flex", alignItems: "center", gap: 4, flexShrink: 0 },
  askField: { minHeight: { default: 72, [PHONE]: 88 }, flexShrink: 0 },
  toolRow: {
    display: "flex",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 4,
    flexShrink: 0,
    paddingBlock: 2,
    paddingInline: { default: 14, [PHONE]: 8 },
  },
  forYou: {
    maxWidth: 640,
    paddingBottom: 6,
    marginBottom: 6,
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: "var(--console-rule)",
  },
  forYouHead: { display: "flex", alignItems: "center", gap: 8 },
  forYouNote: {
    paddingInline: 16,
    fontFamily: "var(--console-ui)",
    fontSize: 13,
    color: "var(--console-text-muted)",
  },
  waiting: { position: "relative", minWidth: 0 },
  waitingLink: { textDecoration: "none", paddingInlineEnd: 44 },
  // People are round; rooms and the brain are square.
  face: {
    display: "inline-grid",
    placeItems: "center",
    flexShrink: 0,
    width: 34,
    height: 34,
    borderRadius: "50%",
    color: "#20231f",
    fontFamily: "var(--console-ui)",
    fontSize: 13,
    fontWeight: 600,
    lineHeight: 1,
  },
  tone0: { backgroundColor: "#daed73" },
  tone1: { backgroundColor: "#f3c9a5" },
  tone2: { backgroundColor: "#bcd8cf" },
  tone3: { backgroundColor: "#d9c8e8" },
  tone4: { backgroundColor: "#f0dd8f" },
  tone5: { backgroundColor: "#c3d3ee" },
  roomFace: {
    borderRadius: 8,
    backgroundColor: "var(--console-card-soft)",
    color: "var(--console-text)",
  },
  brainFace: {
    borderRadius: 8,
    backgroundColor: "var(--console-accent)",
    color: "var(--console-on-accent)",
  },
  theirBrainFace: { backgroundColor: "#526013", color: "#fffaf3" },
  small: {
    width: 24,
    height: 24,
    fontSize: 10,
    boxShadow: "0 0 0 2px var(--console-frame)",
    ":not(:first-child)": { marginInlineStart: -5 },
  },
  faces: { display: "inline-flex", flexShrink: 0 },
  row: {
    display: "grid",
    gridTemplateColumns: "34px minmax(0,1fr) auto",
    alignItems: "center",
    gap: 10,
    paddingInlineEnd: 12,
  },
  rowCopy: { display: "grid", minWidth: 0 },
  alert: {
    position: "fixed",
    insetBlockStart: 60,
    insetInlineEnd: 12,
    zIndex: 20,
    display: "flex",
    alignItems: "center",
    gap: 8,
    padding: 8,
    maxWidth: "calc(100vw - 24px)",
    backgroundColor: "var(--console-card)",
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "var(--console-rule)",
    borderRadius: 10,
    boxShadow: "0 6px 18px rgba(0,0,0,.12)",
  },
  elsewhere: {
    margin: 0,
    padding: "4px 12px 12px",
    fontFamily: "var(--console-ui)",
    fontSize: 13,
    lineHeight: 1.5,
    color: "var(--console-text-muted)",
  },
  closed: {
    margin: 0,
    padding: "16px 24px",
    fontFamily: "var(--console-ui)",
    fontSize: 14,
    lineHeight: 1.5,
    color: "var(--console-text-muted)",
  },
  unlock: {
    color: "var(--console-accent-text)",
    textDecorationLine: "underline",
    textUnderlineOffset: 3,
  },
  preview: {
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    fontFamily: "var(--console-ui)",
    fontSize: 13,
    lineHeight: 1.5,
    color: "var(--console-text-muted)",
  },
  fresh: { fontWeight: 700 },
  count: {
    minWidth: 21,
    paddingInline: 6,
    borderRadius: 11,
    backgroundColor: "var(--console-accent)",
    color: "var(--console-on-accent)",
    fontFamily: "var(--console-ui)",
    fontSize: 12,
    fontWeight: 600,
    lineHeight: "21px",
    textAlign: "center",
  },
  who: {
    display: "inline-flex",
    alignItems: "center",
    gap: 8,
    maxWidth: "100%",
    minHeight: 28,
    padding: 0,
    borderWidth: 0,
    backgroundColor: "transparent",
    fontFamily: "var(--console-ui)",
    fontSize: 13,
    color: {
      default: "var(--console-text-muted)",
      ":hover": "var(--console-accent-text)",
    },
    cursor: "pointer",
  },
  whoMore: { flexShrink: 0, textDecoration: "underline" },
  mention: { fontWeight: 650, color: "var(--console-accent-text)" },
  whoText: {
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  message: {
    display: "grid",
    gridTemplateColumns: "34px minmax(0,1fr)",
    gap: 12,
    marginBottom: { default: 20, [PHONE]: 16 },
  },
  messageBody: { display: "grid", gap: 2, minWidth: 0 },
  // The conversation, with who is in it beside or over it.
  body: {
    position: "relative",
    display: "flex",
    flex: 1,
    minWidth: 0,
    minHeight: 0,
  },
  talk: {
    display: "flex",
    flexDirection: "column",
    flex: 1,
    minWidth: 0,
    minHeight: 0,
  },
  aside: {
    position: { default: "absolute", [WIDE]: "static" },
    inset: 0,
    zIndex: 2,
    width: { default: "auto", [WIDE]: 292 },
    flexShrink: 0,
    overflowY: "auto",
    padding: { default: 20, [PHONE]: 16 },
    borderInlineStartWidth: { default: 0, [WIDE]: 1 },
    borderInlineStartStyle: "solid",
    borderInlineStartColor: "var(--console-rule)",
    backgroundColor: "var(--console-frame)",
  },
  asideHead: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
  },
  asideTitle: {
    margin: 0,
    fontFamily: "var(--console-ui)",
    fontSize: 17,
    fontWeight: 600,
    color: "var(--console-text)",
  },
  asideHeading: {
    margin: "22px 0 4px",
    fontFamily: "var(--console-ui)",
    fontSize: 14,
    fontWeight: 600,
    color: "var(--console-text)",
  },
  asideText: {
    margin: "0 0 10px",
    fontFamily: "var(--console-ui)",
    fontSize: 14,
    lineHeight: 1.5,
    color: "var(--console-text-muted)",
  },
  person: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    paddingBlock: 6,
    fontFamily: "var(--console-ui)",
    fontSize: 14,
    color: "var(--console-text)",
  },
  notice: {
    margin: "0 0 20px",
    padding: "11px 14px",
    borderRadius: 9,
    backgroundColor: "var(--console-card-soft)",
    fontFamily: "var(--console-ui)",
    fontSize: 14,
    lineHeight: 1.5,
    color: "var(--console-text)",
  },
  choices: {
    display: "grid",
    gap: 2,
    maxHeight: "46dvh",
    marginBlock: 6,
    overflowY: "auto",
  },
  choice: {
    display: "grid",
    gridTemplateColumns: "34px minmax(0,1fr) auto",
    alignItems: "center",
    gap: 12,
    width: "100%",
    minHeight: 54,
    padding: "8px 10px",
    borderWidth: 0,
    borderRadius: 10,
    backgroundColor: {
      default: "transparent",
      ":hover": "var(--console-card-soft)",
    },
    fontFamily: "var(--console-ui)",
    fontSize: 15,
    color: "var(--console-text)",
    textAlign: "left",
    cursor: { default: "pointer", ":disabled": "default" },
    opacity: { default: null, ":disabled": 0.65 },
  },
  chosen: { backgroundColor: "var(--console-card-soft)" },
  form: { display: "grid", gap: 16 },
  topicAlert: { insetBlockStart: 120 },
  preference: {
    display: "grid",
    gridTemplateColumns: "minmax(0,1fr)",
    gap: 8,
    marginBottom: 12,
    overflowWrap: "anywhere",
    fontFamily: "var(--console-ui)",
    fontSize: 14,
    lineHeight: 1.45,
  },
  control: {
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "var(--console-rule)",
    borderRadius: 8,
    backgroundColor: "var(--console-card)",
    color: "var(--console-text)",
    minHeight: 40,
    paddingInline: 10,
    width: "100%",
    boxSizing: "border-box",
    fontFamily: "var(--console-ui)",
    fontSize: 14,
  },
  // As tall as a finger needs, without pushing the message down.
  reply: { marginBlock: -10 },
  // Picked for a note, or where a link led.
  marked: {
    borderRadius: 10,
    backgroundColor: "var(--console-card-soft)",
    boxShadow: "0 0 0 8px var(--console-card-soft)",
  },
  entry: {
    paddingInline: { default: 14, [PHONE]: 4 },
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: "var(--console-rule)",
  },
  entryLink: {
    minHeight: { default: null, [PHONE]: 44 },
    color: "var(--console-accent-text)",
  },
  passage: {
    marginBlock: "4px 6px",
    marginInline: 0,
    paddingBlock: 4,
    paddingInline: 10,
    maxHeight: 160,
    overflowY: "auto",
    borderInlineStartWidth: 3,
    borderInlineStartStyle: "solid",
    borderInlineStartColor: "var(--console-accent)",
    backgroundColor: "var(--console-card-soft)",
    fontSize: 14,
    lineHeight: 1.5,
    whiteSpace: "pre-wrap",
    overflowWrap: "anywhere",
    color: "var(--console-text)",
  },
  review: {
    display: "grid",
    gridTemplateColumns: "minmax(0,1fr)",
    gap: 8,
    // What does not fit scrolls; nothing in it is squeezed to fit.
    gridAutoRows: "max-content",
    maxHeight: { default: "44dvh", [PHONE]: "60dvh" },
    overflowY: "auto",
    paddingBlock: 14,
    paddingInline: { default: 24, [PHONE]: 14 },
    overflowWrap: "anywhere",
    backgroundColor: "var(--console-card)",
    borderBottomWidth: 1,
    borderBottomColor: "var(--console-rule)",
    borderBottomStyle: "solid",
    fontFamily: "var(--console-ui)",
    fontSize: 14,
    lineHeight: 1.45,
  },
  reviewRow: {
    display: "flex",
    flexWrap: "wrap",
    gap: 6,
    alignItems: "center",
  },
  missed: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "start",
    gap: 8,
    maxHeight: "45%",
    overflowY: "auto",
    paddingBlock: 10,
    paddingInline: { default: 24, [PHONE]: 14 },
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: "var(--console-rule)",
    backgroundColor: "var(--console-card-soft)",
    fontFamily: "var(--console-ui)",
    fontSize: 14,
    lineHeight: 1.5,
    color: "var(--console-text)",
  },
  missedText: {
    flex: 1,
    minWidth: 0,
    overflowWrap: "anywhere",
    margin: 0,
    alignSelf: "center",
  },
  missedPoints: { marginBlock: 4, paddingInlineStart: 18 },
  newLine: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    marginBlock: "0 14px",
    fontFamily: "var(--console-ui)",
    fontSize: 13,
    fontWeight: 600,
    color: "var(--console-accent)",
    "::after": {
      content: '""',
      flex: 1,
      height: 1,
      backgroundColor: "currentColor",
      opacity: 0.4,
    },
  },
  picking: {
    display: "flex",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
    paddingBlock: 8,
    paddingInline: { default: 24, [PHONE]: 14 },
    fontFamily: "var(--console-ui)",
    fontSize: 14,
    color: "var(--console-text)",
  },
  pickingText: { flex: "1 1 220px", margin: 0 },
  // What happened to the room, between what was said in it.
  event: {
    margin: "0 0 20px",
    fontFamily: "var(--console-ui)",
    fontSize: 13,
    lineHeight: 1.5,
    textAlign: "center",
    color: "var(--console-text-muted)",
  },
  via: {
    marginInlineStart: 8,
    paddingInline: 6,
    borderRadius: 5,
    backgroundColor: "var(--console-card-soft)",
    fontFamily: "var(--console-ui)",
    fontSize: 12,
    fontWeight: 500,
    lineHeight: "20px",
    color: "var(--console-text-muted)",
  },
  last: { paddingBlock: "8px 20px" },
  sees: {
    margin: 0,
    paddingBlock: "8px 0",
    paddingInline: { default: 24, [PHONE]: 14 },
    fontFamily: "var(--console-ui)",
    fontSize: 13,
    lineHeight: 1.5,
    color: "var(--console-text-muted)",
  },
  personAction: { flexShrink: 0, marginInlineStart: "auto" },
  wholeNote: { whiteSpace: "normal" },
  partActions: { display: "flex", flexWrap: "wrap", gap: 8, marginTop: 6 },
  points: {
    margin: 0,
    paddingInlineStart: 18,
    fontFamily: "var(--console-ui)",
    fontSize: 14,
    lineHeight: 1.6,
    color: "var(--console-text-muted)",
  },
  tick: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    minHeight: 44,
    fontFamily: "var(--console-ui)",
    fontSize: 14,
    color: "var(--console-text)",
    cursor: "pointer",
  },
  faceless: { gridTemplateColumns: "minmax(0,1fr) auto" },
  field: {
    display: "grid",
    gap: 5,
    fontFamily: "var(--console-ui)",
    fontSize: 14,
    fontWeight: 600,
    color: "var(--console-text)",
  },
});
