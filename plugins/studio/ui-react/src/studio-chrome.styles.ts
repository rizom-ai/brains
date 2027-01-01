import * as stylex from "@stylexjs/stylex";

type ChromeStyle =
  | "header"
  | "skip"
  | "brand"
  | "brainName"
  | "brainAccent"
  | "phoneGone"
  | "menuHost"
  | "menuHostTablet"
  | "railOnly"
  | "identityGone"
  | "barFromStart"
  | "back"
  | "pageTitle"
  | "phoneAction"
  | "phoneTool"
  | "mark"
  | "location"
  | "crumbs"
  | "crumbsGone"
  | "crumbItem"
  | "crumbSeparator"
  | "crumb"
  | "crumbLink"
  | "crumbCurrent"
  | "phoneOnly"
  | "focused"
  | "detailTitle"
  | "titled"
  | "titleNote"
  | "editTitle"
  | "ancestor"
  | "searchSuffix"
  | "primarySpacing"
  | "primaryFace"
  | "createTrigger"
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
      // One row at every width. Search yields to the page name first.
      display: { default: "grid", "@media (max-width: 640px)": "flex" },
      "@media (max-height: 520px)": {
        ":is([data-chat-keyboard] *)": { display: "none" },
      },
      flex: "0 0 auto",
      gridTemplateColumns: {
        default: "232px minmax(0, 1fr) clamp(236px, 55vw - 260px, 420px) auto",

        "@media (max-width: 900px)":
          "44px minmax(0, 1fr) clamp(158px, 50vw - 158px, 286px) auto",
      },
      "@media (min-width: 901px)": {
        [FOLDED]: {
          gridTemplateColumns:
            "68px minmax(0, 1fr) clamp(240px, 54vw - 238px, var(--studio-editor-search, 420px)) auto",
        },
      },
      alignItems: "center",
      columnGap: {
        default: 20,
        "@media (min-width: 641px) and (max-width: 900px)": 10,
        "@media (max-width: 640px)": 0,
      },
      minHeight: {
        default: "68px",
        "@media (min-width: 641px) and (max-width: 900px)":
          "calc(60px + env(safe-area-inset-top))",
        "@media (max-width: 640px)": "calc(56px + env(safe-area-inset-top))",
      },
      padding: {
        default: "0 20px 0 0",
        "@media (max-width: 900px)": "env(safe-area-inset-top) 16px 0",
        "@media (max-width: 640px)":
          "env(safe-area-inset-top) max(10px, env(safe-area-inset-right)) 0 max(10px, env(safe-area-inset-left))",
      },
      borderBottomWidth: { default: 0, "@media (max-width: 900px)": "1px" },
      borderBottomStyle: "solid",
      borderBottomColor: {
        default: "var(--console-rule)",
        "@media (max-width: 640px)": "var(--console-rule-strong)",
      },
      backgroundColor: "var(--console-frame)",
    },
    focused: {
      paddingInlineStart: {
        default: null,
        "@media (max-width: 380px)": "max(5px, env(safe-area-inset-left))",
      },
      paddingInlineEnd: {
        default: null,
        "@media (max-width: 380px)": "max(5px, env(safe-area-inset-right))",
      },
    },
    // The brain, named once. On a wide screen it heads the sidebar's column.
    brand: {
      display: "flex",
      alignSelf: { default: "stretch", "@media (max-width: 900px)": "center" },
      minWidth: { default: 0, "@media (max-width: 900px)": 44 },
      minHeight: 44,
      alignItems: "center",
      justifyContent: {
        default: "flex-start",
        [FOLDED]: "center",
        "@media (max-width: 640px)": "center",
      },
      "@media (max-width: 640px)": {
        marginInlineStart: -2,
        marginInlineEnd: 4,
      },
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
    // The menu's place, on screens too narrow for the sidebar.
    menuHost: {
      display: { default: "none", "@media (max-width: 900px)": "block" },
    },
    // On a phone an open entry's way back takes its place.
    menuHostTablet: {
      display: {
        default: "none",
        "@media (min-width: 641px) and (max-width: 900px)": "block",
      },
    },
    // Heads the sidebar, so it goes where the sidebar does.
    railOnly: {
      display: { default: "flex", "@media (max-width: 900px)": "none" },
    },
    // Gone on a phone, where the open page's bar takes its place.
    phoneGone: {
      display: { default: "flex", "@media (max-width: 640px)": "none" },
    },
    phoneOnly: {
      display: { default: "none", "@media (max-width: 640px)": "inline-flex" },
    },
    identityGone: {
      display: { default: "grid", "@media (max-width: 640px)": "none" },
    },
    // With a way back, the page's bar starts where the mark was, its back
    // and name read from the start as one.
    barFromStart: {
      justifyContent: { default: null, "@media (max-width: 640px)": "start" },
      gap: { default: "9px", "@media (max-width: 640px)": 0 },
    },
    back: {
      display: { default: "none", "@media (max-width: 640px)": "inline-grid" },
      placeItems: "center",
      flexShrink: 0,
      width: 44,
      height: 44,
      marginInlineStart: { default: -2, "@media (max-width: 380px)": -4 },
      marginInlineEnd: { default: 4, "@media (max-width: 380px)": 0 },
      padding: 0,
      borderWidth: 0,
      backgroundColor: "transparent",
      color: "var(--console-text)",
      cursor: "pointer",
      ...focusRing,
    },
    pageTitle: {
      display: { default: "none", "@media (max-width: 640px)": "block" },
      minWidth: 0,
      flex: 1,
      margin: 0,
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      fontFamily: "var(--console-display)",
      fontSize: {
        default: 20,
        "@media (max-width: 380px)": "clamp(16px, 5vw, 18px)",
      },
      fontWeight: 620,
      lineHeight: 1.25,
      letterSpacing: "-0.025em",
      color: "var(--console-text)",
    },
    detailTitle: {
      fontSize: { default: 18, "@media (max-width: 380px)": 16 },
      letterSpacing: {
        default: "-0.017em",
        "@media (max-width: 380px)": "-0.03em",
      },
    },
    // The title with a line under it, on a phone only.
    titled: {
      display: { default: "none", "@media (max-width: 640px)": "block" },
      minWidth: 0,
      flex: 1,
      textAlign: "start",
    },
    // Reaches up over the title, so the two are one target for a finger.
    titleNote: {
      display: "block",
      width: "100%",
      height: 46,
      marginTop: -24,
      padding: 0,
      paddingTop: 24,
      textAlign: "start",
      borderWidth: 0,
      backgroundColor: "transparent",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      fontFamily: "var(--console-ui)",
      fontSize: 13,
      lineHeight: 1.4,
      color: "var(--console-text-muted)",
      cursor: "pointer",
    },
    editTitle: {
      display: "block",
      width: "100%",
      minHeight: 44,
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      backgroundColor: "transparent",
      borderWidth: 0,
      padding: 0,
      color: "inherit",
      font: "inherit",
      letterSpacing: "inherit",
      textAlign: "start",
      cursor: "text",
      ...focusRing,
      outlineOffset: -2,
    },
    phoneTool: {
      minWidth: 44,
      minHeight: 44,
      paddingBlock: 0,
      paddingInline: 0,
      color: "var(--console-text)",
    },
    phoneAction: {
      display: { default: "none", "@media (max-width: 640px)": "flex" },
      flexShrink: 0,
      alignItems: "center",
      gap: { default: 6, "@media (max-width: 380px)": 0 },
      marginInlineEnd: { default: 0, "@media (max-width: 380px)": -4 },
      minWidth: 0,
    },
    primarySpacing: {
      marginInlineStart: { default: 3, "@media (max-width: 380px)": 2 },
      marginInlineEnd: { default: 9, "@media (max-width: 380px)": 6 },
    },
    createTrigger: {
      minWidth: 44,
      "@media (max-width: 640px)": {
        paddingBlock: 0,
        paddingInline: 0,
        borderWidth: 0,
        backgroundColor: "transparent",
        height: 44,
      },
    },
    primaryFace: {
      alignItems: "center",
      justifyContent: "center",
      "@media (max-width: 640px)": {
        display: "inline-flex",
        boxSizing: "border-box",
        minWidth: 50,
        paddingInline: 10,
        whiteSpace: "nowrap",
        height: 34,
        borderRadius: 11,
        backgroundColor: "var(--console-accent)",
        color: "var(--console-on-accent)",
        fontSize: 15,
        fontWeight: 640,
      },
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
      marginInlineEnd: {
        default: 0,
        "@media (max-width: 640px)": 6,
        "@media (max-width: 380px)": 0,
      },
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
    ancestor: {
      display: { default: "inline-flex", "@media (max-width: 900px)": "none" },
    },
    crumbSeparator: {
      // A phone shows the page alone, so there is nothing to part.
      display: { default: "inline", "@media (max-width: 640px)": "none" },
      color: "var(--console-text-faint)",
      fontSize: "13px",
    },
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
      fontSize: {
        default: 20,
        "@media (max-width: 900px)": 18,
        "@media (max-width: 640px)": 20,
        "@media (max-width: 380px)": 18,
      },
      "@media (max-width: 640px)": {
        fontWeight: 620,
        letterSpacing: "-0.025em",
      },
      fontVariationSettings: '"SOFT" 50',
      fontWeight: 560,
    },
    // One floating capsule: search and commands, and Ask.
    capsule: {
      display: "flex",
      "@media (max-width: 640px)": { display: "contents" },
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
      "@media (max-width: 900px)": { paddingInline: "8px 2px", gap: 6 },
      "@media (max-width: 640px)": {
        flex: "0 0 44px",
        height: 44,
        justifyContent: "center",
        paddingInline: 0,
        color: "var(--console-text)",
      },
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
    searchSuffix: {
      display: { default: "none", "@media (min-width: 1200px)": "inline" },
    },
    searchHint: {
      "@media (max-width: 640px)": { display: "none" },
      flex: "1 1 auto",
      minWidth: 0,
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
    ask: {
      alignItems: "center",
      justifyContent: "center",
      flex: "0 0 auto",
      minHeight: "32px",
      padding: "0 14px",
      "@media (max-width: 640px)": {
        minHeight: 44,
        padding: 0,
        backgroundColor: "transparent",
        borderRadius: 11,
      },
      marginInline: {
        default: 0,
        "@media (max-width: 640px)": "3px 9px",
        "@media (max-width: 380px)": "2px 6px",
      },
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
      width: 34,
      height: 34,
      "@media (max-width: 640px)": {
        backgroundColor:
          "color-mix(in srgb, var(--console-text) 8%, transparent)",
        color: "var(--console-text)",
        fontFamily: "var(--console-ui)",
        fontSize: 15,
        fontWeight: 600,
        borderStyle: "solid",
        borderWidth: 1,
        borderColor: "var(--console-rule)",
      },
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
