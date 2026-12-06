import * as stylex from "@stylexjs/stylex";

type FormEditorStyle =
  | "editor"
  | "bar"
  | "barButton"
  | "barCurrent"
  | "barNumber"
  | "part"
  | "partTitle"
  | "lede"
  | "issues"
  | "issueButton"
  | "section"
  | "sectionTitle"
  | "scroll"
  | "table"
  | "head"
  | "rowHead"
  | "cell"
  | "tabs"
  | "tab"
  | "tabChosen"
  | "cards"
  | "card"
  | "cardKey"
  | "cardTitle"
  | "text"
  | "textLabel"
  | "line"
  | "lineWho"
  | "lineName"
  | "lineKey"
  | "rating"
  | "details"
  | "summary";

export const formEditorStyles: Record<FormEditorStyle, stylex.StyleXStyles> =
  stylex.create({
    editor: { display: "flex", flexDirection: "column", gap: 20, minWidth: 0 },
    bar: {
      position: "sticky",
      top: 0,
      zIndex: 2,
      display: "flex",
      gap: 2,
      overflowX: "auto",
      paddingBlock: 6,
      backgroundColor: "var(--console-bg)",
      borderBottomWidth: 1,
      borderBottomStyle: "solid",
      borderBottomColor: "var(--console-rule-strong)",
    },
    barButton: {
      display: "inline-flex",
      alignItems: "baseline",
      gap: 7,
      flexShrink: 0,
      borderWidth: 0,
      borderRadius: 8,
      padding: "7px 11px",
      backgroundColor: {
        default: "transparent",
        ":hover": "var(--console-card-soft)",
      },
      color: "var(--console-text-muted)",
      fontFamily: "var(--console-ui)",
      fontSize: 14,
      fontWeight: 500,
      cursor: "pointer",
    },
    barCurrent: {
      backgroundColor: {
        default: "var(--console-card)",
        ":hover": "var(--console-card)",
      },
      color: "var(--console-text)",
      boxShadow: "inset 0 -2px 0 var(--console-accent)",
    },
    barNumber: {
      fontFamily: "var(--console-mono)",
      fontSize: 11,
      color: "var(--console-text-dim)",
    },
    part: { display: "flex", flexDirection: "column", gap: 14, minWidth: 0 },
    partTitle: {
      margin: 0,
      fontFamily: "var(--console-display)",
      fontSize: 24,
      fontWeight: 600,
      lineHeight: 1.2,
      color: "var(--console-text)",
    },
    lede: {
      margin: 0,
      maxWidth: "64ch",
      color: "var(--console-text-muted)",
      fontSize: 14,
    },
    issues: { display: "flex", flexDirection: "column", gap: 4 },
    issueButton: {
      borderWidth: 0,
      padding: 0,
      backgroundColor: "transparent",
      color: "inherit",
      font: "inherit",
      textAlign: "left",
      textDecoration: "underline",
      cursor: "pointer",
    },
    section: { display: "flex", flexDirection: "column", gap: 10, minWidth: 0 },
    sectionTitle: {
      margin: "8px 0 0",
      fontFamily: "var(--console-display)",
      fontSize: 18,
      fontWeight: 600,
      color: "var(--console-text)",
    },
    scroll: { overflowX: "auto", minWidth: 0 },
    table: { borderCollapse: "collapse", width: "100%", fontSize: 14 },
    head: {
      padding: "8px 10px",
      textAlign: "left",
      verticalAlign: "bottom",
      fontWeight: 500,
      color: "var(--console-text-dim)",
      borderBottomWidth: 1,
      borderBottomStyle: "solid",
      borderBottomColor: "var(--console-rule-strong)",
    },
    rowHead: {
      padding: "8px 10px",
      textAlign: "left",
      fontWeight: 600,
      whiteSpace: "nowrap",
      color: "var(--console-text)",
      borderBottomWidth: 1,
      borderBottomStyle: "solid",
      borderBottomColor: "var(--console-rule)",
    },
    cell: {
      padding: "6px 6px",
      verticalAlign: "top",
      minWidth: 150,
      borderBottomWidth: 1,
      borderBottomStyle: "solid",
      borderBottomColor: "var(--console-rule)",
    },
    tabs: { display: "flex", flexWrap: "wrap", gap: 6 },
    tab: {
      borderWidth: 1,
      borderStyle: "solid",
      borderColor: "var(--console-rule-strong)",
      borderRadius: 999,
      padding: "5px 12px",
      backgroundColor: "var(--console-card-soft)",
      color: "var(--console-text-muted)",
      fontFamily: "var(--console-ui)",
      fontSize: 13,
      fontWeight: 500,
      cursor: "pointer",
    },
    tabChosen: {
      borderColor: "var(--console-text)",
      backgroundColor: "var(--console-card)",
      color: "var(--console-text)",
    },
    cards: {
      display: "grid",
      gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
      gap: 12,
    },
    card: {
      display: "flex",
      flexDirection: "column",
      gap: 8,
      minWidth: 0,
      borderWidth: 1,
      borderStyle: "solid",
      borderColor: "var(--console-rule-strong)",
      borderRadius: 12,
      padding: "14px 16px",
      backgroundColor: "var(--console-card)",
    },
    cardKey: {
      fontFamily: "var(--console-mono)",
      fontSize: 11,
      color: "var(--console-text-dim)",
    },
    cardTitle: {
      fontFamily: "var(--console-display)",
      fontSize: 17,
      fontWeight: 600,
      color: "var(--console-text)",
    },
    text: { display: "flex", flexDirection: "column", gap: 5, minWidth: 0 },
    textLabel: {
      fontSize: 12,
      fontWeight: 500,
      color: "var(--console-text-dim)",
    },
    line: {
      display: "grid",
      gridTemplateColumns: "190px minmax(0, 1fr)",
      gap: 16,
      paddingBlock: 14,
      borderTopWidth: 1,
      borderTopStyle: "solid",
      borderTopColor: "var(--console-rule)",
      "@media (max-width: 720px)": { gridTemplateColumns: "minmax(0, 1fr)" },
    },
    lineWho: { display: "flex", flexDirection: "column", gap: 3 },
    lineName: {
      fontFamily: "var(--console-display)",
      fontSize: 15,
      fontWeight: 600,
      color: "var(--console-text)",
    },
    lineKey: {
      fontFamily: "var(--console-mono)",
      fontSize: 11,
      color: "var(--console-text-dim)",
    },
    rating: {
      marginTop: 4,
      fontSize: 12,
      fontWeight: 600,
      letterSpacing: ".03em",
      textTransform: "uppercase",
      color: "var(--console-accent-text)",
    },
    details: {
      borderTopWidth: 1,
      borderTopStyle: "solid",
      borderTopColor: "var(--console-rule)",
      paddingTop: 8,
    },
    summary: {
      cursor: "pointer",
      fontSize: 13,
      fontWeight: 500,
      color: "var(--console-text-muted)",
    },
  });
