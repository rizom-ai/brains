import * as stylex from "@stylexjs/stylex";

export const monthStyles: Record<
  | "root"
  | "grid"
  | "weekday"
  | "day"
  | "outsideDay"
  | "number"
  | "todayNumber"
  | "events"
  | "event"
  | "chosen"
  | "linked"
  | "named"
  | "activeEvent"
  | "mark"
  | "dayMark"
  | "dateMark"
  | "time"
  | "title"
  | "more"
  | "pickedDay"
  | "pickedOutsideDay"
  | "dots"
  | "dot"
  | "pick"
  | "agenda"
  | "agendaDay"
  | "agendaEvents"
  | "agendaEmpty"
  | "wholeEvent"
  | "wholeTime"
  | "wholeTitle",
  stylex.StyleXStyles
> = stylex.create({
  // Narrow is the room the month has: a phone, or beside an open event.
  root: {
    display: "grid",
    gap: 10,
    minWidth: 0,
    containerType: "inline-size",
    containerName: "month",
  },
  // Hairlines between days are the grid's own background showing through.
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(7, minmax(0, 1fr))",
    // Seven 44px targets plus eight hairlines. Borrow only as much of the
    // host's gutter as needed, never widening the agenda or other panels.
    marginInline:
      "clamp(var(--operator-month-bleed, 0px), (100% - 316px) / 2, 0px)",
    gap: 1,
    overflow: "hidden",
    borderRadius: 8,
    backgroundColor: "var(--console-rule)",
    boxShadow: "inset 0 0 0 1px var(--console-rule)",
    padding: 1,
  },
  weekday: {
    padding: "6px 8px",
    backgroundColor: "var(--console-bg-deep)",
    fontFamily: "var(--console-mono)",
    fontSize: 11,
    letterSpacing: "0.04em",
    textTransform: "uppercase",
    color: "var(--console-text-muted)",
    "@container month (max-width: 640px)": {
      padding: "6px 4px",
      textAlign: "center",
    },
  },
  day: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    alignContent: "start",
    gap: 4,
    minWidth: 0,
    minHeight: 104,
    padding: 6,
    backgroundColor: "var(--console-bg)",
    // A narrow day is a control: its number over its dots.
    "@container month (max-width: 640px)": {
      position: "relative",
      justifyItems: "center",
      minHeight: 56,
      padding: "6px 2px",
    },
  },
  // The day whose events are listed under the grid.
  pickedDay: {
    backgroundColor: {
      default: "var(--console-bg)",
      "@container month (max-width: 640px)": "var(--console-accent-soft)",
    },
  },
  pickedOutsideDay: {
    backgroundColor: {
      default: "var(--console-bg-deep)",
      "@container month (max-width: 640px)": "var(--console-accent-soft)",
    },
  },
  outsideDay: { backgroundColor: "var(--console-bg-deep)" },
  number: {
    display: "inline-grid",
    placeItems: "center",
    justifySelf: {
      default: "start",
      "@container month (max-width: 640px)": "center",
    },
    minWidth: 24,
    height: 24,
    borderRadius: 12,
    fontFamily: "var(--console-ui)",
    fontSize: 12,
    fontVariantNumeric: "tabular-nums",
    color: {
      default: "var(--console-text)",
      ":is([data-outside] > *)": "var(--console-text-muted)",
    },
  },
  todayNumber: {
    fontWeight: 700,
    backgroundColor: "var(--console-accent)",
    color: "var(--console-accent-contrast, var(--console-bg))",
  },
  events: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    gap: 2,
    minWidth: 0,
    margin: 0,
    padding: 0,
    listStyle: "none",
    // No room for words in a narrow day: its dots stand in for them.
    "@container month (max-width: 640px)": { display: "none" },
  },
  dots: {
    display: { default: "none", "@container month (max-width: 640px)": "flex" },
    justifyContent: "center",
    gap: 3,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: "50%",
    color: "var(--console-text-muted)",
    backgroundColor: "currentColor",
  },
  // Covers its day on a narrow screen, and is not there on a wide one.
  pick: {
    display: {
      default: "none",
      "@container month (max-width: 640px)": "block",
    },
    position: "absolute",
    inset: 0,
    width: "100%",
    height: "100%",
    padding: 0,
    borderWidth: 0,
    backgroundColor: "transparent",
    cursor: "pointer",
    outlineOffset: -2,
  },
  // The chosen day's events, whole, under a narrow grid.
  agenda: {
    display: { default: "none", "@container month (max-width: 640px)": "grid" },
    gap: 8,
    minWidth: 0,
  },
  agendaDay: {
    margin: 0,
    fontFamily: "var(--console-ui)",
    fontSize: 14,
    fontWeight: 600,
    color: "var(--console-text)",
  },
  agendaEvents: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    gap: 6,
    margin: 0,
    padding: 0,
    listStyle: "none",
  },
  agendaEmpty: {
    margin: 0,
    fontFamily: "var(--console-ui)",
    fontSize: 14,
    color: "var(--console-text-muted)",
  },
  wholeEvent: {
    gap: 8,
    minHeight: 44,
    alignItems: "center",
    padding: "8px 10px",
    borderRadius: 6,
    fontSize: 14,
    "@container month (max-width: 640px)": {
      gap: 8,
      padding: "8px 10px",
      fontSize: 14,
    },
  },
  wholeTime: { marginInlineEnd: 4, fontSize: 12 },
  wholeTitle: { display: "block", overflow: "visible" },
  event: {
    display: "flex",
    alignItems: "baseline",
    gap: 5,
    width: "100%",
    minWidth: 0,
    minHeight: 24,
    padding: "2px 5px",
    borderWidth: 0,
    borderRadius: 4,
    // A wash of the text color, so it shows on days inside and outside the month.
    backgroundColor: "color-mix(in srgb, var(--console-text) 7%, transparent)",
    color: "var(--console-text-muted)",
    fontFamily: "var(--console-ui)",
    fontSize: 12,
    textAlign: "left",
    "@container month (max-width: 640px)": {
      gap: 3,
      padding: "2px 3px",
      fontSize: 11,
    },
  },
  // An event that points at a row can be chosen.
  chosen: {
    backgroundColor: {
      default: "color-mix(in srgb, var(--console-text) 7%, transparent)",
      ":hover": "var(--console-accent-soft)",
    },
    cursor: "pointer",
    outlineOffset: 2,
  },
  // An event that opens something: its title's link covers the whole chip,
  // and the chip draws the hover and the focus ring.
  linked: {
    position: "relative",
    backgroundColor: {
      default: "color-mix(in srgb, var(--console-text) 7%, transparent)",
      ":hover": "var(--console-accent-soft)",
    },
    outlineStyle: {
      default: "none",
      ":has([data-row-link]:focus-visible)": "solid",
    },
    outlineWidth: 2,
    outlineOffset: 2,
    outlineColor: "var(--console-accent)",
  },
  // Read, not seen.
  named: {
    position: "absolute",
    width: 1,
    height: 1,
    overflow: "hidden",
    clipPath: "inset(50%)",
    whiteSpace: "nowrap",
  },
  activeEvent: { backgroundColor: "var(--console-accent-soft)" },
  // The tone, as a mark before the words: the words keep their own color.
  mark: {
    flexShrink: 0,
    alignSelf: "center",
    width: 6,
    height: 6,
    borderRadius: "50%",
    backgroundColor: "currentColor",
  },
  // In a day's cell it stands before the first of two lines.
  dayMark: { alignSelf: "start", marginTop: 6 },
  // A date is a hollow square where an event is a full dot.
  dateMark: {
    borderRadius: 1,
    backgroundColor: "transparent",
    boxShadow: "inset 0 0 0 1.5px currentColor",
  },
  time: {
    marginInlineEnd: 2,
    fontFamily: "var(--console-mono)",
    fontSize: 11,
    color: "var(--console-text-muted)",
  },
  // Two lines at most in a day's cell.
  title: {
    display: "-webkit-box",
    WebkitBoxOrient: "vertical",
    WebkitLineClamp: 2,
    minWidth: 0,
    overflow: "hidden",
    overflowWrap: "anywhere",
    lineHeight: 1.45,
    color: "var(--console-text)",
  },
  more: {
    minHeight: 24,
    padding: "0 5px",
    borderWidth: 0,
    borderRadius: 4,
    backgroundColor: "transparent",
    fontFamily: "var(--console-ui)",
    fontSize: 11,
    color: {
      default: "var(--console-text-muted)",
      ":hover": "var(--console-text)",
    },
    cursor: "pointer",
    outlineOffset: 2,
  },
});
