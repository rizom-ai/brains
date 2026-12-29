import * as stylex from "@stylexjs/stylex";
export const detailStyles: Record<
  | "root"
  | "split"
  | "master"
  | "hiddenMaster"
  | "pane"
  | "heading"
  | "back"
  | "close"
  | "compactHeading"
  | "compactBody"
  | "hostedBackWrap"
  | "body",
  stylex.StyleXStyles
> = stylex.create({
  root: {
    display: "grid",
    gridTemplateColumns: "minmax(0,1fr)",
    alignItems: "start",
    gap: 28,
    minWidth: 0,
  },
  split: {
    gridTemplateColumns: {
      default: "minmax(0,.9fr) minmax(0,1.1fr)",
      "@media (max-width: 900px)": "minmax(0,1fr)",
      "@container operator (max-width: 900px)": "minmax(0,1fr)",
    },
  },
  master: { minWidth: 0 },
  hiddenMaster: {
    minWidth: 0,
    "@media (max-width: 900px)": { display: "none" },
    "@container operator (max-width: 900px)": { display: "none" },
  },
  // On a phone the open item is a screen of its own, at the page's gutter.
  pane: {
    minWidth: 0,
    padding: { default: 24, "@media (max-width: 640px)": 0 },
    borderWidth: { default: 1, "@media (max-width: 640px)": 0 },
    borderStyle: "solid",
    borderColor: "var(--console-rule)",
    borderRadius: 5,
    backgroundColor: {
      default: "var(--console-card)",
      "@media (max-width: 640px)": "transparent",
    },
  },
  // Where the host's bar carries the way back, a phone does not repeat it.
  hostedBackWrap: {
    display: { default: "contents", "@media (max-width: 640px)": "none" },
  },
  heading: {
    margin: "0 0 20px",
    fontFamily: "var(--console-display)",
    fontSize: 24,
    fontWeight: 400,
    fontVariationSettings: '"SOFT" 70,"opsz" 40',
    lineHeight: 1.3,
    color: "var(--console-text)",
    overflowWrap: "anywhere",
    outline: "none",
    ":focus-visible": { boxShadow: "-10px 0 0 var(--console-accent)" },
  },
  back: {
    display: {
      default: "none",
      "@media (max-width: 900px)": "inline-flex",
      "@container operator (max-width: 900px)": "inline-flex",
    },
    alignItems: "center",
    minHeight: "var(--console-touch)",
    marginBottom: 12,
    padding: 0,
    borderWidth: 0,
    backgroundColor: "transparent",
    fontFamily: "var(--console-ui)",
    fontSize: 12,
    color: "var(--console-accent-text)",
    cursor: "pointer",
    ":focus-visible": {
      outlineWidth: 2,
      outlineStyle: "solid",
      outlineColor: "var(--console-accent)",
      outlineOffset: 2,
    },
  },
  // Where the list keeps its place beside it, what is open closes itself.
  close: {
    display: {
      default: "inline-flex",
      "@media (max-width: 900px)": "none",
      "@container operator (max-width: 900px)": "none",
    },
    alignItems: "center",
    float: "right",
    minHeight: 32,
    marginLeft: 16,
    padding: 0,
    borderWidth: 0,
    backgroundColor: "transparent",
    fontFamily: "var(--console-ui)",
    fontSize: 12,
    color: {
      default: "var(--console-text-muted)",
      ":hover": "var(--console-text)",
    },
    cursor: "pointer",
    ":focus-visible": {
      outlineWidth: 2,
      outlineStyle: "solid",
      outlineColor: "var(--console-accent)",
      outlineOffset: 2,
    },
  },
  compactHeading: {
    fontSize: 22,
    lineHeight: 1.2,
    fontWeight: 560,
    marginBottom: 8,
  },
  compactBody: { gap: 12 },
  body: { display: "grid", gap: 20, minWidth: 0 },
});
