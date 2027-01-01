import * as stylex from "@stylexjs/stylex";

const PHONE = "@media (max-width: 640px)";
const focusRing = {
  outlineWidth: { default: null, ":focus-visible": 2 },
  outlineStyle: { default: null, ":focus-visible": "solid" },
  outlineColor: { default: null, ":focus-visible": "var(--console-accent)" },
  outlineOffset: { default: null, ":focus-visible": 2 },
} as const;

export const sectionPageStyles: Record<
  | "page"
  | "filter"
  | "chip"
  | "chipOn"
  | "count"
  | "bands"
  | "bandsPair"
  | "bandHead"
  | "empty"
  | "step"
  | "list"
  | "entry"
  | "entryTitle"
  | "entryNote"
  | "more"
  | "map"
  | "tile"
  | "tileLink"
  | "about"
  | "state"
  | "inside"
  | "insideLink",
  stylex.StyleXStyles
> = stylex.create({
  page: {
    boxSizing: "border-box",
    width: "100%",
    maxWidth: 1128,
    paddingTop: { default: 38, [PHONE]: 22 },
    paddingInline: {
      default: 44,
      "@media (max-width: 900px)": 24,
      [PHONE]: 17,
    },
    paddingBottom: { default: 48, [PHONE]: 80 },
    color: "var(--console-text)",
    fontFamily: "var(--console-ui)",
  },
  filter: {
    display: "flex",
    flexWrap: { default: "wrap", [PHONE]: "nowrap" },
    gap: 8,
    marginTop: 20,
    // Room for the focus outline inside the phone's scroller.
    padding: 3,
    marginInline: -3,
    overflowX: { default: "visible", [PHONE]: "auto" },
    scrollbarWidth: "none",
  },
  chip: {
    display: "inline-flex",
    alignItems: "center",
    flexShrink: 0,
    gap: 6,
    minHeight: { default: 32, "@media (max-width: 900px)": 44 },
    paddingInline: 12,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: {
      default: "var(--console-rule)",
      ":hover": "var(--console-rule-strong)",
    },
    borderRadius: 999,
    color: "var(--console-text)",
    fontSize: 13,
    textDecoration: "none",
    ...focusRing,
  },
  chipOn: {
    borderColor: "var(--console-accent)",
    fontWeight: 600,
  },
  count: {
    color: "var(--console-text-muted)",
    fontFamily: "var(--console-mono)",
    fontSize: 11,
    fontWeight: 400,
  },
  bands: { display: "grid", gap: 36, marginTop: 24 },
  bandsPair: {
    gridTemplateColumns: {
      default: "minmax(0, 1fr)",
      "@media (min-width: 1200px)": "repeat(2, minmax(0, 1fr))",
    },
  },
  bandHead: {
    margin: 0,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: "var(--console-rule-strong)",
    fontFamily: "var(--console-ui)",
    fontSize: 13,
    fontWeight: 600,
  },
  empty: {
    margin: 0,
    paddingBlock: 14,
    color: "var(--console-text-muted)",
    fontSize: 14,
  },
  step: {
    display: "flex",
    alignItems: "center",
    width: "fit-content",
    minHeight: { default: 32, "@media (max-width: 900px)": 44 },
    color: "var(--console-accent-text)",
    fontWeight: 550,
    textDecoration: { default: "none", ":hover": "underline" },
    ...focusRing,
  },
  list: { listStyle: "none", margin: 0, padding: 0 },
  entry: {
    display: "grid",
    gap: 3,
    paddingBlock: 11,
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: "var(--console-rule)",
    color: {
      default: "var(--console-text)",
      ":hover": "var(--console-accent-text)",
    },
    textDecoration: "none",
    ...focusRing,
  },
  entryTitle: {
    minWidth: 0,
    overflowWrap: "anywhere",
    fontSize: { default: 14, [PHONE]: 16 },
    fontWeight: 550,
    lineHeight: 1.4,
  },
  entryNote: { color: "var(--console-text-muted)", fontSize: 13 },
  more: { marginTop: 20 },
  map: {
    display: "grid",
    gridTemplateColumns: {
      default: "repeat(auto-fill, minmax(250px, 1fr))",
      [PHONE]: "minmax(0, 1fr)",
    },
    columnGap: 28,
    marginTop: { default: 32, [PHONE]: 20 },
  },
  tile: {
    display: "grid",
    alignContent: "start",
    gap: 4,
    minWidth: 0,
    paddingBlock: 14,
    borderTopWidth: 1,
    borderTopStyle: "solid",
    borderTopColor: "var(--console-rule)",
  },
  tileLink: {
    display: "inline-flex",
    alignItems: { default: "baseline", "@media (pointer: coarse)": "center" },
    justifySelf: "start",
    gap: 8,
    minWidth: { default: null, "@media (pointer: coarse)": 44 },
    minHeight: {
      default: null,
      "@media (max-width: 900px)": 32,
      "@media (pointer: coarse)": 44,
    },
    color: {
      default: "var(--console-text)",
      ":hover": "var(--console-accent-text)",
    },
    fontSize: { default: 15, [PHONE]: 17 },
    fontWeight: 600,
    textDecoration: "none",
    ...focusRing,
  },
  about: {
    margin: 0,
    color: "var(--console-text-muted)",
    fontSize: { default: 13, [PHONE]: 14 },
    lineHeight: 1.45,
  },
  state: { margin: 0, fontSize: 13 },
  inside: {
    display: "flex",
    flexWrap: "wrap",
    columnGap: 14,
    margin: 0,
  },
  insideLink: {
    display: "inline-flex",
    alignItems: "center",
    minHeight: { default: 26, "@media (max-width: 900px)": 44 },
    color: "var(--console-accent-text)",
    fontSize: 13,
    textDecoration: { default: "none", ":hover": "underline" },
    ...focusRing,
  },
});
