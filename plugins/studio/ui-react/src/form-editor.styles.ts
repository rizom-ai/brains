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
  | "summary"
  | "stepCard"
  | "question"
  | "questionHead"
  | "answers"
  | "answer"
  | "points"
  | "point"
  | "pointSelect"
  | "step"
  | "weight"
  | "add"
  | "addRow"
  | "itemActions"
  | "settings"
  | "numberCell"
  | "numberTd"
  | "self"
  | "band"
  | "bandFrom"
  | "checks"
  | "check"
  | "typeRemove"
  | "confirm"
  | "layout"
  | "layoutTrying"
  | "barRow"
  | "trial"
  | "trialQuestion"
  | "trialResult"
  | "trialLine"
  | "bars"
  | "scoreBar"
  | "barName"
  | "barTrack"
  | "barFill"
  | "barWin"
  | "barPoints"
  | "tryButton"
  | "untranslated"
  | "sheet"
  | "sheetNote"
  | "fileButton"
  | "fileInput"
  | "changes"
  | "changeWhere"
  | "changeKeep";

export const formEditorStyles: Record<FormEditorStyle, stylex.StyleXStyles> =
  stylex.create({
    editor: { display: "flex", flexDirection: "column", gap: 20, minWidth: 0 },
    bar: {
      alignItems: "center",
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
    stepCard: {
      display: "flex",
      flexDirection: "column",
      gap: 12,
      minWidth: 0,
      borderWidth: 1,
      borderStyle: "solid",
      borderColor: "var(--console-rule-strong)",
      borderRadius: 14,
      padding: "16px 18px",
      backgroundColor: "var(--console-card-soft)",
    },
    question: {
      display: "flex",
      flexDirection: "column",
      gap: 10,
      minWidth: 0,
      borderWidth: 1,
      borderStyle: "solid",
      borderColor: "var(--console-rule)",
      borderRadius: 12,
      padding: "14px 16px",
      backgroundColor: "var(--console-card)",
    },
    questionHead: {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 10,
    },
    answers: { display: "flex", flexDirection: "column", gap: 0 },
    answer: {
      display: "grid",
      gridTemplateColumns: "minmax(0, 1fr) auto auto",
      alignItems: "center",
      gap: 12,
      paddingBlock: 8,
      borderTopWidth: 1,
      borderTopStyle: "solid",
      borderTopColor: "var(--console-rule)",
      "@media (max-width: 900px)": { gridTemplateColumns: "minmax(0, 1fr)" },
    },
    points: {
      display: "flex",
      flexWrap: "wrap",
      alignItems: "center",
      justifyContent: "flex-end",
      gap: 6,
    },
    point: {
      display: "inline-flex",
      alignItems: "center",
      gap: 2,
      borderWidth: 1,
      borderStyle: "solid",
      borderColor: "var(--console-rule-strong)",
      borderRadius: 999,
      padding: "2px 4px 2px 6px",
      backgroundColor: "var(--console-bg)",
    },
    pointSelect: {
      width: "auto",
      maxWidth: 260,
      minHeight: 0,
      paddingBlock: 3,
      fontSize: 13,
    },
    step: {
      display: "inline-grid",
      placeItems: "center",
      width: 26,
      height: 26,
      borderWidth: 0,
      borderRadius: 999,
      backgroundColor: {
        default: "transparent",
        ":hover": "var(--console-accent-soft)",
      },
      color: "var(--console-text-muted)",
      fontSize: 14,
      cursor: { default: "pointer", ":disabled": "default" },
      opacity: { default: 1, ":disabled": 0.35 },
    },
    weight: {
      minWidth: 28,
      textAlign: "center",
      fontFamily: "var(--console-mono)",
      fontSize: 13,
      fontWeight: 600,
      color: "var(--console-accent-text)",
    },
    add: {
      alignSelf: "flex-start",
      borderWidth: 0,
      padding: "6px 0",
      backgroundColor: "transparent",
      color: "var(--console-accent-text)",
      fontFamily: "var(--console-ui)",
      fontSize: 13,
      fontWeight: 500,
      cursor: "pointer",
    },
    addRow: { display: "flex", alignItems: "center", gap: 8 },
    itemActions: { display: "inline-flex", gap: 2 },
    settings: {
      display: "grid",
      gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))",
      gap: "0 16px",
    },
    numberCell: {
      width: 72,
      minWidth: 56,
      textAlign: "center",
      fontFamily: "var(--console-mono)",
      fontVariantNumeric: "tabular-nums",
    },
    numberTd: {
      padding: "4px",
      textAlign: "center",
      verticalAlign: "middle",
      borderBottomWidth: 1,
      borderBottomStyle: "solid",
      borderBottomColor: "var(--console-rule)",
    },
    self: { color: "var(--console-text-dim)" },
    band: {
      display: "grid",
      gridTemplateColumns: "minmax(0, 1fr) auto auto auto",
      alignItems: "center",
      gap: 8,
      "@media (max-width: 640px)": {
        gridTemplateColumns: "minmax(0, 1fr) auto",
      },
    },
    bandFrom: { fontSize: 13, color: "var(--console-text-dim)" },
    checks: {
      display: "flex",
      flexWrap: "wrap",
      gap: "6px 16px",
      borderWidth: 0,
      margin: 0,
      padding: 0,
    },
    check: {
      display: "inline-flex",
      alignItems: "center",
      gap: 6,
      fontSize: 14,
      color: "var(--console-text)",
    },
    typeRemove: { width: 1, paddingInline: 4 },
    confirm: {
      display: "flex",
      flexWrap: "wrap",
      alignItems: "center",
      gap: 8,
    },
    layout: { display: "grid", gap: 24, minWidth: 0 },
    layoutTrying: {
      gridTemplateColumns: "minmax(0, 1fr) 320px",
      alignItems: "start",
      "@media (max-width: 900px)": { gridTemplateColumns: "minmax(0, 1fr)" },
    },
    barRow: { display: "flex", alignItems: "center", gap: 8, minWidth: 0 },
    trial: {
      position: { default: "sticky", "@media (max-width: 900px)": "static" },
      top: 64,
      display: "flex",
      flexDirection: "column",
      gap: 12,
      minWidth: 0,
      borderWidth: 1,
      borderStyle: "solid",
      borderColor: "var(--console-text)",
      borderRadius: 14,
      padding: "16px",
      backgroundColor: "var(--console-card)",
    },
    trialQuestion: {
      display: "flex",
      flexDirection: "column",
      gap: 5,
      minWidth: 0,
      borderWidth: 0,
      margin: 0,
      padding: 0,
    },
    trialResult: {
      display: "flex",
      flexDirection: "column",
      gap: 3,
      paddingTop: 10,
      borderTopWidth: 1,
      borderTopStyle: "solid",
      borderTopColor: "var(--console-rule)",
    },
    trialLine: {
      margin: "4px 0 0",
      paddingLeft: 10,
      borderLeftWidth: 2,
      borderLeftStyle: "solid",
      borderLeftColor: "var(--console-accent)",
      fontSize: 14,
      color: "var(--console-text-muted)",
    },
    bars: { display: "grid", gap: 3, marginTop: 4 },
    scoreBar: {
      display: "grid",
      gridTemplateColumns: "minmax(0, 7.5rem) minmax(0, 1fr) 2rem",
      alignItems: "center",
      gap: 6,
      fontSize: 11,
      color: "var(--console-text-dim)",
    },
    barName: {
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
    barTrack: {
      display: "block",
      height: 6,
      borderRadius: 3,
      backgroundColor: "var(--console-rule)",
    },
    barFill: {
      display: "block",
      height: "100%",
      borderRadius: 3,
      backgroundColor: "var(--console-secondary)",
    },
    barWin: { backgroundColor: "var(--console-accent)" },
    barPoints: {
      textAlign: "right",
      fontFamily: "var(--console-mono)",
      fontVariantNumeric: "tabular-nums",
    },
    tryButton: {
      marginLeft: "auto",
      borderWidth: 1,
      borderStyle: "solid",
      borderColor: "var(--console-rule-strong)",
    },
    untranslated: {
      borderRadius: 999,
      padding: "1px 7px",
      backgroundColor: "var(--console-accent-soft)",
      color: "var(--console-accent-text)",
      fontSize: 11,
      fontWeight: 600,
    },
    sheet: { display: "flex", flexDirection: "column", gap: 10, minWidth: 0 },
    sheetNote: { fontSize: 13, color: "var(--console-text-dim)" },
    fileButton: {
      display: "inline-flex",
      alignItems: "center",
      borderRadius: 8,
      padding: "6px 10px",
      fontFamily: "var(--console-ui)",
      fontSize: 13,
      fontWeight: 500,
      color: "var(--console-text)",
      cursor: "pointer",
      backgroundColor: {
        default: "transparent",
        ":hover": "var(--console-card-soft)",
      },
      outlineStyle: {
        default: "none",
        ":has(+ input:focus-visible)": "solid",
      },
      outlineWidth: 2,
      outlineColor: "var(--console-accent)",
    },
    fileInput: {
      position: "absolute",
      width: 1,
      height: 1,
      overflow: "hidden",
      clipPath: "inset(50%)",
    },
    changes: {
      display: "flex",
      flexDirection: "column",
      gap: 6,
      margin: 0,
      paddingLeft: 0,
      listStyle: "none",
      fontSize: 14,
      fontVariantNumeric: "tabular-nums",
    },
    changeWhere: {
      display: "block",
      fontSize: 12,
      color: "var(--console-text-dim)",
    },
    changeKeep: { display: "flex", alignItems: "center", gap: 6 },
  });
