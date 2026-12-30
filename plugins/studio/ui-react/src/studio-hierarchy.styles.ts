import * as stylex from "@stylexjs/stylex";

export const hierarchyStyles: Record<
  | "trail"
  | "crumb"
  | "link"
  | "group"
  | "label"
  | "folder"
  | "folderTitle"
  | "count"
  | "destination"
  | "segment"
  | "input"
  | "saveAs"
  | "value"
  | "error"
  | "context"
  | "destinationFrame"
  | "creationBody"
  | "plain",
  stylex.StyleXStyles
> = stylex.create({
  trail: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    padding: "16px 0",
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: "var(--console-rule-strong)",
    color: "var(--console-text-muted)",
    fontFamily: "var(--console-mono)",
    fontSize: 11,
    minWidth: 0,
    overflowX: "auto",
    whiteSpace: "nowrap",
    "@media (max-width: 640px)": { gap: 6, padding: "12px 0" },
  },
  crumb: {
    flexShrink: 0,
    "@media (max-width: 640px)": {
      padding: "7px 9px",
      borderWidth: 1,
      borderStyle: "solid",
      borderColor: "var(--console-rule-strong)",
      borderRadius: 4,
    },
  },
  link: {
    color: "inherit",
    textDecoration: "none",
    ":hover": { color: "var(--console-text)" },
  },
  group: { marginTop: 20, marginBottom: 20 },
  label: {
    display: "flex",
    justifyContent: "space-between",
    gap: 12,
    fontFamily: "var(--console-mono)",
    fontSize: 10,
    color: "var(--console-text-muted)",
    padding: "0 4px 8px",
  },
  folder: {
    gridTemplateColumns: "36px minmax(0, 1fr) auto",
    textDecoration: "none",
    color: "var(--console-text)",
    "@media (max-width: 640px)": {
      gridTemplateColumns: "20px minmax(0, 1fr) auto",
    },
  },
  folderTitle: {
    fontFamily: "var(--console-ui)",
    fontSize: 15,
    fontWeight: 500,
    minWidth: 0,
    overflowWrap: "anywhere",
  },
  count: {
    display: "inline-flex",
    gap: 12,
    fontFamily: "var(--console-mono)",
    fontSize: 10,
    color: "var(--console-text-muted)",
    whiteSpace: "nowrap",
  },
  creationBody: {
    gridColumn: "1 / -1",
    gridRow: "2",
    display: "grid",
    gridTemplateColumns: "subgrid",
    // File destination, then writing. The save bar has its own row outside.
    gridTemplateRows: "auto minmax(240px, 1fr)",
    minWidth: 0,
    minHeight: 0,
    overflowY: "auto",
  },
  plain: { display: "contents" },
  destinationFrame: {
    gridColumn: "1 / -1",
    gridRow: "1",
    "@media (min-width: 641px) and (max-height: 520px)": {
      paddingTop: 0,
      paddingInline: 16,
    },
  },
  destination: {
    padding: "22px 0",
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: "var(--console-rule-strong)",
    marginBottom: 20,
    "@media (max-width: 380px)": { padding: "8px 0", marginBottom: 0 },
    "@media (max-height: 520px)": { padding: "8px 0", marginBottom: 0 },
  },
  segment: {
    display: "grid",
    gap: 8,
    fontFamily: "var(--console-ui)",
    fontSize: 13,
    maxWidth: 480,
    // In landscape leave room for the first line below the file name.
    "@media (min-width: 641px) and (max-height: 520px)": {
      maxWidth: "none",
      gridTemplateColumns: "auto minmax(0, 1fr) minmax(0, 1.4fr)",
      alignItems: "center",
    },
  },
  input: {
    boxSizing: "border-box",
    width: "100%",
    padding: "10px 12px",
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "var(--console-rule-strong)",
    borderRadius: 4,
    backgroundColor: "var(--console-card)",
    color: "var(--console-text)",
    fontFamily: "var(--console-mono)",
    fontSize: 13,
  },
  saveAs: {
    margin: "12px 0 0",
    fontFamily: "var(--console-ui)",
    fontSize: 12,
    color: "var(--console-text-muted)",
  },
  value: {
    color: "var(--console-text)",
    fontFamily: "var(--console-mono)",
    overflowWrap: "anywhere",
    whiteSpace: "pre-wrap",
  },
  error: {
    color: "var(--console-text)",
    fontFamily: "var(--console-ui)",
    fontSize: 12,
  },
  context: {
    display: "block",
    fontFamily: "var(--console-mono)",
    fontSize: 10,
    color: "var(--console-text-muted)",
    marginTop: 4,
  },
});
