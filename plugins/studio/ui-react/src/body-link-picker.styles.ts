import * as stylex from "@stylexjs/stylex";

type LinkPickerStyle =
  | "picker"
  | "above"
  | "input"
  | "list"
  | "option"
  | "optionActive"
  | "title"
  | "kind";

const PHONE = "@media (max-width: 640px)";

/** The link search, by the selected words, in the window's own place. */
export const linkPickerStyles: Record<LinkPickerStyle, stylex.StyleXStyles> =
  stylex.create({
    picker: {
      position: "fixed",
      zIndex: 30,
      // On a phone its sides are set: it spans the window.
      width: { default: 340, [PHONE]: "auto" },
      maxWidth: "calc(100vw - 16px)",
      display: "flex",
      flexDirection: "column",
      gap: 6,
      padding: 8,
      borderRadius: 12,
      backgroundColor: "var(--console-card)",
      boxShadow:
        "inset 0 0 0 1px var(--console-rule-strong), 0 16px 36px -20px color-mix(in srgb, var(--console-text) 45%, transparent)",
    },
    input: {
      width: "100%",
      minHeight: { default: 38, [PHONE]: 44 },
      padding: "0 10px",
      borderWidth: 1,
      borderStyle: "solid",
      borderColor: "var(--console-accent)",
      borderRadius: 9,
      backgroundColor: "var(--console-frame)",
      color: "var(--console-text)",
      fontFamily: "var(--console-ui)",
      fontSize: { default: 14, [PHONE]: 16 },
      outlineStyle: "none",
    },
    // Above the words, the results grow upward and the search stays by them.
    above: { flexDirection: "column-reverse" },
    list: { margin: 0, padding: 0, listStyle: "none" },
    option: {
      display: "grid",
      gap: 2,
      minHeight: { default: 40, [PHONE]: 48 },
      alignContent: "center",
      padding: "4px 10px",
      borderRadius: 8,
      cursor: "pointer",
    },
    optionActive: { backgroundColor: "var(--console-rule)" },
    title: {
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      color: "var(--console-text)",
      fontFamily: "var(--console-ui)",
      fontSize: 14,
    },
    kind: {
      color: "var(--console-text-dim)",
      fontFamily: "var(--console-ui)",
      fontSize: 12,
    },
  });
