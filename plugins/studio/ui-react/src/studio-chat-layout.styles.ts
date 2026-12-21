import * as stylex from "@stylexjs/stylex";
export const chatLayout: Record<
  | "imageTrigger"
  | "fullImage"
  | "toolbar"
  | "toolbarButton"
  | "details"
  | "composerBar"
  | "composerSpace"
  | "compactBack"
  | "jumpLabel"
  | "userTurn"
  | "source"
  | "outgoing"
  | "footnotes"
  | "sourceList"
  | "sourceRow"
  | "sourceNumber"
  | "sourceBody"
  | "excerptToggle"
  | "sourceType"
  | "sourceAddress"
  | "uploadStrip"
  | "uploadPreview"
  | "uploadName"
  | "root"
  | "contextNote"
  | "batchList"
  | "findField"
  | "editRoom"
  | "split"
  | "readPane"
  | "editBody"
  | "pick"
  | "documentFrame"
  | "shell"
  | "frame"
  | "room"
  | "emptyConversation"
  | "picker"
  | "conversations"
  | "conversationsHidden"
  | "threadHidden"
  | "railEmpty"
  | "railHead"
  | "phoneGoneFlex"
  | "railTitle"
  | "dayLabel"
  | "sessionNote"
  | "brainMark"
  | "avatar"
  | "newChat"
  | "about"
  | "openEntry"
  | "phoneCommands"
  | "starters"
  | "starter"
  | "answer"
  | "thread"
  | "threadHead"
  | "sessionList"
  | "sessionRow"
  | "pin"
  | "session"
  | "activeSession"
  | "sessionTitle"
  | "sessionControls"
  | "sessionFilterSelect"
  | "timestamp"
  | "actions"
  | "title"
  | "context"
  | "contextBody"
  | "contextItem"
  | "threadScroll"
  | "manuscript"
  | "turn"
  | "speaker"
  | "turnBody"
  | "turnMenu"
  | "impact"
  | "runStatus"
  | "runBar"
  | "userBody"
  | "paragraph"
  | "cards"
  | "card"
  | "attachmentPreview"
  | "kicker"
  | "empty"
  | "activity"
  | "disclosure"
  | "timeline"
  | "excerpt"
  | "reference"
  | "review"
  | "reviewFlag"
  | "reviewTitle"
  | "preview"
  | "previewHead"
  | "expandPreview"
  | "reader"
  | "readerHead"
  | "readerText"
  | "added"
  | "removed"
  | "reviewJump"
  | "reviewActions"
  | "confirmButton"
  | "deleteButton"
  | "success"
  | "error"
  | "form"
  | "phoneForm"
  | "noFiles"
  | "phoneSend"
  | "sendSurface"
  | "filename"
  | "uploadHint"
  | "composer"
  | "composerHint"
  | "input"
  | "uploadInput"
  | "attachButton"
  | "uploadList"
  | "upload"
  | "headCopy"
  | "subheading"
  | "button"
  | "primaryButton"
  | "cardHeading"
  | "cardText",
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
  toolbar: { display: "flex", alignItems: "center", gap: 2, flexShrink: 0 },
  toolbarButton: {
    minHeight: 44,
    minWidth: 44,
    padding: "8px 10px",
    fontSize: 12,
  },
  details: { display: "grid", gap: 16, minWidth: 0 },
  compactBack: {
    display: {
      default: "none",
      "@media (min-width: 641px) and (max-height: 520px)": "inline-flex",
    },
    minHeight: 44,
    minWidth: 44,
  },
  jumpLabel: {
    display: {
      default: "inline",
      "@media (max-height: 520px)": "none",
    },
  },
  // Send sits at the end, under the hand that types; attaching, when
  // offered, at the start.
  composerBar: {
    display: "flex",
    justifyContent: "flex-end",
    alignItems: "center",
    gap: { default: 8, "@media (max-width: 640px)": 0 },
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
    border: 0,
    textAlign: "start",
    overflowWrap: "anywhere",
    font: "inherit",
    color: "var(--console-accent-text)",
    textDecoration: "underline",
    backgroundColor: "transparent",
    cursor: "pointer",
  },
  uploadStrip: {
    gridColumn: "1 / -1",
    display: "flex",
    overflowX: "auto",
    maxHeight: 100,
    gap: 8,
    minWidth: 0,
    scrollbarWidth: "thin",
    marginBottom: 6,
    "@media (max-width: 640px)": {
      maxHeight: 76,
      marginBottom: 0,
      padding: "4px 4px 0",
      scrollSnapType: "x proximity",
    },
  },
  uploadHint: { gridColumn: "1 / -1", paddingInline: 8 },
  uploadPreview: { width: 40, height: 40, objectFit: "cover", borderRadius: 4 },
  filename: {
    display: "block",
    "@media (max-width: 640px)": {
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      fontWeight: 600,
    },
  },
  uploadName: { minWidth: 0, flex: 1, overflowWrap: "anywhere", fontSize: 12 },
  sessionControls: {
    display: "grid",
    gap: 8,
    minWidth: 0,
    padding: "12px 16px 4px",
    fontSize: 12,
    color: "var(--console-text-muted)",
  },
  // The index is a narrow column: its controls stay one field tall each and
  // carry their own labels, so the list starts near the top of the rail.
  sessionFilterSelect: {
    width: "100%",
    minWidth: 0,
    minHeight: { default: 38, "@media (max-width: 640px)": 44 },
    fontSize: { default: 13, "@media (max-width: 640px)": 16 },
  },
  composerHint: {
    display: {
      default: "block",
      "@media (max-width: 640px)": "none",
      "@media (max-height: 520px)": "none",
    },
    marginTop: 8,
    fontSize: 11,
    lineHeight: 1.4,
    color: "var(--console-text-muted)",
  },
  shell: {
    display: "grid",
    flex: 1,
    minHeight: 0,
    minWidth: 0,
    overflow: "hidden",
  },
  root: {
    display: "flex",
    flexDirection: "column",
    height: "100dvh",
    maxHeight: "100dvh",
    ":is([data-chat-keyboard])": {
      "@media (max-width: 900px)": {
        position: "fixed",
        insetInline: 0,
        top: "var(--chat-offset)",
        height: "var(--chat-height)",
      },
    },
    minHeight: 0,
    minWidth: 0,
    overflow: "hidden",
  },
  frame: {
    display: "flex",
    flexDirection: "column",
    minWidth: 0,
    minHeight: 0,
    overflow: "hidden",
    padding: 0,
    gap: 0,
  },
  // The conversations beside the open one; on a phone, one or the other.
  room: {
    display: "grid",
    gridTemplateColumns: {
      default: "minmax(260px, 320px) minmax(0,1fr)",
      "@media (max-width: 640px)": "minmax(0,1fr)",
      "@media (max-height: 520px)": "minmax(0,1fr)",
    },
    gap: 0,
    flex: 1,
    minHeight: 0,
    minWidth: 0,
    overflow: "hidden",
  },
  emptyConversation: {
    margin: "clamp(16px, 10vh, 100px) 0 0",
    color: "var(--console-text)",
  },
  conversations: {
    display: "grid",
    gridTemplateRows: "auto minmax(0,1fr)",
    minHeight: 0,
    minWidth: 0,
    overflow: "hidden",
    borderRightWidth: { default: 1, "@media (max-width: 640px)": 0 },
    borderRightStyle: "solid",
    borderRightColor: "var(--console-rule)",
    backgroundColor:
      "color-mix(in srgb, var(--console-card-soft) 65%, var(--console-frame))",
  },
  conversationsHidden: {
    display: {
      default: "grid",
      "@media (max-width: 640px)": "none",
      "@media (max-height: 520px)": "none",
    },
  },
  threadHidden: {
    display: {
      default: "flex",
      "@media (max-width: 640px)": "none",
      "@media (max-height: 520px)": "none",
    },
  },
  // A head the phone's top bar replaces.
  phoneGoneFlex: {
    display: { default: "flex", "@media (max-width: 640px)": "none" },
  },
  railHead: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    minWidth: 0,
  },
  railTitle: {
    margin: 0,
    fontFamily: "var(--console-ui)",
    fontSize: 15,
    fontWeight: 600,
    color: "var(--console-text)",
  },
  railEmpty: {
    margin: 0,
    paddingBlock: 12,
    paddingInline: 16,
    fontFamily: "var(--console-ui)",
    fontSize: 12,
    lineHeight: 1.6,
    color: "var(--console-text-muted)",
  },
  dayLabel: {
    margin: "14px 16px 4px",
    fontFamily: "var(--console-mono)",
    fontSize: 11,
    fontWeight: 600,
    letterSpacing: "0.06em",
    textTransform: "uppercase",
    color: "var(--console-text-muted)",
  },
  sessionNote: {
    display: "flex",
    alignItems: "center",
    gap: 6,
    minWidth: 0,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    fontFamily: "var(--console-ui)",
    fontSize: 12,
    lineHeight: 1.5,
    color: "var(--console-text-muted)",
  },
  newChat: {
    backgroundColor: "var(--studio-selected, var(--console-card))",
    color: "var(--studio-on-selected, var(--console-text))",
    borderRadius: 9,
  },
  avatar: {
    borderRadius: "50%",
    backgroundColor: "var(--studio-selected, var(--console-card-soft))",
    color: "var(--studio-on-selected, var(--console-text))",
  },
  // A small lit dot marks the conversation's linked entry.
  brainMark: {
    flexShrink: 0,
    width: 6,
    height: 6,
    borderRadius: 999,
    backgroundColor: "var(--console-accent)",
    boxShadow:
      "0 0 0 3px color-mix(in srgb, var(--console-accent) 22%, transparent)",
  },
  // It gives way before the title does, and opens the entry it names.
  about: {
    flexShrink: 3,
    minWidth: 0,
    maxWidth: "45%",
    textDecoration: { default: "none", ":hover": "underline" },
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    paddingBlock: 2,
    paddingInline: 10,
    borderRadius: 999,
    fontFamily: "var(--console-ui)",
    fontSize: 12,
    color: "var(--console-accent-text)",
    backgroundColor: "var(--console-accent-soft)",
    display: { default: "inline-block", "@media (max-width: 640px)": "none" },
  },
  openEntry: {
    display: "inline-flex",
    alignItems: "center",
    minHeight: 44,
    paddingInline: 10,
    overflowWrap: "anywhere",
    fontFamily: "var(--console-ui)",
    fontSize: 14,
    color: {
      default: "var(--console-accent-text)",
      ":hover": "var(--console-text)",
    },
    textDecoration: "none",
  },
  phoneCommands: {
    display: { default: "none", "@media (max-width: 640px)": "flex" },
    flexWrap: "wrap",
    alignItems: "center",
    gap: 4,
  },
  starters: {
    display: "flex",
    flexShrink: 0,
    flexWrap: "wrap",
    gap: 6,
    marginBottom: 8,
    "@media (max-width: 640px)": {
      flexWrap: "nowrap",
      overflowX: "auto",
      padding: 3,
      marginBottom: 2,
    },
  },
  starter: {
    minHeight: { default: 30, "@media (max-width: 640px)": 44 },
    "@media (max-width: 640px)": { flexShrink: 0, maxWidth: "90%" },
    paddingBlock: 4,
    paddingInline: 12,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "var(--console-rule-strong)",
    borderRadius: 999,
    backgroundColor: "var(--console-card)",
    color: "var(--console-text)",
    fontFamily: "var(--console-ui)",
    fontSize: 13,
    cursor: "pointer",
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
  picker: {
    "--console-text-muted":
      "color-mix(in srgb, var(--color-text-light) 70%, var(--color-text))",
    display: "grid",
    gridTemplateRows: "auto auto minmax(0,1fr)",
    maxHeight: "65dvh",
    minHeight: 0,
    overflow: "hidden",
  },
  thread: {
    display: "flex",
    flexDirection: "column",
    minWidth: 0,
    minHeight: 0,
    overflow: "hidden",
  },
  threadHead: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    minWidth: 0,
    flexShrink: 0,
    minHeight: {
      default: 54,
      "@media (max-height: 520px)": 46,
    },
    padding: {
      default: "4px 24px",
      "@media (max-width: 640px)": "4px 10px",
      "@media (max-height: 520px)": "0 10px",
    },
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: "var(--console-rule)",
    marginBottom: 0,
  },
  title: {
    margin: 0,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    minWidth: 0,
    fontFamily: "var(--console-ui)",
    fontSize: 15,
    fontWeight: 600,
    lineHeight: 1.5,
    color: "var(--console-text)",
  },
  headCopy: { minWidth: 0, flex: 1 },
  actions: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 },
  sessionList: {
    paddingInline: 10,
    display: "grid",
    alignContent: "start",
    minHeight: 0,
    minWidth: 0,
    overflowY: "auto",
  },
  sessionRow: { position: "relative", minWidth: 0 },
  pin: {
    position: "absolute",
    top: 6,
    right: 5,
    width: 36,
    height: 36,
    borderWidth: 0,
    borderRadius: 9,
    fontSize: 18,
    backgroundColor: "transparent",
    color: "var(--console-text-muted)",
    cursor: "pointer",
    ":hover": {
      backgroundColor: "var(--console-card-soft)",
      color: "var(--console-text)",
    },
  },
  session: {
    display: "grid",
    gap: 2,
    width: "100%",
    minWidth: 0,
    padding: "11px 40px 11px 12px",
    marginBottom: 4,
    borderWidth: 1,
    borderRadius: 10,
    borderStyle: "solid",
    borderColor: "transparent",
    backgroundColor: "transparent",
    color: "var(--console-text)",
    textAlign: "left",
    cursor: "pointer",
    ":hover": { color: "var(--console-accent-text)" },
    ":focus-visible": {
      outlineWidth: 2,
      outlineStyle: "solid",
      outlineColor: "var(--console-accent)",
      outlineOffset: -2,
    },
  },
  activeSession: {
    borderColor: "var(--console-rule-strong)",
    backgroundColor: "var(--console-card)",
    boxShadow: "var(--console-shadow-card)",
  },
  sessionTitle: {
    fontFamily: "var(--console-ui)",
    fontSize: 14,
    fontWeight: 550,
    lineHeight: 1.45,
    overflowWrap: "anywhere",
    display: "-webkit-box",
    WebkitBoxOrient: "vertical",
    WebkitLineClamp: 2,
    overflow: "hidden",
  },
  timestamp: {
    fontFamily: "var(--console-mono)",
    fontSize: 11,
    lineHeight: 1.7,
    color: "var(--console-text-muted)",
    overflowWrap: "anywhere",
  },
  context: {
    minWidth: 0,
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: "var(--console-rule)",
  },
  contextBody: {
    display: "grid",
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
    gap: 16,
    maxHeight: "min(480px, 60dvh)",
    overflowY: "auto",
    paddingBottom: 16,
    paddingInline: 4,
    minWidth: 0,
  },
  contextItem: {
    display: "grid",
    gap: 6,
    minWidth: 0,
    padding: "10px 0",
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: "var(--console-rule)",
    fontFamily: "var(--console-ui)",
    fontSize: 12,
    lineHeight: 1.6,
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
      outlineOffset: 5,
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
    alignItems: "center",
    gap: 6,
    paddingTop: 0,
    fontFamily: "var(--console-ui)",
    fontWeight: 600,
    fontSize: 14,
    lineHeight: 1.6,
    color: "var(--console-text)",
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
    paddingBlock: 6,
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
    border: 0,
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
  reference: {
    display: "grid",
    gap: 4,
    textAlign: "start",
    overflowWrap: "anywhere",
    minWidth: 0,
    ":hover": { backgroundColor: "var(--console-card-soft)" },
  },
  review: {
    "@media (max-width: 360px)": { gap: 5 },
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
  reviewJump: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
    width: "100%",
    padding: "8px 12px",
    minHeight: 40,
    marginBottom: 8,
    borderWidth: 0,
    borderRadius: 10,
    backgroundColor: "var(--console-accent-soft)",
    color: "var(--console-accent-text)",
    fontFamily: "var(--console-ui)",
    fontSize: 14,
    cursor: "pointer",
    ":hover": { color: "var(--console-text)" },
  },
  preview: {
    fontFamily: "var(--console-ui)",
    fontSize: 15,
    borderRadius: 10,
    padding: { default: 16, "@media (max-width: 360px)": 9 },
  },
  reviewActions: {
    borderTopStyle: "solid",
    borderTopWidth: 1,
    borderTopColor: "var(--console-rule)",
    paddingTop: 14,
    marginTop: 4,
    gap: 6,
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
  error: { color: "var(--console-err)" },
  form: {
    display: "grid",
    order: -1,
    flexShrink: 0,
    gridTemplateColumns: {
      default: "minmax(0,1fr)",
      "@media (max-height: 520px)": "minmax(0,1fr) auto",
    },
    gap: 4,
    minWidth: 0,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: {
      default: "var(--console-rule-strong)",
      ":focus-within": "var(--console-accent)",
    },
    // The whole composer shows focus, so the message field draws no second
    // ring inside it.
    boxShadow: {
      default: "var(--console-shadow-card)",
      ":focus-within": "0 0 0 1px var(--console-accent)",
    },
    borderRadius: 12,
    padding: {
      default: "8px 10px",
      "@media (max-height: 520px)": "2px 6px",
    },
    backgroundColor: "var(--console-card)",
  },
  phoneForm: {
    gridTemplateColumns: "44px minmax(0,1fr) auto",
    alignItems: "end",
    padding: 3,
    gap: 0,
  },
  noFiles: {
    gridTemplateColumns: "minmax(0,1fr) auto",
    paddingInlineStart: 10,
  },
  phoneSend: {
    width: 44,
    height: 44,
    paddingInline: 0,
    paddingBlock: 0,
    ":disabled": { opacity: 1 },
  },
  sendSurface: {
    display: "grid",
    placeItems: "center",
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: {
      default: "var(--console-accent)",
      ":is(:disabled *)": "var(--console-card-soft)",
    },
    color: {
      default: "var(--console-on-accent)",
      ":is(:disabled *)": "var(--console-text-muted)",
    },
  },
  composer: {
    flexShrink: 0,
    minWidth: 0,
    width: "100%",
    maxWidth: 740,
    alignSelf: "center",
    // Scroll from the bottom in short windows: keep the field and Send in
    // reach when the attachment strip and the keyboard compete for space.
    display: {
      default: "block",
      "@media (max-height: 520px)": "flex",
      ":is([data-chat-keyboard] *)": "flex",
    },
    flexDirection: "column-reverse",
    maxHeight: {
      default: null,
      "@media (max-height: 520px)": {
        default: "max(62px, calc(100% - 132px))",
        ":has(.studio-chat-upload-strip)": "max(62px, calc(100% - 72px))",
      },
      ":is([data-chat-keyboard] *)": "max(62px, calc(100% - 68px))",
    },
    overflowY: {
      default: null,
      "@media (max-height: 520px)": "auto",
      ":is([data-chat-keyboard] *)": "auto",
    },
    padding: {
      default: "10px 24px 16px",
      "@media (max-height: 520px)": "4px 12px",
      "@media (max-width: 640px)": {
        default: "5px 12px 8px",
        "@media (max-height: 520px)": "3px 12px",
      },
    },
  },
  input: {
    width: "100%",
    boxSizing: "border-box",
    minWidth: 0,
    height: 44,
    minHeight: 44,
    maxHeight: {
      default: 140,
      "@media (max-width: 640px)": "clamp(44px, 18dvh, 116px)",
    },
    resize: "none",
    padding: { default: 5, "@media (max-width: 640px)": "10px 4px" },
    borderWidth: 0,
    borderStyle: "solid",
    borderColor: "var(--console-rule)",
    borderRadius: 5,
    backgroundColor: "transparent",
    fontFamily: "var(--console-ui)",
    fontSize: 16,
    lineHeight: 1.5,
    color: "var(--console-text)",
    outline: "none",
  },
  composerSpace: { flex: 1 },
  attachButton: {
    display: "inline-flex",
    alignItems: "center",
    minHeight: {
      default: 40,
      "@media (max-width: 640px)": "var(--console-touch)",
    },
    padding: "8px 12px",
    "@media (max-width: 640px)": {
      padding: 0,
      width: 44,
      justifyContent: "center",
      borderWidth: 0,
      borderRadius: 10,
    },
    boxSizing: "border-box",
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "var(--console-rule)",
    borderRadius: 5,
    fontFamily: "var(--console-ui)",
    fontSize: 12,
    color: "var(--console-text)",
    cursor: "pointer",
    ":focus-within": {
      outlineWidth: 2,
      outlineStyle: "solid",
      outlineColor: "var(--console-accent)",
      outlineOffset: 2,
    },
  },
  uploadInput: {
    position: "absolute",
    width: 1,
    height: 1,
    clipPath: "inset(50%)",
    overflow: "hidden",
    whiteSpace: "nowrap",
  },
  uploadList: {
    display: "flex",
    flexWrap: "nowrap",
    flexShrink: 0,
    gap: 8,
    margin: 0,
    padding: 0,
    listStyleType: "none",
  },
  upload: {
    display: "flex",
    alignItems: "center",
    gap: 6,
    flexShrink: 0,
    margin: 0,
    maxWidth: 280,
    ":is(.studio-chat-upload-strip *)": {
      "@media (max-width: 640px)": {
        borderRadius: 8,
        backgroundColor: "var(--console-card-soft)",
        maxWidth: "min(258px, 76vw)",
        paddingInlineStart: 8,
        scrollSnapAlign: "start",
        fontFamily: "var(--console-ui)",
      },
    },
    fontFamily: "var(--console-mono)",
    fontSize: 11,
    fontWeight: 400,
    color: "var(--console-text-muted)",
    overflowWrap: "anywhere",
  },
  // A link drawn as a button (Open, Download) reads as one: no underline.
  button: {
    ":is(.studio-chat-approval-actions *)": {
      "@media (max-width: 360px)": { paddingInline: 5, fontSize: 13 },
    },
    display: "inline-flex",
    alignItems: "center",
    textDecoration: "none",
    minHeight: 44,
    padding: "8px 12px",
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "var(--console-rule)",
    borderRadius: 9,
    backgroundColor: "transparent",
    color: "var(--console-text)",
    fontFamily: "var(--console-ui)",
    fontSize: 14,
    cursor: "pointer",
    ":focus-visible": {
      outlineWidth: 2,
      outlineStyle: "solid",
      outlineColor: "var(--console-accent)",
      outlineOffset: 2,
    },
    ":disabled": { opacity: 0.5, cursor: "default" },
  },
  primaryButton: {
    backgroundColor: "var(--console-accent)",
    borderColor: "var(--console-accent)",
    color: "var(--console-frame)",
  },
  subheading: {
    margin: 0,
    lineHeight: 1.5,
  },
});
export function chatClass(
  name: string,
  ...styles: stylex.StyleXStyles[]
): string {
  return `${name} ${stylex.props(...styles).className ?? ""}`;
}
