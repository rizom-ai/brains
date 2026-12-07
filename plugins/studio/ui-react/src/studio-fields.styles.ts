import * as stylex from "@stylexjs/stylex";
type FieldStyle =
  | "field"
  | "label"
  | "required"
  | "kind"
  | "inline"
  | "inlineLabel"
  | "control"
  | "date"
  | "readOnly"
  | "fact"
  | "imageRef"
  | "imageCode"
  | "clear"
  | "upload"
  | "glyph"
  | "uploadTitle"
  | "uploadNote"
  | "file"
  | "tags"
  | "tag"
  | "tagButton"
  | "tagAdd"
  | "tagInput"
  | "listHelp"
  | "literalInput"
  | "assist"
  | "suggestion"
  | "suggestionCopy"
  | "suggestionTags"
  | "suggestionToken"
  | "group"
  | "item"
  | "itemHead"
  | "itemActions"
  | "itemToggle"
  | "mapRow"
  | "mapValue"
  | "gridScroll"
  | "gridTable"
  | "gridCorner"
  | "gridHead"
  | "gridRowHead"
  | "gridHeadInner"
  | "gridCell"
  | "gridControl"
  | "gridCellButton"
  | "gridCellOpen"
  | "gridEditor"
  | "gridAdds"
  | "gridAdd";
