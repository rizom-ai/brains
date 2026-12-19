import * as stylex from "@stylexjs/stylex";

type RecordReaderStyle =
  "facts" | "fact" | "label" | "value" | "image" | "bookText";

/** A reader's labeled facts, above the record's own text. */
export const recordReaderStyles: Record<
  RecordReaderStyle,
  stylex.StyleXStyles
> = stylex.create({
  facts: { display: "grid", gap: 6, margin: 0, paddingBlock: 8 },
  fact: { display: "flex", gap: 12, flexWrap: "wrap" },
  label: {
    minWidth: 120,
    color: "var(--console-text-muted)",
    fontSize: 13,
  },
  value: { margin: 0, overflowWrap: "anywhere" },
  image: { display: "block", maxWidth: "100%", height: "auto" },
  // A book section arrives as plain text; keep its line breaks.
  bookText: { whiteSpace: "pre-wrap" },
});
