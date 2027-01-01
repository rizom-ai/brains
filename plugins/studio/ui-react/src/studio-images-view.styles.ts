import * as stylex from "@stylexjs/stylex";

export const imagesViewStyles: Record<
  | "page"
  | "layout"
  | "grid"
  | "card"
  | "cardPicked"
  | "thumb"
  | "thumbImage"
  | "pending"
  | "title"
  | "missing"
  | "details"
  | "uploadRow"
  | "upload"
  | "file"
  | "panelHead",
  stylex.StyleXStyles
> = stylex.create({
  page: { minWidth: 0 },
  // The open image's name heads its details at every width.
  panelHead: {
    display: "flex",
    position: { default: "static", "@media (max-width: 640px)": "sticky" },
  },
  // The grid, and beside it the image being described.
  layout: {
    display: "grid",
    gridTemplateColumns: {
      default: "minmax(0, 1fr)",
      ":has(> [data-studio-media-panel])":
        "minmax(0, 1fr) clamp(300px, 26vw, 360px)",
      "@media (max-width: 900px)": "minmax(0, 1fr)",
    },
    gap: 28,
    alignItems: "start",
    marginTop: 22,
  },
  grid: {
    display: "grid",
    // Columns no wider than a thumbnail needs, and no empty ones: a few
    // images leave no gap of unused columns before the details.
    gridTemplateColumns: {
      default: "repeat(auto-fit, minmax(150px, 220px))",
      "@media (min-width: 641px) and (max-width: 900px)":
        "repeat(auto-fill, minmax(160px, 1fr))",
      "@media (max-width: 640px)":
        "repeat(auto-fill, minmax(min(128px, 100%), 1fr))",
    },
    gap: { default: 18, "@media (max-width: 640px)": 12 },
    margin: 0,
    padding: 0,
    listStyle: "none",
  },
  card: {
    display: "grid",
    gap: 8,
    width: "100%",
    // Room inside for the ring that marks the open image, so it never
    // crosses the title.
    padding: 6,
    borderWidth: 0,
    backgroundColor: "transparent",
    color: "inherit",
    font: "inherit",
    textAlign: "left",
    cursor: "pointer",
    ":hover": { backgroundColor: "var(--console-card-soft)" },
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
    outlineOffset: 2,
    borderRadius: 6,
  },
  // The chosen image is ringed inside, the size of its neighbours.
  cardPicked: {
    outlineWidth: 2,
    outlineStyle: "solid",
    outlineColor: "var(--console-accent)",
    outlineOffset: -2,
  },
  thumb: {
    display: "block",
    width: "100%",
    aspectRatio: "4 / 3",
    overflow: "hidden",
    borderRadius: 6,
  },
  thumbImage: {
    display: "block",
    width: "100%",
    height: "100%",
    objectFit: "cover",
  },
  pending: {
    display: "block",
    width: "100%",
    height: "100%",
    backgroundColor: "var(--console-card)",
  },
  title: {
    minWidth: 0,
    overflowWrap: "anywhere",
    fontFamily: "var(--console-ui)",
    fontSize: 13.5,
    color: "var(--console-text)",
  },
  missing: {
    display: "block",
    marginTop: 2,
    fontSize: 11.5,
    color: "var(--console-warn)",
  },
  uploadRow: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 14,
    marginTop: 18,
  },
  // A label that looks like a button; the file input inside it is hidden.
  upload: {
    position: "relative",
    display: "inline-flex",
    alignItems: "center",
    minHeight: { default: 38, "@media (max-width: 640px)": 44 },
    paddingInline: 14,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "var(--console-rule-strong)",
    borderRadius: 7,
    backgroundColor: "var(--console-card)",
    color: "var(--console-text)",
    fontSize: 13,
    fontWeight: 600,
    cursor: "pointer",
    outlineWidth: {
      default: null,
      ":has(:focus-visible)": 2,
    },
    outlineStyle: {
      default: null,
      ":has(:focus-visible)": "solid",
    },
    outlineColor: {
      default: null,
      ":has(:focus-visible)": "var(--console-accent)",
    },
    outlineOffset: 2,
  },
  file: {
    position: "absolute",
    inset: 0,
    opacity: 0,
    cursor: "pointer",
  },
  // Beside the grid on a desk; on a phone, a sheet pulled up over it.
  details: {
    position: {
      default: "sticky",
      "@media (max-width: 900px)": "static",
      "@media (max-width: 640px)": "fixed",
    },
    top: { default: 18, "@media (max-width: 640px)": "auto" },
    left: { default: null, "@media (max-width: 640px)": 0 },
    right: { default: null, "@media (max-width: 640px)": 0 },
    bottom: { default: null, "@media (max-width: 640px)": 0 },
    zIndex: { default: null, "@media (max-width: 640px)": 60 },
    maxHeight: { default: null, "@media (max-width: 640px)": "85dvh" },
    overflowY: { default: null, "@media (max-width: 640px)": "auto" },
    overscrollBehavior: {
      default: null,
      "@media (max-width: 640px)": "contain",
    },
    paddingInline: { default: null, "@media (max-width: 640px)": 16 },
    paddingBottom: {
      default: null,
      "@media (max-width: 640px)": "calc(24px + env(safe-area-inset-bottom))",
    },
    borderTopLeftRadius: { default: null, "@media (max-width: 640px)": 16 },
    borderTopRightRadius: { default: null, "@media (max-width: 640px)": 16 },
    backgroundColor: {
      default: null,
      "@media (max-width: 640px)": "var(--console-card)",
    },
    boxShadow: {
      default: null,
      "@media (max-width: 640px)":
        "0 0 0 100vmax color-mix(in srgb, var(--console-text) 32%, transparent)",
    },
    minWidth: 0,
  },
});
