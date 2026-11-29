import * as stylex from "@stylexjs/stylex";

export const collectionMemberStyles: Record<
  "section" | "head" | "count",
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
