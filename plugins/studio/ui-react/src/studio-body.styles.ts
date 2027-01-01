import * as stylex from "@stylexjs/stylex";

type BodyStyle =
  | "root"
  | "toolbar"
  | "metadata"
  | "docked"
  | "dockToggle"
  | "dockCount"
  | "imageStatus"
  | "markdownToggle"
  | "panes"
  | "source"
  | "sourceHint"
  | "preview";
export const bodyStyles: Record<BodyStyle, stylex.StyleXStyles> = stylex.create(
  {
    // Positioned, so the selection bar can sit beside the selected words.
    root: {
      position: "relative",
      display: "flex",
      flexDirection: "column",
      flex: 1,
      minHeight: 0,
    },
    toolbar: {
      display: "flex",
      alignItems: "center",
      gap: { default: 4, "@container (max-width: 720px)": 8 },
      // Let the tools shrink first. The count and mode switch stay together.
      flexWrap: { default: "nowrap", ":has([role=status])": "wrap" },
      padding: "var(--studio-tools-inset, 12px 26px)",
      borderBottomWidth: 1,
      borderBottomStyle: "solid",
      borderBottomColor: "var(--console-rule-strong)",
      backgroundColor: "transparent",
      minHeight: 0,
      "@media (max-width: 640px)": {
        minHeight: 44,
        padding: "var(--studio-tools-mobile-inset, 7px 16px)",
      },
    },
    // Fixed formatting tools still ride above the keyboard; no empty strip.
    docked: { display: "contents" },
    dockCount: {
      marginInlineEnd: "auto",
      color: "var(--console-text-dim)",
      fontFamily: "var(--console-ui)",
      fontSize: 14,
    },
    dockToggle: {
      fontFamily: "var(--console-ui)",
      fontSize: { default: 15, "@media (max-width: 380px)": 14 },
      paddingInline: { default: 11, "@media (max-width: 380px)": 7 },
      color: "var(--console-text)",
    },
    imageStatus: {
      minWidth: 0,
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      color: "var(--console-err)",
      fontFamily: "var(--console-ui)",
      fontSize: 12,
    },
    metadata: {
      marginLeft: "auto",
      whiteSpace: "nowrap",
      fontFamily: "var(--console-mono)",
      fontSize: {
        default: "var(--studio-word-count, 11px)",
        "@media (max-width: 640px)": "var(--studio-word-count, 9px)",
      },
      color: "var(--console-text-muted)",
      letterSpacing: 0,
    },
    // The quiet way to the plain Markdown: no box until it is pointed at,
    // lit while the Markdown shows.
    markdownToggle: {
      display: "inline-grid",
      placeItems: "center",
      minWidth: {
        default: 32,
        "@media (max-width: 640px)": 44,
        "@media (pointer: coarse)": 44,
      },
      height: {
        default: 28,
        "@media (max-width: 640px)": 44,
        "@media (pointer: coarse)": 44,
      },
      padding: "0 6px",
      borderWidth: 0,
      borderRadius: "var(--studio-panel-radius, 7px)",
      backgroundColor: {
        default: "transparent",
        ":hover": "var(--console-rule)",
        ':is([aria-pressed="true"])':
          "var(--studio-selected, var(--console-rule))",
      },
      color: {
        default: "var(--console-text-dim)",
        ":hover": "var(--console-text)",
        ':is([aria-pressed="true"])':
          "var(--studio-on-selected, var(--console-accent-text))",
      },
      cursor: "pointer",
      fontFamily: "var(--console-mono)",
      fontSize: 12,
      fontWeight: 600,
      outlineWidth: { default: null, ":focus-visible": 2 },
      outlineStyle: { default: null, ":focus-visible": "solid" },
      outlineColor: {
        default: null,
        ":focus-visible": "var(--console-accent)",
      },
      outlineOffset: { default: null, ":focus-visible": "2px" },
    },
    panes: {
      display: "grid",
      flex: 1,
      minHeight: 0,
      overflow: "hidden",
      "@media (max-width: 640px)": { height: "100%" },
    },
    sourceHint: {
      margin: 0,
      padding: "10px 26px",
      backgroundColor: "var(--console-card-soft)",
      color: "var(--console-text-dim)",
      fontFamily: "var(--console-ui)",
      fontSize: 13,
      lineHeight: 1.5,
      "@media (max-width: 640px)": { padding: "8px 16px" },
    },
    source: {
      color: "var(--console-text)",
      backgroundColor: "transparent",
      minHeight: 0,
      minWidth: 0,
      "@media (max-width: 640px)": { minHeight: 0, height: "100%" },
    },
    preview: {
      minWidth: 0,
      outlineWidth: {
        default: null,
        ":focus-visible": 2,
      },
      outlineStyle: {
        default: null,
        ":focus-visible": "solid",
      },
      outlineColor: {
        default: null,
        ":focus-visible": "var(--console-accent)",
      },
      outlineOffset: -2,
      minHeight: 0,
      padding: "30px 34px",
      overflowY: "auto",
      overflowWrap: "anywhere",
      overscrollBehavior: "contain",
      scrollbarColor: "var(--console-rule-strong) transparent",
      scrollbarWidth: "thin",
      "@media (min-width: 641px) and (max-width: 900px)": {
        paddingLeft: 24,
        paddingRight: 24,
      },
      "@media (max-width: 640px)": {
        paddingTop: 22,
        paddingRight: 16,
        paddingBottom: 88,
        paddingLeft: 16,
        overflowY: "auto",
      },
    },
  },
);
