import * as stylex from "@stylexjs/stylex";
type LayoutStyle =
  | "body"
  | "editor"
  | "head"
  | "colophon"
  | "fullWidthProperties"
  | "fields"
  | "manuscript"
  | "pipeline"
  | "dock"
  | "dockNotice"
  | "unsaved"
  | "desktopOnly"
  | "phoneOnly"
  | "colophonHidden"
  | "detailsSheet"
  | "detailsToggle"
  | "saveState"
  | "compactStatus"
  | "compactValue";
export const editorLayoutStyles: Record<LayoutStyle, stylex.StyleXStyles> =
  stylex.create({
    body: {
      flex: 1,
      minHeight: 0,
      display: "grid",
      alignItems: "stretch",
      gridTemplateRows: "minmax(0, 1fr)",
      "@media (min-width: 901px)": { overflow: "hidden" },
      "@media (max-width: 640px)": {
        gridTemplateRows: {
          default: "auto",
          ":is([data-studio-shell][data-view=editor] > *)": "minmax(0, 1fr)",
        },
        alignContent: "start",
        overflow: {
          default: "visible",
          ":is([data-studio-shell][data-view=editor] > *)": "hidden",
        },
      },
    },
    editor: {
      display: "grid",
      // The document first; its inspector beside it, unless put away.
      gridTemplateColumns: {
        default: "minmax(0, 1fr) clamp(320px, 24vw, 360px)",
        "@media (min-width: 641px) and (max-width: 900px)":
          "minmax(0, 1fr) 320px",
        "@media (max-width: 640px)": "minmax(0, 1fr)",
        ":is([data-inspector=hidden])": "minmax(0, 1fr)",
      },
      gridTemplateRows: "auto minmax(0, 1fr) auto",
      minHeight: 0,
      minWidth: 0,
      "@media (max-width: 640px)": {
        gridTemplateRows: "auto minmax(0, 1fr) auto",
        overflow: "hidden",
      },
    },
    // The title, and what to know before editing, above the document.
    head: {
      gridColumn: "1 / -1",
      gridRow: "1",
      minWidth: 0,
    },
    colophon: {
      gridColumn: { default: "2", "@media (max-width: 640px)": "1" },
      gridRow: "2",
      minHeight: 0,
      minWidth: 0,
      overflowY: "auto",
      borderLeftWidth: 1,
      borderLeftStyle: "solid",
      borderLeftColor: "var(--console-rule-strong)",
      backgroundColor: "var(--console-card-soft)",
      padding: "26px 26px 60px",
      "@media (min-width: 641px)": {
        paddingBottom: {
          default: null,
          ":is([data-studio-editor]:has([data-studio-conflict]) *)":
            "max(60px, var(--studio-conflict-space, 0px))",
        },
        scrollPaddingBottom: "var(--studio-conflict-space, 0px)",
      },
      "@media (min-width: 641px) and (max-width: 900px)": {
        paddingLeft: 20,
        paddingRight: 20,
      },
      "@media (max-width: 640px)": {
        gridRow: "2",
        padding: "18px 16px 88px",
        borderLeftWidth: 0,
      },
    },
    // On a phone, Details pulled up over the writing as a sheet.
    detailsSheet: {
      // The inspector tint can be translucent; a sheet must hide the writing.
      "@media (max-width: 640px)": {
        backgroundColor: "var(--console-bg)",
        backgroundImage:
          "linear-gradient(var(--console-card-soft), var(--console-card-soft))",
      },
      position: { default: null, "@media (max-width: 640px)": "fixed" },
      left: { default: null, "@media (max-width: 640px)": 0 },
      right: { default: null, "@media (max-width: 640px)": 0 },
      bottom: { default: null, "@media (max-width: 640px)": 0 },
      zIndex: { default: null, "@media (max-width: 640px)": 60 },
      maxHeight: { default: null, "@media (max-width: 640px)": "85dvh" },
      // Beside a document the inspector keeps its own scroll and padding.
      overflowY: { default: "auto", "@media (max-width: 640px)": "auto" },
      overscrollBehavior: {
        default: null,
        "@media (max-width: 640px)": "contain",
      },
      borderTopLeftRadius: { default: null, "@media (max-width: 640px)": 16 },
      borderTopRightRadius: { default: null, "@media (max-width: 640px)": 16 },
      paddingTop: { default: 26, "@media (max-width: 640px)": 0 },
      paddingBottom: {
        default: 60,
        "@media (max-width: 640px)": "calc(24px + env(safe-area-inset-bottom))",
      },
      boxShadow: {
        default: null,
        "@media (max-width: 640px)":
          "0 0 0 100vmax color-mix(in srgb, var(--console-text) 32%, transparent)",
      },
    },
    fullWidthProperties: {
      gridColumn: "1 / -1",
      borderLeftWidth: 0,
    },
    fields: { borderWidth: 0, margin: 0, padding: 0, minInlineSize: 0 },
    manuscript: {
      display: "flex",
      flexDirection: "column",
      gridColumn: "1",
      gridRow: "2",
      minHeight: 0,
      minWidth: 0,
      containerType: "inline-size",
      backgroundColor: "var(--console-card)",
      "@media (min-width: 901px)": { overflow: "hidden" },
      "@media (max-width: 640px)": {
        gridColumn: "1",
        gridRow: "2",
        overflowY: "auto",
        display: "flex",
      },
    },
    // Desktop preference and phone sheet state are independent, even inside
    // a new entry's destination grid.
    colophonHidden: { display: "none" },
    phoneOnly: {
      display: { default: "none", "@media (max-width: 640px)": "block" },
    },
    desktopOnly: {
      display: { default: null, "@media (max-width: 640px)": "none" },
    },
    pipeline: {
      gridColumn: "1 / -1",
      gridRow: "3",
      position: "relative",
      display: "flex",
      alignItems: "center",
      gap: 12,
      flexWrap: "wrap",
      padding: "0 20px",
      minHeight: 58,
      "@media (min-width: 641px) and (max-height: 520px)": {
        minHeight: 36,
      },
      "@media (min-width: 641px) and (max-width: 900px)": {
        gap: 10,
        padding: "7px 12px",
      },
      "@media (max-width: 640px)": {
        gridColumn: "1",
        gridRow: "3",
        display: "grid",
        gridTemplateColumns: "minmax(0, 1fr) auto auto",
        gap: 10,
        minHeight: 56,
        padding: "6px 12px calc(6px + env(safe-area-inset-bottom))",
      },
      // The same hairline as every other rule, in either climate.
      borderTopColor: "var(--console-rule)",
      backgroundColor: {
        default: "var(--console-card)",
        ":is([data-climate=instrument] *)": "var(--console-card-soft)",
      },
    },
    dock: {
      minWidth: 0,
      "@media (max-width: 640px)": { display: "flex", gap: 2 },
    },
    dockNotice: {
      flexBasis: "100%",
      minWidth: 0,
      maxHeight: { default: "35dvh", "@media (max-height: 520px)": "24dvh" },
      overflowY: "auto",
      display: { default: "block", ":empty": "none" },
      // The fixed formatting strip covers the dock's controls, not the last
      // line of a refusal above them. Account for a raised keyboard too.
      "@media (max-width: 640px)": {
        marginBottom: {
          default: 0,
          ":is([data-studio-editor]:has([data-format-bar][data-writing]) [data-studio-save-bar] > *):has([role=alert])":
            "calc(8px + var(--keyboard-inset, 0px))",
        },
      },
    },
    unsaved: {
      display: "inline-flex",
      alignItems: "center",
      gap: 6,
      "::before": {
        content: '""',
        width: 7,
        height: 7,
        borderRadius: "50%",
        backgroundColor: "var(--console-accent)",
      },
    },
    detailsToggle: {
      display: { default: "none", "@media (max-width: 640px)": "inline-flex" },
      minHeight: 44,
      paddingInline: { default: 11, "@media (max-width: 380px)": 7 },
      fontSize: { default: 15, "@media (max-width: 380px)": 14 },
    },
    saveState: {
      display: "flex",
      flexWrap: "wrap",
      alignItems: "baseline",
      columnGap: 10,
      rowGap: 2,
    },
    compactStatus: {
      display: {
        default: "none",
        "@media (max-width: 900px)": "block",
        "@media (max-width: 640px)": {
          default: "block",
          ":is([data-studio-save-bar]:has(> [data-studio-status]) > *)": "none",
        },
      },
      minWidth: 0,
      overflow: "hidden",
      color: {
        default: "var(--console-bg)",
        ":is([data-climate=instrument] *)": "var(--console-text)",
      },
      fontFamily: "var(--console-mono)",
      fontSize: 8,
      letterSpacing: ".05em",
      lineHeight: 1.35,
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
    compactValue: {
      display: "block",
      overflow: "hidden",
      color: "var(--console-ok)",
      fontSize: 9,
      textOverflow: "ellipsis",
    },
  });
