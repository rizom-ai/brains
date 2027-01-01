import * as stylex from "@stylexjs/stylex";
export const libraryStyles: Record<
  | "frame"
  | "readable"
  | "boot"
  | "listing"
  | "row"
  | "index"
  | "title"
  | "phoneEntry"
  | "phoneTime"
  | "phoneExcerpt"
  | "byline"
  | "phoneStatus"
  | "published"
  | "excerpt"
  | "members"
  | "covered"
  | "cover"
  | "coverImage"
  | "coverPending"
  | "compact"
  | "inlineStatus"
  | "updated"
  | "empty"
  | "pagination"
  | "pager"
  | "range"
  | "recordLink",
  stylex.StyleXStyles
> = stylex.create({
  // An entry row that is a link keeps the measure it had as a button.
  recordLink: {
    color: "inherit",
    textDecoration: "none",
    lineHeight: "normal",
  },
  readable: {
    color: "var(--console-text)",
    "--console-text-muted":
      "color-mix(in srgb, var(--color-text-light) 70%, var(--color-text))",
  },
  frame: {
    // Small secondary labels must remain readable in both Studio climates.
    "--console-text-muted":
      "color-mix(in srgb, var(--color-text-light) 70%, var(--color-text))",
    display: "flex",
    flexDirection: "column",
    // A phone scrolls a reading screen as the page: the frame grows with what
    // it holds, so the sticky top bar has room to stay. The editor keeps its
    // screen-high frame, its bars fixed around panes that scroll.
    flex: {
      default: 1,
      "@media (max-width: 640px)": {
        default: "0 0 auto",
        ":is([data-view=editor])": 1,
      },
    },
    minHeight: {
      default: 0,
      "@media (max-width: 640px)": {
        default: "100dvh",
        ":is([data-view=editor])": 0,
      },
    },
    backgroundColor: "var(--console-frame)",
  },
  boot: { padding: 48 },
  listing: {
    width: "auto",
    margin: 0,
    paddingBottom: 34,
    // Keep the last row inside the page's own scrollport.
    "@media (min-width: 641px)": { overflowY: "auto" },
    "@media (max-width: 640px)": {
      minWidth: 0,
      overflow: "visible",
      paddingTop: 12,
      paddingBottom: "calc(28px + env(safe-area-inset-bottom))",
    },
  },
  row: {
    display: "grid",
    gap: 18,
    alignItems: "baseline",
    width: "100%",
    padding: "15px 4px 14px",
    borderTopWidth: 0,
    borderRightWidth: 0,
    borderLeftWidth: 0,
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: "var(--console-rule-strong)",
    backgroundColor: {
      default: "transparent",
      ":hover": "var(--console-card)",
    },
    textAlign: "left",
    cursor: "pointer",
    transitionProperty: {
      default: "background-color",
      "@media (prefers-reduced-motion: reduce)": "none",
    },
    transitionDuration: ".12s",
    transitionTimingFunction: "ease",
    fontFamily: "var(--console-ui)",
    minHeight: 0,
    "@media (max-width: 640px)": {
      gap: "4px 10px",
      minHeight: 64,
      padding: "14px 2px",
    },
  },
  phoneTime: { fontSize: 13 },
  phoneExcerpt: {
    WebkitLineClamp: { default: 2, "@media (max-height: 520px)": 1 },
  },
  phoneEntry: {
    minWidth: 0,
    "@media (max-width: 640px)": {
      gridTemplateColumns: "minmax(0, 1fr) auto",
      gap: 0,
      alignItems: "center",
      minHeight: 44,
      padding: "11px 0 12px",
      borderBottomColor: "var(--console-rule)",
    },
    "@media (max-height: 520px)": { padding: "7px 0" },
  },
  index: {
    fontFamily: "var(--console-mono)",
    fontSize: 11,
    color: "var(--console-text-muted)",
  },
  title: {
    minWidth: 0,
    overflowWrap: "anywhere",
    fontFamily: "var(--console-display)",
    fontVariationSettings: '"SOFT" 50, "opsz" 30',
    fontWeight: 520,
    fontSize: 17.5,
    letterSpacing: "-.005em",
    color: {
      default: "var(--console-text)",
      ":is([data-studio-record]:hover *)": "var(--console-accent-text)",
    },
    "@media (max-width: 640px)": {
      fontSize: 17,
      lineHeight: 1.24,
      fontWeight: 620,
      letterSpacing: "-.014em",
    },
  },
  byline: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "baseline",
    gap: "2px 7px",
    marginTop: 5,
    fontFamily: "var(--console-ui)",
    fontSize: 13,
    fontWeight: 430,
    lineHeight: 1.2,
    letterSpacing: 0,
    color: "var(--console-text-dim)",
  },
  phoneStatus: {
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    marginTop: 0,
    marginLeft: 0,
    fontSize: 13,
    color: "var(--console-text-dim)",
  },
  published: {
    "::before": {
      content: '""',
      width: 6,
      height: 6,
      borderRadius: "50%",
      backgroundColor: "var(--console-ok)",
    },
  },
  // Wide listings reserve a leading slot. On phones a cover trails the
  // title only when present, so rows without one use the full width.
  covered: {
    gridTemplateColumns: "36px 64px minmax(0, 1fr) auto",
    "@media (max-width: 640px)": {
      gridTemplateColumns: "minmax(0, 1fr) auto",
    },
  },
  cover: {
    display: "block",
    alignSelf: "start",
    width: {
      default: "100%",
      "@media (max-width: 640px)": 60,
      "@media (max-width: 380px)": 48,
    },
    height: {
      default: "auto",
      "@media (max-width: 640px)": 48,
      "@media (max-width: 380px)": 40,
    },
    marginInlineStart: {
      default: 0,
      "@media (max-width: 640px)": 14,
      "@media (max-width: 380px)": 8,
    },
    aspectRatio: "4 / 3",
    overflow: "hidden",
    borderRadius: 4,
    "@media (max-width: 640px)": {
      order: 1,
      alignSelf: "center",
      borderRadius: 7,
    },
  },
  // One line per entry, for scanning a long list.
  compact: {
    padding: "8px 4px 7px",
    "@media (max-width: 640px)": { minHeight: 44, padding: "7px 0" },
  },
  // A compact row states its status beside the title, not under it.
  inlineStatus: { display: "inline", marginTop: 0, marginLeft: 10 },
  // How many entries a collection holds, in words as written: "3 field notes".
  members: {
    display: "block",
    marginTop: 4,
    fontFamily: "var(--console-ui)",
    fontSize: 11,
    fontWeight: 400,
    color: "var(--console-text-muted)",
    letterSpacing: 0,
  },
  // Where a cover is still arriving; a row without one shows nothing.
  coverPending: {
    display: "block",
    width: "100%",
    height: "100%",
    backgroundColor: "var(--console-card)",
  },
  coverImage: {
    display: "block",
    width: "100%",
    height: "100%",
    objectFit: "cover",
  },
  // What the entry is about, under its title: two lines at most.
  excerpt: {
    display: "-webkit-box",
    WebkitLineClamp: 2,
    WebkitBoxOrient: "vertical",
    overflow: "hidden",
    marginTop: 4,
    fontFamily: "var(--console-ui)",
    fontSize: 13.5,
    fontWeight: 400,
    lineHeight: 1.45,
    "@media (max-width: 640px)": {
      fontSize: 15,
      lineHeight: 1.3,
      marginTop: 3,
      color: "var(--console-text-dim)",
    },
    letterSpacing: 0,
    color: "var(--console-text-muted)",
  },
  updated: {
    justifySelf: "auto",
    color: "var(--console-text-dim)",
    fontFamily: "var(--console-ui)",
    fontSize: 12.5,
    letterSpacing: 0,
    "@media (max-width: 640px)": {
      gridColumn: "-2 / -1",
      gridRow: "2",
      justifySelf: "start",
      alignSelf: "baseline",
      fontFamily: "var(--console-mono)",
      fontSize: 9,
    },
  },
  empty: { padding: "22px 4px" },
  pagination: {
    display: "flex",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 14,
    padding: "14px 4px 0",
    color: "var(--console-text-muted)",
    fontFamily: "var(--console-mono)",
    fontSize: 11,
    "@media (max-width: 640px)": {
      justifyContent: "space-between",
      gap: 8,
      paddingTop: 12,
    },
  },
  pager: { display: "inline-flex", gap: 6 },
  range: { whiteSpace: "nowrap" },
});
