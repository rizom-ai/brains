import * as stylex from "@stylexjs/stylex";

type ChromeStyle =
  | "header"
  | "skip"
  | "brand"
  | "brainName"
  | "brainAccent"
  | "phoneGone"
  | "brandGone"
  | "barFromStart"
  | "back"
  | "pageTitle"
  | "phoneAction"
  | "mark"
  | "location"
  | "crumbs"
  | "crumbsGone"
  | "crumbItem"
  | "crumbSeparator"
  | "crumb"
  | "crumbLink"
  | "crumbCurrent"
  | "lineBreak"
  | "capsule"
  | "search"
  | "searchHint"
  | "ask"
  | "key"
  | "tools"
  | "climate"
  | "climateOption"
  | "climateOn"
  | "identity"
  | "identityBadge"
  | "identityCurrent"
  | "menu"
  | "who"
  | "whoBadge"
  | "whoText"
  | "name"
  | "role"
  | "arrow"
  | "newTab"
  | "appearance"
  | "appearanceLabel"
  | "appearanceChoices"
  | "appearanceChoice"
  | "appearanceOn"
  | "icon";

const focusRing = {
  outlineWidth: { default: null, ":focus-visible": 2 },
  outlineStyle: { default: null, ":focus-visible": "solid" },
  outlineColor: { default: null, ":focus-visible": "var(--console-accent)" },
  outlineOffset: { default: null, ":focus-visible": "2px" },
} as const;

// While the sidebar is folded (by preference, or while an entry is open),
// the brain's cell narrows with it.
const FOLDED = ':is([data-studio-shell]:has(aside [data-collapsed="true"]) *)';

/**
 * Studio's top bar: no bar at all on a wide screen. The brain heads the
 * sidebar's column, the page is named on its own ground, and one floating
 * capsule holds search, commands and Ask. Compiled with the Studio assets.
 */
