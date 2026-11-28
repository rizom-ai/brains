import * as stylex from "@stylexjs/stylex";

/** The width the page renders at before it is scaled into its frame. */
export const WEBPAGE_RENDER_WIDTH = 1280;
/** The page's height at that width: a desktop screen. */
export const WEBPAGE_RENDER_HEIGHT = 800;

export const webpageStyles: Record<
  "frame" | "bar" | "caption" | "tag" | "viewport" | "page",
  stylex.StyleXStyles
> = stylex.create({
  frame: {
    margin: 0,
    overflow: "hidden",
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "var(--console-rule)",
    borderRadius: 12,
    backgroundColor: "var(--console-card)",
  },
  bar: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    paddingBlock: 8,
    paddingInline: 12,
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: "var(--console-rule)",
  },
  caption: {
    minWidth: 0,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    fontFamily: "var(--console-mono)",
    fontSize: 12,
    color: "var(--console-text)",
  },
  tag: {
    marginInlineStart: "auto",
    paddingBlock: 1,
    paddingInline: 9,
    borderRadius: 999,
    fontFamily: "var(--console-ui)",
    fontSize: 12,
    color: "var(--console-accent-text)",
    backgroundColor: "var(--console-accent-soft)",
  },
  viewport: {
    position: "relative",
    overflow: "hidden",
    aspectRatio: `${WEBPAGE_RENDER_WIDTH} / ${WEBPAGE_RENDER_HEIGHT}`,
    backgroundColor: "var(--console-frame)",
  },
  page: {
    position: "absolute",
    top: 0,
    left: 0,
    width: WEBPAGE_RENDER_WIDTH,
    height: WEBPAGE_RENDER_HEIGHT,
    borderWidth: 0,
    transformOrigin: "0 0",
    // A picture of the page: browsing happens where its link opens it.
    pointerEvents: "none",
  },
});
