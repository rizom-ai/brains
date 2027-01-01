import * as stylex from "@stylexjs/stylex";
export const collectionControlStyles: Record<
  | "projectScope"
  | "projectLabel"
  | "projectSelect"
  | "controls"
  | "phoneControls"
  | "phoneRow"
  | "phonePanel"
  | "phoneLabel"
  | "phoneSelect"
  | "phoneFilters"
  | "phoneDetails"
  | "phoneCompact"
  | "phonePage"
  | "phoneRange"
  | "phoneArrows"
  | "phoneArrow"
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
  projectScope: {
    display: "flex",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "6px 16px",
    paddingBlock: 10,
  },
  projectLabel: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    maxWidth: "100%",
    minWidth: 0,
    fontSize: 13,
  },
  projectSelect: { minWidth: 0, maxWidth: "min(28rem, 100%)", flexShrink: 1 },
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
    // In Chromium the disclosure's content box, not the grid inside it,
    // is the flex item. Let it shrink to the conversation rail.
    "::details-content": {
      minWidth: 0,
      maxWidth: "100%",
      "@media (max-width: 640px)": { flexBasis: "100%" },
    },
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
    minHeight: {
      default: 38,
      "@media (max-width: 640px)": 44,
      "@media (pointer: coarse)": 44,
    },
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
  // The paging row wraps under the query until both fit side by side.
  phoneControls: {
    paddingBlock: 0,
    "@media (max-height: 520px)": { paddingBottom: 4 },
  },
  phoneRow: { gap: "0 8px" },
  phoneFilters: {
    fontSize: 15,
    fontWeight: 560,
    color: "var(--console-text)",
    borderRadius: 11,
    paddingInline: { default: 12, "@media (max-width: 380px)": 9 },
    borderColor: "var(--console-rule)",
    ":is(details[open] > *)": {
      backgroundColor:
        "color-mix(in srgb, var(--console-text) 9%, transparent)",
    },
  },
  phoneDetails: {
    minWidth: 0,
    "::details-content": {
      order: { default: 0, "@media (max-height: 520px)": 1 },
    },
  },
  phonePanel: {
    display: "grid",
    flexBasis: "100%",
    minWidth: 0,
    gap: { default: 10, "@media (max-width: 380px)": 4 },
    gridTemplateColumns: {
      default: "minmax(0, .93fr) minmax(0, 1.2fr)",
      "@media (max-width: 380px)": "minmax(0, 1fr)",
    },
    marginBlockStart: { default: 8, "@media (max-height: 520px)": 2 },
    "@media (max-height: 520px)": { order: 1 },
  },
  phoneLabel: {
    minWidth: 0,
    fontSize: 14,
    fontWeight: 520,
    lineHeight: 1.75,
    color: "var(--console-text-dim)",
    "@media (max-height: 520px)": {
      display: "flex",
      flexWrap: "wrap",
      alignItems: "center",
      columnGap: 8,
    },
  },
  phoneSelect: {
    minWidth: 0,
    width: "100%",
    minHeight: 44,
    borderRadius: 9,
    paddingInlineStart: 10,
    "@media (max-height: 520px)": { flex: "1 1 155px" },
  },
  phoneCompact: {
    borderWidth: 0,
    backgroundColor: "transparent",
    paddingInline: 6,
    fontSize: 14,
    fontWeight: 530,
  },
  phonePage: {
    display: "flex",
    alignItems: "center",
    flexWrap: "wrap",
    flex: "1 1 238px",
    minWidth: 0,
    minHeight: 48,
    columnGap: 4,
    color: "var(--console-text-dim)",
    fontSize: 14,
  },
  phoneRange: {
    marginInlineEnd: "auto",
    overflowWrap: "anywhere",
    fontWeight: 460,
  },
  phoneArrows: {
    display: "inline-flex",
    alignItems: "center",
    marginInlineEnd: -8,
    "::before": {
      content: '""',
      height: 16,
      width: 1,
      backgroundColor: "var(--console-rule)",
    },
  },
  phoneArrow: {
    minHeight: 44,
    minWidth: 44,
    padding: 0,
    color: "var(--console-text)",
  },
  wideOnly: { display: { default: null, "@media (max-width: 640px)": "none" } },
  phoneOnly: {
    display: { default: "none", "@media (max-width: 640px)": "inline-flex" },
  },
});
