import * as stylex from "@stylexjs/stylex";
export const actionLayoutStyles: Record<
  "group" | "menu" | "link" | "end",
  stylex.StyleXStyles
> = stylex.create({
  group: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 10,
    minWidth: 0,
  },
  end: { justifyContent: "flex-end" },
  menu: { display: "grid", alignItems: "center", gap: 12, minWidth: 0 },
  link: {
    borderWidth: 0,
    padding: 0,
    minHeight: { default: 32, "@media (max-width: 640px)": 44 },
    minWidth: { default: null, "@media (max-width: 640px)": 44 },
    backgroundColor: "transparent",
    color: "var(--console-accent-text)",
    fontFamily: "var(--console-ui)",
    fontSize: 12,
    fontWeight: 600,
    cursor: "pointer",
    textAlign: "start",
    ":hover": { textDecorationLine: "underline" },
    ":focus-visible": {
      outlineWidth: 2,
      outlineStyle: "solid",
      outlineColor: "var(--console-accent)",
      outlineOffset: 2,
    },
    ":disabled": { opacity: 0.5, cursor: "not-allowed" },
  },
});
