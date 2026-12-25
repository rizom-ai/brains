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
  | "time"
  | "title"
  | "more",
  stylex.StyleXStyles
> = stylex.create({
  root: { display: "grid", gap: 10, minWidth: 0 },
  // Hairlines between days are the grid's own background showing through.
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(7, minmax(0, 1fr))",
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
    "@media (max-width: 640px)": { padding: "6px 4px", textAlign: "center" },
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
    "@media (max-width: 640px)": { minHeight: 72, padding: 3 },
  },
  outsideDay: { backgroundColor: "var(--console-bg-deep)" },
  number: {
    display: "inline-grid",
    placeItems: "center",
    justifySelf: "start",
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
  },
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
    "@media (max-width: 640px)": { gap: 3, padding: "2px 3px", fontSize: 11 },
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
  time: {
    flexShrink: 0,
    fontFamily: "var(--console-mono)",
    fontSize: 11,
    color: "var(--console-text-muted)",
    "@media (max-width: 640px)": { display: "none" },
  },
  title: {
    minWidth: 0,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    color: "var(--console-text)",
  },
  more: {
    padding: "0 5px",
    fontFamily: "var(--console-ui)",
    fontSize: 11,
    color: "var(--console-text-muted)",
  },
});