export const chromeStyles: Record<ChromeStyle, stylex.StyleXStyles> =
  stylex.create({
    skip: {
      position: "fixed",
      zIndex: 100,
      top: 8,
      left: 16,
      minHeight: 44,
      padding: "8px 16px",
      backgroundColor: "var(--console-card)",
      color: "var(--console-text)",
      borderWidth: 2,
      borderStyle: "solid",
      borderColor: "var(--console-accent)",
      transition: "none",
      transform: { default: "translateY(-200%)", ":focus": "translateY(0)" },
    },
    header: {
      position: { default: "relative", "@media (max-width: 640px)": "sticky" },
      top: { default: null, "@media (max-width: 640px)": 0 },
      zIndex: 40,
      // A phone wraps two lines: the page's bar, then search, Ask and the
      // account; a wider screen lays the bar out as one grid row.
      display: { default: "grid", "@media (max-width: 640px)": "flex" },
      flexWrap: "wrap",
      flex: "0 0 auto",
      gridTemplateColumns: {
        default: "232px minmax(0, 1fr) minmax(260px, 420px) auto",
        // Media queries outrank the fold, so a narrow screen keeps its own.
        [FOLDED]:
          "68px minmax(0, 1fr) minmax(240px, var(--studio-editor-search, 420px)) auto",
        "@media (max-width: 900px)":
          "auto minmax(0, 1fr) minmax(200px, 320px) auto",
      },
      alignItems: "center",
      columnGap: { default: "20px", "@media (max-width: 900px)": "12px" },
      rowGap: "8px",
      minHeight: {
        default: "68px",
        "@media (max-width: 900px)": "calc(60px + env(safe-area-inset-top))",
      },
      padding: {
        default: "0 20px 0 0",
        "@media (max-width: 900px)": "env(safe-area-inset-top) 16px 0",
        "@media (max-width: 640px)": "env(safe-area-inset-top) 16px 10px",
      },
      borderBottomWidth: { default: 0, "@media (max-width: 900px)": "1px" },
      borderBottomStyle: "solid",
      borderBottomColor: "var(--console-rule)",
      backgroundColor: "var(--console-frame)",
    },
    // The brain, named once. On a wide screen it heads the sidebar's column.
    brand: {
      display: "flex",
      alignSelf: { default: "stretch", "@media (max-width: 900px)": "center" },
      minWidth: { default: 0, "@media (max-width: 900px)": 44 },
      minHeight: 44,
      alignItems: "center",
      justifyContent: { default: "flex-start", [FOLDED]: "center" },
      gap: "10px",
      paddingInline: {
        default: "18px",
        [FOLDED]: 0,
        "@media (max-width: 900px)": 0,
      },
      borderRightWidth: { default: "1px", "@media (max-width: 900px)": 0 },
      borderRightStyle: "solid",
      borderRightColor: "var(--console-rule-strong)",
      backgroundColor: {
        default: "var(--console-card-soft)",
        "@media (max-width: 900px)": "transparent",
      },
      color: "var(--console-text)",
      textDecoration: "none",
      whiteSpace: "nowrap",
      ...focusRing,
    },
    brainName: {
      // Beside the path on a tablet, the mark alone names the brain.
      display: {
        default: "block",
        [FOLDED]: "none",
        "@media (max-width: 900px)": "none",
      },
      minWidth: 0,
      overflow: "hidden",
      textOverflow: "ellipsis",
      fontFamily: "var(--console-display)",
      fontSize: { default: "17px", "@media (max-width: 900px)": "16px" },
      fontVariationSettings: '"SOFT" 70, "opsz" 48',
      fontWeight: 570,
      letterSpacing: "-0.005em",
    },
    brainAccent: {
      color: "var(--console-accent-text)",
      fontStyle: "italic",
      fontVariationSettings: '"SOFT" 100, "opsz" 72',
      fontWeight: 470,
    },
    // Gone on a phone, where the open page's bar takes its place.
    phoneGone: {
      display: { default: null, "@media (max-width: 640px)": "none" },
    },
    brandGone: {
      display: { default: "flex", "@media (max-width: 640px)": "none" },
    },
    // With a way back, the page's bar starts where the mark was, its back
    // and name read from the start as one.
    barFromStart: {
      justifyContent: { default: null, "@media (max-width: 640px)": "start" },
      alignItems: { default: null, "@media (max-width: 640px)": "center" },
      gap: { default: null, "@media (max-width: 640px)": 0 },
    },
    back: {
      display: { default: "none", "@media (max-width: 640px)": "inline-grid" },
      placeItems: "center",
      flexShrink: 0,
      width: 44,
      height: 44,
      marginInlineStart: -12,
      padding: 0,
      borderWidth: 0,
      backgroundColor: "transparent",
      color: "var(--console-accent-text)",
      fontSize: 28,
      lineHeight: 1,
      cursor: "pointer",
    },
    pageTitle: {
      display: { default: "none", "@media (max-width: 640px)": "block" },
      // Actions beside it never squeeze the page's name away entirely.
      minWidth: "6ch",
      margin: 0,
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      fontFamily: "var(--console-display)",
      fontSize: 18,
      fontVariationSettings: '"SOFT" 50',
      fontWeight: 560,
      color: "var(--console-text)",
    },
    phoneAction: {
      display: { default: "none", "@media (max-width: 640px)": "flex" },
      order: { default: null, "@media (max-width: 640px)": 1 },
      flexShrink: 0,
      alignItems: "center",
      gap: 4,
      minWidth: 0,
    },
    mark: {
      display: "grid",
      flex: "0 0 auto",
      width: "30px",
      height: "30px",
      placeItems: "center",
      // The theme can supply a mark instead of the initial. The link still
      // names the active Brain, including when the sidebar is folded.
      backgroundImage: "var(--studio-mark, none)",
      backgroundSize: "contain",
      backgroundRepeat: "no-repeat",
      borderWidth: "var(--studio-mark-border, 1.5px)",
      borderStyle: "solid",
      borderColor: "var(--console-accent)",
      borderRadius: "var(--studio-mark-radius, 50%)",
      color: "var(--console-accent-text)",
      fontFamily: "var(--console-display)",
      fontSize: "var(--studio-mark-initial, 14px)",
      fontWeight: 600,
    },
    location: {
      display: "flex",
      flex: { default: null, "@media (max-width: 640px)": "1 1 0" },
      minWidth: 0,
      alignItems: "center",
      gap: "9px",
      "@media (max-width: 640px)": { justifyContent: "center" },
    },
    // Where you are, as a path ending on the open page.
    crumbs: {
      display: "flex",
      minWidth: 0,
      alignItems: "baseline",
      gap: "6px",
      overflow: "hidden",
      whiteSpace: "nowrap",
    },
    // On a phone the open page's own name replaces the path.
    crumbsGone: {
      display: { default: "flex", "@media (max-width: 640px)": "none" },
    },
    crumbItem: {
      display: "inline-flex",
      minWidth: 0,
      alignItems: "baseline",
      gap: "6px",
      flexShrink: { default: 0, ":last-child": 1 },
    },
    crumbSeparator: { color: "var(--console-text-faint)", fontSize: "13px" },
    crumb: {
      color: "var(--console-text-muted)",
      fontFamily: "var(--console-ui)",
      fontSize: "13px",
      fontWeight: 500,
      "@media (max-width: 640px)": { display: "none" },
    },
    crumbLink: {
      padding: 0,
      borderWidth: 0,
      backgroundColor: "transparent",
      cursor: "pointer",
      color: {
        default: "var(--console-text-muted)",
        ":hover": "var(--console-accent-text)",
      },
      ...focusRing,
    },
    crumbCurrent: {
      minWidth: 0,
      overflow: "hidden",
      textOverflow: "ellipsis",
      color: "var(--console-text)",
      fontFamily: "var(--console-display)",
      fontSize: { default: "20px", "@media (max-width: 640px)": "18px" },
      fontVariationSettings: '"SOFT" 50',
      fontWeight: 560,
    },
    lineBreak: {
      display: { default: "none", "@media (max-width: 640px)": "block" },
      order: 2,
      flexBasis: "100%",
      height: 0,
    },
    // One floating capsule: search and commands, and Ask.
    capsule: {
      display: "flex",
      // On a phone it starts the second line, beside the account.
      order: { default: null, "@media (max-width: 640px)": 3 },
      flex: { default: null, "@media (max-width: 640px)": "1 1 0" },
      minWidth: 0,
      height: "44px",
      alignItems: "center",
      gap: "4px",
      paddingInline: "4px 6px",
      borderRadius: "999px",
      backgroundColor: "var(--console-card)",
      boxShadow:
        "inset 0 0 0 1px var(--console-rule-strong), 0 14px 30px -20px color-mix(in srgb, var(--console-text) 40%, transparent)",
    },
    search: {
      display: "flex",
      flex: "1 1 auto",
      minWidth: 0,
      height: "40px",
      alignItems: "center",
      gap: "10px",
      paddingInline: "12px 8px",
      borderWidth: 0,
      borderRadius: "999px",
      backgroundColor: "transparent",
      color: {
        default: "var(--console-text-muted)",
        ":hover": "var(--console-text)",
      },
      cursor: "pointer",
      fontFamily: "var(--console-ui)",
      fontSize: "14px",
      textAlign: "start",
      ...focusRing,
    },
    searchHint: {
      flex: "1 1 auto",
      minWidth: 0,
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
    ask: {
      flex: "0 0 auto",
      minHeight: "32px",
      padding: "0 14px",
      borderWidth: 0,
      borderRadius: "999px",
      backgroundColor: "var(--console-text)",
      color: "var(--console-frame)",
      cursor: "pointer",
      fontFamily: "var(--console-ui)",
      fontSize: "13px",
      fontWeight: 600,
      ...focusRing,
    },
    key: {
      display: { default: "inline-block", "@media (max-width: 900px)": "none" },
      padding: "1px 6px",
      borderWidth: "1px",
      borderStyle: "solid",
      borderColor: "var(--console-rule-strong)",
      borderRadius: "5px",
      color: "var(--console-text-dim)",
      fontFamily: "var(--console-mono)",
      fontSize: "10px",
    },
    tools: {
      display: { default: "flex", "@media (max-width: 640px)": "contents" },
      alignItems: "center",
      justifyContent: "flex-end",
      gap: { default: "8px", "@media (max-width: 640px)": "2px" },
    },
    // Light and dark, as a two-way switch that says which is on.
    climate: {
      display: { default: "inline-flex", "@media (max-width: 640px)": "none" },
      gap: "2px",
      padding: "3px",
      borderWidth: "1px",
      borderStyle: "solid",
      borderColor: "var(--console-rule-strong)",
      borderRadius: "999px",
    },
    climateOption: {
      display: "grid",
      width: "34px",
      height: "30px",
      placeItems: "center",
      padding: 0,
      borderWidth: 0,
      borderRadius: "999px",
      backgroundColor: "transparent",
      color: {
        default: "var(--console-text-dim)",
        ":hover": "var(--console-text)",
      },
      cursor: "pointer",
      ...focusRing,
    },
    climateOn: {
      backgroundColor: "var(--console-card)",
      boxShadow: "inset 0 0 0 1px var(--console-rule-strong)",
      color: "var(--console-text)",
    },
    identity: {
      display: "grid",
      flex: "0 0 auto",
      order: { default: null, "@media (max-width: 640px)": 4 },
      width: "44px",
      height: "44px",
      placeItems: "center",
      padding: 0,
      borderWidth: 0,
      borderRadius: "50%",
      backgroundColor: "transparent",
      cursor: "pointer",
      ...focusRing,
    },
    identityBadge: {
      display: "grid",
      width: { default: "34px", "@media (max-width: 640px)": "32px" },
      height: { default: "34px", "@media (max-width: 640px)": "32px" },
      placeItems: "center",
      borderRadius: "50%",
      backgroundColor: "var(--console-secondary)",
      color: "var(--console-frame)",
      fontFamily: "var(--console-display)",
      fontSize: "14px",
      fontWeight: 560,
      boxShadow: {
        default: "none",
        ":hover": "0 0 0 2px var(--console-accent)",
      },
    },
    identityCurrent: { boxShadow: "0 0 0 2px var(--console-accent)" },
    menu: {
      width: {
        default: "300px",
        "@media (max-width: 640px)": "calc(100vw - 16px)",
      },
      maxWidth: "calc(100vw - 16px)",
    },
    who: {
      display: "flex",
      alignItems: "center",
      gap: "12px",
      padding: "8px 8px 12px",
    },
    whoBadge: {
      display: "grid",
      flex: "0 0 auto",
      width: "44px",
      height: "44px",
      placeItems: "center",
      borderRadius: "50%",
      backgroundColor: "var(--console-secondary)",
      color: "var(--console-frame)",
      fontFamily: "var(--console-display)",
      fontSize: "17px",
      fontWeight: 560,
    },
    whoText: { display: "grid", minWidth: 0, gap: "2px" },
    name: {
      display: "block",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      color: "var(--console-text)",
      fontFamily: "var(--console-display)",
      fontSize: "17px",
      fontVariationSettings: '"SOFT" 55',
      fontWeight: 560,
      // The menu label is small capitals; a name is written as it is.
      letterSpacing: 0,
      textTransform: "none",
    },
    role: {
      display: "block",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      color: "var(--console-text-muted)",
      fontFamily: "var(--console-ui)",
      fontSize: "13px",
      fontWeight: 400,
      letterSpacing: 0,
      textTransform: "none",
    },
    arrow: { marginLeft: "auto", color: "var(--console-text-dim)" },
    newTab: { fontSize: "12px" },
    appearance: {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      minHeight: "48px",
      paddingInline: "9px 4px",
      color: "var(--console-text-dim)",
      fontFamily: "var(--console-ui)",
      fontSize: "13px",
    },
    appearanceLabel: { display: "flex", alignItems: "center", gap: "8px" },
    appearanceChoices: {
      display: "inline-flex",
      marginLeft: "auto",
      gap: "2px",
      padding: "3px",
      borderWidth: "1px",
      borderStyle: "solid",
      borderColor: "var(--console-rule-strong)",
      borderRadius: "999px",
    },
    appearanceChoice: {
      display: "grid",
      minHeight: { default: "28px", "@media (max-width: 640px)": "36px" },
      placeItems: "center",
      paddingInline: "10px",
      borderRadius: "999px",
      color: "var(--console-text-dim)",
      cursor: "pointer",
      fontSize: "12px",
      outlineStyle: "none",
      userSelect: "none",
      backgroundColor: {
        default: "transparent",
        ":focus": "var(--console-rule)",
      },
    },
    appearanceOn: {
      backgroundColor: "var(--console-frame)",
      boxShadow: "inset 0 0 0 1px var(--console-rule-strong)",
      color: "var(--console-text)",
    },
    icon: {
      flex: "0 0 auto",
      width: "17px",
      height: "17px",
      fill: "none",
      stroke: "currentColor",
      strokeWidth: 1.7,
      strokeLinecap: "round",
      strokeLinejoin: "round",
    },
  });
