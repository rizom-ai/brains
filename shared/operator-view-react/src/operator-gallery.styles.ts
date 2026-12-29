import * as stylex from "@stylexjs/stylex";

export const galleryStyles: Record<
  "grid" | "card" | "picture" | "image" | "copy" | "title" | "meta" | "actions",
  stylex.StyleXStyles
> = stylex.create({
  // As many cards across as fit at a picture's width; one on a phone.
  grid: {
    listStyle: "none",
    margin: 0,
    padding: 0,
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
    gap: 20,
    minWidth: 0,
    maxWidth: 1040,
  },
  card: {
    display: "flex",
    flexDirection: "column",
    minWidth: 0,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "var(--console-rule)",
    borderRadius: 10,
    overflow: "hidden",
    backgroundColor: "var(--console-card)",
  },
  // A cut-out has no ground of its own: it sits on a soft one, whole.
  picture: {
    display: "grid",
    placeItems: "center",
    aspectRatio: "4 / 3",
    padding: 12,
    overflow: "hidden",
    backgroundColor: "var(--console-card-soft)",
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: "var(--console-rule)",
  },
  // A tall piece and a wide strip both fit the same frame, whole.
  image: {
    display: "block",
    width: "100%",
    height: "100%",
    minHeight: 0,
    objectFit: "contain",
  },
  copy: {
    display: "grid",
    gap: 6,
    padding: "12px 14px 0",
    minWidth: 0,
  },
  title: {
    margin: 0,
    fontFamily: "var(--console-ui)",
    fontSize: 14,
    lineHeight: 1.4,
    color: "var(--console-text)",
    overflowWrap: "anywhere",
  },
  meta: {
    fontFamily: "var(--console-ui)",
    fontSize: 12,
    color: "var(--console-text-muted)",
  },
  actions: {
    marginTop: "auto",
    padding: "10px 14px 14px",
  },
});
