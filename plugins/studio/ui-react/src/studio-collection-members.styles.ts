import * as stylex from "@stylexjs/stylex";

export const collectionMemberStyles: Record<
  | "section"
  | "head"
  | "count"
  | "summary"
  | "stack"
  | "row"
  | "choice"
  | "link"
  | "title"
  | "instructions",
  stylex.StyleXStyles
> = stylex.create({
  // Below the document, apart from it, like the rest of a collection's page.
  // Inset like the document above it, so the heading lines up with the body.
  section: {
    marginTop: 40,
    paddingTop: 20,
    paddingInline: { default: 26, "@media (max-width: 640px)": 16 },
    borderTopWidth: 1,
    borderTopStyle: "solid",
    borderTopColor: "var(--console-rule)",
  },
  link: {
    color: "var(--console-accent-text)",
    display: "inline-flex",
    alignItems: "center",
    minHeight: 44,
    textUnderlineOffset: 3,
    textDecorationLine: { default: "none", ":hover": "underline" },
  },
  title: { fontSize: 20, lineHeight: 1.2, letterSpacing: "-0.025em" },
  instructions: { whiteSpace: "pre-wrap" },
  summary: {
    cursor: "pointer",
    fontFamily: "var(--console-ui)",
    fontSize: 16,
    fontWeight: 600,
    paddingBlock: 12,
  },
  stack: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    gap: 12,
    overflowWrap: "anywhere",
    fontFamily: "var(--console-ui)",
    fontSize: 14,
  },
  row: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    borderBottomColor: "var(--console-rule)",
    borderBottomStyle: "solid",
    borderBottomWidth: 1,
    paddingBlock: 6,
  },
  choice: {
    display: "flex",
    gap: 10,
    alignItems: "center",
    minHeight: 44,
    cursor: "pointer",
    overflowWrap: "anywhere",
  },
  head: {
    display: "flex",
    alignItems: "baseline",
    gap: 12,
    marginBottom: 8,
  },
  count: {
    fontFamily: "var(--console-ui)",
    fontSize: 13,
    color: "var(--console-text-muted)",
  },
});
