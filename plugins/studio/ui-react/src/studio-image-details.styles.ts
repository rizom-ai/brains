import * as stylex from "@stylexjs/stylex";

type ImageDetailsStyle =
  | "details"
  | "preview"
  | "fields"
  | "label"
  | "source"
  | "uses"
  | "useList"
  | "useLink"
  | "tucked"
  | "actions";

export const imageDetailsStyles: Record<
  ImageDetailsStyle,
  stylex.StyleXStyles
> = stylex.create({
  details: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    gap: 14,
    margin: "0 0 12px",
  },
  // A thumbnail beside the grid; on a phone's sheet, as wide as its fields.
  preview: {
    justifySelf: { default: "start", "@media (max-width: 640px)": "stretch" },
    width: { default: "auto", "@media (max-width: 640px)": "100%" },
    maxWidth: "100%",
    height: "auto",
    maxHeight: { default: 160, "@media (max-width: 640px)": "40dvh" },
    objectFit: "contain",
    borderRadius: 4,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "var(--console-rule-strong)",
  },
  fields: { display: "grid", gap: 10, minWidth: 0 },
  label: { display: "grid", gap: 4 },
  source: { margin: 0, fontSize: 12, color: "var(--console-text-dim)" },
  uses: { display: "grid", gap: 6, marginTop: 8 },
  useList: {
    display: "grid",
    gap: 4,
    margin: 0,
    padding: 0,
    listStyle: "none",
  },
  useLink: {
    color: "var(--console-text)",
    fontSize: 13.5,
    textUnderlineOffset: 3,
  },
  tucked: { display: "grid", gap: 10, minWidth: 0 },
  actions: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 },
});
