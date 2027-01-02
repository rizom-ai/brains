/** The database gives a text back only up to the first of these. */
export const NUL = "\0";

/** A text the database gives back whole. */
export const withoutNul = (text: string): string => text.replaceAll(NUL, "");
