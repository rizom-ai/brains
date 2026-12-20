import * as stylex from "@stylexjs/stylex";

/** The conversations rail: its head, its filters, and the conversations by day. */
export const chatRailStyles: Record<
  | "sessionControls"
  | "sessionFilterSelect"
  | "conversations"
  | "conversationsHidden"
  | "railHead"
  | "railTitle"
  | "railEmpty"
  | "dayLabel"
  | "sessionNote"
  | "sessionList"
  | "session"
  | "activeSession"
  | "sessionTitle"
  | "timestamp",
  stylex.StyleXStyles
> = stylex.create({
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
  conversations: {
    display: "grid",
    gridTemplateRows: "auto minmax(0,1fr)",
    minHeight: 0,
    minWidth: 0,
    overflow: "hidden",
    borderRightWidth: { default: 1, "@media (max-width: 640px)": 0 },
    borderRightStyle: "solid",
    borderRightColor: "var(--console-rule)",
    backgroundColor: "color-mix(in srgb, var(--console-card) 45%, transparent)",
  },
  conversationsHidden: {
    display: {
      default: "grid",
      "@media (max-width: 640px)": "none",
      "@media (max-height: 520px)": "none",
    },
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
  sessionList: {
    display: "grid",
    alignContent: "start",
    minHeight: 0,
    minWidth: 0,
    overflowY: "auto",
  },
  session: {
    display: "grid",
    gap: 2,
    width: "100%",
    minWidth: 0,
    padding: { default: "9px 16px", "@media (max-width: 640px)": "12px 16px" },
    borderWidth: 0,
    borderLeftWidth: 2,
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
    borderLeftColor: "var(--console-accent)",
    backgroundColor: "var(--console-frame)",
  },
  sessionTitle: {
    fontFamily: "var(--console-ui)",
    fontSize: 14,
    fontWeight: 400,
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
});
