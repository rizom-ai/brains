import * as stylex from "@stylexjs/stylex";

export const appearanceStyles: Record<
  | "page"
  | "layout"
  | "preview"
  | "card"
  | "bar"
  | "caption"
  | "group"
  | "field"
  | "line"
  | "buttons"
  | "grid"
  | "tile"
  | "thumb",
  stylex.StyleXStyles
> = stylex.create({
  page: { maxWidth: 1080 },
  layout: {
    display: "grid",
    minWidth: 0,
    gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 338px), 1fr))",
    gap: "28px 40px",
    paddingTop: 16,
    alignItems: "start",
  },
  preview: {
    minWidth: 0,
    position: { default: "sticky", "@media (max-width: 900px)": "static" },
    top: 16,
  },
  card: {
    backgroundColor: "var(--console-frame)",
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "var(--console-rule-strong)",
    borderRadius: 8,
    paddingBottom: 24,
    borderTopWidth: 4,
    borderTopColor: "var(--console-accent)",
  },
  bar: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 8,
    minHeight: 36,
  },
  caption: {
    color: "var(--console-text-muted)",
    fontSize: 12,
    fontFamily: "var(--console-mono)",
    letterSpacing: "0.06em",
    textTransform: "uppercase",
  },
  group: { minWidth: 0, padding: 0, margin: 0, borderWidth: 0 },
  field: {
    fontSize: 16,
    lineHeight: 1.45,
    resize: "vertical",
    width: "100%",
    minHeight: 112,
  },
  line: {
    borderTopWidth: 1,
    borderTopStyle: "solid",
    borderTopColor: "var(--console-rule-strong)",
    paddingTop: 16,
  },
  buttons: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 },
  grid: {
    display: "grid",
    gap: 8,
    gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 96px), 1fr))",
    minWidth: 0,
  },
  tile: {
    display: "grid",
    gap: 6,
    padding: 4,
    borderRadius: 4,
    color: "var(--console-text)",
    fontSize: 14,
    fontFamily: "var(--console-ui)",
    textAlign: "start",
    cursor: "pointer",
    backgroundColor: {
      default: "transparent",
      ":hover": "var(--console-card-soft)",
    },
    borderWidth: 0,
    overflowWrap: "anywhere",
  },
  thumb: {
    width: "100%",
    aspectRatio: "4 / 3",
    objectFit: "cover",
    borderRadius: 3,
  },
});
