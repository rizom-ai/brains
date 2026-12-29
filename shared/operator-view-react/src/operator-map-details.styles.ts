import * as stylex from "@stylexjs/stylex";

export const mapDetailsStyles: Record<
  | "index"
  | "heading"
  | "title"
  | "description"
  | "list"
  | "item"
  | "control"
  | "rank"
  | "label"
  | "value"
  | "remainder"
  | "note"
  | "legend"
  | "legendItem"
  | "marker"
  | "legendNote"
  | "mapList"
  | "mapListTrigger",
  stylex.StyleXStyles
> = stylex.create({
  index: {
    position: "relative",
    zIndex: 2,
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    minHeight: { default: "auto", "@media (max-width: 720px)": 270 },
    borderLeftWidth: { default: 1, "@media (max-width: 720px)": 0 },
    borderLeftStyle: "solid",
    borderLeftColor: "var(--console-rule-strong)",
    borderTopWidth: { default: 0, "@media (max-width: 720px)": 1 },
    borderTopStyle: "solid",
    borderTopColor: "var(--console-rule-strong)",
    backgroundImage:
      "linear-gradient(180deg,color-mix(in srgb, var(--console-card-soft) 42%, transparent),color-mix(in srgb, var(--console-frame) 52%, transparent))",
  },
  heading: {
    flexShrink: 0,
    padding: "18px 18px 14px",
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: "var(--console-rule)",
  },
  title: {
    margin: 0,
    color: "var(--console-text)",
    fontFamily: "var(--console-display)",
    fontSize: 20,
    fontVariationSettings: '"SOFT" 35',
    fontWeight: 460,
    lineHeight: 1.1,
    overflowWrap: "anywhere",
  },
  description: {
    margin: "4px 0 0",
    color: "var(--console-text-muted)",
    fontSize: 11,
    overflowWrap: "anywhere",
  },
  list: {
    flexShrink: 0,
    display: { default: "block", "@media (max-width: 720px)": "grid" },
    gridTemplateColumns: "repeat(2,minmax(0,1fr))",
    margin: 0,
    padding: "6px 0",
    listStyle: "none",
  },
  item: { minWidth: 0 },
  control: {
    display: "grid",
    gridTemplateColumns: "18px minmax(0,1fr) fit-content(30%)",
    alignItems: "center",
    width: "100%",
    minWidth: 0,
    minHeight: { default: 39, "@media (max-width: 720px)": 44 },
    paddingTop: 0,
    paddingBottom: 0,
    paddingLeft: { default: 14, "@media (max-width: 720px)": 11 },
    paddingRight: { default: 16, "@media (max-width: 720px)": 11 },
    borderTopWidth: 0,
    borderRightWidth: 0,
    borderBottomWidth: 0,
    borderLeftWidth: 2,
    borderLeftStyle: "solid",
    borderLeftColor: {
      default: "transparent",
      ":hover": "var(--console-secondary)",
      ":focus-visible": "var(--console-secondary)",
      ':is([aria-pressed="true"])': "var(--console-secondary)",
    },
    outlineWidth: 0,
    backgroundColor: {
      default: "transparent",
      ":hover": "var(--console-secondary-soft)",
      ":focus-visible": "var(--console-secondary-soft)",
      ':is([aria-pressed="true"])': "var(--console-secondary-soft)",
    },
    color: {
      default: "var(--console-text-muted)",
      ":hover": "var(--console-text)",
      ":focus-visible": "var(--console-text)",
      ':is([aria-pressed="true"])': "var(--console-text)",
    },
    cursor: "pointer",
    textAlign: "left",
  },
  rank: {
    // A rank can sit over both the map gradient and the pressed row tint.
    color: "var(--console-text)",
    fontFamily: "var(--console-mono)",
    fontSize: 11,
  },
  label: {
    minWidth: 0,
    overflow: "hidden",
    color: "currentColor",
    fontFamily: "var(--console-mono)",
    fontSize: 11,
    fontWeight: 500,
    letterSpacing: ".045em",
    textOverflow: "ellipsis",
    textTransform: "uppercase",
    whiteSpace: "nowrap",
  },
  value: {
    minWidth: 25,
    // Text-strength secondary: it sits on the pressed row's tint too.
    color: "var(--console-secondary-text)",
    fontFamily: "var(--console-mono)",
    fontSize: 11,
    fontWeight: 500,
    textAlign: "right",
    overflowWrap: "anywhere",
  },
  remainder: {
    flexShrink: 0,
    margin: 0,
    padding: "11px 18px",
    borderTopWidth: 1,
    borderTopStyle: "solid",
    borderTopColor: "var(--console-rule)",
    color: "var(--console-text-muted)",
    fontFamily: "var(--console-display)",
    fontSize: 11,
    fontStyle: "italic",
    overflowWrap: "anywhere",
  },
  note: {
    flexShrink: 0,
    display: { default: "block", "@media (max-width: 720px)": "none" },
    margin: "auto 16px 16px",
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopStyle: "solid",
    borderTopColor: "var(--console-rule)",
    color: "var(--console-text-faint)",
    fontFamily: "var(--console-mono)",
    fontSize: 11,
    letterSpacing: ".08em",
    lineHeight: 1.55,
    textTransform: "uppercase",
    overflowWrap: "anywhere",
  },
  legend: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: { default: "8px 20px", "@media (max-width: 720px)": "7px 14px" },
    marginTop: 12,
    minWidth: 0,
    color: "var(--console-text-muted)",
    fontFamily: "var(--console-mono)",
    fontSize: 11,
    letterSpacing: ".09em",
    textTransform: "uppercase",
  },
  legendItem: {
    display: "inline-flex",
    alignItems: "center",
    gap: 7,
    minWidth: 0,
    overflowWrap: "anywhere",
  },
  marker: {
    display: "block",
    width: 14,
    height: 14,
    flexShrink: 0,
    overflow: "visible",
  },
  legendNote: {
    marginLeft: { default: "auto", "@media (max-width: 720px)": 0 },
    flexBasis: { default: "auto", "@media (max-width: 720px)": "100%" },
    minWidth: 0,
    color: "var(--console-text-dim)",
    fontFamily: "var(--console-display)",
    fontSize: 12,
    fontStyle: "italic",
    letterSpacing: 0,
    textTransform: "none",
    overflowWrap: "anywhere",
  },
  mapList: { minWidth: 0, marginTop: 12 },
  // The accent text is calibrated against the map ground, not a tinted fill.
  mapListTrigger: { fontSize: 11, backgroundColor: "transparent" },
});
