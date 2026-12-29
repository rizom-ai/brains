import * as stylex from "@stylexjs/stylex";

type TranslationStyle =
  | "bar"
  | "languages"
  | "separator"
  | "language"
  | "chosen"
  | "count"
  | "adding"
  | "tag"
  | "original"
  | "reference";
export const translationStyles: Record<TranslationStyle, stylex.StyleXStyles> =
  stylex.create({
    // The language switch: above the fields, wrapping on a phone.
    bar: {
      display: "flex",
      flexWrap: "wrap",
      alignItems: "center",
      justifyContent: "space-between",
      gap: "8px 16px",
      marginBottom: 12,
    },
    languages: {
      display: "flex",
      flexWrap: "wrap",
      alignItems: "center",
      gap: 4,
      minWidth: 0,
    },
    separator: { color: "var(--console-text-muted)", paddingInline: 2 },
    language: {
      minHeight: 32,
      padding: "4px 10px",
      borderWidth: 1,
      borderStyle: "solid",
      borderColor: "transparent",
      borderRadius: 999,
      backgroundColor: {
        default: "transparent",
        ":hover": "var(--console-accent-soft)",
      },
      color: "var(--console-text-dim)",
      font: "inherit",
      fontSize: 13,
      cursor: "pointer",
    },
    chosen: {
      borderColor: "var(--console-rule-accent)",
      backgroundColor: "var(--console-accent-soft)",
      color: "var(--console-text)",
      fontWeight: 600,
    },
    count: { color: "var(--console-text-dim)", fontSize: 12 },
    adding: { display: "inline-flex", alignItems: "center", gap: 6 },
    tag: { width: "12ch", "@media (max-width: 640px)": { fontSize: 16 } },
    // The text being translated: muted, read-only, above its translation.
    original: {
      margin: "0 0 8px",
      color: "var(--console-text-dim)",
      fontSize: 13,
      lineHeight: 1.55,
      whiteSpace: "pre-wrap",
      overflowWrap: "anywhere",
    },
    // The default language's words under a translated site text's field.
    reference: { margin: "6px 0 0" },
  });