export const fieldStyles: Record<FieldStyle, stylex.StyleXStyles> =
  stylex.create({
    field: {
      display: "block",
      padding: "14px 0 16px",
      borderTopWidth: 1,
      borderTopStyle: "solid",
      borderTopColor: "var(--console-rule-strong)",
      paddingBottom: { default: 16, ":is([data-studio-field-assist] *)": 9 },
      "@media (max-width: 640px)": {
        paddingTop: 12,
        paddingBottom: { default: 12, ":is([data-studio-field-assist] *)": 9 },
      },
      ":is([data-studio-system-fields] *)": {
        paddingTop: 0,
        paddingBottom: 0,
        borderTopWidth: 0,
      },
    },
    label: {
      display: "flex",
      justifyContent: "space-between",
      alignItems: "baseline",
      fontSize: 12,
      fontWeight: 500,
      letterSpacing: ".02em",
      color: "var(--console-text-dim)",
      marginBottom: 7,
    },
    required: {
      fontFamily: "var(--console-mono)",
      fontStyle: "normal",
      fontSize: 10,
      color: "var(--console-accent-text)",
    },
    kind: {
      fontFamily: "var(--console-mono)",
      fontStyle: "normal",
      fontSize: 10,
      color:
        "color-mix(in srgb, var(--console-text-muted) 70%, var(--console-text))",
      fontWeight: 400,
    },
    inline: {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 10,
    },
    inlineLabel: { marginBottom: 0 },
    control: {
      borderColor: { default: null, ":user-invalid": "var(--console-err)" },
      boxShadow: {
        default: null,
        ":user-invalid":
          "0 0 0 3px color-mix(in srgb, var(--console-err) 12%, transparent)",
      },
      "@media (max-width: 640px)": { fontSize: 16 },
    },
    date: {
      fontFamily: "var(--console-mono)",
      colorScheme: {
        default: "light",
        ":is([data-climate='instrument'] *)": "dark",
      },
    },
    // A read-only fact: a long unbroken value (an id, a URL) wraps inside
    // the properties panel instead of widening it.
    fact: { minWidth: 0, overflowWrap: "anywhere" },
    readOnly: {
      fontFamily: "var(--console-mono)",
      borderStyle: "dashed",
      backgroundColor:
        "color-mix(in srgb, var(--console-text) 3%, var(--console-card))",
      cursor: "not-allowed",
      opacity: { default: 0.78, ":disabled": 0.78 },
    },
    imageRef: {
      display: "flex",
      alignItems: "stretch",
      gap: 8,
      margin: "0 0 8px",
    },
    imageCode: {
      display: "flex",
      minWidth: 0,
      flex: 1,
      alignItems: "center",
      fontFamily: "var(--console-mono)",
      fontSize: 11,
      backgroundColor: "var(--console-card)",
      borderWidth: 1,
      borderStyle: "solid",
      borderColor: "var(--console-rule-strong)",
      padding: "3px 8px",
      borderRadius: 4,
      overflowWrap: "anywhere",
    },
    clear: {
      fontFamily: "var(--console-ui)",
      fontSize: 12,
      borderWidth: 1,
      borderStyle: "solid",
      borderColor: {
        default: "var(--console-rule-strong)",
        ":hover": "color-mix(in srgb, var(--console-accent) 40%, transparent)",
      },
      backgroundColor: "transparent",
      color: {
        default: "var(--console-text-dim)",
        ":hover": "var(--console-accent-dim)",
      },
      borderRadius: 5,
      padding: "3px 9px",
      cursor: "pointer",
    },
    upload: {
      display: "grid",
      justifyItems: "center",
      padding: "22px 16px",
      borderWidth: 1.5,
      borderStyle: "dashed",
      borderColor: {
        default: "var(--console-text-muted)",
        ":hover": "var(--console-accent)",
        ":focus-within": "var(--console-accent)",
      },
      borderRadius: 9,
      backgroundColor: {
        default: "color-mix(in srgb, var(--console-card) 75%, transparent)",
        ":hover":
          "color-mix(in srgb, var(--console-accent) 4%, var(--console-card))",
        ":focus-within":
          "color-mix(in srgb, var(--console-accent) 4%, var(--console-card))",
      },
      cursor: "pointer",
      textAlign: "center",
      transitionProperty: {
        default: "border-color, background-color",
        "@media (prefers-reduced-motion: reduce)": "none",
      },
      transitionDuration: "150ms",
      transitionTimingFunction: "ease",
    },
    glyph: {
      color: "var(--console-accent-dim)",
      font: "30px/1 var(--console-display)",
      fontVariationSettings: '"SOFT" 100',
    },
    uploadTitle: {
      marginTop: 8,
      color: "var(--console-text)",
      fontSize: 13,
      fontWeight: 500,
    },
    uploadNote: {
      marginTop: 3,
      color: "var(--console-text-muted)",
      font: "9.5px var(--console-mono)",
    },
    file: {
      position: "absolute",
      width: 1,
      height: 1,
      overflow: "hidden",
      clipPath: "inset(50%)",
    },
    // Chips keep their own height; the row never stretches them to its tallest.
    tags: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 },
    tag: {
      display: "inline-flex",
      alignItems: "center",
      gap: 5,
      minHeight: 28,
      padding: "3px 5px 3px 10px",
      borderWidth: 1,
      borderStyle: "solid",
      borderColor: "var(--console-rule-strong)",
      borderRadius: 999,
      backgroundColor: "var(--console-card)",
      color: "var(--console-text-dim)",
      fontSize: 12,
      minWidth: 0,
      overflowWrap: "anywhere",
    },
    tagButton: {
      display: "grid",
      width: 20,
      height: 20,
      minHeight: 20,
      placeItems: "center",
      borderWidth: 0,
      borderRadius: "50%",
      backgroundColor: {
        default: "transparent",
        ":hover": "var(--console-accent-soft)",
        ":focus-visible": "var(--console-accent-soft)",
      },
      color: {
        default: "var(--console-text-muted)",
        ":hover": "var(--console-accent-dim)",
        ":focus-visible": "var(--console-accent-dim)",
      },
      cursor: "pointer",
      font: "13px/1 var(--console-mono)",
      "@media (max-width: 640px)": {
        width: 44,
        height: 44,
        marginBlock: -10,
        marginInlineEnd: -10,
      },
    },
    // Keep Add under the pointer when focusing it blurs the input.
    literalInput: { width: { default: "12ch", ":focus": "12ch" } },
    listHelp: {
      color: "var(--console-text-muted)",
      fontSize: 12,
      lineHeight: 1.5,
      overflowWrap: "anywhere",
    },
    tagAdd: { paddingLeft: 9 },
    // As wide as its placeholder ("Add a topic", through its size), wider
    // while typing.
    tagInput: {
      width: "auto",
      minWidth: { default: "8ch", ":focus": "12ch" },
      // A chip's height, not a form field's, so adding sits in line with the tags.
      height: { default: 20, "@media (max-width: 640px)": 32 },
      minHeight: 0,
      paddingBlock: 0,
      paddingInline: 0,
      borderWidth: 0,
      backgroundColor: "transparent",
      color: "var(--console-text)",
      fontSize: { default: 12, "@media (max-width: 640px)": 16 },
      boxShadow: "none",
      "::placeholder": { color: "var(--console-text-muted)" },
    },
    assist: {
      display: "flex",
      alignItems: "center",
      gap: 8,
      padding: "0 0 12px",
    },
    suggestion: {
      display: "flex",
      flexWrap: "wrap",
      alignItems: "center",
      gap: 6,
      margin: "0 0 12px",
      padding: 9,
      borderWidth: 1,
      borderStyle: "solid",
      borderColor: "var(--console-rule-accent)",
      borderRadius: 7,
      backgroundColor: "var(--console-accent-soft)",
    },
    suggestionCopy: {
      flex: "1 0 100%",
      fontSize: 12,
      lineHeight: 1.45,
      color: "var(--console-text)",
    },
    suggestionTags: {
      display: "flex",
      flex: "1 0 100%",
      flexWrap: "wrap",
      gap: 5,
    },
    suggestionToken: {
      fontFamily: "var(--console-mono)",
      fontSize: 10,
      padding: "3px 6px",
      borderRadius: 4,
      backgroundColor: "var(--console-card)",
      color: "var(--console-text)",
    },
    // A nested group's fields sit indented under its label, ruled at the left.
    group: {
      paddingLeft: 12,
      borderLeftWidth: 2,
      borderLeftStyle: "solid",
      borderLeftColor: "var(--console-rule-strong)",
    },
    // One item of a list of groups.
    item: {
      marginBottom: 10,
      padding: "8px 10px",
      borderWidth: 1,
      borderStyle: "solid",
      borderColor: "var(--console-rule-strong)",
      borderRadius: 6,
    },
    itemHead: {
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center",
      gap: 8,
      fontSize: 13,
      fontWeight: 500,
      marginBottom: 4,
    },
    itemActions: { display: "inline-flex", gap: 2 },
    // The item's title opens and closes it.
    itemToggle: {
      display: "inline-flex",
      alignItems: "center",
      gap: 6,
      padding: 0,
      borderWidth: 0,
      background: "none",
      color: "var(--console-text)",
      font: "inherit",
      cursor: "pointer",
      textAlign: "left",
    },
    // A map's plain value, edited on its key's row.
    mapRow: { display: "flex", alignItems: "flex-end", gap: 6 },
    mapValue: { flexGrow: 1, minWidth: 0 },
    // A map of maps as a table, scrolled sideways inside the field when it
    // is wider than the panel.
    gridScroll: {
      maxWidth: "100%",
      overflowX: "auto",
      marginBottom: 10,
      overscrollBehaviorX: "contain",
    },
    gridTable: {
      borderCollapse: "collapse",
      fontSize: 13,
    },
    gridCorner: {
      borderBottomWidth: 1,
      borderBottomStyle: "solid",
      borderBottomColor: "var(--console-rule-strong)",
    },
    gridHead: {
      padding: "4px 6px",
      fontFamily: "var(--console-mono)",
      fontSize: 11,
      fontWeight: 500,
      color: "var(--console-text-dim)",
      textAlign: "left",
      whiteSpace: "nowrap",
      borderBottomWidth: 1,
      borderBottomStyle: "solid",
      borderBottomColor: "var(--console-rule-strong)",
    },
    gridRowHead: {
      position: "sticky",
      left: 0,
      zIndex: 1,
      backgroundColor: "var(--console-bg)",
      borderBottomColor: "var(--console-rule)",
    },
    gridHeadInner: { display: "inline-flex", alignItems: "center", gap: 2 },
    gridCell: {
      padding: 3,
      minWidth: "7rem",
      verticalAlign: "middle",
      borderBottomWidth: 1,
      borderBottomStyle: "solid",
      borderBottomColor: "var(--console-rule)",
    },
    gridControl: { width: "100%", minWidth: "6.5rem" },
    // A cell with fields: its one line, a button that opens it.
    gridCellButton: {
      display: "block",
      width: "100%",
      minWidth: "7rem",
      maxWidth: "14rem",
      minHeight: 32,
      padding: "5px 8px",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      textAlign: "left",
      font: "inherit",
      color: "var(--console-text)",
      cursor: "pointer",
      borderWidth: 1,
      borderStyle: "solid",
      borderColor: {
        default: "var(--console-rule-strong)",
        ":hover": "color-mix(in srgb, var(--console-accent) 40%, transparent)",
      },
      borderRadius: 5,
      backgroundColor: "var(--console-card)",
    },
    gridCellOpen: {
      borderColor: "var(--console-accent)",
      backgroundColor: "var(--console-accent-soft)",
    },
    gridEditor: { marginTop: 4 },
    gridAdds: { display: "flex", flexWrap: "wrap", gap: "6px 16px" },
    gridAdd: { display: "inline-flex", alignItems: "center", gap: 6 },
  });
