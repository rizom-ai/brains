import * as stylex from "@stylexjs/stylex";
export const collectionControlStyles: Record<
  | "controls"
  | "row"
  | "filters"
  | "summary"
  | "open"
  | "panel"
  | "state"
  | "scope"
  | "scopeChoice"
  | "wideOnly"
  | "phoneOnly",
  stylex.StyleXStyles
> = stylex.create({
  scope: {
    display: "flex",
    alignItems: "center",
    gap: 12,
    paddingTop: 12,
    fontFamily: "var(--console-mono)",
    fontSize: 10,
  },
  scopeChoice: {
    padding: "6px 0",
    borderTopWidth: 0,
    borderRightWidth: 0,
    borderLeftWidth: 0,
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: "transparent",
    backgroundColor: "transparent",
    font: "inherit",
    color: "inherit",
    cursor: "pointer",
    ":is([aria-pressed=true])": {
      borderBottomColor: "var(--console-text)",
      color: "var(--console-text)",
    },
    "@media (max-width: 640px)": { minHeight: 44 },
  },
  controls: {
    paddingBlock: 14,
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: "var(--console-rule)",
    fontFamily: "var(--console-ui)",
    fontSize: 13,
    color: "var(--console-text-muted)",
  },
  // One instrument row: the query, its filters, and what it matched.
  row: {
    position: "relative",
    display: "flex",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 10,
  },
  filters: {
    position: "static",
    display: {
      default: null,
      // Open, its panel sits in the row and pushes the results down, so it
      // never covers what the search found.
      ":is([open])": "contents",
    },
  },
  summary: {
    display: "inline-flex",
    alignItems: "center",
    gap: 7,
    minHeight: { default: 38, "@media (max-width: 640px)": 44 },
    paddingInline: 11,
    // Longhands: a sibling style sets borderColor, and a shorthand loses to it.
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "var(--console-rule-strong)",
    borderRadius: 7,
    backgroundColor: "var(--console-card)",
    color: "var(--console-text-dim)",
    fontSize: 13,
    listStyle: "none",
    cursor: "pointer",
    "::-webkit-details-marker": { display: "none" },
    // The same accent ring as every other control, not the browser's own.
    outlineStyle: { default: "none", ":focus-visible": "solid" },
    outlineWidth: 2,
    outlineColor: "var(--console-accent)",
    outlineOffset: 2,
  },
  // On, as a pressed toggle beside it (Compact) is on: a filled control, so
  // it never reads as the focus ring, which is an outline.
  open: {
    backgroundColor:
      "color-mix(in srgb, var(--console-accent) 14%, transparent)",
    color: "var(--console-text)",
  },
  // Opened in place on a line of its own, at every width: floating, it
  // covered the very results it had filtered to.
  panel: {
    display: "grid",
    gap: 12,
    gridTemplateColumns: {
      default: "repeat(auto-fit, minmax(150px, 1fr))",
      "@media (max-width: 640px)": "minmax(0, 1fr)",
    },
    position: "static",
    flexBasis: "100%",
    maxWidth: { default: 560, "@media (max-width: 640px)": "100%" },
    marginBlockStart: { default: 4, "@media (max-width: 640px)": 10 },
    padding: { default: 14, "@media (max-width: 640px)": 0 },
    borderWidth: { default: 1, "@media (max-width: 640px)": 0 },
    borderStyle: "solid",
    borderColor: "var(--console-rule-strong)",
    borderRadius: 9,
    backgroundColor: {
      default: "var(--console-card)",
      "@media (max-width: 640px)": "transparent",
    },
    boxShadow: {
      default: "var(--console-shadow-card)",
      "@media (max-width: 640px)": "none",
    },
  },
  state: {
    marginInlineStart: "auto",
    color: "var(--console-text-muted)",
    fontFamily: "var(--console-mono)",
    fontSize: 11,
    whiteSpace: "nowrap",
  },
  // Beside the search on a wide screen; on a phone it would take a row of
  // its own, so it moves into the filter panel.
  wideOnly: { display: { default: null, "@media (max-width: 640px)": "none" } },
  phoneOnly: {
    display: { default: "none", "@media (max-width: 640px)": "inline-flex" },
  },
});
