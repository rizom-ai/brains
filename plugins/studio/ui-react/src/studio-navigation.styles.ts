import * as stylex from "@stylexjs/stylex";

// Compiled by the Studio UI build. All materials remain climate-owned tokens;
// named classes in the markup are automation hooks, not styling contracts.
type NavigationStyle =
  | "shellCollapsed"
  | "navigationCollapsed"
  | "section"
  | "allTypes"
  | "allTypesSummary"
  | "collapsedLabel"
  | "collapsedLink"
  | "collapsedTitle"
  | "collapseButton"
  | "mobileSummary"
  | "mobileGroupName"
  | "mobileCurrent"
  | "mobileDisclosure"
  | "mobileDirect"
  | "mobileDirectLink"
  | "mobileFilter"
  | "mobileEmpty"
  | "mobileTally"
  | "mobileAttention"
  | "shell"
  | "rail"
  | "navigation"
  | "areaRail"
  | "areaTitle"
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
  | "leafHead"
  | "leafTitle"
  | "leafDescription"
  | "leafScroll"
  | "leafGroup"
  | "leafLabel"
  | "list"
  | "leafLink"
  | "leafText"
  | "leafActive"
  | "count"
  | "countActive"
  | "singleton"
  | "mobileHost"
  | "browse"
  | "areaFoot"
  | "sheet"
  | "sheetList"
  | "sheetOverlay"
  | "sheetHead"
  | "sheetTitle"
  | "sheetClose"
  | "mobileGroup"
  | "mobileLink"
  | "mobileActive";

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
    navigationCollapsed: { paddingInline: "10px" },
    allTypes: { padding: "0 0 6px" },
    allTypesSummary: {
      cursor: "pointer",
      listStylePosition: "inside",
      fontFamily: "var(--console-ui)",
      fontSize: "12px",
      letterSpacing: 0,
      textTransform: "none",
    },
    // A section: its heading, and under it what it holds while open.
    section: { display: "grid", gap: "2px" },
    collapsedLabel: { display: "none" },
    collapsedLink: {
      gridTemplateColumns: "1fr",
      justifyItems: "center",
      paddingInline: "4px",
    },
    collapsedTitle: { justifyContent: "center", paddingInline: 0 },
    collapseButton: {
      width: "28px",
      minHeight: "28px",
      padding: 0,
      borderWidth: "1px",
      borderStyle: "solid",
      borderColor: "var(--console-rule-strong)",
      borderRadius: "6px",
      backgroundColor: "transparent",
      color: "var(--console-text-dim)",
      cursor: "pointer",
      fontFamily: "var(--console-mono)",
      fontSize: "13px",
      ":hover": {
        backgroundColor: "var(--console-card)",
        color: "var(--console-text)",
      },
      "@media (pointer: coarse)": { width: "44px", minHeight: "44px" },
      ":focus-visible": {
        outlineWidth: 2,
        outlineStyle: "solid",
        outlineColor: "var(--console-accent)",
        outlineOffset: "-2px",
      },
    },
    mobileSummary: {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      minHeight: "var(--console-touch)",
      paddingInline: "8px 10px",
      borderRadius: "8px",
      color: "var(--console-text)",
      cursor: "pointer",
      listStyle: "none",
      "::-webkit-details-marker": { display: "none" },
      ":hover": { backgroundColor: "var(--console-card)" },
      ":focus-visible": {
        outlineWidth: 2,
        outlineStyle: "solid",
        outlineColor: "var(--console-accent)",
        outlineOffset: "-2px",
      },
    },
    mobileGroupName: { color: "var(--console-text)" },
    mobileCurrent: {
      marginLeft: "auto",
      maxWidth: "55%",
      minWidth: 0,
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      color: "var(--console-text-muted)",
      fontFamily: "var(--console-ui)",
      fontSize: "13px",
      fontWeight: 400,
      letterSpacing: "0",
      textTransform: "none",
    },
    // Leading, so the row reads as a control rather than a caption.
    mobileDisclosure: {
      display: "grid",
      placeItems: "center",
      width: "20px",
      color: "var(--console-text-muted)",
      fontSize: "10px",
      transitionProperty: {
        default: "transform",
        "@media (prefers-reduced-motion: reduce)": "none",
      },
      transitionDuration: "120ms",
      transform: {
        default: "rotate(-90deg)",
        ":is([open] > summary > *)": "none",
      },
    },
    // Overview, Chat and Admin share one block; a destination never appears
    // between two group headers.
    mobileDirect: {
      display: "block",
      marginBottom: "16px",
      paddingBottom: "12px",
      borderBottomWidth: "1px",
      borderBottomStyle: "solid",
      borderBottomColor: "var(--console-rule)",
    },
    // A group child indents under its header; a direct destination sits flush,
    // so it cannot read as the last row of the group above it.
    mobileDirectLink: { paddingInlineStart: "10px" },
    mobileFilter: { flex: "1 1 auto", minWidth: 0 },
    mobileEmpty: {
      padding: "24px 8px",
      color: "var(--console-text-muted)",
      fontFamily: "var(--console-ui)",
      fontSize: "14px",
      lineHeight: 1.55,
    },
    mobileTally: {
      marginLeft: "auto",
      color:
        "color-mix(in srgb, var(--console-text-muted) 70%, var(--console-text))",
      fontFamily: "var(--console-mono)",
      fontSize: "11px",
    },
    // Attention takes the accent; a tally stays quiet. Same slot, two meanings.
    mobileAttention: {
      marginLeft: "auto",
      color: "var(--console-accent-text)",
      fontFamily: "var(--console-mono)",
      fontSize: "11px",
      fontWeight: 650,
    },
    rail: {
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
    areaRail: {
      display: "flex",
      minWidth: 0,
      flexDirection: "column",
      gap: "4px",
      padding: "14px 10px",
      borderRightWidth: "1px",
      borderRightStyle: "solid",
      borderRightColor: "var(--console-rule-strong)",
      backgroundColor: "var(--console-card-soft)",
    },
    areaTitle: {
      display: "flex",
      alignItems: "center",
      justifyContent: "flex-end",
      gap: "4px",
      padding: "7px 0 18px 9px",
      color: "var(--console-text-muted)",
    },
    areaLink: {
      position: "relative",
      display: "grid",
      gridTemplateColumns: "22px minmax(0, 1fr) 14px",
      alignItems: "center",
      gap: "6px",
      minHeight: "38px",
      padding: "0 8px",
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
      color: "var(--studio-current-ink, var(--console-accent-text))",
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
    leafHead: {
      padding: "22px 18px 16px",
      borderBottomWidth: "1px",
      borderBottomStyle: "solid",
      borderBottomColor: "var(--console-rule)",
    },
    leafTitle: {
      margin: "7px 0 3px",
      color: "var(--console-text)",
    },
    leafDescription: {
      margin: 0,
      color: "var(--console-text-muted)",
      fontSize: "10px",
      lineHeight: 1.45,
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
    leafGroup: { padding: "0 0 6px" },
    leafLabel: {
      padding: "8px 10px 4px",
      color: "var(--console-text-muted)",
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
      borderLeftColor: "var(--console-accent)",
      backgroundColor: "var(--studio-selected, var(--console-card))",
      color: "var(--studio-on-selected, var(--console-text))",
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
    singleton: { color: "var(--console-text-muted)", letterSpacing: "0" },

    // The tab bar is fixed to the screen, so its host takes no header cell.
    mobileHost: {
      display: { default: "none", "@media (max-width: 900px)": "contents" },
    },
    // A grid, like the area list, so the Commands control spans the rail and
    // its glyph centers with the area marks when collapsed.
    areaFoot: { display: "grid", marginTop: "auto" },
    areaLabel: {
      display: "flex",
      minWidth: 0,
      alignItems: "center",
      gap: "6px",
    },
    browse: {
      display: "none",
      alignItems: "center",
      gap: "7px",
      minHeight: "44px",
      padding: "0 9px",
      borderWidth: 0,
      backgroundColor: "transparent",
      color: "var(--console-text)",
      cursor: "pointer",
      "@media (max-width: 900px)": { display: "inline-flex" },
      ":focus-visible": {
        outlineWidth: 2,
        outlineStyle: "solid",
        outlineColor: "var(--console-accent)",
        outlineOffset: "-2px",
      },
    },
    sheetOverlay: {
      position: "fixed",
      zIndex: 59,
      top: "calc(56px + env(safe-area-inset-top))",
      right: 0,
      bottom: 0,
      left: 0,
    },
    sheet: {
      "--console-text-muted":
        "color-mix(in srgb, var(--color-text-light) 70%, var(--color-text))",
      position: "fixed",
      zIndex: 60,
      top: "calc(56px + env(safe-area-inset-top))",
      right: 0,
      bottom: 0,
      left: 0,
      display: "grid",
      gridTemplateRows: "minmax(0, 1fr)",
      padding: 0,
      borderWidth: 0,
      outline: "none",
      backgroundColor:
        "color-mix(in srgb, var(--console-frame) 96%, transparent)",
      backdropFilter: "blur(16px)",
      color: "var(--console-text)",
    },
    sheetList: {
      minHeight: 0,
      overflowY: "auto",
      overscrollBehavior: "contain",
      padding: "20px 16px max(20px, env(safe-area-inset-bottom))",
    },
    // The chrome line above already names the place, so the header carries
    // the filter and the way out.
    sheetHead: {
      display: "flex",
      alignItems: "center",
      gap: "10px",
      marginBottom: "16px",
    },
    sheetTitle: { margin: 0 },
    sheetClose: {
      display: "grid",
      placeItems: "center",
      width: "var(--console-touch)",
      height: "var(--console-touch)",
      flexShrink: 0,
      borderWidth: "1px",
      borderStyle: "solid",
      borderColor: "var(--console-rule-strong)",
      borderRadius: "50%",
      backgroundColor: "transparent",
      color: "var(--console-text-dim)",
      cursor: "pointer",
      fontSize: "15px",
      ":hover": { color: "var(--console-text)" },
      ":focus-visible": {
        outlineWidth: 2,
        outlineStyle: "solid",
        outlineColor: "var(--console-accent)",
      },
    },
    mobileGroup: { marginBottom: "16px", scrollMarginTop: "12px" },
    mobileLink: {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      width: "100%",
      minHeight: "var(--console-touch)",
      padding: "0 10px 0 36px",
      borderWidth: 0,
      borderRadius: "8px",
      backgroundColor: "transparent",
      color: "var(--console-text-dim)",
      cursor: "pointer",
      fontFamily: "var(--console-ui)",
      fontSize: "16px",
      lineHeight: "normal",
      textAlign: "left",
      textDecoration: "none",
      ":hover": {
        backgroundColor: "var(--console-accent-soft)",
        color: "var(--console-text)",
      },
      ":focus-visible": {
        outlineWidth: 2,
        outlineStyle: "solid",
        outlineColor: "var(--console-accent)",
        outlineOffset: "-2px",
      },
    },
    mobileActive: {
      borderBottomColor: "transparent",
      borderRadius: "7px",
      backgroundColor: "var(--console-accent-soft)",
      color: "var(--console-text)",
      fontWeight: 550,
    },
  });

export function navigationClassName(
  hook: string,
  ...styles: stylex.StyleXStyles[]
): string {
  return `${hook} ${stylex.props(...styles).className ?? ""}`;
}
