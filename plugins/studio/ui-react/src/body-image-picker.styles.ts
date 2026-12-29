import * as stylex from "@stylexjs/stylex";

type PickerStyle =
  | "grid"
  | "cell"
  | "thumb"
  | "thumbImage"
  | "actions"
  | "action"
  | "file"
  | "phoneOnly"
  | "note";

const PHONE = "@media (max-width: 640px)";

/** The image picker: recent images as thumbnails, then upload and camera. */
export const pickerStyles: Record<PickerStyle, stylex.StyleXStyles> =
  stylex.create({
    grid: {
      display: "grid",
      gridTemplateColumns: {
        default: "repeat(4, minmax(0, 1fr))",
        [PHONE]: "repeat(3, minmax(0, 1fr))",
      },
      gap: 8,
      margin: "12px 0 4px",
      padding: 0,
      listStyle: "none",
    },
    cell: { minWidth: 0 },
    thumb: {
      display: "block",
      width: "100%",
      aspectRatio: "4 / 3",
      padding: 0,
      overflow: "hidden",
      borderWidth: 0,
      borderRadius: 8,
      backgroundColor: "var(--console-rule)",
      cursor: "pointer",
      outlineWidth: { default: null, ":focus-visible": 2 },
      outlineStyle: { default: null, ":focus-visible": "solid" },
      outlineColor: {
        default: null,
        ":focus-visible": "var(--console-accent)",
      },
      outlineOffset: { default: null, ":focus-visible": "2px" },
      boxShadow: {
        default: "none",
        ":hover": "0 0 0 2px var(--console-accent)",
      },
    },
    thumbImage: {
      display: "block",
      width: "100%",
      height: "100%",
      objectFit: "cover",
    },
    actions: { display: "grid", gap: 4, marginTop: 8 },
    action: {
      position: "relative",
      display: "flex",
      alignItems: "center",
      minHeight: 44,
      paddingInline: 10,
      borderRadius: 8,
      color: "var(--console-text)",
      cursor: "pointer",
      fontFamily: "var(--console-ui)",
      fontSize: 14,
      fontWeight: 500,
      backgroundColor: {
        default: "transparent",
        ":hover": "var(--console-rule)",
        ":focus-within": "var(--console-rule)",
      },
    },
    // The input covers its label: pressing anywhere on it opens the chooser.
    file: {
      position: "absolute",
      inset: 0,
      width: "100%",
      height: "100%",
      opacity: 0,
      cursor: "pointer",
    },
    phoneOnly: { display: { default: "none", [PHONE]: "flex" } },
    note: {
      margin: "8px 0 0",
      color: "var(--console-text-dim)",
      fontFamily: "var(--console-ui)",
      fontSize: 13,
    },
  });
