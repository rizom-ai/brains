import * as stylex from "@stylexjs/stylex";

const PHONE = "@media (max-width: 640px)";
const TOUCH = "@media (pointer: coarse)";

/**
 * One search field for every Studio collection: the library and the Chat
 * session index share this so a query looks and behaves the same in both.
 * The field carries its own glyph and clear control instead of a separate
 * label line and submit button.
 */
export const searchStyles: Record<
  | "field"
  | "wide"
  | "glyph"
  | "input"
  | "roomy"
  | "clear"
  | "listing"
  | "listingGlyph"
  | "listingInput",
  stylex.StyleXStyles
> = stylex.create({
  field: {
    position: "relative",
    display: "flex",
    alignItems: "center",
    flex: "1 1 auto",
    minWidth: 0,
  },
  // Leave room for Filter even when the input uses the larger touch font.
  wide: { maxWidth: 360, flex: "1 1 200px" },
  listing: { maxWidth: "none", flex: "1 1 164px" },
  listingGlyph: { width: 17, height: 17, insetInlineStart: 12 },
  listingInput: {
    paddingInlineStart: 37,
    borderRadius: 11,
    borderWidth: 0,
    backgroundColor: "color-mix(in srgb, var(--console-text) 5%, transparent)",
  },
  glyph: {
    position: "absolute",
    insetInlineStart: 10,
    width: 14,
    height: 14,
    color: "var(--console-text-muted)",
    pointerEvents: "none",
  },
  input: {
    width: "100%",
    minHeight: { default: 38, [PHONE]: 44, [TOUCH]: 44 },
    paddingInlineStart: 31,
    paddingInlineEnd: 12,
    fontSize: { default: 13, [PHONE]: 16, [TOUCH]: 16 },
    // The field supplies its own clear control in every browser.
    "::-webkit-search-cancel-button": { display: "none" },
  },
  // Space for the clear control is reserved only while it is there, so a
  // narrow rail spends none of its width on an absent button.
  roomy: {
    paddingInlineEnd: { default: 34, [PHONE]: 46, [TOUCH]: 46 },
  },
  clear: {
    position: "absolute",
    insetInlineEnd: 4,
    display: "grid",
    width: { default: 28, [PHONE]: 44, [TOUCH]: 44 },
    height: { default: 28, [PHONE]: 44, [TOUCH]: 44 },
    minHeight: { default: 28, [PHONE]: 44, [TOUCH]: 44 },
    padding: 0,
    placeItems: "center",
    borderWidth: 0,
    borderRadius: 6,
    backgroundColor: {
      default: "transparent",
      ":hover": "var(--console-rule)",
    },
    color: {
      default: "var(--console-text-muted)",
      ":hover": "var(--console-text)",
    },
    fontFamily: "var(--console-mono)",
    fontSize: 14,
  },
});
