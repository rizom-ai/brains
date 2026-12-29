import * as stylex from "@stylexjs/stylex";

type DocumentsStyle =
  | "layout"
  | "list"
  | "card"
  | "cardPicked"
  | "format"
  | "text"
  | "title"
  | "facts"
  | "description"
  | "preview"
  | "contents"
  | "contentsList"
  | "contentsEntry"
  | "contentsNested"
  | "factList"
  | "fact"
  | "factName"
  | "factValue"
  | "actions"
  | "download";

export const documentsStyles: Record<DocumentsStyle, stylex.StyleXStyles> =
  stylex.create({
    // The list, and beside it the open document, wide enough to read a page.
    layout: {
      display: "grid",
      gridTemplateColumns: {
        default: "minmax(0, 1fr)",
        ":has(> [data-studio-media-panel])":
          "minmax(0, 1fr) clamp(360px, 42vw, 640px)",
        "@media (max-width: 900px)": "minmax(0, 1fr)",
      },
      gap: 28,
      alignItems: "start",
      marginTop: 22,
    },
    list: {
      display: "grid",
      gap: 2,
      margin: 0,
      padding: 0,
      listStyle: "none",
    },
    card: {
      display: "grid",
      gridTemplateColumns: "auto minmax(0, 1fr)",
      alignItems: "center",
      gap: 14,
      width: "100%",
      minHeight: { default: 52, "@media (max-width: 640px)": 60 },
      paddingBlock: 8,
      paddingInline: 10,
      borderWidth: 0,
      borderRadius: 7,
      backgroundColor: {
        default: "transparent",
        ":hover": "var(--console-card)",
      },
      color: "inherit",
      font: "inherit",
      textAlign: "left",
      cursor: "pointer",
      outlineWidth: { default: null, ":focus-visible": 2 },
      outlineStyle: { default: null, ":focus-visible": "solid" },
      outlineColor: {
        default: null,
        ":focus-visible": "var(--console-accent)",
      },
      outlineOffset: -2,
    },
    // The open document is ringed inside, the size of its neighbours.
    cardPicked: {
      backgroundColor: "var(--console-card)",
      outlineWidth: 2,
      outlineStyle: "solid",
      outlineColor: "var(--console-accent)",
      outlineOffset: -2,
    },
    // A small sheet of paper carrying the format's name.
    format: {
      display: "grid",
      placeItems: "center",
      width: 34,
      height: 42,
      borderWidth: 1,
      borderStyle: "solid",
      borderColor: "var(--console-rule-strong)",
      borderRadius: 4,
      backgroundColor: "var(--console-card)",
      fontFamily: "var(--console-ui)",
      fontSize: 9.5,
      fontWeight: 700,
      letterSpacing: "0.04em",
      color: "var(--console-text-dim)",
    },
    text: { display: "grid", gap: 2, minWidth: 0 },
    title: {
      minWidth: 0,
      overflowWrap: "anywhere",
      fontFamily: "var(--console-ui)",
      fontSize: 14,
      color: "var(--console-text)",
    },
    facts: { fontSize: 12, color: "var(--console-text-dim)" },
    // One line saying what the document is; a long one ends in an ellipsis.
    description: {
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      fontSize: 12.5,
      color: "var(--console-text)",
    },
    preview: {
      display: "block",
      width: "100%",
      height: {
        default: "min(70vh, 720px)",
        "@media (max-width: 640px)": "50dvh",
      },
      borderWidth: 1,
      borderStyle: "solid",
      borderColor: "var(--console-rule-strong)",
      borderRadius: 4,
      backgroundColor: "var(--console-card)",
    },
    // A book's contents, scrolled inside the panel when they run long.
    contents: {
      display: "grid",
      gap: 8,
      maxHeight: {
        default: "min(60vh, 560px)",
        "@media (max-width: 640px)": "40dvh",
      },
      overflowY: "auto",
      padding: 14,
      borderWidth: 1,
      borderStyle: "solid",
      borderColor: "var(--console-rule-strong)",
      borderRadius: 4,
      backgroundColor: "var(--console-card)",
    },
    contentsList: {
      display: "grid",
      gap: 6,
      margin: 0,
      padding: 0,
      listStyle: "none",
    },
    contentsEntry: {
      fontFamily: "var(--console-ui)",
      fontSize: 13.5,
      color: "var(--console-text)",
      overflowWrap: "anywhere",
    },
    contentsNested: { fontSize: 13, color: "var(--console-text-dim)" },
    factList: { display: "grid", gap: 4, margin: 0 },
    fact: {
      display: "grid",
      gridTemplateColumns: "72px minmax(0, 1fr)",
      gap: 10,
      fontSize: 12.5,
    },
    factName: { color: "var(--console-text-dim)" },
    factValue: {
      margin: 0,
      minWidth: 0,
      overflowWrap: "anywhere",
      color: "var(--console-text)",
    },
    actions: {
      display: "flex",
      flexWrap: "wrap",
      alignItems: "center",
      gap: 14,
    },
    download: {
      color: "var(--console-text)",
      fontSize: 13,
      fontWeight: 600,
      textUnderlineOffset: 3,
    },
  });
