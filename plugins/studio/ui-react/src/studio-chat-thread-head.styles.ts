import * as stylex from "@stylexjs/stylex";

/** The open conversation's head: its title, the entry it is about, its tools, and the context panel. */
export const chatThreadHeadStyles: Record<
  | "toolbar"
  | "toolbarButton"
  | "details"
  | "compactBack"
  | "about"
  | "openEntry"
  | "phoneCommands"
  | "keyboardTitle"
  | "threadHead"
  | "title"
  | "subject"
  | "headCopy"
  | "actions"
  | "context"
  | "contextBody"
  | "contextItem",
  stylex.StyleXStyles
> = stylex.create({
  toolbar: { display: "flex", alignItems: "center", gap: 2, flexShrink: 0 },
  toolbarButton: {
    minHeight: 44,
    minWidth: 44,
    padding: "8px 10px",
    fontSize: 12,
  },
  details: { display: "grid", gap: 16, minWidth: 0 },
  compactBack: {
    display: {
      default: "none",
      "@media (min-width: 641px) and (max-height: 520px)": "inline-flex",
    },
    minHeight: 44,
    minWidth: 44,
  },
  // Wrap the entry link below the title and audience before either is
  // squeezed away. The action buttons keep their own column.
  subject: {
    display: "flex",
    flex: 1,
    minWidth: 0,
    flexWrap: "wrap",
    alignItems: "center",
    gap: "2px 8px",
  },
  about: {
    minWidth: 0,
    maxWidth: "100%",
    textDecoration: { default: "none", ":hover": "underline" },
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    paddingBlock: 3,
    paddingInline: 10,
    borderRadius: 999,
    fontFamily: "var(--console-ui)",
    fontSize: 12,
    color: "var(--console-accent-text)",
    backgroundColor: "var(--console-accent-soft)",
    display: { default: "inline-block", "@media (max-width: 640px)": "none" },
  },
  openEntry: {
    display: "inline-flex",
    alignItems: "center",
    minHeight: 44,
    paddingInline: 10,
    overflowWrap: "anywhere",
    fontFamily: "var(--console-ui)",
    fontSize: 14,
    color: {
      default: "var(--console-accent-text)",
      ":hover": "var(--console-text)",
    },
    textDecoration: "none",
  },
  phoneCommands: {
    display: { default: "none", "@media (max-width: 640px)": "flex" },
    flexWrap: "wrap",
    alignItems: "center",
    gap: 4,
  },
  keyboardTitle: {
    display: "none",
    "@media (max-height: 520px)": {
      ":is([data-chat-keyboard] *)": { display: "block" },
    },
  },
  threadHead: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    minWidth: 0,
    flexShrink: 0,
    minHeight: {
      default: 54,
      "@media (max-height: 520px)": 46,
    },
    padding: {
      default: "4px 24px",
      "@media (max-width: 640px)": "4px 10px",
      "@media (max-height: 520px)": "0 10px",
    },
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: "var(--console-rule)",
    marginBottom: 0,
  },
  title: {
    margin: 0,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    minWidth: 0,
    fontFamily: "var(--console-ui)",
    fontSize: 15,
    fontWeight: 600,
    lineHeight: 1.5,
    color: "var(--console-text)",
  },
  headCopy: { minWidth: 0, flex: "1 1 170px" },
  actions: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 },
  context: {
    minWidth: 0,
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: "var(--console-rule)",
  },
  contextBody: {
    display: "grid",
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
    gap: 16,
    maxHeight: "min(480px, 60dvh)",
    overflowY: "auto",
    paddingBottom: 16,
    paddingInline: 4,
    minWidth: 0,
  },
  contextItem: {
    display: "grid",
    gap: 6,
    minWidth: 0,
    padding: "10px 0",
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: "var(--console-rule)",
    fontFamily: "var(--console-ui)",
    fontSize: 12,
    lineHeight: 1.6,
  },
});
