import * as stylex from "@stylexjs/stylex";

type ContentStyle =
  | "editor"
  | "content"
  | "properties"
  | "manuscript"
  | "disclosure"
  | "summary"
  | "summaryDescription"
  | "disclosedFields"
  | "sheetHead"
  | "sheetTitle"
  | "sheetDone";
export const editorContentStyles: Record<ContentStyle, stylex.StyleXStyles> =
  stylex.create({
    editor: {
      gridTemplateColumns: "minmax(0, 1fr)",
      gridTemplateRows: "auto minmax(0, 1fr) auto",
      "@media (min-width: 641px) and (max-width: 900px)": {
        gridTemplateColumns: "minmax(0, 1fr)",
      },
      "@media (max-width: 640px)": {
        gridTemplateColumns: "minmax(0, 1fr)",
        gridTemplateRows: "auto minmax(0, 1fr) auto",
      },
    },
    content: {
      gridColumn: "1 / -1",
      gridRow: "2",
      minWidth: 0,
      minHeight: 0,
      overflowY: "auto",
      ":focus-visible": {
        outlineWidth: 2,
        outlineStyle: "solid",
        outlineColor: "var(--console-accent)",
        outlineOffset: -2,
      },
      display: "flex",
      flexDirection: "column",
      backgroundColor: "var(--console-card)",
    },
    properties: {
      flexShrink: 0,
      overflowY: "visible",
      borderRightWidth: 0,
      backgroundColor: "var(--console-card)",
      padding: "26px 36px",
      "@media (min-width: 641px) and (max-width: 900px)": {
        paddingLeft: 36,
        paddingRight: 36,
      },
      "@media (max-width: 640px)": { padding: "22px 16px 26px" },
    },
    manuscript: {
      flex: "1 0 480px",
      minHeight: 480,
      borderTopWidth: 1,
      borderTopStyle: "solid",
      borderTopColor: "var(--console-rule-strong)",
      overflow: "hidden",
      "@media (max-width: 640px)": {
        overflowY: "hidden",
        flexBasis: 400,
        minHeight: 400,
      },
    },
    disclosure: {
      flexShrink: 0,
      minWidth: 0,
      margin: "20px 36px",
      borderBottomWidth: 1,
      borderBottomStyle: "solid",
      borderBottomColor: "var(--console-rule)",
      "@media (max-width: 640px)": { margin: "8px 16px" },
    },
    disclosedFields: { padding: "6px 0 20px", minWidth: 0 },
    summaryDescription: {
      fontSize: 12,
      fontWeight: 400,
      color: "var(--console-text-dim)",
      marginInlineStart: 14,
      display: { default: "inline", "@media (max-width: 640px)": "none" },
    },
    summary: {
      cursor: "pointer",
      boxSizing: "border-box",
      minHeight: 48,
      padding: "14px 0",
      fontSize: 14,
      fontWeight: 600,
      color: "var(--console-text)",
      ":focus-visible": {
        outlineWidth: 2,
        outlineStyle: "solid",
        outlineColor: "var(--console-accent)",
        outlineOffset: 2,
      },
    },
    // The sheet's head stays at its top while its fields scroll.
    sheetHead: {
      position: "sticky",
      top: 0,
      zIndex: 1,
      // Only a phone pulls Details up as a sheet; beside a document it is not.
      display: { default: "none", "@media (max-width: 640px)": "flex" },
      alignItems: "center",
      justifyContent: "space-between",
      minHeight: 52,
      marginBottom: 8,
      backgroundColor: "inherit",
      backgroundImage: "inherit",
      borderBottomWidth: 1,
      borderBottomStyle: "solid",
      borderBottomColor: "var(--console-rule)",
    },
    sheetTitle: {
      minWidth: 0,
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      margin: 0,
      fontFamily: "var(--console-ui)",
      fontSize: 16,
      fontWeight: 600,
      color: "var(--console-text)",
    },
    sheetDone: {
      flexShrink: 0,
      minHeight: 44,
      minWidth: 44,
      paddingInline: 12,
      borderWidth: 0,
      backgroundColor: "transparent",
      color: "var(--console-accent-text)",
      fontFamily: "var(--console-ui)",
      fontSize: 15,
      fontWeight: 600,
      cursor: "pointer",
    },
  });
