import * as stylex from "@stylexjs/stylex";

/** The Chat page's frame: the room that holds the conversations and the open one, and the starters on an empty page. */
export const chatFrameStyles: Record<
  | "canvas"
  | "nextSteps"
  | "followLine"
  | "canvasBody"
  | "shell"
  | "root"
  | "frame"
  | "room"
  | "withPage"
  | "pageHidden"
  | "threadHidden"
  | "phoneGoneFlex"
  | "starters"
  | "starter"
  | "picker",
  stylex.StyleXStyles
> = stylex.create({
  canvas: {
    display: "grid",
    gap: 6,
    gridTemplateColumns: "minmax(0,1fr)",
    paddingBlock: 8,
    paddingInline: 14,
    backgroundColor: "var(--console-card-soft)",
    maxHeight: "38dvh",
    overflowY: "auto",
    overflowWrap: "anywhere",
    flexShrink: 0,
  },
  /** What can be done next, between an answer and the message field. */
  nextSteps: {
    display: "grid",
    gap: 8,
    marginBottom: 10,
    paddingBlock: 10,
    paddingInline: 14,
    borderRadius: 10,
    backgroundColor: "var(--console-card-soft)",
    maxHeight: "38dvh",
    overflowY: "auto",
    overflowWrap: "anywhere",
  },
  /** How following stands: one quiet line. */
  followLine: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 10,
    fontSize: 14,
    ":not(:empty)": { marginBottom: 10 },
  },
  canvasBody: { height: "20dvh", resize: "vertical", lineHeight: 1.6 },
  shell: {
    display: "grid",
    "@media (max-height: 520px)": {
      ":is([data-chat-keyboard] *)": { display: "flex" },
    },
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
    // A phone on its side can be wider than the desktop breakpoint.
    ":is([data-chat-keyboard])": {
      position: "fixed",
      insetInline: 0,
      top: "var(--chat-offset)",
      height: "var(--chat-height)",
      "@media (max-height: 520px)": {
        paddingInlineStart: "env(safe-area-inset-left)",
        paddingInlineEnd: "env(safe-area-inset-right)",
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
  withPage: {
    gridTemplateColumns: {
      default: "minmax(0, 1fr) minmax(360px, 36%)",
      "@media (max-width: 900px)": "minmax(0,1fr)",
    },
  },
  pageHidden: { display: "none" },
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
    "@media (max-height: 520px)": {
      ":is([data-chat-keyboard] *)": { display: "none" },
    },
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
  picker: {
    "--console-text-muted":
      "color-mix(in srgb, var(--color-text-light) 70%, var(--color-text))",
    display: "grid",
    gridTemplateRows: "auto auto minmax(0,1fr)",
    maxHeight: "65dvh",
    minHeight: 0,
    overflow: "hidden",
  },
});
