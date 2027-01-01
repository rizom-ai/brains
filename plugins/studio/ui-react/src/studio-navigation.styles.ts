import * as stylex from "@stylexjs/stylex";

// Compiled by the Studio UI build. All materials remain climate-owned tokens;
// named classes in the markup are automation hooks, not styling contracts.
type NavigationStyle =
  | "shellCollapsed"
  | "shellParts"
  | "navigationCollapsed"
  | "section"
  | "collapsedLabel"
  | "collapsedLink"
  | "toggleHost"
  | "collapseButton"
  | "shell"
  | "rail"
  | "navigation"
  | "areaLink"
  | "areaLabel"
  | "areaActive"
  | "areaOpen"
  | "disclosure"
  | "disclosureOpen"
  | "attentionDot"
  | "ordinal"
  | "ordinalActive"
  | "leaf"
  | "leafScroll"
  | "list"
  | "leafLink"
  | "leafText"
  | "leafActive"
  | "count"
  | "countActive"
  | "areaFoot"
  | "areaRow"
  | "areaTouch"
  | "areaToggle"
  | "areaToggleActive"
  | "areaToggleTouch"
  | "leafTouch"
  | "countTouch"
  | "areaCountTouch"
  | "countAttention";

export const navigationStyles: Record<NavigationStyle, stylex.StyleXStyles> =
  stylex.create({
    shell: {
      gridTemplateColumns: {
        default: "232px minmax(0, 1fr)",
        // Folded, by preference or while an entry is open.
        ':has(> aside > [data-collapsed="true"])': {
          default: "68px minmax(0, 1fr)",
          "@media (max-width: 900px)": "minmax(0, 1fr)",
        },
      },
      "@media (max-width: 900px)": { gridTemplateColumns: "minmax(0, 1fr)" },
    },
    shellCollapsed: {
      gridTemplateColumns: "68px minmax(0, 1fr)",
      "@media (max-width: 900px)": { gridTemplateColumns: "minmax(0, 1fr)" },
    },
    // The page's tabs are a row of their own above it, beside the sidebar.
    // In the same form as the body's own rows, so that these replace them.
    shellParts: {
      gridTemplateRows: "auto minmax(0, 1fr)",
      "@media (max-width: 640px)": {
        gridTemplateRows: {
          default: "auto auto",
          ":is([data-studio-shell][data-view=editor] > *)":
            "auto minmax(0, 1fr)",
        },
      },
    },
    navigationCollapsed: { paddingInline: "10px" },
    // A section: its heading, and under it what it holds while open.
    section: { display: "grid", gap: "2px" },
    collapsedLabel: { display: "none" },
    collapsedLink: {
      gridTemplateColumns: "1fr",
      justifyItems: "center",
      paddingInline: "4px",
    },
    // Borrow the gap beside the brand, not a row above Home.
    toggleHost: {
      display: { default: "flex", "@media (max-width: 900px)": "none" },
      marginInlineStart: "-16px",
      marginInlineEnd: "-5px",
    },
    collapseButton: {
      display: "grid",
      placeItems: "center",
      width: "44px",
      height: "44px",
      padding: 0,
      borderWidth: 0,
      borderRadius: "8px",
      backgroundColor: "transparent",
      color: "var(--console-text-muted)",
      cursor: "pointer",
      ":hover": {
        backgroundColor: "var(--console-card-soft)",
        color: "var(--console-text)",
      },
      ":focus-visible": {
        outlineWidth: 2,
        outlineStyle: "solid",
        outlineColor: "var(--console-accent)",
        outlineOffset: "-2px",
      },
    },
    rail: {
      "@media (max-height: 520px)": {
        ":is([data-chat-keyboard] *)": { display: "none" },
      },
      gridRow: "1 / -1",
      minWidth: 0,
      minHeight: 0,
      overflow: "hidden",
      padding: 0,
      borderRightWidth: "1px",
      borderRightStyle: "solid",
      borderRightColor: "var(--console-rule-strong)",
      backgroundColor: "var(--console-card-soft)",
      "@media (max-width: 900px)": { display: "none" },
    },
    // One sidebar: the sections, each with its destinations beneath it.
    navigation: {
      display: "flex",
      flexDirection: "column",
      gap: "4px",
      width: "100%",
      height: "100%",
      minHeight: 0,
      padding: "14px 10px",
      borderRightWidth: "1px",
      borderRightStyle: "solid",
      borderRightColor: "var(--console-rule-strong)",
      backgroundColor: "var(--console-card-soft)",
      "@media (max-width: 900px)": { display: "none" },
    },
    areaLink: {
      position: "relative",
      display: "grid",
      // Leave the full 32px disclosure target clear of the count.
      gridTemplateColumns: "22px minmax(0, 1fr) 18px",
      alignItems: "center",
      gap: "6px",
      minHeight: "38px",
      padding: "0 8px",
      textDecoration: "none",
      borderWidth: "1px",
      borderStyle: "solid",
      borderColor: "transparent",
      borderRadius: "7px",
      backgroundColor: "transparent",
      color: "var(--console-text-dim)",
      cursor: "pointer",
      fontFamily: "var(--console-ui)",
      fontSize: "13px",
      textAlign: "left",
      ":hover": {
        borderColor: "var(--console-rule)",
        color: "var(--studio-current-ink, var(--console-text))",
      },
      ":disabled": { cursor: "default", opacity: 0.38 },
      ":focus-visible": {
        outlineWidth: 2,
        outlineStyle: "solid",
        outlineColor: "var(--studio-current-ink, var(--console-accent))",
        outlineOffset: "-2px",
      },
    },
    areaOpen: {
      borderColor: "var(--console-rule)",
      backgroundColor: "var(--studio-current-field, var(--console-card))",
      color: "var(--console-text)",
    },
    disclosure: {
      fill: "none",
      stroke: "currentColor",
      strokeWidth: 1.5,
      strokeLinecap: "round",
      strokeLinejoin: "round",
      opacity: 0.7,
    },
    disclosureOpen: { transform: "rotate(90deg)" },
    attentionDot: {
      position: "absolute",
      top: 5,
      insetInlineEnd: 5,
      width: 6,
      height: 6,
      borderRadius: "50%",
      backgroundColor: "var(--console-accent)",
    },
    areaActive: {
      borderColor: "var(--console-rule-strong)",
      backgroundColor: "var(--studio-selected, var(--console-card))",
      color: "var(--studio-on-selected, var(--console-text))",
    },
    ordinal: {
      color: "var(--studio-current-ink, var(--console-text-muted))",
      fontFamily: "var(--console-mono)",
      fontSize: "9px",
      fontStyle: "normal",
      fontWeight: 600,
    },
    ordinalActive: {
      color: "var(--studio-on-selected, var(--console-accent-text))",
    },

    // The open section's destinations, set in under its heading.
    leaf: {
      display: "grid",
      minWidth: 0,
      margin: "2px 0 8px 19px",
      paddingLeft: "6px",
      borderLeftWidth: "1px",
      borderLeftStyle: "solid",
      borderLeftColor: "var(--console-rule)",
    },
    leafScroll: {
      display: "grid",
      alignContent: "start",
      gap: "2px",
      flex: 1,
      minHeight: 0,
      overflowY: "auto",
      overscrollBehavior: "contain",
    },
    list: { listStyle: "none", margin: 0, padding: 0 },
    leafLink: {
      display: "flex",
      alignItems: "baseline",
      gap: "8px",
      width: "100%",
      minHeight: "32px",
      padding: "6px 10px",
      borderWidth: 0,
      borderLeftWidth: "2px",
      borderStyle: "solid",
      borderColor: "transparent",
      backgroundColor: "transparent",
      color: "var(--console-text-dim)",
      fontFamily: "var(--console-ui)",
      fontSize: "12px",
      lineHeight: "normal",
      textAlign: "left",
      textDecoration: "none",
      cursor: "pointer",
      ":hover": {
        backgroundColor: "var(--studio-current-field, var(--console-card))",
        color: "var(--studio-current-ink, var(--console-text))",
      },
      ":focus-visible": {
        outlineWidth: 2,
        outlineStyle: "solid",
        outlineColor: "var(--studio-current-ink, var(--console-accent))",
        outlineOffset: "-2px",
      },
    },
    leafText: { minWidth: 0, overflowWrap: "anywhere" },
    leafActive: {
      // The section above carries the ground; the page only its mark.
      borderLeftColor: "var(--console-accent)",
      color: "var(--console-text)",
      fontWeight: 600,
    },
    countActive: { color: "inherit" },
    count: {
      flexShrink: 0,
      marginLeft: "auto",
      color:
        "var(--studio-current-ink, color-mix(in srgb, var(--console-text-muted) 70%, var(--console-text)))",
      fontFamily: "var(--console-mono)",
      fontSize: "9px",
    },

    // A grid, like the area list, so the Commands control spans the rail and
    // its glyph centers with the area marks when collapsed.
    areaFoot: {
      display: "grid",
      flexShrink: 0,
      maxHeight: "50%",
      overflowY: "auto",
      marginTop: "auto",
      paddingTop: "8px",
      borderTopWidth: "1px",
      borderTopStyle: "solid",
      borderTopColor: "var(--console-rule)",
    },
    // A section's name is a link; the arrow beside it is its own control.
    areaRow: { position: "relative", display: "grid", minWidth: 0 },
    areaTouch: { minHeight: "48px", fontSize: "16px" },
    areaToggle: {
      position: "absolute",
      insetBlock: 0,
      insetInlineEnd: 0,
      display: "grid",
      placeItems: "center",
      width: "32px",
      padding: 0,
      borderWidth: 0,
      borderRadius: "7px",
      backgroundColor: "transparent",
      color: "var(--console-text-muted)",
      cursor: "pointer",
      ":hover": { color: "var(--console-text)" },
      ":focus-visible": {
        outlineWidth: 2,
        outlineStyle: "solid",
        outlineColor: "var(--studio-current-ink, var(--console-accent))",
        outlineOffset: "-2px",
      },
    },
    areaToggleActive: {
      color: "var(--studio-on-selected, var(--console-text))",
      ":hover": {
        color: "var(--studio-on-selected, var(--console-text))",
      },
    },
    areaToggleTouch: { width: "48px" },
    leafTouch: { minHeight: "44px", alignItems: "center", fontSize: "15px" },
    countTouch: { fontSize: "12px" },
    // Clear of the arrow, which is wider under a finger.
    areaCountTouch: { fontSize: "12px", marginInlineEnd: "16px" },
    countAttention: { color: "var(--console-accent-text)", fontWeight: 650 },
    areaLabel: {
      display: "flex",
      minWidth: 0,
      alignItems: "center",
      gap: "6px",
    },
  });

export function navigationClassName(
  hook: string,
  ...styles: stylex.StyleXStyles[]
): string {
  return `${hook} ${stylex.props(...styles).className ?? ""}`;
}
