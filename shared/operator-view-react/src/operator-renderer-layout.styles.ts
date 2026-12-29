import * as stylex from "@stylexjs/stylex";
export const rendererLayoutStyles: Record<
  | "head"
  | "copy"
  | "title"
  | "kicker"
  | "description"
  | "standing"
  | "status"
  | "statusDetail"
  | "control"
  | "message"
  | "error"
  | "empty"
  | "cellEmpty"
  | "links"
  | "cell"
  | "dropAllowed"
  | "matrixFrame"
  | "cellFilters"
  | "cellFilter"
  | "filterCount"
  | "cellCount"
  | "cellMore"
  | "compactCaption"
  | "compactMatrix"
  | "compactCell"
  | "matrix",
  stylex.StyleXStyles
> & {
  caption: stylex.StyleXStyles<Record<string, string | number | null>>;
} = stylex.create({
  head: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: "18px 28px",
    paddingBottom: 16,
    borderBottomWidth: 2,
    borderBottomStyle: "solid",
    borderBottomColor: "var(--console-text)",
    minWidth: 0,
  },
  copy: { maxWidth: "46ch", minWidth: 0 },
  title: {
    margin: 0,
    color: "var(--console-text)",
    fontFamily: "var(--console-display)",
    fontSize: { default: 34, "@media (max-width: 900px)": 27 },
    fontVariationSettings: '"SOFT" 70, "opsz" 60',
    fontWeight: 580,
    letterSpacing: "-.01em",
    lineHeight: 1.05,
    overflowWrap: "anywhere",
  },
  kicker: {
    display: "block",
    marginBottom: 6,
    color: "var(--console-accent-text)",
    fontFamily: "var(--console-mono)",
    fontSize: 9,
    letterSpacing: ".18em",
    textTransform: "uppercase",
    overflowWrap: "anywhere",
  },
  description: {
    marginTop: 7,
    color: "var(--console-text-dim)",
    fontSize: 13,
    lineHeight: 1.5,
    overflowWrap: "anywhere",
  },
  standing: {
    display: "grid",
    justifyItems: "end",
    gap: 12,
    minWidth: 0,
    maxWidth: "100%",
  },
  status: {
    display: "grid",
    justifyItems: "end",
    gap: 3,
    color: {
      default: "var(--console-text)",
      ':is([data-tone="good"])': "var(--console-ok)",
      ':is([data-tone="warn"])': "var(--console-warn)",
      ':is([data-tone="error"])': "var(--console-err)",
    },
    fontSize: 12.5,
    fontWeight: 550,
    overflowWrap: "anywhere",
  },
  statusDetail: {
    color: "var(--console-text-muted)",
    fontFamily: "var(--console-mono)",
    fontSize: 9.5,
    fontWeight: 400,
    overflowWrap: "anywhere",
  },
  control: {
    display: "inline-grid",
    alignItems: "start",
    gap: 8,
    minWidth: 0,
    maxWidth: "100%",
  },
  message: {
    color: "var(--console-text-muted)",
    fontFamily: "var(--console-mono)",
    fontSize: 10,
    overflowWrap: "anywhere",
  },
  error: { color: "var(--console-err)" },
  empty: {
    margin: 0,
    padding: "18px 0",
    color: "var(--console-text-muted)",
    fontSize: 12.5,
    overflowWrap: "anywhere",
  },
  // An empty column says so close under its heading.
  cellEmpty: { padding: "4px 0 2px" },
  links: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: {
      default: 7,
      ":is([data-operator-blocks] > [data-block=links] *)": 18,
      ":is([data-operator-detail-pane] *)": 16,
    },
    fontSize: {
      default: null,
      ":is([data-operator-blocks] > [data-block=links] *)": 12.5,
    },
    minWidth: 0,
  },
  // The matrix lays out by its own width in any host: columns hold their
  // count while each keeps room for a card, then pair up, then stack.
  matrixFrame: {
    containerName: "operator-matrix",
    containerType: "inline-size",
    minWidth: 0,
  },
  matrix: {
    display: "grid",
    gap: 18,
    minWidth: 0,
    gridTemplateColumns: {
      default: "minmax(0, 1fr)",
      ':is([data-columns="2"])': "repeat(2, minmax(0, 1fr))",
      ':is([data-columns="3"])': "repeat(3, minmax(0, 1fr))",
      ':is([data-columns="4"])': "repeat(4, minmax(0, 1fr))",
      "@container operator-matrix (min-width: 481px) and (max-width: 900px)": {
        default: "minmax(0, 1fr)",
        ':is([data-columns="2"], [data-columns="3"], [data-columns="4"])':
          "repeat(2, minmax(0, 1fr))",
      },
      "@container operator-matrix (max-width: 480px)": {
        default: "minmax(0, 1fr)",
        ':is([data-columns="2"], [data-columns="3"], [data-columns="4"])':
          "minmax(0, 1fr)",
      },
    },
  },
  cell: {
    containerName: "operator-cell",
    containerType: "inline-size",
    minWidth: 0,
    padding: "14px 16px 16px",
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "var(--console-rule-strong)",
    // A column draws its edge alike all round; one with a tone marks it.
    borderTopWidth: {
      default: 1,
      ':is([data-tone="good"], [data-tone="warn"], [data-tone="error"])': 2,
    },
    borderTopColor: {
      default: "var(--console-rule-strong)",
      ':is([data-tone="good"])': "var(--console-ok)",
      ':is([data-tone="warn"])': "var(--console-warn)",
      ':is([data-tone="error"])': "var(--console-err)",
    },
    borderRadius: 8,
    backgroundColor: "var(--console-card)",
  },
  cellFilters: {
    display: "flex",
    overflowX: "auto",
    gap: 2,
    padding: 4,
    margin: "-4px -4px 6px",
    scrollbarWidth: "thin",
  },
  cellFilter: {
    display: "grid",
    justifyItems: "center",
    alignContent: "center",
    gap: 2,
    flex: "1 0 auto",
    minHeight: { default: 48, "@media (max-height: 520px)": 44 },
    minWidth: 44,
    padding: "4px 6px",
    borderWidth: 0,
    borderRadius: 9,
    fontFamily: "var(--console-ui)",
    fontSize: 13,
    fontWeight: 600,
    lineHeight: 1.2,
    cursor: "pointer",
    color: {
      default: "var(--console-text-muted)",
      ':is([aria-pressed="true"])': "var(--console-accent-text)",
    },
    backgroundColor: {
      default: "transparent",
      ':is([aria-pressed="true"])': "var(--console-accent-soft)",
    },
    ":focus-visible": {
      outlineWidth: 2,
      outlineStyle: "solid",
      outlineColor: "var(--console-accent)",
      outlineOffset: 2,
    },
  },
  filterCount: {
    fontFamily: "var(--console-mono)",
    fontSize: 12,
    fontWeight: 500,
  },
  cellCount: { fontWeight: 400, letterSpacing: 0 },
  cellMore: { margin: "11px 0 0" },
  compactMatrix: { gap: 12 },
  compactCell: { padding: "10px 10px 4px" },
  compactCaption: { marginBottom: 0, fontSize: 14, fontWeight: 600 },
  /** A cell the dragged card can move to. */
  dropAllowed: {
    borderStyle: "dashed",
    borderColor: "var(--console-accent)",
    backgroundColor: "var(--console-accent-soft)",
  },
  caption: {
    margin: "0 0 11px",
    color: "var(--console-text-muted)",
    fontFamily: "var(--operator-section-family, var(--console-mono))",
    fontSize: "var(--operator-section-size, 9.5px)",
    fontWeight: "var(--operator-section-weight, 500)",
    letterSpacing: "var(--operator-section-spacing, .16em)",
    textTransform: "var(--operator-section-transform, uppercase)",
    overflowWrap: "anywhere",
  },
});
